const { loadPrompt } = require('../prompt-manager'); const { generateStructured } = require('../openai'); const { string, strings, seo } = require('../schemas');
const { compactRecord } = require('../context');
const item = { type: 'object', additionalProperties: false, required: ['competitor', 'summary', 'pros', 'cons', 'recommendation', 'seo'], properties: { competitor: string, summary: string, pros: strings, cons: strings, recommendation: string, seo } };
const schema = { type: 'object', additionalProperties: false, required: ['comparisons'], properties: { comparisons: { type: 'array', items: item } } };
async function generateComparisons(record, options = {}) {
  const hotels = record.comparisonHotels || []; if (!hotels.length) { record.comparisons = []; return record; }
  const results = []; const size = options.comparisonBatchSize || 6;
  for (let index = 0; index < hotels.length; index += size) {
    const context = { hotel: compactRecord(record).hotel, comparisonHotels: hotels.slice(index, index + size) };
    results.push(...(await generateStructured({ prompt: await loadPrompt('comparison/hotels', { record: context }), schema, schemaName: 'hotel_comparisons', ...options })).comparisons);
  }
  const normalized = (value) => String(value || '').normalize('NFKD').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const missing = hotels.filter((hotel) => !results.some((item) => normalized(item.competitor) === normalized(hotel.hotelName || hotel.name)));
  if (missing.length) { const context = { hotel: compactRecord(record).hotel, comparisonHotels: missing }; results.push(...(await generateStructured({ prompt: await loadPrompt('comparison/hotels', { record: context }), schema, schemaName: 'hotel_comparisons', ...options })).comparisons); }
  record.comparisons = results; return record;
}
module.exports = { generateComparisons };
