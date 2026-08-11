const ENDPOINT = 'https://app.scrapingbee.com/api/v1/';

async function fetchRenderedHtml(targetUrl, options = {}) {
  if (!options.apiKey) throw new Error('SCRAPER_API_KEY is required for ScrapingBee fallback.');
  const query = new URLSearchParams({
    url: targetUrl,
    render_js: options.renderJs === false ? 'false' : 'true',
    wait_browser: 'domcontentloaded',
    block_resources: 'true',
    transparent_status_code: 'true',
  });
  if (options.premiumProxy) query.set('premium_proxy', 'true');
  if (options.stealthProxy) query.set('stealth_proxy', 'true');
  if (options.countryCode) query.set('country_code', options.countryCode);
  if (options.waitMs) query.set('wait', String(options.waitMs));
  if (options.customGoogle) query.set('custom_google', 'true');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeout || 140_000);
  try {
    const response = await fetch(`${ENDPOINT}?${query}`, {
      headers: { Authorization: `Bearer ${options.apiKey}` },
      signal: controller.signal,
    });
    const html = await response.text();
    if (!response.ok) {
      const error = new Error(`ScrapingBee-rendered request returned HTTP ${response.status}.`);
      error.code = 'SCRAPINGBEE_REQUEST_FAILED';
      error.httpStatus = response.status;
      error.responseBody = html.slice(0, 500);
      error.cost = Number(response.headers.get('spb-cost')) || null;
      throw error;
    }
    return {
      html,
      httpStatus: response.status,
      cost: Number(response.headers.get('spb-cost')) || null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { fetchRenderedHtml };
