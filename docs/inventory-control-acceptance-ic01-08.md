# Inventory Control — IC-01 through IC-08 acceptance register

Baseline: merged PRs #170–174; #175 closed as duplicate. Authority: original 14-section Inventory Control specification and priority schedule, confirmed 2026-12-09. This is the acceptance contract, not a claim of completion. Existing route, receiver, permissions, provider ownership and canonical data contracts are retained. No unrelated features. No live migration, data mutation or Wix publication without explicit authorization.

Status key: [x] implementation exists in the baseline or this branch; [ ] outstanding or partial. All checked entries still require relevant regression and authenticated live acceptance before production sign-off. A package is complete only when every requirement and its acceptance tests pass. Do not mark a proposed migration, mock preview or static check as live completion.

## IC-01 — Atomic persistence, recovery and audit (P0; original 13)
- [x] Master revision checks; dated revision and held/sold safeguards; no restoration on rejected pre-write validation.
- [x] Record-specific hotel history, global audit, explicit asset registration partial-success handling.
- [x] Complete canonical bundle revision checked before an existing-record save, including child rows; supplier review token includes that revision (increment 1).
- [x] Bounded editorial/identity before/after history, audit failure warning, and selected English SEO restoration into a validated draft (increment 1).
- [x] Same-staff page-session memory recovery for existing records with unchanged baseline (increment 1).
- [x] Transaction implementation for master/reference records, localized content, media, relationships, catalog, geography reparenting and audit. Asset Library and provider side effects stay outside the transaction (increment 2).
- [x] Private recovery for unsaved edits to existing records, with staff ownership, draft version checks, expiry and exact bundle revision checks (increment 4).
- [ ] Recover drafts for inventory records which have never been saved.
- [x] Field-level localized editorial history with selected field restoration into a validated draft (increment 2).
- [ ] Complete field-level history beyond the bounded editorial and identity fields, with safe restoration for each supported field.
- [ ] All record-specific audit queries and transactional audit for mutations.
Acceptance: inject failure at each child/audit stage; verify no database changes; race two edits; test interrupted/retried saves, draft recovery and selective restore; preserve provider fields, asset IDs and evidence. Migration requires reviewed schema, permissions, nonproduction integration tests and explicit approval.

## IC-02 — Global validation, evidence, publication and sale (P0/P1; original 1–3)
- [x] Separate Save, Validate, Review & Publish; existing archive and dated stop-sale controls.
- [x] Control Center verification, catalog, geography, aircraft, media and dated-transfer findings with record/section navigation.
- [x] Server-owned digest-bound evidence; missing/unverified/verified/stale; selected inline hotel and identity links.
- [x] Expanded inline evidence on schema, airline, geographic parent and hotel board/room fields; separate HIDDEN/unpublish action; terminal-assignment findings and paginated QA (increment 1).
- [x] Optional review-by date on each staff attestation, expired evidence state and overdue evidence list (increment 2).
- [x] Staff can record conflicting source evidence per field and resolve it with an explicit new attestation. Earlier evidence is preserved while the conflict is open (increment 3).
- [ ] All allowlisted evidence fields directly beside their inputs; source/date and evidence access; configurable review scheduling.
- [x] Review links to exact missing and overdue evidence fields and airport terminal assignments. Terminal findings use the Travel Info projection, with explicit duplicate consolidation (increment 3).
- [x] Control Center filters live scan results for publication blockers, field verification, stored Duffel discrepancies and missing media. Findings deep-link to the affected editor and applicable field or placement (increment 4).
- [ ] Full supplier and commercial readiness coverage across all inventory families.
- [x] Shared record action bar in master record editors and Property Director. Validation is read-only. The existing ALTEA reservation path has a guarded release and stop-sale workflow for explicitly enrolled inventory (increment 4).
- [ ] Shared controls for Aircraft, dated and revenue sub-records and commercial release for external provider inventory.
Acceptance: incomplete draft saves; failed publication leaves database unchanged; verified publish does not enable sales; evidence invalidates on change; no automatic source attestation; release rejects unavailable or unmapped inventory, unpublish does not cancel bookings.

