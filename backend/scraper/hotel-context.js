const { chromium } = require('playwright');

function flattenJsonLd(value) {
  if (Array.isArray(value)) return value.flatMap(flattenJsonLd);
  if (!value || typeof value !== 'object') return [];
  return value['@graph'] ? flattenJsonLd(value['@graph']) : [value];
}

function typeIncludes(value, expected) {
  const types = Array.isArray(value) ? value : [value];
  return types.some((type) => typeof type === 'string' && expected.includes(type.toLowerCase()));
}

function normalizeAddress(address) {
  if (!address) return null;
  if (typeof address === 'string') return address.trim() || null;
  return [address.streetAddress, address.addressLocality, address.addressRegion, address.postalCode, address.addressCountry]
    .filter(Boolean).join(', ') || null;
}

async function buildHotelContext(url, options = {}) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Hotel URL must use HTTP or HTTPS.');
  const createdAt = new Date().toISOString();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ userAgent: 'HotelAutomationContextBuilder/1.0' });
    await page.goto(parsed.href, { waitUntil: 'domcontentloaded', timeout: options.timeout || 30_000 });
    const raw = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent || null,
      title: document.title || null,
      description: document.querySelector('meta[name="description"]')?.content || document.querySelector('meta[property="og:description"]')?.content || null,
      siteName: document.querySelector('meta[property="og:site_name"]')?.content || null,
      image: document.querySelector('meta[property="og:image"]')?.content || null,
      jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((node) => node.textContent),
    }));
    const nodes = raw.jsonLd.flatMap((text) => {
      try { return flattenJsonLd(JSON.parse(text)); } catch { return []; }
    });
    const entity = nodes.find((node) => typeIncludes(node['@type'], ['hotel', 'resort', 'lodgingbusiness'])) || {};
    const geo = entity.geo || {};
    const images = [raw.image, ...(Array.isArray(entity.image) ? entity.image : [entity.image])]
      .map((image) => typeof image === 'string' ? image : image?.url)
      .filter(Boolean);
    const amenities = (entity.amenityFeature || []).map((item) => item?.name || item).filter((item) => typeof item === 'string');
    const updatedAt = new Date().toISOString();
    return {
      schemaVersion: '1.0.0',
      source: { url: parsed.href, retrievedAt: updatedAt },
      lifecycle: { status: 'scraped', createdAt, updatedAt, completedAt: null },
      hotel: {
        name: String(entity.name || raw.h1 || raw.siteName || raw.title || '').replace(/\s+/g, ' ').trim(),
        brand: typeof entity.brand === 'string' ? entity.brand : entity.brand?.name || null,
        description: entity.description || raw.description || null,
        address: normalizeAddress(entity.address),
        destination: entity.address?.addressLocality || null,
        latitude: Number.isFinite(Number(geo.latitude)) ? Number(geo.latitude) : null,
        longitude: Number.isFinite(Number(geo.longitude)) ? Number(geo.longitude) : null,
      },
      images: [...new Set(images)],
      amenities: [...new Set(amenities)],
    };
  } finally {
    await browser.close();
  }
}

module.exports = { buildHotelContext };
