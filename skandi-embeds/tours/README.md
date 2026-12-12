# Tours & Activities — INFO / LOG

> Current document: `skandi-embeds/tours/README.md`. Original reference: `HTML_REF/skandi/Tours & Activities.md`.


STATUS: REQUIRES LIVE TEST
SLUG: /tours-activities
WIX PAGE: Tours & Activities.jxipw
AREA: SKANDI
LIVE HTML: Replacement required in `#toursActivitiesHtml` (this reference contains the complete replacement)
ELEMENT: #toursActivitiesHtml
CANONICAL PAGE CONTROLLER: `src/pages/Tours & Activities.jxipw.js`
V12 FACADE: `src/backend/SKANDI_CORE/toursActivities.web.js`
V12 CORE: `src/backend/SKANDI_CORE/toursActivities.js`
DATA AUTHORITY: Supabase `inventory_public_entities_v`, `inventory_dated_inventory`, `customer_favorites` via `SKANDI_CORE/supabaseServer.js`; Wix Members session for saving favourites.
READ ACCESS: Public. WRITE ACCESS: Authenticated Wix member for saving a favourite. No tour booking/payment write is enabled without confirmed fulfillment ownership.
CONTRACT: Embed emits `TOURS_READY`, `TOURS_SEARCH`, `TOURS_ACTIVITY_OPEN`, `TOURS_NEARBY_SEARCH`, `TOURS_BOOK_ACTIVITY`, `TOURS_FAVORITE`, `TOURS_NAVIGATE`, `UPDATE_SETTINGS`; parent replies with `TOURS_BOOTSTRAP_RESULT`, `TOURS_SEARCH_RESULT`, `TOURS_ACTIVITY_RESULT`, `TOURS_NEARBY_RESULT`, `TOURS_BOOK_RESULT`, `TOURS_FAVORITE_RESULT`, `TOURS_ERROR`, `CUSTOMER_HEADER_STATE`.

## Preserved prior notes

- 2026-09-16: Original HTML_REF last synced; status NEEDS REVIEW.
- 2026-09-17 15:47 — Owner: “This page's pagecode is still using old paths and backends. Review. backend/destinationInventory.web , backend/FINAL/toursActivitiesService.web are wrong.”

## V12 change log

- 2026-10-23: Replaced legacy page imports with canonical `SKANDI_CORE` façade/core; preserved Wix HTML element and original message names. Removed fabricated destinations, availability and prices from runtime. Reads only published Inventory products and configured future dated departures. Localized content, category filtering, detail display and real price/currency are based on canonical Inventory. Optional customer favourites are member-owned and persisted to the existing table. Removed static fabricated times and unsupported exchange-rate assumptions. Fixed missing integrated shell DOM lookups. Checkout stays unavailable until an approved live tour fulfillment/payment integration exists. No external code, database or deployed site has been modified by this package.


- 2026-10-28 UTC — Updated `skandi-embeds/tours/skandi-tours.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **Tours & Activities** (`/tours`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.

- 2026-11-05 — Canonical route changed to /tours-activities; activities shares that route. Existing historical entries describe the superseded /tours route. Wix path and live links still require verification.

## Open issues / live verification

- As checked 2026-10-23, one public `GUIDED_TOUR` exists; its only dated departure is 2026-10-03 and is in the past. The live page should therefore show the product but no bookable departure. No fabricated future schedule is added.
- Nearby discovery cannot operate because no verified geospatial coordinates contract is established; the backend returns a visible `TOURS_GEO_NOT_CONFIGURED` error rather than false results.
- Full online tour fulfillment and payment are not connected: catalog/dated Inventory is not a supplier reservation confirmation. Booking remains explicitly disabled.
- Test Wix Studio publish, viewer events, Wix member login and RLS-backed favourites in the actual site environment.

## LIVE HTML — Complete intended replacement

> The matching executable source is maintained in this page folder.

## 2026-12-11 — Tiqets Essential production discovery and affiliate integration / INFO & LOG

Authoritative references: https://developers.tiqets.dev/llms.txt, https://developers.tiqets.dev/basics/openapi/content-api.md and the official Postman Distributor API collection at https://portals.tiqets.com/static/distributorapi/postman/Tiqets%20Distributor%20API%20-%20Postman%20Collection.json. Earlier initial-page-only search and blanket publication block are superseded. Product search sends documented query/lang/currency/page/page_size and country/city/tag IDs; staff can select up to 20 results and import them sequentially as drafts. Existing supplier code TIQETS is linked automatically; geography is assigned only on an unambiguous exact city/country hierarchy match, otherwise staff selects it. Product snapshots contain structured factual content, checkout instructions, variants, cancellation, delivery and exhibitions. Refresh uses the existing revision workflow. Live supplier availability/pricing and opening times are read-only; never create local dated stock or overwrite editorial content. No native booking or payments.

Normal inventory publication evidence is required, but no blanket Tiqets publication block remains. Public Tours & Activities reads only admitted published tickets, rechecks the master source identity, fetches supplier detail and availability, and displays the separate affiliate panel. To enable an outbound link, configure Wix Secrets Manager TIQETS_SITEBRAND with the exact Sitebrand identifier from the affiliate portal; a provider-returned URL must match it, exact product ID and the Tiqets origin, and current supplier sales must be enabled. The numeric account ID 192199 is not substituted. Final selection/payment/ticket delivery take place on Tiqets. Affiliate links are sponsored. No unconfirmed order is stored as a SKANDI booking.

TIQETS_API_KEY stays in Secrets Manager. Optional TIQETS_IMAGE_ACCESS=enabled is set only after Tiqets explicitly grants image access. The adapter exposes returned HTTPS images with credits in the staff preview and live detail gallery fallback; existing approved SKANDI artwork wins. Supplier images are not automatically copied into permanent DAM storage or used on other pages. No restricted full descriptions/reviews are imported. No new schema, route, receiver or page controller changes. Sync complete changed Wix backend files together. Automated checks use official-contract fixtures, not actual production API credentials.

Remaining scope: Sitebrand and image entitlement verification, full experience/venue grouping and dedicated events workspace, date/time/variant preselection (requires confirmed current link contract), durable scheduled sync/PCN subscriptions and reporting-to-Finance reconciliation, complete native transaction engine with signed sandbox/approval. Affiliate redirects are not native orders. Do not activate Full Booking without entitlement and acceptance tests.


## Phase 08 — Experience Director — INFO / LOG (2026-12-12 UTC)

Public local departure projection checks OPEN/AVAILABLE, positive available capacity, valid local timezone and future cutoff, per-person pricing, positive price and matching settlement currency. The query includes the preceding UTC day so a local departure is not excluded solely by a UTC date boundary. Unknown numeric fields remain unknown; a zero placeholder does not mean a free confirmed fare. Supplier-owned Tiqets availability and affiliate attribution remain in the existing canonical Tiqets adapter. No native customer checkout, new payment path, schema changes or receiver/controller changes. Existing backend inventorySales.js local-time helper is reused. Verify the published Wix module and authenticated customer experience before claiming live acceptance.
