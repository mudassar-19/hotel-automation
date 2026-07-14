const { BaseScraper } = require('../base/base-scraper');
const { scrapeDestifyContext } = require('./context');
const { extractDestify, extractProviderEntities } = require('../provider-extractor');
class DestifyScraper extends BaseScraper {
  constructor(options) { super('destify', options); }
  async scrape(url) { const { context, html, warnings } = await scrapeDestifyContext(url, this.options); const record = this.emptyRecord(url, context.hotel); Object.assign(record, extractDestify(html, url)); const entities = await extractProviderEntities(html, url, ['weddingVenues']); const seen = new Set(record.weddingVenues.map((item) => item.slug)); record.weddingVenues.push(...entities.weddingVenues.filter((item) => !seen.has(item.slug))); record.validation.warnings = warnings; return record; }
}
module.exports = { DestifyScraper };
