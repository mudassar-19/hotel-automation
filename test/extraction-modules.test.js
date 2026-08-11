const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const sharp = require('sharp');
const { normalizeRoom } = require('../backend/scraper/rooms');
const { normalizeRestaurant } = require('../backend/scraper/restaurants');
const { normalizeVenue } = require('../backend/scraper/venue-base');
const { discoverImages } = require('../backend/media/discover');
const { downloadImages } = require('../backend/media/download');
const { optimizeImages } = require('../backend/media/optimize');

test('entity normalizers preserve source facts and missing values', () => {
  const room = normalizeRoom({ name: 'Ocean Suite', slug: 'ocean-suite', text: 'Ocean Suite\n620 sq. ft. / Ocean View / 3 Guests\n1 King Bed', description: 'Official room description.', images: ['https://example.com/room.jpg'], url: 'https://example.com/room' });
  assert.deepEqual({ guests: room.guests, size: room.sizeSqFt, view: room.view }, { guests: 3, size: 620, view: 'Ocean View' });
  const restaurant = normalizeRestaurant({ name: 'Bordeaux', slug: 'bordeaux', text: 'Bordeaux\nFrench Restaurant\nHours: 6 PM - 10 PM\nServes: Dinner', description: 'French dining.', images: [], url: 'https://example.com/bordeaux' });
  assert.equal(restaurant.hours, '6 PM - 10 PM');
  assert.equal(restaurant.reservationRequired, null);
  const venue = normalizeVenue({ name: 'Garden Venue', slug: 'garden', text: 'Capacity: 80 Guests', description: 'Outdoor tropical garden.', images: [], url: 'https://example.com/garden' }, 'meeting');
  assert.equal(venue.capacity, 80);
  assert.equal(venue.setting, 'outdoor');
  assert.equal(venue.layout, null);
});

test('image pipeline discovers, downloads, and converts unique images to WebP', async () => {
  const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: '#336699' } }).png().toBuffer();
  const server = http.createServer((request, response) => { if (request.url === '/missing.png') { response.statusCode = 404; response.end(); return; } response.setHeader('content-type', 'image/png'); response.end(png); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'hotel-assets-'));
  try {
    const url = `http://127.0.0.1:${server.address().port}/image.png`;
    const discovered = discoverImages({ hotel: { heroImages: [url] }, rooms: [{ images: [url] }] });
    assert.equal(discovered.length, 1);
    discovered.push({ url: `http://127.0.0.1:${server.address().port}/missing.png`, referencedBy: '$.test' });
    const downloaded = await downloadImages(discovered, { root: path.join(root, 'originals') });
    assert.equal(downloaded.length, 1);
    const optimized = await optimizeImages(downloaded, { root: path.join(root, 'webp') });
    assert.equal(optimized[0].format, 'webp');
    assert.equal(optimized[0].width, 20);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
