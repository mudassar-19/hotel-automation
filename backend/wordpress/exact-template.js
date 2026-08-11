const crypto = require('node:crypto');

const REQUIRED_ELEMENTOR_PAGES = Object.freeze([
  { slug: 'home', label: 'Home' },
  { slug: 'rooms-and-suites', label: 'Rooms & Suites' },
  { slug: 'dine-and-drink', label: 'Dine & Drink' },
  { slug: 'spa-and-wellness', label: 'Spa & Wellness' },
  { slug: 'activities', label: 'Activities' },
  { slug: 'weddings', label: 'Weddings' },
  { slug: 'meetings-and-events', label: 'Meetings & Events' },
  { slug: 'gallery', label: 'Gallery' },
]);

const REQUIRED_NAMESPACE_PREFIXES = Object.freeze(['elementor/', 'elementor-pro/', 'cozystay/', 'pods/', 'rankmath/']);
const REQUIRED_TYPES = Object.freeze(['page', 'elementor_library', 'restaurant_bar', 'wedding_venues', 'meetings_events', 'custom_site_headers', 'custom_blocks']);
const REQUIRED_ELEMENTOR_TEMPLATES = Object.freeze([
  { id: 2559, title: 'Header', hash: '4d4b473b7b8827f0f3ee91673c413dd216eaf6d5330cebb66198c7f375af154c' },
  { id: 2602, title: 'Restaurants - Home', hash: '369f38f773754b9b22a6860f3aa240f9b7e2e227320ba08d509ad8520e0e1733' },
  { id: 2971, title: 'NEW CTA', hash: 'f34d4f005f7e80e81184de942d66e3352f0bac210ebbbb67747ae751beee716f' },
]);

function elementorBytes(page) {
  const value = page?.meta?._elementor_data ?? page?._elementor_data;
  if (typeof value === 'string') return value.length;
  if (Array.isArray(value)) return JSON.stringify(value).length;
  return 0;
}

async function validateSecretsElementorStructure(client, options = {}) {
  const pages = [];
  const required = options.requiredPages || REQUIRED_ELEMENTOR_PAGES;
  for (const item of required) {
    const found = await client.findBySlug('pages', item.slug);
    const page = found?.id && !elementorBytes(found) ? await client.getPost('pages', found.id) : found;
    const bytes = elementorBytes(page);
    const template = page?.template || '';
    pages.push({
      ...item,
      id: page?.id || 0,
      found: Boolean(page),
      template,
      elementorBytes: bytes,
      elementor: bytes > 0,
      pass: Boolean(page && template === 'elementor_header_footer' && bytes > 0),
    });
  }
  const failed = pages.filter((item) => !item.pass);
  if (failed.length) {
    const error = new Error(`Target WordPress site does not match the audited Secrets Akumal Elementor template: ${failed.map((item) => item.slug).join(', ')}`);
    error.templateValidation = { pages };
    throw error;
  }
  return { mode: 'template_preserving', pages };
}

function hashValue(value) {
  const text = typeof value === 'string' ? value.trim() : JSON.stringify(value ?? '').trim();
  return crypto.createHash('sha256').update(text).digest('hex');
}

function templateData(post) {
  return post?.meta?._elementor_data ?? post?._elementor_data ?? '';
}

async function validateRequiredNamespaces(client, options = {}) {
  const root = (await client.request('')).data || {};
  const namespaces = root.namespaces || [];
  const required = options.requiredNamespacePrefixes || REQUIRED_NAMESPACE_PREFIXES;
  const results = required.map((prefix) => ({ prefix, pass: namespaces.some((value) => value.startsWith(prefix)) }));
  return { namespaces, results, pass: results.every((item) => item.pass) };
}

async function validateActiveTheme(client, options = {}) {
  const expected = options.expectedTheme || /cozystay/i;
  try {
    const themes = (await client.request('wp/v2/themes?status=active&context=edit')).data || [];
    const active = Array.isArray(themes) ? themes[0] : themes;
    const text = [active?.stylesheet, active?.template, active?.name?.raw, active?.name?.rendered, active?.description?.raw].filter(Boolean).join(' ');
    return { active: { stylesheet: active?.stylesheet, template: active?.template, name: active?.name?.raw || active?.name?.rendered || '' }, pass: expected.test(text) };
  } catch (error) {
    return { active: null, pass: false, error: error.message };
  }
}

async function validateRestTypes(client, options = {}) {
  const data = (await client.request('wp/v2/types?context=edit')).data || {};
  const required = options.requiredTypes || REQUIRED_TYPES;
  const results = required.map((type) => ({ type, pass: Boolean(data[type]) }));
  return { results, pass: results.every((item) => item.pass) };
}

async function validateElementorTemplates(client, options = {}) {
  const required = options.requiredTemplates || REQUIRED_ELEMENTOR_TEMPLATES;
  const strictHashes = options.strictTemplateHashes !== false;
  const templates = [];
  for (const item of required) {
    try {
      const post = await client.getPost('elementor_library', item.id);
      const data = templateData(post);
      const actualHash = data ? hashValue(data) : null;
      const expectedHash = item.hash || null;
      const title = post?.title?.raw || post?.title?.rendered || '';
      templates.push({
        id: item.id,
        expectedTitle: item.title,
        title,
        elementorBytes: typeof data === 'string' ? data.length : JSON.stringify(data || '').length,
        expectedHash,
        actualHash,
        pass: Boolean(post?.id && data && (!item.title || title === item.title) && (!strictHashes || !expectedHash || expectedHash === actualHash)),
      });
    } catch (error) {
      templates.push({ id: item.id, expectedTitle: item.title, pass: false, error: error.message });
    }
  }
  return { strictHashes, templates, pass: templates.every((item) => item.pass) };
}

async function validateSecretsInternalStructure(client, options = {}) {
  const [elementor, namespaces, theme, types, templates] = await Promise.all([
    validateSecretsElementorStructure(client, options.elementor),
    validateRequiredNamespaces(client, options.namespaces),
    validateActiveTheme(client, options.theme),
    validateRestTypes(client, options.types),
    validateElementorTemplates(client, options.templates),
  ]);
  const checks = { elementor, namespaces, theme, types, templates };
  const failures = [];
  if (!namespaces.pass) failures.push('plugin namespaces');
  if (!theme.pass) failures.push('active CozyStay theme');
  if (!types.pass) failures.push('REST content types');
  if (!templates.pass) failures.push('Elementor Library templates');
  if (failures.length) {
    const error = new Error(`Target WordPress site does not 100% match the audited Secrets Akumal internal structure: ${failures.join(', ')}`);
    error.templateValidation = checks;
    throw error;
  }
  return { mode: 'site_structure_locked', ...checks };
}

function compactMeta(meta) {
  return Object.fromEntries(Object.entries(meta).filter(([, value]) => value !== undefined && value !== null));
}

module.exports = { REQUIRED_ELEMENTOR_PAGES, REQUIRED_NAMESPACE_PREFIXES, REQUIRED_TYPES, REQUIRED_ELEMENTOR_TEMPLATES, validateSecretsElementorStructure, validateSecretsInternalStructure, compactMeta };
