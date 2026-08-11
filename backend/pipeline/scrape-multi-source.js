const path = require('node:path');
const { scrapeSource } = require('../scraper');
const { mergeSources } = require('./merge-sources');
const { validateHotel } = require('../validator/hotel-validator');
const { writeHotel, logCompleteness } = require('./scrape-hotel');
const { logger } = require('../utils/logger');

async function scrapeMultiSource(urls, options = {}) {
  const records = [];
  for (const url of urls) records.push(await scrapeSource(url, options));
  const merged = mergeSources(records);
  validateHotel(merged);
  return merged;
}
async function main() {
  const args = process.argv.slice(2); const outputIndex = args.indexOf('--output');
  const output = outputIndex >= 0 ? args.splice(outputIndex, 2)[1] : path.resolve('output/hotel.json');
  const urls = args.filter((arg) => !arg.startsWith('--'));
  if (!urls.length) throw new Error('Usage: node backend/pipeline/scrape-multi-source.js <url...> [--output output/file.json]');
  const record = await scrapeMultiSource(urls, { downloadImages: !process.argv.includes('--skip-images') });
  const target = await writeHotel(record, output); logger.info('Multi-source extraction completed', { target, sources: record.sources.length });
  logCompleteness(record.completeness);
}
if (require.main === module) main().catch((error) => { logger.error('Multi-source extraction failed', { error: error.message }); process.exitCode = 1; });
module.exports = { scrapeMultiSource };
