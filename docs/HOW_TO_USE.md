# Hotel Automation — How To Use (Operator Guide)

**Audience:** whoever runs the tool to generate a hotel site.
**What you'll be able to do:** take one hotel URL → produce reviewed, AI-written content → publish it into a WordPress template clone → verify the result.

> ⚠️ Read this first: the tool **fills an existing WordPress template clone** with content. It does **not** design a site and (in the current code) does **not** create a new WP Engine site automatically. You must point it at a WordPress site that is already a clone of the audited Secrets Akumal / CozyStay template, or publishing pre-flight will refuse to run.

---

## 1. One-time setup

You need: **Node.js 20+**, an **OpenAI API key** (funded), a **ScrapingBee key** (for Expedia/Destify or protected sites), and a **disposable WordPress clone** of the target template with an **application password**.

```bash
# from the project root
npm install
npx playwright install chromium
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
```

Then edit `.env` and fill in **only what you need** (see the full list in `ARCHITECTURE_HANDOVER.md` §7). Minimum for a real run:

```env
OPENAI_API_KEY=...            # required for AI copy
OPENAI_MODEL=gpt-5.5          # CONFIRM this model is valid for your account, or enrichment fails
SCRAPER_PROVIDER=scrapingbee  # needed for Expedia/Destify/protected sites
SCRAPER_API_KEY=...           # ScrapingBee key
WORDPRESS_BASE_URL=https://your-disposable-clone.example
WORDPRESS_USERNAME=your-wp-user
WORDPRESS_APPLICATION_PASSWORD=xxxx xxxx xxxx xxxx
ALLOW_WRITE=false             # keep false until you're ready to publish
WORDPRESS_PUBLISH_STATUS=draft
```

Sanity-check setup:

```bash
npm test        # should run once node_modules is installed (env errors before install are normal)
```

---

## 2. Two ways to run

### Option A — The dashboard (recommended for the review step)

```bash
npm run dev
# open http://localhost:3000
```

Flow:
1. Paste a hotel URL and submit. Use a **stable Expedia property URL ending in `.Hotel-Information`** (search-result URLs are rejected), an official site, or a Destify page.
2. A run appears in the list. Open it to watch progress and logs.
3. At **17%** the run stops in **`review`** status. Go through the tabs (Hero, Home, Rooms, Dining, Activities, Spa, Weddings, Meetings, Nearby — split by source where possible). **Untick** cards you don't want; **click one thumbnail** per card to choose its image.
4. Click **Approve and publish**. The run resumes: AI enrichment (→70%) then WordPress publishing (→100%).
5. On success the run shows **`completed`** with the published site link.

> The dashboard has **no login** and jobs run **inside the web server** — don't expose it to the internet, and don't restart the server mid-run (it kills active work).

### Option B — The command line (scriptable, no review UI)

```bash
# 1. Scrape (auto-discovers sibling sources). Use --skip-images to go faster while testing.
npm run scrape:auto -- https://official.example/hotel --skip-images
#   or a single official site:  npm run scrape:hotel -- https://hotel.example --skip-images
#   or explicit sources:        npm run scrape:multi -- <official> <expedia .Hotel-Information> <destify> --skip-images

# 2. Enrich with AI  -> writes output/hotel.enriched.json
npm run enrich:hotel -- output/hotel.json

# 3. Prove the WP connection on a disposable clone (create/read/delete a draft page)
npm run wp:smoke

# 4. Publish (only after ALLOW_WRITE=true and you've confirmed the target is disposable)
npm run publish:hotel -- output/hotel.enriched.json
```

Review `output/hotel.json` (and its `validation.warnings`) **before** enriching — this is where you catch a thin scrape.

---

## 3. Expected time per run

**Up to ~40 minutes** for a full hotel with images and publishing. It is the sum of many sequential stages, not one slow step:

| Stage | Rough share | Why |
|-------|-------------|-----|
| Scrape + source discovery | ~10–20 min | Protected pages retried via ScrapingBee (up to ~140s each); Expedia may escalate proxies; entity detail pages fetched one at a time |
| AI enrichment | ~5–10 min | ~13+ sequential AI calls on a reasoning model |
| Image download/optimize/upload | ~5–10 min | Dozens of images; uploaded to WordPress one at a time |
| WordPress writes + verification | ~3–8 min | Each room/restaurant/venue/page/SEO record written then read back |

To go faster while testing, use `--skip-images` and prefer **`official` mode** (skips Expedia/Destify discovery).

---

## 4. How to monitor a run

- **Dashboard:** the run page polls every 2.5s and shows stage label, a progress bar, and the last log lines. Progress landmarks: **5%** scraping → **17%** review (waiting on you) → **20%** enrich → **70%** publish → **100%** completed.
- **Command line:** each tool prints structured JSON logs to the terminal.
- **On disk** (the source of truth), under `output/runs/<run-id>/`:
  - `job.json` — status + full log history
  - `hotel.json` — what was scraped (check `validation.warnings`)
  - `hotel.enriched.json` — AI output
  - `publish-report.json` — **always written**, even on failure: actions taken, counts, errors, and the verification result (`status: verified | verification_failed | failed`)
  - `hotel.published.json` — written only on success, with WordPress IDs/links

