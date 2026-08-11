const assert = require('node:assert/strict');
const test = require('node:test');
const { scoreCompleteness, annotateCompleteness, IMAGE_MIN } = require('../backend/validator/completeness');
const { validateHotel } = require('../backend/validator/hotel-validator');
const { mergeSources } = require('../backend/pipeline/merge-sources');

const emptyHotel = {
  name: 'Hotel', brand: null, destination: null, city: null, country: null, address: null,
  phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null },
  description: null, amenities: [], heroImages: [],
};

function room(slug) {
  return { name: slug, slug, description: null, images: ['https://img.example/r.jpg'], sourceUrl: 'https://official.example/hotel', guests: 2, beds: [], sizeSqFt: 400, view: null, amenities: [] };
}
function restaurant(slug) {
  return { name: slug, slug, description: null, images: ['https://img.example/d.jpg'], sourceUrl: 'https://official.example/hotel', cuisine: null, dressCode: null, reservationRequired: null, hours: null, serves: null };
}
function venue(slug) {
  return { name: slug, slug, description: null, images: ['https://img.example/w.jpg'], sourceUrl: 'https://official.example/hotel', capacity: null, setting: null };
}
function images(n) {
  return Array.from({ length: n }, (_value, index) => ({ url: `https://img.example/${index}.jpg`, referencedBy: '$' }));
}
function record(additions = {}) {
  return {
    schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl: 'https://official.example/hotel',
    hotel: { ...emptyHotel }, rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [],
    reviews: [], pricing: [], weddingInformation: [],
    sources: [{ type: 'official', url: 'https://official.example/hotel', retrievedAt: new Date().toISOString() }],
    validation: { valid: true, validatedAt: new Date().toISOString(), warnings: [] }, ...additions,
  };
}

test('a rich scrape is graded complete', () => {
  const result = scoreCompleteness(record({
    rooms: [room('a'), room('b')], restaurants: [restaurant('c')], weddingVenues: [venue('d')], imageAssets: images(40),
  }));
  assert.equal(result.status, 'complete');
  assert.deepEqual(result.reasons, []);
  assert.ok(result.score > 0 && result.score <= 100);
  assert.deepEqual(result.counts, { rooms: 2, restaurants: 1, venues: 1, images: 40 });
});

test('a schema-valid record with a name but no entities is graded empty', () => {
  const bare = record({ imageAssets: images(40) });
  validateHotel(bare); // proves it passes SHAPE validation today
  const result = scoreCompleteness(bare);
  assert.equal(result.status, 'empty');
  assert.equal(result.counts.rooms, 0);
  assert.ok(result.reasons.some((reason) => /no rooms, restaurants, or venues/i.test(reason)));
  assert.ok(result.reasons.some((reason) => /re-scrape/i.test(reason)));
});

test('rooms empty but venues present is partial, not empty', () => {
  const result = scoreCompleteness(record({ weddingVenues: [venue('a'), venue('b')], imageAssets: images(40) }));
  assert.equal(result.status, 'partial');
  assert.ok(result.reasons.some((reason) => /no rooms were extracted/i.test(reason)));
});

test('rooms present but both restaurants and venues empty is partial', () => {
  const result = scoreCompleteness(record({ rooms: [room('a'), room('b')], imageAssets: images(40) }));
  assert.equal(result.status, 'partial');
  assert.ok(result.reasons.some((reason) => /both restaurants and venues were empty/i.test(reason)));
});

test('too few images downgrades an otherwise complete scrape to partial', () => {
  const result = scoreCompleteness(record({
    rooms: [room('a')], restaurants: [restaurant('c')], weddingVenues: [venue('d')], imageAssets: images(IMAGE_MIN - 1),
  }));
  assert.equal(result.status, 'partial');
  assert.ok(result.reasons.some((reason) => new RegExp(`at least ${IMAGE_MIN}`).test(reason)));
});

test('image count at the threshold is acceptable', () => {
  const result = scoreCompleteness(record({
    rooms: [room('a')], restaurants: [restaurant('c')], weddingVenues: [venue('d')], imageAssets: images(IMAGE_MIN),
  }));
  assert.equal(result.status, 'complete');
});

test('annotateCompleteness attaches a schema-valid completeness field', () => {
  const bare = annotateCompleteness(record({
    rooms: [room('a')], restaurants: [restaurant('c')], weddingVenues: [venue('d')], imageAssets: images(40),
  }));
  assert.equal(bare.completeness.status, 'complete');
  assert.doesNotThrow(() => validateHotel(bare));
});

test('mergeSources annotates the merged record with completeness', () => {
  const official = record({ rooms: [room('a')], restaurants: [restaurant('c')], imageAssets: images(40) });
  const merged = mergeSources([official]);
  assert.ok(merged.completeness);
  assert.ok(['complete', 'partial', 'empty'].includes(merged.completeness.status));
  assert.doesNotThrow(() => validateHotel(merged));
});
