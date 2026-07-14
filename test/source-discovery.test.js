const assert = require('node:assert/strict');
const test = require('node:test');
const { discoverSources, nameScore, allowed } = require('../backend/scraper/source-discovery');

test('source discovery finds matching provider URLs from one input URL', async () => {
  const searchHtml = async (query) => query.includes('expedia')
    ? '<a href="https://www.expedia.com/Akumal-Hotels-Secrets-Akumal-Riviera-Maya.h10489505.Hotel-Information">Expedia</a>'
    : '<a href="https://destify.com/destinations/mexico/riviera-maya/secrets-akumal/">Destify</a>';
  const found = await discoverSources('https://secretsakumalresort.com/', 'Secrets Akumal Riviera Maya', { searchHtml });
  assert.equal(found.official, 'https://secretsakumalresort.com/');
  assert.match(found.expedia, /expedia\.com/);
  assert.match(found.destify, /destify\.com/);
});

test('source matching rejects OTA pages as official candidates', () => {
  assert.ok(nameScore('Secrets Akumal Riviera Maya', 'secrets-akumal-riviera-maya') >= 0.75);
  assert.equal(nameScore('Moon Palace Cancun', 'https://www.moonpalacecancun.com/'), 1);
  assert.equal(allowed('https://www.expedia.com/hotel', 'official'), false);
  assert.equal(allowed('https://www.hyatt.com/resort', 'official'), true);
});
