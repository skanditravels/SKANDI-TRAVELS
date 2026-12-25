# SKANDI INFO / LOG — V12 DOCUMENT SYSTEM CONVERGENCE

## INFO / LOG · 2026-12-25 · DC-05 language navigation

- `/riaintra/home/docunet` retains `#docuNetViewerEmbed` and its controller. For a newly issued multilingual Creator PDF, `DOCUNET_DOCUMENT_ACCESS_RESULT` can include `editionPages` and `preferredLanguage` after the normal grant and revision checks. The index must match the publication receipt, PDF checksum and page count.
- The viewer selects an available edition from the session, staff, site or browser language. The language selector and **Open PDF** use the same signed URL and a page fragment. Switching languages creates no new access or acknowledgement request.
- Older files and invalid indexes open normally. If the lookup fails, the viewer explains how to use the PDF controls. See [DC-05 release notes](../../docs/releases/document-creator.md) for runtime requirements.

## INFO / LOG · 2026-12-23 · Server-side PDF verification

The intake and publication checks now read the private PDF in Wix. New entries also require a checksum match at release. Registration alone gives no staff access. The viewer at `SITE_MAP.docunet` still checks the assigned publication and current revision. No viewer files or receiver need installing.

See [Wix installation and retry instructions](../../docs/releases/docunet-governance-phase-4.md#server-side-pdf-verification-in-wix).

## INFO / LOG · 2026-12-16 · DocuNet PDF verification

The shared DocuNet backend now accepts the Storage object-info response when verifying a PDF. A successful upload alone cannot create a library entry. The reader still requires the current published revision, active definition, effective date and matching staff assignments. No viewer controller or receiver change is required for this fix.

## INFO / LOG · 2026-12-16 · Publication references

A Document Creator reference can request `?documentId=…` on the DocuNet reader. The Wix controller forwards this as `openDocumentId` on the existing bootstrap response. Only an item from the current viewer’s assigned publications can open. The reader takes its revision from that response. An unavailable target leaves the library accessible with an explicit message. No URL supplies a revision, an acknowledgement or an access grant.

## 2026-12-15 · DocuNet registration and revision control

Staff access now checks the current document, published revision, definition and staff assignments together. The open and acknowledgement messages carry the revision ID. Only a confirmed view receipt for the same employee and revision can be acknowledged. A replacement requires a new acknowledgement. This supersedes older guidance on document-only acknowledgement. The receiver and page binding are unchanged.

See [Phase 4 verification and deployment](../../docs/releases/docunet-governance-phase-4.md). Local tests use fixtures. Verify authenticated staff actions in Wix after installation.

## 2026-11-11 — Mobile document viewer

The active source adds mobile navigation, filters and viewer controls. Acknowledgements remain pending until confirmed by the existing backend and are not invented on failure. Signed document access links are refreshed after expiry, and missing or delayed requests provide retry states. Existing document permissions and server-owned records remain unchanged. Controlled tests only; authenticated Wix access and document acknowledgement require live verification.


> Current document: `riaintra-embeds/docunet/README.md`. Original reference: `HTML_REF/riaintra/DocuNet.md`.


## CHANGE LOG (append-only)

- 2026-10-28 UTC — Updated `skandi-embeds/docunet/skandi-docunet.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **DocuNet** (`/riaintra/success-factors/docunet`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.


- Source identity: `/HTML_REF/riaintra/DocuNet.md`.
- Display/page name: DocuNet.
- System area: `RIAINTRA`.
- Wix controller: `/src/pages/DocuNet.twh13.js`.
- Route/context: `/riaintra/success-factors/docunet`.
- Wix HTML element: `#docuNetViewerEmbed`.
- Child source: `SKANDI_DOCUNET_VIEWER`; parent source: `SKANDI_WIX_PARENT`.
- Current status: **STATICALLY VERIFIED — REQUIRES LIVE TEST** after Wix installation/publication.
- Source-of-truth status: complete intended V12 HTML payload below.
- Canonical ownership: `backend/SKANDI_CORE/docuNet.web.js` → `docuNet.js` → DocuNet tables + private `docunet-controlled` storage.
- Authentication/authorization: public customer surfaces retain the existing customer/member boundary; internal surfaces require canonical `staffAuth` server authorization. Client-provided roles are not authority.
- Database verification: relevant tables/columns were inspected read-only against the active SKANDI Supabase project on 2026-10-13. No database rows, schema, policies or storage objects were changed.
- Document source archive: the supplied Dropbox folder could not be opened from the available runtime. No Dropbox document content was guessed or imported. The existing Supabase catalog remains authoritative for document definitions/rules until those source files are explicitly ingested.
- Last verified: 2026-10-13 UTC.
- Change log:
  - 2026-10-13 — Converged this surface onto `backend/SKANDI_CORE`, removed legacy/missing backend namespace dependency, preserved supplied HTML design/behavior, and documented the complete runtime chain.

## COMPLETE INTENDED HTML

> The matching executable source is maintained in this page folder.

- 2026-11-09 — Phone DocuNet starts with the information inspector closed and opens it as a drawer; library, history, document tools and applicability filters remain reachable in the horizontal toolbar. Desktop defaults and document authorization are unchanged.
