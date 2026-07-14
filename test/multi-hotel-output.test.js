const assert = require('node:assert/strict');
const test = require('node:test');
const { validateHotel } = require('../backend/validator/hotel-validator');

const secrets = require('../output/hotel.json');
const breathless = require('../output/week2-breathless.json');
const hyatt = require('../output/week2-hyatt-ziva.json');

test('Week 2 generated records validate across three hotel sites', () => {
  for (const record of [secrets, breathless, hyatt]) {
    validateHotel(record);
    assert.match(record.hotel.name, /Secrets Akumal|Breathless Cancun Soul|Hyatt Ziva Cancun/i);
    assert.ok(record.imageAssets.every((asset, index, values) => values.findIndex((item) => item.url === asset.url) === index));
  }
});

test('multi-site audit reports extraction completeness accurately', () => {
  assert.deepEqual([secrets.rooms.length, secrets.restaurants.length, secrets.weddingVenues.length, secrets.meetingVenues.length], [13, 16, 12, 12]);
  assert.deepEqual([breathless.rooms.length, breathless.restaurants.length, breathless.weddingVenues.length, breathless.meetingVenues.length], [9, 20, 9, 9]);
  assert.ok(hyatt.validation.warnings.includes('No rooms were discovered.'));
  assert.ok(hyatt.validation.warnings.includes('No restaurants were discovered.'));
});
