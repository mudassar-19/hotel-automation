# Hotel Automation — System Audit

**Audience:** project owner / client (non-technical friendly)
**Date of audit:** 9 August 2026
**Auditor:** full source-code trace of the repository at branch `main` (working tree, including uncommitted work)
**Method:** every source file in `backend/`, `public/`, `prompts/`, `docs/`, and configuration was read line-by-line. No code was run against live sites during this audit (dependencies are not installed in the checkout).

---

## 1. What this system is, in plain language

This is a **hotel-website content factory**. You give it the web address (URL) of a hotel — from the hotel's own site, from Expedia, or from Destify — and it tries to:

1. **Collect** the hotel's facts and photos from the public web (rooms, restaurants, wedding venues, meeting venues, images, reviews, prices, nearby attractions).
2. **Pause for a human** to review what it found and pick which cards and which photo to use for each section.
3. **Write marketing copy** with AI (OpenAI), grounded in the collected facts — homepage text, FAQs, room descriptions, dining descriptions, SEO tags, blog articles.
4. **Publish** all of that into an existing WordPress hotel website by filling in its fields through WordPress's official API.
5. **Verify** that everything landed correctly and write a report.

It is deliberately built as a **supervised assembly line**, not a magic one-click generator. A person approves the content before it goes live.

### The single most important thing to understand

**The system does not build a website design from scratch, and it does not create a brand-new website on its own in the code that exists today.**

- It **fills content into a pre-existing WordPress template** — specifically a clone of one particular hotel site ("Secrets Akumal", built on the CozyStay theme + Elementor page builder). The look, layout, menus, and page structure are already there. The automation swaps in the new hotel's words, photos, rooms, and restaurants. Think **"re-skinning a show-home"**, not "constructing a house."
- There *was* additional code that automatically **created a fresh site on WP Engine hosting** and stored images on Cloudflare. That code was **lost** (see §7). Its login credentials are still sitting in the project's config file, but the working program can no longer perform that step. Today, publishing goes to a WordPress site that already exists and that you point it at.

Being clear about this prevents a mismatch of expectations: **"generate a production-quality hotel website"** currently means **"populate a ready-made template clone with one hotel's reviewed content."**

---

## 2. The five components and their current status

| # | Component | What it does | Status |
|---|-----------|--------------|--------|
| 1 | **Scraper** (data collection) | Pulls hotel facts, entities, and photos from official sites, Expedia, and Destify | ⚠️ **Partially working / inconsistent** — the known problem area |
| 2 | **AI content refinement** | Turns collected facts into marketing copy, FAQs, SEO, blogs | ✅ **Working** (needs a valid OpenAI model + key) |
| 3 | **Image placement / review** | Attaches photos to the right sections; human picks the final ones | ✅ **Working, but simpler than "AI semantic"** (see §5) |
| 4 | **WordPress publisher** | Writes content into the template via WordPress's API, then verifies | ✅ **Working, but locked to one exact template** |
| 5 | **Pipeline / dashboard** | The local web app that runs the job and shows progress | ⚠️ **Working for command-line; the dashboard's recent runs have not completed cleanly** |

Legend: ✅ implemented and exercised · ⚠️ works with caveats / fragile · ❌ missing.

---

## 3. Component 1 — The Scraper (the known problem area)

This is where the developer's "clean scraping is unresolved" note is confirmed. The scraper is genuinely the weakest, most fragile part of the system, for concrete reasons.

### How it tries to collect data

There are **three "adapters"**, one per source:

- **Official hotel sites** — the system first tries to read the site with a real headless browser (Playwright) and prefers **structured data** the site publishes about itself (name, address, geo, amenities). For rooms/dining/venues it then uses **two very different strategies**:
  - A **template-specific strategy** that only works if the hotel's own site happens to be built on the *same WordPress/CozyStay structure* the system publishes to (it looks for URLs like `/rooms-and-suites/`, `/dine-and-drink/`, and internal endpoints named `restaurant_bar`, `wedding_venues`, `meetings_events`). This works beautifully on sister-sites of the target template and returns essentially nothing on any other kind of site.
  - A **generic guessing strategy** (`scrapeGenericOfficial`) that scans page headings and "cards" and uses large hand-written pattern rules to decide "is this a room? a restaurant? junk?". This is the "hacky / manual" code — it is a long list of keyword filters that must be tuned by hand and produces different quality on every site.
