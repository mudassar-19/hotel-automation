const { chromium } = require('playwright');
const { fetchRenderedHtml } = require('../../services/scrapingbee');
const { readConfig } = require('../../config/env');
const { slugify, uniqueBy } = require('../../utils/extractor');

const CATEGORY = {
  rooms: /room|suite|accommodation/i,
  restaurants: /dining|restaurant|bar|culinary|cuisine/i,
  weddingVenues: /wedding|ceremony|reception/i,
  meetingVenues: /meeting|conference|convention|event|group/i,
};
async function protectedHtml(url) {
  const config = readConfig(); let lastError;
  for (const mode of ['premium', 'stealth']) {
    try { return (await fetchRenderedHtml(url, { apiKey: config.scraper.apiKey, premiumProxy: mode === 'premium', stealthProxy: mode === 'stealth', countryCode: config.scraper.countryCode, waitMs: config.scraper.waitMs, timeout: 140000 })).html; }
    catch (error) { lastError = error; if (!([403, 429].includes(error.httpStatus) || error.httpStatus >= 500) || mode === 'stealth') throw error; }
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
  await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const cards = await page.evaluate(({ categoryName }) => {
    const categoryPatterns = { rooms: /room|suite|bed|guest|sq\.?\s*ft/i, restaurants: /restaurant|dining|bar|grill|cafe|cuisine|breakfast|lunch|dinner/i, weddingVenues: /wedding|ceremony|reception|gazebo|terrace|ballroom/i, meetingVenues: /meeting|conference|convention|event|ballroom|theater|banquet/i };
    return [...document.querySelectorAll('h2,h3,h4,h5')].flatMap((heading) => {
      const name = heading.textContent.replace(/\s+/g, ' ').trim(); if (name.length < 3 || name.length > 100) return [];
      let root = heading.closest('article,li,[class*="card"],[class*="item"],section') || heading.parentElement;
      const text = (root?.innerText || '').replace(/\s+/g, ' ').trim();
      const images = [...(root?.querySelectorAll('img') || [])].map((img) => img.currentSrc || img.src || img.getAttribute('data-src')).filter(Boolean);
      if (!categoryPatterns[categoryName].test(`${name} ${text}`) || (!images.length && text.length < 60)) return [];
      return [{ name, description: text && text !== name ? text.slice(0, 1200) : null, images }];
    });
  }, { categoryName: category });
  return cards.map((card) => ({ ...card, slug: slugify(card.name), sourceUrl: url }));
}
function normalize(category, card) {
  if (category === 'rooms') return { ...card, guests: null, beds: [], sizeSqFt: null, view: null, amenities: [] };
  if (category === 'restaurants') return { ...card, cuisine: null, dressCode: null, reservationRequired: null, hours: null, serves: null };
  if (category === 'meetingVenues') return { ...card, capacity: null, setting: null, layout: null };
  return { ...card, capacity: null, setting: null };
}
function isEntityName(category, name) {
  if (category === 'rooms') return !/browse|other accommodations|perfect getaway|luxury all inclusive/i.test(name);
  if (category === 'restaurants') return !/day and nightlife|discover|dining experience|remember/i.test(name);
  if (category === 'weddingVenues') return /terrace|garden|ballroom|beach|gazebo|chapel|deck|venue|sky|rooftop|lawn/i.test(name);
  if (category === 'meetingVenues') return !/offer|earn nights|experience|experts?/i.test(name) && /meeting|conference|convention|ballroom|theater|banquet|boardroom|salon|terrace/i.test(name);
  return true;
}
async function scrapeGenericOfficial(url) {
  const homeHtml = await protectedHtml(url); const categoryUrls = discoverCategoryUrls(homeHtml, url);
  const browser = await chromium.launch({ headless: true }); const page = await browser.newPage(); const output = { rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], weddingInformation: [], events: [] };
  try {
    for (const category of ['rooms', 'restaurants', 'weddingVenues', 'meetingVenues']) {
      const pages = categoryUrls[category].length ? categoryUrls[category] : [url];
      for (const pageUrl of pages) {
        const html = pageUrl === url ? homeHtml : await protectedHtml(pageUrl);
        output[category].push(...(await extractCards(page, html, pageUrl, category)).map((card) => normalize(category, card)));
      }
      const rejected = output[category].filter((item) => !isEntityName(category, item.name));
      if (category === 'weddingVenues') output.weddingInformation.push(...rejected);
      if (category === 'meetingVenues') output.events.push(...rejected);
      output[category] = uniqueBy(output[category].filter((item) => isEntityName(category, item.name)), (item) => item.slug);
    }
  } finally { await browser.close(); }
  const title = homeHtml.match(/<title[^>]*>([^<]+)/i)?.[1]?.replace(/\s+/g, ' ').trim() || null;
  output.weddingInformation = uniqueBy(output.weddingInformation, (item) => item.slug);
  output.events = uniqueBy(output.events, (item) => item.slug);
  return { ...output, title, categoryUrls };
}
module.exports = { scrapeGenericOfficial, discoverCategoryUrls, isEntityName };
