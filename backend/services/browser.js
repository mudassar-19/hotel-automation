const { chromium } = require('playwright');

async function createBrowserService(options = {}) {
  const ownsBrowser = !options.browser;
  const browser = options.browser || await chromium.launch({ headless: true });

  async function newPage() {
    const context = await browser.newContext({ userAgent: options.userAgent || 'HotelAutomationExtractor/1.0' });
    const page = await context.newPage();
    if (options.blockHeavyResources !== false) {
      await page.route('**/*', (route) => ['font', 'media'].includes(route.request().resourceType()) ? route.abort() : route.continue());
    }
    return { page, close: () => context.close() };
  }

  async function close() {
    if (ownsBrowser) await browser.close();
  }

  return { browser, newPage, close };
}

module.exports = { createBrowserService };
