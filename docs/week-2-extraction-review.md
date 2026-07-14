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

## Scope boundary

This milestone contains no AI-generated content, WordPress publishing, or n8n workflow. Those remain later phases.
