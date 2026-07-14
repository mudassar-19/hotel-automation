const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Ajv2020 = require('ajv/dist/2020');

const root = path.resolve(__dirname, '..');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'backend/data/hotel.schema.json'), 'utf8'));
const hotel = JSON.parse(fs.readFileSync(path.join(root, 'output/secrets-akumal.json'), 'utf8'));

test('Secrets Akumal record satisfies the master schema', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  const valid = validate(hotel);
  assert.equal(valid, true, JSON.stringify(validate.errors, null, 2));
});

test('Secrets Akumal record contains the complete mapped inventory', () => {
  assert.equal(hotel.rooms.length, 13);
  assert.equal(hotel.restaurants.length, 16);
  assert.equal(hotel.eventVenues.length, 12);
  assert.equal(hotel.articles.length, 10);
  assert.equal(hotel.comparisonHotels.length, 18);
  assert.ok(hotel.images.length >= 8);
  assert.ok(hotel.faqs.length >= 8);
});

test('WordPress IDs and entity slugs are unique within each collection', () => {
  for (const collection of [hotel.rooms, hotel.restaurants, hotel.articles, hotel.comparisonHotels]) {
    const ids = collection.map((item) => item.wordpress.id);
    const slugs = collection.map((item) => item.wordpress.slug);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(slugs).size, slugs.length);
  }
});
