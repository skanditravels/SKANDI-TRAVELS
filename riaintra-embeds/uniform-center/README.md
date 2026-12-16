# SKANDI Uniform Center

## INFO / LOG · 2026-12-16 · Document Creator language editions

For linked regulations the signed-in reader displays the approved internal edition and its controlled PDF. The acknowledgment checks that the linked content is still current. See [release notes](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-15 · Operational documents

Uniform Center restores the employee’s acknowledgement for the current regulations. Confirmation requires the policy ID, version, displayed update time and staff session. The PDF action opens the configured secure link or renders the saved regulations. This supersedes the bundled historical PDF fallback.

Keep the existing Wix component and receiver. See [Phase 6 release notes](../../docs/releases/operational-documents-phase-6.md).

## 2026-12-11 — Catalog visibility and role eligibility

Read-only production inspection confirmed 50 catalog SKUs, 47 active/in stock and three inactive/deleted. All 47 active SKUs have legacy role restrictions (F1, F2, CEO and related codes), while the current staff assignment uses canonical organization role IDs. The employee catalog was correctly filtering unmatched entitlements but gave no useful explanation, whereas Uniform Control loaded the full register. The same canonical catalog now supports an administrative preview for sessions already authorized for Uniform Control. Preview-only items remain explicitly ineligible to request, and employee order submission rechecks the same server-side lifecycle and role/department/base rules. Ordinary employees still only receive eligible products; no legacy role mappings or staff entitlements have been guessed or widened. Inactive, hidden, archived, deleted and retired items are excluded from the employee catalog. Uniform Control eligibility options now include active job-role master records, not only existing staff assignments. The editor must explicitly reconcile legacy product codes with the approved job roles before ordinary staff can order them. Existing legacy selections remain visible and selected until intentionally removed in Uniform Control. The employee page now distinguishes an unsynchronized catalog from an empty entitlement, matches category keys/titles and exposes all categories. No database rows, schema, permissions, receiver or Wix live configuration were modified. Publish `src/backend/SKANDI_CORE/uniform.js` and synchronize the generated Uniform Center and Uniform Control pages via their existing receivers after merging and passing the builder. Live staff-session acceptance remains required.

## 2026-12-10 — Wix web-method proxy repair

The reported live Uniform Center failures were `handleUniformAction is not a function` on employee bootstrap and the Admin Login access check. This is a frontend proxy/export failure, not a database permission error. The earlier facade used an indirect permission alias and dispatcher reference; the new facade explicitly declares each `webMethod(Permissions.SiteMember, async ...)` export, preserves the legacy dispatcher and routes employee operations through four fixed-action named methods. Admin access verification requests only the lightweight server-authorized check; navigation requires explicit authorization. Missing/invalid proxies produce a deployment diagnostic and do not grant access. No Uniform business rules, database data, permissions, HTML receivers or page bindings changed.

After merge and passing checks, publish `src/backend/SKANDI_CORE/uniform.web.js` and `src/pages/Uniform Center.lukfc.js` together in Wix. Keep the existing Uniform Center and Uniform Control receivers. The admin controller continues using the corrected legacy export. The prior #195 Wix backend/controller changes must also already be synchronized for the lightweight admin check. Tests: `tests/uniform-webmethod-exports.test.mjs`. Authenticated Wix proxy generation and live invocation still require publication and validation.


> Current document: `riaintra-embeds/uniform-center/README.md`. Original reference: `HTML_REF/riaintra/Uniform Center.md`.


## INFO / LOG

- **Status:** V12 repair prepared — STATICALLY VERIFIED / REQUIRES LIVE TEST
- **System:** RIAINTRA
- **Route:** `/riaintra/success-factors/uniform`
- **Wix page:** `Uniform Center.lukfc`
- **HTML component:** `#uniformCenterEmbed`
- **Child source:** `SKANDI_UNIFORM_EMPLOYEE`
- **Repository baseline:** `skanditravels/SKANDI-TRAVELS` main `4163618a81fed71d7114ac55d3fa003421f145b0`
- **Prepared:** 2026-10-13

### V12 repair

Added server-authoritative Admin Login routing to Uniform Control, an explicit unauthorized dialog, and resilient startup synchronization. Existing employee catalog/order/policy functionality is preserved.

### Verification boundary

Source contracts and syntax are checked locally. Wix publication, Supabase/RLS, staff/member session state and provider behavior require live testing after replacement and publication.

---


- 2026-10-28 UTC — Updated `skandi-embeds/uniform-center/skandi-uniform-center.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **Uniform Center** (`/riaintra/success-factors/uniform`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.

## COMPLETE INTENDED LIVE HTML SOURCE

> The matching executable source is maintained in this page folder.
