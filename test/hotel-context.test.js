const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { buildHotelContext } = require('../backend/scraper/hotel-context');
const { validateHotelContext } = require('../backend/pipeline/validate');

test('context builder extracts normalized CMS-independent hotel data', async () => {
  const fixture = `<!doctype html><html><head>
    <meta name="description" content="Fallback description">
    <meta property="og:image" content="https://example.com/hero.webp">
    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Hotel', name: 'Example Resort',
      brand: { '@type': 'Brand', name: 'Example Brand' }, description: 'Official description',
      address: { '@type': 'PostalAddress', streetAddress: '1 Beach Road', addressLocality: 'Akumal', addressRegion: 'Quintana Roo', postalCode: '77760', addressCountry: 'MX' },
      geo: { '@type': 'GeoCoordinates', latitude: 20.1, longitude: -87.4 },
      amenityFeature: [{ '@type': 'LocationFeatureSpecification', name: 'Wi-Fi', value: true }],
      image: ['https://example.com/hero.webp', 'https://example.com/pool.webp'],
    })}</script></head><body><a href="tel:+529841234567">Call</a><a href="mailto:hotel@example.com">Email</a><h1>Fallback Hotel</h1><p>Check-in: 3:00 PM</p><p>Check-out: 12:00 PM</p></body></html>`;
  const server = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(fixture);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const context = await buildHotelContext(`http://127.0.0.1:${server.address().port}/`);
    validateHotelContext(context);
    assert.equal(context.hotel.name, 'Example Resort');
    assert.equal(context.hotel.brand, 'Example Brand');
    assert.equal(context.hotel.destination, 'Akumal');
    assert.equal(context.hotel.country, 'MX');
    assert.equal(context.hotel.phone, '+529841234567');
    assert.equal(context.hotel.email, 'hotel@example.com');
    assert.equal(context.hotel.coordinates.latitude, 20.1);
    assert.deepEqual(context.hotel.amenities, ['Wi-Fi']);
    assert.equal(context.hotel.heroImages.length, 2);
    assert.equal(context.source.httpStatus, 200);
    assert.equal(context.source.transport, 'playwright');
    assert.equal(context.diagnostics.warnings.length, 0);
    assert.equal(context.lifecycle.status, 'scraped');
    assert.equal('wordpress' in context, false);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('context builder uses metadata fallback and reports malformed structured data', async () => {
  const server = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<title>Fallback Resort</title><meta property="og:description" content="A resort"><script type="application/ld+json">{bad json</script><h1>Fallback Resort</h1>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const context = await buildHotelContext(`http://127.0.0.1:${server.address().port}/`);
    validateHotelContext(context);
    assert.equal(context.hotel.name, 'Fallback Resort');
    assert.equal(context.hotel.description, 'A resort');
    assert.equal(context.diagnostics.invalidJsonLdBlocks, 1);
    assert.ok(context.diagnostics.warnings.length >= 2);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('context builder rejects soft anti-bot pages returned with HTTP 200', async () => {
  const server = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<title>We’re sorry.</title><h1>We’re sorry.</h1>');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await assert.rejects(
      () => buildHotelContext(`http://127.0.0.1:${server.address().port}/`),
      (error) => error.code === 'SCRAPER_BLOCKED' && error.httpStatus === 200,
    );
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
