const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { scrapeHotelName } = require('../backend/scraper/hotel-name');

test('Playwright scraper extracts and normalizes the first H1', async () => {
  const server = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<!doctype html><title>Fallback</title><h1>  Secrets   Akumal Riviera Maya </h1>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const result = await scrapeHotelName(`http://127.0.0.1:${server.address().port}/hotel`);
    assert.equal(result.name, 'Secrets Akumal Riviera Maya');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
