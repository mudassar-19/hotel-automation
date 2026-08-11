# Hotel Automation — Architecture & Handover

**Audience:** the engineer taking over the project.
**Scope:** current working tree on `main` (includes substantial uncommitted work — see §10). Read `README.md` and `recovery/RECOVERY_MANIFEST.md` alongside this.

---

## 1. Technology stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Runtime | **Node.js 20+**, CommonJS | `"type": "commonjs"`; verified `node v20.20.0` locally |
| Web / API | **Express 5** | `backend/app.js`, served with `backend/server.js` |
| Front-end | **Vanilla HTML/CSS/JS** in `public/` | No framework, no build step |
| Browser automation | **Playwright (Chromium)** | Direct scraping; `npx playwright install chromium` required |
| Anti-bot fallback | **ScrapingBee** (paid HTTP API) | For Expedia/Destify and blocked official pages |
| AI | **OpenAI Responses API** via `openai` SDK | Structured JSON-schema output; default model `gpt-5.5` (override with `OPENAI_MODEL`) |
| Validation | **AJV** (JSON Schema draft 2020) | `backend/data/*.schema.json` + in-code validators |
| Image processing | **Sharp** | Resize + WebP conversion |
| HTTP | native `fetch` + **axios** (dep present) | WordPress client uses native `fetch` |
| Concurrency | **p-limit** | Used sparingly; most stages are sequential |
| Config | **dotenv** | `.env` (git-ignored) |
| Tests | **node --test** (built-in) | `test/*.test.js`, external boundaries mocked |

**No database.** All state is JSON on disk under `output/`. **No message queue.** Jobs run in-process via `setImmediate`.

---

## 2. High-level architecture

```mermaid
flowchart TD
    subgraph Client["Browser — public/ (local dashboard)"]
        UI1["index.html + app.js<br/>(create run, list runs)"]
        UI2["run.html + run.js<br/>(review tabs, pick images, approve)"]
    end

    subgraph Server["Express process — backend/"]
        API["app.js<br/>REST routes /api/runs, /api/jobs"]
        JM["jobs/manager.js<br/>in-process job runner (setImmediate)"]
        SEL["jobs/selections.js<br/>review cards + image placement + applySelections"]
    end

    subgraph Pipeline["Pipeline orchestration — backend/pipeline/"]
        AUTO["scrape-auto-source.js"]
        SCR["scrape-hotel.js / scrape.js"]
        MERGE["merge-sources.js"]
        ENR["ai/index.js -> ai/batch-generator.js"]
        PUB["pipeline/publish-hotel.js"]
    end

    subgraph Scrapers["Source adapters — backend/scraper/"]
        DET["detector.js"]
        OFF["official/*  (Playwright + generic fallback)"]
        EXP["expedia/*  (ScrapingBee)"]
        DES["destify/*  (ScrapingBee)"]
        DISC["source-discovery.js (DuckDuckGo/Google)"]
    end

    subgraph External["Third parties"]
        SB["ScrapingBee API"]
        OA["OpenAI Responses API"]
        WP["WordPress REST API<br/>(CozyStay/Elementor/Pods/Rank Math clone)"]
    end

    UI1 -->|POST /api/runs| API --> JM
    JM --> AUTO --> SCR --> DET
    DET --> OFF & EXP & DES
    AUTO --> DISC
    EXP -->|render| SB
    DES -->|render| SB
    OFF -.blocked.-> SB
    AUTO --> MERGE
    MERGE -->|hotel.json| JM
    JM -->|status=review, 17%| UI2
    UI2 -->|PUT selections / POST approve| API --> JM
    JM --> SEL
    JM --> ENR -->|calls| OA
    JM --> PUB -->|REST writes + media upload| WP
    PUB -->|publish-report.json| JM --> UI2
```

### Two orchestration lineages (important)

