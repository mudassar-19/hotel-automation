function compactValue(value) {
  if (typeof value === 'string') return value.length > 1000 ? `${value.slice(0, 1000)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 50).map(compactValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, compactValue(item)]));
  return value;
}
function compactEntity(item) { const { images, aiContent, ...facts } = item; if (typeof facts.description === 'string') facts.description = facts.description.slice(0, 800); return compactValue(facts); }
function summaryEntity(item) { const value = compactEntity(item); if (typeof value.description === 'string') value.description = value.description.slice(0, 250); return value; }
function compactRecord(record) {
  return {
    hotel: compactValue(record.hotel),
    rooms: (record.rooms || []).map(summaryEntity), restaurants: (record.restaurants || []).map(summaryEntity),
    weddingVenues: (record.weddingVenues || []).map(summaryEntity), meetingVenues: (record.meetingVenues || []).map(summaryEntity),
    weddingInformation: compactValue(record.weddingInformation || []), events: compactValue(record.events || []),
    reviews: compactValue(record.reviews || []), pricing: compactValue(record.pricing || []), comparisonHotels: compactValue(record.comparisonHotels || []),
    sources: (record.sources || []).map(({ type, url }) => ({ type, url })),
  };
}
module.exports = { compactRecord, compactEntity };
