const { slugify } = require('../utils/extractor');
const { chromium } = require('playwright');
const { extractCards, normalize, isEntityName } = require('./official/generic');
function decode(value) { return value.replace(/&amp;/gi, '&').replace(/&#x27;|&#39;/gi, "'").replace(/&quot;/gi, '"').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function extractImages(html, sourceUrl, limit = 40) {
  return [...new Set([...html.matchAll(/(?:src|content)=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)].map((match) => decode(match[1])))]
    .slice(0, limit).map((url) => ({ url, referencedBy: `provider:${new URL(sourceUrl).hostname}` }));
}
function extractExpedia(html, sourceUrl) {
  const text = decode(html); const rating = text.match(/(\d(?:\.\d)?)\s*(?:out of 10|\/10|Exceptional|Wonderful)/i);
  const count = text.match(/([\d,]+)\s+reviews?/i); const price = text.match(/\$(\d[\d,]*(?:\.\d{2})?)/);
  return {
    reviews: rating ? [{ rating: Number(rating[1]), reviewCount: count ? Number(count[1].replaceAll(',', '')) : null, sourceUrl }] : [],
    pricing: price ? [{ amount: Number(price[1].replaceAll(',', '')), currency: 'USD', sourceUrl, observedAt: new Date().toISOString() }] : [],
    imageAssets: extractImages(html, sourceUrl),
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
    for (const category of categories) result[category] = (await extractCards(page, html, sourceUrl, category)).filter((card) => isEntityName(category, card.name)).map((card) => normalize(category, card));
  } finally { await browser.close(); }
  return result;
}
module.exports = { extractExpedia, extractDestify, extractImages, extractProviderEntities };