- **Active lineage (UI-driven):** `app.js` → `jobs/manager.js` → `scrape-auto-source.js` → `ai/index.js` → `pipeline/publish-hotel.js`. This is what the dashboard and the documented CLI use.
- **Legacy/vestigial lineage:** `pipeline/process-hotel.js` + `models/pipeline-run.js` + `pipeline/validate.js` (validates against `hotel-context.schema.json`), and the throw-only stubs `pipeline/enrich.js` and `pipeline/publish.js`. **Not wired into the UI.** Treat as dead code to remove after confirming nothing imports it.

---

## 3. End-to-end data flow (the three contracts)

The architecture enforces a strict rule (`docs/architecture.md`):

```
source facts  ≠  generated copy  ≠  CMS deployment state
```

```mermaid
sequenceDiagram
    participant U as Operator
    participant M as jobs/manager
    participant S as scrapers
    participant AI as ai/batch-generator
    participant W as wordpress/*
    U->>M: POST /api/runs {url}
    M->>S: scrapeAutoSource(url)  (mode=auto) or scrapeHotel (mode=official)
    S->>S: detect source -> scrape primary -> discover + scrape others -> merge -> validate
    S-->>M: hotel.json  (Contract 1: RAW record, schemaVersion 2.0.0)
    M-->>U: status=review (17%) — review tabs rendered
    U->>M: PUT selections, then POST approve
    M->>M: applySelections(record) -> hotel.selected.json
    M->>AI: enrichHotel(hotel.selected.json)
    AI-->>M: hotel.enriched.json  (Contract 2: raw + aiContent, validated)
    M->>W: publishHotel(hotel.enriched.json)
    W->>W: preflight -> media -> upsert entities -> pages -> SEO -> verify
    W-->>M: publish-report.json + hotel.published.json  (Contract 3: CMS IDs)
    M-->>U: status=completed, siteUrl
```

**Contract 1 — Raw record** (`backend/data/scraped-hotel.schema.json`, `schemaVersion: "2.0.0"`): `hotel`, `rooms`, `restaurants`, `weddingVenues`, `meetingVenues`, `imageAssets`, plus multi-source extras (`roomInventories`, `homeGallery`, `diningGallery`, `spaGallery`, `weddingGallery`, `eventGallery`, `reviews`, `pricing`, `sources`, `validation`). Validation checks **shape only** — empty entity arrays still pass.

**Contract 2 — Enriched record** (validated by `backend/ai/validator.js`, not JSON Schema): adds `homepage`, `faqs`, `blogs`, `comparisons`, `seo`, `ai`, and per-entity `aiContent` whose `slug` must equal the source entity slug.

**Contract 3 — Deployment state**: WordPress IDs/links written into `*.published.json` and `publish-report.json`. Never fed back into scraper logic.

### On-disk job layout (`output/runs/<uuid>/`)
`job.json` (public state + logs) · `hotel.json` · `hotel.selected.json` · `hotel.enriched.json` · `hotel.published.json` · `publish-report.json`.

---

## 4. Module reference

### `backend/config/env.js`
Single config reader. Parses `PORT`, scraper, OpenAI, and WordPress settings; supports legacy `WP_*` aliases. **Note:** it does **not** read the R2/WPE credentials that exist in `.env` (see §7).

### `backend/scraper/` — the fragile core
- `detector.js` — hostname → `official | expedia | destify`.
- `index.js` — registry that instantiates the right adapter and calls `.scrape(url)`.
- `hotel-context.js` — Playwright-based context builder: navigates, reads JSON-LD/meta/body, detects soft blocks (`assertNotBlocked`), retries on nav-context destruction, extracts name/address/geo/amenities/checkin. Returns a `hotelContext`.
- `scrape.js` (pipeline) — wraps context building with a **ScrapingBee fallback** on block; escalates premium→stealth.
- `provider-context.js` / `provider-extractor.js` — Expedia/Destify path: fetch rendered HTML via ScrapingBee, then regex/heuristic extraction (`extractExpedia`, `extractDestify`, `extractImages`, `extractNearby`, `extractProviderEntities`).
- `official/index.js` — official adapter: tries the WordPress-structured path (`rooms.js`, `restaurants.js`, `venue-base.js` — all keyed to `loftocean_room`/`restaurant_bar`/`wedding_venues`/`meetings_events`), then a **generic fallback** for any missing category.
- `official/generic.js` — the heuristic engine: `discoverCategoryUrls`, `extractCards`, `normalize`, `isEntityName`, `isEntityCard`. **This is the hand-tuned keyword logic** that makes coverage inconsistent.
- `source-discovery.js` — finds sibling sources by scraping DuckDuckGo/Google; falls back to DNS-guessing the official domain. `nameScore` gates matches (≥0.45).
- `common.js` — shared entity-page + REST-endpoint + landing-section helpers (Playwright, `pLimit` concurrency default **1**).

