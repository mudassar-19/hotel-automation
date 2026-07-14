const { scrape } = require('./scrape');
const { validateHotelContext } = require('./validate');
const { createPipelineRun, updateRun } = require('../models/pipeline-run');
const { logger } = require('../utils/logger');

async function processHotel(sourceUrl, options = {}) {
  let run = createPipelineRun(sourceUrl);
  try {
    run = updateRun(run, 'scrape', 'scraped');
    logger.info('Pipeline stage started', { runId: run.id, stage: 'scrape' });
    const context = await (options.scrape || scrape)(sourceUrl, options.scraper);
    validateHotelContext(context);
    run = updateRun(run, 'validate', 'verified');
    logger.info('Pipeline completed', { runId: run.id, status: run.status });
    return { run, context };
  } catch (error) {
    run = updateRun(run, run.currentStage || 'unknown', 'failed', error);
    logger.error('Pipeline failed', { runId: run.id, stage: run.currentStage, error: error.message });
    error.run = run;
    throw error;
  }
}

module.exports = { processHotel };
