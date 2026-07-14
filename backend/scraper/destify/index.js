const { BaseScraper } = require('../base/base-scraper');
const { scrapeDestifyContext } = require('./context');
class DestifyScraper extends BaseScraper {
  constructor(options) { super('destify', options); }
  async scrape(url) { const { context, warnings } = await scrapeDestifyContext(url, this.options); const record = this.emptyRecord(url, context.hotel); record.validation.warnings = warnings; return record; }
}
module.exports = { DestifyScraper };