### `backend/pipeline/`
- `scrape-auto-source.js` — the auto flow: scrape → discover → scrape candidates → name-score filter → merge → validate.
- `scrape-hotel.js` — single official scrape + media + validation + `writeHotel` (path-guarded to `output/`).
- `merge-sources.js` — priority merge `official > expedia > destify`; builds inventories + galleries; dedups by slug/url.
- `publish-hotel.js` — the publisher orchestration (preflight → assets → entities → pages → SEO → verify → report). Always writes `publish-report.json` (even on throw).

### `backend/ai/`
- `index.js` → `batch-generator.js` → `generator-factory.js` (`enrichEntities`) → `generators/*` — each content type has a generator + JSON schema (`schemas.js`). `openai.js` calls `responses.create` with `reasoning:{effort:'low'}` and strict `json_schema`. `context.js` compacts the record to control token size. `validator.js` enforces completeness before publishing.
- `prompts/` — versioned Markdown templates with `{{var}}` substitution (`prompt-manager.js`, path-guarded to `prompts/`).

### `backend/wordpress/`
- `client.js` — REST client; **blocks all non-GET/HEAD unless `ALLOW_WRITE=true`**; retries 5xx/429.
- `auth.js` — Basic auth from application password.
- `exact-template.js` — **template lock**: validates required Elementor pages, plugin namespaces, CozyStay theme, REST types, and 3 Elementor templates by **SHA-256 hash** (IDs 2559/2602/2971).
- `media.js` — upload/reuse media by slug; set featured image.
- `entity-publisher.js` + `rooms.js`/`restaurants.js`/`weddings.js`/`meetings.js` — upsert CPTs by slug, mapping to exact Pods meta keys (`room_title`, `restaurant_bar_info`, `venue_capacity`, …). `preserveTemplate:true` means **no Elementor body is written**, only meta.
- `pages.js` — updates homepage + landing pages' Pods meta. ⚠️ **Bug:** reads `record.images` (should be `record.imageAssets`) → `home_gallery_photos` usually empty.
- `seo.js` — Rank Math `updateMeta`, falls back to post meta on 404/405.
- `verify.js` — reads each post back, checks meta/featured/HTTP; `smoke-roundtrip.js` — create/read/delete a draft page.

### `backend/jobs/`
- `manager.js` — in-process job lifecycle; `setImmediate` tasks; `withTimeout` race (no real abort); stale queued/running jobs marked failed on load.
- `selections.js` — builds review tabs/cards per source, the **image placement** logic (`pageHeroCards`, `cardsByKind`, `heroSections`), and `applySelections` (filter deselected cards, promote chosen image to front / featured).

### `backend/media/`
`discover.js` (walk record for image URLs) → `download.js` (fetch, content-type check, hash filename, path-guarded) → `optimize.js` (Sharp → WebP).

---

## 5. Third-party dependencies & integration points

