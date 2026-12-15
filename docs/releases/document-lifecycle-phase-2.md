# Controlled documents · Phase 2

14 December 2026 · Based on the merged access controls in #265.

## Runtime ownership

| Page | Route | Wix component |
| --- | --- | --- |
| Staff Document Control (ycgof) | `/riaintra/success-factors/document-control` | `#documentControlHtml` |
| My SKANDI (u4k31) | `/my-profile` | `#htmlMyProfile` |
| Customer Document Center (jtp4b) | `/travel-info/docu-sign` | `#customerDocumentCenterHtml` |
| Document Filler (hz1s8) | `/travel-info/documen-filler` | `#documentViewerHtml` |

The canonical registry retains the Wix paths. The two new build entries use public chrome. Member-only methods protect the data. An ALTEA trip ID and a booking cart key identify different records. The link appears on an authorized trip only when it has a cart reference. The center and filler independently check cart ownership. My SKANDI keeps its profile and provider attachments. A standalone URL without a valid booking provides no data. Legacy lightbox callers can still receive a selection.

## Staff workflow

1. Under Definitions, an authorized editor adds ordered fields, assigns staff or customer, chooses the type and supplies a reason. Customer grants require a secure customer definition. Mappings stay locked. Controlled PDFs, contract workflows and custom schemas stay outside this editor.
2. Saving increments the minor template version and retains the previous schema and replacement reason in `document_definitions.settings.formRevisions` using a conditional update. Only newly created instances pin the new form. An old draft without a form remains unconfigured.
3. Create a draft. A customer form needs an existing unique cart reference. The staff session supplies station and identity. Save partial staff answers as needed. Send a staff form to review. A managed customer form enters review through submission. Older explicitly configured schemas retain their Phase 1 submission behavior.
4. Mark ready only after all required answers and source values are present. Return to draft with a reason for corrections. Issue requires READY and both approval and signature gates cleared. Issuance freezes the payload. Acknowledgement records receipt of the displayed revision only.
5. Cancel an unissued record or revoke an issued one with a reason. Only document administrators can revoke and archive. Archive accepts cancelled or revoked records only.

Standard staff with Document Control access work within their assigned station. Cross-station access and form editing require system administrator status or the permission key `documents.manage`, `all` or `*`. Ordinary manager access stays local. Rules, events and compliance tabs are inspection views. The register loads up to 1,000 rows per tab. The detail panel shows the current and last 50 prior revisions.

## Revision integrity

Instance updates require the displayed revision. The backend inserts the prior state into `document_versions` under the unique document/version key. On a duplicate it accepts only the identical snapshot. It then changes the current instance using its old identity, state, station, flags, version and timestamp as predicates. Only one matched row counts as a successful update. Failed archival stops the write. A losing update can leave a snapshot of the current version. History excludes it until the version advances. These two calls do not form a database transaction. Other writers must use the same revision discipline. Conflicting snapshots require investigation.

No schema or permission changes. Approval execution, signatures, generated PDFs, delivery tracking, automatic prefill, organization-wide role review and unrelated Wix integrations remain separate work. A missing required mapping blocks readiness. Printing supplies a convenience copy only.

## Acceptance after authorized installation

- Compare Wix runtime files with the release. Confirm both customer component IDs and the universal receiver. Wait for the merged build manifest to contain both new pages. Keep the My SKANDI and Staff Document Control receivers.
- In a test environment configure a staff field and a customer choice. Create a draft and open it from the owner’s trip. A second member must obtain no document by changing either URL parameter. Check that staff values stay absent from customer responses.
- Save a draft, change the template and reopen the old record. Confirm the original version and test a stale submission from a second browser. Complete review and issue. Verify the frozen copy and confirm receipt only once.
- Check a missing mapping and each outstanding sign-off flag. Test denied issuance, missing and different stations, and a failed write. Verify mobile navigation, both form editors, the return link and legacy lightbox selection.
- Live writes and Wix publication are outside source validation.
