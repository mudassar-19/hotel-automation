# Hotel Automation

Node.js foundation for a data-driven hotel website production pipeline using WordPress, Elementor, Pods, Playwright, and eventually n8n orchestration.

## Current status

- Express API scaffold with health and placeholder operation endpoints
- Validated Secrets Akumal master record and JSON Schema
- WordPress template and private field mapping
- CMS-independent Hotel Context Builder
- Pipeline orchestration, lifecycle manifests, validation, config, and structured logging
- Example hotel record
- Automated API tests

The Playwright context stage extracts core hotel facts into a validated CMS-independent contract. Entity scraping, AI enrichment, production publishing, and n8n orchestration remain intentionally deferred.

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

The API starts at `http://localhost:3000` by default. Check it with `GET /health`.

## Project layout

- `backend/` — API and future business modules
- `backend/pipeline/` — stage orchestration and validation boundaries
- `backend/config/` — environment-derived configuration
- `backend/data/hotel.schema.json` — central data contract
- `assets/` — original, optimized, WordPress, and temporary asset stages
- `docs/` — WordPress/template analysis
- `output/` — local hotel records (ignored except examples)
- `images/` and `temp/` — ignored runtime data
- `n8n/` — future orchestration workflow
- `prompts/` — future AI prompt templates
- `test/` — automated tests

## Security

Never commit `.env`, WordPress application passwords, API keys, downloaded source media, or generated hotel output. Use `.env.example` for variable names only.
