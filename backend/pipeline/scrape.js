const { buildHotelContext } = require('../scraper/hotel-context');
const { fetchRenderedHtml } = require('../services/scrapingbee');
const { readConfig } = require('../config/env');
const { logger } = require('../utils/logger');

function shouldUseRenderedFallback(error) {
  return error.code === 'SCRAPER_BLOCKED' || /No hotel name could be extracted|Execution context was destroyed|Cannot find context with specified id/i.test(error.message || '');
}

async function scrape(sourceUrl, options) {
  const scraperOptions = options || {};
  try {
    return await buildHotelContext(sourceUrl, scraperOptions);
  } catch (error) {
    const config = readConfig();
    if (!shouldUseRenderedFallback(error) || config.scraper.provider !== 'scrapingbee' || !config.scraper.apiKey) throw error;
    logger.warn('Direct scrape failed; using ScrapingBee fallback', { sourceUrl, error: error.message });
    const mode = scraperOptions.proxyMode || config.scraper.proxyMode;
    const modes = mode === 'auto' ? ['premium', 'stealth'] : [mode];
    let rendered; let lastError;
    for (const proxyMode of modes) {
      try {
        logger.info('Requesting blocked page through ScrapingBee', { sourceUrl, proxyMode });
        rendered = await fetchRenderedHtml(sourceUrl, {
          apiKey: config.scraper.apiKey, timeout: Math.max(config.scraperTimeoutMs, 140000),
          premiumProxy: proxyMode === 'premium', stealthProxy: proxyMode === 'stealth',
          countryCode: scraperOptions.countryCode || config.scraper.countryCode,
          waitMs: scraperOptions.waitMs || config.scraper.waitMs,
        });
        break;
      } catch (requestError) {
        lastError = requestError;
        if (!([403, 429].includes(requestError.httpStatus) || requestError.httpStatus >= 500) || proxyMode === modes.at(-1)) throw requestError;
        logger.warn('ScrapingBee proxy mode failed; escalating', { sourceUrl, proxyMode, httpStatus: requestError.httpStatus });
      }
    }
    if (!rendered) throw lastError;
    return buildHotelContext(sourceUrl, {
      ...scraperOptions,
      html: rendered.html,
      httpStatus: rendered.httpStatus,
      transport: 'scrapingbee',
    });
  }
}

module.exports = { scrape, shouldUseRenderedFallback };
