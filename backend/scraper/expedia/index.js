const { BaseScraper } = require('../base/base-scraper');
const { scrapeExpediaContext } = require('./context');
class ExpediaScraper extends BaseScraper {
  constructor(options) { super('expedia', options); }
  async scrape(url) { const { context, warnings } = await scrapeExpediaContext(url, this.options); const record = this.emptyRecord(url, context.hotel); record.validation.warnings = warnings; return record; }
}
module.exports = { ExpediaScraper };
