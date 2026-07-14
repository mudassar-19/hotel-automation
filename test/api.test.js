const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../backend/app');

async function withServer(run) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('GET /health reports an operational service', async () => withServer(async (baseUrl) => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
}));

test('placeholder operations are explicit and preserve input', async () => withServer(async (baseUrl) => {
  const response = await fetch(`${baseUrl}/scrape`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/hotel' }),
  });
  const body = await response.json();
  assert.equal(response.status, 501);
  assert.equal(body.operation, 'scrape');
  assert.equal(body.received.url, 'https://example.com/hotel');
}));
