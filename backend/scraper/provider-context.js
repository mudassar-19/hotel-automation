const { scrape } = require('../pipeline/scrape');

async function scrapeProviderContext(url, source, options = {}) {
  const context = await scrape(url, options.scraper);
  const warnings = [...context.diagnostics.warnings, `${source} adapter extracted context only; provider-specific collections require authorized page/API access.`];
  return { context, warnings };
}
module.exports = { scrapeProviderContext };
