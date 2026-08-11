const { createBrowserService } = require('../services/browser');
const { cleanText, firstNumber, slugify, uniqueBy } = require('../utils/extractor');
const { scrapeEntityPages } = require('./common');

async function discoverRoomUrls(origin) {
  for (const path of ['/loftocean_room-sitemap.xml', '/wp-sitemap-posts-loftocean_room-1.xml']) {
    try {
      const response = await fetch(`${origin}${path}`);
      if (!response.ok) continue;
      const xml = await response.text();
      const urls = [...xml.matchAll(/<loc>(https?:\/\/[^<]+\/rooms-and-suites\/[^<]+)<\/loc>/g)].map((match) => match[1]);
      if (urls.length) return [...new Set(urls)].map((url) => ({ url, slug: new URL(url).pathname.split('/').filter(Boolean).pop(), id: null, name: null }));
    } catch { /* try next discovery source */ }
  }
  try {
    const response = await fetch(`${origin}/rooms-and-suites/`);
    if (response.ok) {
      const html = await response.text();
      const escapedOrigin = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`(?:https?:)?//[^"'<>\\s]+/rooms-and-suites/[^"'<>#?\\s]+|/rooms-and-suites/[^"'<>#?\\s]+`, 'gi');
      const urls = [...html.matchAll(pattern)].map((match) => {
        try { return new URL(match[0].replaceAll('&amp;', '&'), origin).href; } catch { return null; }
      }).filter((url) => url && new RegExp(`^${escapedOrigin}/rooms-and-suites/[^/]+/?$`, 'i').test(url));
      if (urls.length) return [...new Set(urls)].map((url) => ({ url, slug: new URL(url).pathname.split('/').filter(Boolean).pop(), id: null, name: null }));
    }
  } catch { /* no landing-page discovery available */ }
  return [];
}

function normalizeRoom(detail) {
  const subtitle = detail.text.match(/([\d,]+)\s*sq\.?\s*ft\.?\s*\/\s*([^/\n]+)\s*\/\s*(\d+)\s*Guests?/i);
  const bedLine = detail.text.match(/(?:1|one)\s+king(?:-size)?\s+bed(?:\s+or\s+(?:2|two)\s+double\s+beds?)?|(?:2|two)\s+double\s+beds?/i)?.[0] || null;
  const amenities = [...detail.text.matchAll(/^\s*[•*-]\s*(.+)$/gm)].map((match) => cleanText(match[1])).filter(Boolean);
  return {
    name: detail.name, slug: detail.slug || slugify(detail.name), guests: subtitle ? Number(subtitle[3]) : null,
    beds: bedLine ? [cleanText(bedLine)] : [], sizeSqFt: subtitle ? firstNumber(subtitle[1]) : null,
    view: subtitle ? cleanText(subtitle[2]) : null, description: detail.description,
    amenities: [...new Set(amenities)], images: detail.images, sourceUrl: detail.url,
  };
}

async function scrapeRooms(hotelContext, options = {}) {
  const origin = new URL(hotelContext.source.finalUrl).origin;
  const entities = await discoverRoomUrls(origin);
  if (!entities.length) return [];
  const ownsService = !options.browserService;
  const service = options.browserService || await createBrowserService(options);
  try {
    const details = await scrapeEntityPages(service, entities, options);
    return uniqueBy(details.map(normalizeRoom).filter((room) => room.name), (room) => room.slug);
  } finally { if (ownsService) await service.close(); }
}

module.exports = { scrapeRooms, normalizeRoom, discoverRoomUrls };
