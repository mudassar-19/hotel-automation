const REQUIRED_METHODS = ['scrape'];

function assertScraperInterface(scraper) {
  for (const method of REQUIRED_METHODS) {
    if (typeof scraper?.[method] !== 'function') throw new TypeError(`Scraper must implement ${method}().`);
  }
  return scraper;
}

module.exports = { REQUIRED_METHODS, assertScraperInterface };
