const { createBrowserService } = require('../services/browser');
const { cleanText, firstNumber, slugify, uniqueBy } = require('../utils/extractor');
const { discoverRestEntities, scrapeEntityPages, extractLandingSections } = require('./common');

function normalizeVenue(detail, kind) {
  const capacityText = detail.text.match(/Capacity\s*:\s*([^\n]+)/i)?.[1] || null;
  const setting = /indoor|ballroom|conference/i.test(`${detail.name} ${detail.description}`) ? 'indoor'
    : /garden|beach|pool|terrace|deck|plaza|outdoor|open-air/i.test(`${detail.name} ${detail.description}`) ? 'outdoor' : null;
  const layout = kind === 'meeting' ? cleanText(detail.text.match(/Layout\s*:\s*([^\n]+)/i)?.[1]) : null;
  return {
    name: detail.name, slug: detail.slug || slugify(detail.name), capacity: firstNumber(capacityText),
    description: detail.description, setting, images: detail.images, sourceUrl: detail.url,
    ...(kind === 'meeting' ? { layout } : {}),
  };
}

async function scrapeVenues(hotelContext, kind, options = {}) {
  const origin = new URL(hotelContext.source.finalUrl).origin;
  const restBase = kind === 'wedding' ? 'wedding_venues' : 'meetings_events';
  const entities = await discoverRestEntities(origin, restBase);
  if (!entities.length) return [];
  const ownsService = !options.browserService;
  const service = options.browserService || await createBrowserService(options);
  try {
    const details = await scrapeEntityPages(service, entities, options);
    const landingPath = kind === 'wedding' ? '/weddings/' : '/meetings-and-events/';
    const landing = await extractLandingSections(service, `${origin}${landingPath}`, details.map((item) => item.name), options);
    return uniqueBy(details.map((detail) => normalizeVenue({ ...detail, text: `${detail.text}\n${landing[detail.name] || ''}` }, kind)).filter((item) => item.name), (item) => item.slug);
  } finally { if (ownsService) await service.close(); }
}

module.exports = { normalizeVenue, scrapeVenues };
