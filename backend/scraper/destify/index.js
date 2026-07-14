const { BaseScraper } = require('../base/base-scraper');
const { scrapeDestifyContext } = require('./context');
const { extractDestify } = require('../provider-extractor');
class DestifyScraper extends BaseScraper {
  constructor(options) { super('destify', options); }
  async scrape(url) { const { context, html, warnings } = await scrapeDestifyContext(url, this.options); const record = this.emptyRecord(url, context.hotel); Object.assign(record, extractDestify(html, url)); record.validation.warnings = warnings; return record; }
}
module.exports = { DestifyScraper };
