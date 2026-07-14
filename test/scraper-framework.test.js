const assert = require('node:assert/strict');
const test = require('node:test');
const { detectSource, createScraper } = require('../backend/scraper');
const { mergeSources } = require('../backend/pipeline/merge-sources');
const { validateHotel } = require('../backend/validator/hotel-validator');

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
