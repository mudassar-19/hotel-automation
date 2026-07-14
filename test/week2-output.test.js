const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const hotel = require('../output/hotel.json');
const { validateHotel } = require('../backend/validator/hotel-validator');

test('generated Week 2 hotel.json is valid and complete for Secrets Akumal', () => {
  validateHotel(hotel);
  assert.equal(hotel.rooms.length, 13);
  assert.equal(hotel.restaurants.length, 16);
  assert.equal(hotel.weddingVenues.length, 12);
  assert.equal(hotel.meetingVenues.length, 12);
  assert.equal(hotel.imageAssets.length, 80);
  assert.ok(hotel.imageAssets.every((asset) => asset.url.startsWith('http')));
  assert.ok(hotel.imageAssets.every((asset) => !asset.localPath || !path.isAbsolute(asset.localPath)));
});
