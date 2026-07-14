const { BaseScraper } = require('../base/base-scraper');
const { scrapeExpediaContext } = require('./context');
const { extractExpedia } = require('../provider-extractor');
class ExpediaScraper extends BaseScraper {
  constructor(options) { super('expedia', options); }
  async scrape(url) { const { context, html, warnings } = await scrapeExpediaContext(url, this.options); const record = this.emptyRecord(url, context.hotel); Object.assign(record, extractExpedia(html, url)); record.validation.warnings = warnings; return record; }
}
module.exports = { ExpediaScraper };
