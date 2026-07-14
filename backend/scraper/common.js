const pLimit = require('p-limit');
const { cleanText, absoluteUrl } = require('../utils/extractor');
const { logger } = require('../utils/logger');

async function gotoWithRetry(page, url, options) {
  let lastError;
  for (let attempt = 1; attempt <= (options.attempts || 2); attempt += 1) {
    try { return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: options.timeout || 45_000 }); }
    catch (error) { lastError = error; }
  }
  throw lastError;
}

async function discoverRestEntities(origin, restBase) {
  try {
    const response = await fetch(`${origin}/wp-json/wp/v2/${restBase}?per_page=100&_fields=id,slug,title,link`);
    if (!response.ok) return [];
    return (await response.json()).map((item) => ({ id: item.id, slug: item.slug, name: cleanText(item.title?.rendered), url: item.link }));
  } catch { return []; }
}

async function extractDetailPage(service, entity, options = {}) {
  const resource = await service.newPage();
  try {
    const response = await gotoWithRetry(resource.page, entity.url, options);
    if (!response?.ok()) throw new Error(`Detail page returned HTTP ${response?.status() || 'unknown'}: ${entity.url}`);
    const data = await resource.page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const root = h1?.closest('main, article, .site-main, .elementor') || document.querySelector('main') || document.body;
      const text = root?.innerText || document.body.innerText || '';
      const images = [...root.querySelectorAll('img')].map((image) => image.currentSrc || image.src).filter(Boolean);
      const paragraphs = [...root.querySelectorAll('p')].map((node) => node.innerText.trim()).filter((value) => value.length > 40);
      return { name: h1?.innerText || null, text, images, paragraphs };
    });
    return {
      ...entity,
      name: cleanText(data.name) || entity.name,
      text: cleanText(data.text) || '',
      description: cleanText(data.paragraphs[0]) || null,
      images: [...new Set(data.images.map((url) => absoluteUrl(url, entity.url)).filter((url) => url && /wp-content|image|media/i.test(url)))].slice(0, options.maxImagesPerEntity || 12),
    };
  } finally { await resource.close(); }
}

async function scrapeEntityPages(service, entities, options = {}) {
  const limit = pLimit(options.concurrency || 1);
  const results = await Promise.allSettled(entities.map((entity) => limit(() => extractDetailPage(service, entity, options))));
  return results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [result.value];
    logger.warn('Entity detail extraction failed', { url: entities[index].url, error: result.reason.message });
    return [];
  });
}

async function extractLandingSections(service, url, names, options = {}) {
  const resource = await service.newPage();
  try {
    await gotoWithRetry(resource.page, url, options);
    return await resource.page.evaluate((expectedNames) => {
      const normalized = new Map(expectedNames.map((name) => [name.toLowerCase().replace(/\s+/g, ' ').trim(), name]));
      const result = {};
      for (const heading of document.querySelectorAll('h2,h3,h4')) {
        const key = heading.innerText.toLowerCase().replace(/\s+/g, ' ').trim();
        const original = normalized.get(key);
        if (!original) continue;
        let root = heading.parentElement;
        while (root && root !== document.body) {
          const text = root.innerText || '';
          if (text.length >= 80 && text.length <= 2500 && /hours?|capacity|serves?/i.test(text)) break;
          root = root.parentElement;
        }
        result[original] = root?.innerText || heading.parentElement?.innerText || '';
      }
      return result;
    }, names);
  } catch (error) {
    logger.warn('Landing-page enrichment failed', { url, error: error.message });
    return {};
  } finally { await resource.close(); }
}

module.exports = { discoverRestEntities, extractDetailPage, scrapeEntityPages, extractLandingSections };
