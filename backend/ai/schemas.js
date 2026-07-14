const string = { type: 'string' }; const strings = { type: 'array', items: string };
const faq = { type: 'object', additionalProperties: false, required: ['question', 'answer'], properties: { question: string, answer: string } };
const seo = { type: 'object', additionalProperties: false, required: ['title', 'description', 'focusKeyword'], properties: { title: string, description: string, focusKeyword: string } };
const entityContent = { type: 'object', additionalProperties: false, required: ['slug', 'seoDescription', 'shortDescription', 'highlights', 'bestFor', 'faqs', 'seo'], properties: { slug: string, seoDescription: string, shortDescription: string, highlights: strings, bestFor: strings, faqs: { type: 'array', items: faq }, seo } };
const entityBatch = { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: entityContent } } };
module.exports = { string, strings, faq, seo, entityBatch };
