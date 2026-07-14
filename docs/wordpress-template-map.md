# Secrets Akumal WordPress site mapping

Audit target: <https://secretsakumalresort.com/>  
Audit date: 2026-07-14  
Method: public site crawl plus authenticated, read-only WordPress REST discovery. No site data was changed.

## Executive summary

The site is a WordPress/Elementor hotel template using CozyStay, Pods, Rank Math, FileBird, Contact Form 7, WP All Import, and WP Engine. The automation target is primarily Elementor page content plus three public custom post types. A fourth content family, rooms, exists on the front end but is not exposed as a public REST post type.

Authenticated edit-context access was verified for administrator user ID 6. The audit retrieved Elementor document metadata, Elementor Library records, Pods models/fields, private post-type configuration, and available Rank Math routes without performing writes.

## Platform inventory

| Component | Evidence / role | Automation implication |
|---|---|---|
| WordPress | `/wp-json/` and `wp/v2` | Use REST API, not dashboard automation |
| Elementor + Elementor Pro | REST namespaces and `elementor_header_footer` on all main pages | Page bodies are probably stored in `_elementor_data`; edit-context access is required |
| CozyStay | REST namespace and public `cozystay_*` page meta | Theme controls headers, footers, page titles, and mobile menu |
| Pods | REST namespace | Likely defines the custom content models and room rewrite/model |
| Rank Math | REST namespaces and schema post type | SEO values require authenticated metadata access |
| FileBird | REST namespaces | Media folders are organizational; uploads should not depend on folders |
| Contact Form 7 | REST namespace | Contact/lead forms should be preserved, not regenerated per hotel |
| WP All Import | REST namespace | Existing import tooling may explain generated CPT records |
| WP Engine | Cache and sign-on namespaces | Publishing workflow should purge/refresh cache after successful writes |

## Public content inventory

| Content family | WP representation | REST base | Count | URL pattern |
|---|---|---:|---:|---|
| Main and SEO pages | `page` | `pages` | 40 | `/{slug}/` |
| Restaurants and bars | `restaurant_bar` | `restaurant_bar` | 16 | `/restaurant-bar/{slug}/` |
| Wedding venues | `wedding_venues` | `wedding_venues` | 12 | `/wedding-venues/{slug}/` |
| Meetings and events | `meetings_events` | `meetings_events` | 12 | `/meetings-events/{slug}/` |
| Rooms and suites | CozyStay `loftocean_room`, extended by Pods | Not exposed through `wp/v2/types` | 13 rendered | `/rooms-and-suites/{slug}/` |
| Elementor templates | `elementor_library` | `elementor_library` | 26 | Shared templates and theme-builder documents |
| Site headers | `custom_site_headers` | `custom_site_headers` | 3 | Theme-managed |
| Reusable blocks | `custom_blocks` | `custom_blocks` | 6 | Theme-managed |

All 40 pages are top-level pages and use the `elementor_header_footer` template. The home page is ID `2492` and the key landing pages are:

| Page | ID | Slug |
|---|---:|---|
| Home | 2492 | `home` |
| Dine & Drink | 15 | `dine-and-drink` |
| Rooms & Suites | 17 | `rooms-and-suites` |
| Spa & Wellness | 48 | `spa-and-wellness` |
| Activities | 581 | `activities` |
| Meetings & Events | 2718 | `meetings-and-events` |
| Weddings | 2719 | `weddings` |
| Gallery | 2724 | `gallery` |
| Hotel Comparison hub | 3030 | `hotel-comparison` |
| Book Now | 4514 | `book` |

The remaining pages comprise privacy/cookie pages, 18 hotel comparison pages, and 9 editorial/SEO articles. These articles were created as WordPress pages rather than posts; the public posts collection is empty.

## Page and field mapping

