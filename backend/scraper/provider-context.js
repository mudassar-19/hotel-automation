const { buildHotelContext } = require('./hotel-context');
const { fetchRenderedHtml } = require('../services/scrapingbee');
const { readConfig } = require('../config/env');

async function scrapeProviderContext(url, source, options = {}) {
  if (source === 'expedia') {
    const parsed = new URL(url);
    if (/\.Hotel-Information/i.test(parsed.pathname)) url = `${parsed.origin}${parsed.pathname}`;
  }
  const config = readConfig();
  if (!config.scraper.apiKey) throw new Error('SCRAPER_API_KEY is required for Expedia and Destify adapters.');
  const modes = source === 'expedia' ? ['premium', 'stealth'] : ['premium'];
  let rendered; let lastError;
  for (const mode of modes) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        rendered = await fetchRenderedHtml(url, { apiKey: config.scraper.apiKey, timeout: Math.max(config.scraperTimeoutMs, 140000), premiumProxy: mode === 'premium', stealthProxy: mode === 'stealth', countryCode: config.scraper.countryCode, waitMs: config.scraper.waitMs });
        break;
      } catch (error) {
        lastError = error;
        if (error.httpStatus >= 500 && attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 1500)); continue; }
        if (!([403, 429].includes(error.httpStatus) || error.httpStatus >= 500) || mode === modes.at(-1)) throw error;
      }
    }
    if (rendered) break;
  }
  if (!rendered) throw lastError;
  const context = await buildHotelContext(url, { html: rendered.html, httpStatus: rendered.httpStatus, transport: `scrapingbee-${source}` });
  return { context, html: rendered.html, warnings: [...context.diagnostics.warnings], cost: rendered.cost };
}
module.exports = { scrapeProviderContext };
