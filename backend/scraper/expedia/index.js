const { BaseScraper } = require('../base/base-scraper');
const { scrapeExpediaContext } = require('./context');
const { extractExpedia, extractProviderEntities } = require('../provider-extractor');
function inferExpediaHotelName(url) {
  const segment = new URL(url).pathname.split('/').find((part) => /-Hotels-/i.test(part)) || '';
  const match = segment.match(/Hotels-(.+?)(?:\.h\d+|$)/i);
  if (!match) return null;
  return match[1].replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()).replace(/\bAva\b/g, 'AVA').trim();
}
function assertExpediaPropertyUrl(url, hotelName = '') {
  if (/\/Hotel-Search/i.test(new URL(url).pathname) || /\d+\s+Properties\s+in/i.test(hotelName)) {
    const error = new Error('Expedia search-results URLs do not identify one hotel. Open the hotel card and provide its .Hotel-Information URL.');
    error.code = 'EXPEDIA_PROPERTY_URL_REQUIRED'; throw error;
  }
}
class ExpediaScraper extends BaseScraper {
  constructor(options) { super('expedia', options); }
  async scrape(url) {
    const { context, html, warnings } = await scrapeExpediaContext(url, this.options);
    assertExpediaPropertyUrl(url, context.hotel.name);
    if (/^(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\.[a-z]{2,})?$/i.test(context.hotel.name || '')) context.hotel.name = inferExpediaHotelName(url) || context.hotel.name;
    const record = this.emptyRecord(url, context.hotel); const expedia = extractExpedia(html, url); Object.assign(record, expedia); if (expedia.nearby?.length) record.hotel.nearby = expedia.nearby;
    const entities = await extractProviderEntities(html, url, ['rooms', 'restaurants']);
    record.rooms = entities.rooms; record.restaurants = entities.restaurants; record.validation.warnings = warnings; return record;
  }
}
module.exports = { ExpediaScraper, assertExpediaPropertyUrl, inferExpediaHotelName };
