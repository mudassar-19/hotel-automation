const { BaseScraper } = require('../base/base-scraper');
const { scrapeGenericOfficial } = require('./generic');
const { discoverImages } = require('../../media/discover');
const { validateHotel } = require('../../validator/hotel-validator');

function markBlocked(record, reasons) {
  const list = [...new Set([...(record.blockReasons || []), ...reasons.filter(Boolean)])];
  if (!list.length) return record;
  record.blocked = true;
  record.blockReasons = list;
  for (const reason of list) {
    const warning = `Official site appears to be blocking automated access: ${reason}`;
    if (!record.validation.warnings.includes(warning)) record.validation.warnings.push(warning);
  }
  return record;
}

function fallbackRecord(url, generic, error) {
  const generatedAt = new Date().toISOString();
  const name = (generic.title || new URL(url).hostname).split('|')[0].trim();
  const record = {
    schemaVersion: '2.0.0',
    generatedAt,
    sourceUrl: url,
    hotel: {
      name,
      brand: '',
      destination: '',
      city: '',
      country: '',
      address: '',
      phone: '',
      email: '',
      checkIn: '',
      checkOut: '',
      coordinates: { latitude: null, longitude: null },
      description: '',
      amenities: [],
      heroImages: [],
    },
    rooms: generic.rooms || [],
    restaurants: generic.restaurants || [],
    weddingVenues: generic.weddingVenues || [],
    meetingVenues: generic.meetingVenues || [],
    weddingInformation: generic.weddingInformation || [],
    events: generic.events || [],
    imageAssets: [],
    validation: { valid: true, validatedAt: generatedAt, warnings: [`Primary official scraper failed; generic static fallback used: ${error.message}`] },
  };
  record.imageAssets = discoverImages(record);
  if (error?.code === 'SCRAPER_BLOCKED') markBlocked(record, [error.blockReason || error.message]);
  if (generic?.blocked) markBlocked(record, [generic.blockReason]);
  validateHotel(record);
  return record;
}

class OfficialScraper extends BaseScraper {
  constructor(options) { super('official', options); }
  async scrape(url) {
    const { scrapeHotel } = require('../../pipeline/scrape-hotel');
    let record;
    try {
      record = await scrapeHotel(url, this.options);
    } catch (error) {
      const generic = await scrapeGenericOfficial(url);
      record = fallbackRecord(url, generic, error);
    }
    if (!record.rooms.length || !record.restaurants.length || !record.weddingVenues.length || !record.meetingVenues.length) {
      const generic = await scrapeGenericOfficial(url);
      for (const key of ['rooms', 'restaurants', 'weddingVenues', 'meetingVenues']) if (!record[key].length) record[key] = generic[key];
      record.weddingInformation = generic.weddingInformation;
      record.events = generic.events;
      if (/^(?:www\.)?[a-z0-9-]+\.[a-z]{2,}$/i.test(record.hotel.name || '') && generic.title) record.hotel.name = generic.title.split('|')[0].trim();
      record.validation.warnings = record.validation.warnings.filter((warning) => !Object.entries({ rooms: record.rooms, restaurants: record.restaurants, weddingVenues: record.weddingVenues, meetingVenues: record.meetingVenues }).some(([key, values]) => values.length && warning === `No ${key} were discovered.`));
      if (generic.blocked) markBlocked(record, [generic.blockReason]);
      record.imageAssets = discoverImages(record);
      validateHotel(record);
    }
    return { ...record, reviews: [], pricing: [], weddingInformation: record.weddingInformation || [], events: record.events || [], sources: [{ type: 'official', url, retrievedAt: record.generatedAt }] };
  }
}
module.exports = { OfficialScraper };
