const { loadPrompt } = require('../prompt-manager'); const { generateStructured } = require('../openai'); const { string } = require('../schemas');
const { compactRecord } = require('../context');
const schema = { type: 'object', additionalProperties: false, required: ['metaTitle', 'metaDescription', 'focusKeyword', 'slug', 'openGraphTitle', 'openGraphDescription'], properties: { metaTitle: string, metaDescription: string, focusKeyword: string, slug: string, openGraphTitle: string, openGraphDescription: string } };
async function generateSeo(record, options = {}) { record.seo = await generateStructured({ prompt: await loadPrompt('seo/hotel', { record: compactRecord(record) }), schema, schemaName: 'hotel_seo', ...options }); return record; }
module.exports = { generateSeo };
