const assert = require('node:assert/strict'); const fs = require('node:fs/promises'); const path = require('node:path'); const test = require('node:test');
const { basicAuth } = require('../backend/wordpress/auth'); const { WordPressClient } = require('../backend/wordpress/client'); const { roomMeta } = require('../backend/wordpress/rooms'); const { publishHotel, collectRemoteImages } = require('../backend/pipeline/publish-hotel');
const { publishHomepage } = require('../backend/wordpress/pages');
const { smokeTest } = require('../backend/wordpress/smoke-roundtrip');

test('WordPress basic auth removes application-password spaces', () => { assert.equal(basicAuth('user', 'abcd efgh'), `Basic ${Buffer.from('user:abcdefgh').toString('base64')}`); });
test('WordPress client blocks writes unless explicitly enabled', async () => { const client = new WordPressClient({ baseUrl: 'https://wp.example', username: 'user', applicationPassword: 'pass', allowWrite: false, fetch: async () => new Response('{}') }); await assert.rejects(() => client.createPost('pages', { title: 'No' }), /writes are disabled/); });
test('room publisher maps enriched content to audited Pods keys', () => { const meta = roomMeta({ name: 'Suite', description: 'Source', included: ['Wi-Fi'], aiContent: { shortDescription: 'Short', seoDescription: 'Long', includedAmenities: ['Wi-Fi'], faqs: [{ question: 'Q?', answer: 'A.' }] } }); assert.equal(meta.room_title, 'Suite'); assert.equal(meta.whats_included_list_1, 'Wi-Fi'); assert.equal(meta.faq_question_1, 'Q?'); });
test('remote image collector deduplicates nested source images', () => { const values = collectRemoteImages({ hotel: { heroImages: ['https://img.example/a.jpg'] }, rooms: [{ images: [{ url: 'https://img.example/a.jpg' }] }] }); assert.equal(values.length, 1); });
test('WordPress smoke test creates, reads, and deletes its disposable draft', async () => { let deleted; const result = await smokeTest({ createPost: async () => ({ id: 77 }), getPost: async () => ({ id: 77 }), deletePost: async (_base, id) => { deleted = id; } }); assert.equal(result.verified, true); assert.equal(deleted, 77); });

test('homepage publisher fills the gallery from record.imageAssets, not the missing record.images', async () => {
  let captured;
  const client = {
    findBySlug: async () => ({ id: 2492, slug: 'home', link: 'https://wp.example/' }),
    updatePost: async (_base, _id, body) => { captured = body; return { id: 2492, link: 'https://wp.example/' }; },
  };
  const record = {
    homepage: { heroTitle: 'Title', heroSubtitle: 'Subtitle', overview: 'Overview', highlights: ['A', 'B'] },
    hotel: { name: 'Hotel', brand: 'Brand' },
    // Correct field is imageAssets; there is intentionally no `images` field here.
    imageAssets: [
      { url: 'https://img.example/1.jpg', wordpress: { mediaId: 11 } },
      { url: 'https://img.example/2.jpg', wordpress: { mediaId: 22 } },
    ],
  };
  const page = await publishHomepage(client, record, { status: 'draft' });
  assert.equal(page.id, 2492);
  assert.deepEqual(captured.meta.home_gallery_photos, [11, 22]);
});

test('homepage publisher omits the gallery when no media ids are available', async () => {
  let captured;
  const client = { findBySlug: async () => ({ id: 2492 }), updatePost: async (_base, _id, body) => { captured = body; return { id: 2492 }; } };
  await publishHomepage(client, { homepage: {}, hotel: { name: 'Hotel' }, imageAssets: [] }, { status: 'draft' });
  assert.equal(Object.hasOwn(captured.meta, 'home_gallery_photos'), false);
});

