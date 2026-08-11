const { slugify } = require('../utils/extractor');
const { chromium } = require('playwright');
const { detectSource } = require('./detector');
const { extractCards, normalize, isEntityCard } = require('./official/generic');
function decode(value) { return value.replace(/&amp;/gi, '&').replace(/&#x27;|&#39;/gi, "'").replace(/&quot;/gi, '"').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function extractImages(html, sourceUrl, limit = 40) {
  const sourceType = detectSource(sourceUrl);
  return [...new Set([...html.matchAll(/(?:src|content)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)].map((match) => decode(match[1])))]
    .slice(0, limit).map((url) => ({ url, referencedBy: `provider:${new URL(sourceUrl).hostname}`, sourceType }));
}
function extractNearby(html, sourceUrl, imageAssets = []) {
  const text = decode(html);
  const names = [];
  for (const match of text.matchAll(/Popular attractions?\s+(.+?)\s+are located nearby/gi)) {
    names.push(...match[1].split(/\s+and\s+|,\s*/i));
  }
  for (const match of text.matchAll(/(?:nearby|near )([A-Z][A-Za-z0-9'&.\- ]{3,60})(?:\s+\(?(\d+(?:\.\d+)?)\s*(mi|miles?|km|kilometers?)\)?)/gi)) {
    names.push(match[1]);
  }
  return [...new Set(names.map((name) => name.replace(/\s+/g, ' ').trim()).filter((name) => name.length > 2 && name.length < 70))]
    .slice(0, 8)
    .map((name, index) => ({
      id: slugify(name),
      slug: slugify(name),
      name,
      distance: null,
      travelTime: null,
      mode: 'drive',
      sourceType: detectSource(sourceUrl),
      sourceUrl,
      images: imageAssets[index]?.url ? [imageAssets[index].url] : [],
    }));
}
function extractExpedia(html, sourceUrl) {
  const text = decode(html); const rating = text.match(/(\d(?:\.\d)?)\s*(?:out of 10|\/10|Exceptional|Wonderful)/i);
  const count = text.match(/([\d,]+)\s+reviews?/i); const price = text.match(/\$(\d[\d,]*(?:\.\d{2})?)/);
  const imageAssets = extractImages(html, sourceUrl);
  return {
    reviews: rating ? [{ rating: Number(rating[1]), reviewCount: count ? Number(count[1].replaceAll(',', '')) : null, sourceUrl }] : [],
    pricing: price ? [{ amount: Number(price[1].replaceAll(',', '')), currency: 'USD', sourceUrl, observedAt: new Date().toISOString() }] : [],
    imageAssets,
    nearby: extractNearby(html, sourceUrl, imageAssets),
  };
}
function extractDestify(html, sourceUrl) {
  const headings = [...html.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi)].map((match) => decode(match[1])).filter((value) => /wedding|package|venue|ceremony|reception/i.test(value));
  const unique = [...new Set(headings)];
  return {
    weddingVenues: unique.filter((name) => /venue$/i.test(name) && !/^wedding venues?$/i.test(name)).map((name) => ({ name, slug: slugify(name), description: null, capacity: null, setting: null, images: [], sourceUrl })),
    weddingInformation: unique.filter((name) => !/venue$/i.test(name) && !/^wedding venues?$/i.test(name)).map((name) => ({ name, slug: slugify(name), sourceUrl })),
    imageAssets: extractImages(html, sourceUrl),
  };
}
async function extractProviderEntities(html, sourceUrl, categories) {
  const browser = await chromium.launch({ headless: true }); const page = await browser.newPage(); const result = {};
  try {
    for (const category of categories) result[category] = (await extractCards(page, html, sourceUrl, category)).map((card) => normalize(category, card)).filter((card) => isEntityCard(category, card));
  } finally { await browser.close(); }
  return result;
}
module.exports = { extractExpedia, extractDestify, extractImages, extractNearby, extractProviderEntities };
