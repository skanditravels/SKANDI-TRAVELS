# SKANDI INFO / LOG — V12 DOCUMENT SYSTEM CONVERGENCE

## INFO / LOG · 2026-12-25 · DC-07 distribution

- The active `/riaintra/home/policy-control` page keeps `#policyControlEmbed`. The former Success Factors route in `HTML_REF/GLOBAL/PAGE_SETTINGS.csv` remains historical.
- The `distribution` capability exposes the Distribution tab through `CREATOR_REQUEST` and `CREATOR_RESULT`. `DISTRIBUTION` and `POLICY_DISTRIBUTION` require a saved ID and update timestamp. The backend resolves the stored content and current destination. Assigned review access alone cannot inspect another author's distribution.
- The report verifies the current controlled copy. Conditional destinations still require the connected system's own authorization and data. Rechecking creates no upload, issue, view receipt, acknowledgement or email. The existing Review actions reconcile failed publication attempts.
- See [DC-07 installation and acceptance](../../docs/releases/document-creator.md) for the destination list and boundaries.

## INFO / LOG · 2026-12-25 · DC-06 revision management

- The active page is `/riaintra/home/policy-control` with `#policyControlEmbed`. The older Success Factors path in `HTML_REF/GLOBAL/PAGE_SETTINGS.csv` remains historical. No receiver, route or script-order change.
- `revisionManagement` enables new revision controls on the existing authorized Creator and policy bridges. Reviewers can attach comments to saved sections. Authors can update deadlines and post reminders in the register. Published history offers restoration to a new independently reviewed draft.
- Policy replacements use inactive authoring records. Only an approved, current replacement can switch the original policy in place. This supersedes the archive-first process for revisions. See [DC-06 release notes](../../docs/releases/document-creator.md) for deployment and recovery.

## INFO / LOG · 2026-12-25 · DC-05 shared content

- Document Creator at `/riaintra/home/policy-control` keeps `#policyControlEmbed` and the existing `CREATOR_REQUEST` / `CREATOR_RESULT` contract. The current runtime advertises `sharedContent`. Shared text also appears in the policy editor and Translation Center.
- `documentContent.js` uses inactive `SKANDI_CONTENT_V1` entries in `document_templates`. Approval requires Creator access plus the manual or template grant. Revisions check ownership and the saved timestamp. New links check the approved version when saving. Existing links keep the author's snapshot.
- The usage lookup reads link indexes on Creator records and policy editions. Private documents outside the author's access contribute counts only. Publication keeps authoring links out of reader content. See [DC-05 release notes](../../docs/releases/document-creator.md) for update review, language checks and the seven Wix runtime files.

## INFO / LOG · 2026-12-24 · DC-04 booking tables

