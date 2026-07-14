const { loadPrompt } = require('../prompt-manager'); const { generateStructured } = require('../openai'); const { string, strings, seo } = require('../schemas');
const { compactRecord } = require('../context');
const blog = { type: 'object', additionalProperties: false, required: ['title', 'slug', 'excerpt', 'sections', 'seo'], properties: { title: string, slug: string, excerpt: string, sections: strings, seo } };
const schema = { type: 'object', additionalProperties: false, required: ['blogs'], properties: { blogs: { type: 'array', items: blog } } };
async function generateBlogs(record, options = {}) { record.blogs = (await generateStructured({ prompt: await loadPrompt('blogs/guides', { record: compactRecord(record) }), schema, schemaName: 'hotel_blogs', ...options })).blogs; return record; }
module.exports = { generateBlogs };
