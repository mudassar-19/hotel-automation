const assert = require('node:assert/strict'); const fs = require('node:fs/promises'); const path = require('node:path'); const test = require('node:test');
const { basicAuth } = require('../backend/wordpress/auth'); const { WordPressClient } = require('../backend/wordpress/client'); const { roomMeta } = require('../backend/wordpress/rooms'); const { publishHotel, collectRemoteImages } = require('../backend/pipeline/publish-hotel');
const { smokeTest } = require('../backend/wordpress/smoke-roundtrip');

test('WordPress basic auth removes application-password spaces', () => { assert.equal(basicAuth('user', 'abcd efgh'), `Basic ${Buffer.from('user:abcdefgh').toString('base64')}`); });
test('WordPress client blocks writes unless explicitly enabled', async () => { const client = new WordPressClient({ baseUrl: 'https://wp.example', username: 'user', applicationPassword: 'pass', allowWrite: false, fetch: async () => new Response('{}') }); await assert.rejects(() => client.createPost('pages', { title: 'No' }), /writes are disabled/); });
test('room publisher maps enriched content to audited Pods keys', () => { const meta = roomMeta({ name: 'Suite', description: 'Source', included: ['Wi-Fi'], aiContent: { shortDescription: 'Short', seoDescription: 'Long', includedAmenities: ['Wi-Fi'], faqs: [{ question: 'Q?', answer: 'A.' }] } }); assert.equal(meta.room_title, 'Suite'); assert.equal(meta.whats_included_list_1, 'Wi-Fi'); assert.equal(meta.faq_question_1, 'Q?'); });
test('remote image collector deduplicates nested source images', () => { const values = collectRemoteImages({ hotel: { heroImages: ['https://img.example/a.jpg'] }, rooms: [{ images: [{ url: 'https://img.example/a.jpg' }] }] }); assert.equal(values.length, 1); });
test('WordPress smoke test creates, reads, and deletes its disposable draft', async () => { let deleted; const result = await smokeTest({ createPost: async () => ({ id: 77 }), getPost: async () => ({ id: 77 }), deletePost: async (_base, id) => { deleted = id; } }); assert.equal(result.verified, true); assert.equal(deleted, 77); });

test('full publishing pipeline is idempotent and produces a verified report', async () => {
  let id = 100; const posts = new Map(); const fake = {
    login: async () => ({ id: 6, name: 'Admin' }),
    request: async (route) => ({ data: route.includes('?') ? [] : {} }),
    findBySlug: async (base, slug) => base === 'pages' && slug === 'home' ? { id: 2492, slug, link: 'https://wp.example/' } : posts.get(`${base}:${slug}`) || null,
    upsertPost: async (base, slug, body) => { const key = `${base}:${slug}`; const existing = posts.get(key); const post = existing || { id: id += 1, slug, link: `https://wp.example/${slug}/` }; Object.assign(post, body); posts.set(key, post); return { action: existing ? 'updated' : 'created', post }; },
    updatePost: async (_base, postId, body) => ({ id: postId, link: postId === 2492 ? 'https://wp.example/' : `https://wp.example/${postId}/`, slug: postId === 2492 ? 'home' : String(postId), ...body }),
    getPost: async (base, postId) => ({ id: postId, status: 'draft', link: postId === 2492 ? 'https://wp.example/' : `https://wp.example/${base}/${postId}/`, featured_media: 0, meta: new Proxy({}, { get: () => '', has: () => true }) }),
    fetch: async () => ({ status: 200 }), allowWrite: true,
  };
  const reportFile = path.resolve('output/publish-report.test.json'); const outputFile = path.resolve('output/secrets-akumal.published.test.json');
  try {
    const report = await publishHotel('output/secrets-akumal.enriched.json', { client: fake, skipMedia: true, status: 'draft', reportFile, outputFile });
    assert.equal(report.status, 'verified'); assert.equal(report.counts.rooms, 13); assert.equal(report.counts.comparisons, 18);
    const second = await publishHotel('output/secrets-akumal.enriched.json', { client: fake, skipMedia: true, status: 'draft', reportFile, outputFile });
    assert.equal(second.actions.rooms.every((item) => item.action === 'updated'), true);
  } finally { await fs.rm(reportFile, { force: true }); await fs.rm(outputFile, { force: true }); }
});
