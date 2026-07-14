const { BaseScraper } = require('../base/base-scraper');
const { scrapeExpediaContext } = require('./context');
const { extractExpedia } = require('../provider-extractor');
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
    const record = this.emptyRecord(url, context.hotel); Object.assign(record, extractExpedia(html, url)); record.validation.warnings = warnings; return record;
  }
}
module.exports = { ExpediaScraper, assertExpediaPropertyUrl };
