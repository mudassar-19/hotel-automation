const { loadPrompt } = require('../prompt-manager'); const { generateStructured } = require('../openai'); const { string, strings } = require('../schemas');
const { compactRecord } = require('../context');
const schema = { type: 'object', additionalProperties: false, required: ['heroTitle', 'heroSubtitle', 'overview', 'whyChoose', 'highlights', 'about', 'amenitiesSummary', 'nearbyAttractions', 'ctas'], properties: { heroTitle: string, heroSubtitle: string, overview: string, whyChoose: string, highlights: strings, about: string, amenitiesSummary: string, nearbyAttractions: string, ctas: strings } };
async function generateHotel(record, options = {}) { record.homepage = await generateStructured({ prompt: await loadPrompt('hotel/homepage', { record: compactRecord(record) }), schema, schemaName: 'homepage_content', ...options }); return record; }
module.exports = { generateHotel };
