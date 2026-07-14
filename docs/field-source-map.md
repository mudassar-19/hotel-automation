# Hotel field source map

| Field family | Primary source | Fallback | Destination | Human review |
|---|---|---|---|---|
| Hotel identity, address, phone | Official Hyatt/Secrets property page | WordPress template | Hotel record + global Pods | Yes |
| Coordinates | Official structured data or verified maps | Expedia | Hotel record | Yes |
| Check-in/out | Official property page | WordPress page | Page Pods | Spot check |
| Adults-only/all-inclusive | Official Hyatt/Secrets | Expedia | Hotel record | Spot check |
| Room facts | Official Hyatt room inventory | Existing room pages | Room records/Pods | Yes |
| Room descriptions and FAQs | AI grounded in verified facts | Existing copy | Room Pods | Yes |
| Room images | Official media | WordPress media | Media IDs + gallery | Always |
| Dining facts and hours | Official dining page | Restaurant CPT | Restaurant Pods | Yes |
| Venue names/capacities | Official event collateral | Event pages | Venue Pods | Yes |
| Resort gallery | Official media | WordPress/Expedia | Page Pods/media | Always |
| Nearby travel time | Verified maps | Existing page | Hotel/home record | Yes |
| Articles | AI plus authoritative research | Existing inventory | WordPress page | Editorial |
| Comparisons | Official competitor facts | Expedia | WordPress page | Editorial |
| SEO | Approved content | Rank Math defaults | Rank Math | Spot check |
| Hero/featured selections | Manual marketing choice | None | Elementor/media | Always |

## Secrets Akumal source status

- Official Hyatt/Secrets sources verify the property identity, 434-suite inventory, address, rooms, and meeting positioning.
- Public and authenticated WordPress REST discovery verifies the current template and content inventory.
- Expedia property ID `10489505` corroborates the address, beachfront positioning, nearby distances, and coordinates; it remains a secondary source.
- No reliable Destify property page was found; the pipeline must not depend on Destify.
- Existing WordPress copy is a generated-site source, not authoritative resort evidence. Conflicts resolve in favor of current official sources.
