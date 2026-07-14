const { detectSource } = require('./detector');
const { assertScraperInterface } = require('./base/scraper-interface');
const { OfficialScraper } = require('./official');
const { ExpediaScraper } = require('./expedia');
const { DestifyScraper } = require('./destify');

const registry = { official: OfficialScraper, expedia: ExpediaScraper, destify: DestifyScraper };
function createScraper(url, options = {}) { const source = detectSource(url); return assertScraperInterface(new registry[source](options)); }
async function scrapeSource(url, options = {}) { return createScraper(url, options).scrape(url); }
module.exports = { createScraper, scrapeSource, detectSource };
