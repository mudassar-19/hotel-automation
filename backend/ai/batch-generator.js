const { generateRooms } = require('./generators/rooms'); const { generateRestaurants } = require('./generators/restaurants');
const { generateWeddings } = require('./generators/weddings'); const { generateMeetings } = require('./generators/meetings');
const { generateHotel } = require('./generators/hotel'); const { generateFaq } = require('./generators/faq');
const { generateBlogs } = require('./generators/blogs'); const { generateComparisons } = require('./generators/comparison'); const { generateSeo } = require('./generators/seo');
const { validateEnrichedHotel } = require('./validator');

async function enrichHotel(input, options = {}) {
  const record = structuredClone(input); const shared = { client: options.client, model: options.model };
  for (const generate of [generateRooms, generateRestaurants, generateWeddings, generateMeetings, generateHotel, generateBlogs, generateComparisons, generateFaq, generateSeo]) await generate(record, shared);
  record.ai = { model: options.model || process.env.OPENAI_MODEL || 'gpt-4o-mini', enrichedAt: new Date().toISOString(), generatedContentOnly: true };
  validateEnrichedHotel(record); return record;
}
module.exports = { enrichHotel };
