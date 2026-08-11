const { detectSource } = require('./detector');
const { fetchRenderedHtml } = require('../services/scrapingbee');
const { readConfig } = require('../config/env');
const dns = require('node:dns').promises;

const BLOCKED_OFFICIAL_HOSTS = ['expedia.', 'destify.', 'booking.', 'hotels.', 'tripadvisor.', 'travelocity.', 'orbitz.', 'priceline.', 'kayak.', 'facebook.', 'instagram.', 'youtube.', 'wikipedia.'];
function tokens(value) { return new Set(String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((token) => token.length > 2 && !['hotel', 'resort', 'spa', 'all', 'inclusive', 'family', 'luxury', 'adults', 'only'].includes(token))); }
function nameScore(name, text) {
  const wanted = tokens(name); const found = tokens(text);
  const compactName = [...wanted].join(''); const compactText = String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (compactName.length >= 8 && compactText.includes(compactName)) return 1;
  return wanted.size ? [...wanted].filter((token) => found.has(token)).length / wanted.size : 0;
}
function decodeUrl(value) {
  try {
    const parsed = new URL(value, 'https://duckduckgo.com');
    const decoded = parsed.searchParams.get('uddg') || (value.startsWith('/url?') ? parsed.searchParams.get('q') : value);
    return new URL(decoded).href;
  } catch { return null; }
}
function extractCandidates(html) {
  return [...html.matchAll(/href=["']([^"']+)["']/gi)].map((match) => decodeUrl(match[1].replaceAll('&amp;', '&'))).filter((url) => url?.startsWith('http'));
}
function allowed(url, type) {
  const host = new URL(url).hostname.toLowerCase();
  if (type === 'expedia') return host === 'expedia.com' || host.endsWith('.expedia.com');
  if (type === 'destify') return host === 'destify.com' || host.endsWith('.destify.com');
  return !BLOCKED_OFFICIAL_HOSTS.some((part) => host.includes(part)) && !host.includes('google.');
}
async function googleSearch(query, options = {}) {
  if (options.searchHtml) return options.searchHtml(query);
  try {
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; HotelAutomation/1.0)', 'accept-language': 'en-US,en;q=0.9' } });
    if (response.ok) {
      const html = await response.text();
      if (extractCandidates(html).length) return html;
    }
  } catch { /* use paid fallback */ }
  const config = readConfig();
  if (!config.scraper.apiKey) throw new Error('SCRAPER_API_KEY is required for automatic source discovery.');
  return (await fetchRenderedHtml(`https://www.google.com/search?q=${encodeURIComponent(query)}`, { apiKey: config.scraper.apiKey, customGoogle: true, renderJs: false, timeout: 140000 })).html;
}
async function discoverSources(inputUrl, hotelName, options = {}) {
  const current = detectSource(inputUrl); const result = { [current]: inputUrl }; const missing = ['official', 'expedia', 'destify'].filter((type) => type !== current);
  for (const type of missing) {
    const qualifier = type === 'official' ? 'official website' : `site:${type}.com`;
    const html = await googleSearch(`"${hotelName}" ${qualifier}`, options);
    const candidates = extractCandidates(html).filter((url) => allowed(url, type));
    let candidate = candidates.find((url) => nameScore(hotelName, decodeURIComponent(url)) >= 0.45);
    if (!candidate && type === 'official') {
      const compact = [...tokens(hotelName)].join('');
      if (compact.length >= 8) {
        for (const inferred of [`https://www.${compact}.com/`, `https://${compact}.com/`]) {
          try { await dns.lookup(new URL(inferred).hostname); candidate = inferred; break; } catch { /* try next inferred domain */ }
        }
      }
    }
    if (candidate) result[type] = candidate;
  }
  return result;
}
module.exports = { discoverSources, extractCandidates, nameScore, allowed };
