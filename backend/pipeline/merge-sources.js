const { uniqueBy } = require('../utils/extractor');
const { isEntityCard, cleanEntityName } = require('../scraper/official/generic');
const { inferExpediaHotelName } = require('../scraper/expedia');
const { annotateCompleteness } = require('../validator/completeness');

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
  if (!meaningful('name', result.name)) {
    const expediaUrl = records.find((record) => record.sources?.[0]?.type === 'expedia')?.sourceUrl || records.find((record) => record.sources?.[0]?.type === 'expedia')?.sources?.[0]?.url;
    if (expediaUrl) result.name = inferExpediaHotelName(expediaUrl) || result.name;
  }
  return result;
}
function sourceType(record) {
  return record.sources?.[0]?.type || 'scraped';
}
function sourceUrl(record) {
  return record.sourceUrl || record.sources?.[0]?.url || '';
}
function sourceInventory(records, key) {
  return records.map((record) => ({
    sourceType: sourceType(record),
    sourceUrl: sourceUrl(record),
    [key]: record[key] || [],
  })).filter((item) => item[key].length);
}
function galleryItem(asset, category, index, record) {
  return {
    id: `${sourceType(record)}-${category}-${index + 1}`,
    category,
    title: `${category[0].toUpperCase()}${category.slice(1)} image ${index + 1}`,
    description: `${category[0].toUpperCase()}${category.slice(1)} image from ${sourceType(record)}`,
    url: asset.url || asset,
    sourceType: asset.sourceType || sourceType(record),
    sourceUrl: sourceUrl(record),
  };
}
function mergeGallery(records, key, fallbackCategory = null) {
  const explicit = records.flatMap((record) => (record[key] || []).map((item) => ({ ...item, sourceType: item.sourceType || sourceType(record), sourceUrl: item.sourceUrl || sourceUrl(record) })));
  if (explicit.length) return uniqueBy(explicit, (item) => item.url || item.image || item.id || item.slug || item.name);
  if (!fallbackCategory) return [];
  return uniqueBy(records.flatMap((record) => (record.imageAssets || []).slice(0, 16).map((asset, index) => galleryItem(asset, fallbackCategory, index, record))), (item) => item.url);
}
function mergeSources(records) {
  if (!records.length) throw new Error('At least one source record is required.');
  const primary = records.find((record) => record.sources[0].type === 'official') || records[0];
  const cleanEntity = (item) => {
    const name = cleanEntityName(item.name);
    return { ...item, name, slug: item.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') };
  };
  const mergeEntities = (key, category) => uniqueBy(records.flatMap((record) => record[key] || []).map(cleanEntity).filter((item) => isEntityCard(category, item)), (item) => item.slug || item.name || item.url);
  const merge = (key, identity = (item) => item.slug || item.name || item.url) => uniqueBy(records.flatMap((record) => record[key] || []), identity);
  const merged = {
    schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl: primary.sourceUrl,
    hotel: mergeHotel(records), rooms: mergeEntities('rooms', 'rooms'), restaurants: mergeEntities('restaurants', 'restaurants'),
    weddingVenues: mergeEntities('weddingVenues', 'weddingVenues'), meetingVenues: mergeEntities('meetingVenues', 'meetingVenues'),
    imageAssets: merge('imageAssets', (item) => item.url), reviews: merge('reviews', (item) => `${item.sourceUrl}|${item.author}|${item.date}|${item.text}`),
    pricing: merge('pricing', (item) => `${item.sourceUrl}|${item.roomName}|${item.date}|${item.amount}`),
    weddingInformation: merge('weddingInformation', (item) => item.slug || item.name || item.title),
    events: merge('events', (item) => item.slug || item.name || item.title),
    roomInventories: sourceInventory(records, 'rooms'),
    restaurantInventories: sourceInventory(records, 'restaurants'),
    weddingInventories: sourceInventory(records, 'weddingVenues'),
    meetingInventories: sourceInventory(records, 'meetingVenues'),
    homeGallery: mergeGallery(records, 'homeGallery', 'home'),
    diningGallery: mergeGallery(records, 'diningGallery'),
    activityGallery: mergeGallery(records, 'activityGallery'),
    spaGallery: mergeGallery(records, 'spaGallery'),
    weddingGallery: mergeGallery(records, 'weddingGallery'),
    eventGallery: mergeGallery(records, 'eventGallery'),
    sources: records.flatMap((record) => record.sources),
    blocked: records.some((record) => record.blocked === true),
    blockReasons: [...new Set(records.flatMap((record) => record.blockReasons || []))],
    validation: { valid: true, validatedAt: new Date().toISOString(), warnings: records.flatMap((record) => record.validation.warnings || []) },
  };
  annotateCompleteness(merged);
  return merged;
}
module.exports = { mergeSources };
