# Week 2 Extraction Review

## Verified milestone

The CLI accepts an official hotel URL, runs the extraction and media pipeline, validates the merged record, and writes `output/hotel.json`.

```bash
npm run scrape:hotel -- https://secretsakumalresort.com
```

Verified Secrets Akumal result:

| Collection | Count |
| --- | ---: |
| Rooms | 13 |
| Restaurants and bars | 16 |
| Wedding venues | 12 |
| Meeting venues | 12 |
| Discovered and processed images | 80 |

All generated image paths are repository-relative. Downloaded files are ignored by Git while their metadata is retained in the generated record.

## Validation

- The generated record passes `backend/data/scraped-hotel.schema.json`.
- Duplicate names and image URLs are removed.
- Image downloads are content-checked and converted to WebP with Sharp.
- Missing source sections fail gracefully and are reported as completeness warnings.
- Automated coverage includes extraction normalization, anti-bot detection, media processing, validation, and generated-output inventory.

## Source-data gaps

The source pages did not expose reliable check-in time, check-out time, or geographic coordinates. These values remain `null` and are recorded as warnings; the engine does not invent them.

The current entity discovery is strongest for WordPress sites with REST and sitemap discovery. Sites protected by stricter anti-bot systems may require a successful ScrapingBee rendered request or a new site-specific discovery adapter.

## Three-hotel test matrix

| Hotel | Context | Rooms | Dining | Wedding | Meeting | Result |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Secrets Akumal | Extracted | 13 | 16 | 12 | 12 | Complete mapped inventory |
| Breathless Cancun Soul | Extracted | 9 | 20 | 9 | 9 | Extracted and schema-valid |
| Hyatt Ziva Cancun | Extracted through ScrapingBee | 0 | 0 | 0 | 0 | Incomplete; entity sections blocked/unsupported |

The Hyatt run is intentionally retained as a schema-valid diagnostic record with explicit empty-section warnings. It is not represented as a complete scrape. The official Hyatt URL returned an anti-bot response and the ScrapingBee request returned HTTP 429; the alternate Hyatt property page yielded context but not entity collections. A Hyatt-specific adapter or a ScrapingBee plan/request that can fetch the detail pages is still required for complete Hyatt inventory.

The URL `https://www.secretsakumal.com/` did not resolve during verification. The working source supplied by the project is `https://secretsakumalresort.com/`.

## Scope boundary

This milestone contains no AI-generated content, WordPress publishing, or n8n workflow. Those remain later phases.