| Service | Used for | How | Failure behavior |
|---------|----------|-----|------------------|
| **OpenAI** (Responses API) | All AI copy | `openai` SDK, strict JSON schema, `reasoning.effort=low`, default model `gpt-5.5` | Retries 5xx/429; hard-fails on 4xx or missing key |
| **ScrapingBee** | Render/unblock Expedia, Destify, blocked official pages, and search | REST `GET app.scrapingbee.com/api/v1` with `render_js`, `premium_proxy`/`stealth_proxy`, `country_code`, `wait` | Escalates proxy modes on 403/429/5xx; **consumes paid credits** |
| **WordPress REST** | Publishing target | `wp-json/wp/v2/*`, `rank-math/v1/*`; Basic auth (application password) | Preflight refuses non-matching templates; writes gated by `ALLOW_WRITE` |
| **DuckDuckGo / Google** | Sibling-source discovery | `fetch` HTML, ScrapingBee `custom_google` fallback | Best-effort; may return nothing |
| **Cloudflare R2** *(lost code)* | Media hosting (former) | `R2_*` env vars present, **no code reads them** | N/A — feature not in working tree |
| **WP Engine provisioning** *(lost code)* | Auto-create new site (former) | `WPE_*` env vars + SSH key present, **no code reads them** | N/A — feature not in working tree |

---

## 6. Hosting / deployment reality

- **There is no deployment.** The app runs locally (`npm run dev`, port 3000) as a **private operator console**. `README` is explicit: use it as a private production console, *not* a public SaaS backend — no auth, no queue, no worker isolation, server restart kills active jobs.
- **Publishing target** is an external WordPress site (historically on **WP Engine**) that must already be a **clone of the audited Secrets Akumal CozyStay/Elementor template**. You point the app at it with `WORDPRESS_BASE_URL` + credentials.
- The **automatic WP Engine site creation** step (provision environment, copy template, wire R2 media) is **not present** — only recoverable fragments in `recovery/dangling-blobs/`.
- `temp/hotel-automation-deploy.tar.gz` and `temp/wpe_codex_ed25519(.pub)` are leftover deployment artifacts (an SSH keypair) — **rotate and remove** before handover (git-ignored, but present on disk).

---

## 7. Required environment variables (names only — never commit values)

**Read by the current code** (`backend/config/env.js`):

| Variable | Purpose |
|----------|---------|
| `PORT`, `NODE_ENV` | Express server |
| `SCRAPER_TIMEOUT_MS`, `SCRAPE_JOB_TIMEOUT_MS`, `JOB_STALE_RUNNING_MS` | Timeouts / stale-job cutoff |
| `SCRAPER_PROVIDER` (`playwright`\|`scrapingbee`) | Direct vs. provider strategy |
| `SCRAPER_API_KEY` | ScrapingBee key |
| `SCRAPER_PROXY_MODE`, `SCRAPER_COUNTRY_CODE`, `SCRAPER_WAIT_MS` | Provider tuning |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | AI enrichment (confirm the model name is valid) |
| `WORDPRESS_BASE_URL`, `WORDPRESS_USERNAME`, `WORDPRESS_APPLICATION_PASSWORD` | WP auth (legacy `WP_*` aliases accepted) |
| `ALLOW_WRITE` | **Mandatory** gate for any WP mutation |
| `WORDPRESS_PUBLISH_STATUS` | `draft`/`publish` |
| `WORDPRESS_ROOM_REST_BASE`, `WORDPRESS_RESTAURANT_REST_BASE`, `WORDPRESS_WEDDING_REST_BASE`, `WORDPRESS_MEETING_REST_BASE` | CPT REST bases |

**Present in `.env` but NOT read by current code** (belong to the lost provisioning/media feature — treat as dormant, and rotate the live ones):

`R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`, `R2_ENABLED`, `ALLOW_WPE_PROVISION`, `ALLOW_WPE_SSH_COPY`, `WPE_API_USER_ID`, `WPE_API_PASSWORD`, `WPE_ACCOUNT_ID`, `WPE_TEMPLATE_ENVIRONMENT_ID`, `WPE_TEMPLATE_INSTALL_NAME`, `WPE_SSH_KEY`, `WPE_COPY_STRATEGY`, `WPE_PROVISION_TIMEOUT_MS`, plus unused `SCRAPER_COMPLETENESS_MODE`, `SCRAPER_ATTEMPTS_PER_PROFILE`, `WORDPRESS_ROOMS_PAGE_AI`, `WORDPRESS_DINING_PAGE_AI`, `WORDPRESS_ACTIVITIES_PAGE_AI`.