## IC-03 — Canonical ownership and relationships (P1; original 4–5)
- [x] Catalog reconciliation, brand/group and geography references, physical room/selling configurations, aircraft manufacturer, Asset Library and reservation-owned counters.
- [x] Direct incoming/outgoing relationship inspection and navigation.
- [x] Recursive canonical relationship report and aggregate ALTEA component references, with review before existing-record rename, move, unpublish or archive (increment 1).
- [ ] Enforce one authoritative owner for every original field: catalog tier; brand/group; geography; physical occupancy; fare-family baggage; aircraft seats; transfer pickup; ALTEA assignments; provider/approved rate; Asset Library.
- [x] Catalog-owned classifications in SKANDI Collection, booking airline recommendations and the hotel detail and search projections. Property Director offers explicit reconciliation of legacy hotel tiers (increment 4).
- [ ] Complete compatibility synchronization across all designated owners.
- [ ] Complete graph of parents, children, suppliers and incoming/outgoing dependencies.
- [ ] Impact previews before delete, archive, rename, move; recursively identify affected products, public URLs and bookings.
Acceptance: change canonical owner once and verify every consumer; reject cycles/orphans; trace nested geography and cross-type dependencies; preview preserves existing booked services and warns of unknown impact.

## IC-04 — Dedicated workspaces (P1; original 6)
- [x] Property Director, Aircraft Studio, specialized airline and airport editors, Supplier Directory, Air Inventory & Revenue Control.
- [x] Dedicated entry points scope Air, Airport, Destination, Transfer, Experience, Supplier and Package Directors to their existing record editors. Revenue Control exposes existing dated allocations and the air inventory controls remain available (increment 4).
- [ ] Full specialized Supplier Director contract execution and integrated Revenue Control.
- [ ] Shared navigation, verification, publishing, translation, media and relationship controls; no duplicate route registry.
Acceptance: open, edit, validate, save, preview and inspect relations in each category under authorized staff role; preserve existing working tools and mobile behavior.

## IC-05 — Actual previews and media governance (P1/P2; original 9–10)
- [x] Asset Library links; role, dimensions when known, missing alt, reuse and sample desktop/mobile crop inspection.
- [x] Simplified staff draft preview, language switch, SEO and saved public link.
- [x] Record media inspection flags repeated links to the same image in one placement, including matching Asset Library IDs or URLs (increment 2).
- [x] Asset Library registers recorded usage across systems. Media inspection displays registered usage and dimensions, crop and alt-text issues per assignment (increment 4).
- [ ] Actual rendered placement coverage and canonical usage rights expiry.
- [x] Authenticated draft preview through the existing hotel detail renderer in a read-only sandbox, with desktop and mobile widths and the customer hotel content projection (increment 4).
- [ ] Authenticated renderer previews for destination cards, Travel Info, search, extras, documents and ALTEA.
- [ ] Language, device, market and currency simulation; no public access to drafts.
Acceptance: compare preview and actual published renderer with same input/context; verify asset rights/placement and deduplication; unauthorized draft request rejected.

## IC-06 — Hotel distribution and rates (P2; original 7)
- [x] Physical rooms, selling configurations, provider mappings, rate registry, adults/children/infants simulation, distribution completeness checks.
- [x] Optional extra-bed and cot limits, equipment-aware occupancy combinations and simulator, with server validation of changed limits and combinations (increment 2).
- [ ] Live supplier rate and availability validation and commercial release gate.
Acceptance: explicit occupancy combinations and unknowns distinguished; provider mappings, rates, stay rules and dated inventory validated; no sale on unsupported combination or stale quote.

## IC-07 — Transfer and experience reservations (P2/P3; original 8, 13)
- [x] Staff airport/hotel coverage, airport and hotel customer guides, bounded geography ancestry, dated readiness and stopped departure proposals.
- [x] Existing staff atomic add/release; protected PNR servicing and capacity editing.
- [ ] Customer booking extras, transactional cart-owned holds, expiry, confirmed held-to-sold conversion, failure/release and cancellation/refund integration.
- [x] Confirmed price, currency, passenger count and cutoff rules run in the existing ALTEA reservation transaction for opted-in products. Approved transfers retain the eligible package requirement (increment 4).
- [ ] Bind external customer quote and component revisions with a complete customer reservation lifecycle.

