# Pipeline architecture

```text
Input URL
  -> Hotel Context Builder
  -> Context validation
  -> Entity scrapers
  -> Domain validation
  -> AI enrichment
  -> Asset processing
  -> CMS deployment adapter
  -> Verification
```

## Boundary rules

- `hotelContext` and future room/restaurant/venue records are domain data and must not contain WordPress IDs.
- Pipeline lifecycle and retry state belongs to a run manifest, not hotel facts.
- WordPress IDs, Pods IDs, Elementor IDs, Rank Math values, and target URLs belong to a WordPress deployment manifest/adapter.
- Every stage validates its output before the next stage runs.
- n8n will call the pipeline entry point; it will not contain scraping or publishing business logic.
- `output/secrets-akumal.json` predates this split and remains a verified reference fixture. New pipeline output must use the separated contracts.

## Stage ownership

| Stage | Input | Output | Implementation status |
|---|---|---|---|
| Context | Public hotel URL | `hotelContext` | Implemented |
| Rooms | Valid context | Domain rooms | Deferred |
| Dining | Valid context | Domain restaurants | Deferred |
| Venues | Valid context | Domain venues | Deferred |
| AI | Valid domain record | Enriched domain record | Deferred |
| Assets | Image references | Original/optimized assets | Deferred |
| WordPress | Valid domain + deployment config | CMS IDs/URLs | Deferred |
| Verification | Published deployment | QA report | Deferred |
