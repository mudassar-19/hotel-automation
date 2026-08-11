const { generateRooms } = require('./generators/rooms'); const { generateRestaurants } = require('./generators/restaurants');
const { generateWeddings } = require('./generators/weddings'); const { generateMeetings } = require('./generators/meetings');
const { generateHotel } = require('./generators/hotel'); const { generateFaq } = require('./generators/faq');
const { generateBlogs } = require('./generators/blogs'); const { generateComparisons } = require('./generators/comparison'); const { generateSeo } = require('./generators/seo');
const { validateEnrichedHotel } = require('./validator');
const { resolveModel } = require('./openai');
const { slugify } = require('../utils/extractor');

function normalizeInput(input) {
  const record = structuredClone(input); const normalize = (item) => ({ ...item, slug: item.slug || item.wordpress?.slug || slugify(item.name) });
  record.rooms = (record.rooms || []).map(normalize); record.restaurants = (record.restaurants || []).map(normalize);
  if (!record.weddingVenues || !record.meetingVenues) {
    const events = (record.eventVenues || []).map((item) => ({ ...normalize(item), sourceUrl: item.sourceUrl || item.sourceUrls?.[0] || record.sources?.[0], setting: item.setting || null, layout: item.layout || null }));
    record.weddingVenues ||= events.filter((item) => item.uses?.includes('wedding'));
    record.meetingVenues ||= events.filter((item) => item.uses?.includes('meeting'));
  }
  record.weddingVenues = (record.weddingVenues || []).map(normalize); record.meetingVenues = (record.meetingVenues || []).map(normalize);
  return record;
}

async function enrichHotel(input, options = {}) {
  // Fail fast before running any of the 13+ AI calls if the model is not configured.
  const model = resolveModel(options.model);
  const record = normalizeInput(input); const shared = { client: options.client, model };
  for (const generate of [generateRooms, generateRestaurants, generateWeddings, generateMeetings, generateHotel, generateBlogs, generateComparisons, generateFaq, generateSeo]) await generate(record, shared);
  record.ai = { model, enrichedAt: new Date().toISOString(), generatedContentOnly: true };
  validateEnrichedHotel(record); return record;
}
module.exports = { enrichHotel, normalizeInput };