**IC-07 staging increment (December 10):** `supabase/staging/customer_inventory_holds.sql` contains the unapplied, service-only cart-owned hold ledger, per-product enrollment (default disabled), revision/offer-bound exact quote checks, transactional capacity allocation, idempotent release and expiry, and payment guard. Scope is SKANDI-owned tours and activities with the existing ALTEA release and flat per-person pricing; transfer customer enrollment is deliberately excluded until itinerary/geography and ALTEA synchronization are integrated. `supabase/staging/customer_inventory_holds.test.sql` contains rollback-only isolated staging fixtures, not executed on production. The managed ALTEA transfer matcher now uses the same exact dated quote and local cutoff as sales readiness; regression coverage is in `tests/altea-reservations-upgrade.test.mjs`. A deployment migration, concurrency tests, checkout preauthorization gate, held-to-sold conversion, payment failure/refund/cancellation, expiry worker, guest/cart lifecycle and ALTEA synchronization still require implementation and acceptance. No production schema, permissions, inventory, enrollment or Wix publication changed. Do not install the staging candidate or enable sales before completing these gates.

- [ ] Confirmed My Trips and travel-document pickup details, ALTEA vehicle/driver/Host/manifest/dispatch integration; reuse existing OPS alerts.
Acceptance: concurrent last-seat attempts cannot oversell; idempotent retry; unauthorized hold rejected; failed payment/expiry releases exactly once; confirmed booking flows to operations/documents; existing own-bus and contracted staffing rules enforced. No public sale until these pass.

## IC-08 — Bulk, translations and commercial automation (P3; original 11–12, 14)
- [x] English field source/target tracking, selective translation, explicit review and manual protection.
- [x] Limited Duffel bulk preview/approval/revision-protected refresh and stopped proposal staging.
- [x] Global published-record language readiness counts and findings, including missing English source and changed/edited/untracked/current fields (increment 1).
- [x] Category breakdown for active, customer-visible published inventory, with the same language and English-source counts as the global review (increment 2).
- [x] Bulk translation preview, approval and revision-protected localized saves for Swedish, Norwegian, Danish and Finnish. Changed English-source fields and missing values are scoped independently of reviewed manual copy (increment 5).
- [ ] Extend language readiness reporting to all remaining inventory scopes.
- [x] Duffel review compares staff and supplier values side by side for supported facts. Scaled hotel ratings can be equivalent, and unknowns remain explicit (increment 4).
- [ ] Extend comparison to other approved supplier contracts and room/rate facts.
- [ ] Bulk import, linking, classification, review, translation, approved media assignment with dry run, proposed changes, explicit approval, audit and safe recovery.
- [ ] Approved commercial/operational rules enforced in booking, pricing, tax, finance, cancellation and servicing; no activation of unapproved terms.
Acceptance: dry run writes nothing; stale/conflicting proposals rejected; individual failures reported; no silent overwrite of editorial or provider-owned data; approved rules tested against actual booking and finance contracts.

## Delivery gates
1. Inspect main, affected source, reference logs and provider/schema contracts before each change.
2. Commit acceptance-linked changes and tests. Run existing CI/builder. Keep generated output generated.
3. Explicitly record outstanding criteria and verified source vs live results; do not bypass branch protection.
4. Synchronize only required Wix runtime files after approved merge; live publish and Supabase mutation are independent approvals.

## Increment 1 — evidence and limitations (2026-12-09)

Source implementation and focused helper checks advance IC-01, IC-02, IC-03 and IC-08. All eight packages remain open. IC-04–IC-07 are unchanged from baseline. No transaction migration has been implemented or applied. Full database atomicity, durable draft recovery, unrestricted historical restoration, comprehensive downstream dependencies, universal commercial release, actual customer renderers, live supplier quote checks, customer reservation lifecycle and bulk operations remain outstanding. The QA scan is bounded at 3,000 canonical records; dependency inspection is bounded at 20,000 records/links and reports scope limitations. Full CI and authenticated live acceptance remain separate gates. No production data or Wix modifications were made in this increment.


## Increment 2 — evidence and limitations (2026-12-09)