**Insert booking table** appears for unsigned booking templates when the backend returns the `bookingTables` catalog. Reorder columns in **Sections**, translate headings and use **Test booking** for sample rows. The existing page binding is `#policyControlEmbed` at `/riaintra/home/policy-control`. The historical Success Factors route in `HTML_REF/GLOBAL/PAGE_SETTINGS.csv` is superseded for this editor. See [DC-04](../../docs/releases/document-creator.md#dc-04-booking-tables).

## INFO / LOG · 2026-12-24 · DC-03 designs, blocks and form positions

Open **Design → Choose a design** to set presentation across languages. **Outline → Add block** adds a movable block. **Block** in a text toolbar inserts content inside a section. In a grouped form, **Fields → Answer position** can place a field before the text, after an unconditional section or at the end. Existing drafts retain their current formatting and placement.

The existing `LIST` reply advertises `designProfiles`. The editor waits for this capability before offering the new controls. Keep `#policyControlEmbed`, the page controller and all existing receiver IDs. See [DC-03 installation and checks](../../docs/releases/document-creator.md#dc-03-designs-and-document-blocks).

## INFO / LOG · 2026-12-24 · Publication recovery and workspace

The library opens first. **New document** opens the permitted templates. Filter by destination and language, review the language states and open a flagged Creator record directly in Review or Languages. Use **Outline**, **Properties**, **Focus**, the page selector and zoom to work on the same canvas. The actual PDF remains the print reference.

The current controller, `#policyControlEmbed` and `CREATOR_REQUEST` bridge stay in place. The `LIST` response advertises `releaseChecks` when read-only destination checks and recovery are supported. The new controls stay hidden on earlier Wix runtimes. See [installation and retry instructions](../../docs/releases/document-creator.md#publication-recovery-and-workspace).

## INFO / LOG · 2026-12-23 · Server-side PDF verification

**Send to DocuNet review** and **Publish to DocuNet** now use the same private Wix PDF reader as DocuNet Administration. This supersedes the Adobe verification step below. A failed submission does not authorize release. Check the code and revision in DocuNet before retrying from the saved design. Existing Creator messages, approval rules, controller and receiver stay in place.

See [Wix installation and retry instructions](../../docs/releases/docunet-governance-phase-4.md#server-side-pdf-verification-in-wix).

## INFO / LOG · 2026-12-23 · Adobe verification during publication

A PDF that reaches private storage still needs a verified page count. The shared Adobe client reads the completed PDF Properties job’s `metadata.document` fields. Creator now distinguishes storage access, authentication, transfer, job, timeout and page-count failures. A failed check leaves the last saved draft or staged version available for review. Check DocuNet revision history before retrying. See [verification and recovery](../../docs/releases/docunet-governance-phase-4.md#adobe-pdf-properties).

## INFO / LOG · 2026-12-16 · DocuNet PDF verification

**Send to DocuNet review** registers one private PDF. **Publish to DocuNet** separately releases that revision. If verification failed before registration, reopen the saved design and check the code and revision in DocuNet Administration before retrying. Use the original draft. Registering an abandoned upload separately can create a conflicting document code.

The editor now explains type, size, file change and Adobe verification failures. The existing `CREATOR_REQUEST` and `CREATOR_RESULT` messages and receiver stay in place. See [the verification and recovery notes](../../docs/releases/docunet-governance-phase-4.md#pdf-verification-and-retry).

## INFO / LOG · 2026-12-16 · Pages and references

The large routing panel described in earlier entries is retired. The header shows the code, version and date when available. A recipient appears only when entered. One compact **Document control** block follows the last section or form row in each edition. This changes rendering. Existing signed records and stored PDFs retain their original bytes.

Use **Design → Body font size** or the policy letterhead settings. **Reference** inserts a jump to a stable section or a link to a published reader. The canvas flows on A4 or US Letter sheets. For a policy, choose **Website preview → Page layout** to check paper layout. The generated PDF is authoritative for printed breaks.

The existing `#policyControlEmbed` and `CREATOR_REQUEST` contract carry `REFERENCES`. The `LIST` capability `layoutTools` enables authoring after the matching Wix runtime is installed. The builder loads `skandi-document-pages.js` before the creator. Do not replace the universal receiver. See [release notes and checks](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-16 · Approval and version history

Open **RIAINTRA Home → Connected systems → Document Creator** at `/riaintra/home/policy-control`. This supersedes the old path in `HTML_REF/GLOBAL/PAGE_SETTINGS.csv`. The route, `#policyControlEmbed`, receiver, master page and SiteMember bridge stay in place. The active source adds `skandi-release-review.js` and `skandi-release-review.css` before the existing editor scripts.

The Review tab now distinguishes approval of a version from the signature and approval requirements on individual copies. Independent review is optional until requested. After submission the author cannot release a returned draft or remove the requirement from a later revision. Use **Assigned to me** to find a review, **Version history** to compare saved content and **Review and history** for a policy. Only the author can schedule an approved version. Scheduled checks run in Wix after a separate Wix deployment. See `docs/releases/document-creator.md` for permissions, scope, dates and test steps.

## INFO / LOG · 2026-12-16 · Translation Center

The Translation Center replaces the inline edition forms when the backend advertises support. Open a design and choose **Translation Center** or **Languages**. For a policy, open its language and letterhead panel. The original and translations share the same document, structure and version. Authors can compare text, review individual changes and preview a selected edition. English, Swedish, Norwegian, Danish and Finnish can each be the original.

The current page still uses `/riaintra/home/policy-control`, `#policyControlEmbed` and the existing creator and policy requests. Load the new CSS and script with the other source companions before the editor scripts. Keep the universal receiver. `documentTranslations.js` compares server-side review records against the current wording. An explicit approval records the staff identity and time. Approval grants no new access and never initiates delivery.

Release requires approval of every included translation. Creator designs can hold a language out of an entire release. Policies have no private hold and use the existing policy save and publication controls. See `docs/releases/document-creator.md` for the rollout from the workspace release. Earlier inline translation instructions below apply to the legacy editor.

## INFO / LOG · 2026-12-16 · Document Creator workspace

The existing `/riaintra/home/policy-control` route and `#policyControlEmbed` now open a searchable library of the user's own designs and authorized policies. Selecting a policy opens the existing controlled editor. Other designs open in the outline, canvas and properties workspace. Only editable drafts accept direct text changes. Save once to enable private revision-checked autosave. Review, staging and publishing stay explicit. Use Design to reuse approved branding or copy blocks from another saved design. The rendered PDF determines final pagination.

The LIST response advertises supported booking fields. This enables section conditions, the field picker and test PDFs through the existing CREATOR_REQUEST bridge. Sample values are transient. Keep the current controller, receiver, master configuration and build order. See `docs/releases/document-creator.md` for release and test steps.

## INFO / LOG · 2026-12-16 · Document Creator language editions

The current route is `/riaintra/home/policy-control` under RIAINTRA Home. The Design and Languages tabs use the same draft and revision. Author approved language editions, choose a layout and individual block styles, then review the actual PDF. Every page retains the navy band. Published policy readers now render approved content directly even before the retained file is regenerated. See [release notes](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-16 · Rich sections and true A4 preview

Sections and Terms now support a formatted editor, editable tables and local image import with proportional widths. Policies use the same table/image controls. The responsive quick view is explicitly distinguished from the actual server-generated A4 preview, which shows real page boundaries and supports zoom/download without saving or publishing. Rich content is stored in the existing versioned records and rendered in generated PDFs and document readers. See [release notes](../../docs/releases/document-creator.md) for limits, dependency and deployment instructions.

## INFO / LOG · 2026-12-16 · Policy corporate layout

The policy preview, public and internal readers, and generated A4 policy PDF share the corporate controlled-document letterhead standard. The existing policy brand and publication scope determine branding, routing and classification. The existing published PDF is not silently replaced. Use Generate PDF under the existing version guard after Wix deployment. See [release notes](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-16 · Manual structure and selected corporate letterhead

Document Creator adds a numbered outline with up to 12 heading levels, subtree moves, subsection import and optional linked PDF Table of Contents for manuals, handbooks and procedures. Manuals and agreements offer a selectable approved brand and footer with editable office and routing information, preserving the navy top band. The supplied letterhead reference is the visual basis; IATA/station pills and unverified sample legal details are deliberately excluded. Saved source layouts retain these settings, and new agreement definitions pin them for issue. Previously published files are not overwritten.

See [authoring and Wix runtime installation](../../docs/releases/document-creator.md). Existing source triplets, controller, authorization, receiver and database schema are unchanged. PDF logo rendering, package installation and live Wix remain subject to release checks.

## INFO / LOG · 2026-12-16 · Finding Document Creator and reviewing forms

The existing authorized policies application now displays **Document Creator** in Success Factors. Its route and component remain unchanged. The landing page opens before the creator list request finishes. A failed controller response offers a retry and a way into the policy register. A failed draft or category read displays a warning independently. Check the Wix controller and backend version if the server cannot store form headings.

The authoring preview uses the same form presentation as the member and staff views. Choose the completed-by label, instructions, return destination and confidentiality marking in Details. Fields support single-line, multiline and manual signature spaces. Preview PDF respects the selected staff or member copy. See [deployment notes](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-16 · Document Creator

Policy Control opens the authoring workspace after the existing staff bootstrap. **Policy register** returns to policy imports, drafts, reviews, PDFs and internal or external publication. This replaces the earlier policy-only landing screen. The controller, route, component and receiver stay in place.

The builder includes the Document Creator companions before the legacy script. The same SKANDI_POLICY_CONTROL and SKANDI_WIX_PARENT endpoints correlate CREATOR_REQUEST and CREATOR_RESULT by requestId. The controller calls the site-member method runDocumentCreator and the server derives access at both ends. Staff can save private drafts, preview a PDF, duplicate a design with a new code or revise a published edition.

See [authoring, routing and installation](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-15 · Document execution

The Generate PDF action uses the saved revision and verifies the private PDF by reading the stored bytes back before linking it to that policy. Content changes invalidate the current PDF. This supersedes the historical placeholder for the renderer. Keep `#policyControlEmbed` and the current receiver.

See [Phase 5 deployment and checks](../../docs/releases/document-execution-phase-5.md).

> Current document: `riaintra-embeds/policy-control/README.md`. Original reference: `HTML_REF/riaintra/Policy Control.md`.


## CHANGE LOG (append-only)

- 2026-10-28 UTC — Updated `skandi-embeds/policy-control/skandi-policy-control.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **Policy Control** (`/riaintra/success-factors/policy-control`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.


- Source identity: `/HTML_REF/riaintra/Policy Control.md`.
- Display/page name: Policy Control.
- System area: `RIAINTRA`.
- Wix controller: `/src/pages/Policy Control.ec9p4.js`.
- Route/context: `/riaintra/success-factors/policy-control`.
- Wix HTML element: `#policyControlEmbed`.
- Child source: `SKANDI_POLICY_CONTROL`; parent source: `SKANDI_WIX_PARENT`.
- Current status: **STATICALLY VERIFIED — REQUIRES LIVE TEST** after Wix installation/publication.
- Source-of-truth status: complete intended V12 HTML payload below.
- Canonical ownership: `backend/SKANDI_CORE/policyControl.web.js` → `policyControl.js` → `legal_policies` / `legal_policy_revisions`.
- Authentication/authorization: public customer surfaces retain the existing customer/member boundary; internal surfaces require canonical `staffAuth` server authorization. Client-provided roles are not authority.
- Database verification: relevant tables/columns were inspected read-only against the active SKANDI Supabase project on 2026-10-13. No database rows, schema, policies or storage objects were changed.
- Document source archive: the supplied Dropbox folder could not be opened from the available runtime. No Dropbox document content was guessed or imported. The existing Supabase catalog remains authoritative for document definitions/rules until those source files are explicitly ingested.
- Last verified: 2026-10-13 UTC.
- Change log:
  - 2026-10-20 — Controlled-policy Markdown and OCR-layout import repair: supports explicit YAML scalar metadata, Policy Control labels, non-binding provenance, source/live version conflict safeguards, complete controlled source body recognition, numbered sections and lettered subsections, semantic bullet lists and paragraphs; retains no-header mobile editor and existing V12 backend contracts. Source reference: ST-LGL-003_skandi-travels-cookies-policy.md. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication.
  - 2026-10-13 — Converged this surface onto `backend/SKANDI_CORE`, removed legacy/missing backend namespace dependency, preserved supplied HTML design/behavior, and documented the complete runtime chain.
  - 2026-10-20 — Upgraded complete intended HTML embed to a responsive Policy Control editor. Introduced evidence-based, review-before-apply browser document extraction (PDF/DOCX/text/HTML/images), optional client-side OCR of image-only PDF pages, safe date normalization, hierarchical sections, field confidence/source display, and unsaved import drafts. Preserved existing page-controller message names, canonical V12 data/auth boundaries, revision history, publish/archive/delete, and controlled link restrictions. No runtime/backend files or Supabase records were changed. Local Chromium mobile/desktop mock-bridge checks passed; live Wix and external CDN/OCR availability require live tests.
  - 2026-10-22 — New Policy session and unsaved-navigation guard: dedicated create-state banner, Save/Discard/Keep Editing confirmation when opening a different document, creating another policy, or leaving to Documents. Explicit save versus publish confirmation tied to V12 returned status/timestamp, and failed writes never display success. Existing controller, import, editor, preview, revision history and Supabase contracts unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST for Wix published backend persistence.
  - 2026-10-20 — Removed the embedded Policy Control branded application header (logo, title, clock and staff display) at request. The existing action toolbar now anchors to the top; mobile workspace navigation tracks actual toolbar height when wrapping. Preserved all editing, import, source-review, publication, history, preview, backend message contracts and permissions. Static source/browser checks performed; live Wix publication requires live test.

## Current V12 Implementation / Verification

- Runtime installation: replace the **complete live Wix HTML** in `#policyControlEmbed` with `embed/Policy Control.html`.
- HTML_REF is reference/documentation only; it **must not** be placed in the Wix HTML component.
- Existing Wix page controller: `/src/pages/Policy Control.ec9p4.js`, unchanged. The controller exports/uses the existing `POLICY_READY`, `POLICY_BOOTSTRAP`, `POLICY_LIST_REQUEST`, `POLICY_GET_REQUEST`, `POLICY_SAVE_REQUEST`, `POLICY_PUBLISH_REQUEST`, `POLICY_ARCHIVE_REQUEST`, `POLICY_DELETE_REQUEST`, `POLICY_PDF_REGENERATE_REQUEST` contracts and their responses.
- Existing facade: `backend/SKANDI_CORE/policyControl.web.js`, unchanged. Backend core: `backend/SKANDI_CORE/policyControl.js`, unchanged.
- Database read-only review: `legal_policies` and `legal_policy_revisions` exist. Existing `staffAuth` permission enforcement is unchanged. No schema or SQL migration is required.
- Source text extraction stays in the browser. No imported source file or extracted text is sent to a third-party AI service by this implementation. Third-party JavaScript/WASM assets (PDF.js, Mammoth, Tesseract) are fetched at runtime from their stated CDNs. Some browser/client configurations may block web workers or downloads; those cases display errors rather than claiming successful extraction.
- Import accuracy: only explicit evidence-based values are suggested and visible for review. Dates that cannot be interpreted unambiguously are not populated automatically. The user approves which fields to apply. Imported drafts are not written to Supabase until explicit Save, and never automatically published.
- PDFs without text use local Tesseract OCR when available; OCR for long PDFs may be slow. Up to 80 pages of a PDF are processed in this browser iteration, with explicit partial-import warning if longer.
- PDF regeneration uses the existing V12 backend contract, which may return a pending state while the canonical PDF renderer is unconfigured. This HTML does not fabricate a generated PDF.
- **STATICALLY VERIFIED:** JavaScript syntax with Node.js, DOM creation and functional import workflow under Chromium at 390px and 1440px viewports using a simulated authorized Wix parent response; repository controller message/export shapes inspected.
- **REQUIRES LIVE TEST:** Wix embedded HTML component source parity, published page controller and backend exports, authenticated site-member/staff session, Supabase write/revision behavior, CDN script availability and browser OCR/worker behavior.

## COMPLETE INTENDED HTML

> The matching executable source is maintained in this page folder.
