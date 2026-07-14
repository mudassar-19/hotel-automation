const fs = require('node:fs/promises'); const path = require('node:path'); const { enrichHotel } = require('./batch-generator'); const { logger } = require('../utils/logger');
async function run(inputFile, options = {}) { const source = path.resolve(inputFile); const record = JSON.parse(await fs.readFile(source, 'utf8')); const enriched = await enrichHotel(record, options); const parsed = path.parse(source); const target = options.output || path.join(parsed.dir, `${parsed.name}.enriched.json`); await fs.writeFile(target, `${JSON.stringify(enriched, null, 2)}\n`); return target; }
async function main() { const input = process.argv[2]; if (!input) throw new Error('Usage: node backend/ai/index.js <output/hotel.json>'); const target = await run(input); logger.info('AI enrichment completed', { target }); }
if (require.main === module) main().catch((error) => { logger.error('AI enrichment failed', { error: error.message }); process.exitCode = 1; });
module.exports = { run, enrichHotel };