| Package | Implemented in this increment | Open acceptance gate |
| --- | --- | --- |
| IC-01 | Scoped transaction and bundle/audit receipt, geography child audit, localized editorial history | Two independent database connections, deployment against the complete staging schema, durable staff drafts, and transactional audit for non-bundle mutations |
| IC-02 | Review-by dates and overdue evidence | Exact-field coverage, conflict resolution, global commercial readiness and release actions |
| IC-03 | Preserve existing relationship identities during saves and recheck geography cycles inside the transaction | Full ownership and compatibility reconciliation, plus public URL and booking dependency coverage |
| IC-04 | Existing workspaces remain the baseline | Complete specialized Director workflows and cross-product Revenue Control |
| IC-05 | Repeated image links in the same placement are visible in media inspection | Actual authenticated renderer previews, placement coverage, licensing and context simulation |
| IC-06 | Equipment-aware occupancy planning and validation | Live supplier quotes, dated inventory and commercial release validation |
| IC-07 | Existing staff reservation and transfer rules remain the baseline | Customer-owned holds and payment/cancellation lifecycle, My Trips, travel documents and dispatch integration |
| IC-08 | Published language readiness by inventory category | Selective bulk translation, import/reconciliation approval and execution of approved commercial rules |

The SQL migration remains pending. Isolated PostgreSQL/WASM verification used a schema fixture covering the affected resources. It exercised service-only execution, failures in each child table, reparenting and audit failures, replay of the same receipt, competing revisions, a child-only conflict and text-keyed airline writes. The fixture queues competing attempts on one engine. Simultaneous requests on independent PostgreSQL connections and full Wix-to-Supabase acceptance require staging.

Apply the reviewed migration before deploying the matching backend or merging into a branch that can automatically deploy it. Existing staff saves fail closed if the transaction RPC is unavailable. The component ID, controller, web facade message names and universal receiver continue to use the established contract. All packages remain open for acceptance.


## Increment 3 — field and terminal review (2026-12-09)

Inventory Control provides field-specific evidence sources and exact navigation for required, overdue and conflicting evidence. Recording a conflict does not attest the affected value. Explicit re-attestation resolves the conflict. The existing public publication gate requires a current attestation. Airport Quality Control uses the existing Travel Info terminal projection to distinguish assignment and publication problems. Duplicate references can be consolidated explicitly in the existing editor. This increment covers the specified evidence and terminal review criteria. All package sign-offs remain open.

### Verification after PRs #178 and #179

- IC-01 concurrency passed against a disposable PostgreSQL 17 fixture using independent connections. The losing edit waited on the active transaction and was rejected with SQLSTATE 40001 after the first edit committed. A repeated receipt wrote a single audit entry. A failed child write rolled back and a subsequent save used the original revision successfully.
- The published Wix staff page loaded the previous release's authenticated QA report. The production Supabase schema and service role access were checked read-only. The live `inventory_commit_bundle` function was absent at verification time. Full-schema staging, live saves and new Wix evidence actions are still pending.
- The latest source passed 532 repository tests and compiled 57 pages with zero failures. Conflict recording requires a capability from the authenticated bootstrap and uses distinct dispatch actions to fail closed against older Wix backends.


## Increment 4 — Control Center, commercial review and recovery (2026-12-09)

- Dashboard counts use the authenticated QA scan. Catalog discrepancies, supplier differences, fleet gaps and transfer pickup reviews preserve their affected inventory fields. Staff can edit the published content and inspect evidence in the existing category editors.
- Opening a record for sale checks the saved version, current staff verification, applicable operating facts and eligible dated capacity. The new ALTEA database guard protects price, currency, cutoff and package passenger count within the existing reservation transaction. It applies to products explicitly enrolled through the sales action. Confirmed reservations remain serviceable.
- The archive workflow uses the atomic bundle transaction and revision check. Existing-record private drafts are kept explicitly and can be restored only over the same canonical bundle. Drafts expire after seven days and evidence must be entered again. Existing memory-based recovery remains available.
- The preview uses the shared customer hotel projection and the generated hotel renderer. The staff session drives the draft payload, which is passed to an isolated frame in memory. The frame has no booking, form submission or navigation permission. Market simulation and other preview renderers remain open.
- The acceptance register remains open for all eight packages. Provider validation needs an approved mapping and a live quote. Customer checkout holds, confirmation and cancellation, operational document/manifest handoff, and wider bulk operations and rule enforcement remain open.

### Deployment gates