- **Expedia** and **Destify** — these are heavily protected, so the system routes them through a **paid third-party service (ScrapingBee)** that renders the page, then extracts facts from the raw HTML using text-pattern matching (regular expressions) for prices, ratings, nearby attractions, and images.

### What actually breaks

1. **Coverage depends entirely on the source's shape.** Sites that publish clean structured data and predictable page layouts scrape well. Protected or unusual sites (the audit specifically notes **Hyatt**) return **soft blocks** or rate-limiting (HTTP 429), producing a hotel record with the *name filled in but rooms/restaurants empty*.
2. **"Empty but valid" looks like success.** The system's validator only checks that the data has the right *shape*, not that it is *complete*. A scrape that found zero rooms still passes validation. The README itself warns: *"A schema-valid record with empty entity arrays is diagnostic output, not proof of a complete scrape."* There is **no completeness score** to stop a hollow result from moving forward.
3. **Expedia is expensive and flaky.** Expedia blocks aggressively. The system escalates from a "premium proxy" to a "stealth proxy" on each block, and each attempt can wait up to ~140 seconds. This **burns paid ScrapingBee credits** and is a major reason a run is slow. Several of the most recent Expedia-based runs on disk are marked **cancelled** or **failed**.
4. **Auto-discovery is best-effort.** When you give one URL, the system tries to *find* the matching pages on the other sources by scraping a search engine (DuckDuckGo/Google) and, failing that, literally guessing the hotel's domain name. This frequently finds nothing or the wrong thing, and mismatches are dropped.
5. **Heuristic noise.** Because entity detection is keyword-based, real cards sometimes get filtered out and website navigation/junk sometimes slips in. The generic extractor carries a growing list of "ignore this phrase" rules — a sign of ongoing manual patching rather than a robust method.

### Bottom line on the scraper

It is **reliable on sites that resemble the target template and that publish clean structured data**, and **unreliable everywhere else**. It should be treated as a **draft generator that a human must check**, which is exactly why the review step exists. The most valuable engineering investment in the whole project is here (completeness scoring + more resilient extraction).

---

## 4. Component 2 — AI content refinement

**Status: working.** This layer is clean and well-structured.

- It takes the reviewed facts and, for each content type (rooms, restaurants, weddings, meetings, homepage, FAQs, blogs, comparisons, SEO), sends a **prompt** plus a **strict output template** to OpenAI, so the AI must return exactly the fields the website needs.
- It processes entities in **batches** (e.g., 8 rooms at a time), and it **re-checks its own output**: if the AI skips a room, it retries; if a required field is missing, it refuses to continue. This is a strong safeguard.
- It keeps **facts and AI prose separate** — the marketing copy is stored alongside, never overwriting, the scraped facts. This is a deliberate, sound design choice.

**Caveats:**
- The default AI model is named **`gpt-5.5`** in the config. If that model name is not valid for the account's OpenAI access, **every enrichment call will fail**. This is set with an environment variable and must be confirmed before a run.
- It requires a funded **OpenAI API key**.
- Enrichment is **sequential** (one generator after another, one batch after another), which is a meaningful contributor to total run time.

---

## 5. Component 3 — Image placement ("semantic placement")

**Status: working — but it is important to describe it accurately.**

The brief calls this a "semantic image-placement engine." In reality the placement is achieved by **two honest, non-magical mechanisms**, and there is **no AI vision / no image-recognition model** involved:

1. **Structural association** — an image is attached to the section it was *scraped from*. A photo found on a room's page becomes that room's image; gallery photos found in the "dining" gallery become dining candidates; the hotel's hero images become homepage hero candidates. The code organizes these into per-section, per-source buckets (Expedia rooms, Official rooms, Destify weddings, etc.).
2. **Human selection** — in the review dashboard, a person sees each card with its candidate photos and **clicks the one image** to use per card and per hero slot. Their choice is saved and that image is promoted to "featured" when publishing.

