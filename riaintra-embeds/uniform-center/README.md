# SKANDI Uniform Center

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