| Destination | Dynamic data | Source | Recommended publisher behavior |
|---|---|---|---|
| Global header | Hotel name, address, phone, navigation, selected room/dining cards | Hotel JSON + generated entity URLs | Update one shared header/mega-menu model; do not duplicate per page |
| Global footer | Brand text, email, phone, address, social links, policies | Hotel and organization configuration | Treat organization details separately from hotel facts |
| Home hero | Hotel name, hero media, booking widget | Hotel JSON + manually approved hero | Keep booking widget code/static integration intact |
| Home introduction | Positioning headline and 2-paragraph overview | AI grounded in verified hotel facts | Store generated copy separately from scraped facts |
| All-inclusive section | Benefit title and description list | Official inclusions + AI rewrite | Repeater/array in master JSON |
| Home gallery | Resort/spa/beach/activity media | Curated optimized media IDs | Human approval required for hero and featured gallery |
| Featured rooms | Selected room entities | Room records | Reference entity IDs/URLs; avoid copied card content |
| Featured dining | Selected restaurant entities | Restaurant CPT records | Reference entity IDs/URLs |
| Explore area | Description and nearby attractions with drive times/images | Verified map/local data | Store duration and distance as structured values |
| Home FAQs | Question/answer list | AI grounded in verified facts | QA for brand leakage and unsupported claims |
| Rooms landing | Intro, check-in/out, room cards, FAQ | Hotel + room records | Cards should be generated from room records |
| Room detail | Gallery, name, size, view, occupancy, beds, description, inclusions, related rooms, FAQs | Room record + AI enrichment | Requires authenticated discovery of the hidden room model |
| Dining landing | Intro and 16 entity cards | `restaurant_bar` CPT | Create/update CPT first, then assemble listing |
| Restaurant detail | Name and rendered body | Restaurant record | Public API exposes title/content only; structured fields need private Pods mapping |
| Weddings landing | Intro, packages/benefits, 12 venue cards, FAQ | Hotel wedding data + `wedding_venues` | Venue entity must not be duplicated merely to serve meetings |
| Meetings landing | Intro, capabilities, 12 venue cards, FAQ | Hotel meeting data + `meetings_events` | Prefer one canonical venue model with use-type flags in future template |
| Spa | Hero, overview, treatments/amenities, gallery, FAQ | Official spa information + curated media | Hotel-level page, not CPT |
| Activities | Hero, activity groups, gallery, FAQ | Official activities + AI enrichment | Keep factual inclusions distinct from paid activities |
| Gallery | Categorized media | Media library | Populate from approved media IDs, not remote URLs |
| Comparison pages | Competitor facts, comparison tables, narrative, CTAs, SEO | Verified competitor dataset + AI | Generate from a comparison schema; enforce factual review |
| Editorial pages | Title, outline, body, internal links, schema, SEO | Hotel JSON + researched/verified data | Continue using pages only if this is an intentional SEO convention |
| Rank Math | SEO title, description, canonical, schema | Derived fields | Requires authenticated edit-context mapping |

## Entity inventories

### Rooms (13 rendered)

Junior Suite; Junior Suite Tropical View; Junior Suite Partial Ocean View; Junior Suite Ocean View; Junior Suite Swim Out; Preferred Club Junior Suite Tropical View; Preferred Club Junior Suite Ocean View; Preferred Club Junior Suite Swim Out; Preferred Club Junior Suite Ocean Front; Romance Master Suite Ocean View; Romance Master Suite Swim Out; Romance Master Suite Ocean Front; Presidential Suite.

Minimum structured fields: `name`, `slug`, `sizeSqFt`, `view`, `maxGuests`, `beds[]`, `bathrooms`, `shortDescription`, `description`, `included[]`, `images[]`, `faqs[]`, `preferredClub`, `swimOut`, `featured`, `sourceUrls[]`, and WordPress IDs.

### Restaurants and bars (16 CPT records)

Barefoot Grill, Barracuda, Bordeaux, Coco Café, Desires, El Patio, Halftime Bar, Manatees, Market Café, Oceana, Portofino, Seaside Grill, Himitsu, Rendezvous, Showtime, and Sugar Reef.

