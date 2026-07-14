# Week 2 Day 1 — Hotel Context Builder review

## Contract

Input: one public hotel URL.  
Output: schema-valid, CMS-independent `hotelContext` containing identity, brand, destination, country, address, coordinates, description, amenities, hero images, provenance, lifecycle state, and extraction diagnostics.

## Reliability behavior

- HTTP/HTTPS input validation.
- Redirect and canonical URL capture.
- Navigation retry with configurable timeout/delay.
- Browser reuse for batch processing.
- JSON-LD graph/array parsing with metadata fallback.
- Address, country, coordinates, image URL, whitespace, and duplicate normalization.
- Malformed JSON-LD diagnostics.
- Soft anti-bot/error-page detection even when the server returns HTTP 200.
- AJV validation before downstream stages.
- Browser contexts close in `finally`; caller-owned browsers remain open.

## Live verification — 2026-07-14

| Site | Result |
|---|---|
| Secrets Akumal Riviera Maya | Valid context extracted |
| Breathless Cancun Soul (Hyatt) | Hyatt soft-block detected; rejected with `SCRAPER_BLOCKED` |
| Hyatt Ziva Cancun | Hyatt soft-block detected; rejected with `SCRAPER_BLOCKED` |

The builder no longer treats a Hyatt error page as hotel data. A later transport/provider adapter may retry blocked sources through an authorized rendering provider. Room scraping remains gated pending review of this Day 1 module.

## ScrapingBee fallback

- Direct Playwright remains the first and free transport.
- `SCRAPER_BLOCKED` triggers ScrapingBee only when `SCRAPER_PROVIDER=scrapingbee` and a local API key exists.
- The API key was verified with a minimal request.
- The default rendered Hyatt request returned HTTP 429 and no usable hotel HTML.
- Premium proxy support is opt-in; stealth proxy and CAPTCHA bypass are not enabled.
- Provider failures remain explicit and never become hotel records.
