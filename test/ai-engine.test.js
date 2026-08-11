const assert = require('node:assert/strict'); const test = require('node:test');
const { generateStructured, resolveModel } = require('../backend/ai/openai'); const { enrichHotel, normalizeInput } = require('../backend/ai/batch-generator'); const { loadPrompt } = require('../backend/ai/prompt-manager');

const outputs = {
  homepage_content: { heroTitle: 'Hotel', heroSubtitle: 'Stay', overview: 'Overview', whyChoose: 'Why', highlights: [], about: 'About', amenitiesSummary: 'Amenities', nearbyAttractions: 'Nearby', ctas: [] },
  hotel_blogs: { blogs: [{ title: 'Guide', slug: 'guide', excerpt: 'Excerpt', sections: ['Section'], seo: { title: 'Guide', description: 'Description', focusKeyword: 'guide' } }] }, hotel_comparisons: { comparisons: [] }, hotel_faqs: { faqs: Array.from({ length: 5 }, (_, index) => ({ question: `Question ${index}`, answer: 'Answer' })) },
  hotel_seo: { metaTitle: 'Hotel', metaDescription: 'Description', focusKeyword: 'hotel', slug: 'hotel', openGraphTitle: 'Hotel', openGraphDescription: 'Description' },
};
function fakeClient() { return { responses: { create: async (request) => ({ output_text: JSON.stringify(outputs[request.text.format.name]), model: request.model, usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 } }) } }; }

test('OpenAI service requests strict structured output', async () => {
  let captured; const client = { responses: { create: async (request) => { captured = request; return { output_text: '{"ok":true}', model: 'test', usage: {} }; } } };
  const result = await generateStructured({ prompt: 'test', schema: { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'boolean' } } }, schemaName: 'test_schema', client, model: 'test' });
  assert.equal(result.ok, true); assert.equal(captured.text.format.strict, true);
});
test('prompt manager loads templates outside application code', async () => { assert.match(await loadPrompt('seo/hotel', { record: { hotel: { name: 'Example' } } }), /Example/); });
test('batch engine enriches and validates a hotel with empty entity collections', async () => {
  const record = { hotel: { name: 'Example' }, rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [] };
  const enriched = await enrichHotel(record, { client: fakeClient(), model: 'test' });
  assert.equal(enriched.seo.slug, 'hotel'); assert.equal(enriched.ai.model, 'test');
});
test('resolveModel fails fast with a clear error when OPENAI_MODEL is unset', () => {
  const original = process.env.OPENAI_MODEL;
  delete process.env.OPENAI_MODEL;
  try {
    assert.throws(() => resolveModel(), /OPENAI_MODEL is not set/);
    assert.equal(resolveModel('gpt-5.4-mini'), 'gpt-5.4-mini');
  } finally {
    if (original === undefined) delete process.env.OPENAI_MODEL; else process.env.OPENAI_MODEL = original;
  }
});
test('enrichHotel fails fast before making any AI call when no model is configured', async () => {
  const original = process.env.OPENAI_MODEL;
  delete process.env.OPENAI_MODEL;
  let called = false;
  const client = { responses: { create: async () => { called = true; return { output_text: '{}', model: 'x', usage: {} }; } } };
  try {
    await assert.rejects(
      () => enrichHotel({ hotel: { name: 'X' }, rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [] }, { client }),
      /OPENAI_MODEL is not set/,
    );
    assert.equal(called, false);
  } finally {
    if (original === undefined) delete process.env.OPENAI_MODEL; else process.env.OPENAI_MODEL = original;
  }
});
test('legacy Week 2 record is normalized for the exact milestone command', () => {
  const normalized = normalizeInput({ rooms: [{ name: 'Room', wordpress: { slug: 'room' } }], restaurants: [], eventVenues: [{ name: 'Terrace', uses: ['meeting', 'wedding'], wordpress: { slug: 'terrace' }, sourceUrls: ['https://hotel.example/terrace'] }] });
  assert.equal(normalized.rooms[0].slug, 'room'); assert.equal(normalized.weddingVenues.length, 1); assert.equal(normalized.meetingVenues.length, 1);
});