So "semantic placement" = **source-structure + human approval**, not automated visual understanding. This is a perfectly reasonable design, but the client should not expect the computer to "look at" a photo and decide it is a spa. If a photo is mis-bucketed by the scraper, only the human reviewer catches it.

**One latent bug found here:** the homepage publisher looks for images under a field called `images`, but the record stores them under `imageAssets`. As written, the **homepage photo gallery will usually come out empty** even when images were processed. This is a small, fixable defect worth flagging (`backend/wordpress/pages.js`).

---

## 6. Component 4 — WordPress publisher

**Status: working, and carefully guarded — but locked to exactly one template.**

Strengths:
- **Write-protected by default.** Nothing is changed on WordPress unless an explicit `ALLOW_WRITE=true` switch is set. First runs are forced to "draft."
- **Pre-flight safety checks.** Before writing, it confirms it is logged in, that the required content types exist, that the theme is the expected CozyStay theme, and that specific Elementor templates are present **and unchanged** (it compares cryptographic fingerprints of three templates).
- **Smoke test.** A one-page create/read/delete test can be run first to prove the connection works on a disposable site.
- **Idempotent.** It matches existing content by slug and updates rather than duplicating.
- **Always writes a report**, even on failure, so partial changes can be diagnosed.
- **Reuses uploaded images** instead of re-uploading duplicates.

Limitations (by design, but important):
- It **only works against the exact audited template** (the "Secrets Akumal" CozyStay/Elementor/Pods/Rank Math install, right down to specific page IDs and template fingerprints). Point it at any other WordPress site and pre-flight **deliberately fails**. Supporting a second design requires building a new "adapter," not a config tweak.
- It **only fills data fields** (Pods meta fields and Rank Math SEO). It **never edits the Elementor page layout**. This is safe, but it reinforces the point from §1: the design comes from the template, not from the automation.
- The global site header contains **hard-coded** hotel name/phone/logo in the template that field-updates alone won't fully rebrand (documented in the template map).

---

## 7. The lost "create a new site on WP Engine" feature

The project's own `recovery/RECOVERY_MANIFEST.md` and the leftover credentials tell an important story that the client should know:

- At one point there was code to **automatically provision a brand-new site on WP Engine hosting** and to **store media on Cloudflare R2**. The config file still holds credentials for both (WP Engine API user/password, an SSH key, Cloudflare R2 keys).
- That code was **lost** — there is no commit, stash, or backup containing the full version. Only **fragments** survive as "dangling" recovered files in `recovery/dangling-blobs/`, and a recovery run is literally named `ava-before-wpe-provision-failure` (i.e., it failed).
- The **currently working program does not read those credentials** and does not create WP Engine sites. It publishes into a WordPress site you point it at.

**Implication:** If "the system creates the WP Engine site automatically" is a required capability, it must be treated as **not-currently-working and needing reconstruction**, not as a finished feature. It is one of the largest pieces of unfinished work.

---

## 8. Why a single site takes up to ~40 minutes

No single step is slow; the run time is the **sum of many slow, sequential steps**:

| Stage | Why it is slow |
|-------|----------------|
| Auto source discovery | Searches for matching Official/Expedia/Destify pages, each search possibly via the paid renderer (up to ~140s each). |
| Expedia / protected scraping | Each blocked page is retried through premium then stealth proxies, each attempt up to ~140s; blocks trigger more retries. |
| Official entity pages | Room/restaurant/venue detail pages are visited **one at a time** (not in parallel). A full hotel is 40–50+ page loads in sequence. |
| AI enrichment | ~13+ AI calls run **one after another**, each using a reasoning model that takes several seconds to tens of seconds. |
| Image processing | Dozens of images are downloaded, resized, converted, then **uploaded to WordPress one at a time** (80 images is common). |
| WordPress writes + verify | Every room, restaurant, venue, page, and SEO record is written **sequentially**, then each is **read back** to verify. |

