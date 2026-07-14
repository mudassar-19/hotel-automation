const { createBrowserService } = require('../services/browser');
const { cleanText, slugify, uniqueBy } = require('../utils/extractor');
const { discoverRestEntities, scrapeEntityPages, extractLandingSections } = require('./common');

function normalizeRestaurant(detail) {
  const hours = detail.text.match(/Hours?\s*:\s*([^\n]+)/i)?.[1] || null;
  const serves = detail.text.match(/Serves?\s*:\s*([^\n]+)/i)?.[1] || null;
  const type = detail.text.split(/\r?\n/).map(cleanText).find((line) => line && line !== detail.name && /restaurant|bar|café|cafe|grill|buffet|lounge/i.test(line)) || null;
  const dressCode = detail.text.match(/Dress Code\s*:\s*([^\n]+)/i)?.[1] || null;
  const reservationText = detail.text.match(/Reservations?\s*:\s*([^\n]+)/i)?.[1] || null;
  return {
    name: detail.name, slug: detail.slug || slugify(detail.name), cuisine: cleanText(type), description: detail.description,
    dressCode: cleanText(dressCode), reservationRequired: reservationText ? /required|yes/i.test(reservationText) : null,
    hours: cleanText(hours), serves: cleanText(serves), images: detail.images, sourceUrl: detail.url,
  };
}

async function scrapeRestaurants(hotelContext, options = {}) {
  const origin = new URL(hotelContext.source.finalUrl).origin;
  const entities = await discoverRestEntities(origin, 'restaurant_bar');
  if (!entities.length) return [];
  const ownsService = !options.browserService;
  const service = options.browserService || await createBrowserService(options);
  try {
    const details = await scrapeEntityPages(service, entities, options);
    const landing = await extractLandingSections(service, `${origin}/dine-and-drink/`, details.map((item) => item.name), options);
    return uniqueBy(details.map((detail) => normalizeRestaurant({ ...detail, text: `${detail.text}\n${landing[detail.name] || ''}` })).filter((item) => item.name), (item) => item.slug);
  } finally { if (ownsService) await service.close(); }
}

module.exports = { scrapeRestaurants, normalizeRestaurant };
