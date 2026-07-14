require('dotenv').config();
const app = require('./app');
const { readConfig } = require('./config/env');
const { logger } = require('./utils/logger');

const { port } = readConfig();

const server = app.listen(port, () => logger.info('Hotel automation API listening', { port }));

function shutdown(signal) {
  logger.info('Shutdown signal received', { signal });
  server.close((error) => {
    if (error) {
      logger.error('Server shutdown failed', { error: error.message });
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
