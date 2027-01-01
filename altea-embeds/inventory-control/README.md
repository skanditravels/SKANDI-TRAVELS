# INFO / LOG — Inventory Control

## INFO / LOG · 2027-01-01 · Hotel workspace

**Find or start a property.** Open **Property Director** in Inventory Control. Search by code, name, area, destination, country or content owner. Add country, collection and status filters or use **Drafts & review**, **Check location**, **No owner** and **Published but hidden**. The directory follows the existing place hierarchy. Search the directory before adding a property. Suggestions use the records available to the editor and cannot guarantee there are no duplicates.

**Start from Nuitée.** Select **Import from Nuitée** in the directory. A lowercase hotel ID such as `lp…` in the search box carries into the dialog. Only **Load hotel** requests a supplier lookup. Check any similar names against the address and review changes to existing values. Use **One per hotel and room** to start with a smaller set of photos, or clear photos for a text-only import. Presets apply across the hotel and selected rooms, including photos outside the current view. The editor limits each batch to 50 photos and the record to 80 media entries.

**Review the draft.** The checklist leads to missing fields and flags potential duplicates, translations awaiting confirmation and suggested improvements. The six required fields come from the server. The checklist does not certify publication or availability. Set an optional **Catalog collection tier** in **Stay & location**. Review facilities in **Guest experience**. In **Rooms & rates**, find rooms by code, supplier room ID, name or bed type. Filter for missing capacity, photos or selling configurations. Review inventory ownership and channels in **Distribution**.

**Manage images.** Import copies approved photos into the public Asset Library immediately. Leaving an unsaved hotel does not remove the files. **Retry missing photos** reuses valid preview links during the same editing session, without another hotel search. If links expire, refresh the property to get a new preview. **Photos** lets staff swap eligible hero, card and gallery images without uploading them again. Use the full media editor for conflicting placements or localized images. Room photos stay attached to physical rooms.

**Finish.** Check translations in **Content**, inspect **Preview**, then use **Review** for the owner, draft recovery, publication settings, changes and history. Save, validate, publish and review sales separately. Existing revision checks and staff permissions apply. The current website receiver, page controller and backend contracts are unchanged.

## INFO / LOG · 2027-01-01 · Import from Nuitée

In **Property Director**, open a hotel or choose **Add hotel**. In **Stay & location** or **Distribution**, choose **Import from Nuitée**. For a linked hotel choose **Refresh from Nuitée**. Enter its verified lowercase `lp…` ID and select **Load hotel**. Match the address before continuing. The separate supplier directory search still uses Duffel.

**Import into editor** sets up the Nuitée channel and copies selected details, English text, facilities, physical rooms and photos. A new record gets a suggested code. The editor suggests an existing SKANDI city only when one active match has the same country and city name. Review ambiguous links manually. Existing values stay unselected by default. Matching rooms keep local values and IDs. A supplier room ID helps identify a room during refresh and never creates a permanent rate or selling configuration. Set the optional **Catalog collection tier** to None, Select, Signature or Excelsior. Review room occupancy, translations, image rights, geography and brand. Save normally. Existing publication controls and pricing rules still apply.

**Images.** Approve use before choosing Import. Selected images enter the public Asset Library at that step, including when the hotel is never saved. Exact duplicates reuse eligible public assets. The first hotel photos fill unoccupied hero and card slots. Room photos link to their physical room. Partial failures are listed, with refresh available for missing images. Clear photos to import text only. The preview accepts up to 100 rooms within 76 KB and 200 supported photos within the response budget. Transfers accept JPEG, PNG or WebP up to 10 MiB from the approved supplier image hosts. Each batch accepts up to 50 photos within the editor’s 80-placement preview limit. Existing staff permissions, rights and duplicate checks apply.

**Deployment.** Requires the existing [Nuitée setup and both database migrations](../../skandi-embeds/booking/README.md), Wix secrets NUITEE_API_KEY and BOOKING_PAYLOAD_KEY, plus the matching Inventory Control backend and build. No new database migration, embed or controller is needed for this import. Each outbound English [hotel details lookup](https://docs.nuitee.com/reference/get_data-hotel) counts as one shared search in the selected environment. [Room content](https://docs.nuitee.com/docs/room-details) varies. The importer never calls geographic discovery, Places, Price Index or booking endpoints. Verify the sandbox hotel ID, image transfers and editor save before any live rollout.

## INFO / LOG · 2026-12-31 · Nuitée search controls

In a hotel’s **Distribution** section, select **Check usage**. The existing staff dispatcher routes `INVENTORY_V9_NUITEE_USAGE` to `INVENTORY_V9_NUITEE_USAGE_RESULT`. Inventory readers can inspect the single monthly pool, endpoint counts, cache hits and failures. Only system admins with a valid staff actor can save settings. Stale revisions are rejected. The meter reads the environment from the backend and never calls the supplier for a status check. The initial monthly cap is 1,000 rate requests. An optional estimated USD ceiling can lower it. See [release dependencies and configuration](../../skandi-embeds/booking/README.md).

A saved Nuitée hotel’s availability and room rates now come from one exact-ID request. Checking a selected rate still prebooks it separately without placing an order.

## INFO / LOG · 2026-12-31 · Nuitée Connect

Under a hotel’s property channels, add **Nuitée** and its verified `lp…` identifier. The saved active channel, revision, nationality, stay dates and party determine the availability check. Prebooking the selected rate for review never releases sales or charges the agency. Existing direct Duffel property mappings remain available. Multiple different active Nuitée IDs block direct mapping. Use [the booking rollout guide](../../skandi-embeds/booking/README.md) before activating this supplier.

## 2026-12-11 — Tiqets Essential foundation (staff-only)

Production partner 192199; server-only Wix secret TIQETS_API_KEY. Existing Supplier Directory → Tiqets attractions & tickets supports exact numeric product lookup, bounded filtering of the initial catalogue response, supplier details, date-range API diagnostics, draft import under an existing city/area, and revision-reviewed refresh. Existing canonical inventory master, audit, staff authorization, dispatcher and receiver are reused. No schema migration, live import, automatic publication, media reuse or native booking. The product mapping is source TIQETS plus source_reference and a deterministic TIQ-<id> code. Drafts remain hidden from customers and ALTEA; local capacity writes and sales release are blocked. Existing editorial data is kept on refresh; supplier snapshot ownership is server-side.

Provider reference: https://developers.tiqets.dev/getting-started/performing-your-first-api-call ; https://developers.tiqets.dev/basics/caching ; https://developers.tiqets.dev/basics/openapi/availability-and-pricing-api . Individual OpenAPI endpoint schemas were unavailable during development. Validate actual catalogue/detail envelopes, pagination, checkout_information, availability variant/price structure and tracked product URLs in Wix before enabling customer sales. In-memory throttling/cache is per instance, not a distributed rate limiter. Native order, payment, ticket, refunds, reporting, events, geographic matching and bulk import are follow-up implementation, not enabled functionality. Essential imagery rights require separate approval. Do not use production orders for tests. Full Booking onboarding requires sandbox demo and registered signing key.

Wix runtime after reviewed merge/build: complete backend/SKANDI_CORE/tiqetsClient.js, inventory.js and inventory.web.js. Existing Inventory Control controller and universal receiver unchanged. Regression: tests/tiqets-essential.test.mjs. Verify authenticated staff search with real token, exact product details, one draft import, repeat lookup, refresh, and publication/stock guards. No credentials are exposed in browser or repository.


## 2026-12-10 — Shared Asset Manager (search-first)

The Inventory and Media Control workspaces now share the canonical platform_assets register, list/search service, metadata/organization mutation, signed upload and usage read actions. Inventory pickers no longer impose exact folders, subfolders or placement category on discovery; public image boundaries remain enforced. Existing Inventory Control usage links, record names/codes and context are ranking hints. All eligible pages are loaded deterministically, with complete-library multi-term accent-folded filtering, virtual collections from roots and collection: tags, device-local favorites, recent assets, missing tags/orientation and duplicate review. Backend explicit search searches across pages before slicing. Both administrative workspaces support single and bulk metadata edits, stable logical folder moves, multi-file/folder uploads and usage evidence. Existing asset IDs, storage object URLs and write authorization are unchanged. Technical image dimensions are measured when an image is opened for editing and saved by an authorized employee. The usage register is evidence only, not a comprehensive audit of legacy direct URLs.

Live baseline: 353 active assets, 303 public images, 223 images without tags, 303 without stored dimensions, 549 active registered references. Virtual collections are computed from existing metadata; no live data/schema or files were moved. Pending: full automated metadata/thumbnail backfill, AI visual/semantic classification, account-synced favorites, legal rights/expiration, version/rendition management and rollout to other employee applications. No archive/force-delete capability was newly exposed because historic usage coverage is not guaranteed. Existing app authorization and receivers preserved.

Wix runtime: src/backend/SKANDI_CORE/assets.js, inventory.web.js, mediaControl.web.js, src/pages/Media Control.chm91.js. Existing Inventory and Media Control universal receivers remain unchanged; generated embed outputs are built by GitHub Actions. Tests: tests/shared-asset-manager.test.mjs plus existing media workspace and navigation/asset suites. Authenticated Wix acceptance requires synchronization/publication.

## 2026-12-10 — Single writable authority reconciliation (supersedes older overlapping field editors)

Applied production migrations: `20261210152244_inventory_single_authority_reconciliation.sql`, `20261210153026_inventory_canonical_catalog_read_authority.sql`, and `20261210153638_inventory_archive_conflicting_geography_link.sql`. Existing identity, booking, capacity, supplier and publication records retained. Catalog, containing parent, and localized EN SEO own their values; master JSON copies are derived compatibility outputs. Read authority is the existing canonical view joined to active, date-valid catalog placement. Parent changes use one selector; historical relation rows are retained, with contradictory geography archived. Public destination catalog resolves tiers directly from canonical catalog entries. Legacy product-table reads removed from public Travel Info composition, which already projects the canonical product catalog. Empty/identical airport service aliases hidden/normalized without dropping unique nonempty information.

Production verification: 344 missing valid hotel placements created with no new search, market, sales or publication grants; three existing internal review-stage featured flags preserved in the catalog. All stale/missing parent public IDs and conflicting English SEO reconciled; 180 missing English rows seeded from existing SEO only (not invented translations). Aurora River Camp's non-ancestor region link archived with before/after audit. 822 reconciliation audit events. Rollback-only service-role tests verified master-copy overrides and canonical child update propagation; no test writes retained.

Editor: one geographic parent selector, read-only derived ancestors, canonical localized SEO, explicit settlement currency (no default USD), catalog-managed tier, preserved separate physical room/selling configuration/rate-plan ownership. Existing supplier-owned values and independently meaningful local/settlement currencies remain separate. Hidden compatibility keys are not new editable fields. One unsupported legacy ESSENTIAL classification remains flagged for explicit review; no tier or financial terms guessed. Empty Phuket airport aliases remain physically stored to avoid legacy trigger side effects. Historical product and operational tables retained; no speculative rate plans, tax/FX rules or contract values created.

Wix: publish the existing Inventory Control receiver unchanged; after authorized merge/build synchronize the complete updated backend modules `inventory.js`, `inventory.web.js`, `inventoryTravelGuide.js`, `publicContent.js`, `destinationFlow.js` under `backend/SKANDI_CORE/` and controller `Inventory Control.jsdik.js`. Build the active `altea-embeds/inventory-control/skandi-inventory-control.js` through the existing builder. Supabase migrations are already applied; do not rerun. Published Wix authentication and interactions require separate live verification. Earlier dated entries below remain historical.

## 2026-12-10 — Applied Supabase integrity and security hardening

Migration `20261210095217_inventory_release_and_reference_security_hardening.sql` was applied to the live SKANDI TRAVELS database and is recorded verbatim from Supabase migration history. The existing service-only inventory release RPC now checks supplier, source ownership, dated reference and sold capacity under booking/component/departure locks, rather than silently clamping a mismatched counter. It retains idempotency and audit history. The public aircraft airline RPC now returns only active published customer-visible airlines and omits internal review notes without changing its output column contract. Nine reference/staff identity helper search paths were fixed and four missing ALTEA/inventory catalog foreign-key indexes added.

Live verification: 24 published customer-visible airline rows returned, no hidden rows or review notes; nine search paths fixed; service-role-only release confirmed; no inconsistent dated counters. Rollback-only service-role test passed for insufficient capacity rejection, external supplier rejection, valid release, repeat release and single audit entry. See `supabase/tests/inventory_release_and_reference_security.test.sql`. No existing inventory or booking data altered; no Wix runtime change. Customer holds staging and full checkout/payment integration remain outstanding and are not deployed.

## 2026-12-10 — IC-07 customer reservation staging foundation

The managed ALTEA package-transfer matcher now checks the canonical dated quote, actual available capacity, settlement currency, inbound direction and local booking cutoff; no legacy fallback price for enrolled ALTEA_V1 products. Existing unmanaged staff workflow is preserved. Sync `src/backend/SKANDI_CORE/reservations.js` after CI and merge. No receiver or controller changes.

`supabase/staging/customer_inventory_holds.sql` is an unapplied candidate, not a deployable migration. The ledger is cart-owned and service-role only, uses the existing held/sold/available counters, requires explicit per-product enrollment (none seeded), and supports exact revision/offer-bound hold creation, idempotent release and expiry. It blocks payment transitions on held carts until payment and ALTEA integration are complete. It must not be installed on production; SQL acceptance fixtures are rollback-only and require an isolated database. No new customer-facing checkout actions or sales activation.

## 2026-12-10 — Acceptance workflows: catalog, supplier review and actual guide preview

- Publishing & QA: Bulk collection classification previews up to eight selected existing master products. Staff review the canonical tier, legacy compatibility value and calculated search order, then approve individual records. Each approved record uses the existing revision-checked atomic bundle RPC and audit receipt. The action changes existing active SKANDI Collection placements only; it does not create placements, alter publication, enable sales, or modify supplier data, markets or media. Duplicate placements require manual reconciliation. A timeout is not a confirmed save; inspect record history before retrying. To reverse a confirmed classification, preview and approve the previous tier again (a legacy conflict still requires record-specific reconciliation).
- Dependency inspection now follows typed airport terminal-to-airline assignments, including recursive dependent products. This extends, rather than replaces, the existing canonical graph.
- Property Director / Distribution: a staff-only check uses the saved active Duffel accommodation channel, one room, selected dates and guest ages. The existing provider client searches and fetches rates, then quotes the exact selected rate after verifying the accommodation, dates, guest composition and saved inventory revision. Missing supplier totals are not treated as confirmed prices. This is a transient supplier search/quote check, not a verified local room mapping, negotiated-rate contract, guaranteed occupancy, commercial release or booking. Other providers remain unsupported here.
- Existing ALTEA-managed release is invalidated by substantive changes to covered operational/route/authority/pricing rules or loss of publication/visibility. Ordinary editor saves do not create a positive release; approved commercial rules still need downstream booking, tax, cancellation and finance integration.
- Preview: supported product drafts (hotel, transfer, guided tour, activity, partner ticket) can open the actual generated Travel Info renderer in an isolated staff-only frame, with EN/SV/NO/DA/FI and desktop/mobile widths. The server uses the canonical public product projection and public or record-owned media. The iframe disables navigation, live provider requests, support and booking actions. It does not simulate linked transfer discovery, live availability, airport or airline guides, or other customer renderers. The existing hotel detail renderer preview remains separate.

Tests: `tests/inventory-acceptance-integrity.test.mjs`. Synchronize complete `inventory.js`, `inventory.web.js`, `inventorySales.js`, `duffelGround.js` and `publicContentInventoryProjection.js` from `src/backend/SKANDI_CORE/` together with the generated Inventory Control and Travel Info builds. Existing receiver IDs and controllers remain unchanged. No schema mutation or activation of customer sales is included. Live authenticated preview, supplier and transaction verification remain required.

## 2026-12-10 — Acceptance integrity: supplier review and property distribution

The canonical supplier refresh action now requires a nonempty matching review revision, including single-record refresh and bulk reconciliation; missing or stale approvals cannot write inventory. The existing embed already submits the revision in both paths. Property distribution validation rejects newly introduced or worsened duplicate physical room identifiers, selling configuration identifiers, channel identifiers and selling-configuration/channel mapping pairs. Unchanged legacy conflicts may still be explicitly reconciled; no automatic deduplication or data migration.

Package hotel pricing no longer falls back to another rate when a specific previously selected supplier rate disappears. A new selection is required before proceeding. A search without a selected rate retains the existing initial cheapest-rate behavior. This does not establish live availability or activate additional sales.

Regression fixtures are in `tests/inventory-acceptance-integrity.test.mjs`. Sync the complete matching `inventory.js`, `hotelRatePlans.js` and `customerBooking.js` under `src/backend/SKANDI_CORE/` after review and CI. No receiver, page controller or database schema change. Live supplier and authenticated Wix verification remain required; all broader acceptance packages remain open.

## 2026-12-10 — Record workflows and canonical airport services

The Control Center opens with record search. The attention list runs a quality scan on request and opens the affected field or record. Publishing & QA keeps the actionable findings and offers published language coverage on demand. On phones, record sections and information topics use the same state as their desktop counterparts.

Property Director gives each physical room one editor for its name, type, bedding and occupancy. Under that room, staff create selling configurations, link supplier room and rate codes, and add rate plans. Distribution manages property channels and price proposals. Staff can use an existing verified supplier property ID when configuring a channel. Existing IDs and mappings stay attached to the same records. Linked objects require reassignment or explicit removal before their owners can be removed. The separation of room capacity, channel mapping, and rate rules follows the documented Amadeus hotel inventory and rate plan model. [Amadeus Hotel Platform](https://webplanning.admin.amadeus.com/online-help/13-3/help13.3/en/76713-hoteladministrationportal_v13.2-generic-en.html)

Airport guides put operating airline assignments inside the selected terminal. Food and drink venues, lounges and airport hotels share the same dropdown of uniquely identified terminals. Existing venue notes remain available. New terminal references are checked at save. Wi-Fi and accessibility use the canonical guide fields, with compatibility reads for legacy names. The tracked Supabase migration `20261210085250_inventory_canonical_airport_services.sql` promoted two existing values on one airport. The live preflight and verification found 53 airport records and the same fingerprint for all fields outside those two canonical keys and timestamp metadata.

Publish the existing Inventory Control embed through the usual GitHub build, and sync `hotelRatePlans.js`, `inventoryTravelGuide.js` and `publicContentInventoryProjection.js` under `src/backend/SKANDI_CORE/` in one Wix publish. The route uses its existing `#inventoryControlEmbed` receiver. In authenticated Wix, create a room draft through its selling configuration and rate, review an existing channel mapping, and add an airport venue and operating airline. Check room and airport editors on desktop and a phone, including their save, validation and review links.

## 2026-12-09 — Phone-first working layout

At widths up to 760px, the existing Inventory Control route uses grouped section navigation, search-first record cards, a native section selector in record editors, and a full-height record dialog with a dedicated Save changes / More actions bar. Save, Validate, Review & publish, sales review, Unpublish and Archive invoke the existing handlers and remain subject to the same server guards. Property Director uses its existing editor and section state with a compact mobile action bar. Field verification rows reflow to a readable checklist with larger labeled checkbox targets and retain their exact values, source links and disabled missing-value controls. No verification is recorded automatically.

The existing ALTEA shell, component `#inventoryControlEmbed`, Wix controller, source triplet, authenticated backend methods and data ownership remain unchanged. Desktop actions and tabs remain available. No schema/data/receiver change. Run the existing website-builder CI and the phone-layout regression test; validate in an authenticated Wix session at 320, 375, 390, 430 and 760px, including iOS keyboard, scroll, section changes with unsaved edits, verification source entry, save, validation, nested sales dialog, archive confirmation, and ALTEA navigation/safe-area spacing. Test Property Director and desktop at 1024px or wider. Source checks alone do not establish a successful live mobile interaction.


## 2026-12-09 — Bulk translation review

Publishing & QA previews missing or changed English-source translation fields for selected records. Staff approve individual proposals before saving. The atomic save validates the same bundle revision and writes the localized fields and their audit together. Manual edits and untracked translations stay protected.

## 2026-12-09 — Control Center, sales readiness and private drafts

The Control Center now displays findings from the authenticated inventory quality scan. A finding opens the existing editor with the relevant field or terminal selected. The master record and Property Director editors share the save, validation, publish, sales and archive actions. Sales changes require the server review and database guard. The Property Director Preview can display the customer hotel detail renderer in a read-only, authenticated workflow. Staff can keep an existing record's unsaved edits for seven days and recover them when the saved bundle revision still matches.

The database changes and matching Wix backend are deployed separately. Use the current universal receiver for Inventory Control and Hotel List. See the IC-01–IC-08 acceptance register for remaining criteria and the migration sequence.

## 2026-12-09 — Evidence actions across staged Wix deployment

The built editor enables conflict recording only when the authenticated bootstrap advertises support. Conflict validation and save use distinct dispatcher actions, so an older published Wix backend rejects those requests. Existing attestation and bundle actions retain their original contract. Deploy `inventory.js`, `inventoryFieldVerification.js` and `inventory.web.js` with the matching generated build.


## 2026-12-09 — IC-02 field evidence and airport terminal review

Quality Control now lists missing, overdue and conflicting evidence by individual field. Staff can record a conflicting source while preserving the earlier attestation. A new explicit verification resolves the conflict. The server binds the conflict to the current field digest and records the actor and source. Review opens the existing editor, selects the relevant evidence row or terminal, and shows the saved source link and review date for the selected field. Airport terminal findings distinguish missing identifiers, duplicate or malformed assignments, unpublished or inactive airline references, and orphaned terminal links. Availability in Travel Info is evaluated using its existing terminal projection. Staff can explicitly consolidate duplicate links without dropping distinct airline references. The existing airport and airline sources and the existing authenticated save contract continue to own the data.

The Wix route, controller, receiver and Supabase schema require no changes for this increment. The matching Inventory Control build and canonical `src/backend/SKANDI_CORE/inventory.js` serve the updated findings. The acceptance register retains the outstanding supplier discrepancy, commercial readiness and release controls.


## 2026-12-09 — Acceptance increment 2

Inventory Control saves now prepare a server-validated write plan and commit it through the service-role-only `public.inventory_commit_bundle` RPC. The transaction compares the current master/reference and child state, writes the primary row and its affected children, applies checked geography reparenting, and records audit receipts. Record history includes before/after localized editorial values and can restore a selected value to the current draft through the usual validation. The existing same-staff in-memory recovery remains the baseline for unsaved drafts.

Staff can record a review-by date for field evidence and see overdue attestations in Quality Control. Property Director checks extra-bed and cot limits without adding them to guest capacity. Media inspection flags repeated assignments inside a placement. Language readiness shows a category breakdown for published customer-visible inventory.

Reference route and Wix binding are `/riaintra/success-factors/altea/inventory-control` and `#inventoryControlEmbed`. The split HTML/CSS/JS remains the builder input. The same page controller and web facade dispatch `INVENTORY_V9_SAVE_BUNDLE` and preflight; the canonical core and Supabase RPC allowlist perform the write. Apply `supabase/migrations/20261209190000_inventory_bundle_transaction.sql` in staging before deploying the matching source. Authenticated Wix acceptance and production deployment remain pending. The [formal register](../../docs/inventory-control-acceptance-ic01-08.md) lists every outstanding gate.


## 2026-12-09 — IC-01–IC-08 acceptance implementation, increment 1

Formal requirements and acceptance gates: [Inventory Control acceptance register](../../docs/inventory-control-acceptance-ic01-08.md). Existing architecture, authorization and source ownership remain unchanged.

- IC-01: canonical bundle revision binds the master/reference row and child read set; saves and provider review tokens reject changed bundles. Audit records bounded editorial/identity before/after values; audit failures are explicitly reported. Record history supports copying earlier English SEO text into a draft for normal validation/save. Existing-record draft recovery is memory-only within the same staff page session and requires an unchanged baseline; it preserves translation review flags but not verification attestations. The existing multi-write persistence is NOT atomic; post-check races and compensation limitations remain.
- IC-02: evidence indicators extended to schema-driven fields, airline fields, parent, hotel boards and rooms. Explicit unpublish uses existing HIDDEN status and clears customer visibility, with dependency confirmation; pending edits are saved through the existing validated workflow. QA scans up to 3,000 canonical records (reports failure rather than silently truncating at limit), finds declared airport terminals without recorded airline assignments, and paginates findings. Universal commercial release, evidence expiration/conflicts and exact terminal operational validation remain outstanding.
- IC-03: authenticated dependency inspection walks canonical parent, supplier, explicit reference and active typed relationship links; returns direct and recursive records, stored public URLs and aggregate linked ALTEA component/booking counts. Preview before archive, existing-record rename/code/slug/location change and unpublish. No booking or passenger identifiers are returned. Provider/aircraft/other downstream dependencies and actual future URL resolution are outside this report; it is a review safeguard, not an atomic mutation gate.
- IC-08: global published-record translation readiness counts missing, changed, edited, untracked and current fields per configured language. Missing English source is a distinct finding; manual copy is not overwritten.

Deployment: synchronize the matching Inventory Control generated build with `src/backend/SKANDI_CORE/inventory.js` and `src/backend/SKANDI_CORE/inventory.web.js` after approved merge. Existing controller and receiver are unchanged. Older open editors must reload before saving because the backend now requires a bundle revision on existing records. No Supabase migration or live Wix change is included. Full CI and authenticated live acceptance are required before sign-off. IC-04–IC-07 remain at the previous baseline; all eight packages remain open until their entire acceptance criteria are verified.


## 2026-12-09 — Reservation-owned dated capacity and revision guards

Dated Capacity & Pricing now treats held and sold as reservation-owned values. New manual/proposal rows start with zero held/sold. Existing edits require the exact returned updatedAt revision and condition the PATCH on the row ID, revision and held/sold counts; the existing inventory_smart_dated_defaults trigger derives available and updated_at. An edit cannot reassign the departure to a different product or reduce capacity plus authorized overbooking below allocations. Date/time, variant code, inventory type and supplier reference are protected once allocated or referenced by a current or historical ALTEA inventory component. Deletion requires the same revision, no allocations and no references in altea_booking_components or altea_pnr_history. Use stop-sale instead. Empty PATCH/DELETE/POST responses are errors, not success. The editor disables held/sold inputs and allocated-row deletion. Existing external imports with nonzero counts are preserved; manual adjustments need an explicit reconciliation workflow rather than editing sold counters.

Read-only database verification confirmed the existing trigger, non-null revision column and service-role-only transactional ALTEA add/release procedures. No DDL, data writes or sales activation. This protects the active editor path; it does not turn the general master/children save into a transaction or add a customer cart-hold ledger. Historical references not recorded by the existing ALTEA procedures cannot be inferred. Deploy the matching inventory.js and built Inventory Control source together; older editors without revisions fail closed. Regression fixtures exercise stale writes, capacity reductions and referenced deletion.


## 2026-12-09 — Published transfer dated-capacity readiness

Control Center and Publishing & Quality Control identify published, active, customer-visible SKANDI transfer products with booking enabled and no qualifying future dated one-way capacity. The independent canonical transfer query is not constrained by the existing general quality sample. Future service dates are checked from the current UTC date; the screen distinguishes no dated rows from rows without open status, capacity, valid time, positive dated price and one-way per-person pricing. These checks do not establish actual trip suitability, cutoff, staffing, currency conversion or reservation authority. Review opens Dated Capacity & Pricing with the selected transfer. Nothing is auto-created or put on sale. The global Inventory Audit also restores its unscoped read; the hotel-specific audit retains its record filter. Existing dispatcher and receiver remain unchanged. Synchronize inventory.js and the built Inventory Control embed. No live data or schema changes. Customer purchase is not enabled: customerBooking.js still rejects transfer selection; verified inventory has no future dated rows for any published transfer. Capacity holds, price binding, payment/fulfillment and cancellation integration must be implemented and tested before sale.


## 2026-12-09 — P2/P3 continuation: transfer discovery and source correction

Published SKANDI transfers now feed the Travel Info airport and hotel guides through `publicContentInventoryProjection.js`. See Travel Info INFO / LOG for exact visibility, geography and booking-qualification controls. No automatic publication or availability changes. Database inspection confirms the existing source values SKANDI and SKANDI_OWN_TRANSFER_SERVICE; the latter was missing from saved-proposal eligibility. Both the authenticated departure staging core and staff UI now recognize that source only with the existing explicit SKANDI_OWN_BUS staffing requirement. The inbound-only, per-person-one-way price, capacity, currency, meeting-point, schedule and STOP_SALE guards remain in place. Roundtrip products are not converted into one-way departures. No live departure generated. Regression fixtures cover source acceptance and contracted-operator rejection. The earlier P2/P3 limitations remain except for this Travel Info projection; bulk operations, customer booking integration, atomic saves and commercial enforcement remain outstanding.


## 2026-12-09 — P2/P3 operational readiness and reconciliation

Active source: the existing Inventory Control HTML/CSS/JS triplet, existing component and controller. Built on merged PR #170; its remaining transactional persistence and real customer-renderer preview limitations remain.

- **Property Director:** occupancy simulator distinguishes explicitly recorded combinations, exceeded limits, unknown facts and maxima-only review. Distribution inspector uses the existing physical room, selling configuration, property channel, mapping and rate registry; a configured plan does not guarantee dated validity, actual room inventory, a provider quote or booking.
- **Transfer coverage:** authenticated staff inspection on airport and hotel records reads saved canonical inventory. Hotel results require airport plus the existing ALTEA area/destination relationship; airport results show linked records and discrepancies. Draft/hidden and request-only services are identified without advertising them to customers. No copied pickup instructions, new geographical zone registry, dated availability claim or public website/booking change. Choose the arrival airport explicitly when necessary.
- **Translation coverage:** editorial source/target snapshots under existing localized content `content.translationReviewSource` distinguish missing, changed, edited, current and untracked fields. Staff explicitly confirm reviewed text; this is not server-owned factual attestation. Selective generation fills missing or source-changed fields, confirms replacement of existing text and leaves untracked/manual-only edits alone. The existing translation review gate remains. Existing values are not silently regenerated. Snapshots are editorial content, not secrets.
- **Media placement inspection:** intended role, assigned asset, dimensions (when known), alt text, reuse and sample wide/portrait crop. Actual renderer-specific placement, usage rights, asset licensing and file quality require separate inspection. No new image uploads or changes to media ownership.
- **Supplier Directory → Bulk reconciliation:** choose up to eight existing Duffel-linked records, preview each via the existing authenticated review action, explicitly approve individual proposals, then apply each using its revision token. Individual outcomes are reported; each successful refresh uses the existing audit path. A batch is not atomic. Supplier refresh retains manual string addresses, preserves no-catalog state, and applies the existing record revision check even for provider refresh. No new supplier connections, imports, commercial terms or live rate changes.
- **Commercial proposal staging:** Dated Capacity & Pricing can create a new stopped departure from saved proposals for an explicitly SKANDI-operated inbound transfer using the existing per-person-one-way contract, confirmed vehicle capacity, settlement currency and meeting point. The same saved date/weekday/price/cost and cutoff checks as own-tour proposals apply. Existing departures are not overwritten; no automatic sale, allocation, dispatch or staffing alert is triggered. The existing best-effort duplicate check is not a database uniqueness guarantee.

Publish the matching Inventory Control embed and Wix backend modules `inventory.js`, `inventory.web.js` and `inventoryRuleDraft.js` together after CI. Existing component/receiver and dispatcher forwarding are unchanged. No database migration, data population or live provider update is part of this release. In authenticated staging test room occupancy, unmapped rates, transfer matching and mismatch states, localization round-trip in master and reference records, protected media, stale/failed supplier proposals, and STOP_SALE transfer creation. Confirm actual live website/booking behavior separately.

**Remaining scope:** Full live distribution and supplier rate validation, public transfer projection throughout the customer journey, media licensing/placement coverage, bulk import/link/translation/classification operations, operational staffing and alerts, automatic commercial-rule enforcement in booking and finance, and atomic saves still require verified downstream contracts and separately authorized implementation. No sales or tax rules have been activated by this release.


## 2026-12-09 — P0/P1 save, verification and Control Center (feature branch)

The active source remains `altea-embeds/inventory-control/skandi-inventory-control.{html,css,js}`, on the existing Inventory Control route and `#inventoryControlEmbed`. The historical embedded HTML below is not a runtime source. No receiver replacement is required.

- Save changes retains the selected non-public status; selecting a new PUBLISHED status requires the explicit Review & publish workflow. The existing public-record policy remains: corrections to already published records do not automatically withdraw them. Validate publication calls the authenticated, non-mutating `INVENTORY_V9_VALIDATE_BUNDLE` action; Review & publish repeats validation and requests confirmation. Save still reruns server validation. Preflight checks do not guarantee subsequent child writes, asset availability or commercial release. The operation does not turn on booking availability.
- Hotel tier/catalog discrepancies are visible; the operator can use the legacy property tier or the current catalog tier. A catalog tier takes precedence when present. No automatic mass publication, new searchable placements, or approval of missing data. An explicitly removed catalog placement clears its legacy tier; omitted catalog data preserves existing placement.
- The server compares the opened record revision against the current one and conditions primary updates on the snapshot revision. Pre-write validation and optimistic conflicts do not trigger restoration. The existing multi-write and compensating-restore implementation remains in place: it is **not** an atomic transaction. Concurrent changes after the primary write and child-only external changes remain risks.
- Readiness summary, Control Center findings and direct issue navigation reuse the existing canonical record contracts. Publication evidence is still a server-authored staff attestation bound to exact normalized values. Inline evidence links are provided for hotel identity, address, geographic parent, star rating and check-in/out, and general identity fields. Other fields remain in the existing evidence editor.
- Hotel audit history requests only the selected entity. Related inventory supports opening direct dependencies with a discard confirmation. It is not a complete downstream booking impact graph.
- Staff draft preview switches language, shows selected editorial copy and media and SEO, and links to a saved public SKANDI URL when eligible. It is a simplified content inspection, not the real customer renderer or a booking/market/currency simulation. Asset usage registration failures are reported as partial success.

**Deployment:** Build the source triplet through the existing builder. Publish `src/backend/SKANDI_CORE/inventory.js` and `src/backend/SKANDI_CORE/inventory.web.js` together before exposing the new preflight UI. Existing page controller forwards all INVENTORY_ actions; no new component, page or permissions are needed. No database migration is activated by these changes. Verify an authenticated hotel draft save, missing-evidence publication rejection with no writes, a verified publication, legacy-tier reconciliation, catalog removal, a stale-edit conflict, unchanged supplier media and the record-specific audit. Verify actual live publication separately.

**Still required for full P0/P1:** transactional bundle persistence (including child geography moves and audit), comprehensive field-adjacent verification, full downstream impact analysis and actual customer-renderer preview. See the transactional design requirements in the associated pull request. Do not label preflight or optimistic guards as transactional persistence.


## 2026-12-08 — Airport operating airlines by terminal

Airports → Details → Terminals & check-in now contains an operating-airline assignment module. Assign existing airline record IDs to each uniquely identified terminal, search by name/IATA code, and remove individual links. Multiple terminals may reference the same carrier. The canonical list is `travel_info_airports.inventory_details.terminalAirlineAssignments`, shaped as `[{terminalCode,airlineIds}]`. Legacy `terminalsJson` and descriptive text are untouched by assignment-only edits. The authenticated airport save validates unique terminal identifiers, distinct airline IDs, and active airline references for new links; missing or archived previously assigned airlines may be removed or retained for review, but are not projected publicly. A linked terminal rename/deletion requires staff to clear or restore its assignments. No second airline content model, automatic carrier inference, schema migration, RLS change or inventory data population. Use existing Verification evidence for source review. Public display is owned by Travel Info's canonical projection. 


## 2026-12-07 — Rate plans, field evidence and dated proposal promotion (seventh implementation batch)

Sixth-batch manufacturer migration and UI passed GitHub Actions. The shared field evidence registry is server-owned: staff select allowlisted field paths in the existing Verification evidence form, provide a source and scope, and the authenticated save stamps the server time and actor. SHA-256 digests bind each attestation to the canonical saved field value; ordinary changes make evidence stale, and client-supplied attestation entries cannot replace stored evidence. Existing public records remain editable and are not automatically hidden. New public publication/re-publication of sellable records requires current verified identity and category facts; the required groups are supplied by the server to the editor. This is a staff attestation gate, not an external-source crawler or a mandatory gate for airline/airport reference publication.

Property Director uses a linked private commercial.hotelRatePlans registry, with unique code, linked selling configuration and physical room, optional distribution channel and canonical room/rate mapping, board, flexibility, validity, stay limits and optional price proposal. Existing provider quote and negotiated-rate contracts are unchanged; a registry-active plan is not automatically bookable. Changed distribution links cannot create orphan physical rooms, selling configurations or channels. Untouched legacy invalid mappings remain editable for unrelated changes.

Dated Inventory can create one new STOP_SALE departure from saved schedule and pricing proposals for explicitly SKANDI-guided tours. The server reloads stored proposals, checks ownership, active REVIEW/PUBLISHED status, local date and weekday, validity, capacity, timezone, explicit cost and all-market/all-passenger per-person pricing. The staff member confirms creation; existing rows are never overwritten by this feature. A separate review/release action is needed before the row can be sold through the existing dated-inventory contract. The duplicate-date/time lookup is best-effort because the live schema does not enforce a unique departure key; the new row remains stopped for review. Minimum participants are retained as informational proposal metadata; this feature does not guarantee their enforcement by ALTEA. Market-specific pricing, taxes, commission and refund drafts are not activated as binding calculations. Online tours checkout remains not configured.

Read-only live database review confirmed existing OPS transport v2 staff and approval tables, missing driver two-hour alert and missing host approval scan, active per-minute cron, and latest successful execution. Reuse OPS as the operational authority; no duplicate alerts scheduler or staff assignments were introduced. Email delivery is not implied by operational alert creation. No additional Supabase writes or permission changes. Tests added for field attestation provenance/staleness, new public publication gates, hotel rates/links and stopped tour proposal promotion. Current batch must pass CI before merging or Wix publication.


## 2026-12-07 — Aircraft manufacturer reference (sixth implementation batch)

Supersedes the fifth-batch name-only manufacturer selection. User explicitly authorized the live Supabase manufacturer ID migration. Migration `20261207211714_aircraft_manufacturer_reference.sql` was applied and the exact recorded SQL committed to this branch. `travel_info_aircraft.manufacturer_id` is a nullable UUID FK to `inventory_master_entities.id`, with a supporting index and restricted deletion. The six manufacturer references were initialized from the existing aircraft manufacturer labels, with category AIRCRAFT, REVIEW status and customer visibility disabled. All 138 existing aircraft rows were matched uniquely by exact normalized name; no unknown manufacturer was guessed. Existing manufacturer text remains the compatibility display value; the database automatically matches unique active names for legacy imports, validates category/ID, prevents incompatible reclassification while referenced, and synchronizes linked aircraft names on manufacturer rename. Trigger functions run with invoker rights; no existing RLS policies or table grants were broadened.

Aircraft Studio now uses permanent manufacturer IDs, lightweight manufacturer classification in the staff bootstrap, a linked selection and read-only derived name. Unknown legacy values may remain unlinked. The manufacturer editor lists its linked aircraft via the existing authenticated record lookup. Existing airline-specific configuration keys, seat totals, walkaround, supplier authority and aircraft data are preserved. Regression tests cover valid/wrong/archived references, legacy name fallback, migration contracts and existing airline-code authority.

Live SQL verification: 138/138 linked; zero mismatched manufacturer names; zero incompatible categories; FK validated; both triggers enabled; no public manufacturer entries. A rollback-only test verified rename propagation and rejection of wrong-category links and reclassification. Existing anonymous/authenticated aircraft table access was not expanded. Fifth batch build and regression checks passed; current batch requires its own GitHub CI. No Wix publication yet. Outstanding broader work: rate plan integration, approved live commercial/operational activation, field-level verification and publication gates.


## 2026-12-07 — Category and field upgrade, fifth implementation batch (review branch)

Property Director supports explicit infant maxima and optional permitted adult/child/infant combinations per physical room, with independent total-capacity limits. The backend rejects invalid or duplicate combinations and checks them again if room capacity changes. Infants count toward the explicitly entered total for these combinations; supplier occupancy rules and actual offers remain authoritative. Room type selection preserves existing nonstandard values. No existing room is bulk-modified.

Car rental records expose a vehicle-model relationship, and own SKANDI transfer records may inherit a missing vehicle type from the linked active model. Service-specific capacity, luggage, accessibility and provider-guaranteed make/model are never inferred. Aircraft Studio offers a manufacturer reference selector that loads the classified record on demand, retaining the existing manufacturer text field and manual entry. The live aircraft table has no manufacturer ID column, so this selector is deliberately a name-based reference, not a permanent FK. A durable link and automatic propagation remain outstanding.

Staff ranking selects the latest active valid catalog entry by update date and ID, in line with the public view's precedence. ALTEA itinerary suggestions now use category-specific data completeness as a tie-breaker after airport/destination relevance and established catalog tier. No public tier priority or provider availability changes; no fabricated commercial or engagement scores. Added tests for room combinations, vehicle-reference defaults and current catalog precedence/completeness. No schema, permissions, records or Wix changes.

Fourth batch build and regression checks passed. Fifth batch requires its own CI. Outstanding: persistent aircraft manufacturer linkage; complete room/rate-plan and supplier integration; activation of commercial and schedule planning rules through verified booking/finance/staffing contracts; mandatory publication gates and field-level verification. No production deployment has occurred.


## 2026-12-07 — Category and field upgrade, fourth implementation batch (review branch)

Airline fare families support stable, staff-assigned codes in the existing array-format ticketTypesJson records. Baggage records may link to those codes; linked names are derived at save, missing links and duplicate codes are rejected. Existing nested and narrative fare structures remain intact; no unverified bulk conversion or marketing-name matching is performed. Structured baggage allowance authoring supports not included, unknown, piece-based and total-weight models, per-piece limits, numeric dimensions and exception notes. The existing legacy passenger-facing baggage strings are derived only when staff opt in to numeric authoring; existing unstructured guidance and other fare content are preserved. The provider offer and operating-carrier ticket rules remain authoritative for bookings. Boarding rows can be reordered with explicit sequential order.

Airport guide editors now load legacy terminal, runway, transport, food, lost-and-found and reference arrays from the confirmed text[] columns when canonical details are absent. Edited arrays synchronize to the existing reader columns using their original SQL types; untouched arrays do not generate legacy-column writes. New terminal fields support arrival hall, meeting point and access instructions. Transfers may explicitly link the airport terminal identifier via the existing authenticated record lookup, with matching-airport and unique-terminal validation on save. Transfer-specific arrival hall/meeting instructions remain independently editable. Existing free-text terminal records remain valid. No airport timetable, flight operations, or booking authority is changed.

Live Supabase schema was inspected read-only: airline baggage/fare legacy columns are text; airport guide legacy lists are text[]; inventory_public_entities_v allowlists commercial fields (commercial.ruleDraft is excluded). No data, schema or permission writes were made. Added regression tests for text-array round trips, terminal selection, piece/weight baggage formatting, and fare code synchronization. Complex legacy fare-family object conversion, terminal-to-airline assignment, full fare benefits, vehicle/manufacturer integration, advanced rate-plan/occupancy integration, activation of commercial/operating rules, category-specific ranking and mandatory publication gates remain outstanding. Staff review and current CI verification are required before deployment.


## 2026-12-07 — Category and field upgrade, third implementation batch (review branch)

New shared commercial planning workspaces in Travel Inventory Pricing and Property Director Channels & rates support typed price proposals (market, passenger category, currency, price basis, effective dates, cost and selling amount), separate supplier/customer cancellation and no-show tiers, and percentage/fixed tax, commission and fee proposals. The existing flat commercial fields retain their current semantics. Indicative gross profit, markup and margin exclude adjustments; cancellation previews use the selected proposed rule and example amount. Backend validation rejects invalid numbers, duplicate codes/thresholds, missing zero-hour tiers, inverted dates and inconsistent charge schedules. The server validates changed drafts through the existing authenticated bundle save.

New operating rule planning workspaces support repeatable local-time schedule templates, weekday selection, IANA timezone, effective dates, participant limits and booking cutoff. Transfer staffing proposals enforce the approved SKANDI own-bus requirements: mandatory driver, recommended or required host, 120-minute missing-driver escalation and OPS host-absence acknowledgement. No operational shifts or escalation messages are generated by these templates.

These structures are explicitly stored in existing commercial.ruleDraft and operations.ruleDraft JSONB sections, not provider-controlled data. The current booking and reservation contracts use flat prices and inventory_dated_inventory, and existing public projections and cancellation terms are unchanged. The proposal editor is not a live pricing/tax/refund engine, a dated-inventory generator, or a staffing scheduler. Downstream activation requires separate reviewed contracts and tests. No Supabase schema, data, grants, routes, receivers or Wix publication changes. Added independent validation tests for price, cancellation, adjustments, schedules and own-bus staffing.


## 2026-12-07 — Category and field upgrade, second implementation batch (review branch)

Parent corporate groups can link to other corporate groups. Company and brand ownership relationships can record percentage and effective-date evidence. The backend rejects invalid percentages, impossible dates, new duplicate targets and circular corporate-parent chains. Date metadata is evidence, not a temporal ownership engine; expired current relationships must be updated. The current relational bundle save is not a serializable database transaction, so concurrent corporate changes have not been tested for race conditions. Existing geographic single-parent validation remains. Packages/ancillaries can link multiple distinct components of the same permitted type and airports multiple airlines. These relationships alone do not activate new booking, pricing, transfer or operational logic.

Aircraft & Cabin Studio now calculates the cabin summary when every active cabin has a named, non-negative integer seat count and the sum matches the separately verified aircraft total. Unknown counts are not treated as verified zeroes. Unreconciled aircraft retain the saved configuration; the staff and public read projections use the same reconciliation helper, and a reconciled configuration is persisted when the aircraft record is saved. No aircraft total, source fleet record or booking inventory is automatically overwritten.

The previously disabled property verification form is replaced by shared evidence authoring in Property Director Audit and Travel Inventory Review & SEO. Staff select the evidence source, specify checked information and provide a reference. The existing authenticated SAVE_BUNDLE action records the attestation in publication.verification and existing inventory audit event, stamping the server time and authenticated staff ID; ordinary edits cannot replace these with client-supplied values. A record-level staff attestation is not external data validation, a per-field evidence ledger, or a new mandatory publication gate. Catalog validity dates and property market/merchandising controls use the existing catalog record.

Added regression tests covering ownership/date validation, corporate cycles, repeatable product links, cabin reconciliation and verification provenance. No live data, schema, permission, route, receiver or workflow edits. Review branch only until current build/tests and remaining work are evaluated. Remaining scope includes shared registries, normalized fare families and baggage/terminal rules, manufacturer/model and property rate/room integration, complete commercial and cancellation logic, scheduling and staffing escalation, category-specific ranking and publication gates; no booking integration is implied by a new editor field.


## 2026-12-07 — Category and field upgrade, first implementation batch (review branch)

**Status:** implementation in progress; do not treat as the completed category/field programme or a live deployment. The active split source remains the authority. This batch adds HOTEL_GROUP, CORPORATE_GROUP, MANUFACTURER, VEHICLE_MODEL, PORT_TERMINAL, POINT_OF_INTEREST, CRUISE_LINE and RAIL_OPERATOR as staff reference families in the existing master editor, canonical backend and relationship validator. The group and category filters are organized by business function; existing types, codes, IDs, legacy geography and provider identifiers are preserved. The new reference records use the existing master table, relations, localized content, media and authenticated dispatcher. They are not yet customer pages or bookable inventory, and server validation rejects customer catalog placement and clears customer/featured flags. Public POI projection and booking/operations integration require their own verified downstream changes.

The initial field batch expands supplier types, trading/legal identity, registered address, contract dates, settlement currency, department contacts and integration method; brand classification and positioning; geographic travel profiles; airline profile identifiers; rental classification; and vehicle, port and place reference specifications. Existing field names and provider-controlled data shapes remain intact. Hotel board plans have selectable standard labels with legacy/supplier values retained. Room maxima are independent; a total is no longer inferred from maximum adults plus maximum children. Empty new room values are not assumed to be verified facts. Numeric room validation applies only to changed values. Fixed-date package duration is calculated from valid calendar dates on the server and previewed read-only in the editor.

No Supabase schema, stored records, grants, Wix route, component ID, action names, receiver or workflow have been changed. The current canonical master table has text entity types and JSONB details; its view and triggers were inspected read-only. The GitHub builder and existing guarded Wix autopublish workflow remain unchanged. Added regression coverage for the new types, catalog visibility guard, supplier validation, room capacity and package dates. Live CRUD, permissions and downstream projections remain unverified.

**Remaining programme:** effective-dated corporate ownership and cycle validation; shared market/currency/timezone/tag registries; full contact/contract and pricing/cancellation models; fare/cabin/loyalty and baggage normalization with existing public projections; airport terminal and location models; manufacturer-to-aircraft/vehicle integrations and automatic cabin reconciliation; property room/rate/occupancy rule integration; transfer operations and staff escalation; tour/activity/ticket schedules and product applicability; package components and ancillary integration; category-specific ranking and verification/publishing gates. Preserve provider authority and all existing public contracts. No incomplete feature should be represented as implemented.


## 2026-12-04 Airline relationship projection

The SQL-only repair in [scripts/inventory-airline-relationship-projection.sql](../../scripts/inventory-airline-relationship-projection.sql) changes the AIRLINE branch of the canonical view to project active, typed relationships from `inventory_entity_relations`, including external airport and airline IDs. The public view exposes only published, active, customer-visible targets and strips internal visibility fields. Existing staff bundle reads and writes, provider data, grants, Wix controller and embed contracts are unchanged. No relationship copies are written into payloads. The airport branch is intentionally unchanged pending reconciliation of legacy-only LLA links; blank-type Norwegian relationship remains for staff review.

LIVE SUPABASE VERIFIED 2026-12-04: rolled-back test followed by application of the committed SQL, 34 canonical relationships across 21 airlines, 26 publicly eligible relationships, zero public visibility violations, unchanged service-only access, LLA legacy array preserved. SAS, AY, TG and PG checked individually; Finland is not public because its country record is not published. No Wix code publication required. Live rendering unverified.


## 2026-11-30 Shared inventory workflow

Use **Find inventory** on the dashboard to open a master record, property, or aircraft by name, code, or supplier reference where available. **Needs attention** runs the same checks as **Publishing & QA**. Review links open the property media, travel record media, aircraft cabins, or aircraft walkaround editor. Use the workspace header to return to the dashboard or the report.

In **Supplier & Distribution**, **Review refresh** compares the saved supplier snapshot and current supplier fields before you apply the refresh. It also lists Inventory fields that the existing supplier rules would fill. If the supplier or record changed since review, run the preview again.

In **Travel Inventory** and **Property Director**, use **Fill missing** to draft translations from the English source while keeping existing text. **Regenerate** can replace existing eligible fields after confirmation. Review the generated language before saving.

## 2026-11-30 Hotel room photos

In **Rooms & occupancy**, add or select a selling configuration and set its **Physical Link**. In **Content & media**, open an image's **Edit asset** panel, choose that selling configuration in **Room link**, and save the property. Multiple images can use the same configuration. Room Link choices track the selling configurations, and Physical Link choices track physical room inventory. Missing or older selections stay visible for review. Existing selling links survive physical room code edits.

## 2026-11-28 Geography, companies and entry assets

Use Explore parent for the closest place. For a new intermediate level, review the selected direct children and save the assignment. Existing exact place labels are suggested for that parent. The SQL migration preserves UUIDs and public IDs, and the move of selected children is atomic. Publish a new parent before moving children already visible to customers.

Record the contracted seller as Supplier, the customer-facing identity as Brand and corporate airline ownership as Airline group. Use Public airline listing to pair operating codes for display. The paired option uses each airline’s existing logo and thumbnail in Side by side mode, or accepts separate combined assets under Media in Combined mode. Each operating code keeps its own policy and inventory.

Media groups the current entry’s assets by placement and file type. Add files and public HTTPS URLs in a batch through the Asset Library, then save the record. The source host must allow the browser to download the link. Names include the entity, placement, descriptive filename and a content hash. Supplier assets retain their source. Search and sharing metadata use the canonical public route and linked media, with editable copy. The property editor uses the same entry media controls.


### Logo and thumbnail selections — 2026-11-27

- In **Media**, use **Logo** for the full airline or airport mark and **Thumbnail** for the compact mark. Inventory products and **Property Director → Content & media** use **Card thumbnail**. Choose a public Asset Library image or upload one from that placement, then save the record.
- An attached manual image takes priority over the supplied one for its placement. A manual logo also appears in compact branding when the record has no manual thumbnail. **Use default** clears the custom link and restores the supplied image. The file remains in Asset Library.
- Supplier imports and refreshes retain their original images as read-only attachments. The reference-media migration makes the airline refresh update only its supplier rows and preserves the active manual selection. The same saved roles feed the Travel Info directory, flight boards, flight search, and inventory cards.
- Apply the reference-media migration before publishing the Wix code. The existing receivers pick up the GitHub builds. Verify a logo save, supplier refresh, thumbnail selection, and reset on an authorized test record.

### Travel Info authoring and inventory workspace — 2026-11-27

- Use **Travel Inventory** to choose a record type. **Record & access** holds identity, status and visibility. **Page content**, **Media**, **Related inventory**, **Pricing**, **Operations**, **Catalog placement** and **Review & SEO** hold their respective fields.
- **Airport guide** uses **Terminals & check-in**, **Getting there** and **Airport services**, matching Travel Info. **Location & contacts** and **Reference data** hold airport identity and source information. The flight board uses the existing provider response.
- Use **Property Director → Stay & location** for hotel stay times and address. Use **Product details → Pickup & drop-off** for transfers, **When & where** for tours and activities, and **Venue & entry** for tickets. Use **Additional saved fields** to review older record fields outside the standard form. Optional yes/no fields offer a **Not set** choice.
- Edits use the existing authenticated record bundle. Travel Info reads published customer-visible records through `publicContentInventoryProjection.js`. Verify an airport edit and a product edit in authenticated Wix Preview.

2026-11-13 — The active source adds sequential bulk file and directory uploads, preserving relative folder paths in Asset Library metadata and reporting each success, duplicate, review and failure. Empty folders cannot be selected by browser directory uploads; existing hash deduplication and file limits still apply. Rename/move edits library metadata only and retains physical object paths and existing URLs; writes require the existing Asset Library authorization and a matching update timestamp. The legacy full HTML further below is historical and superseded by the active triplet. Asset list pagination now loads beyond the first 1,000 entries. Source and automated verification only; authenticated upload and edits require live verification.

2026-11-12 — Hierarchy work: added Region/State and Area labels, typed related-record dropdowns and inbound references, with separate chain and booking-supplier slots. Existing mismatched relationships are retained for review. Collection levels are Select, Signature and Excelsior; Partner is limited to suppliers and airlines. Backend and published embed must be deployed together; live Wix verification is required.

## 2026-11-11 — Mobile inventory workspace

The active source adds a compact sections drawer, scroll reset and responsive labeled cards for the existing inventory and property tables. All mutations and inventory data continue through the existing controller and canonical backend. Authenticated live verification remains required.


> Current document: `altea-embeds/inventory-control/README.md`. Original reference: `HTML_REF/altea/Inventory Control.md`.


- SOURCE FILE: `/HTML_REF/altea/Inventory Control.md`
- DISPLAY / PAGE NAME: Inventory Control
- SYSTEM AREA: ALTEA
- WIX PAGE FILE: `/src/pages/Inventory Control.jsdik.js`
- WIX ROUTE / SLUG: `/riaintra/success-factors/altea/inventory-control`
- WIX HTML ELEMENT: `#inventoryControlEmbed`
- CURRENT STATUS: V12 PROPERTY DIRECTOR LOCALIZATION INTEGRATION — REQUIRES LIVE TEST
- SOURCE-OF-TRUTH STATUS: AUTHORITATIVE intended V12 embed payload supplied for this repair.
- CANONICAL WEB FACADE: `/src/backend/SKANDI_CORE/inventory.web.js`
- CANONICAL CORE: `/src/backend/SKANDI_CORE/inventory.js` (existing persistence); `/src/backend/SKANDI_CORE/inventoryHotelLocalization.js` (property-only machine-translation adapter)
- SHARED DATABASE TRANSPORT: `/src/backend/SKANDI_CORE/supabaseServer.js`
- DATA AUTHORITY: Duffel provider facts -> Inventory Control / Supabase canonical record -> downstream page/core consumers. No embed is permitted to maintain an independent editable copy of shared airline, airport, hotel or destination reference facts.
- CANONICAL DETAIL STORAGE: `travel_info_airlines.inventory_details`, `travel_info_airports.inventory_details`, and `inventory_master_entities.details`; identity/lifecycle/query fields remain normal table columns. Legacy Travel Info columns are compatibility projections only after the supplied migration.
- CANONICAL MASTER LIBRARIES: HOTEL, TRANSFER, GUIDED_TOUR, ACTIVITY and PARTNER_TICKET downstream Travel Info content is projected from `inventory_public_entities_v`; legacy `travel_info_hotels/transfers/tours/activities/tickets` are not downstream authorities after this repair.
- PROVIDER SNAPSHOT: the provider evidence remains under `payload.duffel` (`normalized` + `raw`). The migration promotes the normalized provider-owned subset into the canonical Inventory detail object and retains a read-only `inventory_details.duffel` / `details.duffel` copy for audit/context; SKANDI enrichment remains editable only in Inventory Control.
- AUTHORIZATION: unchanged from current V12 page/facade/core boundaries. No frontend role or provider secret becomes authoritative.
- MESSAGE CONTRACTS / ELEMENT IDS: existing contracts and `#inventoryControlEmbed` unchanged; Property Director adds `INVENTORY_V9_TRANSLATE_HOTEL_CONTENT` -> `INVENTORY_V9_HOTEL_TRANSLATION` through the canonical inventory dispatcher.
- LAST VERIFIED: 2026-10-20 (Property Director source, backend contracts and local tests; live publication/translation unverified); previous source review 2026-10-19 — GitHub `skanditravels/SKANDI-TRAVELS`, branch `main`, Inventory HTML_REF, Wix page controller and canonical facade/core read in source. Amadeus design and V12 uploaded HTML compared; local static syntax checked. Wix runtime not executed.

## CHANGE LOG

- 2026-11-07 — Authorized Supabase reconciliation: aligned the English SEO values for ten reviewed records and aligned the customer-facing tier with the catalog for six reviewed records. The original values are retained in `master_inventory_audit` under `INVENTORY_RECONCILIATION_20261107`. The database intentionally clears legacy merchandising fields on master records; the catalog remains the owner. Fixed the airline media trigger search path and verified the trigger with a rolled-back update. Future master saves now mirror recognized SKANDI Collection tiers from the catalog into customer-facing details, without writing the intentionally cleared legacy columns. The Wix save path and new image upload still require authenticated live verification; bundle writes are not a single database transaction.

- 2026-11-07 — Supabase integrity follow-up: audited current inventory records, storage objects and bucket visibility read-only. Structured localized list values are preserved by the server when saved. Media updates must belong to the selected record, and new replacements must use an active public Asset Library image. A failed compensating restore is reported as unconfirmed rather than recorded as a successful rollback. Existing tier aliases are displayed without blanking the selection. No existing Supabase rows or schema were changed; live save/upload and reconciliation of conflicting pre-existing tier and SEO values remain unverified. Bundle persistence still uses multiple requests and is not a database transaction.

- 2026-11-07 — Inventory field and media repair: facility names are matched across existing formats; hotel tier and English SEO edits synchronize their existing representations; room descriptions, policies and board options are editable; structured values are presented as fields rather than JSON; and public image selection uses existing Asset Library records and visibility rules. Upload hashing is tied to the selected file. Existing legacy URL assets are preserved. Published Inventory projects expanded hotel information to Travel Info and hotel detail pages. No schema, stored records, authorization boundaries or message contracts changed. Source and automated checks only; live save and upload require verification after publication.

- 2026-10-20 — Property Director geography-only enhancement: replaced the inert location map rectangle in the existing Master & Geo tab with lazily loaded MapLibre GL JS and public OpenFreeMap map tiles. When coordinates exist, the map opens at the saved location; click or drag the map pin to update only `details.latitude` / `details.longitude` in the already-open HOTEL draft. Manual coordinate edits also reposition the pin. Coordinates are persisted only by the existing COMMIT WORKSPACE canonical HOTEL bundle save. Without coordinates, show the world map without inventing a hotel location. No address geocoding, changes to page controller, facade, backend, translation generation, database, or other Inventory Control modules. STATICALLY VERIFIED; REQUIRES LIVE TEST for published-site map asset and tile loading.
- 2026-10-20 — Property Director-only parity and multilingual-content repair: compared the complete user-supplied `ACRS_SKANDI_Poperty Manager.html` reference (five hotel modules, property directory, English-led localized content) with the preceding approved V12 embed. Modified only the Property Director workspace within the live Inventory Control HTML; all other modules, navigation, global header, Master Filter, protected hotel ownership, responsive shell, message names, and existing data flows are byte-identical to the previous approved embed. Kept the five hotel workspace sections and canonical `HOTEL` bundle editor; replaced `CLONE FROM EN` (copy-only, no translation) with a real server-side translation action, using the existing staff-session permission boundary and a documented site-native bulk machine-translation service. English drafts are built only from present canonical hotel facts, and localized text is returned to the Property Director editor for explicit review; publishing/persistence still uses `INVENTORY_V9_SAVE_BUNDLE` and `inventory_localized_content` through the existing canonical core. Added editable English source, titles, full descriptions, highlights, included/not-included items, important information and SEO fields; the localization action will never overwrite without user confirmation, never persist automatically, reject incomplete translations, and require staff review before save. No new database tables, alternate translation cache, direct embed API calls, other front-end page/controller changes, or fake content. The existing Audit Gate remains read-only because a separate verified verification-write contract is not available. Backend access to the site-native translation service and credit balance require live validation; language quality requires staff review. STATICALLY VERIFIED, REQUIRES LIVE TEST.
- **2026-10-20 — Inventory Control employee-facing wording and diagnostics:** Replaced third-party/platform names and overly technical screen copy with SKANDI TRAVELS / ALTEA / RIAINTRA and Supplier language. Channels keep their established stored IDs; supplier/partner names are rendered only as labels, and `SKANDI Partner` appears for a property with the stored `SKANDI_PARTNER` classification. Connection failures, rejected requests, raw diagnostic codes, and system identifiers are never written into employee notifications; the original technical details are emitted only to the browser diagnostic console with action/request correlation and without record payloads. Shortened the Supplier Directory and Property Director instructions. Navigation, HOTEL-only Property Director editing, backend integrations, data, contracts and imports remain unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication. Browser-console diagnostics are not a persistent help-desk incident registry.
- 2026-10-20 — Travel Inventory / Property Director ownership repair: renamed the Master Records navigation and panel to Travel Inventory. HOTEL is excluded from generic record browsing, creation, editing and archive actions. Selecting the HOTEL family routes staff to Property Director, including the dashboard hotel shortcut and hotel records opened after provider import/link. A successful hotel import refreshes canonical records before opening Property Director. The master filter retains HOTEL for Property Director; supplier discovery and negotiated-rate operations remain available. Property Director remains the only hotel master editor, includes the canonical property archive action, and refreshes the shared inventory bootstrap after confirmed saves or archives. No database models, API actions, authentication, backend logic or other product families changed. STATICALLY VERIFIED for embed source and bridge contracts; REQUIRES LIVE TEST after Wix HTML publication.
- 2026-10-14 — Add Record UX repair: Master Records `+ New Record` now opens a record-type chooser when Record Family is `All`, then opens the existing canonical RecordEditor with the selected real inventory type. Existing direct-create behavior for a preselected family and the separate Guided Tour / Activity create controls remain intact. No page-controller, facade, core, message-contract, authorization, schema or stored-data change. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing and publishing `#inventoryControlEmbed`.
- 2026-10-11 — Inventory UX repair: record editor and nested Asset Library dialogs now own their scroll surface and lock the background document while open; Master Records is paged at 100 rows with Previous/Next controls plus status, customer visibility, ALTEA visibility and sort dropdown filters; Asset Library browsing is paged at 100 assets and Folder/Subfolder/Category are dropdowns derived from the current indexed library and canonical category choices; Inventory/Asset Library image previews use contain scaling so the complete image remains visible instead of being cropped. Existing message contracts, page controller, facade, core writes, authorization and stored records are unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing and publishing `#inventoryControlEmbed`.
- 2026-10-11 — Aircraft cabin double-count repair: Aircraft & Cabin Studio now builds its displayed cabin set only from active cabin rows and collapses exact canonical/descriptive duplicates before calculating cabin count, cabin map proportions and cabin seat totals. Per-cabin seat values remain sourced from the canonical `travel_info_aircraft_cabins.seat_count` field returned by `INVENTORY_V9_GET_AIRCRAFT`; aircraft total seats remain sourced from `travel_info_aircraft.total_seats`. Existing message contracts, page controller, facade, core writes, authorization and stored records are unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing and publishing `#inventoryControlEmbed`.
- 2026-10-10 — Gray-window boot repair: removed one duplicate top-level object closure from the current V12 Inventory embed. The extra `};` caused the module script to fail parsing before React could mount, leaving the Wix HTML component blank/gray. Message names, element IDs, page-controller imports, backend actions, authorization, data contracts and existing features remain unchanged. Prepared against GitHub `main` HEAD `19d7059098c6f2e880e1a94ad8f6b11e00c9b115`. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing and publishing `#inventoryControlEmbed`.
- 2026-10-09 — Canonical Assets + Structured Fields repair: AIRLINE/AIRPORT media is edited only in Assets; URL assets can be added directly with immediate preview; Duffel logo lockup/symbol values are provider-owned and converge into media_assets on sync; duplicate logo/image keys are removed from inventory_details. Raw JSON editors for known AIRLINE/AIRPORT content are replaced by repeatable typed inputs while preserving JSONB storage. Prepared against GitHub main ea5188ebe7f9bd5b5f7175c4d4caf81a64673bd2 and live Supabase schema/data read-only. STATICALLY VERIFIED; REQUIRES LIVE TEST after migration + Wix publication.

- 2026-10-08 — One-true-source enforcement finalized: Duffel-linked provider identity/facts are read-only in Inventory Control and refresh through the provider workspace; provider technical snapshots are hidden from generic editable fields; compatibility columns are database-derived. Current GitHub `main` at `86deedb4705fae292851256726cd81e13669aa98` was inspected and preserved.
- 2026-10-08 — V12 one-true-source convergence prepared. Shared reference/master facts now have one editable Inventory/Supabase authority after provider import. Legacy Travel Info fields are derived compatibility projections, provider-key uniqueness is database-enforced, and current Duffel snapshots refresh provider-owned canonical facts without creating alternate data stores. The HTML design, IDs, message names, routes and permission boundaries are unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after SQL/Wix publication.

- 2026-10-19 — Amadeus-inspired dense enterprise presentation applied to Inventory Control using supplied design reference without changing pinned React 19 imports, bridge events or backend action names. Added one memory-scoped Master Filter in the global header, reused as the Master Records record-family selector, and contextualized Overview/Provider views; scope selection remains through internal menu navigation and resets when the embed/window closes. Added Property Director menu for real canonical HOTEL records using the existing RecordEditor and inventory facade (no sample data, new database or backend actions). Earlier package did not match the Property Director reference or include its five-module workspace; superseded by the correction below. STATICALLY VERIFIED; REQUIRES LIVE TEST on Wix after embed publication.

- 2026-10-19 — CORRECTION: inspected the newly supplied complete 820-line Property Director reference. Replaced Inventory Control's prior approximate shell with the exact Property Director global header, typography, 220px sidebar, body placement, table/control dimensions, and five-tab Hotel workspace design. The sole header Context dropdown becomes the session-lived Master Filter. Property Directory and full five modules (Master & Geo, Inventory Models, Channel Matrix, Content & Media, Audit Gate) now use current canonical HOTEL bundles rather than mocked properties and fake success. Room definitions reuse HOTEL `details.rooms`; further property configuration stays inside its canonical details JSONB, with no new independent data store. Shared localized content/media use existing child resources and Asset Library. Audit is read-only from the existing audited backend; no unverified verification logging. The baseline page controller, backend facade, core, message contracts and element ID remain unchanged. STATICALLY VERIFIED locally; REQUIRES LIVE TEST in Wix, including user permissions, saved hotel properties and provider distribution support.


- 2026-11-05 — Builder repair: the linked primary ES-module sidecar is now emitted once as a module instead of also being inserted into a classic script. The attached Inventory Control module matches the current source; its UI, controller, facade and security boundaries remain unchanged. Local compilation and regression checks are required; Wix deployment and live data flows remain unverified.

## COMPLETE INTENDED HTML
{% raw %}
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>SKANDI Inventory Control</title>
<style>
/* AMADEUS / CRS ENTERPRISE STYLESHEET */
:root{
  --navy: #0A1C35;      /* Amadeus Deep Navy */
  --navy2: #051020;
  --cyan: #00A1E0;      /* Amadeus Light Blue Accent */
  --blue: #005EB8;      /* Amadeus Action Blue */
  --ink: #2C333A;
  --muted: #5E6973;
  --bg: #F0F2F5;        /* Enterprise Grey */
  --card: #FFFFFF;
  --line: #C7D0D9;
  --line2: #E1E6EB;
  --green: #008A00;
  --amber: #E28C05;
  --red: #D30000;
  --shadow: 0 2px 5px rgba(0,0,0,.04);
  --r: 2px;             /* Sharp corners */
  --rs: 2px;
  --font: Arial, Helvetica, sans-serif; /* High-density system font */
}
*{box-sizing:border-box}html,body,#root{min-height:100%;margin:0}
body{font:12px var(--font);background:var(--bg);color:var(--ink)}
button,input,select,textarea{font:inherit}button{cursor:pointer}

/* CRS LAYOUT */
.shell{display:grid;grid-template-columns:220px minmax(0,1fr);height:100vh;overflow:hidden;}

.sidebar{background:#1C2B3E;color:#fff;padding:12px 0;overflow-y:auto;border-right:1px solid #111B28;}
.group{font-size:10px;font-weight:bold;text-transform:uppercase;color:#859BB4;padding:12px 16px 6px;letter-spacing:0.05em;}
.navbtn{width:100%;border:0;background:transparent;color:#C1CEDB;text-align:left;padding:8px 16px;margin:1px 0;font-size:12px;transition:none;}
.navbtn:hover{background:#26384F;color:#fff;}
.navbtn.active{background:var(--blue);color:#fff;font-weight:bold;border-left:4px solid var(--cyan);padding-left:12px;}

.main{min-width:0;padding:16px;overflow-y:auto;}
.top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--line);}
.eyebrow{font-size:10px;font-weight:bold;text-transform:uppercase;color:var(--muted);letter-spacing:0.05em;}
h1{margin:4px 0 0;font-size:20px;font-weight:normal;color:var(--navy);}
.sub{color:var(--muted);max-width:820px;line-height:1.4;margin-top:4px;font-size:11px;}

/* ENTERPRISE COMPONENTS */
.toolbar{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.btn{border:1px solid var(--line);background:#f8f9fa;color:var(--ink);border-radius:var(--r);padding:6px 12px;font-weight:bold;min-height:28px;font-size:11px;text-transform:uppercase;}
.btn:hover{background:#e2e6ea;border-color:#b5c0cb;}
.btn.primary{background:var(--blue);border-color:var(--blue);color:#fff;}
.btn.primary:hover{background:#004D96;border-color:#004D96;}
.btn.cyan{background:var(--cyan);border-color:var(--cyan);color:#fff;}
.btn.danger{color:#fff;border-color:var(--red);background:var(--red);}
.btn.danger:hover{background:#B30000;}
.btn.small{padding:4px 8px;min-height:24px;font-size:10px;}
.btn[disabled]{opacity:0.5;cursor:not-allowed;}

.grid{display:grid;gap:12px}.stats{grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:0;border-top:3px solid var(--blue);box-shadow:var(--shadow);}
.stat{padding:12px;border-right:1px solid var(--line2);}.stat:last-child{border-right:none;}
.stat span{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;}
.stat strong{font-size:22px;color:var(--navy);display:block;margin-top:2px;}
.stat em{font-style:normal;font-size:10px;color:var(--muted)}

.panel{padding:16px;}
.paneltitle{font-size:14px;font-weight:bold;color:var(--navy);display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid var(--line2);}

.filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;background:#FAFAFB;padding:10px;border:1px solid var(--line2);}
.input,.select,.textarea{width:100%;border:1px solid #A1ABB3;background:#fff;border-radius:var(--r);padding:6px 8px;color:var(--ink);outline:none;font-size:12px;min-height:28px;}
.input:focus,.select:focus,.textarea:focus{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue);}
.textarea{min-height:80px;resize:vertical}
.field{display:grid;gap:4px;min-width:0}
.field label{font-size:11px;font-weight:bold;color:var(--navy);}
.field small{color:var(--muted);line-height:1.3;font-size:10px;}
.w180{width:180px}.w240{width:240px}.grow{flex:1;min-width:220px}

/* DENSE DATA GRIDS */
.tablewrap{overflow:auto;border:1px solid var(--line);border-radius:0;background:#fff;}
.table{width:100%;border-collapse:collapse;font-size:11px;}
.table th{position:sticky;top:0;background:#E1E6EB;color:var(--navy);text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);border-right:1px solid var(--line2);font-weight:bold;}
.table td{padding:8px 10px;border-bottom:1px solid var(--line2);border-right:1px solid var(--line2);white-space:nowrap;max-width:290px;overflow:hidden;text-overflow:ellipsis;}
.table tr:last-child td{border-bottom:0}.table tbody tr:nth-child(even){background:#F9FAFB;}.table tbody tr:hover{background:#EBF3FA;}
.clickrow{cursor:pointer}

/* BADGES */
.pill{display:inline-flex;align-items:center;padding:2px 6px;border-radius:2px;font-size:10px;font-weight:bold;text-transform:uppercase;border:1px solid transparent;}
.pill.PUBLISHED,.pill.OPEN{background:#E5F5E5;color:var(--green);border-color:#B3DDB3;}
.pill.REVIEW,.pill.DRAFT{background:#FFF4E5;color:var(--amber);border-color:#F5D1A3;}
.pill.ARCHIVED,.pill.SUSPENDED,.pill.BLACKOUT,.pill.STOP_SALE,.pill.SOLD_OUT{background:#FAEBEC;color:var(--red);border-color:#EBA1A4;}

.split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(320px,.85fr);gap:12px}
.notice{padding:10px 12px;border:1px solid #BCE0FD;background:#EBF5FF;color:#004D96;line-height:1.4;font-size:11px;}
.notice.warn{background:#FFF8E8;border-color:#EAD39B;color:#71541C;}
.notice.bad{background:#FAEBEC;border-color:#EBA1A4;color:var(--red);}
.empty{padding:30px 16px;text-align:center;color:var(--muted);font-style:italic;}

/* MODALS */
.modalback{position:fixed;inset:0;background:rgba(10,28,53,.7);z-index:100;display:grid;place-items:center;padding:20px;overflow:hidden;overscroll-behavior:contain}
.modal{background:#fff;border-radius:0;width:min(1160px,100%);height:min(900px,calc(100vh - 40px));max-height:calc(100vh - 40px);overflow:hidden;display:grid;grid-template-rows:auto minmax(0,1fr);box-shadow:0 10px 30px rgba(0,0,0,.5);border:1px solid var(--navy);}
.modal.wide{width:min(1450px,100%)}
.modalhead{padding:10px 16px;background:var(--navy);color:#fff;display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:3px solid var(--cyan);}
.modalhead h2{font-size:14px;margin:0;font-weight:bold;}
.modalbody{min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px;background:var(--bg);}

/* TABS */
.tabs{display:flex;gap:2px;overflow:visible;border-bottom:2px solid var(--line);margin-bottom:16px;}
.tab{white-space:nowrap;border:1px solid var(--line);border-bottom:none;border-radius:2px 2px 0 0;padding:8px 16px;background:#E1E6EB;color:var(--muted);font-weight:bold;font-size:11px;text-transform:uppercase;}
.tab:hover{background:#D1D9E0;}
.tab.active{background:var(--card);color:var(--blue);position:relative;top:2px;border-bottom:2px solid var(--card);}

.formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.formgrid.three{grid-template-columns:repeat(3,minmax(0,1fr))}.full{grid-column:1/-1}
.sectiontitle{font-size:12px;font-weight:bold;color:var(--navy);text-transform:uppercase;margin:4px 0 12px;border-bottom:1px solid var(--line2);padding-bottom:4px;}
.hr{height:1px;background:var(--line2);margin:16px 0}

.langtabs{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px}
.lang{border:1px solid var(--line);background:#fff;border-radius:2px;padding:4px 8px;font-weight:bold;font-size:11px;}
.lang.active{background:var(--navy);color:#fff;border-color:var(--navy);}

.mediaitem,.relitem,.childitem{border:1px solid var(--line);border-radius:0;padding:12px;margin-bottom:8px;background:#fff;}
.preview{width:100%;aspect-ratio:16/8;background:#F0F2F5;border:1px solid var(--line2);display:grid;place-items:center;color:var(--muted)}
.preview img{width:100%;height:100%;object-fit:contain;background:#fff;}

.asseturladd{display:grid;grid-template-columns:minmax(220px,1fr) 180px minmax(180px,.7fr) auto;gap:12px;align-items:end;padding:12px;border:1px solid var(--line);background:#FAFAFB;margin:10px 0 16px;}
.providersource{font-size:10px;color:var(--muted);font-weight:bold;}
.mediaitem.providerowned{border-color:var(--cyan);background:#F2FCFD;}
@media(max-width:780px){.asseturladd{grid-template-columns:1fr}}

.aircraftlayout{display:grid;grid-template-columns:330px minmax(0,1fr);gap:12px}.airlist{max-height:720px;overflow:auto}
.airrow{padding:10px;border:1px solid var(--line);border-radius:0;margin:6px 0;background:#fff;cursor:pointer}
.airrow.active{border-color:var(--blue);border-left:3px solid var(--blue);}
.airrow b{display:block}.airrow small{color:var(--muted)}

.cabinmap{display:flex;align-items:stretch;border:1px solid var(--line);overflow:hidden;min-height:80px;background:#fff;}
.cabinzone{min-width:54px;display:grid;place-items:center;text-align:center;border-right:1px solid var(--line2);padding:6px;background:#F9FAFB;}
.cabinzone:last-child{border-right:0;}
.cabinzone b{color:var(--navy);font-size:11px;display:block;}
.cabinzone small{color:var(--muted);font-size:10px}

.studioimg{position:relative;aspect-ratio:16/9;border:1px solid var(--line);background:#fff}.studioimg img{width:100%;height:100%;object-fit:contain;}
.hotspot{position:absolute;width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:var(--cyan);box-shadow:0 2px 5px rgba(0,0,0,.5);transform:translate(-50%,-50%);display:grid;place-items:center;font-size:10px;font-weight:bold;color:#fff;cursor:grab}
.hotspot.dragging{cursor:grabbing;transform:translate(-50%,-50%) scale(1.1)}
.hotlabel{position:absolute;transform:translate(-50%,12px);background:var(--navy);color:#fff;padding:2px 4px;font-size:9px;white-space:nowrap;pointer-events:none}

.kpirow{display:flex;gap:8px;flex-wrap:wrap}.kpi{border:1px solid var(--line);background:#fff;padding:8px 12px;font-size:11px;}
.kpi b{color:var(--blue);font-size:14px;}

.toast{position:fixed;right:20px;bottom:20px;background:var(--navy);color:#fff;border-left:4px solid var(--cyan);padding:12px 16px;box-shadow:0 4px 12px rgba(0,0,0,.15);z-index:300;max-width:min(480px,calc(100vw - 40px));font-size:12px;}
.toast.error{border-left-color:var(--red);}

.smartgroup{grid-column:1/-1;border:1px solid var(--line);background:#fff;padding:12px;margin-bottom:12px;}
.smartgroup>.smarttitle{font-size:11px;font-weight:bold;color:var(--navy);margin-bottom:10px;text-transform:uppercase;border-bottom:1px solid var(--line2);padding-bottom:4px;}
.smartlist{display:grid;gap:8px}.smartrow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}
.smartobject{border:1px solid var(--line2);background:#F9FAFB;padding:12px;margin-top:8px}
.smartempty{grid-column:1/-1;color:var(--muted);font-size:11px;padding:8px 0;font-style:italic;}

.positionbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
.positionreadout{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);padding:4px 8px;background:#fff;color:var(--navy);font-weight:bold;font-size:11px;}
.placementon{background:#EBF5FF;border-color:var(--blue);color:var(--blue);}
.studioimg.place{cursor:crosshair;box-shadow:inset 0 0 0 2px var(--cyan);}

.assetgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}
.assetcard{border:1px solid var(--line);background:#fff;display:grid;grid-template-rows:120px 1fr}
.assetthumb{background:#F0F2F5;display:grid;place-items:center;overflow:hidden;border-bottom:1px solid var(--line2);}.assetthumb img{width:100%;height:100%;object-fit:contain;}
.assettype{font-size:24px;color:var(--muted);font-weight:bold;}
.assetbody{padding:10px;display:grid;gap:6px;}
.assetname{font-weight:bold;color:var(--navy);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;}
.assetpath{font-size:10px;color:var(--muted);min-height:24px;word-break:break-all;}
.assetbadges,.assetactions{display:flex;gap:4px;flex-wrap:wrap}
.badge{display:inline-flex;padding:2px 4px;background:#E1E6EB;color:var(--muted);font-size:9px;font-weight:bold;text-transform:uppercase;}
.badge.dup{background:#FFF4E5;color:var(--amber);}
.badge.private{background:#F0E6FA;color:#6A00FF;}
.badge.public{background:#E5F5E5;color:var(--green);}

.assetcurrent{border:1px solid var(--line);background:#FAFAFB;padding:10px;display:grid;gap:8px;}.assetcurrent .preview{aspect-ratio:16/6;}
.uploadzone{border:2px dashed #A1ABB3;background:#FAFAFB;padding:16px;display:grid;gap:10px;text-align:center;}
.assetfilters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:12px}
.assetsection{border-top:1px solid var(--line);padding-top:16px;margin-top:16px}
.dupbox{border:1px solid var(--amber);background:#FFFDF5;padding:12px;margin:12px 0;}
.assetlibraryhero{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center}
.assetfolder{font-weight:bold;color:var(--navy);font-size:11px;}
.fileinput{display:block;width:100%;border:1px solid var(--line);background:#fff;padding:8px;font-size:11px;}

.pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0;background:#fff;padding:8px;border:1px solid var(--line);}
.pagerinfo{font-size:11px;color:var(--muted);font-weight:bold;}
.pagerbuttons{display:flex;gap:4px;}

/* Provider Workspace Matrix */
.providerhero{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:center;padding:16px;border:1px solid var(--line);border-top:3px solid var(--blue);background:#fff;margin-bottom:16px}
.providerhero h2{margin:0 0 4px;color:var(--navy);font-size:16px;font-weight:normal;}
.providerhero p{margin:0;color:var(--muted);font-size:11px;line-height:1.4}
.sourcebadge{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;background:var(--blue);color:#fff;font-size:10px;font-weight:bold;text-transform:uppercase;}
.providergrid{display:grid;grid-template-columns:minmax(250px,.8fr) minmax(0,1.2fr);gap:16px}
.providerresult{display:flex;gap:12px;align-items:center}
.providerlogo{width:40px;height:40px;border:1px solid var(--line);background:#F0F2F5;display:grid;place-items:center;flex:0 0 auto;}.providerlogo img{width:100%;height:100%;object-fit:contain;}.providerlogo b{font-size:11px;color:var(--muted);}
.matchtag{display:inline-flex;padding:2px 4px;font-size:9px;font-weight:bold;text-transform:uppercase;border:1px solid transparent;}
.matchtag.duffel{background:#EBF5FF;color:var(--blue);border-color:#BCE0FD;}
.matchtag.collection{background:#E5F5E5;color:var(--green);border-color:#B3DDB3;}
.matchtag.match{background:#FFF4E5;color:var(--amber);border-color:#F5D1A3;}
.matchtag.block{background:#FAEBEC;color:var(--red);border-color:#EBA1A4;}
.detailgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:1px;background:var(--line);border:1px solid var(--line);}
.detailcell{padding:10px;background:#fff;min-width:0}
.detailcell small{display:block;color:var(--muted);font-size:9px;text-transform:uppercase;font-weight:bold;margin-bottom:2px}
.detailcell div{font-size:11px;word-break:break-word}

.scopebox{border:1px solid var(--line);padding:12px;background:#FAFAFB}
.provideractions{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.selectedlist{display:flex;gap:4px;flex-wrap:wrap;margin-top:8px}
.selectedchip{display:inline-flex;align-items:center;gap:6px;padding:2px 6px;border:1px solid var(--line);background:#fff;font-size:10px;}
.selectedchip button{border:0;background:transparent;color:var(--red);cursor:pointer;font-weight:bold;padding:0;}

.loading{position:fixed;inset:0;background:rgba(10,28,53,.6);z-index:250;display:grid;place-items:center}
.loaderbox{background:#fff;border:1px solid var(--blue);border-top:4px solid var(--blue);padding:20px 30px;box-shadow:0 10px 30px rgba(0,0,0,.3);font-weight:bold;color:var(--navy);font-size:12px;text-transform:uppercase;letter-spacing:1px;}

/* V12 functional affordances preserved with the requested high-density surface. */
.brand{padding:4px 16px 15px;border-bottom:1px solid rgba(255,255,255,.13);margin-bottom:6px}
.brand b{font-size:16px;letter-spacing:.06em;color:#fff}
.brand small{display:block;color:#9cb2cc;margin-top:4px;font-size:10px}
.inlinehelp{font-size:10px;color:var(--muted);line-height:1.4}
.detailcell a{color:var(--blue);text-decoration:none}.detailcell a:hover{text-decoration:underline}
.sectiontitle{line-height:1.35}
.assetcard{min-width:0}.assetactions button{max-width:100%}
.assetpath{overflow-wrap:anywhere}
.preview img,.studioimg img,.assetthumb img{padding:5px}
.panel .stats{grid-template-columns:repeat(5,minmax(0,1fr))}
/* Persistent session-scoped control bar: React state, never browser storage. */
.master-toolbar{display:flex;gap:10px;align-items:end;flex-wrap:wrap;justify-content:flex-end}
.master-scope{display:grid;gap:4px;min-width:212px}
.master-scope label{font-size:10px;font-weight:bold;letter-spacing:.04em;color:var(--muted);text-transform:uppercase}
.master-scope select{border-left:3px solid var(--cyan);background:#fff;color:var(--navy);font-weight:bold;min-height:31px}
.scope-label{color:var(--muted);font-size:10px;line-height:1.4;margin:0 0 12px}
.scope-caption{color:var(--muted);font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.04em}
.property-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;justify-content:space-between}
.property-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}
.property-summary .card{padding:12px}
.property-summary span{display:block;font-size:10px;color:var(--muted);text-transform:uppercase}
.property-summary strong{display:block;margin-top:5px;font-size:19px;color:var(--navy)}
.scope-empty{padding:22px;background:#fff;border:1px solid var(--line);font-size:12px;color:var(--muted)}
@media(max-width:1100px){.stats,.panel .stats{grid-template-columns:repeat(3,minmax(0,1fr))}.split,.aircraftlayout,.providergrid{grid-template-columns:1fr}.airlist{max-height:260px}}
@media(max-width:900px){.providerhero{grid-template-columns:1fr}.provideractions{justify-content:flex-start}}
@media(max-width:760px){
  .shell{height:auto;min-height:100vh;overflow:visible;grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}
  .sidebar{position:relative;height:auto;min-height:48px;display:flex;gap:3px;overflow-x:auto;overflow-y:hidden;padding:6px}
  .brand,.group{display:none}.navbtn{width:auto;flex:0 0 auto;white-space:nowrap;padding:9px 10px;border-left:0!important}
  .navbtn.active{border-bottom:3px solid var(--cyan);padding:9px 10px 6px}
  .main{padding:10px;overflow:visible}.top{display:block}.toolbar,.master-toolbar{justify-content:flex-start;margin-top:10px}
  .master-toolbar{width:100%}.master-scope{min-width:min(100%,230px)}
  .stats,.panel .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .property-summary{grid-template-columns:repeat(2,minmax(0,1fr))}
  .formgrid,.formgrid.three{grid-template-columns:1fr}.full{grid-column:auto}
  .modalback{padding:0}.modal{height:100vh;max-height:100vh;width:100%;border:0}
  .assetfilters{grid-template-columns:1fr}.assetgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .asseturladd{grid-template-columns:1fr}.tabs{overflow-x:auto;overflow-y:hidden}
  .cabinmap{overflow-x:auto}.providergrid{grid-template-columns:1fr}
}
@media(max-width:430px){.stats,.panel .stats,.property-summary{grid-template-columns:1fr 1fr}.master-scope{flex:1}}

/* Exact CSS from the supplied Property Director reference; overrides earlier visual rules. */

/* AMADEUS / CRS ENTERPRISE STYLESHEET */
:root {
  --navy: #0A1C35;      
  --navy2: #051020;
  --cyan: #00A1E0;      
  --blue: #005EB8;      
  --ink: #2C333A;
  --muted: #5E6973;
  --bg: #F0F2F5;        
  --card: #FFFFFF;
  --line: #C7D0D9;
  --line2: #E1E6EB;
  --green: #008A00;
  --amber: #E28C05;
  --red: #D30000;
  --font: Arial, Helvetica, sans-serif; 
}
* { box-sizing: border-box; }
html, body, #root { min-height: 100%; margin: 0; }
body { font: 12px var(--font); background: var(--bg); color: var(--ink); }
button, input, select, textarea { font: inherit; }
button { cursor: pointer; }

/* GLOBAL SHELL */
.shell { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
.global-header { background: var(--navy); color: #fff; height: 44px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; font-size: 11px; flex-shrink: 0; }
.global-header select { background: #051020; color: #fff; border: 1px solid #334; padding: 4px 8px; border-radius: 2px; outline: none; font-size: 11px; }

.shell-body { display: flex; flex: 1; min-height: 0; }
.sidebar { width: 220px; background: #1C2B3E; color: #fff; padding: 12px 0; overflow-y: auto; border-right: 1px solid #111B28; flex-shrink: 0; }
.main { flex: 1; padding: 16px; overflow-y: auto; background: var(--bg); }

.group { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #859BB4; padding: 12px 16px 6px; letter-spacing: 0.05em; }
.navbtn { width: 100%; border: 0; background: transparent; color: #C1CEDB; text-align: left; padding: 8px 16px; margin: 1px 0; font-size: 12px; }
.navbtn:hover { background: #26384F; color: #fff; }
.navbtn.active { background: var(--blue); color: #fff; font-weight: bold; border-left: 4px solid var(--cyan); padding-left: 12px; }

/* TYPOGRAPHY & HEADER */
.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.eyebrow { font-size: 10px; font-weight: bold; text-transform: uppercase; color: var(--muted); letter-spacing: 0.05em; }
h1 { margin: 4px 0 0; font-size: 20px; font-weight: normal; color: var(--navy); }
.sub { color: var(--muted); line-height: 1.4; margin-top: 4px; font-size: 11px; }

/* ENTERPRISE COMPONENTS */
.toolbar { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; align-items: center; }
.btn { border: 1px solid var(--line); background: #f8f9fa; color: var(--ink); border-radius: 2px; padding: 6px 12px; font-weight: bold; min-height: 28px; font-size: 11px; text-transform: uppercase; }
.btn:hover { background: #e2e6ea; border-color: #b5c0cb; }
.btn.primary { background: var(--blue); border-color: var(--blue); color: #fff; }
.btn.primary:hover { background: #004D96; border-color: #004D96; }
.btn.cyan { background: var(--cyan); border-color: var(--cyan); color: #fff; }
.btn.danger { color: #fff; border-color: var(--red); background: var(--red); }
.btn.small { padding: 4px 8px; min-height: 24px; font-size: 10px; }
.btn[disabled] { opacity: 0.5; cursor: not-allowed; }

.card { background: var(--card); border: 1px solid var(--line); border-top: 3px solid var(--blue); margin-bottom: 16px; }
.panel { padding: 16px; }
.paneltitle { font-size: 14px; font-weight: bold; color: var(--navy); display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line2); text-transform: uppercase; }
.sectiontitle { font-size: 12px; font-weight: bold; color: var(--navy); text-transform: uppercase; margin: 16px 0 8px; border-bottom: 1px solid var(--line2); padding-bottom: 4px; }

/* FORMS */
.formgrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.formgrid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.formgrid.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.field { display: flex; flex-direction: column; gap: 4px; }
.field label { font-size: 10px; font-weight: bold; color: var(--navy); text-transform: uppercase; }
.field small { color: var(--muted); font-size: 10px; }
.input, .select, .textarea { border: 1px solid #A1ABB3; border-radius: 2px; padding: 6px 8px; font-size: 12px; min-height: 28px; width: 100%; }
.input:focus, .select:focus, .textarea:focus { border-color: var(--blue); box-shadow: inset 0 0 0 1px var(--blue); outline: none; }
.input[disabled], .select[disabled], .textarea[disabled] { background: #F0F2F5; color: #5E6973; border-color: var(--line); }
.textarea { min-height: 80px; resize: vertical; }
.unit-group { display: flex; align-items: center; gap: 8px; }

/* DATA GRIDS */
.tablewrap { overflow: auto; border: 1px solid var(--line); background: #fff; margin-bottom: 16px; }
.table { width: 100%; border-collapse: collapse; font-size: 11px; }
.table th { background: #E1E6EB; color: var(--navy); text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); border-right: 1px solid var(--line2); font-weight: bold; text-transform: uppercase; }
.table td { padding: 6px 8px; border-bottom: 1px solid var(--line2); border-right: 1px solid var(--line2); }
.table tbody tr:nth-child(even) { background: #F9FAFB; }
.table tbody tr:hover { background: #EBF3FA; }
.matrix-cell { padding: 4px !important; }
.matrix-input { width: 100%; border: 1px solid transparent; background: transparent; padding: 4px; font-size: 11px; text-transform: uppercase; }
.matrix-input:focus { background: #fff; border-color: var(--blue); }
.matrix-missing { background: #FFF4E5 !important; border-left: 3px solid var(--amber) !important; }

/* UTILS */
.pill { display: inline-block; padding: 2px 6px; font-size: 10px; font-weight: bold; text-transform: uppercase; border-radius: 2px; }
.pill.active { background: #E5F5E5; color: var(--green); }
.pill.review { background: #FFF4E5; color: var(--amber); }
.pill.draft { background: #F0F2F5; color: var(--muted); }

.notice { padding: 10px 12px; border: 1px solid #BCE0FD; background: #EBF5FF; color: #004D96; font-size: 11px; margin-bottom: 12px; }
.notice.warn { background: #FFF8E8; border-color: #EAD39B; color: #71541C; }
.empty { padding: 20px; text-align: center; color: var(--muted); font-style: italic; }

/* MAP & CMS COMPONENTS */
.map-widget { background: #E1E6EB; height: 200px; display: grid; place-items: center; border: 1px solid var(--line); position: relative; margin-top: 4px; }
.map-marker { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -100%); font-size: 24px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.3)); }
.split-screen { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
.seo-preview { border: 1px solid var(--line); padding: 12px; background: #fff; }
.seo-title { color: #1a0dab; font-size: 16px; font-family: arial, sans-serif; cursor: pointer; text-decoration: none; }
.seo-url { color: #006621; font-size: 12px; font-family: arial, sans-serif; margin-bottom: 2px; }
.seo-desc { color: #545454; font-size: 12px; font-family: arial, sans-serif; }
.char-count { font-size: 9px; text-align: right; color: var(--muted); }
.char-count.over { color: var(--red); font-weight: bold; }

/* MEDIA GRID */
.media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.media-card { border: 1px solid var(--line); background: #fff; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
.media-img { width: 100%; height: 120px; object-fit: cover; border: 1px solid var(--line2); background: #eee; }

/* TOAST */
.toast { position: fixed; bottom: 20px; right: 20px; background: var(--navy); color: #fff; padding: 12px 16px; border-left: 4px solid var(--cyan); box-shadow: 0 4px 12px rgba(0,0,0,0.2); z-index: 1000; font-size: 12px; }

/* TABS */
.tabs { display: flex; gap: 2px; overflow: visible; border-bottom: 2px solid var(--line); margin-bottom: 16px; }
.tab { white-space: nowrap; border: 1px solid var(--line); border-bottom: none; border-radius: 2px 2px 0 0; padding: 8px 16px; background: #E1E6EB; color: var(--muted); font-weight: bold; font-size: 11px; text-transform: uppercase; }
.tab:hover { background: #D1D9E0; }
.tab.active { background: var(--card); color: var(--blue); position: relative; top: 2px; border-bottom: 2px solid var(--card); }

/* SMART FACTS */
.smartgroup { border: 1px solid var(--line); background: #fff; padding: 12px; margin-bottom: 12px; }
.smarttitle { font-size: 11px; font-weight: bold; color: var(--navy); margin-bottom: 10px; text-transform: uppercase; border-bottom: 1px solid var(--line2); padding-bottom: 4px; display: flex; justify-content: space-between; }
.smartlist { display: grid; gap: 8px; }
.smartrow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: end; }


/* Property Director reference compatibility for every existing V12 inventory workspace */
.global-header{gap:12px}
.global-brand,.global-controls{display:flex;align-items:center;gap:16px;min-width:0}
.global-brand strong{font-size:16px;letter-spacing:1px;color:#00A1E0;font-weight:700}
.global-brand .system-label{border-left:1px solid #1C2B3E;padding-left:16px;color:#859BB4;font-weight:bold;white-space:nowrap}
.global-controls label{color:#859BB4;white-space:nowrap}
.global-scope{display:flex;align-items:center;gap:8px}
.global-controls .operator{border-left:1px solid #1C2B3E;padding-left:16px;white-space:nowrap}
.global-header select{width:auto;min-width:172px;max-width:235px}
.shell-body{min-height:0}
.sidebar{position:relative;height:auto;max-height:none;top:auto;display:block;flex-direction:column;border-radius:0}
.main{max-height:none}
.table .clickrow{cursor:pointer}
.card{border-radius:0;box-shadow:none}
.grid{display:grid;gap:12px}
.stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
.stat{padding:12px;background:#fff;border:1px solid var(--line);min-width:0}
.stat span{display:block;text-transform:uppercase;font-size:10px;color:var(--muted)}
.stat strong{font-size:21px;color:var(--navy);display:block;margin-top:5px}
.pill.PUBLISHED,.pill.OPEN,.pill.ACTIVE{background:#E5F5E5;color:#008A00}
.pill.REVIEW,.pill.DRAFT{background:#FFF4E5;color:#A35D00}
.pill.ARCHIVED,.pill.SUSPENDED,.pill.SOLD_OUT{background:#FAEBEC;color:#B21B24}
.pill{border-radius:2px}
.btn,.tab,.navbtn,.lang,.select,.input,.textarea,.modal,.mediaitem,.assetcard,.childitem,.smartgroup,.notice,.pager,.card,.sourcebadge,.providerhero,.toast{border-radius:2px}
.btn:focus-visible,.tab:focus-visible,.navbtn:focus-visible,.global-header select:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.modalback{z-index:1000}
.modal{height:min(900px,calc(100vh - 40px));max-height:calc(100vh - 40px)}
.modalhead{background:var(--navy);border-bottom:3px solid var(--cyan)}
.modalbody{background:var(--bg)}
.filters{background:#fafafb;padding:10px;border:1px solid var(--line2)}
.assetfilters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.property-workspace{min-height:0}
.property-workspace .tabs{flex-wrap:wrap;overflow-x:auto}
.property-workspace .tabs .tab{font-size:11px}
.property-workspace .property-body{min-height:0;overflow-y:auto;flex:1}
.property-workspace .top{align-items:center}
.property-workspace .formgrid.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.property-workspace .formgrid.four{grid-template-columns:repeat(4,minmax(0,1fr))}
.property-workspace .field.full{grid-column:1/-1}
.property-workspace .media-grid img{object-fit:contain}
.pd-field-row{display:flex;align-items:center;gap:8px}
.pd-field-row>*{flex:1;min-width:0}
.pd-check-row{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:11px}
.pd-check-row span{flex:1}
.pd-check-row input{flex:0 0 auto}
.pd-muted{color:var(--muted);font-size:11px}
.pd-scroll{max-width:100%;overflow-x:auto}
.pd-context-name{padding:0 16px;font-size:11px;color:#fff;margin-bottom:8px;overflow-wrap:anywhere}
.pd-module-title{margin-top:24px!important}
.pd-flex{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pd-code{font-weight:bold}
.pd-asset-empty{min-height:90px;display:grid;place-items:center;border:1px dashed var(--line)}
.pd-unavailable{color:var(--muted);font-size:10px;padding:6px 0}
.pd-danger-row{background:#FFF4E5}
.pd-header-status{margin-right:12px}
.pd-map{background:#E1E6EB;height:200px;border:1px solid var(--line);position:relative;margin-top:4px;display:grid;place-items:center;overflow:hidden}
.pd-map-empty{color:#5E6973;text-align:center;max-width:80%;font-size:11px}
@media(max-width:1100px){.stats{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.global-header{padding:0 10px}.global-brand,.global-controls{gap:8px}.global-brand .system-label{padding-left:10px}.global-controls .operator{padding-left:10px}.global-header select{min-width:130px;max-width:175px}}
@media(max-width:760px){
 .shell{height:100vh;min-height:100vh;display:flex;flex-direction:column;overflow:hidden}
 .global-header{height:auto;min-height:44px;padding:7px 10px;gap:6px;flex-wrap:wrap}
 .global-brand strong{font-size:14px}.global-brand .system-label{font-size:9px}
 .global-controls .operator{display:none}.global-scope label{font-size:10px}
 .shell-body{display:flex;flex-direction:column;min-height:0;overflow:hidden}
 .sidebar{width:100%;flex:0 0 auto;display:flex;flex-direction:row;align-items:center;gap:2px;padding:6px;min-height:43px;max-height:80px;overflow-x:auto;overflow-y:hidden;white-space:nowrap}
 .sidebar .group,.sidebar .pd-context-name{display:none}.sidebar .navbtn{width:auto;min-width:max-content;padding:8px 10px;margin:0;border-left:0}
 .sidebar .navbtn.active{padding:8px 10px 5px;border-bottom:3px solid var(--cyan)}
 .main{flex:1;min-height:0;padding:10px;overflow:auto}
 .top{display:block}.toolbar{justify-content:flex-start;margin-top:8px}
 .stats{grid-template-columns:repeat(2,minmax(0,1fr))}
 .formgrid,.formgrid.three,.formgrid.four,.property-workspace .formgrid.three,.property-workspace .formgrid.four{grid-template-columns:1fr}
 .split-screen,.split{grid-template-columns:1fr}
 .property-workspace .top{display:block}
 .property-workspace .property-body{overflow:visible}
 .assetfilters{grid-template-columns:1fr 1fr}
 .modalback{padding:0}.modal{height:100vh;max-height:100vh;border-radius:0}
}
@media(max-width:450px){.global-header select{min-width:116px}.global-controls{width:100%;justify-content:flex-end}.global-brand{width:100%}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.assetfilters{grid-template-columns:1fr}}
</style>
<script type="importmap">
{
  "imports": {
    "react": "https://esm.sh/react@19.3.0",
    "react-dom/client": "https://esm.sh/react-dom@19.3.0/client?external=react",
    "htm": "https://esm.sh/htm@3.1.1"
  }
}
</script>
</head>
<body>
<div id="root"></div>
<script type="module">
import React,{useEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import htm from "htm";
const html=htm.bind(React.createElement);


const SOURCE="SKANDI_INVENTORY_EMBED";
const PARENT="SKANDI_INVENTORY_PARENT";
const MASTER_PARENT="SKANDI_WIX_PARENT";
const VERSION="V12-INVENTORY-2026.10.09-ASSETS";
const TYPES=["COUNTRY","DESTINATION","AREA","AIRPORT","AIRLINE","SUPPLIER","HOTEL","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"];
const SELLABLE=new Set(["HOTEL","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"]);
const LABEL={COUNTRY:"Countries",DESTINATION:"Destinations",AREA:"Areas / Resorts",AIRPORT:"Airports",AIRLINE:"Airlines",SUPPLIER:"Suppliers",HOTEL:"Hotels",GUIDED_TOUR:"Guided Tours",ACTIVITY:"Activities",PARTNER_TICKET:"Partner Tickets",TRANSFER:"Transfers",CAR_RENTAL:"Car Rental",PACKAGE:"Packages",ANCILLARY:"Ancillaries"};
const MASTER_FILTERS=["COUNTRY","DESTINATION","AREA","AIRPORT","AIRLINE","SUPPLIER","HOTEL","TOURS_ACTIVITIES","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"];
const MASTER_FILTER_LABEL={...LABEL,TOURS_ACTIVITIES:"Tours & Activities"};
const STATUS=["DRAFT","REVIEW","PUBLISHED","HIDDEN","SUSPENDED","ARCHIVED"];
const requests=new Map();
const REQUEST_TIMEOUT_MS=30000;


const INTERNAL_ISSUE_PATTERN=/(?:\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}\b|\b(?:Wix|Duffel|Supabase|GraphQL|RLS|backend|web.?method|bootstrap|bridge|schema|database|provider|upstream|internal server|API endpoint|TypeError|ReferenceError|Cannot read properties|is not a function|HTTP [45][0-9]{2})\b)/i;
function logInventoryIssue(kind,details={}){
  // Internal-only diagnostics. Never include record data, customer data or credentials.
  console.error("[ALTEA Inventory Control]",{kind,at:new Date().toISOString(),...details});
}
function employeeErrorMessage(message,fallback="The action could not be completed. Please try again."){
  const raw=text(message).trim();
  if(/(?:AUTH_REQUIRED|NOT_AUTHENTICATED|SESSION_EXPIRED|LOGIN_REQUIRED)/i.test(raw))return "Your session has ended. Sign in again.";
  if(/(?:ACCESS_DENIED|PERMISSION_DENIED|FORBIDDEN|NOT_AUTHORIZED)/i.test(raw))return "You do not have access to this action.";
  if(/(?:RECORD_NOT_FOUND|ENTITY_NOT_FOUND)/i.test(raw))return "The selected record could not be found.";
  if(!raw||INTERNAL_ISSUE_PATTERN.test(raw)||raw.length>230)return fallback;
  return raw.replace(/\s*\[[A-Z][A-Z0-9_]{3,}\]\s*/g,"").trim()||fallback;
}
function sourceDisplayLabel(value){
  const key=text(value).toUpperCase();
  return ({DUFFEL:"Supplier information",SUPPLIER:"Supplier record",SKANDI_PARTNER:"SKANDI Partner",SKANDI:"SKANDI TRAVELS",MANUAL:"Entered by staff",INVENTORY_CONTROL:"ALTEA"})[key]||employeeErrorMessage(value,"Supplier");
}
function resourceTypeDisplay(value){
  return ({HOTEL:"Hotel",ACCOMMODATION:"Hotel",AIRLINE:"Airline",AIRPORT:"Airport",DESTINATION:"Destination",CITY:"City",AIRCRAFT:"Aircraft"})[text(value).toUpperCase()]||"Travel inventory";
}
function channelDisplayLabel(value,catalog){
  if(catalog?.catalogType==="SKANDI_PARTNER"&&value!=="AMADEUS")return `SKANDI Partner ${text(value).toUpperCase()==="DUFFEL"?"channel 1":"channel 2"}`;
  const key=text(value).toUpperCase();
  return ({AMADEUS:"ALTEA",DUFFEL:"Supplier channel 1",HOTELBEDS:"Supplier channel 2"})[key]||"Supplier";
}
function employeeAuditAction(value){
  return text(value).replace(/^(?:INVENTORY_|VOY_|ASSET_|SKANDI_)+/,"")
    .replace(/_/g," ").toLowerCase().replace(/\b\w/g,ch=>ch.toUpperCase())||"Updated";
}
function employeeAuditMessage(value){
  const raw=text(value).trim();
  if(!raw)return"—";
  return employeeErrorMessage(raw,"Operation recorded.")
    .replace(/\b(?:Wix|Duffel|Supabase|Amadeus|Hotelbeds)\b/gi,"Supplier");
}
function request(type,payload={}){
  const requestId=`INV-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{requests.delete(requestId);logInventoryIssue("request-timeout",{action:type,requestId});reject(new Error("The request took too long. Please try again."))},REQUEST_TIMEOUT_MS);
    requests.set(requestId,{resolve,reject,timer,type});
    window.parent.postMessage({source:SOURCE,type,payload,requestId,timestamp:new Date().toISOString()},"*");
  });
}
function sendReady(){
  window.parent.postMessage({source:SOURCE,type:"INVENTORY_V9_READY",payload:{version:VERSION},requestId:`READY-${Date.now()}`},"*");
}
const clone=v=>JSON.parse(JSON.stringify(v??null));
const text=v=>String(v??"");
const numOrNull=v=>v===""||v===null||v===undefined?null:(Number.isFinite(Number(v))?Number(v):null);
const bool=v=>v===true||v==="true"||v==="YES";
function setPath(obj,path,value){
  const keys=path.split(".");let cur=obj;
  keys.forEach((k,i)=>{if(i===keys.length-1)cur[k]=value;else{if(!cur[k]||typeof cur[k]!=="object"||Array.isArray(cur[k]))cur[k]={};cur=cur[k]}});
}
function getPath(obj,path){return path.split(".").reduce((a,k)=>a?.[k],obj)}
function blankRecord(type){
  return{id:"",publicId:"",entityType:type,code:"",name:"",slug:"",status:"DRAFT",active:true,customerVisible:false,staffVisible:true,alteaVisible:true,featured:false,homepageFeatured:false,sortPriority:100,parentEntityId:"",supplierEntityId:"",source:"SKANDI",sourceReference:"",details:{},commercial:{currency:"USD"},operations:{},seo:{},publication:{},payload:{}};
}
function recordBundle(type){return{record:blankRecord(type),localizedContent:[],media:[],relations:[],catalog:null}}
function statusPill(s){return html`<span className=${`pill ${text(s).toUpperCase()}`}>${s||"—"}</span>`}
function normalizeLocalized(row={}){
  return{...row,language:text(row.language||"EN").toUpperCase(),title:row.title||"",eyebrow:row.eyebrow||"",shortDescription:row.shortDescription??row.short_description??"",fullDescription:row.fullDescription??row.full_description??"",highlights:Array.isArray(row.highlights)?row.highlights:[],included:Array.isArray(row.included)?row.included:[],notIncluded:Array.isArray(row.notIncluded??row.not_included)?(row.notIncluded??row.not_included):[],importantInformation:row.importantInformation??row.important_information??"",seoTitle:row.seoTitle??row.seo_title??"",seoDescription:row.seoDescription??row.seo_description??"",content:row.content||{}}
}
function normalizeMedia(row={}){
  const payload=row.payload&&typeof row.payload==="object"&&!Array.isArray(row.payload)?row.payload:{};
  return{...row,id:row.id||"",mediaType:row.mediaType??row.media_type??"IMAGE",role:row.role||"GALLERY",url:row.url||"",altText:row.altText??row.alt_text??"",caption:row.caption||"",credit:row.credit||"",language:row.language||"",sortOrder:row.sortOrder??row.sort_order??100,active:row.active!==false,focalX:row.focalX??row.focal_x??null,focalY:row.focalY??row.focal_y??null,sourceKind:row.sourceKind??row.source_kind??"URL",storageBucket:row.storageBucket??row.storage_bucket??"",storagePath:row.storagePath??row.storage_path??"",payload,assetId:payload.assetId||row.assetId||""}
}
function normalizeRelation(row={}){
  return{...row,id:row.id||"",relationType:row.relationType??row.relation_type??"RELATED",targetEntityId:row.targetEntityId??row.target_entity_id??"",targetRecordType:row.targetRecordType??row.target_record_type??"",targetRecordId:row.targetRecordId??row.target_record_id??"",sequenceNo:row.sequenceNo??row.sequence_no??100,active:row.active!==false}
}


function Field({label,value,onChange,type="text",options=[],help,disabled=false,full=false,placeholder=""}){
  return html`<div className=${`field ${full?"full":""}`}><label>${label}</label>
    ${type==="textarea"
      ?html`<textarea className="textarea" value=${value??""} placeholder=${placeholder} disabled=${disabled} onInput=${e=>onChange(e.target.value)} />`
      :type==="select"
        ?html`<select className="select" value=${value??""} disabled=${disabled} onChange=${e=>onChange(e.target.value)}>
            ${!options.some(o=>(typeof o==="string"?o:o.value)==="")?html`<option value="">Choose…</option>`:null}
            ${options.map(o=>html`<option value=${typeof o==="string"?o:o.value}>${typeof o==="string"?o:o.label}</option>`)}
          </select>`
        :html`<input className="input" type=${type} value=${value??""} placeholder=${placeholder} disabled=${disabled} onInput=${e=>onChange(type==="number"?numOrNull(e.target.value):e.target.value)} />`}
    ${help?html`<small>${help}</small>`:null}
  </div>`
}
function ListField({label,value,onChange,separator="\n",splitPattern,parseItem,help,full=false,placeholder=""}){
  const values=Array.isArray(value)?value:[];
  const signature=JSON.stringify(values);
  const formatted=values.map(v=>typeof v==="string"?v:JSON.stringify(v)).join(separator);
  const [draft,setDraft]=useState(formatted);
  const emittedSignature=useRef(signature);
  useEffect(()=>{
    if(signature!==emittedSignature.current){emittedSignature.current=signature;setDraft(formatted)}
  },[signature,formatted]);
  function change(raw){
    const next=raw.split(splitPattern||(separator==="\n"?/\r?\n/:/,/))
      .map(parseItem||(v=>v.trim())).filter(v=>v!==null&&v!=="");
    emittedSignature.current=JSON.stringify(next);
    // Keep the typed delimiter/blank line visible while storing parsed values.
    // Save therefore always sees current data without depending on a blur event.
    setDraft(raw);onChange(next);
  }
  return html`<${Field} label=${label} type=${separator==="\n"?"textarea":"text"} value=${draft} onChange=${change} help=${help} full=${full} placeholder=${placeholder}/>`;
}
function Toggle({label,value,onChange}){
  return html`<div className="field"><label>${label}</label><select className="select" value=${value?"YES":"NO"} onChange=${e=>onChange(e.target.value==="YES")}><option>YES</option><option>NO</option></select></div>`
}


const SMART_ENUMS={
  currency:["USD","SEK","NOK","DKK","EUR","GBP","THB"],
  pricebasis:["PER_PERSON","PER_BOOKING","PER_NIGHT","PER_ROOM","PER_VEHICLE","PER_TICKET","PER_ITEM"],
  transfertype:["SHARED","PRIVATE","COACH","SHUTTLE","TAXI","RAIL","FERRY"],
  vehicletype:["SEDAN","SUV","VAN","MINIBUS","COACH","LIMOUSINE"],
  vehicleclass:["ECONOMY","COMPACT","MIDSIZE","FULLSIZE","PREMIUM","SUV","VAN"],
  tickettype:["STANDARD","TIMED_ENTRY","OPEN_DATED","EVENT","ATTRACTION","TRANSPORT"],
  deliverymethod:["DIGITAL","EMAIL","MOBILE","VOUCHER","BOX_OFFICE","HOTEL_DELIVERY"],
  suppliertype:["HOTEL","DMC","TRANSPORT","AIRLINE","TOUR_OPERATOR","ATTRACTION","TICKETING","CAR_RENTAL","OTHER"],
  packagetype:["CHARTER","DYNAMIC_PACKAGE","CITY_BREAK","SUN_PACKAGE","ESCORTED","CRUISE","OTHER"],
  ancillarytype:["BAGGAGE","SEAT","MEAL","LOUNGE","FAST_TRACK","TRANSFER","INSURANCE","OTHER"],
  unit:["PER_PERSON","PER_BOOKING","PER_ROOM","PER_NIGHT","PER_VEHICLE","PER_ITEM"],
  cabin:["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],
  cabinclass:["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],
  status:["DRAFT","REVIEW","PUBLISHED","HIDDEN","SUSPENDED","ARCHIVED","OPEN","CLOSED","ACTIVE","INACTIVE"],
  reviewstatus:["NOT_REVIEWED","IN_REVIEW","APPROVED","CHANGES_REQUIRED"],
  source:["SKANDI","SUPPLIER","DUFFEL","MANUAL","INVENTORY_CONTROL"]
};
// R-003.6 explicit editor contract. Known fields never infer their control type
// from the current value. The fallback editor below is only for unknown stored
// compatibility keys, so schema additions cannot make existing data disappear.
const ENUM={
  currency:["USD","SEK","NOK","DKK","EUR","GBP","THB"],
  priceBasis:["PER_PERSON","PER_BOOKING","PER_NIGHT","PER_ROOM","PER_VEHICLE","PER_TICKET","PER_ITEM"],
  propertyType:["RESORT","CITY","BOUTIQUE","APARTMENT","VILLA","OTHER"],
  smokingPolicy:["NON_SMOKING","DESIGNATED_AREAS","SMOKING_ALLOWED","UNKNOWN"],
  tourType:["SKANDI_GUIDED","PARTNER_GUIDED","PRIVATE","GROUP","WALKING","COACH","BOAT","COMBINATION"],
  difficulty:["EASY","MODERATE","CHALLENGING","DIFFICULT"],
  activityType:["EXPERIENCE","EXCURSION","WATER_SPORT","ADVENTURE","CULTURE","FOOD","WELLNESS","FAMILY","NIGHTLIFE","OTHER"],
  ticketType:["STANDARD","TIMED_ENTRY","OPEN_DATED","EVENT","ATTRACTION","TRANSPORT","MULTI_DAY","SEASON_PASS"],
  validityType:["DATE_TIME","DATE","OPEN_DATED","MULTI_DAY","SEASON_PASS"],
  deliveryMethod:["DIGITAL","EMAIL","MOBILE","VOUCHER","BOX_OFFICE","HOTEL_DELIVERY"],
  supplierType:["HOTEL","TOUR","TRANSFER","CAR_RENTAL","AIRLINE","TICKET","DMC","INSURANCE","OTHER"],
  contractStatus:["DRAFT","NEGOTIATION","ACTIVE","EXPIRING","EXPIRED","SUSPENDED","TERMINATED"],
  transferType:["SHARED_COACH","SHARED_MINIBUS","PRIVATE_CAR","PRIVATE_SUV","PRIVATE_VAN","LUXURY","WHEELCHAIR_ACCESSIBLE"],
  direction:["ARRIVAL","DEPARTURE","ROUNDTRIP"],
  transportMode:["COACH","MINIBUS","CAR","SUV","VAN","FERRY","BOAT","OTHER"],
  pickupType:["NONE","HOTEL","CENTRAL_POINT","CUSTOM"],
  pickupTimeBasis:["FIXED","FLIGHT_BASED","HOTEL_BASED","MANUAL"],
  returnPickupMethod:["FIXED","NOTIFIED","APP","SMS","HOTEL_RECEPTION","GUIDE"],
  vehicleCategory:["MINI","ECONOMY","COMPACT","MIDSIZE","FULLSIZE","SUV","PREMIUM","LUXURY","VAN","ELECTRIC","OTHER"],
  vehicleClass:["ECONOMY","COMPACT","MIDSIZE","FULLSIZE","PREMIUM","SUV","VAN","LUXURY","OTHER"],
  transmission:["AUTOMATIC","MANUAL"],
  fuel:["PETROL","DIESEL","HYBRID","ELECTRIC","OTHER"],
  mileagePolicy:["UNLIMITED","LIMITED","SUPPLIER_TERMS","OTHER"],
  fuelPolicy:["FULL_TO_FULL","SAME_TO_SAME","PREPURCHASE","SUPPLIER_TERMS","OTHER"],
  packageType:["CHARTER","DYNAMIC_PACKAGE","CITY_BREAK","SUN_PACKAGE","ESCORTED","CRUISE","OTHER"],
  ancillaryType:["BAGGAGE","SEAT","MEAL","INSURANCE","PRIORITY","LOUNGE","HOTEL_UPGRADE","TRANSFER_UPGRADE","CELEBRATION","AIRPORT_SERVICE","OTHER"]
};
const SF=(label,path,type="text",options=[],help="",refTypes=[])=>({label,path,type,options,help,refTypes});
const SL=(label,path,help="")=>({label,path,type:"list",help});
const SR=(label,path,fields,help="")=>({label,path,type:"repeat",fields,help});
const ENTITY_SCHEMAS={
  COUNTRY:{details:[
    SF("ISO Country Code","details.countryCode"),SF("Region / Sub-region","details.region"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SF("High Season","details.highSeason"),SF("Low Season","details.lowSeason"),
    SL("Tags","details.tags"),SL("Good For","details.goodFor"),SL("Signature Reasons","details.signatureReasons"),SF("Climate","details.climate","textarea")
  ]},
  DESTINATION:{details:[
    SF("Region / Sub-region","details.region"),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),SF("Secondary Airport","details.secondaryAirportId","reference",[],"",["AIRPORT"]),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),
    SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SF("High Season","details.highSeason"),SF("Low Season","details.lowSeason"),SL("Tags","details.tags"),SL("Good For","details.goodFor"),SL("Signature Reasons","details.signatureReasons"),SF("Climate","details.climate","textarea")
  ]},
  AREA:{details:[
    SF("Region / Sub-region","details.region"),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),SF("Secondary Airport","details.secondaryAirportId","reference",[],"",["AIRPORT"]),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SL("Tags","details.tags"),SL("Good For","details.goodFor")
  ]},
  SUPPLIER:{details:[
    SF("Supplier Type","details.supplierType","select",ENUM.supplierType),SF("Legal Name","details.legalName"),SF("Country","details.country"),SF("Contact Name","details.contactName"),SF("Contact Email","details.contactEmail","email"),SF("Phone","details.phone"),SF("Website","details.website","url"),
    SF("Supplier Integration","details.apiProvider","boolean"),SF("Account Reference","details.accountReference"),SF("Contract Status","details.contractStatus","select",ENUM.contractStatus),SF("Payment Terms","details.paymentTerms","textarea"),SF("Commission Model","details.commissionModel")
  ]},
  HOTEL:{details:[
    SF("Brand","details.brand"),SF("Property Type","details.propertyType","select",ENUM.propertyType),SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),
    SF("Supplier Hotel Reference","details.providerAccommodationId"),SF("Address","details.address"),SF("City","details.city"),SF("Postal Code","details.postalCode"),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),
    SF("Official Star Rating","details.officialStarRating","number"),SF("SKANDI Rating","details.skandiRating","number"),SF("Guest Rating","details.guestRating","number"),SF("Review Count","details.reviewCount","number"),
    SF("Check-in Time","details.checkinTime","time"),SF("Check-out Time","details.checkoutTime","time"),SF("Minimum Check-in Age","details.minimumCheckinAge","number"),SF("Pets Allowed","details.petsAllowed","boolean"),SF("Smoking Policy","details.smokingPolicy","select",ENUM.smokingPolicy),
    SF("Distance to Beach km","details.distanceToBeach","number"),SF("Distance to Center km","details.distanceToCenter","number"),SF("Distance to Airport km","details.distanceToAirport","number"),SF("Transfer Time Minutes","details.transferTimeMinutes","number"),
    SL("Board Options","details.boardOptions"),SL("Facilities","details.facilities"),
    SR("Room Types","details.rooms",[SF("Code","code"),SF("Name","name"),SF("Room Type","roomType"),SF("Max Guests","maxGuests","number"),SF("Bed Type","bedType"),SF("Size m²","sizeSqm","number"),SF("Description","description","textarea")]),
    SR("Hotel Facts","details.facts",[SF("Label","label"),SF("Value","value")])
  ],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Operational Notes","operations.notes","textarea")]},
  GUIDED_TOUR:{details:[
    SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Category","details.category"),SF("Tour Type","details.tourType","select",ENUM.tourType),SF("Duration Minutes","details.durationMinutes","number"),SF("Difficulty","details.difficulty","select",ENUM.difficulty),
    SF("Minimum Age","details.minimumAge","number"),SF("Child Policy","details.childPolicy","textarea"),SF("Accessibility","details.accessibility","textarea"),SL("Languages","details.languages")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number"),SF("Infant Price","commercial.infantPrice","number"),SF("Private Price","commercial.privatePrice","number")],operations:[
    SF("Guide Required","operations.guideRequired","boolean"),SF("Languages Required","operations.languagesRequired"),SF("Guide Briefing","operations.guideBriefing","textarea"),
    SR("Itinerary","operations.itinerary",[SF("Sequence","sequence","number"),SF("Stop Name","stopName"),SF("Duration Minutes","durationMinutes","number"),SF("Latitude","latitude","number"),SF("Longitude","longitude","number"),SF("Description","description","textarea")]),
    SR("Pickup Points","operations.pickups",[SF("Name","name"),SF("Hotel","hotelId","reference",[],"",["HOTEL"]),SF("Time Offset Minutes","timeOffsetMinutes","number"),SF("Instructions","instructions","textarea")]),
    SF("Booking Available","operations.bookingAvailable","boolean"),SF("Request Only","operations.requestOnly","boolean"),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Minimum Units / Guests","operations.minimum","number"),SF("Maximum Units / Guests","operations.maximum","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Amendment Policy","operations.amendmentPolicy","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")
  ]},
  ACTIVITY:{details:[
    SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Category","details.category"),SF("Subcategory","details.subcategory"),SF("Activity Type","details.activityType","select",ENUM.activityType),SF("Duration Minutes","details.durationMinutes","number"),
    SF("Start Location","details.startLocation"),SF("Meeting Point","details.meetingPoint","textarea"),SF("Pickup Available","details.pickupAvailable","boolean"),SF("Hotel Pickup Available","details.hotelPickupAvailable","boolean"),SF("Guide Type","details.guideType"),SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SF("Child Policy","details.childPolicy","textarea"),SF("Accessibility","details.accessibility","textarea"),SL("Languages","details.languages")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Operational Notes","operations.notes","textarea")]},
  PARTNER_TICKET:{details:[
    SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Vendor Ticket ID","details.vendorTicketId"),SF("Category","details.category"),SF("Ticket Type","details.ticketType","select",ENUM.ticketType),SF("Validity Type","details.validityType","select",ENUM.validityType),SF("Duration","details.duration"),SF("Venue / Meeting Location","details.meetingLocation"),SF("Restrictions","details.restrictions","textarea")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number")],operations:[SF("Delivery Method","operations.deliveryMethod","select",ENUM.deliveryMethod),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Operational Notes","operations.notes","textarea")]},
  TRANSFER:{details:[
    SF("Transfer Type","details.transferType","select",ENUM.transferType),SF("Direction","details.direction","select",ENUM.direction),SF("Airport","details.airportId","reference",[],"",["AIRPORT"]),SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Terminal","details.terminal"),SF("Arrival Hall","details.arrivalHall"),SF("Airport Exit Number","details.airportExitNumber"),SF("Waiting Area","details.waitingArea"),SF("Meeting Point","details.meetingPoint"),SF("Meeting Point Description","details.meetingPointDescription","textarea"),SF("Emergency Phone","details.emergencyPhone"),SF("Distance km","details.distanceKm","number"),SF("Zone Code","details.zoneCode"),SF("Zone Name","details.zoneName"),
    SF("Transport Mode","details.transportMode","select",ENUM.transportMode),SF("Vehicle Type","details.vehicleType"),SF("Vehicle Class","details.vehicleClass","select",ENUM.vehicleClass),SF("Vehicle Capacity","details.vehicleCapacity","number"),SF("Luggage Capacity","details.luggageCapacity","number"),SF("Published Time Min","details.publishedTimeMin","number"),SF("Published Time Max","details.publishedTimeMax","number"),SF("Shared Time Min","details.sharedTimeMin","number"),SF("Shared Time Max","details.sharedTimeMax","number"),SF("Direct Time Min","details.directTimeMin","number"),SF("Direct Time Max","details.directTimeMax","number"),SF("Air Conditioning","details.airConditioning","boolean"),SF("Wi-Fi","details.wifi","boolean"),SF("Toilet","details.toilet","boolean"),SF("Accessible Vehicle Available","details.accessibleVehicleAvailable","boolean"),SF("Accessible Vehicle Guaranteed","details.accessibleVehicleGuaranteed","boolean"),SF("Accessibility Request Required","details.accessibilityRequestRequired","boolean"),SF("Accessibility Notes","details.accessibilityNotes","textarea"),
    SR("Transfer Zones","details.zones",[SF("Code","code"),SF("Name","name"),SF("Description","description","textarea")])
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("One-way Supplier Cost","commercial.internalCostOneWay","number"),SF("One-way Public Price","commercial.oneWayPublicPrice","number"),SF("Roundtrip Supplier Cost","commercial.internalCostRoundtrip","number"),SF("Roundtrip Public Price","commercial.roundtripPublicPrice","number"),SF("Child Price","commercial.childPrice","number"),SF("Infant Price","commercial.infantPrice","number"),SF("Child Seat Fee","commercial.childSeatFee","number"),SF("Extra Bag Fee","commercial.extraBagFee","number"),SF("Sports Equipment Fee","commercial.sportsEquipmentFee","number")],operations:[
    SF("Flight Number Required","operations.flightNumberRequired","boolean"),SF("Flight Tracking Enabled","operations.flightTrackingEnabled","boolean"),SF("Delay Protection","operations.delayProtection","boolean"),SF("Maximum Delay Wait Minutes","operations.maximumDelayWaitMinutes","number"),SF("Meet & Greet","operations.meetAndGreet","boolean"),SF("One-way Available","operations.oneWayAvailable","boolean"),SF("Roundtrip Available","operations.roundtripAvailable","boolean"),SF("Hotel Pickup Type","operations.hotelPickupType","select",ENUM.pickupType),SF("Pickup Time Basis","operations.pickupTimeBasis","select",ENUM.pickupTimeBasis),SF("Return Pickup Method","operations.returnPickupMethod","select",ENUM.returnPickupMethod),SF("Reconfirmation Required","operations.reconfirmationRequired","boolean"),SF("Previous Day Notification","operations.previousDayNotification","boolean"),SF("SMS Enabled","operations.smsEnabled","boolean"),SF("App Notification Enabled","operations.appNotificationEnabled","boolean"),SF("Minimum Hotel Stops","operations.minimumHotelStops","number"),SF("Maximum Hotel Stops","operations.maximumHotelStops","number"),SF("Airport Arrival Buffer Minutes","operations.airportArrivalBufferMinutes","number"),SF("Pickup Location Instructions","operations.pickupLocationInstructions","textarea"),SF("After Baggage Instructions","operations.afterBaggageInstructions","textarea"),SF("No-show Rule","operations.noShowRule","textarea"),SF("Lost Baggage Delay Guidance","operations.lostBaggageDelayGuidance","textarea"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Amendment Policy","operations.amendmentPolicy","textarea"),SF("Internal Notes","operations.internalNotes","textarea")
  ]},
  CAR_RENTAL:{details:[
    SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Airport","details.airportId","reference",[],"",["AIRPORT"]),SF("Vehicle Category","details.vehicleCategory","select",ENUM.vehicleCategory),SF("Vehicle Name","details.vehicleName"),SF("Vehicle Class","details.vehicleClass","select",ENUM.vehicleClass),SF("Transmission","details.transmission","select",ENUM.transmission),SF("Fuel Type","details.fuelType","select",ENUM.fuel),SF("Seats","details.seats","number"),SF("Doors","details.doors","number"),SF("Large Bags","details.largeBags","number"),SF("Small Bags","details.smallBags","number"),SF("Air Conditioning","details.airConditioning","boolean"),SF("Minimum Driver Age","details.minimumDriverAge","number"),SF("Mileage Policy","details.mileagePolicy","select",ENUM.mileagePolicy),SF("Fuel Policy","details.fuelPolicy","select",ENUM.fuelPolicy),SF("Deposit Policy","details.depositPolicy","textarea"),SF("Insurance Summary","details.insuranceSummary","textarea"),SF("Pickup Location","details.pickupLocation"),SF("Drop-off Location","details.dropoffLocation")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  PACKAGE:{details:[
    SF("Destination","details.destinationId","reference",[],"",["DESTINATION"]),SF("Area / Resort","details.areaId","reference",[],"",["AREA"]),SF("Package Type","details.packageType","select",ENUM.packageType),SF("Start Date","details.startDate","date"),SF("End Date","details.endDate","date"),SF("Number of Days","details.numberOfDays","number"),SF("Number of Nights","details.numberOfNights","number")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Deposit Amount","commercial.depositAmount","number")],operations:[SF("Booking Flow","operations.bookingFlow","textarea"),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  ANCILLARY:{details:[
    SF("Extra Type","details.extraType","select",ENUM.ancillaryType),SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SF("Max Quantity","details.maxQuantity","number"),SF("Refundable","details.refundable","boolean"),SF("Changeable","details.changeable","boolean"),SF("Description","details.description","textarea")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  AIRPORT:{details:[
    SF("ICAO Code","details.icaoCode"),SF("Country","details.country"),SF("City","details.city"),SF("Timezone","details.timezone"),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Distance to City Center km","details.distanceToCityCenterKm","number"),SF("Website","details.website","url"),SF("Contact URL","details.contactUrl","url"),SF("Summary","details.summary","textarea"),SF("Information","details.information","textarea"),SF("Arrivals Information","details.arrivalInfo","textarea"),SF("Departures Information","details.departureInfo","textarea"),SF("Transfer Information","details.transferInfo","textarea"),SF("Check-in Information","details.checkinInfo","textarea"),SF("Security Information","details.securityInfo","textarea"),SF("Transport Information","details.transportInfo","textarea"),SF("Parking Information","details.parkingInfo","textarea"),SF("Lounges","details.lounges","textarea"),SF("Airport Hotels","details.airportHotels","textarea"),SF("Destinations Served","details.destinationsServing","textarea"),
    SR("Quick Facts","details.quickFactsJson",[SF("Label","label"),SF("Value","value")]),
    SR("Terminals","details.terminalsJson",[SF("Terminal","terminal"),SF("Name","name"),SF("Description","description","textarea")]),
    SR("Runways","details.runwaysJson",[SF("Runway","runway"),SF("Length","length"),SF("Surface","surface"),SF("Notes","notes","textarea")]),
    SR("Transport Options","details.transportJson",[SF("Type","type"),SF("Name","name"),SF("Description","description","textarea"),SF("URL","url","url")]),
    SR("Food & Drinks","details.foodDrinksJson",[SF("Name","name"),SF("Category","category"),SF("Terminal / Location","location"),SF("Notes","description","textarea")]),
    SR("Lost & Found","details.lostFoundJson",[SF("Name / Office","name"),SF("Location","location"),SF("Phone / Contact","contact"),SF("URL","url","url")]),
    SR("Reference links","details.sourceUrlsJson",[SF("Label","label"),SF("URL","url","url")])
  ]},
  AIRLINE:{details:[
    SF("ICAO Code","details.icaoCode"),SF("Short Name","details.shortName"),SF("Alliance","details.alliance"),SF("Brand Group","details.brandGroup"),SF("Country","details.country"),SF("City / Base","details.city"),SF("Website","details.website","url"),SF("Contact URL","details.contactUrl","url"),SF("Summary","details.summary","textarea"),SF("Check-in","details.checkIn","textarea"),SF("Boarding","details.boarding","textarea"),SF("Lounges","details.lounges","textarea"),SF("Loyalty Program","details.loyaltyProgram","textarea"),
    SR("Baggage Allowance","details.baggageAllowance",[SF("Cabin / Fare","name"),SF("Under-seat Bag","underSeatBag"),SF("Carry-on","overheadCarryOn"),SF("Checked Bag","checkedBag"),SF("Notes","description","textarea")]),
    SR("Food & Drinks","details.foodDrinksJson",[SF("Cabin / Fare","name"),SF("Service","service"),SF("Description","description","textarea")]),
    SR("Wi-Fi / Connectivity","details.wifiOnboardJson",[SF("Product / Supplier","name"),SF("Availability","availability"),SF("Price","price"),SF("Notes","description","textarea")]),
    SR("Ticket Types","details.ticketTypesJson",[SF("Name","name"),SF("Description","description","textarea")]),
    SR("Children / Infants","details.childrenInfantsJson",[SF("Passenger Type","passengerType"),SF("Rule / Allowance","rule"),SF("Description","description","textarea")]),
    SR("Delays / Cancellations","details.delaysCancellationsJson",[SF("Topic","title"),SF("Rule / Policy","description","textarea"),SF("URL","url","url")]),
    SR("Damaged Baggage","details.damagedBaggageJson",[SF("Topic","title"),SF("Procedure","description","textarea"),SF("URL","url","url")]),
    SR("Lost & Found","details.lostFoundJson",[SF("Topic","title"),SF("Procedure","description","textarea"),SF("URL","url","url")]),
    SR("Quick Facts","details.quickFactsJson",[SF("Label","label"),SF("Value","value")]),
    SR("Cabins","details.cabinsJson",[SF("Cabin","name"),SF("Code","code"),SF("Description","description","textarea")]),
    SR("Hubs","details.hubsJson",[SF("Airport Code","code"),SF("Airport / City","name")]),
    SR("Fleet Summary","details.fleetSummaryJson",[SF("Aircraft","aircraft"),SF("Count","count","number"),SF("Notes","notes","textarea")]),
    SR("Reference links","details.sourceUrlsJson",[SF("Label","label"),SF("URL","url","url")])
  ]}
};
const DEFAULT_COMMERCIAL=[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")];
const DEFAULT_OPERATIONS=[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Operational Notes","operations.notes","textarea")];
function schemaFields(type,section){
  const own=ENTITY_SCHEMAS[type]?.[section];
  if(own)return own;
  if(section==="commercial"&&SELLABLE.has(type))return DEFAULT_COMMERCIAL;
  if(section==="operations"&&SELLABLE.has(type))return DEFAULT_OPERATIONS;
  return[];
}
function optionList(options,value){
  const base=(options||[]).map(o=>typeof o==="string"?{value:o,label:o}:o);
  const current=text(value).trim();
  if(current&&!base.some(o=>String(o.value)===current))return[{value:current,label:`Legacy / current · ${current}`},...base];
  return base;
}
function referenceList(records,types,value){
  const allowed=new Set(types||[]);
  const base=[{value:"",label:"Choose…"},...(records||[]).filter(r=>allowed.has(r.entityType)).map(r=>({value:r.id,label:`${r.code?`${r.code} · `:""}${r.name}`}))];
  const current=text(value).trim();
  if(current&&!base.some(o=>o.value===current))base.splice(1,0,{value:current,label:`Legacy / unresolved · ${current}`});
  return base;
}
function parseSchemaListLine(value){
  const line=String(value??"").trim();
  if(!line)return null;
  if((line.startsWith("{")&&line.endsWith("}"))||(line.startsWith("[")&&line.endsWith("]"))){
    try{return JSON.parse(line)}catch(_){return line}
  }
  return line
}
function SchemaScalar({field,value,onChange,records}){
  if(field.type==="boolean")return html`<${Toggle} label=${field.label} value=${value===true} onChange=${onChange}/>`;
  if(field.type==="list")return html`<${ListField} label=${field.label+" — one per line"} value=${value} onChange=${onChange} parseItem=${parseSchemaListLine} help=${field.help}/>`;
  if(field.type==="reference")return html`<${Field} label=${field.label} type="select" options=${referenceList(records,field.refTypes,value)} value=${value||""} onChange=${onChange} help=${field.help}/>`;
  if(field.type==="select")return html`<${Field} label=${field.label} type="select" options=${optionList(field.options,value)} value=${value??""} onChange=${onChange} help=${field.help}/>`;
  return html`<${Field} label=${field.label} type=${field.type||"text"} value=${value??""} onChange=${onChange} help=${field.help} full=${field.type==="textarea"}/>`;
}
function normalizeStructuredRows(value,fields=[]){
  const first=fields[0]?.path||"value", second=fields[1]?.path||"description";
  let parsed=value;
  if(typeof parsed==="string"){const raw=parsed.trim();if(!raw)return[];try{parsed=JSON.parse(raw)}catch(_){return[{[first]:raw}]}}
  if(Array.isArray(parsed))return parsed.filter(v=>v!==null&&v!==undefined&&v!=="").map(v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{[first]:String(v)});
  if(parsed&&typeof parsed==="object"){
    if(fields.some(f=>Object.prototype.hasOwnProperty.call(parsed,f.path)))return[parsed];
    return Object.entries(parsed).map(([k,v])=>({[first]:k,[second]:v&&typeof v==="object"?JSON.stringify(v):String(v??"")}));
  }
  return parsed===null||parsed===undefined?[]:[{[first]:String(parsed)}];
}
function RepeatSchemaEditor({field,record,update,records}){
  const raw=getPath(record,field.path);const rows=normalizeStructuredRows(raw,field.fields);
  const add=()=>{const item={};for(const f of field.fields)item[f.path]=f.type==="boolean"?false:f.type==="number"?0:"";update(field.path,[...rows,item])};
  return html`<div className="smartgroup full"><div className="paneltitle"><span>${field.label}</span><button className="btn small" onClick=${add}>+ Add</button></div>${field.help?html`<div className="sub">${field.help}</div>`:null}
    ${rows.length?rows.map((row,i)=>html`<div className="smartobject"><div className="paneltitle"><span>${field.label} ${i+1}</span><button className="btn small danger" onClick=${()=>update(field.path,rows.filter((_,x)=>x!==i))}>Remove</button></div><div className="formgrid three">${field.fields.map(f=>html`<${SchemaScalar} field=${f} records=${records} value=${row?.[f.path]} onChange=${v=>update(field.path,rows.map((x,idx)=>idx===i?{...x,[f.path]:v}:x))}/>` )}</div></div>`):html`<div className="smartempty">No ${field.label.toLowerCase()} yet. Add the first one here.</div>`}
  </div>`;
}
function ExplicitSchemaEditor({type,section,record,update,records}){
  const fields=schemaFields(type,section);
  if(!fields.length)return html`<div className="smartempty">No additional fields for this section.</div>`;
  return html`<div className="formgrid three">${fields.map(field=>field.type==="repeat"?html`<${RepeatSchemaEditor} field=${field} record=${record} update=${update} records=${records}/>`:html`<${SchemaScalar} field=${field} records=${records} value=${getPath(record,field.path)} onChange=${v=>update(field.path,v)}/>` )}</div>`;
}
function knownSectionKeys(type,section){return schemaFields(type,section).map(f=>f.path.split(".")[1]).filter(Boolean)}


function prettyKey(key){
  return text(key).replace(/[_-]+/g," ").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/\b\w/g,m=>m.toUpperCase());
}
function keyToken(path){
  return text(path).split(".").pop().replace(/[^a-z0-9]/gi,"").toLowerCase();
}
function smartOptions(path,value){
  const token=keyToken(path);
  const options=SMART_ENUMS[token];
  if(!options)return null;
  const current=text(value).trim();
  return current&&!options.includes(current)?[current,...options]:options;
}
function smartTextType(path,value){
  const token=keyToken(path);
  if(/date$|reviewed$|validfrom$|validto$|publishat$|unpublishat$/.test(token))return"date";
  if(/time$|checkin$|checkout$|std$|sta$/.test(token))return"time";
  if(/email/.test(token))return"email";
  if(/url|website|link/.test(token))return"url";
  if(/description|summary|information|notes|content|policy|instructions|reason|message/.test(token)||text(value).length>140)return"textarea";
  return"text";
}
function SmartValueEditor({label,path,value,onChange,full=false}){
  if(Array.isArray(value)){
    const objects=value.some(v=>v&&typeof v==="object"&&!Array.isArray(v));
    if(!objects){
      return html`<${ListField} label=${label+" — one per line"} value=${value} onChange=${onChange} full=${full}/>`
    }
    return html`<div className="smartgroup"><div className="smarttitle">${label}</div>
      ${value.length?value.map((item,i)=>html`<div className="smartobject"><div className="paneltitle"><span>Item ${i+1}</span><button className="btn small danger" onClick=${()=>onChange(value.filter((_,x)=>x!==i))}>Remove</button></div><${SmartObjectEditor} value=${item||{}} onChange=${next=>onChange(value.map((x,idx)=>idx===i?next:x))}/></div>`):html`<div className="smartempty">No list items.</div>`}
    </div>`
  }
  if(value&&typeof value==="object"){
    return html`<div className="smartgroup"><div className="smarttitle">${label}</div><${SmartObjectEditor} value=${value} onChange=${onChange}/></div>`
  }
  if(typeof value==="boolean"){
    return html`<${Toggle} label=${label} value=${value} onChange=${onChange}/>`
  }
  const options=smartOptions(path,value);
  if(options){
    return html`<${Field} label=${label} type="select" options=${options} value=${value??""} onChange=${onChange} full=${full}/>`
  }
  const type=typeof value==="number"?"number":smartTextType(path,value);
  return html`<${Field} label=${label} type=${type} value=${value??""} onChange=${onChange} full=${full||type==="textarea"}/>`
}
function SmartObjectEditor({value,onChange,exclude=[]}){
  const obj=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  const hidden=new Set(exclude.map(x=>text(x)));
  const entries=Object.entries(obj).filter(([k])=>!hidden.has(k));
  if(!entries.length)return html`<div className="smartempty">No additional details.</div>`;
  return html`<div className="formgrid three">${entries.map(([k,v])=>html`<${SmartValueEditor} label=${prettyKey(k)} path=${k} value=${v} onChange=${next=>onChange({...obj,[k]:next})}/>` )}</div>`
}
function ConfigurationEditor({value,onChange}){
  const rows=Object.entries(value&&typeof value==="object"&&!Array.isArray(value)?value:{});
  const setRow=(index,key,seats)=>{
    const next={};
    rows.forEach(([k,v],i)=>{if(i===index){if(text(key).trim())next[text(key).trim()]=Math.max(0,Number(seats)||0)}else next[k]=v});
    onChange(next);
  };
  const add=()=>{
    let name="Economy";let i=2;while(Object.prototype.hasOwnProperty.call(value||{},name)){name=`Cabin ${i++}`}
    onChange({...value,[name]:0});
  };
  return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Seat Configuration</span><button className="btn small" onClick=${add}>+ Cabin</button></div>
    ${rows.length?html`<div className="smartlist">${rows.map(([k,v],i)=>html`<div className="smartrow"><div className="formgrid"><${Field} label="Cabin / Product Name" value=${k} onChange=${name=>setRow(i,name,v)}/><${Field} label="Seats" type="number" value=${v} onChange=${seats=>setRow(i,k,seats)}/></div><button className="btn small danger" onClick=${()=>{const next={...value};delete next[k];onChange(next)}}>Remove</button></div>`)}</div>`:html`<div className="smartempty">No cabin seat configuration stored. Add a cabin to build the configuration.</div>`}
  </div>`
}
const COMMON_AMENITIES=["Wi-Fi","Seatback entertainment","Streaming entertainment","USB-A power","USB-C power","AC power","Meal service","Snack service","Extra legroom","Lie-flat seat","Priority boarding","Lounge access"];
function AmenitiesEditor({value,onChange}){
  const list=Array.isArray(value)?value:[];
  const objectMode=list.some(v=>v&&typeof v==="object");
  const [choice,setChoice]=useState(COMMON_AMENITIES[0]);
  if(objectMode){
    return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Amenities</span><button className="btn small" onClick=${()=>onChange([...list,{label:"",available:true}])}>+ Amenity</button></div>
      ${list.map((item,i)=>html`<div className="smartobject"><div className="paneltitle"><span>Amenity ${i+1}</span><button className="btn small danger" onClick=${()=>onChange(list.filter((_,x)=>x!==i))}>Remove</button></div><${SmartObjectEditor} value=${item||{}} onChange=${next=>onChange(list.map((x,idx)=>idx===i?next:x))}/></div>`)}
    </div>`
  }
  return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Amenities</span><div className="toolbar"><select className="select w240" value=${choice} onChange=${e=>setChoice(e.target.value)}>${COMMON_AMENITIES.map(x=>html`<option value=${x}>${x}</option>`)}</select><button className="btn small" onClick=${()=>{if(!list.includes(choice))onChange([...list,choice])}}>Add</button></div></div>
    ${list.length?html`<div className="smartlist">${list.map((item,i)=>html`<div className="smartrow"><${Field} label=${`Amenity ${i+1}`} value=${text(item)} onChange=${v=>onChange(list.map((x,idx)=>idx===i?v:x))}/><button className="btn small danger" onClick=${()=>onChange(list.filter((_,x)=>x!==i))}>Remove</button></div>`)}</div>`:html`<div className="smartempty">No amenities have been added.</div>`}
  </div>`
}
let modalLockDepth=0;
let modalLockSnapshot=null;
function lockDocumentScroll(){
  if(modalLockDepth===0){
    modalLockSnapshot={
      htmlOverflow:document.documentElement.style.overflow,
      bodyOverflow:document.body.style.overflow,
      htmlOverscroll:document.documentElement.style.overscrollBehavior,
      bodyOverscroll:document.body.style.overscrollBehavior
    };
    document.documentElement.style.overflow="hidden";
    document.body.style.overflow="hidden";
    document.documentElement.style.overscrollBehavior="none";
    document.body.style.overscrollBehavior="none";
  }
  modalLockDepth++;
}
function unlockDocumentScroll(){
  modalLockDepth=Math.max(0,modalLockDepth-1);
  if(modalLockDepth===0&&modalLockSnapshot){
    document.documentElement.style.overflow=modalLockSnapshot.htmlOverflow;
    document.body.style.overflow=modalLockSnapshot.bodyOverflow;
    document.documentElement.style.overscrollBehavior=modalLockSnapshot.htmlOverscroll;
    document.body.style.overscrollBehavior=modalLockSnapshot.bodyOverscroll;
    modalLockSnapshot=null;
  }
}
function Modal({title,onClose,children,wide=false,actions=null}){
  useEffect(()=>{lockDocumentScroll();return unlockDocumentScroll},[]);
  return html`<div className="modalback" onMouseDown=${e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className=${`modal ${wide?"wide":""}`} role="dialog" aria-modal="true">
      <div className="modalhead"><h2>${title}</h2><div className="toolbar">${actions}<button className="btn small" onClick=${onClose}>Close</button></div></div>
      <div className="modalbody">${children}</div>
    </div>
  </div>`
}
function Pagination({page,totalPages,total,pageSize=100,onPage}){
  if(!total)return null;
  const start=(page-1)*pageSize+1,end=Math.min(page*pageSize,total);
  return html`<div className="pager"><div className="pagerinfo">Showing ${start}–${end} of ${total} · Page ${page} of ${totalPages}</div><div className="pagerbuttons"><button className="btn small" disabled=${page<=1} onClick=${()=>onPage(Math.max(1,page-1))}>‹ Previous Page</button><button className="btn small" disabled=${page>=totalPages} onClick=${()=>onPage(Math.min(totalPages,page+1))}>Next Page ></button></div></div>`
}


const ASSET_ROOTS=["SKANDI","AIRLINES","AIRCRAFT","AIRPORTS","COUNTRIES","DESTINATIONS","AREAS","HOTELS","TRANSFERS","TOURS","ACTIVITIES","TICKETS","CAR RENTAL","SUPPLIERS","PARTNERS","EMPLOYEES","UNIFORMS","VOY"];
const ROOT_BY_ENTITY={AIRLINE:"AIRLINES",AIRPORT:"AIRPORTS",COUNTRY:"COUNTRIES",DESTINATION:"DESTINATIONS",AREA:"AREAS",HOTEL:"HOTELS",TRANSFER:"TRANSFERS",GUIDED_TOUR:"TOURS",ACTIVITY:"ACTIVITIES",PARTNER_TICKET:"TICKETS",CAR_RENTAL:"CAR RENTAL",SUPPLIER:"SUPPLIERS"};
function humanBytes(bytes){const n=Number(bytes)||0;if(!n)return"—";const u=["B","KB","MB","GB"];let i=0,v=n;while(v>=1024&&i<u.length-1){v/=1024;i++}return`${v>=10||i===0?v.toFixed(0):v.toFixed(1)} ${u[i]}`}
async function sha256File(file){const d=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());return Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,"0")).join("")}
function assetContextForRecord(rec,role="GALLERY"){
  const root=ROOT_BY_ENTITY[rec.entityType]||"SKANDI";
  const folder=root==="SKANDI"?(LABEL[rec.entityType]||rec.entityType||"Inventory"):(rec.name||rec.code||`Draft ${rec.entityType}`);
  const subfolder=root==="SKANDI"?(rec.name||rec.code||"General"):"";
  return{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:root,libraryFolder:folder,librarySubfolder:subfolder,category:role,brand:"SKANDI",system:"Inventory Control",contextSystem:"Inventory Control",contextRecordType:rec.entityType,contextRecordId:rec.id||"",fieldName:"media",role};
}
function assetContextForAircraft(boot,aircraft,category,fieldName,subfolder=""){
  const airline=(boot.airlines||[]).find(x=>x.id===aircraft.airlineId||x.code===aircraft.airlineCode);
  const airlineName=airline?.name||aircraft.airlineCode||"Unknown Airline";
  return{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:"AIRLINES",libraryFolder:airlineName,librarySubfolder:["Aircraft",aircraft.aircraftName||aircraft.aircraftCode||"Aircraft",subfolder].filter(Boolean).join(" / "),category,brand:"SKANDI",system:"Inventory Control",contextSystem:"Inventory Control",contextRecordType:"AIRCRAFT",contextRecordId:aircraft.id||"",fieldName,role:category};
}
function AssetCard({asset,onUse,onOpen,manageOnly=false}){
  const preview=asset.previewUrl||asset.publicUrl||"";
  return html`<div className="assetcard"><div className="assetthumb">${asset.assetType==="IMAGE"&&preview?html`<img src=${preview} alt=${asset.altText||asset.displayName||""}/>`:html`<span className="assettype">${asset.assetType==="DOCUMENT"?"DOC":asset.assetType||"FILE"}</span>`}</div>
    <div className="assetbody"><div className="assetname" title=${asset.displayName}>${asset.displayName||asset.originalName}</div><div className="assetpath">${asset.folderPath||`${asset.libraryRoot} / ${asset.libraryFolder}`}</div>
      <div className="assetbadges"><span className=${`badge ${asset.visibility==="PRIVATE"?"private":"public"}`}>${asset.visibility}</span><span className="badge">${humanBytes(asset.sizeBytes)}</span>${asset.isKnownDuplicate?html`<span className="badge dup">Duplicate ×${asset.duplicateCount}</span>`:null}${asset.source==="LEGACY_STORAGE_INDEX"?html`<span className="badge">Legacy indexed</span>`:null}</div>
      <div className="assetactions">${!manageOnly&&onUse?html`<button className="btn small primary" onClick=${()=>onUse(asset)}>Use Asset</button>`:null}${onOpen?html`<button className="btn small" onClick=${()=>onOpen(asset)}>Open</button>`:null}</div>
    </div></div>`
}
const ASSET_CATEGORIES=["General","PRIMARY","HERO","CARD","MOBILE","GALLERY","OG","LOGO","MAP","ROOM","THUMBNAIL","AIRCRAFT","CABIN","WALKTHROUGH","HOTSPOT","DOCUMENT","FORM"];
function AssetLibraryModal({context,onClose,onSelect,manageOnly=false,setBusy,setToast}){
  const [assets,setAssets]=useState([]),[search,setSearch]=useState("");
  const [root,setRoot]=useState(context?.libraryRoot||"SKANDI"),[folder,setFolder]=useState(context?.libraryFolder||""),[subfolder,setSubfolder]=useState(context?.librarySubfolder||""),[category,setCategory]=useState(context?.category||"");
  const [visibility,setVisibility]=useState(context?.visibility||"PUBLIC"),[assetType,setAssetType]=useState(context?.assetType||"");
  const [file,setFile]=useState(null),[hash,setHash]=useState(""),[dup,setDup]=useState(null),[uploading,setUploading]=useState(false),[page,setPage]=useState(1);
  const locked=!!context?.lockedContext;
  async function load(){
    try{const r=await request("INVENTORY_ASSET_LIST",{visibility:visibility||undefined,assetType:assetType||undefined,libraryRoot:root||undefined,...(locked&&folder?{libraryFolder:folder}:{} )});setAssets(r.assets||[]);setPage(1)}
    catch(e){setToast(e.message,true)}
  }
  useEffect(()=>{load()},[root,visibility,assetType]);
  async function chooseFile(f){
    setFile(f||null);setDup(null);setHash("");if(!f)return;
    try{setUploading(true);const digest=await sha256File(f);setHash(digest);const r=await request("INVENTORY_ASSET_CHECK_DUPLICATE",{sha256:digest,sizeBytes:f.size,mimeType:f.type,originalName:f.name});
      if((r.exactDuplicates||[]).length)setDup({exact:r.exactDuplicates,possible:[]});else if((r.possibleLegacyDuplicates||[]).length)setDup({exact:[],possible:r.possibleLegacyDuplicates})}
    catch(e){setToast(e.message,true)}finally{setUploading(false)}
  }
  async function openAsset(asset){
    try{
      if(asset.publicUrl){window.open(asset.publicUrl,"_blank","noopener,noreferrer");return}
      const result=await request("INVENTORY_ASSET_ACCESS_URL",{assetId:asset.id,expiresIn:600});
      if(result.url)window.open(result.url,"_blank","noopener,noreferrer");
    }catch(e){setToast(e.message,true)}
  }
  async function upload(allowPossibleDuplicate=false){
    if(!file)return setToast("Choose a file first.",true);if(!root||!folder)return setToast("Choose an Asset Library root and folder.",true);
    try{setUploading(true);setBusy("Uploading to SKANDI Asset Library…");const digest=hash||await sha256File(file);
      const prep=await request("INVENTORY_ASSET_PREPARE_UPLOAD",{file:{name:file.name,type:file.type,size:file.size},sha256:digest,visibility,assetType:assetType||undefined,libraryRoot:root,libraryFolder:folder,librarySubfolder:subfolder,category,brand:context?.brand||"SKANDI",system:context?.system||"Inventory Control",contextSystem:context?.contextSystem||"Inventory Control",contextRecordType:context?.contextRecordType||"",contextRecordId:context?.contextRecordId||"",fieldName:context?.fieldName||"",role:context?.role||category,allowPossibleDuplicate});
      if(prep.duplicate){setDup({exact:prep.exactDuplicates||[],possible:[]});return}if(prep.needsReview){setDup({exact:[],possible:prep.possibleLegacyDuplicates||[]});return}
      const response=await fetch(prep.upload.signedUrl,{method:"PUT",headers:{"content-type":file.type,"cache-control":`max-age=${prep.upload.cacheControl||3600}`,"x-upsert":"false"},body:file});
      if(!response.ok)throw new Error(`Asset upload failed (${response.status}).`);
      const done=await request("INVENTORY_ASSET_FINALIZE_UPLOAD",{requestId:prep.requestId});if(!done.asset)throw new Error("Asset uploaded but could not be registered.");
      setToast(done.duplicate?"That file already existed. Reusing the existing asset.":"Asset uploaded and registered.");await load();
      if(!manageOnly&&onSelect){onSelect(done.asset);onClose()}else{setFile(null);setHash("");setDup(null)}
    }catch(e){setToast(e.message,true)}finally{setBusy("");setUploading(false)}
  }
  const folders=[...new Set(assets.map(a=>text(a.libraryFolder).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const subfolders=[...new Set(assets.filter(a=>!folder||a.libraryFolder===folder).map(a=>text(a.librarySubfolder).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const categories=[...new Set([...ASSET_CATEGORIES,...assets.filter(a=>(!folder||a.libraryFolder===folder)&&(!subfolder||a.librarySubfolder===subfolder)).map(a=>text(a.category).trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
  const folderOptions=optionList([{value:"",label:"All folders"},...folders.map(v=>({value:v,label:v}))],folder);
  const subfolderOptions=optionList([{value:"",label:"All / no subfolder"},...subfolders.map(v=>({value:v,label:v}))],subfolder);
  const categoryOptions=optionList([{value:"",label:"All categories"},...categories.map(v=>({value:v,label:v}))],category);
  const filtered=assets.filter(a=>(!folder||a.libraryFolder===folder)&&(!subfolder||a.librarySubfolder===subfolder)&&(!category||a.category===category)&&(!search||[a.displayName,a.originalName,a.folderPath,a.category,...(a.tags||[])].join(" ").toLowerCase().includes(search.toLowerCase())));
  const pageSize=100,totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),safePage=Math.min(page,totalPages),pageAssets=filtered.slice((safePage-1)*pageSize,safePage*pageSize);
  return html`<${Modal} title=${manageOnly?"SKANDI Asset Library":"Choose from SKANDI Asset Library"} onClose=${onClose} wide=${true}>
    <div className="notice">Existing assets are always shown before upload. Reuse an existing file whenever possible; exact SHA-256 duplicates are blocked.</div>
    <div className="assetfilters" style=$marginTop:"12px"}}>
      <${Field} label="Library Root" type="select" options=${ASSET_ROOTS} value=${root} disabled=${locked} onChange=${v=>{setRoot(v);if(!locked){setFolder("");setSubfolder("");setCategory("")}setPage(1)}}/>
      <${Field} label="Folder" type="select" options=${folderOptions} value=${folder} disabled=${locked} onChange=${v=>{setFolder(v);setSubfolder("");setPage(1)}}/><${Field} label="Subfolder" type="select" options=${subfolderOptions} value=${subfolder} disabled=${locked} onChange=${v=>{setSubfolder(v);setPage(1)}}/><${Field} label="Category" type="select" options=${categoryOptions} value=${category} disabled=${locked} onChange=${v=>{setCategory(v);setPage(1)}}/>
      ${manageOnly?html`<${Field} label="Visibility" type="select" options=${["PUBLIC","PRIVATE"]} value=${visibility} onChange=${v=>{setVisibility(v);setPage(1)}}/>`:null}
      ${manageOnly?html`<${Field} label="File Type" type="select" options=${[{value:"",label:"All"},...["IMAGE","DOCUMENT","FORM","VIDEO","AUDIO","OTHER"]]} value=${assetType} onChange=${v=>{setAssetType(v);setPage(1)}}/>`:null}
      <div className="field full"><label>Search Existing Assets</label><div className="toolbar"><input className="input" value=${search} onInput=${e=>{setSearch(e.target.value);setPage(1)}} placeholder="Name, folder, tag…"/><button className="btn" onClick=${load}>Refresh</button></div></div>
    </div>
    <div className="paneltitle"><span>Available Assets · ${filtered.length}</span><span className="assetfolder">${root}${folder?` → ${folder}`:""}${subfolder?` → ${subfolder}`:""}</span></div>
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${filtered.length} pageSize=${pageSize} onPage=${setPage}/>
    ${pageAssets.length?html`<div className="assetgrid">${pageAssets.map(a=>html`<${AssetCard} asset=${a} onUse=${onSelect} onOpen=${openAsset} manageOnly=${manageOnly}/>` )}</div>`:html`<div className="empty">No existing assets match these filters.</div>`}
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${filtered.length} pageSize=${pageSize} onPage=${setPage}/>
    <div className="assetsection"><div className="uploadzone"><strong>Upload only if the file is not already available</strong>
      ${manageOnly&&!locked?html`<div className="notice">Choose the business folder above, e.g. AIRLINES → British Airways or SKANDI → Marketing.</div>`:null}
      <input className="fileinput" type="file" accept=${assetType==="IMAGE"?"image/*":undefined} onChange=${e=>chooseFile(e.target.files?.[0]||null)}/>
      ${file?html`<div><b>${file.name}</b> · ${humanBytes(file.size)} · ${file.type||"unknown type"}</div>`:null}${uploading?html`<div className="sub">Checking file and Asset Library…</div>`:null}
      ${dup?.exact?.length?html`<div className="dupbox"><b>Exact file already exists.</b><div className="sub">Upload is disabled. Use the existing asset.</div><div className="assetgrid" style=$marginTop:"8px"}}>${dup.exact.map(a=>html`<${AssetCard} asset=${a} onUse=${onSelect} onOpen=${openAsset} manageOnly=${manageOnly}/>` )}</div></div>`:null}
      ${dup?.possible?.length?html`<div className="dupbox"><b>Possible legacy duplicate found.</b><div className="sub">Check these older files before creating another copy.</div><div className="assetgrid" style=$marginTop:"8px"}}>${dup.possible.map(a=>html`<${AssetCard} asset=${a} onUse=${onSelect} onOpen=${openAsset} manageOnly=${manageOnly}/>` )}</div><div className="assetactions"><button className="btn" onClick=${()=>upload(true)}>I checked — upload as new anyway</button></div></div>`:null}
      ${file&&!dup?.exact?.length&&!dup?.possible?.length?html`<button className="btn cyan" disabled=${uploading} onClick=${()=>upload(false)}>Upload to ${visibility==="PRIVATE"?"Private":"Public"} Asset Library</button>`:null}
    </div></div>
  <//>`
}
function AssetField({label,value,assetId,context,onSelect,setBusy,setToast,help=""}){
  const [open,setOpen]=useState(false);
  return html`<div className="field full"><label>${label}</label><div className="assetcurrent">${value?html`<div className="preview"><img src=${value} alt=${label}/></div>`:html`<div className="preview">No asset selected</div>`}
    <div className="toolbar"><button className="btn" onClick=${()=>setOpen(true)}>${value?"Replace / Browse Asset Library":"Browse Asset Library / Upload"}</button>${value?html`<span className="sub">${assetId?"Managed Asset Library file":"Legacy linked image — replace through Asset Library when edited"}</span>`:null}</div>${help?html`<small>${help}</small>`:null}</div>
    ${open?html`<${AssetLibraryModal} context=${{...context,lockedContext:true}} onClose=${()=>setOpen(false)} onSelect=${a=>{onSelect(a);setOpen(false)}} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}
function AssetLibraryPanel({setBusy,setToast}){
  const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState(null);
  async function load(){try{setBusy("Loading Asset Library…");setSnapshot(await request("INVENTORY_ASSET_LIST",{}))}catch(e){setToast(e.message,true)}finally{setBusy("")}}
  useEffect(()=>{load()},[]);
  const assets=snapshot?.assets||[],publicCount=assets.filter(a=>a.visibility==="PUBLIC").length,privateCount=assets.filter(a=>a.visibility==="PRIVATE").length,duplicates=assets.filter(a=>a.isKnownDuplicate).length;
  return html`<div className="card panel"><div className="assetlibraryhero"><div><div className="eyebrow">PLATFORM STANDARD</div><div className="sectiontitle">SKANDI Asset Library</div><div className="sub">Search, upload and manage SKANDI files.</div></div><div className="toolbar"><button className="btn" onClick=${load}>Refresh</button><button className="btn primary" onClick=${()=>setOpen(true)}>Open Library / Upload</button></div></div>
    <div className="stats" style=${{marginTop:"14px"}}><div className="stat"><span>Indexed Assets</span><strong>${assets.length}</strong></div><div className="stat"><span>Public</span><strong>${publicCount}</strong></div><div className="stat"><span>Private</span><strong>${privateCount}</strong></div><div className="stat"><span>Known Duplicate Rows</span><strong>${duplicates}</strong></div><div className="stat"><span>Folder Roots</span><strong>${snapshot?.roots?.length||0}</strong></div></div>
    <div className="notice">New files must be organized by business meaning, e.g. AIRLINES → British Airways, HOTELS → Scandic Continental, DESTINATIONS → Stockholm, or SKANDI → Marketing.</div>
    ${open?html`<${AssetLibraryModal} context=${{libraryRoot:"SKANDI",libraryFolder:"",visibility:"PUBLIC",assetType:""}} manageOnly=${true} onClose=${()=>{setOpen(false);load()}} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}


function RecordEditor({bundle,languages,records,onClose,onSaved,setBusy,setToast}){
  const [draft,setDraft]=useState(()=>clone(bundle));
  const [tab,setTab]=useState("identity");
  const [lang,setLang]=useState(languages?.[0]||"EN");
  const [assetPicker,setAssetPicker]=useState(null);
  const [assetUrl,setAssetUrl]=useState("");const [assetRole,setAssetRole]=useState("GALLERY");const [assetAlt,setAssetAlt]=useState("");
  const rec=draft.record;
  const refs=records||[];
  const update=(path,value)=>setDraft(d=>{const n=clone(d);setPath(n.record,path,value);return n});
  const localized=useMemo(()=>{const a=(draft.localizedContent||[]).map(normalizeLocalized);for(const l of languages||[])if(!a.some(x=>x.language===l))a.push(normalizeLocalized({language:l}));return a},[draft.localizedContent,languages]);
  const currentLang=localized.find(x=>x.language===lang)||localized[0]||normalizeLocalized({language:lang});
  const updateLang=(key,value)=>setDraft(d=>{const rows=(d.localizedContent||[]).map(normalizeLocalized);let i=rows.findIndex(x=>x.language===lang);if(i<0){rows.push(normalizeLocalized({language:lang}));i=rows.length-1}rows[i]={...rows[i],[key]:value};return{...d,localizedContent:rows}});
  const media=(draft.media||[]).map(normalizeMedia);
  const relations=(draft.relations||[]).map(normalizeRelation);
  const catalog=draft.catalog||{catalogType:"NONE",partnerTier:"",searchable:false,featured:false,homepageFeatured:false,searchPriority:rec.sortPriority||100,searchKeywords:[],marketCodes:["ALL"],salesChannels:["WEB"],publicLabel:"",badge:"",validFrom:"",validTo:"",notes:"",active:true};
  const setCatalog=(k,v)=>setDraft(d=>({...d,catalog:{...(d.catalog||catalog),[k]:v}}));
  const parentOptions=[{value:"",label:"None"},...refs.filter(x=>x.id!==rec.id&&["COUNTRY","DESTINATION","AREA"].includes(x.entityType)).map(x=>({value:x.id,label:`${x.entityType} · ${x.name}`}))];
  const supplierOptions=[{value:"",label:"None"},...refs.filter(x=>x.entityType==="SUPPLIER").map(x=>({value:x.id,label:x.name}))];


  const detailKnown=[...knownSectionKeys(rec.entityType,"details"),"logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets","duffel"];
  const commercialKnown=knownSectionKeys(rec.entityType,"commercial");
  const operationsKnown=knownSectionKeys(rec.entityType,"operations");
  const setSection=(key,next)=>setDraft(d=>({...d,record:{...d.record,[key]:next}}));
  function addUrlAsset(){
    const url=text(assetUrl).trim();
    if(!/^https?:\/\//i.test(url)){setToast("Enter a valid https:// or http:// asset URL.",true);return}
    const next=normalizeMedia({role:assetRole||"GALLERY",url,altText:text(assetAlt).trim(),sourceKind:"URL",active:true,sortOrder:(media.length+1)*10,payload:{source:"MANUAL_URL"}});
    setDraft(d=>({...d,media:[...(d.media||[]),next]}));setAssetUrl("");setAssetAlt("");setToast("Asset URL added. Save the record to persist it.");
  }
  function useRecordAsset(index,asset,isNew=false){
    setDraft(d=>{
      const rows=(d.media||[]).map(normalizeMedia);
      const prior=isNew?normalizeMedia({role:"GALLERY",sortOrder:(rows.length+1)*10}):rows[index];
      const next={...prior,url:asset.publicUrl||asset.previewUrl||"",storageBucket:asset.bucket,storagePath:asset.storagePath,sourceKind:"ASSET_LIBRARY",altText:prior.altText||asset.altText||asset.displayName||"",payload:{...(prior.payload||{}),assetId:asset.id,assetCode:asset.assetCode}};
      if(isNew)rows.push(next);else rows[index]=next;
      return{...d,media:rows};
    });
    setAssetPicker(null);
  }
  async function save(status){
    try{
      setBusy("Saving complete record bundle…");
      const payload=clone(draft);
      payload.record.status=status;
      payload.record.details={...(payload.record.details||{})};
      for(const key of ["logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets"])delete payload.record.details[key];
      payload.localizedContent=localized;
      payload.media=media;
      payload.relations=relations;
      payload.catalog=catalog.catalogType==="NONE"?{...catalog,catalogType:"NONE"}:catalog;
      const result=await request("INVENTORY_V9_SAVE_BUNDLE",{bundle:payload});
      const saved=result?.bundle?.record||result?.record||payload.record;
      const savedMedia=result?.bundle?.media||payload.media||[];
      for(const m of savedMedia){const assetId=m?.payload?.assetId||m?.assetId;if(assetId&&saved?.id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId,system:"Inventory Control",recordType:saved.entityType||rec.entityType,recordId:saved.id,usageRole:m.role||m.media_type||"MEDIA",fieldName:"inventory_media_assets"})}catch(_){}}
      onSaved(result);setToast("Record, content, media, relations, catalog and Asset Library links saved together.");onClose();
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }


  const tabs=["identity","details","commercial","operations","content","media","relations","catalog","publishing"];
  return html`<${Modal} title=${`${rec.entityType} · ${rec.name||"New record"}`} onClose=${onClose} wide=${true}
    actions=${html`<button className="btn small" onClick=${()=>save(rec.status||"DRAFT")}>Save</button><button className="btn small" onClick=${()=>save("REVIEW")}>Review</button><button className="btn small cyan" onClick=${()=>save("PUBLISHED")}>Publish</button>`}>
    <div className="tabs">${tabs.map(t=>html`<button className=${`tab ${tab===t?"active":""}`} onClick=${()=>setTab(t)}>${t[0].toUpperCase()+t.slice(1)}</button>`)}</div>
    ${tab==="identity"?html`<div className="formgrid three">
      <${Field} label="Record Type" value=${rec.entityType} disabled=${true}/>
      <${Field} label=${rec.entityType==="AIRPORT"?"IATA Code":rec.entityType==="AIRLINE"?"IATA Code":"System Code"} value=${rec.code} onChange=${v=>update("code",v)}/>
      <${Field} label="Master Name / Title" value=${rec.name} onChange=${v=>update("name",v)}/>
      <${Field} label="URL Slug" value=${rec.slug} onChange=${v=>update("slug",v)} help="Leave blank to generate from the title."/>
      <${Field} label="Public ID" value=${rec.publicId} onChange=${()=>{}} disabled=${true} help=${rec.id?"Assigned by SKANDI TRAVELS.":"Assigned when the record is saved."}/>
      <${Field} label="Status" type="select" options=${STATUS} value=${rec.status||"DRAFT"} onChange=${v=>update("status",v)}/>
      <${Field} label="Sort Priority" type="number" value=${rec.sortPriority} onChange=${v=>update("sortPriority",v)}/>
      ${["DESTINATION","AREA"].includes(rec.entityType)?html`<${Field} label="Parent Geography" type="select" options=${parentOptions} value=${rec.parentEntityId||""} onChange=${v=>update("parentEntityId",v)} />`:null}
      ${SELLABLE.has(rec.entityType)?html`<${Field} label="Supplier" type="select" options=${supplierOptions} value=${rec.supplierEntityId||""} onChange=${v=>update("supplierEntityId",v)} />`:null}
      <${Toggle} label="Active" value=${rec.active!==false} onChange=${v=>update("active",v)}/>
      <${Toggle} label="Customer Visible" value=${rec.customerVisible===true} onChange=${v=>update("customerVisible",v)}/>
      <${Toggle} label="Staff Visible" value=${rec.staffVisible!==false} onChange=${v=>update("staffVisible",v)}/>
      <${Toggle} label="ALTEA Visible" value=${rec.alteaVisible!==false} onChange=${v=>update("alteaVisible",v)}/>
    </div>`:null}
    ${tab==="details"?html`<div>
      <div className="notice">Complete the fields needed for this record.</div>
      <div style=${{marginTop:"12px"}}><${ExplicitSchemaEditor} type=${rec.entityType} section="details" record=${rec} update=${update} records=${refs}/></div>
      <div className="hr"></div><div className="sectiontitle">Additional Stored Fields</div>
      <${SmartObjectEditor} value=${rec.details||{}} exclude=${detailKnown} onChange=${v=>setSection("details",v)}/>
    </div>`:null}
    ${tab==="commercial"?html`<div>
      <${ExplicitSchemaEditor} type=${rec.entityType} section="commercial" record=${rec} update=${update} records=${refs}/>
      <div className="hr"></div><div className="sectiontitle">Additional Commercial Fields</div>
      <${SmartObjectEditor} value=${rec.commercial||{}} exclude=${commercialKnown} onChange=${v=>setSection("commercial",v)}/>
    </div>`:null}
    ${tab==="operations"?html`<div>
      <${ExplicitSchemaEditor} type=${rec.entityType} section="operations" record=${rec} update=${update} records=${refs}/>
      <div className="hr"></div><div className="sectiontitle">Additional Operational Fields</div>
      <${SmartObjectEditor} value=${rec.operations||{}} exclude=${operationsKnown} onChange=${v=>setSection("operations",v)}/>
    </div>`:null}
    ${tab==="content"?html`<div>
      <div className="langtabs">${languages.map(l=>html`<button className=${`lang ${lang===l?"active":""}`} onClick=${()=>setLang(l)}>${l}</button>`)}</div>
      <div className="formgrid">
        <${Field} label="Page Title" value=${currentLang.title} onChange=${v=>updateLang("title",v)}/>
        <${Field} label="Eyebrow" value=${currentLang.eyebrow} onChange=${v=>updateLang("eyebrow",v)}/>
        <${Field} label="Short Description" type="textarea" value=${currentLang.shortDescription} onChange=${v=>updateLang("shortDescription",v)} full=${true}/>
        <${Field} label="Full Description" type="textarea" value=${currentLang.fullDescription} onChange=${v=>updateLang("fullDescription",v)} full=${true}/>
        <${ListField} key=${lang} label="Highlights — one per line" value=${currentLang.highlights} onChange=${v=>updateLang("highlights",v)}/>
        <${Field} label="Important Information" type="textarea" value=${currentLang.importantInformation} onChange=${v=>updateLang("importantInformation",v)}/>
        <${Field} label="SEO Title" value=${currentLang.seoTitle} onChange=${v=>updateLang("seoTitle",v)}/>
        <${Field} label="SEO Description" type="textarea" value=${currentLang.seoDescription} onChange=${v=>updateLang("seoDescription",v)}/>
      </div>
    </div>`:null}
    ${tab==="media"?html`<div>
      <div className="paneltitle"><span>Assets</span><button className="btn small" onClick=${()=>setAssetPicker({index:-1,isNew:true,context:assetContextForRecord(rec,"GALLERY")})}>+ Browse / Upload Asset</button></div>
      <div className="notice">Choose an image from Asset Library or add an image link. Supplier-managed images are updated during refresh.</div>
      <div className="asseturladd"><${Field} label="Asset URL" type="url" value=${assetUrl} onChange=${setAssetUrl}/><${Field} label="Role" type="select" options=${["PRIMARY","HERO","CARD","MOBILE","GALLERY","OG","LOGO","MAP","ROOM","THUMBNAIL"]} value=${assetRole} onChange=${setAssetRole}/><${Field} label="Alt Text" value=${assetAlt} onChange=${setAssetAlt}/><button className="btn primary" onClick=${addUrlAsset}>Add URL Asset</button></div>
      ${media.length?media.map((m,i)=>{const providerOwned=(m.payload?.provider||m.source)==="DUFFEL";return html`<div className=${`mediaitem ${providerOwned?"providerowned":""}`}><div className="formgrid three">
        <${Field} label="Role" type="select" options=${["PRIMARY","HERO","CARD","MOBILE","GALLERY","OG","LOGO","MAP","ROOM","THUMBNAIL"]} value=${m.role} disabled=${providerOwned} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],role:v};return{...d,media:x}})}/>
        <${Field} label="Alt Text" value=${m.altText} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],altText:v};return{...d,media:x}})}/>
        <${Field} label="Caption" value=${m.caption||""} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],caption:v};return{...d,media:x}})}/>
        <${Field} label="Credit" value=${m.credit||""} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],credit:v};return{...d,media:x}})}/>
        <${Field} label="Focal X %" type="number" value=${m.focalX??""} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],focalX:v};return{...d,media:x}})}/>
        <${Field} label="Focal Y %" type="number" value=${m.focalY??""} onChange=${v=>setDraft(d=>{const x=[...(d.media||[])];x[i]={...x[i],focalY:v};return{...d,media:x}})}/>
      </div><div className="assetcurrent" style=${{marginTop:"8px"}}>${m.url?html`<div className="preview"><img src=${m.url} alt=${m.altText||""}/></div>`:html`<div className="preview">No asset selected</div>`}<div className="toolbar">${providerOwned?html`<span className="providersource">${catalog.catalogType==="SKANDI_PARTNER"?"SKANDI Partner-managed image":"Supplier-managed image"}</span>`:html`<button className="btn small" onClick=${()=>setAssetPicker({index:i,isNew:false,context:assetContextForRecord(rec,m.role||"GALLERY")})}>Replace / Browse Asset Library</button>`}<span className="sub">${m.assetId||m.sourceKind==="ASSET_LIBRARY"?"Managed Asset Library file":m.sourceKind==="URL"?"URL asset":"Linked image"}</span>${providerOwned?null:html`<button className="btn small danger" onClick=${()=>setDraft(d=>({...d,media:(d.media||[]).filter((_,x)=>x!==i)}))}>Remove from record</button>`}</div></div></div>`}):html`<div className="empty">No assets attached. Add a URL or browse the Asset Library.</div>`}
      ${assetPicker?html`<${AssetLibraryModal} context=${{...assetPicker.context,lockedContext:true}} onClose=${()=>setAssetPicker(null)} onSelect=${asset=>useRecordAsset(assetPicker.index,asset,assetPicker.isNew)} setBusy=${setBusy} setToast=${setToast}/>`:null}
    </div>`:null}
    ${tab==="relations"?html`<div>
      <div className="paneltitle"><span>Relations</span><button className="btn small" onClick=${()=>setDraft(d=>({...d,relations:[...(d.relations||[]),normalizeRelation({})]}))}>+ Add Relation</button></div>
      ${relations.length?relations.map((r,i)=>html`<div className="relitem"><div className="formgrid three">
        <${Field} label="Relation Type" value=${r.relationType} onChange=${v=>setDraft(d=>{const a=[...(d.relations||[])];a[i]={...a[i],relationType:v};return{...d,relations:a}})}/>
        <${Field} label="Target Record" type="select" options=${[{value:"",label:"Choose…" },...refs.filter(x=>x.id!==rec.id).map(x=>({value:x.id,label:`${x.entityType} · ${x.name}`}))]} value=${r.targetEntityId||r.targetRecordId||""} onChange=${v=>setDraft(d=>{const a=[...(d.relations||[])];const target=refs.find(x=>x.id===v);a[i]={...a[i],targetEntityId:target&&!["AIRPORT","AIRLINE"].includes(target.entityType)?v:"",targetRecordType:target&&["AIRPORT","AIRLINE"].includes(target.entityType)?target.entityType:"",targetRecordId:target&&["AIRPORT","AIRLINE"].includes(target.entityType)?v:""};return{...d,relations:a}})}/>
        <button className="btn danger" onClick=${()=>setDraft(d=>({...d,relations:(d.relations||[]).filter((_,x)=>x!==i)}))}>Remove</button>
      </div></div>`):html`<div className="empty">No relations.</div>`}
    </div>`:null}
    ${tab==="catalog"?html`<div className="formgrid three">
      <${Field} label="Website Placement" type="select" options=${[{value:"NONE",label:"None"},{value:"SKANDI_COLLECTION",label:"SKANDI TRAVELS"},{value:"SKANDI_PARTNER",label:"SKANDI Partner"}]} value=${catalog.catalogType||"NONE"} onChange=${v=>setCatalog("catalogType",v)}/>
      <${Field} label="Partner Tier" value=${catalog.partnerTier||""} onChange=${v=>setCatalog("partnerTier",v)}/>
      <${Field} label="Search Priority" type="number" value=${catalog.searchPriority??100} onChange=${v=>setCatalog("searchPriority",v)}/>
      <${Toggle} label="Searchable" value=${catalog.searchable===true} onChange=${v=>setCatalog("searchable",v)}/>
      <${Toggle} label="Featured" value=${catalog.featured===true} onChange=${v=>setCatalog("featured",v)}/>
      <${Toggle} label="Homepage Featured" value=${catalog.homepageFeatured===true} onChange=${v=>setCatalog("homepageFeatured",v)}/>
      <${Field} label="Public Label" value=${catalog.publicLabel||""} onChange=${v=>setCatalog("publicLabel",v)}/>
      <${Field} label="Badge" value=${catalog.badge||""} onChange=${v=>setCatalog("badge",v)}/>
      <${ListField} label="Search Keywords — comma separated" value=${catalog.searchKeywords} separator=", " onChange=${v=>setCatalog("searchKeywords",v)} full=${true}/>
      <${ListField} label="Market Codes — comma separated" value=${catalog.marketCodes} separator=", " onChange=${v=>setCatalog("marketCodes",v)}/>
      <${ListField} label="Sales Channels — comma separated" value=${catalog.salesChannels} separator=", " onChange=${v=>setCatalog("salesChannels",v)}/>
      <${Toggle} label="Active Placement" value=${catalog.active!==false} onChange=${v=>setCatalog("active",v)}/>
    </div>`:null}
    ${tab==="publishing"?html`<div>
      <div className="formgrid three">
        <${Field} label="SEO Title" value=${rec.seo?.title||rec.seo?.seoTitle||""} onChange=${v=>update("seo.title",v)}/>
        <${Field} label="Website Address" type="url" value=${rec.seo?.canonicalUrl||""} onChange=${v=>update("seo.canonicalUrl",v)}/>
        <${Toggle} label="Exclude from Search Engines" value=${rec.seo?.noIndex===true} onChange=${v=>update("seo.noIndex",v)}/>
        <${Field} label="SEO Description" type="textarea" value=${rec.seo?.description||rec.seo?.seoDescription||""} onChange=${v=>update("seo.description",v)} full=${true}/>
        <${ListField} label="SEO Keywords — one per line" value=${rec.seo?.keywords} onChange=${v=>update("seo.keywords",v)}/>
        <${Field} label="Review Status" type="select" options=${SMART_ENUMS.reviewstatus} value=${rec.publication?.reviewStatus||"NOT_REVIEWED"} onChange=${v=>update("publication.reviewStatus",v)}/>
        <${Field} label="Publish Date" type="date" value=${rec.publication?.publishAt||""} onChange=${v=>update("publication.publishAt",v)}/>
        <${Field} label="Unpublish Date" type="date" value=${rec.publication?.unpublishAt||""} onChange=${v=>update("publication.unpublishAt",v)}/>
        <${Field} label="Content Owner" value=${rec.publication?.owner||""} onChange=${v=>update("publication.owner",v)}/>
        <${Field} label="Approved By" value=${rec.publication?.approvedBy||""} onChange=${v=>update("publication.approvedBy",v)}/>
        <${Field} label="Source" type="select" options=${(smartOptions("source",rec.source||"SKANDI")||[]).map(value=>({value,label:sourceDisplayLabel(value)}))} value=${rec.source||"SKANDI"} onChange=${v=>update("source",v)}/>
        <${Field} label="Source Reference" value=${rec.sourceReference||""} onChange=${v=>update("sourceReference",v)}/>
      </div>
      <div className="hr"></div><div className="sectiontitle">Additional SEO Fields</div>
      <${SmartObjectEditor} value=${rec.seo||{}} exclude=${["title","seoTitle","canonicalUrl","noIndex","description","seoDescription","keywords"]} onChange=${v=>setSection("seo",v)}/>
      <div className="hr"></div><div className="sectiontitle">Additional Publication Fields</div>
      <${SmartObjectEditor} value=${rec.publication||{}} exclude=${["reviewStatus","publishAt","unpublishAt","owner","approvedBy"]} onChange=${v=>setSection("publication",v)}/>
    </div>`:null}
  <//>`;
}




function safeUrl(url){const v=text(url);return /^https?:\/\//i.test(v)?v:""}
function ProviderDetailGrid({resource,type}){
  const rows=[];
  const add=(label,value,kind="text")=>{if(value===undefined||value===null||value===""||(Array.isArray(value)&&!value.length))return;rows.push({label,value,kind})};
  add("Supplier Reference",resource?.id);
  add("Name",resource?.name);
  add("IATA code",resource?.iataCode);
  add("ICAO code",resource?.icaoCode);
  add("Country",resource?.iataCountryCode||resource?.location?.address?.countryCode);
  add("City",resource?.cityName||resource?.location?.address?.cityName);
  add("Time zone",resource?.timeZone);
  add("Latitude",resource?.latitude??resource?.location?.latitude);
  add("Longitude",resource?.longitude??resource?.location?.longitude);
  add("Rating",resource?.rating);
  add("Review score",resource?.reviewScore);
  add("Review count",resource?.reviewCount);
  add("Brand",resource?.brand?.name);
  add("Brand ID",resource?.brand?.id);
  add("Chain",resource?.chain?.name);
  add("Chain ID",resource?.chain?.id);
  add("Loyalty programme",resource?.supportedLoyaltyProgramme);
  add("Phone",resource?.phoneNumber);
  add("Email",resource?.email);
  add("Conditions of carriage",resource?.conditionsOfCarriageUrl,"url");
  add("Logo symbol",resource?.logoSymbolUrl,"url");
  add("Logo lockup",resource?.logoLockupUrl,"url");
  add("Airports",Array.isArray(resource?.airports)?resource.airports.map(x=>`${x.iataCode||""} ${x.name||""}`.trim()).join(", "):"");
  add("Address",resource?.location?.address?[resource.location.address.lineOne,resource.location.address.cityName,resource.location.address.region,resource.location.address.postalCode,resource.location.address.countryCode].filter(Boolean).join(", "):"");
  return html`<div className="detailgrid">${rows.map(r=>html`<div className="detailcell"><small>${r.label}</small><div>${r.kind==="url"&&safeUrl(r.value)?html`<a href=${r.value} target="_blank" rel="noreferrer">${r.value}</a>`:text(r.value)}</div></div>`)}</div>`
}

function ProviderWorkspace({boot,setBoot,setBusy,setToast,masterFilter,setView}){
  const [mode,setMode]=useState("collection");
  const [resourceType,setResourceType]=useState("HOTEL");
  const [query,setQuery]=useState("");
  const [results,setResults]=useState([]);
  const [detail,setDetail]=useState(null);
  const [editor,setEditor]=useState(null);
  const [destinationId,setDestinationId]=useState("");
  const [areaId,setAreaId]=useState("");
  const [countryId,setCountryId]=useState("");
  const [rates,setRates]=useState([]);
  const [rateEdit,setRateEdit]=useState(null);
  const [rateLookup,setRateLookup]=useState("");
  const [rateLookupResults,setRateLookupResults]=useState([]);
  const destinations=(boot.records||[]).filter(r=>r.entityType==="DESTINATION"&&r.status!=="ARCHIVED");
  const areas=(boot.records||[]).filter(r=>r.entityType==="AREA"&&r.status!=="ARCHIVED");
  const countries=(boot.records||[]).filter(r=>r.entityType==="COUNTRY"&&r.status!=="ARCHIVED");
  const typeOptions=[["HOTEL","Hotels"],["AIRLINE","Airlines"],["AIRPORT","Airports"],["DESTINATION","Destinations / Cities"],["AIRCRAFT","Aircraft reference"]];
  const providerMatchesScope=!masterFilter||["HOTEL","AIRLINE","AIRPORT","DESTINATION"].includes(masterFilter);
  useEffect(()=>{
    if(masterFilter&&masterFilter!=="HOTEL")setMode("collection");
    if(["HOTEL","AIRLINE","AIRPORT","DESTINATION"].includes(masterFilter)){
      setResourceType(masterFilter);setResults([]);setDetail(null);
    }
  },[masterFilter]);


  async function search(){
    if(!providerMatchesScope)return setToast("Select Hotels, Airlines, Airports, Destinations or All to search suppliers.",true);
    if(resourceType==="HOTEL"&&query.trim().length<3)return setToast("Enter at least 3 characters for a hotel search.",true);
    if(["AIRPORT","DESTINATION"].includes(resourceType)&&!query.trim())return setToast("Enter an airport, city or IATA code.",true);
    try{setBusy(`Searching ${resourceType.toLowerCase()}…`);const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60});setResults(r.items||[]);setDetail(null);if(!(r.items||[]).length)setToast("No matching results found.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function inspect(item){
    try{setBusy("Loading supplier details…");const r=await request("INVENTORY_PROVIDER_GET_RESOURCE",{resourceType:item.entityType,providerId:item.providerId});setDetail(r)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function openExisting(item){
    const existing=item?.existingRecord;if(!existing?.id)return;
    if(item.entityType==="HOTEL"){setView("property");return}
    try{setBusy("Opening record…");const r=await request("INVENTORY_V9_GET_RECORD",{id:existing.id,entityType:item.entityType});setEditor(r)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function importItem(item,{linkExisting=false}={}){
    if(item.entityType==="AIRCRAFT")return setToast("Aircraft is reference-only here. Use Aircraft & Cabin Studio for SKANDI aircraft configuration.",true);
    if(item.importSupported===false)return setToast("This record cannot be added.",true);
    if(linkExisting&&!confirm(`Link ${item.name} to the existing SKANDI ${item.entityType.toLowerCase()} record?`))return;
    if(!linkExisting&&!confirm(`Add ${item.name} to Travel Inventory as a draft?`))return;
    const payload={resourceType:item.entityType,providerId:item.providerId,linkExisting};
    if(item.entityType==="HOTEL"){if(destinationId)payload.destinationId=destinationId;if(areaId)payload.areaId=areaId}
    if(item.entityType==="DESTINATION"&&countryId)payload.parentEntityId=countryId;
    try{
      setBusy(linkExisting?"Linking supplier record…":"Adding to Travel Inventory…");
      const r=await request("INVENTORY_PROVIDER_IMPORT",payload);
      if(r.conflict){setToast("A matching SKANDI record already exists. Use Link Supplier instead.",true);return}
      setToast(r.alreadyExists?"This record is already in Travel Inventory.":(r.linked?"Supplier information linked to the SKANDI record.":"Added to Travel Inventory as a draft."));
      const record=r.bundle?.record||r.bundle?.bundle?.record;
      if(record?.id){
        if(item.entityType==="HOTEL"){
          const snapshot=await request("INVENTORY_V9_REFRESH",{});
          setBoot(snapshot);
          setView("property");
        }else{const full=await request("INVENTORY_V9_GET_RECORD",{id:record.id,entityType:item.entityType});setEditor(full)}
      }
      const refreshed=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60});setResults(refreshed.items||[]);
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function refreshSource(item){
    const existing=item?.existingRecord;if(!existing?.id)return;
    if(!confirm(`Update supplier details for ${existing.name||item.name}? SKANDI edits will be kept.`))return;
    try{setBusy("Updating supplier details…");await request("INVENTORY_PROVIDER_REFRESH",{entityType:item.entityType,id:existing.id});setToast("Supplier details updated. SKANDI edits were kept.");const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60});setResults(r.items||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function loadRates(){
    try{setBusy("Loading negotiated rates…");const r=await request("INVENTORY_NEGOTIATED_RATES_LIST",{limit:200});setRates(r.items||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  useEffect(()=>{if(mode==="rates"&&!rates.length)loadRates()},[mode]);
  function newRate(){setRateEdit({id:"",displayName:"",rateAccessCode:"",liveMode:false,scope:"accommodations",chainId:"",accommodationIds:[]})}
  async function editRate(row){
    try{setBusy("Loading negotiated rate…");const r=await request("INVENTORY_NEGOTIATED_RATE_GET",{id:row.id});const x=r.item||row;setRateEdit({...x,scope:x.chainId?"chain":"accommodations",accommodationIds:x.accommodationIds||[]})}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveRate(){
    const x=rateEdit||{};const payload={id:x.id,displayName:x.displayName,rateAccessCode:x.rateAccessCode};
    if(x.scope==="chain")payload.chainId=x.chainId;else payload.accommodationIds=x.accommodationIds||[];
    try{setBusy(x.id?"Updating negotiated rate…":"Creating negotiated rate…");await request(x.id?"INVENTORY_NEGOTIATED_RATE_UPDATE":"INVENTORY_NEGOTIATED_RATE_CREATE",payload);setRateEdit(null);setRateLookupResults([]);setToast(x.id?"Negotiated rate updated.":"Negotiated rate created.");await loadRates()}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function deleteRate(row){
    if(!confirm(`Delete negotiated rate ${row.displayName}? This changes the supplier rate setup.`))return;
    try{setBusy("Deleting negotiated rate…");await request("INVENTORY_NEGOTIATED_RATE_DELETE",{id:row.id});setToast("Negotiated rate deleted.");await loadRates()}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function searchRateHotels(){
    if(rateLookup.trim().length<3)return setToast("Enter at least 3 characters to find a hotel.",true);
    try{setBusy("Searching hotels…");const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType:"HOTEL",query:rateLookup.trim(),limit:25});setRateLookupResults(r.items||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function chooseRateHotel(item,scope){
    try{
      setBusy("Loading hotel source details…");const r=await request("INVENTORY_PROVIDER_GET_RESOURCE",{resourceType:"HOTEL",providerId:item.providerId});const hotel=r.resource||{};
      if(scope==="chain"){
        if(!hotel.chain?.id)return setToast("No chain reference was found for this hotel.",true);
        setRateEdit(x=>({...x,scope:"chain",chainId:hotel.chain.id,accommodationIds:[]}));setToast(`Using chain ${hotel.chain.name||hotel.chain.id}.`)
      }else{
        setRateEdit(x=>({...x,scope:"accommodations",chainId:"",accommodationIds:Array.from(new Set([...(x.accommodationIds||[]),item.providerId]))}));setToast(`${item.name} added to the negotiated-rate scope.`)
      }
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  function removeAccommodation(id){setRateEdit(x=>({...x,accommodationIds:(x.accommodationIds||[]).filter(v=>v!==id)}))}


  const detailItem=detail?.item||null, detailResource=detail?.resource||null;
  return html`<div>
    <div className="providerhero"><div><h2>Supplier Directory</h2><p>Find and manage supplier records.</p></div></div>
    <div className="tabs">${[["collection","Add to Inventory"],["rates","Negotiated Hotel Rates"]].map(([k,l])=>html`<button className=${`tab ${mode===k?"active":""}`} disabled=${k==="rates"&&Boolean(masterFilter)&&masterFilter!=="HOTEL"} onClick=${()=>setMode(k)}>${l}</button>`)}</div>
    ${!providerMatchesScope?html`<div className="notice warn">Select a supported category to search suppliers. Hotels are managed in Property Director.</div>`:null}


    ${mode==="collection"?html`<div className="grid">
      <div className="card panel"><div className="paneltitle"><span>Find a Supplier</span><span className="matchtag duffel">Supplier</span></div>
        <div className="formgrid three"><${Field} label="Resource type" type="select" value=${resourceType} options=${typeOptions.map(([value,label])=>({value,label}))} disabled=${Boolean(masterFilter)} onChange=${v=>{setResourceType(v);setResults([]);setDetail(null)}}/><${Field} label="Search" full=${true} value=${query} onChange=${setQuery} help=${resourceType==="HOTEL"?"Hotel name, city or property search term":"Name, city, IATA/ICAO or aircraft code"}/><div className="field"><label>Search Supplier</label><button className="btn primary" disabled=${!providerMatchesScope} onClick=${search}>Search</button></div></div>
        ${resourceType==="DESTINATION"?html`<div className="scopebox" style=${{marginTop:"10px"}}><div className="sectiontitle">Import geography</div><div className="field"><label>Parent country for new SKANDI destination</label><select className="select" value=${countryId} onChange=${e=>setCountryId(e.target.value)}><option value="">No parent yet · keep Draft</option>${countries.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div></div>`:null}
        ${resourceType==="HOTEL"?html`<div className="scopebox" style=${{marginTop:"10px"}}><div className="sectiontitle">Optional SKANDI geography</div><div className="formgrid"><div className="field"><label>Destination</label><select className="select" value=${destinationId} onChange=${e=>setDestinationId(e.target.value)}><option value="">Assign later</option>${destinations.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div><div className="field"><label>Area / Resort</label><select className="select" value=${areaId} onChange=${e=>setAreaId(e.target.value)}><option value="">Assign later</option>${areas.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div></div></div>`:null}
      </div>
      <div className="card panel"><div className="paneltitle"><span>Search results</span><span className="pill">${results.length}</span></div>
        ${results.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Resource</th><th>Code</th><th>Supplier Reference</th><th>Status</th><th></th></tr></thead><tbody>${results.map(item=>html`<tr><td><div className="providerresult"><div className="providerlogo">${item.preview?.logoSymbolUrl?html`<img src=${item.preview.logoSymbolUrl}/>`:html`<b>${item.code||item.entityType.slice(0,3)}</b>`}</div><div><b>${item.name||"Unnamed resource"}</b><div className="sub">${item.secondary||resourceTypeDisplay(item.entityType||item.providerResourceType)}</div></div></div></td><td><b>${item.code||"—"}</b></td><td>${item.providerId}</td><td>${item.alreadyInSkandiCollection?html`<span className="matchtag collection">${item.existingRecord?.collectionType==="SKANDI_PARTNER"?"SKANDI Partner":"In Inventory"}</span>`:item.canonicalMatch?html`<span className="matchtag match">Existing record</span>`:item.importSupported===false?html`<span className="matchtag block">Reference only</span>`:html`<span className="matchtag duffel">${item.existingRecord?.collectionType==="SKANDI_PARTNER"?"SKANDI Partner":"Supplier only"}</span>`}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>inspect(item)}>Details</button>${item.alreadyInSkandiCollection?html`<button className="btn small" onClick=${()=>openExisting(item)}>Open</button><button className="btn small" onClick=${()=>refreshSource(item)}>Refresh</button>`:item.canonicalMatch?html`<button className="btn small cyan" onClick=${()=>importItem(item,{linkExisting:true})}>Link Supplier</button>`:item.importSupported!==false?html`<button className="btn small primary" onClick=${()=>importItem(item)}>Add to Inventory</button>`:null}</div></td></tr>`)}</tbody></table></div>`:html`<div className="empty">Search Supplier to find hotels, airlines, airports, destinations/cities or aircraft references.</div>`}
      </div>
    </div>`:null}


    ${mode==="rates"?html`<div className="grid"><div className="card panel"><div className="paneltitle"><span>Negotiated hotel rates</span><div className="toolbar"><button className="btn" onClick=${loadRates}>Refresh</button><button className="btn primary" onClick=${newRate}>+ Negotiated Rate</button></div></div><div className="notice">Manage negotiated hotel rates.</div><div className="tablewrap" style=${{marginTop:"12px"}}><table className="table"><thead><tr><th>Display name</th><th>RAC</th><th>Environment</th><th>Scope</th><th>Supplier Reference</th><th></th></tr></thead><tbody>${rates.length?rates.map(r=>html`<tr><td><b>${r.displayName}</b></td><td>${r.rateAccessCode}</td><td>${r.liveMode?"LIVE":"TEST"}</td><td>${r.chainId?`Chain · ${r.chainId}`:`${(r.accommodationIds||[]).length} accommodation(s)`}</td><td>${r.id}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>editRate(r)}>Edit</button><button className="btn small danger" onClick=${()=>deleteRate(r)}>Delete</button></div></td></tr>`):html`<tr><td colSpan="6"><div className="empty">No negotiated rates found.</div></td></tr>`}</tbody></table></div></div></div>`:null}


    ${detail?html`<${Modal} title=${`Supplier Details · ${detailItem?.name||detailResource?.name||resourceType}`} onClose=${()=>setDetail(null)} actions=${html`<button className="btn" onClick=${()=>setDetail(null)}>Close</button>`}><div className="notice">Review the supplier details before adding or linking the record.</div><div className="hr"></div><${ProviderDetailGrid} resource=${detailResource||detailItem?.preview||{}} type=${detail?.entityType||resourceType}/>${detailResource?.description?html`<div><div className="hr"></div><div className="sectiontitle">Supplier description</div><div className="notice">${detailResource.description}</div></div>`:null}</${Modal}>`:null}


    ${editor&&editor?.record?.entityType!=="HOTEL"&&editor?.bundle?.record?.entityType!=="HOTEL"?html`<${RecordEditor} bundle=${editor.bundle||editor} languages=${boot.languages||["EN"]} records=${boot.records||[]} onClose=${()=>setEditor(null)} onSaved=${()=>{}} setBusy=${setBusy} setToast=${setToast}/>`:null}


    ${rateEdit?html`<${Modal} title=${rateEdit.id?"Edit Negotiated Hotel Rate":"Create Negotiated Hotel Rate"} onClose=${()=>{setRateEdit(null);setRateLookupResults([])}} actions=${html`<button className="btn" onClick=${()=>{setRateEdit(null);setRateLookupResults([])}}>Cancel</button><button className="btn primary" onClick=${saveRate}>${rateEdit.id?"Save Changes":"Create Rate"}</button>`}><div className="formgrid three"><${Field} label="Display name" value=${rateEdit.displayName} onChange=${v=>setRateEdit(x=>({...x,displayName:v}))}/><${Field} label="Rate access code (RAC)" value=${rateEdit.rateAccessCode} disabled=${Boolean(rateEdit.id)} onChange=${v=>setRateEdit(x=>({...x,rateAccessCode:v.toUpperCase()}))} help=${rateEdit.id?"The rate access code cannot be changed after creation.":"Provided by the hotel/chain."}/><${Field} label="Scope" type="select" value=${rateEdit.scope} options=${[{value:"accommodations",label:"Specific accommodations"},{value:"chain",label:"Hotel chain"}]} onChange=${v=>setRateEdit(x=>({...x,scope:v,chainId:v==="chain"?x.chainId:"",accommodationIds:v==="accommodations"?x.accommodationIds:[]}))}/></div>
      <div className="scopebox" style=${{marginTop:"12px"}}><div className="sectiontitle">Find hotel / chain</div><div className="filters"><div className="field grow"><label>Hotel search</label><input className="input" value=${rateLookup} onInput=${e=>setRateLookup(e.target.value)} placeholder="Search hotel or chain"/></div><button className="btn" onClick=${searchRateHotels}>Search hotels</button></div>${rateLookupResults.length?html`<div className="tablewrap" style=${{marginTop:"10px"}}><table className="table"><thead><tr><th>Hotel</th><th>Supplier Reference</th><th></th></tr></thead><tbody>${rateLookupResults.map(item=>html`<tr><td><b>${item.name}</b><div className="sub">${item.secondary}</div></td><td>${item.providerId}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>chooseRateHotel(item,"accommodations")}>Add Hotel</button><button className="btn small" onClick=${()=>chooseRateHotel(item,"chain")}>Use Its Chain</button></div></td></tr>`)}</tbody></table></div>`:null}</div>
      ${rateEdit.scope==="chain"?html`<div className="field" style=${{marginTop:"12px"}}><label>Chain Reference</label><input className="input" value=${rateEdit.chainId||""} onInput=${e=>setRateEdit(x=>({...x,chainId:e.target.value}))} placeholder="chn_…"/><small>Choose a hotel to use its chain.</small></div>`:html`<div style=${{marginTop:"12px"}}><${ListField} label="Hotel References" value=${rateEdit.accommodationIds} splitPattern=${/[\r\n,]+/} onChange=${v=>setRateEdit(x=>({...x,accommodationIds:v}))} placeholder="acc_… one per line"/><div className="selectedlist">${(rateEdit.accommodationIds||[]).map(id=>html`<span className="selectedchip">${id}<button onClick=${()=>removeAccommodation(id)}>×</button></span>`)}</div></div>`}
      <div className="notice" style=${{marginTop:"12px"}}>Enter a name and rate access code, then choose a hotel or chain.</div></${Modal}>`:null}
  </div>`
}


function MasterRecords({boot,setBoot,setBusy,setToast,masterFilter,setMasterFilter,setView}){
  const type=masterFilter;
  const setType=next=>{setMasterFilter(next);if(next==="HOTEL")setView("property")};
  useEffect(()=>{if(type==="HOTEL")setView("property")},[type,setView]);
  const [tourSubtype,setTourSubtype]=useState("");
  const [statusFilter,setStatusFilter]=useState("");
  const [customerFilter,setCustomerFilter]=useState("");
  const [alteaFilter,setAlteaFilter]=useState("");
  const [sortBy,setSortBy]=useState("UPDATED_DESC");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const [editor,setEditor]=useState(null);
  const [createPicker,setCreatePicker]=useState(false);
  const [createType,setCreateType]=useState("");
  const createTypeLabels={COUNTRY:"Country",DESTINATION:"Destination",AREA:"Area / Resort",AIRPORT:"Airport",AIRLINE:"Airline",SUPPLIER:"Supplier",HOTEL:"Hotel",GUIDED_TOUR:"Guided Tour",ACTIVITY:"Activity",PARTNER_TICKET:"Partner Ticket",TRANSFER:"Transfer",CAR_RENTAL:"Car Rental",PACKAGE:"Package",ANCILLARY:"Ancillary"};
  const matchesType=r=>r.entityType!=="HOTEL"&&(!type||(type==="TOURS_ACTIVITIES"?["GUIDED_TOUR","ACTIVITY"].includes(r.entityType)&&(!tourSubtype||r.entityType===tourSubtype):r.entityType===type));
  const filtered=(boot.records||[]).filter(r=>matchesType(r)&&(!statusFilter||r.status===statusFilter)&&(!customerFilter||(customerFilter==="YES"?r.customerVisible===true:r.customerVisible!==true))&&(!alteaFilter||(alteaFilter==="YES"?r.alteaVisible===true:r.alteaVisible!==true))&&(!search||[r.code,r.name,r.slug,r.entityType,r.status].join(" ").toLowerCase().includes(search.toLowerCase())));
  const records=[...filtered].sort((a,b)=>sortBy==="TITLE_ASC"?text(a.name).localeCompare(text(b.name)):sortBy==="CODE_ASC"?text(a.code).localeCompare(text(b.code)):sortBy==="TYPE_ASC"?`${a.entityType}|${a.name}`.localeCompare(`${b.entityType}|${b.name}`):text(b.updatedAt).localeCompare(text(a.updatedAt)));
  const pageSize=100,totalPages=Math.max(1,Math.ceil(records.length/pageSize)),safePage=Math.min(page,totalPages),pageRecords=records.slice((safePage-1)*pageSize,safePage*pageSize);
  async function open(r){
    if(r.entityType==="HOTEL"){setView("property");return}
    try{setBusy("Loading complete record…");const x=await request("INVENTORY_V9_GET_RECORD",{id:r.id,entityType:r.entityType});setEditor(x)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function archived(r,e){
    e.stopPropagation();if(r.entityType==="HOTEL"){setView("property");return}
    if(!confirm(`Archive ${r.name}?`))return;
    try{setBusy("Archiving record…");await request("INVENTORY_V9_ARCHIVE_RECORD",{id:r.id,entityType:r.entityType});setToast("Record archived.")}catch(err){setToast(err.message,true)}finally{setBusy("")}
  }
  function startCreate(){
    if(type==="HOTEL"){setView("property");return}
    if(type){setEditor(recordBundle(type));return}
    setCreateType("");
    setCreatePicker(true);
  }
  function confirmCreate(){
    if(createType==="HOTEL"){setCreatePicker(false);setMasterFilter("HOTEL");setView("property");return}
    if(!createType)return setToast("Choose a record type.",true);
    setCreatePicker(false);
    setType(createType);
    setTourSubtype("");
    setPage(1);
    setEditor(recordBundle(createType));
  }
  const createButtons=type==="HOTEL"
    ?html`<button className="btn primary" onClick=${()=>setView("property")}>Open Property Director</button>`
    :type==="TOURS_ACTIVITIES"
    ?html`<div className="toolbar"><button className="btn primary" onClick=${()=>setEditor(recordBundle("GUIDED_TOUR"))}>+ New Guided Tour</button><button className="btn primary" onClick=${()=>setEditor(recordBundle("ACTIVITY"))}>+ New Activity</button></div>`
    :html`<button className="btn primary" onClick=${startCreate}>+ New ${type?(createTypeLabels[type]||LABEL[type]||type):"Record"}</button>`;
  return html`<div className="card panel">
    <div className="paneltitle"><span>Travel Inventory</span>${createButtons}</div>
    <div className="notice">Hotels are managed in Property Director.</div>
    <div className="filters"><div className="field w240"><label>Record Family</label><select className="select" value=${type} onChange=${e=>{setType(e.target.value);setTourSubtype("");setPage(1)}}><option value="">All</option>${MASTER_FILTERS.map(t=>html`<option value=${t}>${MASTER_FILTER_LABEL[t]}</option>`)}</select></div>${type==="TOURS_ACTIVITIES"?html`<div className="field w240"><label>Product Type</label><select className="select" value=${tourSubtype} onChange=${e=>{setTourSubtype(e.target.value);setPage(1)}}><option value="">All Tours & Activities</option><option value="GUIDED_TOUR">Guided Tour</option><option value="ACTIVITY">Activity</option></select></div>`:null}<div className="field w180"><label>Status</label><select className="select" value=${statusFilter} onChange=${e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>${STATUS.map(s=>html`<option value=${s}>${s}</option>`)}</select></div><div className="field w180"><label>Customer Visible</label><select className="select" value=${customerFilter} onChange=${e=>{setCustomerFilter(e.target.value);setPage(1)}}><option value="">All</option><option value="YES">Yes</option><option value="NO">No</option></select></div><div className="field w180"><label>ALTEA Visible</label><select className="select" value=${alteaFilter} onChange=${e=>{setAlteaFilter(e.target.value);setPage(1)}}><option value="">All</option><option value="YES">Yes</option><option value="NO">No</option></select></div><div className="field w240"><label>Sort</label><select className="select" value=${sortBy} onChange=${e=>{setSortBy(e.target.value);setPage(1)}}><option value="UPDATED_DESC">Recently updated</option><option value="TITLE_ASC">Title A–Z</option><option value="CODE_ASC">Code A–Z</option><option value="TYPE_ASC">Type / Title</option></select></div><div className="field grow"><label>Search</label><input className="input" value=${search} onInput=${e=>{setSearch(e.target.value);setPage(1)}} placeholder="Code, title, slug, type or status"/></div></div>
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${records.length} pageSize=${pageSize} onPage=${setPage}/>
    <div className="tablewrap"><table className="table"><thead><tr><th>Type</th><th>Code</th><th>Title</th><th>Status</th><th>Customer</th><th>ALTEA</th><th>Updated</th><th></th></tr></thead><tbody>
      ${pageRecords.length?pageRecords.map(r=>html`<tr className="clickrow" onClick=${()=>open(r)}><td>${r.entityType==="GUIDED_TOUR"?"Guided Tour":r.entityType==="ACTIVITY"?"Activity":r.entityType}</td><td><b>${r.code}</b></td><td>${r.name}</td><td>${statusPill(r.status)}</td><td>${r.customerVisible?"Yes":"No"}</td><td>${r.alteaVisible?"Yes":"No"}</td><td>${text(r.updatedAt).slice(0,10)}</td><td><button className="btn small danger" onClick=${e=>archived(r,e)}>Archive</button></td></tr>`):html`<tr><td colSpan="8"><div className="empty">No matching records.</div></td></tr>`}
    </tbody></table></div>
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${records.length} pageSize=${pageSize} onPage=${setPage}/>
    ${createPicker?html`<${Modal} title="Add Inventory Record" onClose=${()=>setCreatePicker(false)} actions=${html`<button className="btn small primary" onClick=${confirmCreate}>Continue</button>`}>
      <div className="formgrid"><${Field} label="Record Type" type="select" options=${TYPES.filter(t=>t!=="HOTEL").map(t=>({value:t,label:createTypeLabels[t]||LABEL[t]||t}))} value=${createType} onChange=${setCreateType} help="Choose the Inventory record family to add. The existing record editor opens as a Draft."/></div>
    <//>`:null}
    ${editor?html`<${RecordEditor} bundle=${editor.bundle||editor} languages=${boot.languages||["EN"]} records=${boot.records||[]} onClose=${()=>setEditor(null)} onSaved=${()=>{}} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}


function DatedInventory({boot,setBusy,setToast}){
  const [family,setFamily]=useState("");
  const [entity,setEntity]=useState("");
  const [edit,setEdit]=useState(null);
  const [liveDated,setLiveDated]=useState(()=>Array.isArray(boot.dated)?boot.dated:[]);
  const [lastSync,setLastSync]=useState(null);
  const syncInFlight=useRef(false);
  const mountedRef=useRef(true);
  const allSellable=(boot.records||[]).filter(r=>SELLABLE.has(r.entityType));
  const matchesFamily=r=>!family||(family==="TOURS_ACTIVITIES"?["GUIDED_TOUR","ACTIVITY"].includes(r.entityType):r.entityType===family);
  const sellable=allSellable.filter(matchesFamily);
  const rows=liveDated.filter(r=>{
    if(entity)return r.entityId===entity;
    if(!family)return true;
    const product=allSellable.find(x=>x.id===r.entityId);return product&&matchesFamily(product);
  });
  const master=allSellable.find(r=>r.id===entity);


  async function loadDated({silent=false,entityId=entity}={}){
    if(syncInFlight.current)return;
    syncInFlight.current=true;
    try{
      if(!silent)setBusy("Refreshing dated capacity…");
      const result=await request("INVENTORY_V9_GET_DATED",entityId?{entityId}:{});
      const next=Array.isArray(result?.inventory)?result.inventory:Array.isArray(result?.dated)?result.dated:[];
      if(mountedRef.current){setLiveDated(next);setLastSync(new Date())}
    }catch(e){
      if(!silent&&mountedRef.current)setToast(e.message,true);
    }finally{
      syncInFlight.current=false;
      if(!silent&&mountedRef.current)setBusy("");
    }
  }


  useEffect(()=>{
    setLiveDated(Array.isArray(boot.dated)?boot.dated:[]);
  },[boot.dated]);


  useEffect(()=>{
    mountedRef.current=true;
    loadDated({silent:true,entityId:entity});
    const timer=setInterval(()=>loadDated({silent:true,entityId:entity}),15000);
    const onFocus=()=>loadDated({silent:true,entityId:entity});
    const onVisibility=()=>{if(document.visibilityState==="visible")loadDated({silent:true,entityId:entity})};
    window.addEventListener("focus",onFocus);
    document.addEventListener("visibilitychange",onVisibility);
    return()=>{
      mountedRef.current=false;
      clearInterval(timer);
      window.removeEventListener("focus",onFocus);
      document.removeEventListener("visibilitychange",onVisibility);
    };
  },[entity]);


  async function save(){
    try{
      setBusy("Saving dated inventory…");
      await request("INVENTORY_V9_SAVE_DATED",{row:edit});
      setEdit(null);
      await loadDated({silent:true,entityId:entity});
      setToast("Dated inventory saved.");
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function del(row){
    if(!confirm("Delete this dated inventory row?"))return;
    try{
      setBusy("Deleting dated inventory…");
      await request("INVENTORY_V9_DELETE_DATED",{id:row.id});
      await loadDated({silent:true,entityId:entity});
      setToast("Dated inventory deleted.");
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  const newRow=()=>{if(!entity)return setToast("Choose a product first.",true);setEdit({id:"",entityId:entity,inventoryType:master?.entityType||"GENERAL",serviceDate:"",startTime:"",endTime:"",variantCode:"",variantName:"",capacityTotal:0,held:0,sold:0,waitlistLimit:0,overbookingLimit:0,stopSale:false,blackout:false,status:"OPEN",supplierCost:0,publicPrice:0,adultPrice:0,childPrice:0,infantPrice:0,privatePrice:0,currency:"USD",priceBasis:"PER_PERSON",bookingCutoffHours:0,minStay:0,maxStay:0,releaseDays:0,supplierReference:"",payload:{}})};
  return html`<div className="card panel"><div className="paneltitle"><span>${family==="TOURS_ACTIVITIES"?"Tours & Activities Inventory":"Dated Capacity & Pricing"}</span><div className="toolbar"><span className="sub">${lastSync?`Live · ${lastSync.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})}`:"Live sync starting…"}</span><button className="btn" onClick=${()=>loadDated({silent:false,entityId:entity})}>Refresh Capacity</button><button className="btn primary" onClick=${newRow}>+ Add Date / Variant</button></div></div>
    <div className="filters"><div className="field w240"><label>Product Family</label><select className="select" value=${family} onChange=${e=>{setFamily(e.target.value);setEntity("")}}><option value="">All sellable products</option><option value="HOTEL">Hotels</option><option value="TOURS_ACTIVITIES">Tours & Activities</option><option value="PARTNER_TICKET">Partner Tickets</option><option value="TRANSFER">Transfers</option><option value="CAR_RENTAL">Car Rental</option><option value="PACKAGE">Packages</option><option value="ANCILLARY">Ancillaries</option></select></div><div className="field grow"><label>Product</label><select className="select" value=${entity} onChange=${e=>setEntity(e.target.value)}><option value="">All in selected family</option>${sellable.map(r=>html`<option value=${r.id}>${r.entityType==="GUIDED_TOUR"?"Guided Tour":r.entityType==="ACTIVITY"?"Activity":r.entityType} · ${r.name}</option>`)}</select></div></div>
    <div className="tablewrap"><table className="table"><thead><tr><th>Date</th><th>Product</th><th>Variant</th><th>Capacity</th><th>Held</th><th>Sold</th><th>Available</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.length?rows.map(r=>html`<tr className="clickrow" onClick=${()=>setEdit(clone(r))}><td>${r.serviceDate}</td><td>${(boot.records||[]).find(x=>x.id===r.entityId)?.name||r.entityId}</td><td>${r.variantName||r.variantCode||"Default"}</td><td>${r.capacityTotal??0}</td><td>${r.held??0}</td><td>${r.sold??0}</td><td><b>${r.available??0}</b></td><td>${r.publicPrice??r.adultPrice??0} ${r.currency||""}</td><td>${statusPill(r.status)}</td><td><button className="btn small danger" onClick=${e=>{e.stopPropagation();del(r)}}>Delete</button></td></tr>`):html`<tr><td colSpan="10"><div className="empty">No dated inventory exists yet. Zero rows is a valid state until capacity is loaded.</div></td></tr>`}
    </tbody></table></div>
    ${edit?html`<${Modal} title="Dated Inventory" onClose=${()=>setEdit(null)} actions=${html`<button className="btn small cyan" onClick=${save}>Save</button>`}><div className="formgrid three">
      ${[["Service Date","serviceDate","date"],["Start Time","startTime","time"],["End Time","endTime","time"],["Variant Code","variantCode"],["Variant Name","variantName"],["Capacity Total","capacityTotal","number"],["Held","held","number"],["Sold","sold","number"],["Waitlist Limit","waitlistLimit","number"],["Overbooking Limit","overbookingLimit","number"],["Public Price","publicPrice","number"],["Adult Price","adultPrice","number"],["Child Price","childPrice","number"],["Infant Price","infantPrice","number"],["Private Price","privatePrice","number"],["Supplier Cost","supplierCost","number"],["Currency","currency","select",ENUM.currency],["Price Basis","priceBasis","select",ENUM.priceBasis],["Booking Cutoff Hours","bookingCutoffHours","number"],["Minimum Stay","minStay","number"],["Maximum Stay","maxStay","number"],["Release Days","releaseDays","number"],["Supplier Reference","supplierReference"]].map(([label,k,t="text",opts=[]])=>html`<${Field} label=${label} type=${t} options=${opts} value=${edit[k]??""} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`)}
      <${Toggle} label="Stop Sale" value=${edit.stopSale===true} onChange=${v=>setEdit(x=>({...x,stopSale:v}))}/><${Toggle} label="Blackout" value=${edit.blackout===true} onChange=${v=>setEdit(x=>({...x,blackout:v}))}/>
    </div><div className="notice" style=${{marginTop:"12px"}}>Available units and status are calculated when you save.</div><div className="hr"></div><div className="sectiontitle">Additional Dated Inventory Controls</div><${SmartObjectEditor} value=${edit.payload||{}} onChange=${v=>setEdit(x=>({...x,payload:v}))}/></${Modal}>`:null}
  </div>`
}
function AirInventory({boot,setBusy,setToast}){
  const [kind,setKind]=useState("flight");
  const [edit,setEdit]=useState(null);
  const data=kind==="flight"?boot.air?.flight:kind==="class"?boot.air?.classes:kind==="schedule"?boot.air?.schedule:boot.air?.nesting;
  const configs={
    flight:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["equipment_type","Equipment"],["physical_capacity","Capacity"],["yield_index","Yield Index"],["control_mode","Control Mode"],["revenue_band","Revenue Band"],["status","Status"]],
    class:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["class_code","Class"],["cabin","Cabin"],["nest","Nest"],["authorized","Authorized"],["sold","Sold"],["available","Available"],["overbooking_limit","Overbooking"],["status","Status"]],
    schedule:[["season_code","Season"],["flight_number","Flight"],["days_of_operation","Days"],["board_point","Origin"],["off_point","Destination"],["via_point","Via"],["std","STD"],["sta","STA"],["equipment_type","Equipment"],["capacity","Capacity"],["effective_date","Effective"],["discontinue_date","Discontinue"],["status","Status"]],
    nesting:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["class_code","Class"],["cabin","Cabin"],["nest","Nest"],["parent_class","Parent Class"],["bid_price","Bid Price"],["hurdle","Hurdle"],["authorized","Authorized"],["protection","Protection"],["status","Status"]]
  };
  const cols=configs[kind],rows=data||[];
  const airports=(boot.records||[]).filter(r=>r.entityType==="AIRPORT");
  const airportOptions=(current)=>optionList(airports.map(a=>({value:a.code,label:`${a.code} · ${a.name}`})),current);
  const equipmentOptions=(current)=>optionList([...new Map((boot.aircraft||[]).filter(a=>a.aircraftCode).map(a=>[a.aircraftCode,{value:a.aircraftCode,label:`${a.aircraftCode} · ${a.aircraftName||a.variant||"Aircraft"}`}])).values()],current);
  function editorFor(k,l){
    const value=edit[k]??"";
    if(["board_point","off_point","via_point"].includes(k))return html`<${Field} label=${l} type="select" options=${airportOptions(value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="equipment_type")return html`<${Field} label=${l} type="select" options=${equipmentOptions(value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="cabin")return html`<${Field} label=${l} type="select" options=${optionList(["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="status")return html`<${Field} label=${l} type="select" options=${optionList(["OPEN","CLOSED","ACTIVE","INACTIVE","CANCELLED"],value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    const t=["physical_capacity","yield_index","nest","authorized","sold","available","overbooking_limit","capacity","bid_price","hurdle","protection"].includes(k)?"number":["departure_date","effective_date","discontinue_date"].includes(k)?"date":["std","sta"].includes(k)?"time":"text";
    return html`<${Field} label=${l} type=${t} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
  }
  async function save(){
    try{setBusy("Saving air inventory…");await request("INVENTORY_V9_SAVE_AIR_ROW",{kind,item:edit});setEdit(null);setToast("Air inventory saved.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  return html`<div className="card panel"><div className="paneltitle"><span>Air Inventory & Revenue Control</span><button className="btn primary" onClick=${()=>setEdit({status:"OPEN",payload:{}})}>+ New ${kind}</button></div>
    <div className="notice">Choose an airport and aircraft from the available records.</div>
    <div className="tabs">${[["flight","Flight Legs"],["class","Booking Classes"],["schedule","Schedules"],["nesting","Nesting / Revenue"]].map(([k,l])=>html`<button className=${`tab ${kind===k?"active":""}`} onClick=${()=>setKind(k)}>${l}</button>`)}</div>
    <div className="tablewrap"><table className="table"><thead><tr>${cols.map(([k,l])=>html`<th>${l}</th>`)}</tr></thead><tbody>
      ${rows.length?rows.map(r=>html`<tr className="clickrow" onClick=${()=>setEdit(clone(r))}>${cols.map(([k])=>html`<td>${k==="status"?statusPill(r[k]):text(r[k])||"—"}</td>`)}</tr>`):html`<tr><td colSpan=${cols.length}><div className="empty">No ${kind} inventory rows have been loaded yet.</div></td></tr>`}
    </tbody></table></div>
    ${edit?html`<${Modal} title=${`Air Inventory · ${kind}`} onClose=${()=>setEdit(null)} actions=${html`<button className="btn small cyan" onClick=${save}>Save</button>`}><div className="formgrid three">${cols.map(([k,l])=>editorFor(k,l))}<div className="full"><div className="sectiontitle">Additional Air Inventory Controls</div><${SmartObjectEditor} value=${edit.payload||{}} onChange=${v=>setEdit(x=>({...x,payload:v}))}/></div></div></${Modal}>`:null}
  </div>`
}


function DraggableHotspot({item,index,onMove,onSelect}){
  const [drag,setDrag]=useState(false);
  function move(e){
    if(!drag)return;
    const rect=e.currentTarget.parentElement.getBoundingClientRect();
    const x=Math.max(0,Math.min(100,((e.clientX-rect.left)/rect.width)*100));
    const y=Math.max(0,Math.min(100,((e.clientY-rect.top)/rect.height)*100));
    onMove(x,y);
  }
  return html`<div className=${`hotspot ${drag?"dragging":""}`} style={% raw %}
{{left:`${item.x ?? 50}`}}
{% endraw %}`,top:`${item.y??50}%`}} onPointerDown=${e=>{e.currentTarget.setPointerCapture(e.pointerId);setDrag(true)}} onPointerMove=${move} onPointerUp=${()=>setDrag(false)} onClick=${e=>{e.stopPropagation();onSelect?.()}}>${index+1}<div className="hotlabel">${item.label||item.title||`Hotspot ${index+1}`}</div></div>`
}


function AircraftStudio({boot,setBusy,setToast}){
  const [filter,setFilter]=useState("");
  const [selected,setSelected]=useState(null);
  const [bundle,setBundle]=useState(null);
  const [mode,setMode]=useState("aircraft");
  const [childEdit,setChildEdit]=useState(null);
  const [activeView,setActiveView]=useState(null);
  const [placeHotspot,setPlaceHotspot]=useState(false);
  const list=(boot.aircraft||[]).filter(a=>!filter||[a.airlineCode,a.aircraftCode,a.aircraftName,a.manufacturer].join(" ").toLowerCase().includes(filter.toLowerCase()));
  async function open(a){
    try{setBusy("Opening aircraft digital twin…");const x=await request("INVENTORY_V9_GET_AIRCRAFT",{aircraftId:a.id});setSelected(a.id);setBundle(x);setActiveView(x.views?.[0]||null)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function sync(){
    if(!confirm("Reconcile airline fleet templates with Aircraft & Cabin Studio? Existing curated imagery and content will be preserved."))return;
    try{setBusy("Reconciling aircraft and cabins…");const r=await request("INVENTORY_V9_SMART_SYNC_AIRCRAFT",{buildMissingCabins:true});setToast(r.message||"Fleet synchronization complete.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveAircraft(){
    try{setBusy("Saving aircraft…");const refs=bundle.aircraft?._assetRefs||{};const r=await request("INVENTORY_V9_SAVE_AIRCRAFT",{aircraft:bundle.aircraft});
      for(const [field,asset] of Object.entries(refs))if(asset?.id&&r.aircraft?.id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId:asset.id,system:"Inventory Control",recordType:"AIRCRAFT",recordId:r.aircraft.id,usageRole:field,fieldName:field})}catch(_){}
      setBundle(b=>({...b,aircraft:{...r.aircraft,_assetRefs:refs}}));setToast("Aircraft and Asset Library links saved.")}
    catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveChild(){
    try{setBusy("Saving cabin experience…");const refs=childEdit.item?._assetRefs||{};const saved=await request("INVENTORY_V9_SAVE_AIRCRAFT_CHILD",{kind:childEdit.kind,item:childEdit.item});
      for(const [field,asset] of Object.entries(refs))if(asset?.id&&saved.item?.id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId:asset.id,system:"Inventory Control",recordType:`AIRCRAFT_${childEdit.kind.toUpperCase()}`,recordId:saved.item.id,usageRole:field,fieldName:field})}catch(_){}
      setChildEdit(null);const r=await request("INVENTORY_V9_GET_AIRCRAFT",{aircraftId:selected});setBundle(r);setActiveView(v=>r.views?.find(x=>x.id===v?.id)||r.views?.[0]||null);setToast("Cabin experience and Asset Library links saved.")}
    catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  if(!bundle){
    return html`<div className="card panel"><div className="paneltitle"><span>Aircraft & Cabin Studio</span><button className="btn cyan" onClick=${sync}>Smart Sync Fleet</button></div>
      <div className="notice">Aircraft Display Control is now part of Inventory Control. Airline fleet configuration, aircraft records, cabins, views, hotspots and walkthroughs are reconciled here as one product experience.</div>
      <div className="filters" style=${{marginTop:"12px"}}><div className="field grow"><label>Find Aircraft</label><input className="input" value=${filter} onInput=${e=>setFilter(e.target.value)} placeholder="Airline, code, family or aircraft"/></div></div>
      <div className="tablewrap"><table className="table"><thead><tr><th>Airline</th><th>Aircraft</th><th>Name</th><th>Seats</th><th>Status</th><th>Cabin Readiness</th></tr></thead><tbody>${list.map(a=>html`<tr className="clickrow" onClick=${()=>open(a)}><td><b>${a.airlineCode}</b></td><td>${a.aircraftCode}</td><td>${a.aircraftName}</td><td>${a.totalSeats??"—"}</td><td>${statusPill(a.status)}</td><td>${a.heroImageUrl||a.seatmapImageUrl?"Media linked":"Needs media"}</td></tr>`)}</tbody></table></div>
    </div>`
  }
  const a=bundle.aircraft,allCabins=bundle.cabins||[],views=bundle.views||[],hotspots=bundle.hotspots||[],scenes=bundle.scenes||[];
  function uiCabinCode(value=""){
    const v=String(value??"").trim().toUpperCase().replace(/[_-]+/g," ");
    if(/FIRST|LA PREMI/.test(v))return "F";
    if(/BUSINESS|SIGNATURE CLASS|DELTA ONE|POLARIS|CLUB WORLD|ROYAL SILK/.test(v))return "J";
    if(/PREMIUM|PLUS|COMFORT/.test(v)&&!/BUSINESS/.test(v))return "W";
    return "Y";
  }
  const cabinMap=new Map();
  for(const c of allCabins.filter(c=>c.active!==false)){
    const rawCode=String(c.cabinCode??c.cabin_code??"").trim().toUpperCase();
    const canonicalCode=uiCabinCode(rawCode||c.cabinName||c.cabin_name);
    const cabinName=String(c.cabinName??c.cabin_name??"").trim().toLowerCase();
    const seatCount=Number(c.seatCount??c.seat_count??0)||0;
    const key=`${canonicalCode}|${cabinName}|${seatCount}`;
    const previous=cabinMap.get(key);
    const isCanonical=["F","J","W","Y"].includes(rawCode);
    const previousCode=String(previous?.cabinCode??previous?.cabin_code??"").trim().toUpperCase();
    if(!previous||(isCanonical&&!["F","J","W","Y"].includes(previousCode)))cabinMap.set(key,c);
  }
  const cabins=[...cabinMap.values()];
  const seatTotal=cabins.reduce((s,c)=>s+(Number(c.seatCount??c.seat_count)||0),0);
  const currentHotspots=activeView?hotspots.filter(h=>h.view_id===activeView.id):[];
  const setA=(k,v)=>setBundle(b=>({...b,aircraft:{...b.aircraft,[k]:v}}));
  const mapTotal=Math.max(1,seatTotal);
  const childFields={
    cabin:[["Cabin Code","cabin_code"],["Cabin Name","cabin_name"],["Seat Count","seat_count","number"],["Rank","rank","number"],["Summary","summary","textarea"],["Description","description","textarea"],["Meal Title","meal_title"],["Meal Description","meal_description","textarea"],["Sort Order","sort_order","number"]],
    view:[["Cabin ID","cabin_id"],["View Code","view_code"],["Label","label"],["View Type","view_type"],["Alt Text","alt_text"],["Caption","caption","textarea"],["Credit","credit"],["Sort Order","sort_order","number"]],
    hotspot:[["Hotspot Code","hotspot_code"],["Label","label"],["Title","title"],["Description","description","textarea"],["Action","action"],["Focus X %","focus_x","number"],["Focus Y %","focus_y","number"],["Focus Zoom","focus_zoom","number"],["Target Cabin Code","target_cabin_code"],["Sort Order","sort_order","number"]],
    scene:[["Scene Code","scene_code"],["Title","title"],["Short Title","short_title"],["Summary","summary","textarea"],["Forward Scene Code","forward_scene_code"],["Back Scene Code","back_scene_code"],["Forward Label","forward_label"],["Back Label","back_label"],["Sort Order","sort_order","number"]]
  };
  function setAircraftAsset(field,asset){setBundle(b=>({...b,aircraft:{...b.aircraft,[field]:asset.publicUrl||asset.previewUrl||"",_assetRefs:{...(b.aircraft?._assetRefs||{}),[field]:asset}}}))}
  function setChildAsset(field,asset){setChildEdit(d=>({...d,item:{...d.item,[field]:asset.publicUrl||asset.previewUrl||"",_assetRefs:{...(d.item?._assetRefs||{}),[field]:asset}}}))}
  function pointFromEvent(e){
    const rect=e.currentTarget.getBoundingClientRect();
    return{
      x:Math.max(0,Math.min(100,Math.round((((e.clientX-rect.left)/rect.width)*100)*10)/10)),
      y:Math.max(0,Math.min(100,Math.round((((e.clientY-rect.top)/rect.height)*100)*10)/10))
    };
  }
  function clickPlaceHotspot(e){
    if(!placeHotspot||!activeView)return;
    if(e.target.closest?.(".hotspot"))return;
    const point=pointFromEvent(e);
    setPlaceHotspot(false);
    startChild("hotspot",{view_id:activeView.id,hotspot_code:`HOT_${currentHotspots.length+1}`,label:"New hotspot",title:"",description:"",x:point.x,y:point.y,action:"DETAIL",active:true,sort_order:(currentHotspots.length+1)*10});
  }
  function startChild(kind,item={}){
    const base={...item,active:item.active!==false,sort_order:item.sort_order??item.sortOrder??100};
    if(kind==="cabin"){
      // Cabin reads are camelCase; the editor and write contract use snake_case.
      base.aircraft_id=item.aircraft_id??item.aircraftId??a.id;
      base.cabin_code=item.cabin_code??item.cabinCode??"";
      base.cabin_name=item.cabin_name??item.cabinName??"";
      base.seat_count=item.seat_count??item.seatCount??null;
      base.meal_title=item.meal_title??item.mealTitle??"";
      base.meal_description=item.meal_description??item.mealDescription??"";
      base.display_settings=item.display_settings??item.displaySettings??{};
      base.rank=item.rank??100;
    }
    if(kind==="cabin"&&!base.aircraft_id)base.aircraft_id=a.id;
    if(kind==="view"&&!base.aircraft_id)base.aircraft_id=a.id;
    if(kind==="scene"&&!base.aircraft_id)base.aircraft_id=a.id;
    if(kind==="hotspot"&&!base.view_id)base.view_id=activeView?.id||"";
    setChildEdit({kind,item:base});
  }
  return html`<div className="card panel"><div className="paneltitle"><span>${a.airlineCode} · ${a.aircraftName}</span><div className="toolbar"><button className="btn small" onClick=${()=>{setBundle(null);setSelected(null)}}>Back to Fleet</button><button className="btn small cyan" onClick=${sync}>Smart Sync</button><button className="btn small primary" onClick=${saveAircraft}>Save Aircraft</button></div></div>
    <div className="kpirow"><div className="kpi"><b>${a.totalSeats??"—"}</b> aircraft seats</div><div className="kpi"><b>${seatTotal}</b> cabin seats</div><div className="kpi"><b>${cabins.length}</b> cabins</div><div className="kpi"><b>${views.length}</b> views</div><div className="kpi"><b>${hotspots.length}</b> hotspots</div><div className="kpi"><b>${scenes.length}</b> walkthrough scenes</div></div>
    <div className="cabinmap" style=${{margin:"13px 0"}}>${cabins.length?cabins.map(c=>html`<div className="cabinzone" style=${{flex:`${Math.max(1,(Number(c.seatCount)||1)/mapTotal)}`}}><div><b>${c.cabinCode} · ${c.cabinName}</b><small>${c.seatCount??0} seats</small></div></div>`):html`<div className="empty">No cabin records.</div>`}</div>
    ${a.totalSeats!==null&&a.totalSeats!==seatTotal?html`<div className="notice warn">Seat reconciliation needs review: aircraft total is ${a.totalSeats}, while active cabins total ${seatTotal}.</div>`:null}
    <div className="tabs" style=${{marginTop:"12px"}}>${["aircraft","cabins","views","hotspots","walkthrough"].map(k=>html`<button className=${`tab ${mode===k?"active":""}`} onClick=${()=>setMode(k)}>${k[0].toUpperCase()+k.slice(1)}</button>`)}</div>
    ${mode==="aircraft"?html`<div className="split"><div className="formgrid">
      ${[["Aircraft Code","aircraftCode"],["Aircraft Name","aircraftName"],["Manufacturer","manufacturer"],["Family","family"],["Variant","variant"],["Total Seats","totalSeats","number"],["Display Title","displayTitle"],["Default Cabin Code","defaultCabinCode"],["Default View Type","defaultViewType"],["Walkthrough Title","walkthroughTitle"],["Walkthrough Subtitle","walkthroughSubtitle"],["Walkthrough Start Scene","walkthroughStartSceneCode"],["Accuracy Label","walkthroughAccuracyLabel"],["Source URL","sourceUrl"],["Review Notes","reviewNotes","textarea"]].map(([l,k,t="text"])=>html`<${Field} label=${l} type=${t} value=${a[k]??""} onChange=${v=>setA(k,v)}/>`)}
      <div className="full"><div className="sectiontitle">Aircraft Assets</div></div>
      <${AssetField} label="Hero Image" value=${a.heroImageUrl} assetId=${a._assetRefs?.heroImageUrl?.id} context=${assetContextForAircraft(boot,a,"Hero","hero_image_url")} onSelect=${asset=>setAircraftAsset("heroImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Exterior Image" value=${a.exteriorImageUrl} assetId=${a._assetRefs?.exteriorImageUrl?.id} context=${assetContextForAircraft(boot,a,"Exterior","exterior_image_url")} onSelect=${asset=>setAircraftAsset("exteriorImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Seat Map Image" value=${a.seatmapImageUrl} assetId=${a._assetRefs?.seatmapImageUrl?.id} context=${assetContextForAircraft(boot,a,"Seat Map","seatmap_image_url")} onSelect=${asset=>setAircraftAsset("seatmapImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Thumbnail Image" value=${a.thumbnailImageUrl} assetId=${a._assetRefs?.thumbnailImageUrl?.id} context=${assetContextForAircraft(boot,a,"Thumbnail","thumbnail_image_url")} onSelect=${asset=>setAircraftAsset("thumbnailImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${Toggle} label="Customer Visible" value=${a.customerVisible===true} onChange=${v=>setA("customerVisible",v)}/><${Toggle} label="Active" value=${a.active!==false} onChange=${v=>setA("active",v)}/>
    </div><div><div className="preview">${a.heroImageUrl?html`<img src=${a.heroImageUrl}/>`:"Choose a hero image from the SKANDI Asset Library."}</div><div className="hr"></div><${ConfigurationEditor} value=${a.configuration||{}} onChange=${v=>setA("configuration",v)}/></div></div>`:null}
    ${mode==="cabins"?html`<div><div className="paneltitle"><span>Cabin Configuration</span><button className="btn small" onClick=${()=>startChild("cabin",{cabin_code:"Y",cabin_name:"Economy",seat_count:null})}>+ Cabin</button></div>${cabins.map(c=>html`<div className="childitem" onClick=${()=>startChild("cabin",c)}><b>${c.cabinCode} · ${c.cabinName}</b> · ${c.seatCount??0} seats <span className="sub">${c.summary||""}</span></div>`)}</div>`:null}
    ${mode==="views"?html`<div><div className="paneltitle"><span>Cabin Views & Images</span><button className="btn small" onClick=${()=>startChild("view",{view_code:`VIEW_${views.length+1}`,label:"Cabin view",view_type:"CABIN",image_url:""})}>+ View</button></div><div className="grid" style=${{gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))"}}>${views.map(v=>html`<div className="childitem"><div className="preview" onClick=${()=>{setActiveView(v);setMode("hotspots")}}>${v.image_url?html`<img src=${v.image_url} alt=${v.alt_text||""}/>`:"No image"}</div><div style=${{marginTop:"8px"}}><b>${v.label}</b> · ${v.view_type}</div><button className="btn small" onClick=${()=>startChild("view",v)}>Edit</button></div>`)}</div></div>`:null}
    ${mode==="hotspots"?html`<div><div className="paneltitle"><span>Interactive Hotspot Canvas</span><div className="toolbar"><select className="select w240" value=${activeView?.id||""} onChange=${e=>{setActiveView(views.find(v=>v.id===e.target.value)||null);setPlaceHotspot(false)}}>${views.map(v=>html`<option value=${v.id}>${v.label}</option>`)}</select><button className=${`btn small ${placeHotspot?"cyan":""}`} disabled=${!activeView} onClick=${()=>setPlaceHotspot(v=>!v)}>${placeHotspot?"Cancel Placement":"Click Image to Place Hotspot"}</button></div></div>
      ${activeView?html`<div className=${`studioimg ${placeHotspot?"place":""}`} onClick=${clickPlaceHotspot}>${activeView.image_url?html`<img src=${activeView.image_url}/>`:null}${currentHotspots.map((h,i)=>html`<${DraggableHotspot} item=${h} index=${i} onSelect=${()=>startChild("hotspot",h)} onMove=${(x,y)=>setBundle(b=>({...b,hotspots:b.hotspots.map(k=>k.id===h.id?{...k,x,y}:k)}))}/>`)} </div>
      <div className="positionbar"><span className=${`positionreadout ${placeHotspot?"placementon":""}`}>${placeHotspot?"Placement tool active — click the exact feature on the image":"Create: click “Click Image to Place Hotspot”. Reposition: drag an existing marker."}</span><span className="sub">Coordinates are calculated automatically and stored by the system.</span></div>`:html`<div className="empty">Create or select a cabin view first.</div>`}
    </div>`:null}
    ${mode==="walkthrough"?html`<div><div className="paneltitle"><span>Walkthrough Scenes</span><button className="btn small" onClick=${()=>startChild("scene",{scene_code:`SCENE_${scenes.length+1}`,title:"Cabin scene",image_url:""})}>+ Scene</button></div><div className="grid" style=${{gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))"}}>${scenes.map(s=>html`<div className="childitem"><div className="preview">${s.image_url?html`<img src=${s.image_url}/>`:"No image"}</div><div style=${{marginTop:"8px"}}><b>${s.title}</b><div className="sub">${s.summary||""}</div></div><button className="btn small" onClick=${()=>startChild("scene",s)}>Edit</button></div>`)}</div><div className="notice" style=${{marginTop:"12px"}}>Scene-to-scene navigation is stored on each walkthrough scene. Scene hotspots remain normalized child records and are preserved by Inventory Control even when you edit the scene itself.</div></div>`:null}
    ${childEdit?html`<${Modal} title=${`Aircraft Studio · ${childEdit.kind}`} onClose=${()=>setChildEdit(null)} actions=${html`<button className="btn small cyan" onClick=${saveChild}>Save</button>`}><div className="formgrid three">${childFields[childEdit.kind].map(([l,k,t="text"])=>html`<${Field} label=${l} type=${t} value=${childEdit.item[k]??""} onChange=${v=>setChildEdit(d=>({...d,item:{...d.item,[k]:v}}))}/>`)}
      ${childEdit.kind==="view"?html`<div className="full"><div className="sectiontitle">View Assets</div><${AssetField} label="Main Cabin View" value=${childEdit.item.image_url} assetId=${childEdit.item._assetRefs?.image_url?.id} context=${assetContextForAircraft(boot,a,"Cabin View","image_url",`Views / ${childEdit.item.label||childEdit.item.view_code||"Cabin"}`)} onSelect=${asset=>setChildAsset("image_url",asset)} setBusy=${setBusy} setToast=${setToast}/><${AssetField} label="Mobile Cabin View" value=${childEdit.item.mobile_image_url} assetId=${childEdit.item._assetRefs?.mobile_image_url?.id} context=${assetContextForAircraft(boot,a,"Cabin View Mobile","mobile_image_url",`Views / ${childEdit.item.label||childEdit.item.view_code||"Cabin"} / Mobile`)} onSelect=${asset=>setChildAsset("mobile_image_url",asset)} setBusy=${setBusy} setToast=${setToast}/><${AssetField} label="View Thumbnail" value=${childEdit.item.thumbnail_url} assetId=${childEdit.item._assetRefs?.thumbnail_url?.id} context=${assetContextForAircraft(boot,a,"Thumbnail","thumbnail_url",`Views / ${childEdit.item.label||childEdit.item.view_code||"Cabin"}`)} onSelect=${asset=>setChildAsset("thumbnail_url",asset)} setBusy=${setBusy} setToast=${setToast}/></div>`:null}
      ${childEdit.kind==="hotspot"?html`<div className="full"><div className="sectiontitle">Hotspot Asset</div><${AssetField} label="Hotspot Thumbnail" value=${childEdit.item.thumbnail_url} assetId=${childEdit.item._assetRefs?.thumbnail_url?.id} context=${assetContextForAircraft(boot,a,"Hotspot Thumbnail","thumbnail_url",`Hotspots / ${childEdit.item.label||childEdit.item.hotspot_code||"Feature"}`)} onSelect=${asset=>setChildAsset("thumbnail_url",asset)} setBusy=${setBusy} setToast=${setToast}/></div>`:null}
      ${childEdit.kind==="scene"?html`<div className="full"><div className="sectiontitle">Walkthrough Assets</div><${AssetField} label="Walkthrough Scene Image" value=${childEdit.item.image_url} assetId=${childEdit.item._assetRefs?.image_url?.id} context=${assetContextForAircraft(boot,a,"Walkthrough","image_url",`Walkthrough / ${childEdit.item.title||childEdit.item.scene_code||"Scene"}`)} onSelect=${asset=>setChildAsset("image_url",asset)} setBusy=${setBusy} setToast=${setToast}/><${AssetField} label="Mobile Walkthrough Image" value=${childEdit.item.mobile_image_url} assetId=${childEdit.item._assetRefs?.mobile_image_url?.id} context=${assetContextForAircraft(boot,a,"Walkthrough Mobile","mobile_image_url",`Walkthrough / ${childEdit.item.title||childEdit.item.scene_code||"Scene"} / Mobile`)} onSelect=${asset=>setChildAsset("mobile_image_url",asset)} setBusy=${setBusy} setToast=${setToast}/></div>`:null}
      <${Toggle} label="Active" value=${childEdit.item.active!==false} onChange=${v=>setChildEdit(d=>({...d,item:{...d.item,active:v}}))}/>${childEdit.kind==="hotspot"?html`<div className="full"><div className="positionbar"><span className="positionreadout">Image position: ${Number(childEdit.item.x??50).toFixed(1)}% × ${Number(childEdit.item.y??50).toFixed(1)}%</span><span className="sub">Position is set by clicking or dragging on the cabin image, not by manually entering X/Y.</span></div></div>`:null}${childEdit.kind==="cabin"?html`<div className="full"><${AmenitiesEditor} value=${childEdit.item.amenities||[]} onChange=${v=>setChildEdit(d=>({...d,item:{...d.item,amenities:v}}))}/></div>`:null}</div></${Modal}>`:null}
  </div>`
}


function Quality({boot,setBusy,setToast}){
  const [q,setQ]=useState(null);
  async function run(){
    try{setBusy("Running Inventory quality control…");setQ(await request("INVENTORY_V9_QUALITY",{}))}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  useEffect(()=>{run()},[]);
  if(!q)return html`<div className="card panel"><div className="empty">Preparing quality report…</div></div>`;
  const issues=q.issues||{};
  return html`<div className="grid">
    <div className="card panel"><div className="paneltitle"><span>Publishing & Quality Control</span><button className="btn" onClick=${run}>Run Again</button></div>
      <div className="stats">${[["Travel Records",q.counts?.canonical],["Searchable Catalog",q.counts?.searchableCatalog],["Aircraft",q.counts?.aircraft],["Cabins",q.counts?.cabins],["Cabin Views",q.counts?.views]].map(([l,v])=>html`<div className="stat"><span>${l}</span><strong>${v??0}</strong></div>`)}</div>
      <div className="notice">${q.aircraftSync?.missing?`${q.aircraftSync.missing} aircraft records need attention.`:"Aircraft records are up to date."}</div>
    </div>
    ${[["Cabin seat mismatches",issues.cabinSeatMismatches],["Aircraft without cabins",issues.aircraftWithoutCabins],["Aircraft without views",issues.aircraftWithoutViews],["Published hotel/destination records without media",issues.publicRecordsWithoutMedia]].map(([title,rows])=>html`<div className="card panel"><div className="paneltitle"><span>${title}</span><span className="pill">${rows?.length||0}</span></div>${rows?.length?html`<div className="tablewrap"><table className="table"><tbody>${rows.slice(0,100).map(r=>html`<tr>${Object.entries(r).slice(0,6).map(([k,v])=>html`<td><b>${k}</b><br/>${text(v)}</td>`)}</tr>`)}</tbody></table></div>`:html`<div className="empty">No issues found.</div>`}</div>`)}
  </div>`
}


function Audit({setBusy,setToast}){
  const [rows,setRows]=useState([]);
  async function load(){try{setBusy("Loading audit…");const r=await request("INVENTORY_V9_GET_AUDIT",{limit:300});setRows(r.audit||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}}
  useEffect(()=>{load()},[]);
  return html`<div className="card panel"><div className="paneltitle"><span>Inventory Audit</span><button className="btn" onClick=${load}>Refresh</button></div><div className="tablewrap"><table className="table"><thead><tr><th>Time</th><th>Event</th><th>Domain</th><th>Record</th><th>Message</th><th>Agent</th></tr></thead><tbody>${rows.length?rows.map(r=>html`<tr><td>${text(r.timestamp).replace("T"," ").slice(0,19)}</td><td>${employeeAuditAction(r.eventType)}</td><td>${employeeAuditAction(r.domain)}</td><td>${r.entityId||r.productKey||"—"}</td><td>${employeeAuditMessage(r.message)}</td><td>${r.agentName||""}</td></tr>`):html`<tr><td colSpan="6"><div className="empty">No audit events.</div></td></tr>`}</tbody></table></div></div>`
}



/* Property Director — original five-module reference layout, canonical V12 HOTEL record bundles. */
function PDField({label,value,onChange,type="text",options=[],disabled=false,help="",placeholder="",full=false}){
  return html`<${Field} label=${label} value=${value??""} onChange=${onChange||(()=>{})} type=${type} options=${options} disabled=${disabled} help=${help} placeholder=${placeholder} full=${full}/>`;
}
function PDSection({children,title,actions=null,first=false}){
  return html`<div className=${first?"sectiontitle":"sectiontitle pd-module-title"}>${title}${actions?html`<span>${actions}</span>`:null}</div>${children}`;
}
/* Property Director map: presentation-only; coordinates persist through the existing hotel bundle save. */
let propertyMapModulePromise = null;
function loadPropertyMapModule(){
  if(!propertyMapModulePromise){
    propertyMapModulePromise=(async()=>{
      const cssUrl="https://unpkg.com/maplibre-gl@6.15.0/dist/maplibre-gl.css";
      if(!document.querySelector('link[data-skandi-property-map-css]')){
        const sheet=document.createElement("link");
        sheet.rel="stylesheet";
        sheet.href=cssUrl;
        sheet.setAttribute("data-skandi-property-map-css","");
        document.head.appendChild(sheet);
      }
      return import("https://unpkg.com/maplibre-gl@6.15.0/dist/maplibre-gl.mjs");
    })().catch(error=>{propertyMapModulePromise=null;throw error});
  }
  return propertyMapModulePromise;
}
function propertyMapCoordinates(latitude,longitude){
  if(latitude==null||longitude==null||String(latitude).trim()===""||String(longitude).trim()==="")return null;
  const lat=Number(latitude),lng=Number(longitude);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90||lng < -180||lng > 180)return null;
  return {lat,lng};
}
function PDPropertyMap({latitude,longitude,onCoordinates}){
  const containerRef=useRef(null);
  const mapRef=useRef(null);
  const markerRef=useRef(null);
  const createMarkerRef=useRef(null);
  const latestCoordinatesRef=useRef({latitude,longitude});
  const onCoordinatesRef=useRef(onCoordinates);
  const [loadingState,setLoadingState]=useState("loading");
  latestCoordinatesRef.current={latitude,longitude};
  onCoordinatesRef.current=onCoordinates;
  useEffect(()=>{
    let active=true;
    loadPropertyMapModule().then(lib=>{
      const host=containerRef.current;
      if(!active||!host)return;
      const initial=propertyMapCoordinates(latestCoordinatesRef.current.latitude,latestCoordinatesRef.current.longitude);
      const map=new lib.Map({
        container:host,
        style:"https://tiles.openfreemap.org/styles/liberty",
        center:initial?[initial.lng,initial.lat]:[0,20],
        zoom:initial?13:1.6,
        attributionControl:true
      });
      mapRef.current=map;
      map.addControl(new lib.NavigationControl({showCompass:false}),"top-right");
      const setMarker=point=>{
        if(!markerRef.current){
          markerRef.current=new lib.Marker({color:"#005EB8",draggable:true})
            .setLngLat([point.lng,point.lat]).addTo(map);
          markerRef.current.on("dragend",()=>{
            const p=markerRef.current?.getLngLat();
            if(p)onCoordinatesRef.current(Number(p.lat.toFixed(6)),Number(p.lng.toFixed(6)));
          });
        }else markerRef.current.setLngLat([point.lng,point.lat]);
      };
      createMarkerRef.current=setMarker;
      if(initial)setMarker(initial);
      map.on("click",event=>{
        const point=event.lngLat;
        if(!point)return;
        setMarker(point);
        onCoordinatesRef.current(Number(point.lat.toFixed(6)),Number(point.lng.toFixed(6)));
      });
      map.on("load",()=>{if(active){map.resize();setLoadingState("ready")}});
      map.on("error",event=>{
        console.warn("[SKANDI Property Map] Map rendering issue",event?.error||event);
        if(active&&!map.isStyleLoaded())setLoadingState("unavailable");
      });
      requestAnimationFrame(()=>{if(active)map.resize()});
    }).catch(error=>{
      console.warn("[SKANDI Property Map] Map unavailable",error);
      if(active)setLoadingState("unavailable");
    });
    return()=>{
      active=false;
      createMarkerRef.current=null;
      markerRef.current=null;
      if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
    };
  },[]);
  useEffect(()=>{
    const map=mapRef.current;
    if(!map||!createMarkerRef.current)return;
    const point=propertyMapCoordinates(latitude,longitude);
    if(point){
      createMarkerRef.current(point);
      map.easeTo({center:[point.lng,point.lat],zoom:Math.max(map.getZoom(),11),duration:250});
    }else if(markerRef.current){
      markerRef.current.remove();
      markerRef.current=null;
    }
  },[latitude,longitude]);
  return html`<div>
    <div className="pd-map" aria-label="Property location map">
      <div ref=${containerRef} style=${{position:"absolute",inset:"0",width:"100%",height:"100%"}}></div>
      ${loadingState!=="ready"?html`<div className="pd-map-empty" style=${{position:"relative",pointerEvents:"none",background:"#E1E6EB",padding:"10px"}}>${loadingState==="unavailable"?"Map unavailable. Enter coordinates above.":"Loading property map…"}</div>`:null}
    </div>
    <div className="pd-muted" style=${{marginTop:"4px"}}>Select a location or drag the pin to set coordinates.</div>
  </div>`;
}
function PDPropertyWorkspace({bundle,boot,onClose,onSaved,setBusy,setToast}){
  const [draft,setDraft]=useState(()=>clone(bundle));
  const [tab,setTab]=useState("MASTER");
  const [lang,setLang]=useState("SV");
  const [translationBusy,setTranslationBusy]=useState(false);
  const [translationReview,setTranslationReview]=useState({});
  const [assetPicker,setAssetPicker]=useState(null);
  const [auditRows,setAuditRows]=useState([]);
  const [auditError,setAuditError]=useState("");
  const [auditLoading,setAuditLoading]=useState(false);
  const rec=draft.record;
  const d=rec.details||{};
  const catalog=draft.catalog||{};
  const rooms=Array.isArray(d.rooms)?d.rooms:[];
  const sells=Array.isArray(d.sellingRooms)?d.sellingRooms:[];
  const channels=Array.isArray(d.channels)?d.channels:[];
  const mappings=Array.isArray(d.mappings)?d.mappings:[];
  const facilities=Array.isArray(d.facilities)?d.facilities:[];
  const facts=Array.isArray(d.facts)?d.facts:[];
  const media=(draft.media||[]).map(normalizeMedia);
  const languages=[...new Set(["EN",...(boot.languages||[]),"SV","NO","DA","FI"].map(x=>String(x).toUpperCase()))];
  const localized=(draft.localizedContent||[]).map(normalizeLocalized);
  const en=localized.find(x=>x.language==="EN")||normalizeLocalized({language:"EN"});
  const current=localized.find(x=>x.language===lang)||normalizeLocalized({language:lang});
  const geography=(boot.records||[]).filter(x=>["DESTINATION","AREA"].includes(x.entityType));
  const airports=(boot.records||[]).filter(x=>x.entityType==="AIRPORT");
  const destOptions=[{value:"",label:"Choose..."},...geography.filter(x=>x.entityType==="DESTINATION").map(x=>({value:x.id,label:`${x.code||""} ${x.name}`}))];
  const areaOptions=[{value:"",label:"Choose..."},...geography.filter(x=>x.entityType==="AREA").map(x=>({value:x.id,label:`${x.code||""} ${x.name}`}))];
  const airportOptions=[{value:"",label:"Choose..."},...airports.map(x=>({value:x.id,label:`${x.code||""} ${x.name}`}))];
  function update(path,value){setDraft(old=>{const next=clone(old);setPath(next.record,path,value);return next})}
  function setDetails(name,val){update(`details.${name}`,val)}
  function setCatalog(name,val){setDraft(old=>({...old,catalog:{...(old.catalog||{}),[name]:val}}))}
  function setLangValue(name,val){setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);if(i<0){next.localizedContent.push(normalizeLocalized({language:lang}));i=next.localizedContent.length-1;}next.localizedContent[i]={...next.localizedContent[i],[name]:val};return next});if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])))}
  function setLangArray(name,position,value,action="set"){
    setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];
      let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);
      if(i<0){next.localizedContent.push(normalizeLocalized({language:lang}));i=next.localizedContent.length-1;}
      const row=normalizeLocalized(next.localizedContent[i]);const items=[...(Array.isArray(row[name])?row[name]:[])];
      if(action==="add")items.push("");else if(action==="drop")items.splice(position,1);else items[position]=value;
      row[name]=items;next.localizedContent[i]=row;return next});
    if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));
  }
  const englishEditable=lang==="EN";
  function generateEnglishDraft(){
    const hotelName=text(rec.name).trim();
    if(!hotelName){setToast("Enter the property name before preparing English content.",true);return}
    const location=[text(d.city).trim(),text(d.countryName||d.country).trim()].filter(Boolean).join(", ");
    const featureList=Array.isArray(d.facilities)?d.facilities.filter(x=>typeof x==="string"&&x.trim()).slice(0,5):[];
    const base=location?`${hotelName} is located in ${location}.`:`${hotelName} is a hotel.`;
    const amenities=featureList.length?` Facilities include ${featureList.join(", ")}.`:"";
    const shortDescription=base+amenities;
    const operations=[d.checkIn?`Check-in: ${d.checkIn}.`:"",d.checkOut?`Check-out: ${d.checkOut}.`:""].filter(Boolean).join(" ");
    const title=hotelName;
    const seoTitle=location?`${hotelName} | ${text(d.city).trim()}`:hotelName;
    const seoDescription=`${hotelName}${location?` in ${location}`:""}. ${featureList.length?`Facilities: ${featureList.join(", ")}.`:"View property details with SKANDI TRAVELS."}`.slice(0,160);
    const suggested={title,shortDescription,fullDescription:[shortDescription,operations].filter(Boolean).join("\n\n"),seoTitle:seoTitle.slice(0,60),seoDescription};
    const englishFields=Object.keys(suggested);
    setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()==="EN");if(i<0){next.localizedContent.push(normalizeLocalized({language:"EN"}));i=next.localizedContent.length-1}
      const row=normalizeLocalized(next.localizedContent[i]);for(const key of englishFields){if(!text(row[key]).trim())row[key]=suggested[key]}next.localizedContent[i]=row;return next});
    setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));
    setToast("English draft prepared from recorded property information. Review the content before translating.");
  }
  async function translateFromEN(){
    if(lang==="EN")return;
    const source=normalizeLocalized((draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()==="EN")||{});
    const translatableKeys=["title","eyebrow","shortDescription","fullDescription","importantInformation","seoTitle","seoDescription","highlights","included","notIncluded"];
    const input={};for(const key of translatableKeys){const value=source[key];if(Array.isArray(value)&&value.length)input[key]=value;else if(typeof value==="string"&&value.trim())input[key]=value.trim()}
    if(!Object.keys(input).length){setToast("Enter or generate English property content first.",true);return}
    const existing=(draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()===lang);
    if(existing&&translatableKeys.some(key=>Array.isArray(existing[key])?existing[key].length:typeof existing[key]==="string"&&existing[key].trim())){
      if(!confirm(`Replace the current ${lang} text with a new translation from English? Manual edits in that language will be overwritten.`))return;
    }
    try{
      setTranslationBusy(true);
      setBusy(`Generating ${lang} content…`);
      const result=await request("INVENTORY_V9_TRANSLATE_HOTEL_CONTENT",{entityType:"HOTEL",targetLanguage:lang,source:input});
      if(result?.ok!==true||result.targetLanguage!==lang||!result.translated||result.reviewRequired!==true)throw new Error("Language generation did not return complete content.");
      const translated=result.translated;
      if(!Object.keys(input).every(key=>Object.prototype.hasOwnProperty.call(translated,key)))throw new Error("Some property content was not translated.");
      setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let index=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);
        const updated={...normalizeLocalized(index>=0?next.localizedContent[index]:{language:lang}),...translated,language:lang};if(index<0)next.localizedContent.push(updated);else next.localizedContent[index]=updated;return next});
      setTranslationReview(old=>({...old,[lang]:true}));
      setToast(`${lang} content generated. Review names, facts and wording, then save the property.`);
    }catch(error){setToast(error?.message||"Language generation could not be completed.",true)}
    finally{setBusy("");setTranslationBusy(false)}
  }
  function editRoomOccupancy(index,field,value){setDraft(old=>{const next=clone(old);const rows=Array.isArray(next.record.details.rooms)?next.record.details.rooms:[];next.record.details.rooms=rows.map((r,i)=>{if(i!==index)return r;const updated={...r,[field]:value};updated.maxGuests=(Number(updated.adults)||0)+(Number(updated.children)||0);return updated});return next})}
  function editDetailRow(key,index,name,value){setDraft(old=>{const next=clone(old);const rows=Array.isArray(next.record.details?.[key])?next.record.details[key]:[];next.record.details[key]=rows.map((v,i)=>i===index?{...v,[name]:value}:v);return next})}
  function appendDetailRow(key,row){setDetails(key,[...(Array.isArray(d[key])?d[key]:[]),row])}
  function dropDetailRow(key,index){setDetails(key,(Array.isArray(d[key])?d[key]:[]).filter((_,i)=>i!==index))}
  function newId(){return (typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():`PD-${Date.now()}-${Math.random().toString(36).slice(2,12)}`}
  function updateMap(roomId,channelId,key,value){const i=mappings.findIndex(x=>x.roomId===roomId&&x.channelId===channelId);const newMap=i<0?{roomId,channelId,roomCode:"",rateCode:"",[key]:value}:{...mappings[i],[key]:value};setDetails("mappings",i<0?[...mappings,newMap]:mappings.map((x,j)=>i===j?newMap:x))}
  function addMediaAsset(asset){if(asset.visibility!=="PUBLIC"||!(asset.publicUrl||asset.previewUrl))return setToast("Select a public image with a usable URL from Asset Library.",true);const existing=media.find(m=>m.payload?.assetId===asset.id);if(existing)return setToast("This Asset Library image is already linked to the property.");const added=normalizeMedia({role:"GALLERY",url:asset.publicUrl||asset.previewUrl,sourceKind:"ASSET_LIBRARY",storageBucket:asset.bucket||"",storagePath:asset.storagePath||"",altText:asset.altText||asset.displayName||"",active:true,sortOrder:(media.length+1)*10,payload:{assetId:asset.id,assetCode:asset.assetCode||"",tag:"General",roomLink:""}});setDraft(old=>({...old,media:[...(old.media||[]),added]}));setAssetPicker(null)}
  function updateMedia(i,key,value){setDraft(old=>{const next=clone(old);if(key.startsWith("payload.")){const k=key.split(".")[1];next.media[i].payload={...(next.media[i].payload||{}),[k]:value};}else next.media[i][key]=value;return next})}
  async function archiveProperty(){
    if(!rec.id||rec.status==="ARCHIVED")return;
    if(!confirm(`Archive property ${rec.name||rec.code||rec.id}? This removes it from active and customer-visible inventory.`))return;
    try{
      setBusy("Archiving property…");
      const result=await request("INVENTORY_V9_ARCHIVE_RECORD",{id:rec.id,entityType:"HOTEL"});
      if(result?.ok!==true)throw new Error("The property could not be archived.");
      setToast("Property archived.");
      await onSaved?.({id:rec.id,entityType:"HOTEL",status:"ARCHIVED"});
      onClose();
    }catch(error){setToast(error.message||"Property archive failed.",true)}
    finally{setBusy("")}
  }
  async function save(){
    if(Object.values(translationReview).some(Boolean)){setToast("Review and confirm generated translations before saving the property.",true);return;}
    try{
      setBusy("Saving property…");
      const payload=clone(draft);
      payload.record.details={...(payload.record.details||{})};
      for(const key of ["logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets"])delete payload.record.details[key];
      if(!payload.catalog)payload.catalog={catalogType:"NONE",partnerTier:"",searchable:false,featured:false,homepageFeatured:false,searchPriority:100,searchKeywords:[],marketCodes:["ALL"],salesChannels:["WEB"],active:true};
      const response=await request("INVENTORY_V9_SAVE_BUNDLE",{bundle:payload});
      if(response?.ok!==true||!response?.bundle?.record?.id)throw new Error("The property could not be saved.");
      const saved=response.bundle;
      for(const m of saved.media||[]){const id=m?.payload?.assetId||m?.assetId;if(id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId:id,system:"Inventory Control",recordType:"HOTEL",recordId:saved.record.id,usageRole:m.role||"MEDIA",fieldName:"inventory_media_assets"})}catch(err){setToast(`Property saved; asset usage registration failed: ${err.message}`,true)}}
      setDraft(clone(saved));
      setToast("Property saved.");
      await onSaved?.(saved.record);
    }catch(err){setToast(err.message||"Property save failed.",true)}finally{setBusy("")}
  }
  async function getAudit(){if(!rec.id){setAuditRows([]);return;}setAuditLoading(true);setAuditError("");try{const r=await request("INVENTORY_V9_GET_AUDIT",{limit:300});const events=Array.isArray(r.audit)?r.audit:[];setAuditRows(events.filter(a=>String(a.entityId||a.recordId||"")===String(rec.id)))}catch(err){setAuditError(err.message)}finally{setAuditLoading(false)}}
  useEffect(()=>{if(tab==="AUDIT")getAudit()},[tab,rec.id]);
  const addressIsObject=!!(d.address&&typeof d.address==="object"&&!Array.isArray(d.address));
  const addressText=addressIsObject?(d.address.line1||d.address.addressLine1||d.address.street||""):d.address||"";
  const setAddress=v=>addressIsObject?update("details.address.line1",v):setDetails("address",v);
  const distKm=d.distanceToAirport??"";
  const miles=distKm===""?"":Number.isFinite(Number(distKm))?(Number(distKm)*0.621371).toFixed(2):"";
  const status=rec.status||"DRAFT";
  const facilityGroups=[{name:"Wellness",items:["Pool","Spa","Gym","Sauna"]},{name:"Business",items:["Meeting Rooms","Co-working Space"]},{name:"Logistics",items:["EV Charging","Parking","Free Wi-Fi","Restaurant","Pet Friendly"]}];
  const published=rec.status==="PUBLISHED";
  const locName=(id)=>((boot.records||[]).find(x=>x.id===id)?.name)||"";
  const renderMaster=()=>html`<div className="card panel">
    <${PDSection} title="General Information" first=${true}>
      <div className="formgrid three">
        <${PDField} label="System Code" value=${rec.code} onChange=${v=>update("code",v)} help="Unique property code"/>
        <${PDField} label="Master Name" value=${rec.name} onChange=${v=>update("name",v)}/>
        <${PDField} label="Brand / Chain" value=${d.brand||""} onChange=${v=>setDetails("brand",v)} help="Supplier details may change after refresh"/>
        <${PDField} label="Property Type" type="select" options=${ENUM.propertyType} value=${d.propertyType||""} onChange=${v=>setDetails("propertyType",v)}/>
        <${PDField} label="SKANDI Tier" type="select" options=${["SIGNATURE","SELECT","ESSENTIAL","CLASSIC"]} value=${catalog.partnerTier||""} onChange=${v=>setCatalog("partnerTier",v)}/>
        <${PDField} label="Settlement Currency" type="select" options=${ENUM.currency} value=${rec.commercial?.currency||"USD"} onChange=${v=>update("commercial.currency",v)}/>
        <${PDField} label="URL Slug" value=${rec.slug||""} onChange=${v=>update("slug",v)} help="Blank = generated from Master Name"/>
        <${PDField} label="Public ID" value=${rec.publicId||""} disabled=${true} help="Assigned by SKANDI TRAVELS"/>
        <${PDField} label="Status" type="select" options=${STATUS} value=${status} onChange=${v=>update("status",v)}/>
      </div>
    </${PDSection}>
    <${PDSection} title="Geography & Routing">
      <div className="formgrid">
        <div>
          <div className="formgrid"><${PDField} label="Destination" type="select" options=${destOptions} value=${d.destinationId||""} onChange=${v=>setDetails("destinationId",v)}/><${PDField} label="Area / Resort" type="select" options=${areaOptions} value=${d.areaId||""} onChange=${v=>setDetails("areaId",v)}/></div>
          <div className="formgrid" style=${{marginTop:"12px"}}><${PDField} label="Address" value=${addressText} onChange=${setAddress}/><${PDField} label="City" value=${d.city||""} onChange=${v=>setDetails("city",v)}/></div>
          <div className="formgrid" style=${{marginTop:"12px"}}><${PDField} label="Postal Code" value=${d.postalCode||""} onChange=${v=>setDetails("postalCode",v)}/><${PDField} label="Country" value=${d.countryName||d.country||""} onChange=${v=>setDetails("countryName",v)}/></div>
          <div className="formgrid" style=${{marginTop:"12px"}}><${PDField} label="Nearest Airport" type="select" value=${d.nearestAirportId||""} options=${airportOptions} onChange=${v=>setDetails("nearestAirportId",v)}/><${PDField} label="Transfer Time (Min)" type="number" value=${d.transferTimeMinutes??""} onChange=${v=>setDetails("transferTimeMinutes",v)}/></div>
          <div className="pd-field-row" style=${{marginTop:"12px"}}><${PDField} label="Distance to Airport (km)" type="number" value=${distKm} onChange=${v=>setDetails("distanceToAirport",v)}/><span style=${{fontSize:"10px",flex:"0 0 auto"}}>⇄</span><${PDField} label="Distance (mi)" type="number" value=${miles} onChange=${v=>setDetails("distanceToAirport",v===""?null:Number(v)/0.621371)}/></div>
          ${Number(distKm)>25&&!d.transferTimeMinutes?html`<div className="notice warn" style=${{marginTop:"8px"}}>Distance exceeds 25 km. Confirm transfer information.</div>`:null}
        </div>
        <div><div className="pd-field-row"><${PDField} label="Latitude" type="number" value=${d.latitude??""} onChange=${v=>setDetails("latitude",v)}/><${PDField} label="Longitude" type="number" value=${d.longitude??""} onChange=${v=>setDetails("longitude",v)}/></div><${PDPropertyMap} latitude=${d.latitude} longitude=${d.longitude} onCoordinates=${(latitude,longitude)=>setDraft(old=>{const next=clone(old);next.record.details={...(next.record.details||{}),latitude,longitude};return next})}/></div>
      </div>
    </${PDSection}>
    <${PDSection} title="Facilities & Ratings">
      <div className="formgrid four"><${PDField} label="Star Rating" type="number" value=${d.officialStarRating??""} onChange=${v=>setDetails("officialStarRating",v)}/><${PDField} label="Editorial Rating" type="number" value=${d.skandiRating??""} onChange=${v=>setDetails("skandiRating",v)}/><${PDField} label="Guest Rating" type="number" value=${d.guestRating??""} onChange=${v=>setDetails("guestRating",v)}/><${PDField} label="Review Count" type="number" value=${d.reviewCount??""} onChange=${v=>setDetails("reviewCount",v)}/></div>
      <div className="notice" style=${{marginTop:"12px"}}>Enable facilities. Assign one HERO facility for primary display.</div>
      <div className="formgrid three">${facilityGroups.map(group=>html`<div><div className="sectiontitle">${group.name}</div>${group.items.map(name=>html`<label className="pd-check-row"><input type="checkbox" checked=${facilities.includes(name)} onChange=${()=>{const active=facilities.includes(name);setDetails("facilities",active?facilities.filter(x=>x!==name):[...facilities,name]);if(active&&d.heroFacility===name)setDetails("heroFacility","")}}/><span>${name}</span>${facilities.includes(name)?html`<button className=${`btn small ${d.heroFacility===name?"cyan":""}`} type="button" onClick=${e=>{e.preventDefault();setDetails("heroFacility",name)}}>HERO</button>`:null}</label>`)}</div>`)}</div>
      <${ListField} label="Other Facilities — one per line" value=${facilities.filter(x=>!facilityGroups.some(group=>group.items.includes(x)))} onChange=${v=>setDetails("facilities",[...facilities.filter(x=>facilityGroups.some(group=>group.items.includes(x))),...v])}/>
    </${PDSection}>
    <${PDSection} title="Policies & Operational Facts">
      <div className="formgrid three"><${PDField} label="Check-in Time" type="time" value=${d.checkinTime||""} onChange=${v=>setDetails("checkinTime",v)}/><${PDField} label="Check-out Time" type="time" value=${d.checkoutTime||""} onChange=${v=>setDetails("checkoutTime",v)}/><${PDField} label="Min Age" type="number" value=${d.minimumCheckinAge??""} onChange=${v=>setDetails("minimumCheckinAge",v)}/></div>
      <div className="smartgroup" style=${{marginTop:"12px"}}><div className="smarttitle"><span>Hotel Facts</span><button className="btn small" onClick=${()=>appendDetailRow("facts",{label:"",value:""})}>+ APPEND FACT</button></div>
        ${facts.length?html`<div className="smartlist">${facts.map((f,i)=>html`<div className="smartrow"><div className="formgrid"><${PDField} label="Label" value=${f.label||""} onChange=${v=>editDetailRow("facts",i,"label",v)}/><${PDField} label="Value" value=${f.value||""} onChange=${v=>editDetailRow("facts",i,"value",v)}/></div><button className="btn small danger" onClick=${()=>dropDetailRow("facts",i)}>DROP</button></div>`)}</div>`:html`<div className="empty">No operational facts assigned.</div>`}
      </div>
    </${PDSection}>
    <${PDSection} title="Publishing & Visibility">
      <div className="formgrid three"><${Toggle} label="Active" value=${rec.active!==false} onChange=${v=>update("active",v)}/><${Toggle} label="Customer Visible" value=${rec.customerVisible===true} onChange=${v=>update("customerVisible",v)}/><${Toggle} label="ALTEA Visible" value=${rec.alteaVisible!==false} onChange=${v=>update("alteaVisible",v)}/></div>
    </${PDSection}>
  </div>`;
  const renderRooms=()=>html`<div className="card panel">
    <div className="paneltitle"><span>Physical Inventory (Constraints)</span><button className="btn primary small" onClick=${()=>appendDetailRow("rooms",{code:"",name:"",roomType:"",bedType:"",adults:2,children:0,maxGuests:2,sizeSqm:"",window:true})}>+ NEW PHY ROOM</button></div>
    <div className="tablewrap"><table className="table"><thead><tr><th>INT Code</th><th>Bedding</th><th>ADT</th><th>CHD</th><th>CAP</th><th>SQM</th><th>WIN</th><th>Actions</th></tr></thead><tbody>
      ${rooms.length?rooms.map((r,i)=>html`<tr><td><input className="input" value=${r.code||""} onInput=${e=>editDetailRow("rooms",i,"code",e.target.value)} placeholder="STD-TWN"/></td><td><input className="input" value=${r.bedType||""} onInput=${e=>editDetailRow("rooms",i,"bedType",e.target.value)} placeholder="2 TWIN"/></td><td><input className="input" type="number" style=${{width:"56px"}} value=${r.adults??r.maxGuests??0} onInput=${e=>editRoomOccupancy(i,"adults",numOrNull(e.target.value))}/></td><td><input className="input" type="number" style=${{width:"56px"}} value=${r.children??0} onInput=${e=>editRoomOccupancy(i,"children",numOrNull(e.target.value))}/></td><td><b>${r.maxGuests??((Number(r.adults)||0)+(Number(r.children)||0))}</b></td><td><input className="input" style=${{width:"80px"}} value=${r.sizeSqm??""} onInput=${e=>editDetailRow("rooms",i,"sizeSqm",e.target.value)}/></td><td><select className="select" value=${r.window===false?"NO":"YES"} onChange=${e=>editDetailRow("rooms",i,"window",e.target.value==="YES")}><option value="YES">YES</option><option value="NO">NO</option></select></td><td><div className="pd-flex"><button className="btn small" onClick=${()=>appendDetailRow("rooms",{...r,code:`${r.code||"ROOM"}-COPY`})}>CLONE</button><button className="btn small danger" onClick=${()=>dropDetailRow("rooms",i)}>DROP</button></div></td></tr>`):html`<tr><td colSpan="8"><div className="empty">No physical room definitions.</div></td></tr>`}
    </tbody></table></div>
    ${rooms.some(r=>r.window===false)?html`<div className="notice warn">Windowless rooms require accurate customer-facing description. Check the stored room descriptions before publishing.</div>`:null}
    <div className="paneltitle pd-module-title"><span>Selling Configurations (Marketing)</span><button className="btn primary small" onClick=${()=>appendDetailRow("sellingRooms",{id:newId(),physId:"",name:"",priority:100,active:true})}>+ NEW SELL PKG</button></div>
    <div className="tablewrap"><table className="table"><thead><tr><th>Physical Link</th><th>Display Name</th><th>Priority</th><th>Active</th><th>Action</th></tr></thead><tbody>
      ${sells.length?sells.map((r,i)=>html`<tr><td><select className="select" value=${r.physId||""} onChange=${e=>editDetailRow("sellingRooms",i,"physId",e.target.value)}><option value="">Select PHY...</option>${rooms.map(p=>html`<option value=${p.code}>${p.code||"New room"}</option>`)}</select></td><td><input className="input" value=${r.name||""} onInput=${e=>editDetailRow("sellingRooms",i,"name",e.target.value)}/></td><td><input className="input" type="number" style=${{width:"76px"}} value=${r.priority??100} onInput=${e=>editDetailRow("sellingRooms",i,"priority",numOrNull(e.target.value))}/></td><td><select className="select" value=${r.active!==false?"YES":"NO"} onChange=${e=>editDetailRow("sellingRooms",i,"active",e.target.value==="YES")}><option>YES</option><option>NO</option></select></td><td><button className="btn small danger" onClick=${()=>{dropDetailRow("sellingRooms",i);setDetails("mappings",mappings.filter(x=>x.roomId!==r.id))}}>DROP</button></td></tr>`):html`<tr><td colSpan="5"><div className="empty">No selling packages defined.</div></td></tr>`}
    </tbody></table></div><div className="pd-muted">Configure rooms and selling packages. Availability is managed separately.</div>
  </div>`;
  const renderChannels=()=>html`<div className="card panel">
    <div className="paneltitle"><span>Property Channels</span><button className="btn primary small" onClick=${()=>appendDetailRow("channels",{id:newId(),provider:"AMADEUS",propId:"",active:true})}>+ ADD CHANNEL</button></div>
    <div className="tablewrap"><table className="table"><thead><tr><th>Channel</th><th>Property ID</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      ${channels.length?channels.map((r,i)=>html`<tr><td><select className="select" value=${r.provider||""} onChange=${e=>editDetailRow("channels",i,"provider",e.target.value)}><option value="AMADEUS">ALTEA</option><option value="DUFFEL">Supplier channel 1</option><option value="HOTELBEDS">Supplier channel 2</option></select></td><td><input className="input" value=${r.propId||""} onInput=${e=>editDetailRow("channels",i,"propId",e.target.value)}/></td><td><select className="select" value=${r.active!==false?"YES":"NO"} onChange=${e=>editDetailRow("channels",i,"active",e.target.value==="YES")}><option>YES</option><option>NO</option></select></td><td><button className="btn small danger" onClick=${()=>{dropDetailRow("channels",i);setDetails("mappings",mappings.filter(x=>x.channelId!==r.id))}}>DROP</button></td></tr>`):html`<tr><td colSpan="4"><div className="empty">No channel identifiers recorded.</div></td></tr>`}
    </tbody></table></div>
    <div className="paneltitle pd-module-title">Distribution Matrix</div>
    <div className="notice">Enter the room and rate codes for each channel.</div>
    <div className="tablewrap pd-scroll"><table className="table"><thead><tr><th style=${{minWidth:"200px"}}>Selling Package</th>${channels.map(c=>html`<th>${channelDisplayLabel(c.provider,catalog)}<div className="pd-muted">${c.propId||"No ID"}</div></th>`)}</tr></thead><tbody>
      ${sells.length?sells.map(s=>html`<tr><td><b>${s.name||"Unnamed package"}</b></td>${channels.map(c=>{const m=mappings.find(x=>x.roomId===s.id&&x.channelId===c.id)||{};return html`<td className=${`matrix-cell ${!m.roomCode?"matrix-missing":""}`}><div className="pd-flex" style=${{flexWrap:"nowrap"}}><input className="matrix-input" value=${m.roomCode||""} placeholder="RM CD" aria-label=${`${s.name} ${channelDisplayLabel(c.provider,catalog)} room code`} onInput=${e=>updateMap(s.id,c.id,"roomCode",e.target.value)}/><input className="matrix-input" value=${m.rateCode||""} placeholder="RT CD" aria-label=${`${s.name} ${channelDisplayLabel(c.provider,catalog)} rate code`} onInput=${e=>updateMap(s.id,c.id,"rateCode",e.target.value)}/></div></td>`})}</tr>`):html`<tr><td colSpan=${channels.length+1}><div className="empty">Matrix requires selling packages.</div></td></tr>`}
    </tbody></table></div>
  </div>`;
  const renderCms=()=>html`<div className="card panel">
    <div className="paneltitle">Multilingual Content</div>
    <div className="pd-flex" style=${{justifyContent:"space-between",alignItems:"flex-end",marginBottom:"12px",gap:"10px",flexWrap:"wrap"}}>
      <div className="field w240"><label>Content Language</label><select className="select" value=${lang} onChange=${e=>setLang(e.target.value)}><option value="EN">EN · English source</option>${languages.filter(x=>x!=="EN").map(x=>html`<option value=${x}>${({SV:"Swedish",NO:"Norwegian",DA:"Danish",FI:"Finnish",DE:"German",FR:"French",ES:"Spanish",IT:"Italian",NL:"Dutch",PT:"Portuguese",EL:"Greek"})[x]||x} (${x})</option>`)}</select></div>
      <div className="toolbar"><button className="btn" onClick=${generateEnglishDraft}>Prepare English Draft</button>${!englishEditable?html`<button className="btn cyan" disabled=${translationBusy} onClick=${translateFromEN}>${translationBusy?"TRANSLATING…":`GENERATE ${lang} TRANSLATION`}</button>`:null}</div>
    </div>
    <div className="split-screen">
      <div style=${{background:"#F9FAFB",padding:"12px",border:"1px solid var(--line2)"}}>
        <div className="sectiontitle" style=${{marginTop:0}}>English Source</div>
        <div className="pd-muted" style=${{marginBottom:"8px"}}>Select English above to edit this source.</div>
        <${PDField} label="Content Title" value=${en.title||""} disabled=${true}/>
        <${PDField} label="Short Description" type="textarea" value=${en.shortDescription||""} disabled=${true}/>
        <${PDField} label="Full Description" type="textarea" value=${en.fullDescription||""} disabled=${true}/>
        <${PDField} label="SEO Title" value=${en.seoTitle||""} disabled=${true}/>
        <${PDField} label="SEO Description" type="textarea" value=${en.seoDescription||""} disabled=${true}/>
      </div>
      <div>
        <div className="sectiontitle" style=${{marginTop:0}}>${englishEditable?"Edit English Source":`Translation (${lang})`}</div>
        ${translationReview[lang]?html`<div className="notice warn"><div>Review the generated content, property names, and local details before saving.</div><button className="btn small" style=${{marginTop:"6px"}} onClick=${()=>setTranslationReview(old=>({...old,[lang]:false}))}>CONFIRM ${lang} CONTENT REVIEWED</button></div>`:null}
        <${PDField} label="Content Title" value=${current.title||""} onChange=${v=>setLangValue("title",v)}/>
        <${PDField} label="Short Description" type="textarea" value=${current.shortDescription||""} onChange=${v=>setLangValue("shortDescription",v)}/>
        <${PDField} label="Full Description" type="textarea" value=${current.fullDescription||""} onChange=${v=>setLangValue("fullDescription",v)}/>
        <${PDField} label="Section Heading" value=${current.eyebrow||""} onChange=${v=>setLangValue("eyebrow",v)}/>
        ${["highlights","included","notIncluded"].map((name)=>html`<div className="smartgroup"><div className="smarttitle"><span>${({highlights:"Highlights",included:"Included",notIncluded:"Not Included"})[name]}</span><button className="btn small" onClick=${()=>setLangArray(name,0,"","add")}>+ ADD</button></div>${(current[name]||[]).map((item,index)=>html`<div className="pd-flex" style=${{alignItems:"flex-start",marginBottom:"6px"}}><input className="input" aria-label=${`${name} item ${index+1}`} value=${item} onInput=${e=>setLangArray(name,index,e.target.value)}/><button className="btn small danger" onClick=${()=>setLangArray(name,index,"","drop")}>REMOVE</button></div>`)}</div>`)}
        <${PDField} label="Important Information" type="textarea" value=${current.importantInformation||""} onChange=${v=>setLangValue("importantInformation",v)}/>
        <div className="sectiontitle">Website Search Details</div>
        <${PDField} label="SEO Title" value=${current.seoTitle||""} onChange=${v=>setLangValue("seoTitle",v)}/>
        <div className=${`char-count ${(current.seoTitle||"").length>60?"over":""}`}>${(current.seoTitle||"").length} / 60</div>
        <${PDField} label="SEO Description" type="textarea" value=${current.seoDescription||""} onChange=${v=>setLangValue("seoDescription",v)}/>
        <div className=${`char-count ${(current.seoDescription||"").length>160?"over":""}`}>${(current.seoDescription||"").length} / 160</div>
        <div className="seo-preview" style=${{marginTop:"12px"}}><div className="seo-url">skanditravels.com &gt; hotels &gt; ${rec.slug||"hotel"}</div><div className="seo-title">${current.seoTitle||"Page Title"}</div><div className="seo-desc">${current.seoDescription||"Page description will appear here in search results."}</div></div>
      </div>
    </div>
    <div className="paneltitle pd-module-title"><span>Media Repository</span><button className="btn primary small" onClick=${()=>setAssetPicker(assetContextForRecord(rec,"GALLERY"))}>+ ADD ASSET</button></div>
    <div className="media-grid">${media.length?media.map((m,i)=>html`<div className="media-card"><div className="assetthumb" style=${{height:"120px"}}>${m.url?html`<img className="media-img" alt=${m.altText||"Property image"} src=${m.url}/>`:html`<span>Image unavailable</span>`}</div><${PDField} label="Asset name / Alt" value=${m.altText||""} onChange=${v=>updateMedia(i,"altText",v)}/><${PDField} label="Media Role" type="select" options=${["HERO","GALLERY","ROOM","CARD","MOBILE","THUMBNAIL","LOGO"]} value=${m.role||"GALLERY"} onChange=${v=>updateMedia(i,"role",v)} disabled=${(m.payload?.provider||m.source)==="DUFFEL"}/><${PDField} label="Photo Tag" type="select" options=${["Exterior","Lobby","Room","Bathroom","General"]} value=${m.payload?.tag||"General"} onChange=${v=>updateMedia(i,"payload.tag",v)}/>${m.role==="ROOM"?html`<${PDField} label="Room Package" type="select" options=${[{value:"",label:"Select package"},...sells.map(s=>({value:s.id,label:s.name||s.id}))]} value=${m.payload?.roomLink||""} onChange=${v=>updateMedia(i,"payload.roomLink",v)}/>`:null}<button className="btn small danger" disabled=${(m.payload?.provider||m.source)==="DUFFEL"} onClick=${()=>setDraft(old=>({...old,media:old.media.filter((_,j)=>j!==i)}))}>DROP ASSET</button>${(m.payload?.provider||m.source)==="DUFFEL"?html`<div className="pd-muted">${catalog.catalogType==="SKANDI_PARTNER"?"SKANDI Partner-managed":"Supplier-managed"}</div>`:null}</div>`):html`<div className="empty" style=${{gridColumn:"1/-1"}}>No media assigned.</div>`}</div>
    ${assetPicker?html`<${AssetLibraryModal} context=${assetPicker} onClose=${()=>setAssetPicker(null)} onSelect=${addMediaAsset} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`;
  const renderAudit=()=>html`<div className="card panel">
    <div className="paneltitle">Property Verification</div>
    <div className="notice warn">Verification is currently unavailable. You can review property history below.</div>
    <div className="formgrid three"><${PDField} label="Source Type" type="select" options=${["Official Website","GDS Audit","Direct Contract","Phone Call"]} disabled=${true}/><${PDField} label="Verification URL / Notes" disabled=${true}/><div className="field"><label>Action</label><button className="btn cyan" disabled=${true} title="Verification is currently unavailable">LOG VERIFICATION</button></div></div>
    <div className="paneltitle pd-module-title"><span>Transaction Ledger</span><button className="btn small" disabled=${auditLoading} onClick=${getAudit}>REFRESH</button></div>
    ${auditError?html`<div className="notice bad">${employeeErrorMessage(auditError)}</div>`:null}
    <div className="tablewrap"><table className="table"><thead><tr><th>Timestamp</th><th>Operator</th><th>Action</th><th>Message</th></tr></thead><tbody>${auditRows.length?auditRows.map(x=>html`<tr><td>${String(x.timestamp||"").replace("T"," ").slice(0,19)}</td><td>${x.agentName||"—"}</td><td>${employeeAuditAction(x.eventType)}</td><td>${employeeAuditMessage(x.message)}</td></tr>`):html`<tr><td colSpan="4"><div className="empty">${auditLoading?"Retrieving property history…":"No matching property audit events."}</div></td></tr>`}</tbody></table></div>
  </div>`;
  return html`<div className="property-workspace" style=${{display:"flex",flexDirection:"column",height:"100%"}}>
    <div className="top"><div><button className="btn small" onClick=${onClose} style=${{marginBottom:"8px"}}>‹ BACK TO DIRECTORY</button><h1>[${rec.code||"NEW"}] ${rec.name||"New Property"}</h1></div><div className="toolbar"><div className="pd-header-status">${statusPill(status)}</div>${rec.id&&status!=="ARCHIVED"?html`<button className="btn small danger" onClick=${archiveProperty}>ARCHIVE PROPERTY</button>`:null}<button className="btn primary" onClick=${save}>COMMIT WORKSPACE</button></div></div>
    <div className="tabs">${[["MASTER","1. Master & Geo"],["ROOMS","2. Inventory Models"],["CHANNELS","3. Channel Matrix"],["CMS","4. Content & Media"],["AUDIT","5. Audit Gate"]].map(([id,label])=>html`<button className=${`tab ${tab===id?"active":""}`} onClick=${()=>setTab(id)}>${label}</button>`)}</div>
    <div className="property-body">${tab==="MASTER"?renderMaster():tab==="ROOMS"?renderRooms():tab==="CHANNELS"?renderChannels():tab==="CMS"?renderCms():renderAudit()}</div>
  </div>`;
}
function PropertyDirector({boot,masterFilter,setBusy,setToast,onSaved}){
  const [query,setQuery]=useState("");
  const [status,setStatus]=useState("");
  const [active,setActive]=useState(null);
  const [page,setPage]=useState(1);
  const canViewHotels=!masterFilter||masterFilter==="HOTEL";
  useEffect(()=>{if(!canViewHotels)setActive(null)},[canViewHotels]);
  const rows=(boot.records||[]).filter(x=>x.entityType==="HOTEL");
  const filtered=canViewHotels?rows.filter(h=>(!status||h.status===status)&&(!query||[h.name,h.code,h.slug,h.details?.city].join(" ").toLowerCase().includes(query.toLowerCase()))):[];
  const hotels=[...filtered].sort((a,b)=>text(a.name).localeCompare(text(b.name)));
  const pageSize=100;
  const totalPages=Math.max(1,Math.ceil(hotels.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const visible=hotels.slice((currentPage-1)*pageSize,currentPage*pageSize);
  async function openHotel(h){try{setBusy("Loading property…");const result=await request("INVENTORY_V9_GET_RECORD",{id:h.id,entityType:"HOTEL"});if(!result?.record||result.record.entityType!=="HOTEL")throw new Error("Hotel record was not returned from Inventory.");setActive(result)}catch(err){setToast(err.message,true)}finally{setBusy("")}}
  function createHotel(){setActive(recordBundle("HOTEL"))}
  if(active)return html`<${PDPropertyWorkspace} bundle=${active} boot=${boot} onClose=${()=>setActive(null)} onSaved=${onSaved} setBusy=${setBusy} setToast=${setToast}/>`;
  return html`<div className="grid">
    <div className="top"><div><div className="eyebrow">RIAINTRA / ALTEA</div><h1>Property Master Directory</h1><div className="sub">Choose a hotel to view or edit its details.</div></div><div className="toolbar"><button className="btn primary" disabled=${!canViewHotels} onClick=${createHotel}>+ INITIALIZE PROPERTY</button></div></div>
    ${!canViewHotels?html`<div className="notice warn">Master Filter is ${MASTER_FILTER_LABEL[masterFilter]||masterFilter}. Choose HOTELS or GLOBAL PORTFOLIO to open the property directory.</div>`:html`<div className="card panel">
      <div className="filters"><div className="field grow"><label>Property / Code</label><input className="input" value=${query} onInput=${e=>{setQuery(e.target.value);setPage(1)}} placeholder="Search real hotel records"/></div><div className="field w180"><label>Status</label><select className="select" value=${status} onChange=${e=>{setStatus(e.target.value);setPage(1)}}><option value="">ALL STATUSES</option>${STATUS.map(s=>html`<option value=${s}>${s}</option>`)}</select></div></div>
      <div className="tablewrap"><table className="table"><thead><tr><th>Type</th><th>Sys Code</th><th>Master Title</th><th>Dest</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${visible.length?visible.map(h=>html`<tr className="clickrow" onClick=${()=>openHotel(h)}><td>${h.details?.propertyType||"HOTEL"}</td><td><b>${h.code||"—"}</b></td><td>${h.name||"—"}</td><td>${(boot.records||[]).find(x=>x.id===h.details?.destinationId)?.code||h.details?.destinationCode||"—"}</td><td>${statusPill(h.status)}</td><td><button className="btn small" onClick=${e=>{e.stopPropagation();openHotel(h)}}>OPEN</button></td></tr>`):html`<tr><td colSpan="6"><div className="empty">No matching hotels found.</div></td></tr>`}
      </tbody></table></div><${Pagination} page=${currentPage} totalPages=${totalPages} total=${hotels.length} pageSize=${pageSize} onPage=${setPage}/>
    </div>`}
  </div>`;
}

function Overview({boot,setView,masterFilter}){
  const q=boot.quality||{},s=boot.stats||{};
  const scopedRecords=(boot.records||[]).filter(r=>!masterFilter||(masterFilter==="TOURS_ACTIVITIES"?["GUIDED_TOUR","ACTIVITY"].includes(r.entityType):r.entityType===masterFilter));
  const scopedCount=scopedRecords.length;
  const inScope=Boolean(masterFilter);
  return html`<div className="grid">
    <div className="stats">${(inScope?[["Records in scope",scopedCount],["Published",scopedRecords.filter(r=>r.status==="PUBLISHED").length],["Active",scopedRecords.filter(r=>r.active!==false).length],["Customer visible",scopedRecords.filter(r=>r.customerVisible===true).length],["ALTEA visible",scopedRecords.filter(r=>r.alteaVisible!==false).length]]:[["Travel Records",s.total],["Catalog Placements",s.catalog],["Searchable",s.searchableCatalog],["Aircraft",s.aircraft],["Cabins",s.cabins]]).map(([l,v])=>html`<div className="card stat"><span>${l}</span><strong>${v??0}</strong></div>`)}</div>
    <div className="split"><div className="card panel"><div className="paneltitle">Inventory Families</div><div className="grid" style=${{gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))"}}>${Object.entries(s.byType||{}).filter(([k])=>!masterFilter||masterFilter===k||(masterFilter==="TOURS_ACTIVITIES"&&["GUIDED_TOUR","ACTIVITY"].includes(k))).map(([k,v])=>html`<button className="btn" onClick=${()=>setView(k==="HOTEL"?"property":"master")}><b>${LABEL[k]||k}</b><br/><span className="sub">${v} records</span></button>`)}</div></div>
      <div className="card panel"><div className="paneltitle">Aircraft Sync Health</div><div className="kpirow"><div className="kpi"><b>${q.aircraftSync?.fleetTemplates??0}</b> fleet templates</div><div className="kpi"><b>${q.aircraftSync?.aircraftRecords??0}</b> aircraft records</div><div className="kpi"><b>${q.aircraftSync?.missing??0}</b> missing</div></div><div className=${`notice ${q.aircraftSync?.missing?"warn":""}`} style=${{marginTop:"12px"}}>${q.aircraftSync?.missing?"Open Aircraft & Cabin Studio and run Smart Sync to create missing records in Review.":"Fleet master is currently reconciled."}</div></div>
    </div>
    <div className="card panel"><div className="paneltitle">Operational Inventory</div><div className="stats">${[["Dated Capacity",s.dated],["Flight Legs",s.flightLegs],["Booking Classes",s.flightClasses],["Schedules",s.schedules],["Nesting Controls",s.nesting]].map(([l,v])=>html`<div className="stat"><span>${l}</span><strong>${v??0}</strong><em>${v?"loaded":"no rows yet"}</em></div>`)}</div></div>
  </div>`
}


function App(){
  const [boot,setBoot]=useState(null);
  const [view,setView]=useState("overview");
  const [masterFilter,setMasterFilter]=useState("");
  const [busy,setBusy]=useState("Connecting Inventory Control…");
  const [toast,setToastState]=useState(null);
  const [masterConfig,setMasterConfig]=useState(null);
  const [connectionError,setConnectionError]=useState("");
  function setToast(message,error=false){
    const display=error?employeeErrorMessage(message):text(message);
    if(error&&!requests.size&&INTERNAL_ISSUE_PATTERN.test(text(message)))logInventoryIssue("ui-error",{kind:"technical-response"});
    setToastState({message:display,error});setTimeout(()=>setToastState(null),4200);
  }
  async function refresh(){
    try{setBusy("Refreshing Inventory Control…");setConnectionError("");const r=await request("INVENTORY_V9_REFRESH",{});setBoot(r)}catch(e){if(!boot)setConnectionError(employeeErrorMessage(e.message,"Unable to load Inventory Control. Select Refresh to try again."));setToast(e.message,true)}finally{setBusy("")}
  }
  useEffect(()=>{
    let bootstrapSettled=false;
    let readyInterval=null;
    let bridgeWatchdog=null;
    function clearReadyTimers(){
      if(readyInterval!==null){clearInterval(readyInterval);readyInterval=null;}
      if(bridgeWatchdog!==null){clearTimeout(bridgeWatchdog);bridgeWatchdog=null;}
    }
    function message(e){
      if(e.source!==window.parent)return;
      const m=e.data||{};
      if(m.source===MASTER_PARENT && m.type==="SKANDI_MASTER_CONFIG"){setMasterConfig(m.payload||{});return}
      if(m.source!==PARENT)return;
      if(m.type==="INVENTORY_V9_HOST_READY"){if(!bootstrapSettled)sendReady();return}
      if(m.type==="INVENTORY_V9_BOOTSTRAP"){
        bootstrapSettled=true;clearReadyTimers();setBoot(m.payload);setConnectionError("");setBusy("");
      }
      if(m.type==="INVENTORY_ERROR"){
        const code=String(m.payload?.code||"");
        const raw=String(m.payload?.message||"Inventory request failed.");
        const p=requests.get(m.requestId);
        logInventoryIssue("backend-response",{action:p?.type||"connection",requestId:String(m.requestId||""),code});
        if(p){clearTimeout(p.timer);requests.delete(m.requestId);const error=new Error(raw);error.code=code;p.reject(error)}
        else if(String(m.requestId||"").startsWith("READY-")){
          bootstrapSettled=true;clearReadyTimers();setBusy("");setConnectionError("Unable to load Inventory Control. Select Refresh to try again.");
        }
        else setToast(raw,true);
        return;
      }
      if(m.type==="INVENTORY_V9_PROGRESS")return;
      const p=requests.get(m.requestId);
      if(p){clearTimeout(p.timer);requests.delete(m.requestId);p.resolve(m.payload||{});}
    }
    window.addEventListener("message",message);
    // The Wix component may mount after the first ready notification. Retry
    // only this read-only handshake; never automatically replay mutations.
    readyInterval=setInterval(()=>{if(!bootstrapSettled)sendReady()},1500);
    bridgeWatchdog=setTimeout(()=>{
      bootstrapSettled=true;clearReadyTimers();setBusy("");
      logInventoryIssue("connection-timeout",{action:"INVENTORY_V9_READY"});
      setConnectionError("Unable to load Inventory Control. Select Refresh to try again.");
    },REQUEST_TIMEOUT_MS);
    sendReady();
    window.parent.postMessage({source:SOURCE,type:"SKANDI_MASTER_CONFIG_REQUEST",payload:{}}, "*");
    return()=>{window.removeEventListener("message",message);clearReadyTimers()}
  },[]);


  const nav=[["overview","Workspace Dashboard"],["provider","Supplier & Distribution"],["master","Travel Inventory"],["property","Property Director"],["assets","Asset Library"],["dated","Inventory & Capacity"],["air","Air Inventory"],["aircraft","Aircraft & Cabin Studio"],["quality","Publishing & QA"],["audit","Audit"]];
  return html`<div className="shell">
    <header className="global-header">
      <div className="global-brand"><strong>ALTEA</strong><span className="system-label">SKANDI TRAVELS · INVENTORY CONTROL</span></div>
      <div className="global-controls">
        <div className="global-scope"><label htmlFor="inventoryMasterScope">Master Filter:</label><select id="inventoryMasterScope" aria-label="Master Filter" value=${masterFilter} onChange=${e=>setMasterFilter(e.target.value)}><option value="">GLOBAL PORTFOLIO</option>${MASTER_FILTERS.map(t=>html`<option value=${t}>${(MASTER_FILTER_LABEL[t]||t).toUpperCase()}</option>`)}</select></div>
        <span className="operator">OPE: RIAINTRA</span>
      </div>
    </header>
    <div className="shell-body"><aside className="sidebar"><div className="group">Navigation</div>${nav.map(([k,l])=>html`<button className=${`navbtn ${view===k?"active":""}`} onClick=${()=>setView(k)}>${l}</button>`)}</aside>
    <main className="main"><div className="top"><div><div className="eyebrow">SKANDI TRAVELS · ALTEA · RIAINTRA</div><h1>${nav.find(x=>x[0]===view)?.[1]||"Inventory Control"}</h1><div className="sub">Manage travel inventory, hotels, suppliers, rates and aircraft.</div></div><div className="toolbar"><button className="btn" onClick=${refresh}>Refresh</button></div></div>
      ${masterFilter&&!["overview","master","property","provider"].includes(view)?html`<div className="scope-label">Showing ${MASTER_FILTER_LABEL[masterFilter]||masterFilter}.</div>`:null}
      ${!boot?html`<div className="card panel"><div className=${`notice ${connectionError?"bad":""}`}><b>${connectionError?"Inventory Control is unavailable":"Connecting to Inventory Control…"}</b>${connectionError?html`<div style=${{marginTop:"8px"}}>${connectionError}</div>`:null}</div></div>`:
        view==="overview"?html`<${Overview} boot=${boot} setView=${setView} masterFilter=${masterFilter}/>`:
        view==="provider"?html`<${ProviderWorkspace} boot=${boot} setBoot=${setBoot} setBusy=${setBusy} setToast=${setToast} masterFilter=${masterFilter} setView=${setView}/>`:
        view==="master"?html`<${MasterRecords} boot=${boot} setBoot=${setBoot} setBusy=${setBusy} setToast=${setToast} masterFilter=${masterFilter} setMasterFilter=${setMasterFilter} setView=${setView}/>`:
        view==="property"?html`<${PropertyDirector} boot=${boot} masterFilter=${masterFilter} setBusy=${setBusy} setToast=${setToast} onSaved=${refresh}/>`:
        view==="assets"?html`<${AssetLibraryPanel} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="dated"?html`<${DatedInventory} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="air"?html`<${AirInventory} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="aircraft"?html`<${AircraftStudio} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="quality"?html`<${Quality} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        html`<${Audit} setBusy=${setBusy} setToast=${setToast}/>`}
    </main></div>
    ${busy?html`<div className="loading"><div className="loaderbox">${busy}</div></div>`:null}
    ${toast?html`<div className=${`toast ${toast.error?"error":""}`}>${toast.message}</div>`:null}
  </div>`
}
createRoot(document.getElementById("root")).render(html`<${React.StrictMode}><${App}/></${React.StrictMode}>`); 
</script>
</body>
</html>
```
{% endraw %}

### Airline record workflow

The airline editor groups information into Airline profile, At the airport, Cabins & onboard, Fares & baggage, and Disruptions & sources. Page content, media, related inventory, visibility and publishing remain separate. Airline records can link one country, airline group/supplier and primary hub airport under Related inventory; the hub relationship and descriptive hub information are maintained separately. The linked country also updates the airline's displayed country. Existing unlinked country text remains available for review.

Existing structured values and legacy Travel Info fields are displayed without replacing them on an unrelated save. When an airline service field is edited, Inventory Control updates its established Travel Info column as well as the inventory details used by the public projection. Where an existing structure contains fields not in the standard form, they remain editable and are preserved. Fare, baggage and service information is editorial guidance: the flight offer and airline remain authoritative for the passenger's particular itinerary.

The UI and Wix backend changes must be deployed together. Before release verify existing Thai Airways baggage/cabin records, linked country and airport, an unrelated save preserving legacy content, an edited field appearing in both inventory and Travel Info, a new airline with valid IATA/ICAO codes, and the published website. Changes are not applied to existing airline records until staff save them.

### Aircraft & Cabin Studio

Create an aircraft by selecting an existing operating airline and entering its equipment code and name; save the record before adding cabins, cabin views, interactive hotspots and walkthrough scenes. Airline and equipment code, and existing child codes, are fixed in the editor after creation to avoid silently breaking links. Airline identity and selected child references are checked on the server. Legacy unmodified references are retained for review.

Aircraft details are grouped into identity and seats, display and walkthrough, images, and review and visibility. Cabin, view, hotspot and scene edits save independently; unsaved aircraft details remain in the editor when a child record is saved. All active and inactive cabin records remain visible in the cabin list. Dragging a hotspot saves its new position and restores the previous position if the save fails.

Cabin records and the aircraft's configuration summary are separate stored values. The “Use active cabin records” action prepares the summary from active cabins; Save Aircraft persists the result. It does not overwrite the airline's fleet template. Review cabin-seat totals and source information for the specific aircraft configuration before publishing. Existing images must remain linked through Asset Library.

Deploy the Inventory Control embed and Wix backend together. In an authenticated preview, test creating an aircraft for an existing airline, adding cabins, selecting a view's cabin, saving a hotspot position, connecting scenes, preserving unsaved aircraft edits while saving a child, and checking the public aircraft view. Verify the airline fleet template separately before using Sync Airline Fleet.


### Airline guide and Walkaround — 2026-11-27

The previous sections document the historical editor. In the active Inventory Control embed, **Airline information** groups baggage and check-in, onboard services, and fleet information to match Travel Info. **Fleet & walkaround** opens Aircraft & Cabin Studio filtered to that airline.

1. Open the aircraft and select **Walkaround**. Add a scene, choose an image from the Asset Library, enter a passenger-facing title and save. Older cabin images appear alongside scenes.
2. Select a scene and choose **Add point**. Pick **Move to another scene**, **Show a note** or **Inspect a seat row**. Use the full-size scene image to position the point by click or the arrow keys. Save and confirm the point appears in the selected scene. A seat-row point zooms into the authored image and shows its label and notes.
3. Set **Starting scene** and use **Save Aircraft**. Existing forward and back scene links remain editable from **Edit scene**. Verify the linked destinations, active flags and aircraft visibility before publication.

Scenes and points use the existing aircraft child records and authenticated save action. New movement points use the existing action field with a destination scene or saved cabin image ID. The inventory core validates that it belongs to the same aircraft and has an active image. The staff embed and `src/backend/SKANDI_CORE/inventory.js` must both be available for authoring. Test a linked scene, a note and a seat inspection in Travel Info after the build is delivered.


## 2026-12-11 — Airline FIDS logo placement / INFO & LOG

Every airline record now has a FIDS tab with illustrative departure/arrival rows and desktop/mobile viewport selection. The Media placement FIDS_LOGO is a single airline-specific public image linked through the existing Asset Library and stored in the airline's existing media_assets JSON, independently of Logo/Thumbnail. Unsaved artwork is shown in the preview; no live flights are fetched and no publication happens from the preview. Use opaque wide artwork (suggested starting canvas 480 × 120 px), keep the wordmark inside the center safe area and check both widths. Shared board CSS uses cover with no padding. The public FIDS-specific asset takes precedence over Brandfetch, standard logo and historical fallback; a missing/failed image still falls back safely. No schema change. Sync the full inventory.js, flightStatus.js, publicContentInventoryProjection.js and public/inventoryMedia.js to Wix and use existing receivers.

Live Wix rendering and save/publication must be verified independently of compilation.

## 2026-12-11 — FIDS-only airline directory and themed logo variants

Supplier & Distribution → FIDS Airline Directory is a separate reference workspace. Supplier search and bounded bulk imports use the existing Duffel adapter. It stores only supplier identity, two-character IATA code, optional verified ICAO code, deterministic internal code, supplier logo, active flag, synchronization timestamps and public Asset Library artwork references. ICAO is not returned by the current Duffel adapter and must be verified manually. Imports never create Travel Inventory airlines. Existing main airline codes, even unpublished, shadow FIDS-only entries. Only flightStatus consumes the new merged FIDS projection; booking keeps the original main airline projection. The flight feed is still authoritative for schedules and operations. The directory is fetched on demand, never during Inventory bootstrap.

All inventory media editors now offer LOGO_LIGHT and LOGO_DARK in addition to LOGO. Names indicate the intended background. Existing files, neutral logos, and dedicated FIDS_LOGO placements remain unchanged. New variants use active public Asset Library images. Main airline and airport public projections carry variants, as does the generic master projection. FIDS selects the device's preferred color scheme for standard logo variants but always gives a dedicated FIDS_LOGO precedence. Travel Info guide/list/search logo markup uses native picture sources where variants are provided. Separate pages that still consume legacy logo fields need individual renderer migration before claiming universal live coverage. No automatic recoloring or generated images.

Migration 20261211190035_inventory_fids_airline_directory_and_logo_themes applied to SKANDI TRAVELS database; RLS enabled with server role only; existing rows untouched. Existing media role constraint expanded additively. No provider imports performed. Runtime deployment must synchronize all changed backend/public files; no new receiver or page controller.

## 2026-12-11 — Duffel destination identity and FIDS directory repair

FIDS resolves missing city and airport names with exact IATA matches from the existing Duffel place search, including nested city airports. Existing city labels remain authoritative; AirLabs cached geography and airport/IATA names are fallbacks. Bounded concurrent lookup and per-code caching preserve live board availability; no inventory airport is automatically created. The dedicated airline directory table was missing from the server-only Supabase REST allowlist, causing SUPABASE_OBJECT_NOT_ALLOWED before database access. Registered only inventory_fids_airlines; database permissions and RLS remain unchanged. Imports now require a confirmed returned row. Synchronize the changed Wix runtime files together, verify staff lookup/import and both FIDS displays in preview. No new receiver needed.

## 2026-12-11 — Tiqets Essential production discovery and affiliate integration / INFO & LOG

Authoritative references: https://developers.tiqets.dev/llms.txt, https://developers.tiqets.dev/basics/openapi/content-api.md and the official Postman Distributor API collection at https://portals.tiqets.com/static/distributorapi/postman/Tiqets%20Distributor%20API%20-%20Postman%20Collection.json. Earlier initial-page-only search and blanket publication block are superseded. Product search sends documented query/lang/currency/page/page_size and country/city/tag IDs; staff can select up to 20 results and import them sequentially as drafts. Existing supplier code TIQETS is linked automatically; geography is assigned only on an unambiguous exact city/country hierarchy match, otherwise staff selects it. Product snapshots contain structured factual content, checkout instructions, variants, cancellation, delivery and exhibitions. Refresh uses the existing revision workflow. Live supplier availability/pricing and opening times are read-only; never create local dated stock or overwrite editorial content. No native booking or payments.

Normal inventory publication evidence is required, but no blanket Tiqets publication block remains. Public Tours & Activities reads only admitted published tickets, rechecks the master source identity, fetches supplier detail and availability, and displays the separate affiliate panel. To enable an outbound link, configure Wix Secrets Manager TIQETS_SITEBRAND with the exact Sitebrand identifier from the affiliate portal; a provider-returned URL must match it, exact product ID and the Tiqets origin, and current supplier sales must be enabled. The numeric account ID 192199 is not substituted. Final selection/payment/ticket delivery take place on Tiqets. Affiliate links are sponsored. No unconfirmed order is stored as a SKANDI booking.

TIQETS_API_KEY stays in Secrets Manager. Optional TIQETS_IMAGE_ACCESS=enabled is set only after Tiqets explicitly grants image access. The adapter exposes returned HTTPS images with credits in the staff preview and live detail gallery fallback; existing approved SKANDI artwork wins. Supplier images are not automatically copied into permanent DAM storage or used on other pages. No restricted full descriptions/reviews are imported. No new schema, route, receiver or page controller changes. Sync complete changed Wix backend files together. Automated checks use official-contract fixtures, not actual production API credentials.

Remaining scope: Sitebrand and image entitlement verification, full experience/venue grouping and dedicated events workspace, date/time/variant preselection (requires confirmed current link contract), durable scheduled sync/PCN subscriptions and reporting-to-Finance reconciliation, complete native transaction engine with signed sandbox/approval. Affiliate redirects are not native orders. Do not activate Full Booking without entitlement and acceptance tests.

## 2026-12-11 — Distribution Provider form and FIDS directory recovery

SUPPLIER with details.supplierType=DISTRIBUTION_PROVIDER now uses the existing RecordEditor with company/contact, contract/settlement and distribution/integration topics; API and affiliate attribution fields are conditional. Product pricing/operations, customer catalog, public page/SEO and preview are not shown. Standard/light/dark logo and thumbnail placements use existing DAM. Existing data, catalog and legacy fields are preserved; form settings do not activate API credentials or native booking. Fixed Tiqets snapshot referencing an undefined variable on the shared Details tab. FIDS shows the actual directory backend version and distinguishes unavailable database access, old runtime and Duffel search failures. Imports are individually confirmed; stale search results are cleared. The service-role table privileges and main source allowlist were checked, and the live table was empty. No matching recent API traffic was found; the actual published Wix failure remains unverified. No schema/permission changes. Synchronize current Wix inventory, facade, transport, Tiqets and FIDS dependencies, without replacing the receiver. Verify staff directory read/search/import and both displays in Wix Preview.

## Inventory modernization — Phase 01 / INFO & LOG (2026-12-11)

The canonical `src/public/inventoryRecordCapabilities.js` defines category capabilities and activation evidence; bootstrap delivers these to both record entry points. Internal reference, supplier and flight definition records no longer expose a customer page, SEO, preview or sales release. Non-distribution suppliers retain the separate SKANDI Partner placement editor; existing placements and editorial/compatibility data are not deleted. Internal activation uses the established storage status PUBLISHED with customer_visible=false (not a public publication); deactivation uses HIDDEN and active=false. New activation validates server-stamped facts; supplier activation additionally checks contract status and dates. Legacy activated records are not retroactively invalidated. Flight definition activation does not create schedules or sell seats. Existing public product and Property Director workflows retain their current contracts. New frontend on old backend hides activation actions until category capabilities are advertised. Time zone fields use IANA choices, legacy values remain visible, and Tiqets product identity is read-only. Shared scalar renderer supports multiselect and read-only fields; category-specific application follows subsequent phases. No database data, constraints, RLS, routes or receiver changes. Review existing partner placement and live staff permissions after synchronizing the complete inventory.js and inventoryRecordCapabilities.js modules in Wix. No claim of full modernization or live verification.

Phase 01 compatibility follow-up: newly created internal drafts are inactive. Existing legacy active review records remain unchanged on an ordinary save; changing their lifecycle is explicit. Distributor product categories use a controlled multiselect that preserves existing values. Supplier credentials and native transaction entitlement remain outside this editor. The current database contains a legacy AIRLINE_ALLIANCE category not represented in the current editor; reconcile it as a reference directory in Phase 02 before changing those records.

## Inventory modernization — Phase 02 / INFO & LOG (2026-12-11)

Adds the existing AIRLINE_ALLIANCE entity type to the internal reference directory and Air Director. Existing Star Alliance and SkyTeam identities remain intact. Airline membership can be linked through Related inventory; the existing airline alliance name stays the compatibility projection. Name-only memberships are shown as reviewable incoming references rather than automatically migrated. Geographic parent choices now show the complete ancestor path, offer a country filter and exclude inactive or archived new parents; legacy saved links remain visible. Property Director uses the same parent-choice logic. Parent and relationship saves reject newly selected inactive records, while historical links remain editable. Moving existing children requires explicit selection; no inferred name matching is automatically applied. Further inherited-fact and directory refinements remain subject to verification. No database mutations or receiver changes.

Phase 02 inherited facts: explicit Local / Inherit from parent selectors for currency and time zone on non-country geography. Legacy values are retained as local until explicitly changed. The nearest non-inheriting active ancestor supplies the current value; no national time zone or visa rule is silently assumed. The server resolves inherited fields at read and save, keeping existing details columns compatible. Generated destination quick facts follow the available parent chain; existing editorial quick-fact text is preserved. Bootstrap fetches only the small geographic fact projection, not full editorial/provider details.

Phase 02 country and alliance editing: ISO 3166-1 alpha-2 country identity choices are advertised by bootstrap and localized with Intl.DisplayNames, with old codes retained as legacy choices. Selecting a code suggests a name only if the name is blank. Airline profile membership uses the same Related inventory relation, not a competing free-text field; inactive historical links are retained when an airline changes alliance. The backend accepts new membership only on airline records. Country subdivision catalogs, map boundaries, authoritative visa/seasonality sources, and other geographic defaults still require verified data; no synthetic values are introduced.

## Inventory modernization — Phase 03 / INFO & LOG (2026-12-11)

Supplier Director now assembles service agreement fields from the selected supplier type, preserving populated legacy fields. Contract timeline derives expiration, notice deadline and effective status; Quality & Release exposes contract/compliance review items with field links. Required compliance reference rows use structured dates and review states; validation is applied to changes and new activation, with no automatic suspension of existing supplier records or product sales. Registered DUFFEL and TIQETS identities are protected; Tiqets remains affiliate-only as configured by tiqetsClient. Runtime capability projection is server-owned and contains no credentials, no inferred entitlement and no live connection claim. Duffel product interface labels describe existing client code, not approved account access. Existing agreement fields are retained; registered capability editing is blocked. Tiqets retains its saved TICKET classification while receiving distributor UI. Existing provider import, refresh, quote, fulfillment and booking paths are unchanged. No database data or permission changes. Automated notification scheduling, independent document-approval RBAC and live provider health checks are not introduced in this phase; contract/compliance attention is displayed at QA review. Wix requires the matching inventory.js and inventoryRecordCapabilities.js modules; receiver unchanged.

Phase 03 verification follow-up: required compliance records are subject to the existing server-owned per-field attestation; the activation gate checks that the current document-list digest is verified by an authenticated staff identity. QA lists stale/unverified compliance alongside date/contract issues. Primary legacy contacts remain available if populated; new supplier records can use the department contact table without empty duplicate contact fields. API-based suppliers can describe agreement metadata without changing the provider client configuration.

## Inventory modernization — Phase 04 / INFO & LOG (2026-12-11)

Property Director extends existing room, selling configuration, mapping and commercial rule registries. Rate plans now distinguish local contracted proposals from provider-managed mapped rates. Inline local rate prices edit the same commercial.ruleDraft.prices entries and calculate pre-adjustment profit, markup and margin without duplicating amounts. Generated rate identifiers are read-only in the editor; provider quote and actual terms remain authoritative. Local plan validation requires applicable room/night proposal, board and flexibility when activated; old plans without rateAuthority retain their existing contract. Geography uses the common parent picker. Property ownership mode explicitly separates provider, request-only and contracted allotment planning. Dated hotel rows select a saved physical room (one physical pool per night, not per rate) and are validated against a linked active supplier contract, service date and existing pool. New hotel pools are always stopped; no multi-night booking/release is enabled. Dated row identifiers/counters and existing reservation contracts remain unchanged; no data/schema edits. Duplicate pool check is best-effort pending a transactional unique key in Phase 10. Existing legacy dated rows are preserved; physical room IDs referenced by planning rows cannot be removed. Full live acceptance and transactional multi-night release are outstanding.

Phase 04 follow-up: room allotment week shows stopped planning pools from the existing dated inventory feed, with blank dates and duplicate warnings rather than fabricated availability. Planning rows suppress commercial prices (numeric storage placeholders remain zero), overbooking and waitlists; actual pricing belongs to the shared commercial rule registry. Provider readiness now checks current dates in the frontend as well. Local active rate plans require all-passenger room/night pricing and an applicable board basis. No automatic release, payment or booking changes.

Private agreement reference is stored in commercial.hotelAllotmentContractReference, not in public property details or copied into dated payloads. Rate price editing includes validity dates and market selection in the same proposal editor; bedding uses controlled options while preserving saved custom values. No changes to public booking routes or actual price/availability ownership.

Readiness follow-up: explicit local allotment planning checks the contract reference and current local rates rather than falsely requiring provider mappings. If provider channels are also configured, their readiness is checked separately. Request-only records do not imply live availability.

## Inventory modernization — Phase 05 / INFO & LOG (2026-12-11)

Airport Director now separates terminals/airlines, passenger journey, transport, dining/shopping, lounges/hotels, amenities and route/reference topics. Duplicate schema definitions for lounges, hotels, Wi-Fi and destinations removed. Existing guide row renderer reused for new shop/amenity categories; terminal references are validated and protected when deleting terminals. Opening hours support local weekly schedules and date exceptions, with legacy narrative retained until explicitly edited; backend derives the existing public openingHours representation. Optional property and airline links use existing reference records. Public projection resolves only published hotel/airline records and strips new relationship identifiers/structured schedule metadata. Flight information configuration is read-only and derives Swedavia/AirLabs from existing provider routing, not a connection claim. No changes to provider credentials, booking routes, database schema, receiver or actual published data. QA reports missing terminal/service schedule references. Live Wix and supplier checks remain outstanding.

Phase 05 public compatibility: legacy service columns used by the standalone Flight Status context and base Travel Info API carry only public service descriptions. New linked identities remain in the canonical inventory_details fields; linked hotels are resolved only by the public inventory projection, not copied into the legacy hotel column. Existing unlinked narrative entries remain available in both paths.


## Inventory modernization — Phase 06 / INFO & LOG (2026-12-11)

Air Director extends the current airline and flight-definition editors. Airline cabins and fare families have a dedicated topic; the fleet topic displays active airline-specific Aircraft Studio configurations with verified capacity and preserves independently verified fleet-count notes. Existing fare-family, baggage, alliance, public airline grouping, FIDS and supplier contracts remain in place. Flight definitions add explicit local arrival-day offset, weekdays, effective/end dates, active operating-airline equipment choices, and linked marketing-airline flight numbers. Airport time zones come from a small existing airport-column bootstrap projection. The optional operating-date elapsed-time preview uses both time zones and refuses ambiguous/nonexistent DST times, non-operating dates and nonpositive durations; it does not establish a schedule-wide duration. Server validation applies to changed flight details and checks canonical active references and equipment ownership. No dated legs or sale inventory are created by saving a definition.

Aircraft Studio preserves the existing manufacturer FK and airline/equipment identity. Cabin geometry is stored in the existing display_settings.seatLayout JSON object; row bounds, seat pattern, exit rows, pitch/width/recline and seat type are structured. Calculated maximum positions are not actual seat count or seat availability. Server checks prevent duplicate new aircraft/cabin identities (best effort pending database uniqueness), renaming saved aircraft identity/cabin codes, deactivating referenced cabins, or introducing unreconciled seat capacity on customer-visible published aircraft via standard save actions. Staff must unpublish before unreconciled changes and reconcile before republication. Existing incomplete published records are not retroactively blocked on unrelated saves. Unknown seat counts remain unknown; QA now reports incomplete reconciliation. Existing walkaround images, links, provider seat maps and message contracts are preserved.

Remaining scope: a separate canonical aircraft model/configuration registry supporting multiple configurations under one equipment code, detailed row-by-row seat numbering/geometry, authoritative physical fleet counts, public aircraft-layout projection and complete scene dependency guards require further verified implementation. Smart Sync now skips archived aircraft identities and existing inactive cabin codes, and does not fill seat totals, configuration summaries or missing cabins on customer-visible published aircraft. It still enriches missing non-capacity fields; its multi-write operation is not transactional. No schema, data, permissions, provider or receiver changes. Wix requires the complete matching inventory.js module when approved; source embed comes through the current builder. Live Wix, supplier, and full CI acceptance remain outstanding until verified.

Phase 06 follow-up: Airline hubs use the existing airport directory with legacy codes retained; fleet configuration rows are derived from Aircraft Studio and remain separate from physical aircraft counts. Cabin geometry supports deck selection and detects overlapping row ranges on the same explicitly selected deck. A complete cabin count may be adopted as a reviewed total on a non-published aircraft, but is never silently substituted for a verified total. Existing unlinked manufacturer names are retained until an explicit selection. Unknown counts are not zero. These additions use the existing data fields and save contracts. Detailed individual seat coordinates/seat numbers, a separate aircraft model registry, full walkaround dependency validation and live acceptance remain outstanding.

Phase 06 walkaround follow-up: saved view/scene codes are immutable, and deactivation through either save or archive rejects the current starting scene, active forward/back references and inbound MOVE actions. This protects the standard editor paths; legacy or concurrent writes are not transactionally reconciled. Eight targeted regression cases passed in the connected JavaScript harness, with full repository CI still required. No Wix publication or live data mutation.


## FIDS live runtime recovery — INFO / LOG (2026-12-11)

Read-only live Supabase verification: the dedicated inventory_fids_airlines table exists, has RLS enabled and service_role SELECT/INSERT/UPDATE privileges; anon SELECT is false. At inspection the dedicated directory held zero records, with 29 main airlines. Recent edge logs show successful travel_info_airlines requests for both staff directory and public branding, but no matching inventory_fids_airlines REST request. The current GitHub supabaseServer.js already includes the dedicated table in its allowlist. This supports a published Wix module mismatch or another pre-REST failure; it does not prove which published file is stale. Existing permissions and records must not be altered to address it.

Directory R3 rejects invalid REST shapes, distinguishes server credential/schema/transport failures, and loads identity rows even if optional artwork previews fail. Duffel search accepts ICAO as well as IATA/name. Existing staff authorization, supplier IDs, reference-only import, main inventory precedence, and DAM ownership are unchanged. Synchronize complete Wix backend modules from the recovery runtime package. Current receiver unchanged. No database or Wix writes performed. Verify backend version FIDS-DIRECTORY-2026.12.11-R3, a real directory read, supplier search and deliberate import in authenticated Wix before claiming live repair.


## Phase 07 — Transfers & Car Rental — INFO / LOG (2026-12-12 UTC)

Baseline: main 922fc2ed61e89093f003bcd07790d383f136c4ea, after FIDS recovery. User confirmed FIDS works before resuming inventory modernization. Read-only live database inspection found 121 transfer definitions (3 published, 118 review), all ROUNDTRIP, no local dated transfer rows, no car-rental master rows. No database records, schema or permissions changed.

Transfer Director now separates route/airport, meeting/terminal, vehicle/luggage, coverage/journey times and accessibility, and groups price and operating controls. Canonical INBOUND/OUTBOUND/ROUNDTRIP choices match current downstream vocabulary; existing ARRIVAL/DEPARTURE and mixed transport modes remain readable. The existing linked airport terminal and Related inventory workflow remain authoritative. Roundtrip and one-way fares are separate; the selected explicit per-person/per-vehicle basis governs compatibility publicPrice/supplierCost. Conflicting pre-existing amounts remain until explicitly reconciled. Changed numeric facts, time ranges, zone codes, accessibility and rental driver-age/capacity fields are validated without rewriting unchanged legacy data.

Staffing proposals use approved rules: own bus driver required, two-hour escalation, Host recommended with OPS acknowledgement; contracted bus supplier driver/vehicle details four hours before service, required SKANDI Host two hours before service, no absence exception. This does not schedule staff, activate alerts or send customer communications. Existing ALTEA operations own those actions. Rental editor groups stations, vehicle classification/ACRISS, passenger/luggage, driver eligibility and terms; Duffel Cars retains live rate/availability/conditions and owned-cart authority.

Dated transfer rows are initially stopped; opening requires existing owned inbound per-person one-way contract, correct settlement currency, local departure time, flat passenger price and vehicle capacity, no overbooking/waitlist. New rows use confirmed master currency; duplicate date/time check is best effort, not transactional. No new local rental stock; historical rows remain available for reconciliation. Existing published roundtrip catalog definitions are not converted or released. End-to-end roundtrip/outbound, multi-zone allocation, customer booking holds, roster/dispatch linkage and multi-day rental stock require separate downstream verification and implementation; do not infer that the editor enables them. Five targeted regression cases and three source syntax checks passed in connected JavaScript harness; full CI and authenticated Wix acceptance still required. Existing FIDS, routes, receiver and provider booking chain unchanged. Wix runtime files: inventory.js and inventoryRuleDraft.js must be synchronized together after merge; generated embed comes from existing builder.

Phase 07 follow-up: new airport links must resolve to active canonical records. Both SKANDI and SKANDI_OWN_TRANSFER_SERVICE records can use the existing vehicle-model relationship for a missing descriptive vehicle type, never to infer sellable capacity. Explicit fare-basis changes must confirm the new corresponding fare rather than reuse unrelated historical prices. Dated stock validates actual calendar date/local time, confirmed currency, existing flat-fare opening contract, and preserves server-owned proposalOrigin metadata; manual input cannot forge it. Nine targeted regression cases now pass, including mocked dated write paths and rejection of unsupported rental stock; all changed source files parse. Existing tests/build still required. The staff coverage inspector and reservation matching remain on their existing geographic contract (including its area/destination limitation); descriptive zones and canonical city-only matching are not a new booking eligibility mechanism.


## Phase 08 — Experience Director — INFO / LOG (2026-12-12 UTC)

Baseline main 6798e9ff6608071d04e88deaf0787e019117e11c; Phase 07 main build succeeded. Read-only live inventory inspection: two published guided tours (one SKANDI, one legacy INVENTORY_CONTROL), one Tiqets draft, two dated tour rows, no activity master records. No database rows or permissions changed.

Guided tours, activities and partner tickets have focused classification, meeting/location, duration/timezone, eligibility, languages, fares and operating topics. Guided tour itinerary uses the existing operations.itinerary sequence with explicit move/renumber actions and duration total; changed structured rows validate unique stop sequence, names, coordinate pairs, total duration and pickup references. Existing conflicting guide/itinerary/pickup aliases remain stored until explicit reconciliation, rather than silently discarded. Hotel pickups use the existing hotel reference directory. Guide-language legacy text stays readable. Participant limits and pickup options are validated. This does not schedule guides, route vehicles or prove hotel pickup eligibility.

Explicitly SKANDI-owned activities can stage one departure from saved price/schedule proposals through the existing dated inventory contract, like owned guided tours. Confirmed currency, applicable weekday/date, positive flat per-person fare, participant bounds and whole-hour cutoff are required. New local dated rows start stopped; opening requires an explicitly owned service, valid local time, matching category/currency and flat fare, with no unsupported overbooking or waitlist. Duplicate service/date/time checks are best effort, not transactional. Existing reservation counters and server-owned proposal metadata are preserved. The legacy INVENTORY_CONTROL source is not silently converted into SKANDI ownership.

Tiqets affiliate-only product panel reuses authenticated existing availability and affiliate verification actions, saved product identity and snapshot timestamp. Existing local price fields are read-only; new local supplier prices, stock or schedule proposals are rejected. Existing supplier discovery, import, refresh, Media Control, publication and provider attribution contracts are preserved. No native booking or additional API entitlement is enabled.

Public Tours & Activities projects only future, positive-price, currency-matching open local departure rows with a known timezone and valid cutoff. Unknown or zero-placeholder price/duration fields do not become free/zero claims. Affiliate tickets retain live supplier availability and no local dates. Customer checkout remains disabled for local experiences; no booking, payment or staffing action is invented. Existing receiver, routes and page controllers unchanged.

Seven targeted regression cases passed in the connected JS harness; four changed source modules parse. Full repository CI and authenticated Wix/provider checks remain required. Remaining scope: end-to-end customer holds/payment/fulfillment, separate event/venue/variant workspace and native Tiqets approval, supplier sync and reporting, authoritative pickup eligibility, transactional multi-departure generation and stock identity, real itinerary/public-content and staff/dispatch linkage. Matching Wix backend files: inventory.js, inventoryRuleDraft.js, toursActivities.js; inventorySales.js is an existing dependency, unchanged in this phase. Source embeds use the existing builder.


## Phase 09 — Packages & Ancillaries — INFO / LOG (2026-12-12 UTC)

Baseline main a34bb306c2e3c626a6be99fbdc73b045470c1a4c includes merged Experience Director #233, successful Phase 08 main builder and merged delivery-only #234. No revert of the delivery commit. Package Director separates package classification, travel period/duration, reference pricing/deposit, booking instructions and conditions. Ancillary editor separates extra definition, participant/quantity limits, change/refund rules, reference prices and conditions. Both reuse existing mobile topics, shared publication, catalog/Collection classification, Media Control and canonical source hierarchy. The existing fixed-date calculation remains authoritative. Conflicting legacy ancillary aliases are preserved and exposed alongside package booking-flow conflicts for explicit reconciliation.

Package components and ancillary eligibility use existing inventory_entity_relations rows, not a duplicate component registry. The optional payload.packagePlanning object records INCLUDED/OPTIONAL role, optional quantity and one-based service day for packages, or ELIGIBLE/EXCLUDED role for ancillary applicability. The standard authenticated bundle save and validation paths check supported target types, active canonical links, allowed roles, positive whole quantities and service day within known package duration. Existing unclassified links remain valid. These are proposals, not checkout eligibility, confirmed service availability, provider fulfillment, transactional reservations, or actual customer commercial terms. No automatic price total, currency conversion, stock creation, sale release, or provider booking. Existing reservation and public product paths remain unchanged.

Five regression cases added; full repository CI and live Wix acceptance pending. Remaining: component-by-component date/quote verification, package pricing and transactional multi-component holds/checkout, automatic eligibility enforcement, supplier entitlement and native servicing, and full ALTEA fulfillment. Existing staff generic reservation paths were not redesigned. No Supabase schema/data/permission or Wix publication change. Required Wix runtime: src/backend/SKANDI_CORE/inventory.js (complete matching module); current receiver remains unchanged and frontend comes through builder.


## Phase 10 — Revenue Control & QA — INFO / LOG (2026-12-12 UTC)

Baseline main f31c4ca382493dd44a66e11cd4018ad2d3ea24c8 after #236 and successful Phase 09 main build. Revenue Control filters saved rows by service date, product and open/stopped/allocated capacity, rejects stale out-of-order refreshes, distinguishes unconfirmed refresh from an empty result, and discloses the existing 1,200-row response cap. No cross-product or cross-currency total is inferred. Reservation-owned counters, existing air inventory controls, provider quotes and dated write contracts remain unchanged.

The read-only Publishing & QA scan uses the same existing ALTEA commercial-release predicate for saved booking-enabled records, including currency, price basis, local departure time, cutoff and supported source/route. Transfer dated findings use that predicate rather than the earlier approximate test. Saved booking flags on other published categories are review findings, not proof of native sale eligibility. Dated checks flag invalid counters, held/sold above capacity, category mismatches, unsupported overbooking/waitlist and open local Tiqets/rental stock. Review links open the product or exact dated row. Scan covers stored rows from yesterday UTC (to include local-day boundaries) and stops visibly at 20,000 rows; unmatched IDs are reported separately. Existing canonical scan cap is unchanged. No stock, publication, release, price, reservation or supplier action is performed by QA.

Scope: source-level final modernization increment, not production acceptance or closure of every IC-01–08 requirement. Existing outstanding customer checkout/holds/refunds, supplier synchronization, full package quoting and eligibility, dispatch/roster integration, bulk workflows and live Wix/provider acceptance remain open. Air nesting execution and actual financial revenue accounting are unchanged. No production data, schema, permissions, Wix or receiver changes. Required matching Wix runtime: complete src/backend/SKANDI_CORE/inventory.js only; source frontend through existing builder. Full regression and build required before merge.


## File Explorer — INFO / LOG (2026-12-12)

The shared Asset Library now opens with an All files view, immediate folder tiles and breadcrumbs, a Details list (name, type, size, modified date, access, actions) and optional thumbnails. Inside a folder, show direct files plus child folders; search includes descendants. Media Control supports quick rename, reviewed bulk name changes (find/replace and prefix/suffix, preserving known extensions), and rename/move of a whole logical folder tree. Existing destinations are rejected for whole-folder moves; selected files can be moved into existing folders. Tree moves are revision-checked batches of at most 24 per destination, not atomic across the tree. Partial or uncertain results require refresh and review before retrying. No separate folder table: empty folders are not persisted; a folder is created when a file is uploaded or moved into it. Inventory Control shares the same logical hierarchy, list/grid views and existing-destination picker; whole-tree and bulk-name tools are in Media Control. Existing authorized organizer, upload, preview, asset selection and public/private constraints are unchanged.

Production organization performed at the user's request, on public assets only: consolidated 51 AIRLINES / SAS files into SAS Scandinavian Airlines; flattened 47 AIRLINES / FIDS / fids files; removed filename-shaped subfolders for two legacy assets and renamed the ARN–Stockholm transfer primary display name. Verified no destination name conflicts before applying the 100 metadata updates. Before/after: 649 active asset identities (ID, bucket, object path, public URL, visibility, original name and hash) and 886 active usage identities/references unchanged by digest comparison. No physical Storage changes, deletion, schema or permission changes. Private booking and employee documents untouched. Uncertain aliases and duplicate names remain for staff review.

Only source embeds and styling changed; current universal receivers and existing Wix backend/controller contracts unchanged. No additional Wix runtime package is required for this increment if the existing December 10 DAM runtime is already installed. Live browser acceptance remains separate.

### INFO / LOG · 2026-12-25 · Guided Walkaround

Under Aircraft & Cabin Studio → Walkaround, save the original scene images first. Set the starting scene on the aircraft. Use Forward scene links for the ordered tour strip and Back scene for reverse links. Add side views through points. Move points still reference actual scene or view IDs on this aircraft and show the destination title. Choose a movement, target focus (percent of the destination image), first-visit zoom and duration. The departure pin controls the walk direction. Choose Return to aisle to preserve a previously saved position. Seat inspection uses temporary focus. Existing points retain their original behavior until edited.

For Show a measurement, place the active pin separately from A and B. Use opposite corners of the visible screen, matching features in successive rows for pitch, or two ends of the illustrated length. A signed vertical offset moves the guide in percentage points of image height. For recline place A at the pivot and B on the upright backrest. Select direction and use published degrees. Check against the aircraft-specific public source, enter the URL and date, and use original image framing. Keep unsupported measurements out of active content. Service points display the passenger note. Seat or upgrade points open My Trips for checking options and do not sell anything.

The existing INVENTORY_V9_SAVE_AIRCRAFT_CHILD contract stores version 1 walkaround_settings alongside the existing action. The schema change in supabase/migrations/20261225203000_aircraft_walkaround_settings.sql needs separate database-owner approval and application before enhanced writes. No backfill, access change or new service. Deploy the backend validator with inventory and publicContent before enabling the new editor. Test a saved scene and an older cabin view through the normal authenticated workflow. Confirm that inactive points disappear, same-aircraft links remain enforced and evidence stays out of the public response. No production approval or deployment is recorded here.

### INFO / LOG · 2026-12-25 · Airline content health and airport timings

In the airline passenger guide, expand Airline content health for advisory draft findings. Review missing allowances, check-in guidance, paired carrier references, configured languages, sources, aircraft coverage and dates. Select the suggested section to inspect the content. Confirm Last reviewed and Next review against the published source. A clean panel does not establish accuracy or authorize publication.

Optional route timings live under Baggage & check-in in the existing airline inventory details. Supply the two IATA codes, inclusive local departure dates, a public HTTPS source and applicable integer minutes before departure. Only use rules covering every service and fare for that operator, route and period. Keep conditional and charter-specific exceptions in written guidance. Overlapping periods are rejected. Existing published text is preserved. No route rules or airline data are seeded.

The Travel Info build uses the existing structured baggage editor. Save confirmed measurements and retain all relevant exceptions. Publish only after operator review. The backend validates new timing rows through reconcileAirlineGuide and filters the public projection. No migration or new permission is required.
