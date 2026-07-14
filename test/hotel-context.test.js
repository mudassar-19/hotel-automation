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
    })}</script></head><body><h1>Fallback Hotel</h1></body></html>`;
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
    assert.equal(context.hotel.latitude, 20.1);
    assert.deepEqual(context.amenities, ['Wi-Fi']);
    assert.equal(context.images.length, 2);
    assert.equal(context.lifecycle.status, 'scraped');
    assert.equal('wordpress' in context, false);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
