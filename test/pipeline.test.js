const assert = require('node:assert/strict');
const test = require('node:test');
const { processHotel } = require('../backend/pipeline/process-hotel');

function context() {
  const timestamp = new Date().toISOString();
  return {
    schemaVersion: '1.0.0', source: { url: 'https://example.com/', retrievedAt: timestamp },
    lifecycle: { status: 'scraped', createdAt: timestamp, updatedAt: timestamp, completedAt: null },
    hotel: { name: 'Example Hotel', brand: null, description: null, address: null, destination: null, latitude: null, longitude: null },
    images: [], amenities: [],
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
