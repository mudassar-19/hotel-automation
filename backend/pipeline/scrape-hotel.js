const fs = require('node:fs/promises');
const path = require('node:path');
const { scrape } = require('./scrape');
const { scrapeRooms } = require('../scraper/rooms');
const { scrapeRestaurants } = require('../scraper/restaurants');
const { scrapeWeddingVenues } = require('../scraper/wedding-venues');
const { scrapeMeetingVenues } = require('../scraper/meeting-venues');
const { discoverImages } = require('../media/discover');
const { downloadImages } = require('../media/download');
const { optimizeImages } = require('../media/optimize');
const { validateHotel } = require('../validator/hotel-validator');
const { annotateCompleteness } = require('../validator/completeness');
const { logger } = require('../utils/logger');

function blockedRecord(sourceUrl, error) {
  const generatedAt = new Date().toISOString();
  let name;
  try { name = new URL(sourceUrl).hostname.replace(/^www\./, ''); } catch { name = sourceUrl; }
  const reason = error.blockReason || error.message;
  const record = {
    schemaVersion: '2.0.0', generatedAt, sourceUrl,
    hotel: { name, brand: '', destination: '', city: '', country: '', address: '', phone: '', email: '', checkIn: '', checkOut: '', coordinates: { latitude: null, longitude: null }, description: '', amenities: [], heroImages: [] },
    rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [],
    blocked: true, blockReasons: [reason],
    validation: { valid: true, validatedAt: generatedAt, warnings: [
      `Official site appears to be blocking automated access: ${reason}`,
      `Blocked source HTTP status: ${error.httpStatus || 'unknown'}. Retries via ScrapingBee did not recover a usable page.`,
    ] },
  };
  annotateCompleteness(record);
  validateHotel(record);
  return record;
}

async function scrapeHotel(sourceUrl, options = {}) {
  let context;
  try {
    context = await scrape(sourceUrl, options.scraper);
  } catch (error) {
    if (error.code !== 'SCRAPER_BLOCKED') throw error;
    logger.warn('Official site blocked after retries; recording a diagnostic blocked result', { sourceUrl, httpStatus: error.httpStatus || null, reason: error.blockReason || error.message });
    return blockedRecord(sourceUrl, error);
  }
  let rooms; let restaurants; let weddingVenues; let meetingVenues;
  rooms = await scrapeRooms(context, options.scraper);
  restaurants = await scrapeRestaurants(context, options.scraper);
  weddingVenues = await scrapeWeddingVenues(context, options.scraper);
  meetingVenues = await scrapeMeetingVenues(context, options.scraper);
  const draft = {
    schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl,
    hotel: context.hotel, rooms, restaurants, weddingVenues, meetingVenues,
  };
  const discovered = discoverImages(draft);
  let imageAssets = discovered;
  if (options.downloadImages !== false && discovered.length) {
    const downloaded = await downloadImages(discovered, options.images);
    imageAssets = (await optimizeImages(downloaded, options.images)).map((asset) => ({
      ...asset,
      localPath: path.relative(process.cwd(), asset.localPath).replaceAll('\\', '/'),
      optimizedPath: path.relative(process.cwd(), asset.optimizedPath).replaceAll('\\', '/'),
    }));
  }
  const warnings = [...context.diagnostics.warnings];
  for (const key of ['brand', 'address', 'phone', 'email', 'checkIn', 'checkOut']) {
    if (!context.hotel[key]) warnings.push(`Hotel field ${key} was not found.`);
  }
  if (context.hotel.coordinates.latitude === null || context.hotel.coordinates.longitude === null) warnings.push('Hotel coordinates were not found.');
  for (const [name, values] of Object.entries({ rooms, restaurants, weddingVenues, meetingVenues })) {
    if (!values.length) warnings.push(`No ${name} were discovered.`);
  }
  const record = { ...draft, imageAssets, validation: { valid: true, validatedAt: new Date().toISOString(), warnings } };
  annotateCompleteness(record);
  validateHotel(record);
  return record;
}

async function writeHotel(record, outputFile = path.resolve('output/hotel.json')) {
  const outputRoot = path.resolve('output');
  const target = path.resolve(outputFile);
  if (!target.startsWith(`${outputRoot}${path.sep}`)) throw new Error('Output file must stay inside output/.');
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  return target;
}

async function writeHotelContext(record, outputFile = path.resolve('output/hotel-context.json')) {
  const outputRoot = path.resolve('output');
  const target = path.resolve(outputFile);
  if (!target.startsWith(`${outputRoot}${path.sep}`)) throw new Error('Context output file must stay inside output/.');
  const contextRecord = {
    generatedAt: record.generatedAt,
    sourceUrl: record.sourceUrl,
    hotel: record.hotel,
    validation: {
      valid: record.validation.valid,
      warnings: record.validation.warnings.filter((warning) => warning.startsWith('Hotel field') || warning.startsWith('Hotel coordinates')),
    },
  };
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify(contextRecord, null, 2)}\n`, 'utf8');
  return target;
}

function argumentValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : null;
}

async function main() {
  const sourceUrl = process.argv[2];
  if (!sourceUrl) throw new Error('Usage: node backend/pipeline/scrape-hotel.js <hotel-url> [--skip-images] [--output output/file.json] [--context-output output/context.json]');
  const record = await scrapeHotel(sourceUrl, { downloadImages: !process.argv.includes('--skip-images') });
  const target = await writeHotel(record, argumentValue('--output') || undefined);
  const contextTarget = await writeHotelContext(record, argumentValue('--context-output') || undefined);
  logger.info('Hotel extraction completed', { target, contextTarget, rooms: record.rooms.length, restaurants: record.restaurants.length, weddingVenues: record.weddingVenues.length, meetingVenues: record.meetingVenues.length, images: record.imageAssets.length });
  logCompleteness(record.completeness);
}

function logCompleteness(completeness) {
  if (!completeness) return;
  const summary = { status: completeness.status, score: completeness.score, counts: completeness.counts };
  if (completeness.status === 'complete') logger.info('Scrape completeness: complete', summary);
  else if (completeness.status === 'partial') logger.warn('Scrape completeness: PARTIAL — review before publishing', { ...summary, reasons: completeness.reasons });
  else logger.error('Scrape completeness: EMPTY — do not publish, re-scrape with different sources', { ...summary, reasons: completeness.reasons });
}

if (require.main === module) main().catch((error) => { logger.error('Hotel extraction failed', { error: error.message, code: error.code }); process.exitCode = 1; });

module.exports = { scrapeHotel, writeHotel, writeHotelContext, logCompleteness };
