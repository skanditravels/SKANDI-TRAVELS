# Document execution · Phase 5

This release covers item 06 of the document review. The current page triplets and their adjacent INFO / LOG files supersede the earlier print-only and unconfigured-renderer notes. No route, component, receiver, database migration or new package is required.

## Staff and member workflow

1. A document administrator can enable a booking-member signature, independent approval or both when saving a managed form. A signature needs a customer field. New instances inherit the saved requirements. Existing documents keep their current requirements.
2. Prepare and review the document in Staff Document Control. A required signature appears in Customer Document Center as **Review & sign**. The booking member opens Document Filler, checks the displayed answers, types a name and accepts the displayed consent text. This records electronic intent within the member session. It provides no external identity verification or qualified signature certificate.
3. Where approval is required, a document manager who neither created nor prepared the revision records a decision and reason. Rejection reopens the draft. Corrections require fresh evidence. Issuance is a separate staff action that rechecks the evidence and freezes the answers.
4. Document Filler renders the issued customer fields only. Staff Document Control renders a marked internal copy under the existing station and permission rules. Both require a captured form schema. Older forms without that schema retain their prior viewing and printing options.
5. The portal records a prepared download. A matching SHA-256 receipt from the authenticated browser changes that entry to `BROWSER_RECEIVED`. The receipt is scoped to the member, document, version and download. It does not establish that the file was saved or read. Sending and acknowledging remain separate actions.

## Policies

Save the policy before generating a PDF. The server renders the saved text and sections with the existing PDFKit and html-to-text packages. It creates a unique PDF in the private `docunet-controlled` bucket and verifies the stored bytes before conditionally linking the file and logging its digest and page count. Published external and internal details resolve their own links, subject to their existing access checks. Reopen a policy after a five-minute link expires. Changing policy content clears the current PDF link until regeneration.

Rendering is text-based. The built-in font covers Western European text including Nordic letters. Unsupported characters, excessive size or invalid content stop generation. The web version remains available. The output limit is 200 pages and 5 MiB.

The ledger, instance, object storage and history writes are separate operations. A conflict or failure can leave unlinked evidence or an unreferenced private file. Only the evidence selected by the instance satisfies its requirements. Investigate failed history writes and check references before any manual cleanup.

## Deployment and acceptance

Merge and wait for the main website build. Deploy the three changed Wix controllers and eight backend modules together on top of the prior document releases. Keep the existing receivers. No existing definition is opted in by deployment.

- Run `node scripts/build-skandi-app.mjs --inventory`, `node --test tests/*.test.mjs` and `node scripts/build-skandi-app.mjs --fail-on-public`. The automated tests use simulated Wix, storage and database calls.
- In an authorized test environment use a test booking, a second unrelated member, a preparer and an independent manager. Verify that only the owning member can sign, the preparer cannot approve, stale sign-off fails, rejection requires another signature and the customer PDF excludes internal answers.
- Check both staff and member copies on desktop and mobile. Verify the delivery timeline separately from acknowledgement. Revoke the test document and confirm a new download is refused.
- Regenerate a draft policy. Check stored PDF contents and revision history, stale-save handling, link expiration, internal access restrictions and the absence of a public link before publication. Verify that edits clear the current PDF.

An automated build does not establish the installed Wix runtime or live provider behavior.
