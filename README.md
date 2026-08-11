# Hotel Automation / Hotel Studio

Hotel Automation is a Node.js application that turns one public hotel URL into reviewed, AI-enriched content and publishes that content into an audited WordPress hotel template.

The system is deliberately a supervised pipeline rather than a blind website generator. It collects factual hotel data, validates it, pauses for a person to approve cards and images, generates marketing copy from the approved facts, publishes through the WordPress REST API, and verifies the result.

> **Handoff status (August 2026):** The scraping, validation, AI enrichment, media, WordPress publishing, and publication-verification layers are implemented. A local review UI and persistent job manager have also been rebuilt, but those files and several scraper/publisher improvements are currently uncommitted. Read [Current state and known limitations](#current-state-and-known-limitations) before making changes.

## What the project is trying to achieve

The long-term goal is to reduce the manual work required to launch a hotel marketing website. A developer or operator should be able to provide one official, Expedia, or Destify hotel URL and receive a populated WordPress site built from traceable source data.

The intended end-to-end flow is:

```text
Hotel URL
  -> identify and scrape the source
  -> discover matching official / Expedia / Destify pages
  -> merge facts and retain provenance
  -> validate the raw hotel record
  -> show content and images for human review
  -> apply the approved selections
  -> generate structured copy with OpenAI
  -> validate the enriched record
  -> verify the target WordPress template
  -> upload media and upsert WordPress content
  -> publish SEO metadata
  -> verify posts, fields, media, and links
  -> write a publication report
```

The project does **not** treat AI output as source truth. Scraped facts and generated copy remain separate so unsupported claims can be detected and source records can be regenerated without carrying WordPress state back into the scraper.

## Technology stack

- Node.js 20 or newer (CommonJS modules)
- Express 5 for the local API and static UI
- Playwright for direct browser extraction
- ScrapingBee as an optional fallback for blocked or JavaScript-heavy pages
- AJV and JSON Schema for record validation
- Sharp for image resizing and WebP optimization
- OpenAI Responses API for structured content generation
- WordPress REST API with application-password authentication
- Node's built-in test runner (`node --test`)

There is no database. Local job state and pipeline artifacts are stored as JSON under `output/`.

## Repository map

```text
backend/
  ai/                 OpenAI client, schemas, prompt loading, generators, validation
  config/             Environment parsing and defaults
  data/               JSON Schemas for source/domain records
  jobs/               Local UI job lifecycle and human-selection logic
  media/              Image discovery, download, and optimization
  models/             Pipeline lifecycle models
  pipeline/           CLI and programmatic orchestration entry points
  scraper/            Source adapters and hotel/entity extraction
    base/              Shared scraper contracts
    destify/           Destify adapter
    expedia/           Expedia adapter
    official/          Official-site adapters and generic extraction
  services/           Browser, ScrapingBee, and schema-validation services
  validator/          Hotel-record validation
  wordpress/          REST client, publishers, SEO, verification, template checks
  app.js               Express routes and static-file server
  server.js            HTTP server entry point

prompts/               Versioned prompts grouped by generated content type
public/                Hotel Studio local dashboard and review screens
docs/                  Architecture notes, source mapping, milestone reviews
test/                  Unit and integration-style tests with mocked boundaries
assets/                Downloaded and optimized media (mostly Git-ignored)
output/                Generated hotel records, run state, and reports
recovery/              Recovered pre-WP-Engine artifacts and dangling Git blobs
scripts/               WordPress audit/preview utilities
```

## Architecture and data boundaries

The pipeline has three important contracts.

### 1. Raw hotel record

A raw record contains facts collected from public sources. Its main shape is:

```js
{
  schemaVersion,
  generatedAt,
  sourceUrl,
  hotel,
  rooms,
  restaurants,
  weddingVenues,
  meetingVenues,
  imageAssets,
  reviews,
  pricing,
  sources,
  validation
}
```

Multi-source records may additionally include source-specific inventories and galleries such as `roomInventories`, `restaurantInventories`, `homeGallery`, `activityGallery`, and `spaGallery`. These inventories allow the review UI to show where cards came from instead of flattening away all source context.

Raw output is validated with `backend/data/scraped-hotel.schema.json`. Missing optional information is recorded as a warning. The scraper should not invent check-in times, coordinates, capacities, or similar facts.

### 2. Enriched hotel record

AI enrichment preserves the raw facts and adds content such as:

- Homepage copy
- Hotel FAQs
- Per-room content and SEO descriptions
- Restaurant descriptions and FAQs
- Wedding and meeting venue content
- Rank Math-style SEO fields
- Editorial guides/blogs
- Hotel comparison content when comparison inputs exist
- AI generation metadata

Every entity receives `aiContent`, and its generated slug must match the source entity slug. `backend/ai/validator.js` rejects incomplete or structurally inconsistent enrichment before WordPress publishing begins.

### 3. WordPress deployment state

WordPress IDs, media IDs, links, and publication results are deployment details. They are added during publishing and written to a separate `*.published.json` artifact plus a publication report.

Do not add WordPress IDs to scraper logic or use existing WordPress copy as the primary factual source. The architectural rule is:

```text
source facts != generated copy != CMS deployment state
```

## How scraping works

### Source detection

`backend/scraper/detector.js` classifies a URL as official, Expedia, or Destify. `backend/scraper/index.js` then selects the corresponding adapter. Every adapter returns the common raw-record contract.

Use a stable Expedia property URL ending in `.Hotel-Information`. Expedia search-session URLs such as `Hotel-Search?selected=...` are rejected because they may resolve to a list or a different property.

### Direct extraction and fallback

Official extraction first uses Playwright. It reads structured data, metadata, page content, REST endpoints, and sitemaps where available. Site-specific modules handle rooms, dining, wedding venues, and meeting venues; the generic official adapter provides a fallback for unfamiliar sites.

Soft block pages are detected even when the server returns HTTP 200. If `SCRAPER_PROVIDER=scrapingbee` and `SCRAPER_API_KEY` is configured, blocked/provider extraction can retry through ScrapingBee. Expedia may escalate from premium proxy mode to stealth after HTTP 403/429. This can consume substantially more provider credits.

The adapters only use public pages. They do not bypass authentication or retrieve private hotel data.

### Automatic multi-source discovery

`backend/pipeline/scrape-auto-source.js` performs this sequence:

1. Scrape the supplied URL.
2. Extract the hotel name.
3. Search for matching official, Expedia, and Destify pages.
4. Scrape discovered candidates.
5. Reject candidates whose hotel-name score is too low.
6. Merge the accepted records.
7. Validate the merged result.

The effective merge priority is:

```text
official > Expedia > Destify
```

Official facts normally win. Expedia remains valuable for reviews, pricing, nearby information, and supplemental inventories. Destify is primarily useful for wedding content. Each source and source URL is retained for traceability.

### Media processing

Image discovery scans the hotel and entity records, removes duplicate URLs, and records where images were found. Unless `--skip-images` is used, images are downloaded, content-checked, resized, and converted to WebP with Sharp.

Generated paths are repository-relative. Original and optimized binaries are ignored by Git, while their metadata is retained in JSON output.

## Human review and the Hotel Studio UI

The Express application serves a private local dashboard from `public/`.

Start it with:

```bash
npm run dev
```

Then open `http://localhost:3000`.

### UI lifecycle

1. The user enters an official, Expedia, or Destify URL.
2. `POST /api/runs` creates a UUID job under `output/runs/<job-id>/`.
3. The job manager starts automatic discovery, scraping, merging, and validation in the background.
4. The UI polls the job and displays progress and logs.
5. After scraping, the job enters `review` status and stops at 17%.
6. Review tabs show hero, home, rooms, dining, activities, spa, weddings, meetings, and nearby cards. Where possible, official, Expedia, and Destify inventories have separate tabs.
7. The user can exclude cards and choose one image per selected item.
8. Approval writes `hotel.selected.json`, runs AI enrichment, and then invokes WordPress publishing.
9. A successful run reaches `completed`, stores the published URL, and exposes it in the dashboard.

### Job files

Each run may contain:

```text
output/runs/<job-id>/
  job.json                  Public job state and logs
  hotel.json                Validated scraped/merged record
  hotel.selected.json       Record after manual selections
  hotel.enriched.json       AI-enriched record
  hotel.published.json      Record updated with WordPress references
  publish-report.json       Actions, counts, errors, and verification result
```

Jobs are loaded from disk when the server starts. A queued/running job older than `JOB_STALE_RUNNING_MS` is marked failed rather than resumed. Work runs inside the Express process; there is no external queue or worker.

### Current API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Basic process health check |
| `GET` | `/api/runs` | List runs (`/api/jobs` is an alias) |
| `POST` | `/api/runs` | Create and start a scrape |
| `GET` | `/api/runs/:id` | Retrieve one run and review sections |
| `PUT` | `/api/jobs/:id/selections` | Save card/image selections |
| `POST` | `/api/jobs/:id/approve` | Approve, enrich, and publish |
| `POST` | `/api/runs/:id/cancel` | Mark a run cancelled |

The UI submits `{ "url": "https://..." }`. The jobs API also accepts `sourceUrl`, `mode`, and `downloadImages`.

## AI enrichment

Run enrichment independently with:

```bash
npm run enrich:hotel -- output/hotel.json
```

This writes `output/hotel.enriched.json` unless a programmatic output path is supplied.

Prompts live under `prompts/`. Collection generators batch entities so rooms, restaurants, and venues are processed in manageable requests. JSON schemas are passed to the OpenAI Responses API, and local validation runs again after generation.

The default configured model is `gpt-5.5`, but `OPENAI_MODEL` can override it. Changing models or prompt schemas requires rerunning the AI test suite and validating at least one representative hotel because downstream publishing assumes the enriched fields exist.

## WordPress publishing

Run the publisher independently with:

```bash
npm run publish:hotel -- output/hotel.enriched.json
```

Publishing is API-only. It does not automate wp-admin and it intentionally avoids rewriting Elementor JSON.

### Safety gates

The publisher will not mutate WordPress unless:

```env
ALLOW_WRITE=true
```

Keep `WORDPRESS_PUBLISH_STATUS=draft` for the first run against any clone.

Before writes, the publisher:

1. Authenticates with the configured application password.
2. Verifies all configured custom-post-type REST bases.
3. Confirms required WordPress REST namespaces.
4. Confirms the active CozyStay theme.
5. Confirms required content types.
6. Confirms expected Elementor pages, templates, and template hashes.

The current checks are intentionally locked to the audited Secrets Akumal-style WordPress/Elementor installation. A different WordPress site will fail preflight even if authentication works. Do not weaken this check casually: add an explicit template adapter or configuration profile for a new template.

### Publishing behavior

After preflight, the publisher:

- Downloads/optimizes any remote images not already prepared
- Uploads media and reuses known WordPress media IDs
- Upserts rooms, restaurants, wedding venues, and meeting venues by slug
- Writes audited Pods/meta fields
- Updates the homepage and landing-page data while preserving Elementor structures
- Applies SEO metadata
- Optionally publishes generated blogs and comparison pages when called with `publishGeneratedPages: true` programmatically
- Reads the created/updated content back for verification
- Writes `output/publish-report.json` even when publishing throws
- Writes a `*.published.json` record on successful completion

The default CLI does not enable generated blog/comparison page publishing.

### Smoke test

Before a full write to a disposable clone, run:

```bash
npm run wp:smoke
```

The smoke test creates, reads, and deletes a uniquely named draft page. Confirm the configured WordPress URL is a disposable/staging clone before enabling writes.

## Setup

### 1. Install prerequisites

- Node.js 20+
- npm
- Access to a disposable WordPress clone for publishing work
- An OpenAI API key for enrichment
- A ScrapingBee key only if protected sites need provider extraction

### 2. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 3. Create local configuration

Copy `.env.example` to `.env` and populate only the services you need:

```bash
cp .env.example .env
```

On PowerShell:

```powershell
Copy-Item .env.example .env
```

Never commit `.env`, application passwords, API keys, provider credentials, or downloaded source media.

### 4. Run tests

```bash
npm test
```

### 5. Start the local UI

```bash
npm run dev
```

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Express server port |
| `NODE_ENV` | `development` | Runtime environment label |
| `SCRAPER_TIMEOUT_MS` | `30000` | General scraper timeout |
| `SCRAPE_JOB_TIMEOUT_MS` | `600000` | UI job scrape timeout |
| `JOB_STALE_RUNNING_MS` | `600000` | Age after which interrupted jobs become failed |
| `SCRAPER_PROVIDER` | `playwright` in code | Direct/provider strategy; `.env.example` selects ScrapingBee |
| `SCRAPER_API_KEY` | empty | ScrapingBee API key |
| `SCRAPER_PROXY_MODE` | `auto` | Provider proxy selection |
| `SCRAPER_COUNTRY_CODE` | `us` | Provider country code |
| `SCRAPER_WAIT_MS` | `3000` | Provider rendered-page wait |
| `OPENAI_API_KEY` | empty | Required for AI enrichment |
| `OPENAI_MODEL` | configured in `.env.example` | Structured generation model |
| `WORDPRESS_BASE_URL` | empty | Target WordPress base URL |
| `WORDPRESS_USERNAME` | empty | WordPress application-password user |
| `WORDPRESS_APPLICATION_PASSWORD` | empty | WordPress application password |
| `ALLOW_WRITE` | `false` | Mandatory WordPress mutation gate |
| `WORDPRESS_PUBLISH_STATUS` | `draft` | Status used for upserts |
| `WORDPRESS_ROOM_REST_BASE` | `loftocean_room` | Room REST base |
| `WORDPRESS_RESTAURANT_REST_BASE` | `restaurant_bar` | Restaurant REST base |
| `WORDPRESS_WEDDING_REST_BASE` | `wedding_venues` | Wedding venue REST base |
| `WORDPRESS_MEETING_REST_BASE` | `meetings_events` | Meeting venue REST base |

The config reader also accepts legacy `WP_BASE_URL`, `WP_USERNAME`, and `WP_APPLICATION_PASSWORD` names, but new environments should use the documented names.

## CLI workflows

### Scrape one official site

```bash
npm run scrape:hotel -- https://hotel.example --skip-images
```

With image processing:

```bash
npm run scrape:hotel -- https://hotel.example
```

Custom outputs must remain inside `output/`:

```bash
npm run scrape:hotel -- https://hotel.example \
  --skip-images \
  --output output/example.json \
  --context-output output/example-context.json
```

### Explicitly merge known sources

```bash
npm run scrape:multi -- \
  https://official.example/hotel \
  https://www.expedia.com/example.Hotel-Information \
  https://destify.com/example \
  --skip-images
```

### Automatically discover matching sources

```bash
npm run scrape:auto -- https://official.example/hotel --skip-images
```

### Complete CLI pipeline

```bash
npm run scrape:auto -- https://official.example/hotel --skip-images
npm run enrich:hotel -- output/hotel.json
npm run wp:smoke
npm run publish:hotel -- output/hotel.enriched.json
```

Do not enable `ALLOW_WRITE` until the read-only preflight target has been checked and the smoke-test deletion behavior is acceptable.

## Testing strategy

The repository uses Node's built-in test runner. Tests cover:

- Hotel context normalization and block detection
- Hotel-name extraction
- Source detection and discovery
- Provider/ScrapingBee behavior
- Official, Expedia, and Destify adapter contracts
- Multi-source merging
- Image extraction and optimization
- Raw JSON Schema validation
- AI generation schemas and validators
- Pipeline lifecycle behavior
- Express API routes
- WordPress authentication, upserts, template preservation, and verification
- Known Week 2 fixture inventories

Most external boundaries are mocked in tests. Live scraping, AI generation, and WordPress publishing still require separate controlled checks because target websites and provider behavior can change.

At handoff, `npm test` cannot run in the present checkout because `node_modules` is absent. The observed errors are missing packages such as `express`, `openai`, `playwright`, `sharp`, and `ajv`, rather than assertion failures. Run `npm install` before assessing test health.

## Generated artifacts and Git hygiene

Most of `output/`, `assets/`, `images/`, and `temp/` is ignored. A small number of fixture JSON files are intentionally tracked for regression tests and milestone evidence.

Do not commit:

- `.env`
- WordPress application passwords
- OpenAI or ScrapingBee keys
- WP Engine credentials or SSH material
- Downloaded hotel media
- New run directories unless deliberately sanitized as fixtures
- Reports containing private target details without reviewing them first

Before committing, always run:

```bash
git status --short
git diff --check
npm test
```

## Current state and known limitations

### Uncommitted recovery work

The latest commit on `main` is the Week 4 WordPress publishing engine. The working tree contains substantial newer work, including:

- The Hotel Studio UI under `public/`
- The persistent local job manager under `backend/jobs/`
- Source-specific review tabs and manual selections
- Expanded official/Expedia extraction
- Template-locked WordPress preflight checks
- Publisher changes for the reviewed selections
- Recovery documentation and artifacts

Treat these changes as user-owned work. Review and checkpoint them before refactoring. `recovery/RECOVERY_MANIFEST.md` explains why this state exists and identifies the best recovered pre-WP-Engine cut point.

### Scraper coverage varies by site

The engine is strongest on sites exposing JSON-LD, sitemaps, WordPress REST data, or normally rendered detail pages. Hyatt protection has previously returned soft blocks and provider HTTP 429 responses. A schema-valid record with empty entity arrays is diagnostic output, not proof of a complete scrape.

### The UI job runner is local-process infrastructure

Jobs execute through `setImmediate` inside the Express process and are stored as JSON. This means:

- Server restarts interrupt active work.
- Old running jobs are marked failed, not resumed.
- There is no concurrency control beyond the current process behavior.
- There is no authentication or multi-user authorization on the local dashboard.
- Cancellation marks a job cancelled but does not reliably abort every in-flight browser or network request immediately.

Use it as a private production console, not as a public SaaS backend. A production deployment should introduce authentication, a durable queue, workers, idempotent stage resumption, and true abort signals.

### WordPress is template-specific

The current publisher targets an audited Secrets Akumal-style installation using Elementor, Elementor Pro, CozyStay, Pods, Rank Math, and specific custom post types. Required pages, template IDs, and hashes are checked in `backend/wordpress/exact-template.js`.

Supporting a second theme/template should be implemented as a separate deployment adapter or explicit profile. Do not replace hard safety checks with permissive writes.

### Documentation history is mixed

Files under `docs/` preserve milestone reviews. Some Week 2 documents correctly say AI and publishing were deferred **at that milestone**, but those stages were implemented later. This README describes the current combined system; milestone documents should be read as historical evidence.

### n8n is not implemented

The original architecture expected n8n to call the pipeline, while keeping scraping and publishing business logic in Node.js. No current n8n workflow is implemented. The local Express/job-manager path is the active orchestration layer.

## Verified historical examples

Tracked and local artifacts show work against Secrets Akumal, Breathless Cancun Soul, Hyatt Ziva Cancun, Moon Palace Cancun, and Grand Fiesta Americana Coral Beach Cancun.

The documented Secrets Akumal extraction produced:

| Collection | Count |
|---|---:|
| Rooms | 13 |
| Restaurants and bars | 16 |
| Wedding venues | 12 |
| Meeting venues | 12 |
| Processed images | 80 |

Hyatt Ziva produced context but empty entity collections during the recorded test because protected detail pages could not be fetched. Preserve this distinction when reporting scraper success.

The repository also contains enriched records, published records, publication reports, and QA screenshots, showing that the command-line pipeline has previously reached WordPress. Recent runs created through the rebuilt UI are cancelled or failed and do not yet demonstrate a clean UI-driven end-to-end publication.

## Recommended first-day handoff checklist

1. Read this README and `recovery/RECOVERY_MANIFEST.md`.
2. Inspect `git status` and preserve the existing uncommitted work.
3. Create a named recovery/checkpoint branch or commit after reviewing secrets and generated artifacts.
4. Run `npm install` and `npx playwright install chromium`.
5. Run `npm test` and separate environment failures from actual test failures.
6. Start `npm run dev` and inspect both dashboard screens with a fixture/recovered run.
7. Run a scrape with `--skip-images` against a low-risk public hotel URL.
8. Review `output/hotel.json`, validation warnings, source inventories, and review cards.
9. Test AI enrichment separately before combining it with publishing.
10. Confirm the WordPress target is a disposable clone and leave `ALLOW_WRITE=false` for read-only inspection.
11. Review `docs/wordpress-template-map.md` and the exact-template checks.
12. Enable draft writes only for the smoke test, confirm cleanup, then attempt one full publication.
13. Archive the publish report and manually inspect the rendered site.

## Recommended next engineering work

In order of risk reduction:

1. Checkpoint and clean up the recovered working tree.
2. Restore dependencies and get the complete automated suite green.
3. Add tests for the full UI approval lifecycle and interrupted-stage recovery.
4. Add `AbortController` propagation for real cancellation.
5. Replace in-process jobs with a durable queue if the tool will run unattended.
6. Add dashboard authentication before any network deployment.
7. Formalize template profiles instead of expanding the Secrets-specific publisher in place.
8. Add completeness scoring so an empty but schema-valid scrape cannot be mistaken for publishable content.
9. Improve adapters for Hyatt and other protected hotel platforms.
10. Update or label historical docs so milestone scope is not confused with current capability.

## Important reference documents

- `docs/architecture.md` - original separation and pipeline boundary rules
- `docs/field-source-map.md` - authoritative source and review expectations by field
- `docs/wordpress-template-map.md` - audited WordPress, Elementor, Pods, and CPT structure
- `docs/week-2-extraction-review.md` - verified scraper inventory and known source gaps
- `docs/week-2-context-review.md` - context extraction and block-detection behavior
- `docs/week-4-publishing-review.md` - publishing features and the recorded read-only preflight
- `recovery/RECOVERY_MANIFEST.md` - recovered state, missing history, and restoration guidance

## Operational rules for future developers

- Preserve provenance; do not silently overwrite source facts with generated prose.
- Validate every stage before invoking the next one.
- Treat empty inventories as warnings requiring review, not automatic success.
- Keep WordPress writes draft-first and explicitly gated.
- Never edit Elementor JSON without a separately audited migration strategy.
- Never publish to an unverified target simply because authentication succeeds.
- Keep secrets and generated media outside Git.
- Use a disposable clone for smoke tests and publisher development.
- Write publication reports even on failure so partial mutations can be diagnosed.
- Add a new source or WordPress template through an adapter, not scattered conditionals.