A run's real outcome is in **`publish-report.json` → `status`** and its `verification.pass`.

---

## 5. Troubleshooting

### Scraping problems (most common)

| Symptom | Likely cause | What to do |
|---------|-------------|-----------|
| Record has a hotel name but **empty rooms/restaurants** | Protected site (e.g. Hyatt) soft-blocked, or the site isn't the expected WordPress structure and the generic fallback found nothing | Provide an **Expedia `.Hotel-Information` URL** and/or the **official** URL explicitly via `scrape:multi`; check `validation.warnings`. Treat empty arrays as a **failed scrape**, not success. |
| `SCRAPER_API_KEY is required...` | Expedia/Destify/discovery need ScrapingBee | Set `SCRAPER_PROVIDER=scrapingbee` and a valid `SCRAPER_API_KEY`. |
| Very slow / high ScrapingBee cost | Expedia escalating premium→stealth on 403/429 | Expected on Expedia; use `official` mode when you don't need Expedia data, or accept the credit cost. |
| "Expedia search-results URLs do not identify one hotel" | You pasted a `Hotel-Search?...` URL | Open the specific hotel and use its `.Hotel-Information` URL. |
| Wrong hotel merged in | Auto-discovery matched a similarly named property | Use `scrape:multi` with the exact URLs instead of `scrape:auto`. |
| Scrape "timed out" | `SCRAPE_JOB_TIMEOUT_MS` (default 600s) exceeded | Retry, use `--skip-images`, or switch to `official` mode. |

### AI enrichment problems

| Symptom | Cause | Fix |
|---------|-------|-----|
| Enrichment fails immediately | Invalid/placeholder `OPENAI_MODEL` (default `gpt-5.5`) or missing key | Set `OPENAI_MODEL` to a model your account can call; set `OPENAI_API_KEY`. |
| "AI omitted … slugs" | Model dropped an entity in a batch | Re-run; the generator already retries missing items, but persistent failures usually mean a bad model/config. |
| "AI enrichment validation failed" | A required generated field is missing | Check the message; usually re-running fixes it, otherwise inspect the prompt/schema for that content type. |

### WordPress publishing problems

| Symptom | Cause | Fix |
|---------|-------|-----|
| "WordPress writes are disabled" | `ALLOW_WRITE` not `true` | Set `ALLOW_WRITE=true` **only** against a disposable clone. |
| "does not 100% match the audited Secrets Akumal internal structure" | Target isn't the exact expected template (theme, pages, plugin namespaces, or an Elementor template hash changed) | Publish only to a proper clone; if the template legitimately changed, update the hashes/pages in `backend/wordpress/exact-template.js`. |
| "REST bases unavailable" | The CPT REST bases differ on the target | Set `WORDPRESS_*_REST_BASE` to match, or fix the clone. |
| Auth fails | Wrong application password / user | Regenerate the WordPress application password; keep the spaces or let the tool strip them. |
| Home page has **no gallery images** | Known bug — homepage publisher reads `record.images` instead of `record.imageAssets` | Code fix in `backend/wordpress/pages.js` (see handover doc); not an operator setting. |
| `status: verification_failed` in the report | A post/media read-back didn't match (missing meta, featured image, or a public URL error) | Open `publish-report.json` → `verification.posts` to see which record failed. |

### App / job problems

| Symptom | Cause | Fix |
|---------|-------|-----|
| "Local API is not reachable" in the UI | `npm run dev` stopped | Restart it, refresh the page. |
| A run stuck in `queued`/`running` after a restart | Jobs run in-process; a restart orphans them | They're auto-marked `failed` after `JOB_STALE_RUNNING_MS`; start a new run. |
| "Cancel" didn't stop it instantly | No true abort — cancel only sets a flag | Expected; in-flight browser/network work finishes on its own. |

---

## 6. Safe-run checklist (do this every time before a real publish)

1. `git status` clean / work checkpointed.
2. `output/hotel.json` reviewed — **rooms/restaurants/venues are not empty**, warnings acceptable.
3. Content approved in the dashboard (or CLI record inspected).
4. **`WORDPRESS_BASE_URL` is a disposable/staging clone** — confirmed, not production.
5. `npm run wp:smoke` passes (create/read/delete works).
6. First publish with `WORDPRESS_PUBLISH_STATUS=draft`.
7. Set `ALLOW_WRITE=true` only now; run the publish.
8. Check `publish-report.json` → `status: verified`; open the site link and eyeball the rendered pages.
9. Archive the report; if anything partial-failed, the report tells you exactly what to clean up.
