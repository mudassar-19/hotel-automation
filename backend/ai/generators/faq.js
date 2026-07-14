const { loadPrompt } = require('../prompt-manager'); const { generateStructured } = require('../openai'); const { faq } = require('../schemas');
const { compactRecord } = require('../context');
const schema = { type: 'object', additionalProperties: false, required: ['faqs'], properties: { faqs: { type: 'array', items: faq } } };
async function generateFaq(record, options = {}) { record.faqs = (await generateStructured({ prompt: await loadPrompt('faq/hotel', { record: compactRecord(record) }), schema, schemaName: 'hotel_faqs', ...options })).faqs; return record; }
module.exports = { generateFaq };
