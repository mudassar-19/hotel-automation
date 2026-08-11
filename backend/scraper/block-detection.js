// Shared anti-bot / soft-block detection for official-site scraping.
//
// Previously blocks were only detected by matching a handful of phrases in the
// page title/heading, and HTTP status codes were ignored entirely. Playwright's
// page.goto resolves even on 403/429/503, so rate-limited and JS-challenge pages
// (Cloudflare "Just a moment…", Akamai, PerimeterX, empty-DOM challenges) passed
// as "successful" fetches and produced a hotel record with a name but zero
// entities — indistinguishable from a clean empty result.
//
// detectBlock() classifies a fetch from its status code and visible identity so
// blocks can be surfaced, retried via ScrapingBee, and recorded explicitly.

const HARD_BLOCK_STATUSES = new Set([401, 403, 407, 429]);

// Challenge/anti-bot signatures. Matched against normalized page identity
// (h1 + title + og:site_name) and, for short pages, the body text.
const IDENTITY_PATTERNS = [
  /\bsorry\b/,
  /access denied/,
  /request blocked/,
  /you have been blocked/,
  /verify you are (?:a )?human/,
  /are you (?:a )?(?:human|robot)/,
  /captcha/,
  /just a moment/,
  /checking your browser/,
  /attention required/,
  /pardon our interruption/,
  /unusual traffic/,
  /rate limit(?:ed)?/,
  /ddos protection/,
  /security check/,
  /bot(?: |-)?detection/,
  /please enable (?:javascript|cookies)/,
];

// Signatures that only count when the page is otherwise near-empty (a real hotel
// page can legitimately mention "javascript" or "ray id" in a footer/script).
const BODY_PATTERNS = [
  /enable javascript to continue/,
  /please enable javascript/,
  /checking your browser before/,
  /verify you are (?:a )?human/,
  /captcha/,
  /cf-ray|ray id/,
  /incident id/,
];

function normalize(value) {
  return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function detectBlock({ httpStatus, identity, bodyText } = {}) {
  const status = Number(httpStatus) || null;

  if (status && HARD_BLOCK_STATUSES.has(status)) {
    return { blocked: true, httpStatus: status, reason: `Official site returned HTTP ${status} (anti-bot block or rate limit).` };
  }
  if (status && status >= 500) {
    return { blocked: true, httpStatus: status, reason: `Official site returned HTTP ${status} (server error or soft block).` };
  }

  const id = normalize(identity);
  const idHit = IDENTITY_PATTERNS.find((pattern) => pattern.test(id));
  if (idHit) {
    return { blocked: true, httpStatus: status, reason: `Official site served an anti-bot / challenge page ("${String(idHit).replace(/[\\/]/g, '')}").` };
  }

  const body = normalize(bodyText);
  // Challenge pages carry almost no content; only trust body signatures when the
  // page is short so a full hotel page cannot self-flag.
  if (body && body.length < 1200) {
    const bodyHit = BODY_PATTERNS.find((pattern) => pattern.test(body));
    if (bodyHit) {
      return { blocked: true, httpStatus: status, reason: `Official site served a near-empty challenge page ("${String(bodyHit).replace(/[\\/]/g, '')}").` };
    }
  }

  return { blocked: false, httpStatus: status };
}

// Convenience wrapper for callers that only hold a raw HTML string (e.g. the
// ScrapingBee-rendered generic fallback).
function detectBlockInHtml(html, httpStatus = null) {
  const text = String(html || '');
  const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const h1 = text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  const body = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return detectBlock({ httpStatus, identity: `${h1} ${title}`, bodyText: body });
}

module.exports = { detectBlock, detectBlockInHtml, HARD_BLOCK_STATUSES };