Minimum structured fields: `name`, `slug`, `venueType`, `cuisine`, `hours`, `dressCode`, `reservationRequired`, `description`, `images[]`, `featured`, `sourceUrls[]`, and WordPress IDs.

### Wedding and meeting venues (12 records in each CPT)

Arch Venue, Beach Pergola Venue, Ceiba Garden Venue, Lagoon Pool Venue, Plaza Akumal Venue, Sea Side Garden Venue, Secret Garden Venue, Ballroom Venue, Coco Cafe Deck Venue, Desires Terrace Venue, Yalku Garden Venue, and Mastiles Garden Venue.

Minimum structured fields: `name`, `slug`, `venueTypes[]`, `capacity`, `capacityByLayout`, `indoorOutdoor`, `description`, `images[]`, `sourceUrls[]`, and WordPress IDs.

## Reusable theme objects

Publicly visible reusable objects include:

- Headers: Sample Site Header (ID 11), Island Resort Header (ID 2476), Mountain Hotel Header (ID 82).
- Blocks: Stay Mega Menu (ID 2703), Home Mega Menu (ID 2353), Mobile Menu (ID 2033), Play Mega Menu (ID 768), Dine Mega Menu (ID 400), Mountain Hotel Footer (ID 171).

The names show that this installation was cloned from a generic hotel template. Automation must target IDs/configuration rather than relying on legacy names.

## Authenticated internal mapping

### Pods models

| Pod | ID | Storage/model | Purpose |
|---|---:|---|---|
| `global_settings` | 2635 | Settings, no post storage | Hotel identity, contact details, and mega-menu selections |
| `page` | 2669 | Meta extension of WordPress pages | Landing-page titles, descriptions, times, and galleries |
| `loftocean_room` | 2836 | Meta extension of CozyStay rooms | Room copy, gallery, inclusions, and FAQs |
| `restaurant_bar` | 2596 | Meta-backed CPT | Dining/bar entity records |
| `meetings_events` | 2937 | Meta-backed CPT | Meeting/event venue records |
| `wedding_venues` | 2917 | Meta-backed CPT | Wedding venue records; no dedicated fields appeared in the Pods field response |

### Exact Pods field keys

`global_settings`:

- Identity/contact: `hotel_address`, `br_contact_phone`, `phone_call_link`, `home_hotel_info_title`, `home_hotel_info_description`.
- Featured stay menu: `menu_stay_name_1` through `_5`, `menu_stay_photo_1` through `_5`, and `menu_stay_link_1` through `_5`.
- Featured dining menu: `menu_dine_name_1` through `_5` and `menu_dine_photo_1` through `_5`. There are no corresponding dining-link fields.

`page`:

- General landing-page content: `gold_subtitle`, `sentence_title`, `description`, `check_in_time`, `check_out_time`.
- Dining landing content: `dine_gold_subtitle`, `dine_sentence_title`, `dine_description`.
- Home media: `home_gallery_photos`, `home_whats_included_1`, `home_whats_included_2`.
- Gallery categories: `accommodations`, `resort`, `restaurants_bars`, `weddings_events`.

`loftocean_room`:

- Core: `room_title`, `room_subtitle`, `room_description`, `room_gallery`.
- Inclusions: `whats_included_list_1` through `_8`.
- FAQs: `faq_question_1` through `_10` paired with `faq_answer_1` through `_10`.

`restaurant_bar`:

- `restaurant_name`, `restaurant_type`, `restaurant_bar_info`, `restaurant_bar_mainpic`, `hours`, `serves`.

`meetings_events`:

- `venue_name`, `venue_capacity`, `venue_description`, `venue_mainpic`.

No mapped Pods field is marked required. The automation must therefore perform its own schema validation before publishing.

### Elementor internals

The home page (ID 2492) is an Elementor document with approximately 94 KB of `_elementor_data`; its WordPress raw content is approximately 42 KB. Authenticated REST responses register these writable meta keys:

