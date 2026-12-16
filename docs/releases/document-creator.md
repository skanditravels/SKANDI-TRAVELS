# Document Creator in Policy Control

Open Policy Control at /riaintra/success-factors/policy-control. The existing policy register is available from the top of the workspace. The new start page shows the destinations permitted for the current staff session.

| Start with | Published destination | What happens next |
| --- | --- | --- |
| Policy | Existing internal or external policy channel | Use the existing policy review, version and publication controls. |
| Manual, handbook or operating procedure | DocuNet Administration, then DocuNet | Set the category, owner, distribution, effective date and acknowledgement requirement. Check the staged PDF and audience before publishing. |
| Field form or blank employment agreement | DocuNet | Staff can download the blank PDF for completion. Employment offers and execution remain with HR. |
| Form, agreement or incident report (OPS01) | Document Control | Create a separate working copy for each case. Approval and issuance remain separate. Agreement signature boxes are for manual completion. |
| Unaccompanied Minor (PA01) | Document Control and the assigned booking member | Staff link a verified booking. The member supplies journey and contact information. The staff handover field stays private. Signature and approval are enabled in the starter. |
| Booking confirmation (C01) or invoice (C02) | Document Control, then the booking member's documents after issue | A manager creates a copy using the saved booking reference, creation date, status, currency and total. Approval is enabled in both starters. |

Publishing a template sends no email and creates no booking, invoice entry, payment or signed agreement. Use the existing operational and finance processes for those actions. The starters contain editable structure only. Review content and requirements before approving use.

## Authoring and revision

1. Give the draft a title and a unique code. Fill in owner and category. Use an existing starter code only for its matching empty definition. A code already configured elsewhere is protected.
2. Write sections or import text. Check the extraction, especially tables, before publication. Rebuild structured answer boxes in Fields. A row has 12 columns. Consecutive fields with the same group label share a heading.
3. Keep confidential material out of booking document sections. Every section appears on the member copy. Set individual answers to staff only where needed. Switch between staff and member previews. Only member-entered answers can be signed.
4. Save the draft and open Review. Resolve any missing items and inspect the PDF. For DocuNet, ALL means every recipient in that dimension. Select narrower service, market and audience codes for restricted material.
5. Publish the template or send a PDF for DocuNet review. For the latter, confirm publication separately. Check the returned version and destination. If the request times out or remains in processing, check the destination and refresh the saved record before trying again.
6. Choose **New revision** to update an existing publication. Existing working copies keep their original schema, terms and version. Choose **Use as template** to start a separate draft with a new code.

## Integration and isolated verification

- Policy authoring permission is required. DocuNet publications also require DocuNet Administration. Operational templates require document management permission. No grant is added by this release.
- Private authoring rows use inactive document_templates records scoped to the staff ID and SKANDI_CREATOR_V1. Their source is separate from the active DocuNet revisions and document_definitions. Source saves and publication check the stored revision before accepting changes.
- The approved forms service validates field grants, unique labels, data types and choices. Existing system mappings cannot be replaced. The member view checks booking ownership and exposes only permitted fields. Template copies containing booking facts require a manager because booking carts have no station restriction.
- With the prior document system installed, apply the seven changed backend modules and the Policy Control page controller from the matching runtime package. Keep the three existing receivers and component IDs. The website builder compiles Policy Control, Document Control and Document Filler from their active sources. No schema migration is included.
- Run the inventory, Node test suite and website builder. In an isolated environment, check a private draft from two sessions, a stale save, a changed definition, a failed upload, a new DocuNet revision, an assigned member form and an issued copy. Verify that another member cannot open the copy. A successful build alone does not verify Wix, provider validation or delivery.
