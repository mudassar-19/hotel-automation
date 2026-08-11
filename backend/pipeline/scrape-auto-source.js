const path = require('node:path');
const { scrapeSource } = require('../scraper');
const { discoverSources } = require('../scraper/source-discovery');
const { mergeSources } = require('./merge-sources');
const { validateHotel } = require('../validator/hotel-validator');
const { writeHotel, logCompleteness } = require('./scrape-hotel');
const { logger } = require('../utils/logger');
const { nameScore } = require('../scraper/source-discovery');

async function scrapeAutoSource(inputUrl, options = {}) {
  const first = await scrapeSource(inputUrl, options);
  const discovered = await discoverSources(inputUrl, first.hotel.name, options.discovery);
  const records = [first]; const warnings = [];
  for (const url of Object.values(discovered).filter((url) => url !== inputUrl)) {
    try {
      const candidate = await scrapeSource(url, options);
      if (nameScore(first.hotel.name, `${candidate.hotel.name} ${url}`) < 0.45) warnings.push(`Discovered source rejected as a hotel-name mismatch: ${new URL(url).hostname}`);
      else records.push(candidate);
    } catch (error) { warnings.push(`Discovered source failed: ${new URL(url).hostname} (${error.message})`); }
  }
  const merged = mergeSources(records); merged.validation.warnings.push(...warnings);
  validateHotel(merged); return { record: merged, discovered };
}
async function main() {
  const inputUrl = process.argv[2]; if (!inputUrl) throw new Error('Usage: node backend/pipeline/scrape-auto-source.js <hotel-url> [--output output/hotel.json] [--skip-images]');
  const index = process.argv.indexOf('--output'); const output = index >= 0 ? process.argv[index + 1] : path.resolve('output/hotel.json');
  const { record, discovered } = await scrapeAutoSource(inputUrl, { downloadImages: !process.argv.includes('--skip-images') });
  const target = await writeHotel(record, output); logger.info('Automatic multi-source extraction completed', { target, discovered });
  logCompleteness(record.completeness);
}
if (require.main === module) main().catch((error) => { logger.error('Automatic source extraction failed', { error: error.message }); process.exitCode = 1; });
module.exports = { scrapeAutoSource };
