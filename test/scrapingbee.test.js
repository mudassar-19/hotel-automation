const assert = require('node:assert/strict');
const test = require('node:test');
const { fetchRenderedHtml } = require('../backend/services/scrapingbee');

test('ScrapingBee client uses bearer auth and safe rendered-page parameters', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('url'), 'https://example.com/hotel');
    assert.equal(parsed.searchParams.get('render_js'), 'true');
    assert.equal(parsed.searchParams.get('wait_browser'), 'domcontentloaded');
    assert.equal(parsed.searchParams.get('stealth_proxy'), null);
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    return new Response('<h1>Example Hotel</h1>', { status: 200, headers: { 'spb-cost': '5' } });
  };
  try {
    const result = await fetchRenderedHtml('https://example.com/hotel', { apiKey: 'test-key' });
    assert.equal(result.cost, 5);
    assert.match(result.html, /Example Hotel/);
  } finally {
    global.fetch = originalFetch;
  }
});
