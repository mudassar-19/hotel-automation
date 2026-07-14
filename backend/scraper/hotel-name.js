const { chromium } = require('playwright');

async function scrapeHotelName(url, options = {}) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Hotel URL must use HTTP or HTTPS.');

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ userAgent: 'HotelAutomationScraper/1.0' });
    await page.goto(parsed.href, { waitUntil: 'domcontentloaded', timeout: options.timeout || 30_000 });
    const name = await page.locator('h1').first().textContent()
      || await page.locator('meta[property="og:site_name"]').getAttribute('content')
      || await page.title();
    const normalized = name.replace(/\s+/g, ' ').trim();
    if (!normalized) throw new Error('No hotel name could be extracted.');
    return { name: normalized, sourceUrl: parsed.href };
  } finally {
    await browser.close();
  }
}

module.exports = { scrapeHotelName };
