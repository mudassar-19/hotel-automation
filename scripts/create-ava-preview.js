const fs = require('node:fs');
const path = require('node:path');
const { isEntityCard } = require('../backend/scraper/official/generic');

const source = path.resolve('recovery/ava-before-wpe-provision-failure/hotel.enriched.json');
const target = path.resolve('public/ava-hotel.cleaned.json');
const record = JSON.parse(fs.readFileSync(source, 'utf8'));

function cleanEntityList(key, category) {
  const seen = new Set();
  record[key] = (record[key] || [])
    .map((item) => ({ ...item, name: String(item.name || '').replace(/^View all photos for\s+/i, '').trim() }))
    .filter((item) => isEntityCard(category, item))
    .filter((item) => {
      const id = String(item.slug || item.name || '').toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

cleanEntityList('rooms', 'rooms');
cleanEntityList('restaurants', 'restaurants');
cleanEntityList('weddingVenues', 'weddingVenues');
cleanEntityList('meetingVenues', 'meetingVenues');
record._localPreview = { generatedAt: new Date().toISOString(), sourceFile: source };

fs.writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`);
console.log(JSON.stringify({
  target,
  hotel: record.hotel?.name,
  rooms: record.rooms.length,
  restaurants: record.restaurants.length,
  weddings: record.weddingVenues.length,
  meetings: record.meetingVenues.length,
}, null, 2));
