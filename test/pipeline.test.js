const assert = require('node:assert/strict');
const test = require('node:test');
const { processHotel } = require('../backend/pipeline/process-hotel');

function context() {
  const timestamp = new Date().toISOString();
  return {
    schemaVersion: '1.1.0',
    source: { requestedUrl: 'https://example.com/', finalUrl: 'https://example.com/', canonicalUrl: null, httpStatus: 200, transport: 'playwright', retrievedAt: timestamp },
    lifecycle: { status: 'scraped', createdAt: timestamp, updatedAt: timestamp, completedAt: null },
    hotel: { name: 'Example Hotel', brand: null, description: null, address: null, destination: null, city: null, country: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, amenities: [], heroImages: [] },
    diagnostics: { jsonLdEntities: 0, invalidJsonLdBlocks: 0, warnings: [] },
  };
}

test('processHotel validates scraper output and completes a resumable run manifest', async () => {
  const result = await processHotel('https://example.com/', { scrape: async () => context() });
  assert.equal(result.run.status, 'verified');
  assert.equal(result.run.currentStage, 'validate');
  assert.equal(result.context.hotel.name, 'Example Hotel');
});

test('processHotel attaches failed run state to validation errors', async () => {
  await assert.rejects(
    () => processHotel('https://example.com/', { scrape: async () => ({ invalid: true }) }),
    (error) => error.run?.status === 'failed' && error.run?.error?.message.includes('Schema validation failed'),
  );
});
