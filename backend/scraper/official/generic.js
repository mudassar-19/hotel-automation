const { chromium } = require('playwright');
const { fetchRenderedHtml } = require('../../services/scrapingbee');
const { readConfig } = require('../../config/env');
const { slugify, uniqueBy } = require('../../utils/extractor');
const { detectBlockInHtml } = require('../block-detection');

// Accommodation nouns/descriptors. Broadened from the original
// room|suite|bedroom|ocean* set, which silently dropped real room types such as
// villas, bungalows, casitas, studios, and "Deluxe King" cards (no room/suite word).
const ROOM_LIKE = /room|suite|bedroom|studio|villa|bungalow|casita|casa\b|cabana|palapa|loft|penthouse|residence|junior|master suite|presidential|oceanfront|ocean[ -]?view|sea[ -]?view|lagoon view|garden view|swim[ -]?out|swim[ -]?up|\bking\b|\bqueen\b|\bdouble\b|\btwin\b|sundeck|minibar|in-room|sq\.?\s*ft/i;
// Dining signals used so a beachfront restaurant ("Oceanfront Grill") is not
// discarded merely for containing a room-like word.
const DINING_LIKE = /restaurant|\bbar\b|grill|caf[eé]|lounge|kitchen|buffet|steakhouse|cuisine|tavern|bistro|cantina|dining|eatery|pizzeria|trattoria|teppanyaki|izakaya|churrascaria|\bpub\b|wine bar|tapas|brasserie|gastro/i;
const WEDDING_LIKE = /terrace|garden|ballroom|beach|gazebo|chapel|deck|venue|sky|rooftop|lawn|pergola|pavilion|plaza|courtyard|pier|cove|marina|palapa|\bpoint\b|veranda|patio|arbor|\barch\b|island|lagoon|poolside|sundeck/i;
const MEETING_LIKE = /meeting|conference|convention|ballroom|theat(?:er|re)|banquet|boardroom|salon|terrace|garden|deck|plaza|venue|lawn|pavilion|\bhall\b|auditorium|foyer|event/i;

