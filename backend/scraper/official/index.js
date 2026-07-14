const { BaseScraper } = require('../base/base-scraper');
const { scrapeGenericOfficial } = require('./generic');
const { discoverImages } = require('../../media/discover');
const { validateHotel } = require('../../validator/hotel-validator');

class OfficialScraper extends BaseScraper {
  constructor(options) { super('official', options); }
  async scrape(url) {
    const { scrapeHotel } = require('../../pipeline/scrape-hotel');
    const record = await scrapeHotel(url, this.options);
    if (!record.rooms.length || !record.restaurants.length || !record.weddingVenues.length || !record.meetingVenues.length) {
      const generic = await scrapeGenericOfficial(url);
      for (const key of ['rooms', 'restaurants', 'weddingVenues', 'meetingVenues']) if (!record[key].length) record[key] = generic[key];
      record.weddingInformation = generic.weddingInformation;
      record.events = generic.events;
      if (/^(?:www\.)?[a-z0-9-]+\.[a-z]{2,}$/i.test(record.hotel.name || '') && generic.title) record.hotel.name = generic.title.split('|')[0].trim();
      record.validation.warnings = record.validation.warnings.filter((warning) => !Object.entries({ rooms: record.rooms, restaurants: record.restaurants, weddingVenues: record.weddingVenues, meetingVenues: record.meetingVenues }).some(([key, values]) => values.length && warning === `No ${key} were discovered.`));
      record.imageAssets = discoverImages(record);
      validateHotel(record);
    }
    return { ...record, reviews: [], pricing: [], weddingInformation: record.weddingInformation || [], events: record.events || [], sources: [{ type: 'official', url, retrievedAt: record.generatedAt }] };
  }
}
module.exports = { OfficialScraper };
