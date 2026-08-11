const { chromium } = require('playwright');
const { detectBlock } = require('./block-detection');

const HOTEL_TYPES = new Set(['hotel', 'resort', 'lodgingbusiness']);

function flattenJsonLd(value) {
  if (Array.isArray(value)) return value.flatMap(flattenJsonLd);
  if (!value || typeof value !== 'object') return [];
  return value['@graph'] ? flattenJsonLd(value['@graph']) : [value];
}

function hasHotelType(value) {
  return (Array.isArray(value) ? value : [value])
    .some((type) => typeof type === 'string' && HOTEL_TYPES.has(type.toLowerCase()));
}

function clean(value) {
  return typeof value === 'string' ? value
    .replace(/&amp;/gi, '&').replace(/&#0*38;/gi, '&').replace(/&#x0*26;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ').trim() || null : null;
}

function normalizeAddress(address) {
  if (!address) return null;
  if (typeof address === 'string') return clean(address);
  return clean([address.streetAddress, address.addressLocality, address.addressRegion, address.postalCode, normalizeCountry(address.addressCountry)]
    .filter(Boolean).join(', '));
}

function normalizeCountry(country) {
  if (!country) return null;
  return clean(typeof country === 'string' ? country : country.name);
}

function numberOrNull(value, minimum, maximum) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= minimum && number <= maximum ? number : null;
}

function absoluteUrl(value, baseUrl) {
  const candidate = typeof value === 'string' ? value : value?.url || value?.contentUrl;
  if (!candidate) return null;
  try { return new URL(candidate, baseUrl).href; } catch { return null; }
}

function chooseHotelEntity(nodes) {
  return nodes.filter((node) => hasHotelType(node['@type']))
    .sort((a, b) => ['name', 'address', 'geo', 'image', 'amenityFeature']
      .reduce((score, key) => score + Number(Boolean(b[key])) - Number(Boolean(a[key])), 0))[0] || {};
}

function inferKnownBrand(name) {
  const normalized = clean(name)?.toLowerCase() || '';
  for (const brand of ['Secrets', 'Breathless', 'Hyatt Ziva', 'Hyatt Zilara', 'Dreams', 'Zoëtry', 'Sunscape']) {
    if (normalized.startsWith(brand.toLowerCase())) return brand;
  }
  return null;
}

function assertNotBlocked(raw, httpStatus) {
  const result = detectBlock({
    httpStatus,
    identity: `${raw.h1 || ''} ${raw.title || ''} ${raw.siteName || ''}`,
    bodyText: raw.bodyText,
  });
  if (result.blocked) {
    const error = new Error(`Hotel page was blocked or replaced by an error page (HTTP ${httpStatus || 'unknown'}): ${result.reason}`);
    error.code = 'SCRAPER_BLOCKED';
    error.httpStatus = httpStatus || null;
    error.blockReason = result.reason;
    throw error;
  }
}

async function navigateWithRetry(page, url, options) {
  const attempts = options.attempts || 2;
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: options.timeout || 30_000 });
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await page.waitForTimeout(options.retryDelayMs || 500);
    }
  }
  throw lastError;
}

function isExecutionContextNavigationError(error) {
  return /Execution context was destroyed|Cannot find context with specified id|Most likely because of a navigation/i.test(error?.message || '');
}

async function evaluateSnapshotWithRetry(page, options = {}) {
  const attempts = options.evaluateAttempts || 3;
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await page.evaluate(() => ({
        h1: document.querySelector('h1')?.textContent || null,
        title: document.title || null,
        description: document.querySelector('meta[name="description"]')?.content || document.querySelector('meta[property="og:description"]')?.content || null,
        siteName: document.querySelector('meta[property="og:site_name"]')?.content || null,
        image: document.querySelector('meta[property="og:image"]')?.content || null,
        canonical: document.querySelector('link[rel="canonical"]')?.href || null,
        phone: document.querySelector('a[href^="tel:"]')?.getAttribute('href')?.replace(/^tel:/, '') || null,
        email: document.querySelector('a[href^="mailto:"]')?.getAttribute('href')?.replace(/^mailto:/, '').split('?')[0] || null,
        bodyText: document.body?.innerText || '',
        pageAmenities: (() => {
          const heading = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].find((node) => /what.?s included/i.test(node.innerText));
          if (!heading) return [];
          let root = heading.parentElement;
          while (root && root !== document.body && root.querySelectorAll('h3').length < 2) root = root.parentElement;
          return root ? [...root.querySelectorAll('h3')].map((node) => node.innerText) : [];
        })(),
        jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((node) => node.textContent),
      }));
    } catch (error) {
      lastError = error;
      if (!isExecutionContextNavigationError(error) || attempt === attempts) throw error;
      await page.waitForLoadState('domcontentloaded', { timeout: options.retryLoadTimeout || 10_000 }).catch(() => {});
      await page.waitForTimeout(options.retryDelayMs || 750);
    }
  }
  throw lastError;
}

