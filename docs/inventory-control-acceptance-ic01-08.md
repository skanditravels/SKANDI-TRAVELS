# Inventory Control — IC-01 through IC-08 acceptance register

Baseline: merged PRs #170–174; #175 closed as duplicate. Authority: original 13-area Inventory Control specification and priority schedule, confirmed 2026-12-09. This is the acceptance contract, not a claim of completion. Existing route, receiver, permissions, provider ownership and canonical data contracts are retained. No unrelated features. No live migration, data mutation or Wix publication without explicit authorization.

Status key: [x] implementation exists in the baseline or this branch; [ ] outstanding or partial. All checked entries still require relevant regression and authenticated live acceptance before production sign-off. A package is complete only when every requirement and its acceptance tests pass. Do not mark a proposed migration, mock preview or static check as live completion.

## IC-01 — Atomic persistence, recovery and audit (P0; original 13)
- [x] Master revision checks; dated revision and held/sold safeguards; no restoration on rejected pre-write validation.
- [x] Record-specific hotel history, global audit, explicit asset registration partial-success handling.
- [x] Complete canonical bundle revision checked before an existing-record save, including child rows; supplier review token includes that revision (increment 1).
- [x] Bounded editorial/identity before/after history, audit failure warning, and selected English SEO restoration into a validated draft (increment 1).
- [x] Same-staff page-session memory recovery for existing records with unchanged baseline (increment 1).
- [x] Transaction implementation for master/reference records, localized content, media, relationships, catalog, geography reparenting and audit. Asset Library and provider side effects stay outside the transaction (increment 2).
- [ ] Recover unsaved drafts without leaking data across staff sessions; stale revision recovery must not overwrite a newer record.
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
- [ ] Global supplier discrepancy and commercial readiness findings with exact-field navigation.
- [ ] Consistent action bar across all workspaces, distinct Unpublish, Stop Sale, Release for Sale and Archive, server commercial validation before release.
Acceptance: incomplete draft saves; failed publication leaves database unchanged; verified publish does not enable sales; evidence invalidates on change; no automatic source attestation; release rejects unavailable or unmapped inventory, unpublish does not cancel bookings.

## IC-03 — Canonical ownership and relationships (P1; original 4–5)
- [x] Catalog reconciliation, brand/group and geography references, physical room/selling configurations, aircraft manufacturer, Asset Library and reservation-owned counters.
- [x] Direct incoming/outgoing relationship inspection and navigation.
- [x] Recursive canonical relationship report and aggregate ALTEA component references, with review before existing-record rename, move, unpublish or archive (increment 1).
- [ ] Enforce one authoritative owner for every original field: catalog tier; brand/group; geography; physical occupancy; fare-family baggage; aircraft seats; transfer pickup; ALTEA assignments; provider/approved rate; Asset Library.
- [ ] Synchronize compatibility fields automatically; reconcile duplicates without inventing values or overwriting source-owned data.
- [ ] Complete graph of parents, children, suppliers and incoming/outgoing dependencies.
- [ ] Impact previews before delete, archive, rename, move; recursively identify affected products, public URLs and bookings.
Acceptance: change canonical owner once and verify every consumer; reject cycles/orphans; trace nested geography and cross-type dependencies; preview preserves existing booked services and warns of unknown impact.

## IC-04 — Dedicated workspaces (P1; original 6)
- [x] Property Director, Aircraft Studio, specialized airline and airport editors, Supplier Directory, Air Inventory & Revenue Control.
- [ ] Complete Air Director, Airport Director, Destination Director, Transfer Director, Experience Director, Supplier Director contract/integration workflow, Package Director, cross-product Revenue Control.
- [ ] Shared navigation, verification, publishing, translation, media and relationship controls; no duplicate route registry.
Acceptance: open, edit, validate, save, preview and inspect relations in each category under authorized staff role; preserve existing working tools and mobile behavior.

## IC-05 — Actual previews and media governance (P1/P2; original 9–10)
- [x] Asset Library links; role, dimensions when known, missing alt, reuse and sample desktop/mobile crop inspection.
- [x] Simplified staff draft preview, language switch, SEO and saved public link.
- [x] Record media inspection flags repeated links to the same image in one placement, including matching Asset Library IDs or URLs (increment 2).
- [ ] Actual renderer/placement mapping for customer site, staff systems and travel documents; missing/unsuitable dimensions, actual resolution and licensing expiry.
- [ ] Authenticated draft preview using actual hotel detail, destination card, Travel Info, search, extras, documents and ALTEA renderers.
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
- [ ] Price, passenger count, cutoff, currency and component revision bound inside transaction.
- [ ] Confirmed My Trips and travel-document pickup details, ALTEA vehicle/driver/Host/manifest/dispatch integration; reuse existing OPS alerts.
Acceptance: concurrent last-seat attempts cannot oversell; idempotent retry; unauthorized hold rejected; failed payment/expiry releases exactly once; confirmed booking flows to operations/documents; existing own-bus and contracted staffing rules enforced. No public sale until these pass.

## IC-08 — Bulk, translations and commercial automation (P3; original 11–12, 14)
- [x] English field source/target tracking, selective translation, explicit review and manual protection.
- [x] Limited Duffel bulk preview/approval/revision-protected refresh and stopped proposal staging.
- [x] Global published-record language readiness counts and findings, including missing English source and changed/edited/untracked/current fields (increment 1).
- [x] Category breakdown for active, customer-visible published inventory, with the same language and English-source counts as the global review (increment 2).
- [ ] Bulk selective translation and language completeness across the required remaining inventory scopes.
- [ ] Field-by-field reconciliation across supported supplier contracts; equivalent units recognized, unknowns retained.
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
