const { BaseScraper } = require('../base/base-scraper');

class OfficialScraper extends BaseScraper {
  constructor(options) { super('official', options); }
  async scrape(url) {
    const { scrapeHotel } = require('../../pipeline/scrape-hotel');
    const record = await scrapeHotel(url, this.options);
    return { ...record, reviews: [], pricing: [], weddingInformation: [], sources: [{ type: 'official', url, retrievedAt: record.generatedAt }] };
  }
}
module.exports = { OfficialScraper };