const CATEGORY = {
  rooms: /room|suite|accommodation/i,
  restaurants: /dining|restaurant|bar|culinary|cuisine/i,
  weddingVenues: /wedding|ceremony|reception/i,
  meetingVenues: /meeting|conference|convention|event|group/i,
};
async function protectedHtml(url) {
  const config = readConfig(); let lastError;
  for (const mode of ['premium', 'stealth']) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try { return (await fetchRenderedHtml(url, { apiKey: config.scraper.apiKey, premiumProxy: mode === 'premium', stealthProxy: mode === 'stealth', countryCode: config.scraper.countryCode, waitMs: config.scraper.waitMs, timeout: 140000 })).html; }
      catch (error) {
        lastError = error;
        if (error.httpStatus >= 500 && attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 1500)); continue; }
        if (!([403, 429].includes(error.httpStatus) || error.httpStatus >= 500) || mode === 'stealth') throw error;
      }
    }
  }
  throw lastError;
}
function discoverCategoryUrls(html, baseUrl) {
  const links = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((match) => {
    try { return new URL(match[1].replaceAll('&amp;', '&'), baseUrl).href; } catch { return null; }
  }).filter((url) => url && new URL(url).origin === new URL(baseUrl).origin);
  const result = {};
  for (const [category, pattern] of Object.entries(CATEGORY)) result[category] = [...new Set(links.filter((url) => pattern.test(new URL(url).pathname)))].slice(0, 3);
  return result;
}
async function extractCards(page, html, url, category) {
  const staticHtml = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '').replace(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi, '');
  await page.setContent(staticHtml, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const cards = await page.evaluate(({ categoryName }) => {
    const categoryPatterns = { rooms: /room|suite|bed|guest|sq\.?\s*ft/i, restaurants: /restaurant|dining|bar|grill|cafe|cuisine|breakfast|lunch|dinner/i, weddingVenues: /wedding|ceremony|reception|gazebo|terrace|ballroom/i, meetingVenues: /meeting|conference|convention|event|ballroom|theater|banquet/i };
    return [...document.querySelectorAll('h2,h3,h4,h5')].flatMap((heading) => {
      const name = heading.textContent.replace(/\s+/g, ' ').trim().replace(/^View all photos for\s+/i, ''); if (name.length < 3 || name.length > 100) return [];
      let root = heading.closest('article,li,[class*="card"],[class*="item"],section') || heading.parentElement;
      const text = (root?.innerText || '').replace(/\s+/g, ' ').trim();
      const images = [...(root?.querySelectorAll('img,source,[data-bg],[data-background-image]') || [])].flatMap((node) => {
        const srcset = node.getAttribute('srcset') || node.getAttribute('data-srcset') || '';
        const styleUrl = (node.getAttribute('style') || '').match(/url\(["']?([^"')]+)/i)?.[1];
        return [node.currentSrc, node.src, node.getAttribute('data-src'), node.getAttribute('data-lazy-src'), node.getAttribute('data-bg'), node.getAttribute('data-background-image'), styleUrl, ...srcset.split(',').map((part) => part.trim().split(/\s+/)[0])];
      }).filter((value) => /^https?:|^\//.test(value));
      if (!categoryPatterns[categoryName].test(`${name} ${text}`) || (!images.length && text.length < 60)) return [];
      return [{ name, description: text && text !== name ? text.slice(0, 1200) : null, images }];
    });
  }, { categoryName: category });
  return cards.map((card) => ({ ...card, images: [...new Set(card.images.map((image) => { try { return new URL(image, url).href; } catch { return null; } }).filter(Boolean))], slug: slugify(card.name), sourceUrl: url }));
}
function cleanEntityName(name) {
  return String(name || '').replace(/^View all photos for\s+/i, '').replace(/\s+/g, ' ').trim();
}
function normalize(category, card) {
  const name = cleanEntityName(card.name);
  card = { ...card, name, slug: slugify(name) };
  const text = `${card.name} ${card.description || ''}`;
  const capacity = Number(text.match(/(?:capacity|up to|accommodates?)\s*:?[\s]*(\d[\d,]*)/i)?.[1]?.replaceAll(',', '')) || null;
  if (category === 'rooms') {
    const guests = Number(text.match(/(?:up to|sleeps?|maximum|max\.?)\s*:?[\s]*(\d+)\s*(?:guests?|adults?|people)?/i)?.[1]) || null;
    const feet = Number(text.match(/([\d,]+)\s*(?:sq\.?\s*ft|square feet)/i)?.[1]?.replaceAll(',', '')) || null;
    const metres = Number(text.match(/([\d,.]+)\s*(?:m²|sq\.?\s*m|square meters?)/i)?.[1]?.replaceAll(',', '')) || null;
    const beds = [...new Set([...text.matchAll(/(?:one|two|three|1|2|3)\s+(?:king|queen|double|twin)(?:-size)?\s+beds?/gi)].map((match) => match[0]))];
    const view = card.name.match(/(?:oceanfront|ocean view|garden view|lagoon view|golf course view|pool view)/i)?.[0] || null;
    return { ...card, guests, beds, sizeSqFt: feet || (metres ? Math.round(metres * 10.7639) : null), view, amenities: [] };
  }
  if (category === 'restaurants') {
    const hours = text.match(/(?:hours?|open)\s*:?[\s]*((?:\d{1,2}(?::\d{2})?\s*(?:am|pm)\s*(?:-|–|to)\s*)?\d{1,2}(?::\d{2})?\s*(?:am|pm))/i)?.[1] || null;
    const dressCode = text.match(/dress\s*code\s*:?[\s]*([^.;|]{3,60})/i)?.[1] || null;
    return { ...card, cuisine: null, dressCode, reservationRequired: /reservation(?:s)? required/i.test(text) ? true : null, hours, serves: null };
  }
  if (category === 'meetingVenues') return { ...card, capacity, setting: /outdoor|beach|garden|terrace/i.test(text) ? 'Outdoor' : /indoor|ballroom|conference/i.test(text) ? 'Indoor' : null, layout: text.match(/(?:theater|classroom|banquet|boardroom|reception)/i)?.[0] || null };
  return { ...card, capacity, setting: /outdoor|beach|garden|terrace/i.test(text) ? 'Outdoor' : /indoor|ballroom/i.test(text) ? 'Indoor' : null };
}
function isEntityName(category, name) {
  name = cleanEntityName(name);
  const uiNoise = /choose dates|room options?|photo gallery|reviews?|similar properties|food and drink|^restaurants?$|amenities|property highlights|about this property|check availability|sign in|create account|available filters|travelers?|where to\?|select dates|popular amenities|fees and policies|important information/i;
  if (uiNoise.test(name)) return false;
  if (category === 'rooms') return ROOM_LIKE.test(name) && !/^room\s+\d+$/i.test(name) && !/browse|other accommodations|perfect getaway|luxury all inclusive/i.test(name);
  if (category === 'restaurants') return (!ROOM_LIKE.test(name) || DINING_LIKE.test(name)) && !/day and nightlife|discover|dining experience|remember/i.test(name);
  if (category === 'weddingVenues') return !/^wedding venues?$/i.test(name) && WEDDING_LIKE.test(name);
  if (category === 'meetingVenues') return !/offer|earn nights|experience|experts?/i.test(name) && MEETING_LIKE.test(name);
  return true;
}
function isEntityCard(category, card) {
  const name = cleanEntityName(card?.name);
  const description = String(card?.description || '').replace(/\s+/g, ' ').trim();
  const combined = `${name} ${description}`;
  if (!isEntityName(category, name)) return false;
  if (/where to\?\s*dates|travelers?\s+\d+ travelers?|decrease the number|increase the number|add another room|search button|available filters for rooms|showing \d+ of \d+ rooms|view prices|you will not be charged yet/i.test(combined)) return false;
  if (/photo gallery for|reviews? \d+(?:\.\d+)? out of 10|popular amenities|about this property|similar properties/i.test(name)) return false;
  if (category === 'rooms') {
    const roomFacts = Number(Boolean(card?.sizeSqFt)) + Number(Boolean(card?.guests)) + Number(Boolean(card?.view)) + Number(Boolean(card?.beds?.length)) + Number(Boolean(card?.images?.length));
    if (!ROOM_LIKE.test(name)) return false;
    if (!roomFacts && description.length > 500 && /room options|available filters|view prices|reviews/i.test(description)) return false;
  }
  if (category === 'restaurants') {
    if (!DINING_LIKE.test(combined) && /room|suite|bedroom|view prices|room options/i.test(combined)) return false;
    if (/^(reviews?|restaurants?|food and drink|dining|bars?|breakfast|lunch|dinner)$/i.test(name)) return false;
  }
  return true;
}
async function scrapeGenericOfficial(url) {
  const homeHtml = await protectedHtml(url);
  const block = detectBlockInHtml(homeHtml);
  if (block.blocked) {
    const title = homeHtml.match(/<title[^>]*>([^<]+)/i)?.[1]?.replace(/\s+/g, ' ').trim() || null;
    return { rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], weddingInformation: [], events: [], title, categoryUrls: {}, blocked: true, blockReason: block.reason };
  }
  const categoryUrls = discoverCategoryUrls(homeHtml, url);
  const browser = await chromium.launch({ headless: true }); const context = await browser.newContext({ javaScriptEnabled: false }); const page = await context.newPage(); const output = { rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], weddingInformation: [], events: [] };
  try {
    for (const category of ['rooms', 'restaurants', 'weddingVenues', 'meetingVenues']) {
      const pages = categoryUrls[category].length ? categoryUrls[category] : [url];
      for (const pageUrl of pages) {
        const html = pageUrl === url ? homeHtml : await protectedHtml(pageUrl);
        output[category].push(...(await extractCards(page, html, pageUrl, category)).map((card) => normalize(category, card)));
      }
      const rejected = output[category].filter((item) => !isEntityCard(category, item));
      if (category === 'weddingVenues') output.weddingInformation.push(...rejected);
      if (category === 'meetingVenues') output.events.push(...rejected);
      output[category] = uniqueBy(output[category].filter((item) => isEntityCard(category, item)), (item) => item.slug);
    }
  } finally { await context.close(); await browser.close(); }
  const title = homeHtml.match(/<title[^>]*>([^<]+)/i)?.[1]?.replace(/\s+/g, ' ').trim() || null;
  output.weddingInformation = uniqueBy(output.weddingInformation, (item) => item.slug);
  output.events = uniqueBy(output.events, (item) => item.slug);
  return { ...output, title, categoryUrls };
}
module.exports = { scrapeGenericOfficial, discoverCategoryUrls, isEntityName, isEntityCard, cleanEntityName, extractCards, normalize };
