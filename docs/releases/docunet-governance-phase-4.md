# DocuNet registration and revision control · Phase 4

## Server-side PDF verification in Wix

The December 23 server-side check supersedes the Adobe and single-file deployment notes below. The private Wix backend reads the exact Storage object at intake and again at release, including scheduled publication. It verifies PDF structure and page count and compares Storage metadata before and after the read. Newly staged revisions save a SHA-256 checksum in the existing `checksum_sha256` field. A different file of the same size also stops release. Earlier revisions without a checksum still undergo the file and page checks. The Adobe client remains available to its other callers.

1. After merging, confirm `pdf-lib@1.17.1` is installed in the Wix site’s npm packages before loading the code. Sync the repository package manifests or install the pinned dependency in Wix.
2. Sync `src/backend/SKANDI_CORE/docuNetPdf.js`, `src/backend/SKANDI_CORE/docuNet.js`, `src/backend/SKANDI_CORE/docuNet.web.js` and `src/pages/DocuNet Administration.u5a64.js` together. The normal website build supplies the updated administration and Creator embeds. Keep both receivers. No database, permission or secret changes are needed.
3. In an authenticated test environment, check the document code and **Revisions** first. For a failed Creator submission with no revision, open the saved design and choose **Review & publish → Send to DocuNet review**. For an existing standalone PDF, use **Supabase PDF files → Ready for review** once it is eligible. Avoid registering a Creator file separately.
4. Confirm a private draft, PDF, page count, effective date and audience. Release only the approved revision. Confirm the assigned employee can open it and an unassigned employee cannot. Confirm a damaged PDF fails visibly without publication.
5. The updated administration controller requests structured failure codes. If Wix cannot confirm a write, refresh the register and history before retrying. The backend retains the legacy rejection contract for older callers. Never send a signed URL or raw provider error to the browser as part of a failure.

## Ownership review

A PDF in the shared private bucket may be part of Policy Control’s publication record. The storage review checks the current legal policy, both snapshots in legal policy history, templates, attachments, ongoing uploads and registered revisions. Each mutation checks references again on the server. The storage list is advisory. If the list is capped or the reference scan fails, investigate before acting.

Use **Supabase PDF files → Ready for review** for an unclaimed staff PDF. Preview it and verify its owner, title, code, actual revision, active category, effective date and distribution. Registration validates the stored PDF in Wix and saves a draft. A filename cannot establish approval, a document code or a revision. Changes to the selected file require a refresh. Manage policy evidence through Policy Control.

## Review and distribution

1. Upload a staff PDF or register an eligible stored one. The verified page count comes from the PDF. Inspect the draft in the document register. Drafts cannot be opened in the employee viewer.
2. Review the delivery channels and acknowledgement requirement. A market matches a staff base code and an audience matches an assigned department ID when explicit session values are absent. A service restriction requires an explicit service assignment. The current staff session provides base and department, with no general service mapping. Use All Services for distribution by department and base. Missing assignments never match restricted values.
3. Choose **Review & publish** and confirm the revision and distribution. Future effective dates require returning on or after the date in UTC. Administrative previews create no staff receipt.
4. For an already published document, **New revision** stages a PDF under its existing metadata and audience. Open **Revisions** to preview and publish the replacement. The prior PDF and its receipts remain in history. Published metadata edits take effect immediately after confirmation. Unpublishing and restoring an archive both return the current revision to draft.
5. The staff viewer requires an active DocuNet definition matching the current published revision. Each acknowledgement requires the employee’s recorded access to that specific revision. A signed URL issued earlier can remain valid until its ten-minute expiry.

## Deployment and checks

Keep the current receivers and page IDs. Update both page controllers and both DocuNet backend files together. The generated embeds require these Wix changes for the revision, history and storage checks. No database migration, policy change, live document import or receiver replacement is included.

Use test records for authenticated Wix acceptance. Verify protected history links, denied administrative access, a changed file, stale editor actions, a corrupt or password-protected PDF, an out-of-scope employee, staged replacement, staff access to the selected revision and a fresh receipt after replacement. A preview checks access to the PDF. An acknowledgement records an explicit staff action and cannot prove the PDF was read in full.

The existing backend uses separate REST writes for the document, revision, definition and audit event. No cross-table transaction is available through this workflow. If a request fails or times out, reload the register, history and audit before retrying. A missing or mismatched release is unavailable to staff. Investigate incomplete records before publishing. Retain the original files and audit history.

## PDF verification and retry · December 16 history

The 2026-12-16 fix changes only `src/backend/SKANDI_CORE/docuNet.js` in Wix. The normal website build supplies the error messages for Document Creator and DocuNet Administration. Retain the existing page controllers, web methods and receivers.

The [Storage object-info response](https://github.com/supabase/storage/blob/master/src/storage/renderer/info.ts) returns the system content type, byte count and ETag at the top level. The old check expected the storage list format. It could reject a valid PDF before a signed read, page verification or draft registration. Both intake and publication now verify the system fields and recheck the file after Adobe returns the page count.

1. Check the code and revision in DocuNet Administration, including **Revisions**. If a revision exists, review it before taking further action. Avoid a second upload.
2. If a Creator draft failed before registration, reopen it and select **Review & publish → Send to DocuNet review**. Confirm the private draft, PDF, audience and effective date. Use **Publish to DocuNet** only for an approved release. For a direct administration upload, preview and register the matching unregistered PDF from **Supabase PDF files** once its upload session has expired.
3. Confirm the current revision appears for assigned staff. The repair leaves old uploads, receipts, drafts and publication status unchanged. It never retries or publishes automatically.

The isolated tests exercise a failed attempt, retry, publication, private access and staff assignment through both cores, with simulated providers. They also cover an altered object, invalid metadata, failed Adobe verification and the existing storage registration flow.

## Adobe PDF Properties · superseded for DocuNet

The December 23 follow-up supersedes the single-file installation above. Sync both `src/backend/SKANDI_CORE/adobePdf.js` and `src/backend/SKANDI_CORE/docuNet.js` from the same commit. The website build updates messages in Document Creator and DocuNet Administration. Keep the existing receivers, page code, secrets, database and permissions.

The [Adobe SDK](https://github.com/adobe/pdfservices-python-sdk/blob/master/src/adobe/pdfservices/operation/internal/pdf_services_helper.py) reads the completed PDF Properties job’s `metadata` object. [Adobe’s example](https://developer.adobe.com/document-services/apis/pdf-services/get-pdf-properties/) reads `document.page_count` from that result. The old parser missed this response. The corrected client also reads the camel-case form and earlier response formats. Only a positive integer count can pass. DocuNet still verifies the file before and after this check and repeats verification during publication.

The authoring pages distinguish an unreadable source, Adobe service access, upload, processing, timeout and a missing page count. Never paste signed URLs or provider responses into support tickets. Record the document code, revision, time and displayed message.

Use the retry steps above. The isolated transport tests simulate the network and credentials while exercising the production parser through staging, publication and staff access. A successful live release still requires authenticated verification in Wix.
