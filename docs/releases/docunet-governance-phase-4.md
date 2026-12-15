# DocuNet registration and revision control · Phase 4

## Ownership review

A PDF in the shared private bucket may be part of Policy Control’s publication record. The storage review checks the current legal policy, both snapshots in legal policy history, templates, attachments, ongoing uploads and registered revisions. Each mutation checks references again on the server. The storage list is advisory. If the list is capped or the reference scan fails, investigate before acting.

Use **Supabase PDF files → Ready for review** for an unclaimed staff PDF. Preview it and verify its owner, title, code, actual revision, active category, effective date and distribution. Registration validates the PDF through the existing Adobe integration and saves a draft. A filename cannot establish approval, a document code or a revision. Changes to the selected file require a refresh. Manage policy evidence through Policy Control.

## Review and distribution

1. Upload a staff PDF or register an eligible stored one. The verified page count comes from the PDF. Inspect the draft in the document register. Drafts cannot be opened in the employee viewer.
2. Review the delivery channels and acknowledgement requirement. A market matches a staff base code and an audience matches an assigned department ID when explicit session values are absent. A service restriction requires an explicit service assignment. The current staff session provides base and department, with no general service mapping. Use All Services for distribution by department and base. Missing assignments never match restricted values.
3. Choose **Review & publish** and confirm the revision and distribution. Future effective dates require returning on or after the date in UTC. Administrative previews create no staff receipt.
4. For an already published document, **New revision** stages a PDF under its existing metadata and audience. Open **Revisions** to preview and publish the replacement. The prior PDF and its receipts remain in history. Published metadata edits take effect immediately after confirmation. Unpublishing and restoring an archive both return the current revision to draft.
5. The staff viewer requires an active DocuNet definition matching the current published revision. Each acknowledgement requires the employee’s recorded access to that specific revision. A signed URL issued earlier can remain valid until its ten-minute expiry.

## Deployment and checks

Keep the current receivers and page IDs. Update both page controllers and both DocuNet backend files together. The generated embeds require these Wix changes for the revision, history and storage checks. No database migration, policy change, live document import or receiver replacement is included.

Use test records for authenticated Wix acceptance. Verify protected history links, denied administrative access, a changed file, stale editor actions, Adobe rejection, an out-of-scope employee, staged replacement, staff access to the selected revision and a fresh receipt after replacement. A preview checks access to the PDF. An acknowledgement records an explicit staff action and cannot prove the PDF was read in full.

The existing backend uses separate REST writes for the document, revision, definition and audit event. No cross-table transaction is available through this workflow. If a request fails or times out, reload the register, history and audit before retrying. A missing or mismatched release is unavailable to staff. Investigate incomplete records before publishing. Retain the original files and audit history.
