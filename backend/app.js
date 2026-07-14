const express = require('express');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_request, response) => response.json({ status: 'ok' }));

const operations = { '/scrape': 'scrape', '/generate': 'generate', '/media': 'media', '/publish': 'publish' };
for (const [route, operation] of Object.entries(operations)) {
  app.post(route, (request, response) => response.status(501).json({
    status: 'not_implemented',
    operation,
    message: `${operation} is scaffolded but not implemented yet.`,
    received: request.body,
  }));
}

app.use((_request, response) => response.status(404).json({ status: 'error', message: 'Route not found.' }));

module.exports = app;
