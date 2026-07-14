require('dotenv').config({ quiet: true });

const DEFAULTS = Object.freeze({ port: 3000, nodeEnv: 'development', scraperTimeoutMs: 30_000 });

function readConfig(env = process.env) {
  const port = Number.parseInt(env.PORT || String(DEFAULTS.port), 10);
  const scraperTimeoutMs = Number.parseInt(env.SCRAPER_TIMEOUT_MS || String(DEFAULTS.scraperTimeoutMs), 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
  if (!Number.isInteger(scraperTimeoutMs) || scraperTimeoutMs < 1) throw new Error('SCRAPER_TIMEOUT_MS must be positive.');
  return Object.freeze({
    port,
    nodeEnv: env.NODE_ENV || DEFAULTS.nodeEnv,
    scraperTimeoutMs,
    openai: { apiKey: env.OPENAI_API_KEY || null, model: env.OPENAI_MODEL || null },
    wordpress: {
      baseUrl: env.WORDPRESS_BASE_URL || null,
      username: env.WORDPRESS_USERNAME || null,
      applicationPassword: env.WORDPRESS_APPLICATION_PASSWORD || null,
      allowWrite: env.ALLOW_WRITE === 'true',
    },
    scraper: {
      provider: env.SCRAPER_PROVIDER || 'playwright', apiKey: env.SCRAPER_API_KEY || null,
      proxyMode: env.SCRAPER_PROXY_MODE || 'auto', countryCode: env.SCRAPER_COUNTRY_CODE || 'us',
      waitMs: Number.parseInt(env.SCRAPER_WAIT_MS || '3000', 10),
    },
  });
}

module.exports = { readConfig };