async function buildHotelContext(url, options = {}) {
  const requested = new URL(url);
  if (!['http:', 'https:'].includes(requested.protocol)) throw new Error('Hotel URL must use HTTP or HTTPS.');
  const createdAt = new Date().toISOString();
  const ownsBrowser = !options.browser;
  const browser = options.browser || await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: options.userAgent || 'HotelAutomationContextBuilder/1.0' });
  const page = await context.newPage();
  if (options.blockHeavyResources !== false) {
    await page.route('**/*', (route) => ['font', 'media'].includes(route.request().resourceType()) ? route.abort() : route.continue());
  }
  try {
    let response = null;
    if (options.html) await page.setContent(options.html, { waitUntil: 'domcontentloaded', timeout: options.timeout || 30_000 });
    else response = await navigateWithRetry(page, requested.href, options);
    let raw = await evaluateSnapshotWithRetry(page, options);
    if (!options.html && !clean(`${raw.h1 || ''} ${raw.title || ''} ${raw.siteName || ''}`)) {
      for (let attempt = 1; attempt <= (options.emptyPageAttempts || 2); attempt += 1) {
        await page.waitForTimeout(options.retryDelayMs || 750);
        response = await navigateWithRetry(page, page.url() || requested.href, { ...options, attempts: 1 });
        raw = await evaluateSnapshotWithRetry(page, options);
        if (clean(`${raw.h1 || ''} ${raw.title || ''} ${raw.siteName || ''}`)) break;
      }
    }
    const resolvedStatus = options.httpStatus || response?.status() || null;
    assertNotBlocked(raw, resolvedStatus);
    let invalidJsonLdBlocks = 0;
    const nodes = raw.jsonLd.flatMap((text) => {
      try { return flattenJsonLd(JSON.parse(text)); } catch { invalidJsonLdBlocks += 1; return []; }
    });
    const entity = chooseHotelEntity(nodes);
    const address = typeof entity.address === 'object' ? entity.address : {};
    const linkedPlaceId = typeof entity.location === 'object' ? entity.location['@id'] : null;
    const linkedPlace = nodes.find((node) => linkedPlaceId && node['@id'] === linkedPlaceId) || nodes.find((node) => node.geo);
    const geo = entity.geo || linkedPlace?.geo || {};
    const finalUrl = options.html ? requested.href : page.url();
    const heroImages = [raw.image, ...(Array.isArray(entity.image) ? entity.image : [entity.image])]
      .map((image) => absoluteUrl(image, finalUrl)).filter(Boolean);
    const amenities = [
      ...(Array.isArray(entity.amenityFeature) ? entity.amenityFeature : []).filter((item) => item?.value !== false).map((item) => clean(item?.name || item)),
      ...raw.pageAmenities.map(clean),
    ].filter(Boolean);
    const name = clean(entity.name || raw.h1 || raw.siteName || raw.title);
    const timePattern = '(\\d{1,2}:\\d{2}\\s*[AP]\\.?M\\.?)';
    const checkIn = raw.bodyText.match(new RegExp(`check[ -]?in\\s*:?\\s*${timePattern}`, 'i'))?.[1] || entity.checkinTime || null;
    const checkOut = raw.bodyText.match(new RegExp(`check[ -]?out\\s*:?\\s*${timePattern}`, 'i'))?.[1] || entity.checkoutTime || null;
    if (!name) throw new Error('No hotel name could be extracted.');
    const warnings = [];
    if (!hasHotelType(entity['@type'])) warnings.push('No Hotel/Resort JSON-LD entity found; metadata fallback used.');
    if (!normalizeAddress(entity.address)) warnings.push('Address was not found.');
    if (invalidJsonLdBlocks) warnings.push(`${invalidJsonLdBlocks} malformed JSON-LD block(s) ignored.`);
    const updatedAt = new Date().toISOString();
    return {
      schemaVersion: '1.1.0',
      source: {
        requestedUrl: requested.href, finalUrl, canonicalUrl: absoluteUrl(raw.canonical, finalUrl),
        httpStatus: options.httpStatus || response?.status() || null,
        transport: options.transport || 'playwright', retrievedAt: updatedAt,
      },
      lifecycle: { status: 'scraped', createdAt, updatedAt, completedAt: null },
      hotel: {
        name,
        brand: clean(typeof entity.brand === 'string' ? entity.brand : entity.brand?.name || entity.parentOrganization?.name) || inferKnownBrand(name),
        destination: clean(address.addressLocality),
        city: clean(address.addressLocality),
        country: normalizeCountry(address.addressCountry),
        address: normalizeAddress(entity.address),
        phone: clean(entity.telephone || raw.phone),
        email: clean(entity.email || raw.email),
        checkIn: clean(checkIn),
        checkOut: clean(checkOut),
        coordinates: { latitude: numberOrNull(geo.latitude, -90, 90), longitude: numberOrNull(geo.longitude, -180, 180) },
        description: clean(entity.description || raw.description),
        amenities: [...new Set(amenities)],
        heroImages: [...new Set(heroImages)],
      },
      diagnostics: { jsonLdEntities: nodes.length, invalidJsonLdBlocks, warnings },
    };
  } finally {
    await context.close();
    if (ownsBrowser) await browser.close();
  }
}

module.exports = { buildHotelContext, evaluateSnapshotWithRetry, isExecutionContextNavigationError };