> ⚠️ **Security:** `.env` and `temp/wpe_codex_ed25519` are git-ignored (verified) — not committed. But a live WP Engine SSH private key, WP Engine API password, Cloudflare R2 secret, OpenAI key, and ScrapingBee key are all sitting in the working folder. **Rotate all of them** as part of handover.

---

## 8. The WordPress template contract (why publishing is locked)

Target audited in `docs/wordpress-template-map.md` (Secrets Akumal, CozyStay + Elementor Pro + Pods + Rank Math + WP Engine). Key facts a maintainer needs:

- Content types: `page`, `loftocean_room` (rooms — **not in `wp/v2/types`**, discovered via sitemap), `restaurant_bar`, `wedding_venues`, `meetings_events`, `elementor_library`.
- Data goes into **Pods meta keys** (e.g. `room_title`, `whats_included_list_1..8`, `faq_question_1..10`, `restaurant_bar_info`, `venue_capacity`, page `gold_subtitle`/`sentence_title`/`description`, `home_whats_included_1/2`, `home_gallery_photos`).
- Pre-flight hard-checks 3 Elementor templates by SHA-256 hash — **any theme/template edit on the target will fail the run** until hashes are updated.
- The global header has **hard-coded** hotel identity; field updates alone don't fully rebrand. The Book Now popup loads remote HTML from `hotel-shared-code.pages.dev` (external runtime dependency).

To support a second design: build a **new deployment adapter/profile**, don't loosen these checks.

---

## 9. Testing

- Runner: `node --test`. Suites under `test/` cover context/name extraction, source detection/discovery, adapters, merging, media, schema validation, AI schemas/validators, pipeline lifecycle, API routes, and WordPress auth/upsert/verify — with external boundaries mocked.
- **`node_modules` is absent in this checkout** → `npm test` cannot run until `npm install`. Any failures before install are environment (missing packages), not assertions.
- No tests cover the full UI approval lifecycle or interrupted-stage recovery (README lists this as recommended work).

---

## 10. Working-tree / repo state at handover

- Latest commit is "Week 4 WordPress publishing engine"; **most of the current system is uncommitted** (the `public/` dashboard, `backend/jobs/`, expanded scrapers, template-lock publisher, recovery docs). Checkpoint it on a named branch before refactoring.
- `git status` shows `n8n/.gitkeep` deleted — **n8n orchestration was planned but never implemented**; the Express/job-manager path is the real orchestrator.
- `recovery/` holds pre-WP-Engine cut points and dangling blobs (fragments of the lost provisioning/R2 code and a WordPress R2 media plugin in PHP).
- `output/runs/` most-recent entries: several AVA-Resort runs **cancelled**, one Grand-Fiesta run **failed** — i.e. **no clean UI-driven end-to-end publication is yet demonstrated** (CLI path has reached WordPress before).

---

## 11. Recommended engineering order (risk-first)

1. `npm install` + `npx playwright install chromium`; get the test suite green as a baseline.
2. Checkpoint the uncommitted tree; rotate/remove all secrets.
3. Fix quick correctness items: homepage `images`→`imageAssets` bug (`pages.js`), confirm/adjust `OPENAI_MODEL`, delete dead stubs (`pipeline/enrich.js`, `pipeline/publish.js`, legacy `process-hotel` lineage if unused).
4. **Scraper reliability**: add a completeness score so empty-but-valid scrapes can't be mistaken for publishable; harden the generic extractor / protected-site adapters.
5. **Speed**: parallelize entity-page scraping, media uploads, and WP writes/verify; short-circuit Expedia when it's blocking.
6. Decide the fate of **WP Engine auto-provisioning + R2 media** — reconstruct from `recovery/dangling-blobs/` or formally drop it.
7. Operational hardening: durable queue + workers, real `AbortController` cancellation, dashboard authentication before any networked use.
8. Formalize a **template-profile abstraction** so a second design is an adapter, not a fork.
