const { uniqueBy } = require('../utils/extractor');

const PRIORITY = { official: 3, expedia: 2, destify: 1 };
function present(value) { return value !== null && value !== undefined && value !== '' && (!Array.isArray(value) || value.length); }
function meaningful(key, value) {
  if (!present(value)) return false;
  if (key === 'name' && /^(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\.[a-z]{2,})?$/i.test(value)) return false;
  if (key === 'name') {
    const words = value.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const generic = new Set(['all', 'inclusive', 'family', 'resort', 'hotel', 'spa', 'adults', 'only', 'experience', 'luxury']);
    if (words.length && words.filter((word) => generic.has(word)).length / words.length >= 0.6) return false;
  }
  return true;
}
function mergeHotel(records) {
  const ordered = [...records].sort((a, b) => PRIORITY[b.sources[0].type] - PRIORITY[a.sources[0].type]);
  const result = { ...ordered[0].hotel };
  for (const record of ordered.reverse()) for (const [key, value] of Object.entries(record.hotel)) if (meaningful(key, value)) result[key] = value;
  return result;
}
function mergeSources(records) {
  if (!records.length) throw new Error('At least one source record is required.');
  const primary = records.find((record) => record.sources[0].type === 'official') || records[0];
  const merge = (key, identity = (item) => item.slug || item.name || item.url) => uniqueBy(records.flatMap((record) => record[key] || []), identity);
  return {
    schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl: primary.sourceUrl,
    hotel: mergeHotel(records), rooms: merge('rooms'), restaurants: merge('restaurants'),
    weddingVenues: merge('weddingVenues'), meetingVenues: merge('meetingVenues'),
    imageAssets: merge('imageAssets', (item) => item.url), reviews: merge('reviews', (item) => `${item.sourceUrl}|${item.author}|${item.date}|${item.text}`),
    pricing: merge('pricing', (item) => `${item.sourceUrl}|${item.roomName}|${item.date}|${item.amount}`),
    weddingInformation: merge('weddingInformation', (item) => item.slug || item.name || item.title),
    events: merge('events', (item) => item.slug || item.name || item.title),
    sources: records.flatMap((record) => record.sources),
    validation: { valid: true, validatedAt: new Date().toISOString(), warnings: records.flatMap((record) => record.validation.warnings || []) },
  };
}
module.exports = { mergeSources };