- `_elementor_edit_mode`
- `_elementor_template_type`
- `_elementor_data`
- `_elementor_page_settings`
- `_elementor_conditions`

The Elementor Library contains 26 records. Important reusable templates include:

| ID | Title | Type | Global condition |
|---:|---|---|---|
| 2559 | Header | Header | `include/general` |
| 2576 | Footer | Footer | `include/general` |
| 2991 | Book Now | Popup | `include/general`; opened by `.book-now-btn` |
| 2602 | Restaurants - Home | Loop item | None |
| 2774 | Restaurants - Dine | Loop item | None |
| 2934 | Wedding Venues - Events | Loop item | None |
| 2946 | Meetings & Events - Events | Loop item | None |
| 2851 / 2729 | FAQs | Container/widget | None |
| 2833 | Photo Gallery | Section | None |
| 2954 / 3021 / 3406 | Mobile/tablet menu components | Containers | None |
| 9 | Active Default Kit | Kit | None |

Elementor dynamic tags reference Pods directly, for example `global_settings:2635:hotel_address`. The global header also contains hard-coded hotel name, phone, menus, logo, and legacy fallback content, so updating Pods alone will not completely rebrand a clone.

The Book Now popup loads remote HTML from `hotel-shared-code.pages.dev/popup.html`. This is an external runtime dependency and must be monitored/versioned separately from WordPress content.

### Rank Math integration

Authenticated discovery confirms dedicated write routes for `updateMeta`, `updateSchemas`, and `updateMetaBulk`. These should be used through a narrowly scoped publisher only after content creation; the audit did not invoke any of them.

## Data-quality findings requiring correction

1. The Rooms FAQ answers “Are all rooms ... adults-only?” with unrelated **Xhale Club** copy. Xhale is a Breathless brand term, not the expected Secrets Preferred Club language.
2. Junior Suite displays `2 Guests`, while its inclusion list says it accommodates up to three guests.
3. Preferred Club Junior Suite Ocean Front displays `Tropical/Pool View` in listing/detail summaries despite its ocean-front name.
4. Barefoot Grill has the production slug `test-1`; it should be migrated carefully to `barefoot-grill` with a 301 redirect.
5. Wedding and meeting venue CPTs contain the same 12 venue records, creating duplicated data and drift risk.
6. Editorial content is stored as pages while the Posts collection is empty. This may be deliberate, but the automation must follow one consistent content-type policy.
7. Several records show legacy generic-template naming (Mountain Hotel, Island Resort, copied mega menus), so name-based automation is unsafe.
8. Main pages expose `acf: null`; this installation appears to rely on Pods/Elementor rather than ACF for the mapped content.

## Recommended automation contract

1. Scrape and normalize into `hotel.json`; never publish directly from scraper output.
2. Validate factual fields and source URLs before AI enrichment.
3. Upload/optimize media and store returned WordPress media IDs.
4. Upsert entity records using a stable external key, not title matching.
5. Populate landing pages from entity IDs and structured hotel fields.
6. Apply Rank Math fields only after content IDs and canonical URLs exist.
7. Purge WP Engine cache after a fully successful transaction.
8. Run link, mobile layout, image, schema, and factual QA before publication.
9. Preserve booking/contact integrations and global organization information unless explicitly configured.

## Remaining staging-only verification

The read-only private mapping is complete. Before building the publisher, clone the template and verify these operations only on staging:

- Determine the supported create/update route for CozyStay `loftocean_room`, which is not registered in the standard `wp/v2/types` collection.
- Confirm how wedding venue values are stored because its Pod currently exposes no dedicated fields.
- Perform a disposable create/update/delete round trip for each entity type.
- Verify whether Pods values are accepted directly in REST payloads or require Pods-specific endpoints/custom middleware.
- Test Rank Math `updateMeta` and `updateSchemas` payloads on disposable content.
- Validate Elementor JSON replacement, template references, responsive rendering, and cache regeneration.

Do not perform these mutation tests on the production Secrets Akumal site.
