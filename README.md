# Hotel Automation

Node.js foundation for a data-driven hotel website production pipeline using WordPress, Elementor, Pods, Playwright, and eventually n8n orchestration.

## Current status

- Express API scaffold with health and placeholder operation endpoints
- Validated Secrets Akumal master record and JSON Schema
- WordPress template and private field mapping
- Example hotel record
- Automated API tests

The first Playwright module extracts a hotel name. AI enrichment, production publishing, and n8n orchestration remain intentionally deferred until the modular services are ready.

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
- `backend/data/hotel.schema.json` — central data contract
- `docs/` — WordPress/template analysis
- `output/` — local hotel records (ignored except examples)
- `images/` and `temp/` — ignored runtime data
- `n8n/` — future orchestration workflow
- `prompts/` — future AI prompt templates
- `test/` — automated tests

## Security

Never commit `.env`, WordPress application passwords, API keys, downloaded source media, or generated hotel output. Use `.env.example` for variable names only.