Apply `20261209190000_inventory_bundle_transaction.sql` followed by `20261209201000_inventory_altea_sale_control.sql` and `20261209202000_inventory_staff_drafts.sql` in an approved database environment before the matching Wix backend. Each migration is versioned in the repository. Current receivers and page controllers continue to load the generated Inventory Control and hotel-list files. The database transactions and sales guard were tested in a disposable PostgreSQL schema matching the relevant resources. A full production or staging Wix-to-Supabase test remains required.


## Increment 5 — Approved bulk translation (2026-12-09)

Publishing & QA allows staff to select up to eight existing inventory records for a target language. Preview generates proposed values for missing text and changed English-source fields. Applying explicitly approved proposals rechecks the bundle revision and updates the localized row and audit together. Manual and untracked text remains protected even when English changes. Results are reported per record. Current draft and published scopes use the same localized field ownership and translation service.


## December 10 — Integrity follow-up to PR #186

- IC-03/IC-06: reject newly introduced or worsened duplicate room identifiers, selling configuration IDs, property channel IDs and mapping pairs. Preserve unchanged legacy conflicts for explicit reconciliation.
- IC-06: package repricing rejects a disappeared selected supplier rate instead of silently substituting a different rate; this is not the outstanding end-to-end supplier quote/release acceptance test.
- IC-08: both individual and bulk supplier refresh require the current explicit review revision at the server boundary. No missing-token bypass.
- Regression coverage: `tests/inventory-acceptance-integrity.test.mjs`. Live Wix, supplier, and database acceptance remains separate. No database mutation, receiver change, or sales activation.

All previously unchecked acceptance criteria remain open. This increment does not implement customer inventory holds, broader commercial enforcement, complete renderer previews or the remaining bulk import/linking workflows.


## December 10 — Acceptance workflows follow-up to PR #187

- IC-03: typed airport terminal-airline dependencies extend the existing impact graph. Comprehensive ownership and downstream references remain open.
- IC-05: actual generated Travel Info product renderer preview for hotel, transfer, guided tour, activity and partner ticket drafts, using staff-only canonical projection and resolved media. Airline and airport previews and other renderer surfaces remain open; authenticated live parity checks remain required.
- IC-06: staff-only Duffel property search, rate retrieval and exact selected-rate quote verification for saved active property channels and explicit dates/guest ages. Missing price evidence, changed revision, different property or guest composition, unavailable rate and invalid quote fail closed. This does not validate local room/rate mappings, other providers, negotiated-rate contracts or authorize release.
- IC-08: bulk classification of existing active Collection placements, with dry run, individual approvals, target-bound revision, existing atomic bundle/audit transaction and per-record outcomes. Bulk import, linking, media assignment and generalized recovery remain open. Covered commercial/operational changes now invalidate existing managed sales release; financial/servicing enforcement of approved terms remains open.
- IC-07: no customer inventory hold or reservation activation in this increment. Existing sales and booking ownership are retained; the end-to-end reservation lifecycle remains an explicit open gate.

See `tests/inventory-acceptance-integrity.test.mjs` for regression fixtures. No database schema change, live inventory mutation, or Wix publication is included. Do not mark the broader unchecked requirements complete until their remaining implementations and acceptance checks pass.


## December 10 — Applied Supabase release and reference security repair

- IC-07: hardened existing service-only ALTEA inventory release RPC against malformed/mismatched ownership, supplier-managed components, cancelled dated components and insufficient sold capacity. Booking-first lock order and exact-once release/audit verified with rollback-only service-role SQL fixtures. This does not close customer hold/payment acceptance.
- IC-03/IC-05: public aircraft airline projection now requires active, published, customer-visible records and no longer returns internal review notes; output column contract preserved. Live check returned 24 eligible rows, zero hidden rows or review notes.
- Database hygiene: fixed nine mutable function search paths and indexed four missing ALTEA/catalog foreign keys. Security advisor no longer reports mutable search paths; remaining intentional public/authenticated definer RPCs require contract-specific review, and service-only no-policy informational notices are not permission failures.
- Applied migration: `20261210095217_inventory_release_and_reference_security_hardening.sql`. Rollback-only database regression: `supabase/tests/inventory_release_and_reference_security.test.sql`. No existing production records changed; post-test dated inventory remains two rows, no held/sold capacity and no test fixtures. No Wix publication or customer sale activation.
