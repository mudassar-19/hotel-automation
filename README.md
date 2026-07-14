# Hotel Automation

Node.js data-extraction engine for producing validated hotel records from official hotel websites.

## Current status

- Express API scaffold and automated tests
- Reusable Playwright browser service with ScrapingBee blocked-page fallback
- Hotel, room, restaurant, wedding venue, and meeting venue scrapers
- Image discovery, download, resize, and WebP optimization
- End-to-end scraping CLI and JSON Schema validation
- Pipeline lifecycle manifests, config, and structured logging

The Week 2 engine extracts source data only. AI enrichment, WordPress publishing, and n8n orchestration remain intentionally deferred.

## Requirements

- Node.js 20 or newer
- npm

## Setup

```bash
npm install
cp .env.example .env
npm test
npm run dev
```

Generate a complete record without downloading images:

```bash
npm run scrape:hotel -- https://secretsakumalresort.com --skip-images
```

Generate the record and process all discovered images:

```bash
npm run scrape:hotel -- https://secretsakumalresort.com
```

The command writes `output/hotel.json`. See `docs/week-2-extraction-review.md` for the verified inventory and known source-data gaps.

The CLI also writes the standalone Day 1 deliverable to `output/hotel-context.json`. Use `--output` and `--context-output` to retain named records from multi-hotel test runs.

Multi-source mode accepts official, Expedia, and Destify URLs for the same hotel:

```bash
npm run scrape:multi -- https://official.example/hotel https://www.expedia.com/example https://destify.com/example --skip-images
```

The source detector selects an adapter, every adapter returns the common contract, and the merger applies the priority `official > Expedia > Destify` while retaining Expedia review/pricing summaries and Destify wedding information. ScrapingBee uses premium proxies for Destify and automatically escalates Expedia from premium to stealth after a 403/429 response. Stealth requests consume substantially more credits. The adapters do not bypass authentication or access private data.

Automatic discovery accepts one official, Expedia, or Destify URL, identifies the hotel, searches for the other source pages, and merges the sources that can be verified:

```bash
npm run scrape:auto -- https://secretsakumalresort.com/ --skip-images
```

Destify is optional. Search discovery and protected provider pages consume ScrapingBee credits; Expedia commonly requires the 75-credit stealth tier.

## Week 3 AI enrichment

After producing a validated raw hotel record, generate CMS-ready AI content independently of WordPress:

```bash
npm run enrich:hotel -- output/hotel.json
```

The command writes `output/hotel.enriched.json`. Prompts live under `prompts/`, entity collections are generated in small batches, Responses API structured outputs enforce JSON schemas, and the validator rejects missing or mismatched entity content. The default model is `gpt-5.5`. Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` in the ignored local `.env`.

## Week 4 WordPress publishing

Publishing is API-only and guarded by `ALLOW_WRITE=true`. Keep the default `WORDPRESS_PUBLISH_STATUS=draft` until staging verification is complete.

```bash
npm run publish:hotel -- output/secrets-akumal.enriched.json
```

The pipeline validates enrichment, uploads/reuses media, idempotently upserts CPTs and pages by slug, writes audited Pods fields, applies Rank Math metadata, verifies posts/media/links, writes a published JSON copy, and always produces `output/publish-report.json`. It never edits Elementor JSON directly.

For Expedia input, use the individual hotel URL ending in `.Hotel-Information`. `Hotel-Search?selected=...` URLs are search-session links and are rejected because they can resolve to a list of properties rather than a stable hotel identity.

## Project layout

- `backend/scraper/` - source-data extraction modules
- `backend/media/` - image discovery, download, and optimization
- `backend/pipeline/` - end-to-end CLI and orchestration
- `backend/validator/` - generated-record validation
- `backend/data/` - JSON Schemas
- `assets/` - ignored downloaded and optimized media
- `docs/` - architecture and template analysis
- `output/` - generated and example hotel records
- `test/` - automated tests

## Security

Never commit `.env`, WordPress application passwords, API keys, or downloaded source media. Use `.env.example` for variable names only. `output/hotel.json` is intentionally tracked as the Week 2 deliverable and must not contain credentials.