test('full publishing pipeline is idempotent and produces a verified report', async () => {
  let id = 100; const posts = new Map(); const elementorPages = new Set(['home', 'rooms-and-suites', 'dine-and-drink', 'spa-and-wellness', 'activities', 'weddings', 'meetings-and-events', 'gallery']); const updatedPages = [];
  const templateFiles = new Map([[2559, ['Header', 'elementor-2559.json']], [2602, ['Restaurants - Home', 'elementor-2602.json']], [2971, ['NEW CTA', 'elementor-2971.json']]]);
  const fake = {
    login: async () => ({ id: 6, name: 'Admin' }),
    request: async (route) => {
      if (route === '') return { data: { namespaces: ['wp/v2', 'elementor/v1', 'elementor-pro/v1', 'cozystay/v1', 'pods/v1', 'rankmath/v1'] } };
      if (route.startsWith('wp/v2/themes')) return { data: [{ stylesheet: 'cozystay-child', template: 'cozystay', name: { raw: 'CozyStay Child' } }] };
      if (route.startsWith('wp/v2/types')) return { data: Object.fromEntries(['page', 'elementor_library', 'restaurant_bar', 'wedding_venues', 'meetings_events', 'custom_site_headers', 'custom_blocks'].map((type) => [type, { slug: type }])) };
      return { data: route.includes('?') ? [] : {} };
    },
    findBySlug: async (base, slug) => {
      if (base === 'pages' && elementorPages.has(slug)) return { id: slug === 'home' ? 2492 : id += 1, slug, link: `https://wp.example/${slug === 'home' ? '' : `${slug}/`}`, template: 'elementor_header_footer', meta: { _elementor_data: '[{}]' } };
      return posts.get(`${base}:${slug}`) || null;
    },
    upsertPost: async (base, slug, body) => { const key = `${base}:${slug}`; const existing = posts.get(key); const post = existing || { id: id += 1, slug, link: `https://wp.example/${slug}/` }; Object.assign(post, body); posts.set(key, post); return { action: existing ? 'updated' : 'created', post }; },
    updatePost: async (base, postId, body) => { if (base === 'pages') updatedPages.push(body); return { id: postId, link: postId === 2492 ? 'https://wp.example/' : `https://wp.example/${postId}/`, slug: postId === 2492 ? 'home' : String(postId), ...body }; },
    getPost: async (base, postId) => {
      if (base === 'elementor_library' && templateFiles.has(postId)) {
        const [title, file] = templateFiles.get(postId);
        return { id: postId, title: { raw: title }, meta: { _elementor_data: await fs.readFile(path.resolve('temp/reference-template', file), 'utf8') } };
      }
      return { id: postId, status: 'draft', link: postId === 2492 ? 'https://wp.example/' : `https://wp.example/${base}/${postId}/`, featured_media: 0, meta: new Proxy({}, { get: () => '', has: () => true }) };
    },
    fetch: async () => ({ status: 200 }), allowWrite: true,
  };
  const reportFile = path.resolve('output/publish-report.test.json'); const outputFile = path.resolve('output/secrets-akumal.published.test.json');
  try {
    const report = await publishHotel('output/secrets-akumal.enriched.json', { client: fake, skipMedia: true, status: 'draft', reportFile, outputFile });
    assert.equal(report.status, 'verified'); assert.equal(report.counts.rooms, 13); assert.equal(report.counts.comparisons, 18);
    assert.equal(report.preflight.template.mode, 'site_structure_locked');
    assert.equal(updatedPages.some((body) => Object.hasOwn(body, 'content')), false);
    assert.equal([...posts.values()].some((post) => Object.hasOwn(post, 'content') && ['loftocean_room', 'restaurant_bar', 'wedding_venues', 'meetings_events'].some((base) => post.link.includes(base))), false);
    const second = await publishHotel('output/secrets-akumal.enriched.json', { client: fake, skipMedia: true, status: 'draft', reportFile, outputFile });
    assert.equal(second.actions.rooms.every((item) => item.action === 'updated'), true);
  } finally { await fs.rm(reportFile, { force: true }); await fs.rm(outputFile, { force: true }); }
});
