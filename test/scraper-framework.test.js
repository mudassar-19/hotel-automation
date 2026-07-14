const assert = require('node:assert/strict');
const test = require('node:test');
const { detectSource, createScraper } = require('../backend/scraper');
const { mergeSources } = require('../backend/pipeline/merge-sources');
const { validateHotel } = require('../backend/validator/hotel-validator');
const { extractExpedia, extractDestify } = require('../backend/scraper/provider-extractor');
const { assertExpediaPropertyUrl } = require('../backend/scraper/expedia');
const { discoverCategoryUrls, isEntityName } = require('../backend/scraper/official/generic');

function record(type, hotel, additions = {}) {
  return { schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl: `https://${type}.example/hotel`, hotel,
    rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [], reviews: [], pricing: [], weddingInformation: [],
    sources: [{ type, url: `https://${type}.example/hotel`, retrievedAt: new Date().toISOString() }],
    validation: { valid: true, validatedAt: new Date().toISOString(), warnings: [] }, ...additions };
}

test('source detector uses parsed hostnames and rejects lookalike domains', () => {
  assert.equal(detectSource('https://www.expedia.com/hotel'), 'expedia');
  assert.equal(detectSource('https://destify.com/resorts/example'), 'destify');
  assert.equal(detectSource('https://expedia.com.attacker.example/hotel'), 'official');
  assert.equal(createScraper('https://hotel.example').source, 'official');
});

test('generic entity classifier removes promotional cards', () => {
  assert.equal(isEntityName('rooms', 'Browse Other Accommodations'), false);
  assert.equal(isEntityName('restaurants', 'Gondola'), true);
  assert.equal(isEntityName('weddingVenues', 'Luxe Package'), false);
  assert.equal(isEntityName('weddingVenues', 'Lake Terrace'), true);
});

test('generic official crawler classifies room, dining, wedding, and meeting links', () => {
  const html = '<a href="/accommodations/suites">Rooms</a><a href="/dining/restaurants">Dining</a><a href="/weddings">Weddings</a><a href="/groups/meetings-events">Events</a>';
  const found = discoverCategoryUrls(html, 'https://hotel.example/');
  assert.match(found.rooms[0], /accommodations/);
  assert.match(found.restaurants[0], /dining/);
  assert.match(found.weddingVenues[0], /weddings/);
  assert.match(found.meetingVenues[0], /meetings-events/);
});

test('Expedia search-session URLs are rejected as ambiguous hotel input', () => {
  assert.throws(() => assertExpediaPropertyUrl('https://www.expedia.com/Hotel-Search?selected=428588', '282 Properties in Cancun'), { code: 'EXPEDIA_PROPERTY_URL_REQUIRED' });
  assert.doesNotThrow(() => assertExpediaPropertyUrl('https://www.expedia.com/Cancun-Hotels-Example.h123.Hotel-Information', 'Example Hotel'));
});

test('provider extractors normalize Expedia and Destify specialties', () => {
  const expedia = extractExpedia('<title>Hotel</title><div>9.6 out of 10 Exceptional (1,007 reviews)</div><div>$472</div><img src="https://images.example/hotel.webp">', 'https://www.expedia.com/hotel');
  assert.equal(expedia.reviews[0].rating, 9.6);
  assert.equal(expedia.reviews[0].reviewCount, 1007);
  assert.equal(expedia.pricing[0].amount, 472);
  const destify = extractDestify('<h2>Wedding Packages</h2><h3>Beach Ceremony Venue</h3><img src="https://destify.example/wedding.jpg">', 'https://destify.com/hotel');
  assert.equal(destify.weddingInformation.length, 1);
  assert.equal(destify.weddingVenues.length, 1);
  assert.equal(destify.imageAssets.length, 1);
});

test('multi-source merger applies source priority and preserves provider specialties', () => {
  const emptyHotel = { name: 'Hotel', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: null, amenities: [], heroImages: [] };
  const official = record('official', { ...emptyHotel, name: 'Official Hotel', address: 'Official address' });
  const expedia = record('expedia', { ...emptyHotel, name: 'Expedia title', address: 'Backup address', amenities: ['Pool'] }, { reviews: [{ rating: 5, text: 'Great', sourceUrl: 'https://expedia.example/hotel' }] });
  const destify = record('destify', { ...emptyHotel }, { weddingInformation: [{ name: 'Wedding package', slug: 'wedding-package' }] });
  const merged = mergeSources([expedia, destify, official]);
  assert.equal(merged.hotel.name, 'Official Hotel');
  assert.equal(merged.hotel.address, 'Official address');
  assert.deepEqual(merged.hotel.amenities, ['Pool']);
  assert.equal(merged.reviews.length, 1);
  assert.equal(merged.weddingInformation.length, 1);
  validateHotel(merged);
});

test('low-quality official domain titles do not replace a provider hotel name', () => {
  const hotel = { name: 'moonpalacecancun.com', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: null, amenities: [], heroImages: [] };
  const official = record('official', hotel);
  const expedia = record('expedia', { ...hotel, name: 'Moon Palace Cancun - All-Inclusive' });
  assert.equal(mergeSources([official, expedia]).hotel.name, 'Moon Palace Cancun - All-Inclusive');
});