The biggest, cheapest wins would be: **parallelizing** the entity page scraping, the image uploads, and the WordPress writes/verification; and **caching/short-circuiting** Expedia when it is blocking. None of these require a redesign.

---

## 9. Known issues & risks (ranked)

1. **Scraper completeness is not measured** — hollow scrapes can flow forward looking valid. *Risk: publishing a near-empty site.* (High)
2. **Scraper coverage is template-shaped and heuristic** — inconsistent quality per site; Expedia flaky and costly. *Risk: unreliable inputs, wasted paid credits.* (High)
3. **"Create WP Engine site" capability is lost** — only partially recoverable. *Risk: a headline feature is not actually present.* (High)
4. **Publisher is locked to one exact template** — any other design fails pre-flight. *Risk: cannot serve a second hotel design without new engineering.* (Medium–High, by design)
5. **The dashboard job runner is fragile** — jobs run inside the web server process, a restart kills them, there is no queue, no login/authentication, and "cancel" doesn't truly stop in-flight browser work. Recent dashboard runs are cancelled/failed. *Risk: not safe to expose or run unattended.* (Medium–High)
6. **Homepage gallery bug** — images likely not populated on the homepage due to a field-name mismatch. *Risk: missing home gallery.* (Medium, easily fixed)
7. **Secrets present on disk** — the config file and an SSH private key sit in the working folder. They are correctly **excluded from version control**, but a private WP Engine SSH key and live API keys in a handed-over folder should be **rotated/removed**. (Medium — security hygiene)
8. **Unreleased/placeholder AI model name (`gpt-5.5`)** — must be confirmed valid or enrichment fails. (Medium, easily fixed)
9. **Dead/duplicate code** — abandoned stub files (`pipeline/enrich.js`, `pipeline/publish.js` both throw "not implemented") and an older parallel pipeline exist alongside the real one; `n8n` orchestration was planned but never built. *Risk: confusion for the next developer.* (Low)
10. **No true cancellation / no automated tests currently runnable** — dependencies aren't installed in this checkout, so the test suite cannot run until `npm install`. (Low–Medium)

---

## 10. What is finished vs. what is left

**Finished and demonstrated (command-line path has reached WordPress before):**
- Source detection and adapters (official / Expedia / Destify)
- Multi-source merging with provenance
- AI enrichment with self-validation
- Media download / optimize / upload
- Template-locked WordPress publishing with pre-flight, SEO, and verification
- A rebuilt local review dashboard (link → scrape → review → approve → publish)
- Verified historical outputs exist for Secrets Akumal, Moon Palace, Grand Fiesta Americana, Breathless, Hyatt Ziva.

**Left to finish / unresolved:**
- **Robust, consistent scraping** with a completeness score (the #1 item).
- **Reconstruct or re-decide** the automatic WP Engine site-creation + Cloudflare media feature (currently lost).
- **A clean, demonstrated end-to-end run through the dashboard** (recent UI runs are cancelled/failed).
- **Speed**: parallelize the sequential stages to cut the ~40-minute run.
- **Template flexibility**: an adapter model so more than one design can be targeted.
- **Operational hardening**: durable job queue, real cancellation, dashboard authentication before any networked use.
- **Housekeeping**: remove dead stubs, rotate secrets, confirm the AI model name, fix the homepage-gallery field bug.
- **Install dependencies and get the test suite green** to establish a baseline.

---

## 11. One-paragraph summary for the client

The system is a **supervised content pipeline** that scrapes a hotel's public data, has a person review it, uses AI to write the marketing copy, and pushes everything into a **ready-made WordPress template clone** via WordPress's API — with strong safety gates and verification on the publishing side. The **AI, media, and publishing layers are solid**. The **scraper is the fragile, unfinished part** and is the right place to invest. Two expectations need resetting: the tool **populates an existing template rather than designing a site**, and the **"auto-create a new WP Engine site" capability was lost** and is not present in the working code today. With focused work on scraping reliability, run speed, and (if needed) rebuilding the site-provisioning step, this is a credible foundation.
