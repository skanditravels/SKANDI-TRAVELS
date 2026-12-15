# Internal document pages · Phase 3

The source follows the #266 build on main. Both existing staff paths now have active source triplets, canonical controller bindings and generated page receivers. The Wix page directory verifies page identities and paths. The current receiver installation, authenticated data, and staff actions still require preview testing.

## RIAINTRA Policies

Open a published internal document from Internal Legal. The page must show the correct version, numbered sections and internal classification. On mobile use the in-document contents list. On desktop use the sidebar. Check print preview and the library return button. A direct URL without a slug returns to the hub. Unavailable, archived and external records must display no policy body. Verify that a failed refresh removes the old content. An existing PDF must have ready status and a secure URL. Rendering new PDFs remains separate.

## ALTEA Transport Compliance

The existing Transport Compliance permission is required. Ordinary Document Control access does not grant it. The register uses non-retired OPS vehicles, their linked active Inventory suppliers, scheduled or confirmed OPS drivers, and subjects with existing evidence. No duplicate subject register is created. A source reaching 1,000 rows stops loading with an incomplete-register warning instead of presenting a partial review. The catalog remains visible with no subjects.

Explicit subject types filter the requirements. A requirement without explicit types stays visible for applicability review. The system does not infer regulatory applicability from narrative notes or give dispatch approval. OPS scheduling and dispatch behavior is untouched. The register checks dates against the current UTC day, so staff must separately check the service date and jurisdiction.

In an approved test environment, check the following.

1. Open an OPS vehicle without prior compliance history. Select an applicable requirement and verify a reviewed reference with a current expiry date or an explicit no-expiry declaration.
2. Confirm the verified actor is the signed-in staff member. The server rechecks subject and requirement membership. Existing evidence document links and metadata are preserved. The editor records references only.
3. Reject future issue dates, expired evidence, invalid dates, stale updates and duplicate first submissions. Two concurrent inserts rely on the existing unique requirement and subject key. Updates match the existing record ID, verification timestamp, status, dates and evidence link.
4. Check loading, timeout, denied access, a failed refresh and the mobile form. Eligibility for dispatch remains an operational decision.

No data backfill, migration, policy publication or permission changes are included.
