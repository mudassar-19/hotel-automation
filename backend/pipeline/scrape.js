const { buildHotelContext } = require('../scraper/hotel-context');
const { fetchRenderedHtml } = require('../services/scrapingbee');
const { readConfig } = require('../config/env');
const { logger } = require('../utils/logger');

async function scrape(sourceUrl, options) {
  const scraperOptions = options || {};
  try {
    return await buildHotelContext(sourceUrl, scraperOptions);
  } catch (error) {
    const config = readConfig();
    if (error.code !== 'SCRAPER_BLOCKED' || config.scraper.provider !== 'scrapingbee' || !config.scraper.apiKey) throw error;
    logger.warn('Direct scrape blocked; using ScrapingBee fallback', { sourceUrl });
    const rendered = await fetchRenderedHtml(sourceUrl, {
      apiKey: config.scraper.apiKey,
      timeout: config.scraperTimeoutMs,
      premiumProxy: scraperOptions.premiumProxy === true,
    });
    return buildHotelContext(sourceUrl, {
      ...scraperOptions,
      html: rendered.html,
      httpStatus: rendered.httpStatus,
      transport: 'scrapingbee',
    });
  }
}

module.exports = { scrape };
