const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { detectBlock, detectBlockInHtml } = require('../backend/scraper/block-detection');
const { buildHotelContext } = require('../backend/scraper/hotel-context');
const { scoreCompleteness } = require('../backend/validator/completeness');
const { isEntityName, isEntityCard } = require('../backend/scraper/official/generic');

test('detectBlock flags anti-bot HTTP status codes', () => {
  assert.equal(detectBlock({ httpStatus: 429 }).blocked, true);
  assert.match(detectBlock({ httpStatus: 429 }).reason, /HTTP 429/);
  assert.equal(detectBlock({ httpStatus: 403 }).blocked, true);
  assert.equal(detectBlock({ httpStatus: 503 }).blocked, true);
  assert.equal(detectBlock({ httpStatus: 200, identity: 'Grand Fiesta Americana Coral Beach', bodyText: 'A beautiful beachfront resort with rooms, dining, and a spa. '.repeat(40) }).blocked, false);
});

test('detectBlock flags soft-block challenge pages served with HTTP 200', () => {
  assert.equal(detectBlock({ httpStatus: 200, identity: 'Just a moment...' }).blocked, true);
  assert.equal(detectBlock({ httpStatus: 200, identity: 'Verify you are human' }).blocked, true);
  assert.equal(detectBlock({ httpStatus: 200, identity: 'Access Denied' }).blocked, true);
  assert.equal(detectBlock({ httpStatus: 200, identity: 'We’re sorry.' }).blocked, true);
  assert.equal(detectBlockInHtml('<title>Just a moment...</title><body>Enable JavaScript and cookies to continue</body>').blocked, true);
  assert.equal(detectBlockInHtml('<title>Secrets Akumal Resort & Spa</title><h1>Welcome</h1><p>Rooms and suites, dining, weddings.</p>').blocked, false);
});

test('buildHotelContext rejects an HTTP 429 rate-limited page with a block error', async () => {
  const server = http.createServer((_request, response) => {
    response.statusCode = 429;
    response.setHeader('content-type', 'text/html');
    response.end('<title>Too Many Requests</title><h1>Rate limited</h1>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await assert.rejects(
      () => buildHotelContext(`http://127.0.0.1:${server.address().port}/`),
      (error) => error.code === 'SCRAPER_BLOCKED' && error.httpStatus === 429 && /HTTP 429/.test(error.blockReason),
    );
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});

test('completeness surfaces block reasons rather than a bare empty result', () => {
  const blockedEmpty = scoreCompleteness({
    rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [],
    blocked: true, blockReasons: ['Official site returned HTTP 429 (anti-bot block or rate limit).'],
  });
  assert.equal(blockedEmpty.status, 'empty');
  assert.equal(blockedEmpty.blocked, true);
  assert.ok(blockedEmpty.reasons.some((reason) => /Source blocked: .*HTTP 429/.test(reason)));
});

test('a blocked source is never reported as a clean complete scrape', () => {
  const arr = (n) => Array.from({ length: n }, (_v, i) => ({ url: `https://img.example/${i}.jpg` }));
  const blockedButFull = scoreCompleteness({
    rooms: arr(10), restaurants: arr(10), weddingVenues: arr(10), meetingVenues: arr(10), imageAssets: arr(40),
    blocked: true, blockReasons: ['Official site served an anti-bot / challenge page.'],
  });
  assert.equal(blockedButFull.status, 'partial');
  assert.ok(blockedButFull.reasons.some((reason) => /Source blocked/.test(reason)));
});

test('generic classifier no longer drops real accommodation types (false negatives)', () => {
  assert.equal(isEntityName('rooms', 'Overwater Bungalow'), true);
  assert.equal(isEntityName('rooms', 'Garden Villa'), true);
  assert.equal(isEntityName('rooms', 'Beachfront Casita'), true);
  assert.equal(isEntityName('rooms', 'Deluxe King'), true);
  assert.equal(isEntityCard('rooms', { name: 'Garden Villa', description: 'Private villa with plunge pool', images: ['https://img.example/villa.jpg'] }), true);
  // Regressions must still be filtered out
  assert.equal(isEntityName('rooms', 'Browse Other Accommodations'), false);
});

test('generic classifier keeps beachfront dining and extra venue types', () => {
  assert.equal(isEntityName('restaurants', 'Oceanfront Grill'), true);
  assert.equal(isEntityCard('restaurants', { name: 'Oceanfront Grill', description: 'Beachfront seafood grill and bar' }), true);
  assert.equal(isEntityName('weddingVenues', 'Sunset Pergola'), true);
  assert.equal(isEntityName('meetingVenues', 'Grand Hall'), true);
  // Regressions must still be filtered out
  assert.equal(isEntityName('weddingVenues', 'Luxe Package'), false);
});
