# Week 4 Publishing Engine Review

## Implemented

- WordPress application-password authentication and reusable REST client
- Explicit `ALLOW_WRITE=true` mutation gate and draft-by-default publishing
- Idempotent slug-based upserts for rooms, dining, wedding venues, meeting venues, editorial pages, and comparisons
- Image preparation, deduplicated media uploads, featured images, and media failure reporting
- Homepage updates through audited Pods page meta without modifying Elementor JSON
- Rank Math metadata publishing with post-meta fallback
- Post, Pods meta, featured-image, media, and public-link verification
- Updated published JSON plus `output/publish-report.json`, including failure reports
- Disposable create/read/delete smoke test

## Live read-only preflight

Authentication succeeded as WordPress user ID 5 (`Haroon Rauf`). Authenticated edit-context reads succeeded for:

- `loftocean_room`
- `restaurant_bar`
- `wedding_venues`
- `meetings_events`

No WordPress content was changed because the configured environment has `ALLOW_WRITE=false`.

## Before the first staging write

Confirm that the configured URL is the intended disposable clone, set `WORDPRESS_PUBLISH_STATUS=draft`, then explicitly set `ALLOW_WRITE=true`. Run `npm run wp:smoke` first; it creates, verifies, and deletes a uniquely named draft page. Only after that succeeds should the full publishing command be run.
