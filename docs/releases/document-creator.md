# Document Creator in Policy Control

## DC-07 · Distribution and connected systems

December 25, 2026 · Builds on DC-06 in #297.

Open a document or policy, save changes and select **Distribution**. The report checks the saved version, its letterhead and PDF, required fields, section references, linked policies and DocuNet documents, included language approvals, release permissions and destination. Links to other websites are outside the check. Held translations remain private. A successful check leaves the document unchanged.

| Source | Where to look | What makes the copy available |
| --- | --- | --- |
| External or internal policy | Legal Policies or Internal Policies | The active reader must resolve the same policy, slug and version. A replacement remains private until released. |
| Internal uniform policy | Uniform Center | Uniform Control must explicitly link the effective document ID, version and matching content. Recheck this link after a replacement. |
| Manual, SOP, handbook or blank PDF | DocuNet and ALTEA Launchpad → DocuNet manuals | The stored PDF, current revision, effective date and staff audience apply. Employee File also links to the library for handbooks and forms. |
| Form, report, agreement, confirmation or invoice | Document Control | Open the exact active template version. Existing copies retain their saved versions. |
| Report or agreement | OPS Control → Report templates or Employee File → Agreement templates | Authorized staff open the filtered active definitions. Nothing is filed in an employee record. |
| C01 confirmation or C02 invoice | ALTEA Reservations | Booking data, language and required approvals govern delivery. Other codes do not replace C01 or C02. |
| Customer forms and issued booking documents | My Trips | Only the booking owner sees assigned forms and issued copies. |
| C02 or Finance category | Finance Control | C02 supplies the invoice preview. Other Finance definitions appear in the register. Publication does not post transactions. |

A confirmed publication opens Distribution with the version, publication time when recorded, check time and permitted links. **Available** identifies a current reader or definition. **Conditional** identifies a system that still needs its own booking, permissions or issue step. **Restricted** means the current account cannot open the destination. **Not linked** requires configuration by that system's owner. A system link opens the relevant workspace and never impersonates a customer.

**Check again** repeats the read-only inspection. It cannot resend a message or issue a document. If publication was interrupted, use **Review** to refresh and resume the original attempt. The existing server checks still govern the actual publication, including scheduled releases. Distribution diagnostics do not grant approval or change the schedule.

### Installation and acceptance

Use the current GitHub builder and existing Wix receivers. Install the six backend modules and two page controllers in the DC-07 runtime package together. No SQL, permission, web method, route or receiver edits are required. The existing Policy Control page reads the new capability through its current bridge.

In Wix Preview check an assigned and unassigned DocuNet reader, a draft replacement, an active version and a superseded template link. Verify that OPS Control and Employee File hide shortcuts when the respective staff app is missing. Check the current C01 and C02 in a test booking context. The isolated suite does not confirm Wix publication, live audience membership, private storage, Adobe verification or delivery to any customer.

## DC-06 · Revision management and collaborative review

December 25, 2026 · Builds on DC-05 in #296. This replaces the earlier instruction to archive a published policy before preparing changes.

### Prepare a replacement

- Open **RIAINTRA Home → Document Creator** at `/riaintra/home/policy-control`. For a policy, open **Review and history → New revision**. For a manual, form or operational template, open **Review → New revision**.
- A policy replacement appears as a separate draft in the authorized policy register. The published policy keeps its ID, URL, audience, version, effective date and PDF throughout editing and review. Set the new effective date in the editor. Numeric versions must advance. To abandon the replacement, archive the working draft. Archiving the published record still withdraws it.
- Open **Version history** or **Compare versions**. The comparison highlights earlier and current words, field settings, booking tables and linked content versions. On narrow screens the earlier copy appears above the current copy. Check formatting and media in the PDF preview.

### Review and release

1. Save the draft. Enter a different authorized reviewer's staff ID, an optional UTC deadline and a note. A policy replacement always requires independent review. The existing review requirement follows subsequent Creator revisions.
2. Under **Assigned to me**, open the saved version. Choose **Comment on** to attach feedback to a specific section or the whole document. The activity log retains the section heading and number at review time. Request changes to return the document to editing. Approval applies only to the saved content.
3. **Review reminders** lists assigned reviews due within three days, overdue reviews and reviews the author has flagged. The author can adjust the deadline or post an in-app reminder once per UTC day during an assignment. Refresh the register to see new assignments. No external messages are sent.
4. After approval, publish explicitly or select **Schedule publication** and confirm a future date. For automatic replacement on the effective date, keep that date selected. Stage DocuNet files before scheduling. The existing hourly jobs check access, approval and the destination version before release. A newer publication prevents a stale replacement from taking its place.
5. Check the published version and reader view. DocuNet requires a fresh acknowledgement for a new revision when the document requires acknowledgement. Previous receipts and issued booking copies remain tied to their original versions.

### Restore or recover

- From the current publication, select a verified earlier publication in the comparison and expand **Restore as a new draft**. Give a reason. The restored draft keeps the current destination. Check all restored text, translations and dates and request fresh approval. The live document stays in place.
- A policy that changed since the draft began needs a new revision based on the latest publication. For an interrupted replacement, reload after two minutes and use **Review and history → Check release**. The author can reconcile a completed switch and the history entry without publishing twice. Verify the actual destination after any interrupted release.

### Runtime and verification

Deploy `src/pages/Policy Control.ec9p4.js` with `documentPolicyRevisions.js` (new), `documentContent.js`, `documentCreator.js`, `documentWorkflow.js` and `policyControl.js` under `src/backend/SKANDI_CORE/`. The Wix receivers and the existing schedules in `src/backend/jobs.config` are unchanged. There is no schema migration.

Working policies use inactive `SKANDI_POLICY_REVISION_V1` records in `document_templates`. The policy register sees a limited list projection. Reader services still use the published `legal_policies` row. The release locks the working copy, checks the approved content and updates the existing publication with a conditional write. The old and new snapshots enter `legal_policy_revisions`. In an isolated environment, verify both staff roles, an interrupted release, a cancellation, a changed source version and the reader URL before rollout.

## DC-05 shared content and translation review

December 25, 2026 · Builds on DC-04 in #292 and the current SKANDI letterhead. Installing this release leaves existing documents and translations unchanged.

### Reuse approved wording

1. Open **RIAINTRA Home → Document Creator → Shared content**. Authorized DocuNet administrators and document managers can choose **New shared text**. Select a category, enter a heading and body in the source language, add the available translations and check every language before approving. Only share wording suitable for all Document Creator staff. Keep personal details, images and links to local sections in the document.
2. In **Outline**, **Sections** or a policy editor, choose **Shared content**. Open an entry and select **Insert into document**. The document needs an approved copy in its source language. Only languages already in the document receive translations. Complete any missing wording in **Translation Center**. Save the draft or policy as usual.
3. The original author with management access or a system administrator can select **Revise shared text**. Approving a new version does not edit any document. **Where used** lists saved links in policies and your accessible documents. Other private copies appear only as counts. Older copies show **Review update**. Text pasted by hand or written before DC-05 has no link.
4. Open the affected document and work in a draft or a new revision. Review the existing and approved copies in each language. Applying a version replaces the linked section's wording, including local edits. Missing translations need review. **Keep text and unlink** preserves the current wording and stops tracking the link. Save, review and release through the existing workflow.

### Review translations

- Compare English, Swedish, Norwegian, Danish and Finnish text side by side. **Find shared translations** offers exact matches from approved language pairs. Check the suggestion in context before using it. No text goes to an external translation service.
- Review highlights new or revised sentences and counts removals or replacements. A new approval records sentence fingerprints for rich text fields of up to 150 sentences. Older approvals and longer sections retain field or paragraph review.
- New approvals preserve SKANDI Travels, SKANDI Group, SKANDI Club, RIAINTRA, ALTEA, DocuNet, The Store and VOY when they appear in the source. Check completeness, preview each language and approve the changed translations before release.

### Read a multilingual manual

New multilingual Creator releases store the first page of each language against the issued PDF checksum. DocuNet checks the reader's grant and revision before looking up those pages. It tries the reader's session selection, staff preference, site language, browser language and first edition in order. **Language** changes pages within the same signed file and leaves acknowledgement tied to the revision. Readers whose PDF viewer ignores page links can use the displayed page number. Older or separately uploaded PDFs retain their usual controls.

### Wix deployment

After the main build, sync the seven runtime files together. Add `src/backend/SKANDI_CORE/documentContent.js`. Update `docuNet.js`, `documentCreator.js`, `documentPdf.js`, `documentTranslations.js` and `policyControl.js` in that same folder, plus `src/pages/Policy Control.ec9p4.js`. Keep the existing receivers, page IDs, web modules and database permissions. Verify in Wix Preview before publishing. No data migration or new dependency is required.

## DC-04 booking tables

December 24, 2026 · Builds on DC-03 in #291. Existing templates and issued documents keep their current content.

### Author a booking document

1. Open **RIAINTRA Home → Document Creator** at `/riaintra/home/policy-control`. Open a draft confirmation (C01), invoice (C02) or a form for **Booking member and staff** without a signature request.
2. Choose **Insert booking table** in **Outline** or **Sections**. Select the table, edit the heading, choose up to six columns and use the arrows to reorder them. Everyone with access to the booking copy can read these rows.
3. Apply **Show this section** to control when a table appears. An optional table with no usable rows disappears with its heading. **Require booking rows** stops generation if no record is available or a returned record has no printable value in the selected columns. A missing individual cell displays a dash. An excluded section has no row requirement.
4. Translate each heading in **Translation Center**. The service provides English, Swedish, Norwegian, Danish and Finnish column labels. Each language shares the same column order, condition and requirement. A change to these settings requires a fresh review of the translated heading.
5. **Test booking** accepts up to 12 example rows per source for the sample PDF. Use synthetic data. Closing the preview discards these examples. The canvas and ordinary PDF preview show columns with a placeholder row. Only the test PDF evaluates sample rows and conditions. Check a missing row and a connecting flight before approving a revision.
6. Release the revision through the existing review process. Installing DC-04 does not revise a published template, send a message or regenerate an issued PDF. Existing single-value fields remain available for summaries.

### Sources and limits

| Table | Booking confirmation and Document Control | ALTEA Reservations |
| --- | --- | --- |
| Passengers | Air order names, with stay guest names when the air list is empty | Active passenger records |
| Flight itinerary | Each segment in each slice of the saved order, including connections | Recorded air segments or the synced order when segments are absent |
| Hotel stays | Saved stay, dates, room count, board and hotel reference where present | Recorded stays or hotel components. New ground syncs retain supplied room counts and board types |
| Booking items | Cart item titles and quantities | Service titles and quantities from active components |

Reservations uses the authorized reservation context. A linked cart can supply missing sources. Cancelled segments do not reactivate an older itinerary. Times retain the supplier's clock and supplied UTC offset. A room count does not establish guest assignments. Finance Control's C02 preview uses the saved invoice's service descriptions and quantities for **Booking items**. It does not look up passengers, flights or hotels. Leave these optional if C02 is shared with Finance.

The server accepts only catalog sources and columns. Saved templates contain no sample rows or database paths. Document managers can create an instance from the linked cart. Cart projections check the cart ID and revision and select only needed order fields and provider markers. The generated instance retains the selected language and escaped, read-only rows. Retrieving an issued copy does not requery current booking details. Existing checkout approval, private storage and notification checks still apply.

Allow up to 149 data rows per table, 1,800 data cells and 160,000 generated markup characters across tables. The service stops on overflow. It never silently truncates a group. Keep the existing single-value booking reference on C01 and C02.

### Release and verification

Deploy the matching backend modules together under `src/backend/SKANDI_CORE/`. Add `documentBookingTables.js` and update `bookingDocuments.js`, `documentControl.js`, `documentCreator.js`, `documentEditions.js`, `documentTranslations.js`, `financeControl.js` and `reservations.js`. The website builder supplies the editor. The existing `CREATOR_REQUEST` and `CREATOR_RESULT` bridge exposes `bookingTables` on `LIST` and accepts optional `sampleRows` on `DRAFT_PDF`. No receiver, web method, page ID, dependency or database change is required.

In an isolated environment, compare an approved locale across a checkout PDF, a Reservations preview and an issued member copy. Check a held language, a cancelled leg, a missing required table and duplicate dispatch. Confirm the Finance preview uses its saved invoice. Local fixtures and PDF checks do not verify Wix delivery or live data.

## DC-03 designs and document blocks

December 24, 2026 · Builds on the DC-01 and DC-02 workspace and release checks.

### Author a document

1. Open **RIAINTRA Home → Document Creator** at `/riaintra/home/policy-control`. Choose the document type for the intended destination. The separate policy editor keeps its controlled brand and publication rules.
2. Open **Design → Choose a design**. Corporate, Regulatory, Operational, Commercial, Financial and Certificate are available for text documents. Documents with fields also offer Form and Agreement. Adjust body size, layout and footer as needed. Certificate uses a centred title and a gold rule in Letter layout. A4 or US Letter paper still follows the issuer location. A design sets presentation only. It keeps the approved logo selection, issuer, translations, audience, permissions and release route.
3. Choose **Outline → Add block** to add movable content. Choose **Block** in the text toolbar to insert within a section. Available content includes Information, Important, Checklist, Two columns, Label and value, Signature line and Caption. In Label and value, enter matching lines in the two boxes. Use the existing table or image tools for other content. Reuse saved blocks through **From another document**.
4. Use **Fields → Answer position** in a grouped form to place an answer beside the relevant instructions. The order within a position follows the field list. The default puts answers before agreement terms or after other form text. Choose a different position before removing the attached section or making it conditional. Switching to another layout preserves the positions until you return to a grouped form.
5. A printed checklist or signature line accepts no portal input. Use a Yes / No field for a saved answer and the existing signature request for an eligible booking member. Only permitted answers appear on member copies.
6. Check the member view, each language and **Actual PDF preview**. The paper preview estimates pagination. PDF output measures lines and repeats the navy band on each page. Save and follow the existing review and release flow.

### Integration and checks

The existing `CREATOR_REQUEST` bridge and `LIST` capability `designProfiles` enable these controls. The normalised design saves the chosen profile and resolved settings. Changing future defaults cannot change an issued copy. The new `afterSection` field is optional. Only `start`, `end` or an unconditional section anchor is accepted. A translation uses the source layout and provides its own approved words. Plain paragraphs retain their previous numbering behaviour. Standalone inserts do not consume clause numbers.

The GitHub builder supplies the editor, policy readers and shared staff and member sheets. Deploy the five matching Velo files together under `src/backend/SKANDI_CORE/` after checking the current Wix revision. The files are `documentCreator.js`, `documentEditions.js`, `documentFiller.js`, `documentPdf.js` and `documentRich.js`. Keep the existing page controllers, receivers, web methods, packages and database schema.

In isolation, move a section with attached fields, change a label on the canvas, reopen the draft and confirm that the same answer key follows the section. Check both paper sizes, a long notice, a translated booking, member visibility and a manual released through the DocuNet review and retry flow. Existing published PDFs remain as issued. Use the normal revision process to restyle an existing release.

## Publication recovery and workspace

December 24, 2026 · First DC-01 and DC-02 release. This supersedes the earlier start screen and retry instructions for new Creator attempts. Existing policy approvals and publication continue in the policy register.

### Staff workflow

1. Open **Document Creator** from RIAINTRA Home. Search by code, title, owner or destination. Combine the status, type, destination and language filters. The language column marks a held edition and shows an asterisk for an edition needing review. **New document** searches authorized starters.
2. **Outline** and **Properties** toggle their panels. **Focus** hides both without replacing the editable canvas. Press Escape or **Exit focus** to restore them. Jump to a page or choose Fit or a zoom between 50% and 150%. Use **Actual PDF preview** for final print layout.
3. Save the design. Under **Review**, use **Check before release**. This checks the saved version, language approvals, required independent review and rendering. DocuNet also checks the category, code and current revision. Document Control checks the template version and required mappings. This creates no upload, working copy or approval.
4. After **Send to DocuNet review**, use **Check staged PDF** to inspect the stored PDF, destination, effective date and audience. Publishing remains explicit. **Verify publication** checks the current destination. For DocuNet it also verifies the file, page count, publication record and audience match for the signed-in author. A matching author can open the staff reader through the existing site map. The viewer rechecks access. Verification records no reading receipt.
5. If the response is lost, Creator reopens the saved record. Use **Retry DocuNet review** or **Retry publication** on that exact version. For a request still processing, refresh first. A saved attempt can be resumed after two minutes. A changed file, different audience, version conflict or ownership mismatch stops recovery. Check the destination register if a partial record is reported. Never re-register a Creator PDF manually to clear an error.

### Runtime and safeguards

- Sync the current `src/backend/SKANDI_CORE/docuNet.js`, `src/backend/SKANDI_CORE/documentCreator.js` and `src/backend/SKANDI_CORE/policyControl.js` together. Keep the existing PDF reader and `pdf-lib@1.17.1` from PR #289. The website build supplies the updated embed. No route, receiver, database migration, grant or Wix page code change is required.
- `CHECK_RELEASE` and `RECOVER` use the existing staff-only Creator web method. Only the author can request them, with a current version timestamp. Recovery requires explicit confirmation and repeats the applicable approval checks. Private request IDs and checksums are kept out of browser responses. Document Control matches a lost reply to its exact publication ID.
- Destination writes still span multiple requests. Recovery can reuse a matching, unexpired upload or reconnect to a completed registration. It cannot infer ownership of older attempts without recovery metadata, or repair arbitrary partial writes. A confirmed missing upload or an expired, unregistered session can require a fresh upload. Older uploads are retained.
- In an isolated environment, interrupt registration, retry, verify the single revision and release it once. Check the reader with an assigned and an unassigned profile. Confirm that changes to the stored PDF, audience or permissions stop recovery. Confirm that resubmitting a template after a lost response creates no additional version.

Open **RIAINTRA Home → Connected systems → Document Creator** at `/riaintra/home/policy-control`. The same application is available under Administration for authorized staff. The existing policy register is available from the top of the workspace. The new start page shows the destinations permitted for the current staff session.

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
3. Keep confidential material out of booking document sections. Members can read every section included in their copy. Set individual answers to staff only where needed. Switch between staff and member previews. Only member-entered answers can be signed.
4. Save the draft and open Review. Resolve any missing items and inspect the PDF. For DocuNet, ALL means every recipient in that dimension. Select narrower service, market and audience codes for restricted material.
5. Publish the template or send a PDF for DocuNet review. For the latter, confirm publication separately. Check the returned version and destination. If the request times out or remains in processing, check the destination and refresh the saved record before trying again.
6. Choose **New revision** to update an existing publication. Existing working copies keep their original schema, terms and version. Choose **Use as template** to start a separate draft with a new code.

## Forms for completion

Use Details to specify who completes the form, where it should be returned, instructions and any confidentiality marking. These appear on both copies. Do not place personal information or staff notes in reusable headings. The return destination is a printed instruction. Access and publication continue to follow the selected document type.

The web views and A4 PDFs use numbered sections, a three-part information panel and grouped fields. Blank forms and layout previews have fillable PDF fields. Signing areas are for manual completion. Edits in a downloaded PDF remain local to that file. Booking members submit assigned forms through Travel documents. Issued records are read-only.

## Visibility and release order

1. A successful website build on a pull request or on main does not establish that the Wix controllers were published. Check the Wix publishing step separately.
2. After staff authorization, Document Creator opens even if the document list is unavailable. A missing creator response leaves the policy register accessible. Retry after checking the controller and backend version. On older Wix versions, saving new heading and answer-space details is blocked to prevent data loss.
3. For a Wix site current through #274, synchronize the eight runtime files from #275 and the revised staffAuth.js using the combined package. For a site already running #275, synchronize just staffAuth.js, documentCreator.js, documentExecution.js, documentFiller.js and documentPdf.js in src/backend/SKANDI_CORE. Keep the existing receivers. The builder compiles Success Factors, Policy Control, Staff Document Control and Document Filler.
4. In an isolated site, use an authorized session to open Document Creator. Check a policy-only user and a denied session independently. Create a form with a private field group, switch to the member copy, and check the PDF and the member view before publication.

## Integration and isolated verification

- Policy authoring permission is required. DocuNet publications also require DocuNet Administration. Operational templates require document management permission. No grant is added by this release.
- Private authoring rows use inactive document_templates records scoped to the staff ID and SKANDI_CREATOR_V1. Their source is separate from the active DocuNet revisions and document_definitions. Source saves and publication check the stored revision before accepting changes.
- The approved forms service validates field grants, unique labels, data types and choices. Existing system mappings cannot be replaced. The member view checks booking ownership and exposes only permitted fields. Template copies containing booking facts require a manager because booking carts have no station restriction.
- No schema migration, new receiver or permission change is included.
- Run the inventory, Node test suite and website builder. In an isolated environment, check a private draft from two sessions, a stale save, a changed definition, a failed upload, a new DocuNet revision, an assigned member form and an issued copy. Verify that another member cannot open the copy. A successful build alone does not verify Wix, provider validation or delivery.

## Manual outline and selectable controlled letterhead (2026-12-16)

- Manuals, handbooks and operating procedures can enable **Generate Table of Contents** in Sections. Add a subsection below any heading, indent/outdent an entire heading group or reorder sibling groups. Automatic numbering supports 12 levels and up to the existing 150 sections. The editor retains imported heading depth. The PDF contents uses calculated page numbers and links to the actual heading destinations; the HTML preview shows the outline without invented page numbers.
- In Details, choose the approved brand (Travels, Group, ALTEA, RIA INTRA, EOS ALTEA, Collection, Club, The Store or VOY), footer layout (standard, Group affiliation or minimal), contact block, recipient, classification, case reference and footer text. Brand images come from master-page assets in the browser and from the approved public-asset storage catalogue on the PDF server. There are no IATA/station badges. The footer uses entered and approved company details only. The sample address, registration numbers, IATA codes and statutory guarantee statements are not copied into company records.
- The first page combines the retained navy band, selected logo, right-aligned office details and a two-column recipient/document-control panel. Continuation pages keep the navy band, letterhead and page-numbered footer. Agreements retain form headings, instructions, typed fields and manual signature boxes. Branding is saved with the source design and pinned in new published agreement definitions. Previously published PDFs/issued records are not rewritten.
- Existing drafts without branding can be upgraded on the next save. The LIST capability flag prevents newer authoring controls from silently saving against a pre-upgrade backend.
- The existing PDF renderer now requires `svg-to-pdfkit@0.1.8` in addition to PDFKit. The package is pinned in the repository package manifest and lockfile. The server reads only approved asset paths; embedded PNG/JPEG artwork is allowed, and external SVG resources are not resolved. Image objects are reused across pages. Missing/unsupported logos and oversized letterhead text cause explicit errors instead of substituting a different logo.
- No schema, permissions, bridge, receiver, master-page controller or published data changes are included.

### Wix runtime installation

For a site already current through #276, install the pinned `svg-to-pdfkit@0.1.8` dependency in Wix/Velo (or use the repository package manifest and lockfile with the existing Git integration). Synchronize these two complete backend files together:
- `src/backend/SKANDI_CORE/documentCreator.js` → Wix Backend / SKANDI_CORE / documentCreator.js
- `src/backend/SKANDI_CORE/documentPdf.js` → Wix Backend / SKANDI_CORE / documentPdf.js

The existing universal receiver remains in `#policyControlEmbed`; the builder also rebuilds the staff Document Control and public Document Filler embeds which use the shared form sheet. Do not replace their receiver or page controller. Publish the synchronized Wix backend only with the usual explicit approval. Test one long manual (multiple contents pages and nested headings) and one agreement per relevant brand, including the generated PDF, staff copy, footer, page numbering and manual signature boxes. Existing issued documents must remain unchanged. Real asset rendering and live Wix verification remain required before production release.

## Policies — shared corporate layout (2026-12-16)

The Policy Control preview, public policy reader and authenticated internal policy reader now reuse the same controlled letterhead component as manuals and agreements. The legal register remains the source of brand, title, owner, effective date, version, category and scope. The existing brand selector supports SKANDI TRAVELS and ALTEA; the database enforces those two choices. The policy footer is derived from the brand and owner, and the audience/classification is derived from policy scope. No extra legal-entity details, IATA/station pills, private routing values or invented legal information are printed. No database migration is required.

The same PDF service generates A4 policy documents with a navy band, approved logo, document-control panel, hierarchical headings, linked contents and numbered footers. The saved summary, introduction and legacy flat policy body remain supported. Existing PDF files remain available until an authorized staff member uses Generate PDF on the saved policy; the original file and revision history are retained by the existing verified upload process. Regenerate and inspect each existing published policy after deployment. Do not bulk rewrite policy records or change their publication state.

For Wix already current through #277, synchronize only `src/backend/SKANDI_CORE/documentPdf.js`. The existing universal receivers for Policy Control, public Policies and internal Policies remain installed; the builder compiles the shared browser companions. The existing pinned SVG renderer dependency from #277 remains necessary. Review on-screen and PDF output in both scopes, including the public acknowledgement flow, on desktop and mobile. No page controller, schema, authorization or published data change is included.

## Rich sections and actual A4 preview (2026-12-16)

The Document Creator Sections/Terms editor supports bold, italic, underline, strikethrough, headings, paragraphs, lists, links, editable tables, added table rows/columns and locally imported JPG/PNG/WebP images. Image width is selectable at 25/50/75/100 percent of the text area. Policies retain their existing rich editing and gain the same table and image tools. Plain-text legacy sections remain valid; new creator sections store sanitized bodyHtml alongside their plain-text search/fallback body. Published definition snapshots pin both. The public/internal policy and staff/member document readers display the supported markup.

Images are compressed in the browser to bounded embedded JPEG data, not uploaded to public media storage. A single encoded image is limited to 100 KB; the existing creator document size cap of 350 KB and the PDF input/output caps still apply. The policy rich section limit is 200 KB. Large photographs may lose detail; external legacy image URLs must be reimported locally for PDF output. PDF tables support header rows, pagination, column spans and repeated headers; merged rows and nested objects are rejected with an explicit error rather than silently flattened. The supported markup is allowlisted on both client and server; scripts, event handlers, arbitrary styles and nonapproved image formats are excluded.

Use **Actual A4 preview** to render the current draft through the same server renderer as publication/issuance. It does not save, upload, approve or publish. The PDF.js viewer displays each actual page, page count, dimensions, fit-page and 100/150/200% CSS print scale, and a download of the exact preview bytes. A physical screen's pixel density can differ from CSS print scale. If the CDN viewer fails, download the PDF. The responsive quick view is intentionally labeled as an approximation. Policy website preview remains available separately. Existing published PDFs and signed records remain untouched.

### Runtime synchronization

For a site current through PR #278, synchronize the complete backend files:
- `src/backend/SKANDI_CORE/documentRich.js` (new)
- `src/backend/SKANDI_CORE/documentPdf.js`
- `src/backend/SKANDI_CORE/documentCreator.js`
- `src/backend/SKANDI_CORE/policyControl.js`

The root manifest explicitly declares `htmlparser2@8.0.2` (already present in the lockfile as a transitive dependency). Install it in the Wix site dependencies together with the existing PDF dependencies. The existing Policy Control bridge uses CREATOR_REQUEST/RESULT for both new non-writing preview operations, so no controller or receiver change is required. The build includes the new browser companion and shared reader CSS/JS. No Supabase migration or permissions change is needed. Full CI, true PDF rendering with production logos and browser/Wix visual verification are release checks; do not claim that a successful source build proves live operation.

## Document design and language editions · 2026-12-16

This update replaces the earlier navigation path, A4-only description and requirement to regenerate a stored file before a reader can see the new policy design. Historical release notes above describe earlier versions.

### Authoring and review

- In Design, choose a grouped form, sections, a letter, or a confidential record where available. The record style adds identification and a confidentiality marking. Existing access controls still determine who can see the document. Set a section to a numbered heading, plain heading, paragraph or page break. Check the actual PDF before publication.
- Use the approved brand and verified issuer. The navy band (#022E64) remains on every generated page, including continuation pages. Sweden uses A4 with issuer, registered office and organisation number. The US uses Letter with issuer, office and contact. General A4 avoids inventing a local entity. Existing records keep their approved metadata. Select the intended legal issuer before releasing a local document.
- Languages offers English, Swedish, Norwegian, Danish and Finnish on one version. Enter and review translations of text, section titles, field labels, choices and instructions. Field identity, permissions, data bindings and layout stay shared. The approved copy chosen on assignment is pinned to the instance. Manuals enter DocuNet as one reviewed PDF with all editions.
- The policy editor stores its edition information in the existing revisioned sections. Public and staff readers render the selected approved version when opened. Browsing falls back to the original. No batch write or silent replacement of archives, signed records or acknowledgements occurs. Existing external links to archived files keep their old bytes. The separate Generate PDF command remains available for a controlled archive refresh.

### Consumers and release

- Deploy the changed Wix runtime as a set after merging and building the source. Keep the current receiver, page IDs and master settings. The staff-home route from #280 and the rich PDF dependencies from #279 must be present. No new database table, permission, trigger or dependency is installed by this change.
- Publish the reviewed C01 confirmation and C02 invoice in Document Creator. Until configured, empty catalogue entries keep the existing operational documents. Reservations selects their approved content alongside itinerary and financial facts. Finance Control previews an existing customer invoice from C02 and checks its saved version. Provider-owned tickets, orders and financial postings retain their established sources.
- Checkout stores the site preference on the cart. An explicit missing language blocks automatic document delivery. A cart without a language uses the original. Automatic C01 requires customer-visible booking sources, no signature or approval requirement, and a booking reference. A restricted confirmation requires a matching issued member copy. A blocked send does not cancel the booking or initiate an automatic retry.
- Map the existing confirmed-booking automation button to `documentCenterUrl`. Allow `documentLanguage`, `documentTitle` and `documentVersion` alongside the existing payload. Verify the trigger mapping and delivery in an isolated test before activation. Automatic PDFs are byte-checked private copies with a one-hour signed link. Booking Documents can renew the link after ownership verification. Issued member copies require sign-in. The receipt retains a hash or controlled ID, never the signed link.
- In Uniform Control link the published internal policy ID and version explicitly. Uniform Center checks the saved fingerprint when reading and acknowledging. Older regulations stay in place until linked. When revising a linked policy, review and update the link.
- The templates localize the approved document copy. Automated translations, translated supplier data, full email-body translation and reissuance of historical records are outside this change.

## Document Creator workspace · 2026-12-16

This entry supersedes the earlier start screen and five-field booking menu. Keep the language, brand, permissions and approval setup above. The library combines authorized policies with the signed-in author's designs. Each result shows its destination. **Needs attention** includes policies awaiting review, published policies due for review, documents staged in DocuNet and publication states that need checking. Select the row to open the existing workflow.

### Editing and reuse

1. Start with a document type or expand **More templates**. Select a heading, paragraph, document title or field label on the page to edit it. Use **Properties** on phones to reach the selected block. The outline scrolls horizontally on narrow screens.
2. Move sibling headings and their children together by dragging or using the arrows. The order is shared across translations. Duplicate copies one block. Use **From another document** to copy compatible content from one of your own designs in the same original language and audience. Check new labels and translations. **Reuse a saved design** copies page style, issuer and branding separately from content, workflow, distribution and identity. Confirm the issuer before release.
3. Save a private draft once to enable autosave. Undo and redo apply to this editing session. A failed or conflicting save pauses autosave and keeps the editor open. Preserve your edits before refreshing. Saving does not stage or publish. Published and staged copies open read-only. Policies continue to use their own register and save controls.
4. Select **Actual PDF preview** to check pagination. The continuous editing canvas does not calculate page breaks. Use **Review** to find missing information. Publishing a revised template affects future documents.

### Booking fields and conditions

- On unsigned booking templates choose **Insert data field** for approved booking, payment status, first flight, accommodation, transfer or rental facts. Sources are read-only and visible to members. Data availability depends on the saved record. The first flight and room describe only the first segment and room. Finance previews use the saved invoice. Keep itinerary-specific inputs optional on shared C02 templates.
- Under **Sections**, set **Show this section** to a presence, absence or case-insensitive equality test. Booking total also supports strict upper and lower comparisons in the booking currency. Each section uses one rule shared by all languages. Omit the rule to show the section every time. Conditions control relevance. Keep confidential notes in staff-only fields.
- **Test booking** renders the selected language with manually supplied examples. Test both sides of a rule. Blank required fields may prevent actual delivery. The marked PDF preview reads no customer record, stores no example values and triggers no issuance, approval, upload or email. Ordinary layout previews show every section.
- The server validates sources and conditions before publication. Staff creation with a source or rule requires document management access. C01, C02 and Document Control select the applicable language and filter the copy before rendering or pinning. Published versions, other editions and prior instances remain intact.

### Release from the current editions build

After review and merge, verify the main website build and synchronize `documentEditions.js`, `documentCreator.js`, `documentControl.js` and `bookingDocuments.js` in `src/backend/SKANDI_CORE/` together. No new dependencies, database changes, receiver replacement, route or page-code changes. Older backends retain the basic menu until updated.

In staging, check a policy link, an edited form label, an unsaved conflict, a language change and a multi-page PDF. Exercise a C01 booking with and without hotel data and a C02 invoice against the site's saved data shapes. Check the actual cart projections, the manager boundary, the selected language and missing required values before enabling any automated delivery. No live change accompanies this release.

## Translation Center · 2026-12-16

### Authoring and review

Open **RIAINTRA Home → Connected systems → Document Creator**. In a design choose **Translation Center**. In a policy, expand the language and letterhead panel. Choose the original in the editor. Choose any other language in the center to add an edition or review its text.

- Compare headings, paragraphs, form instructions, field groups, labels and choice lists. Keep choices in their original order. Filter by **Needs review** or **Outdated** to see which parts need attention. An edit to a translated value requires review of that value. A source edit marks the corresponding item in each previously approved language as outdated.
- **Terminology and translation memory** offers exact matches from SKANDI terms and approved wording. You may also select one of your accessible published designs of the same type, audience and language pair. Bulk fill skips nonempty values. No external service receives document text. Authors review all suggestions.
- **Preview PDF** renders the selected edition. **Apply to draft** returns edits to the existing editor. Save the draft or wait for its confirmed autosave. **Approve & save draft** saves all edits and records approval for the selected language alone. An authorized author can perform this review. Publishing, staging and approval of an issued document remain separate actions.
- A held language stays in the private creator design for the next revision. It is excluded from Document Control, issued copies and the DocuNet PDF. A booking requesting an unavailable language still fails closed. Check all intended booking languages before releasing.
- Policies share their current policy record and have no private hold. **Approve on policy save** queues approval. Choose **Apply to policy** and save the policy. A later wording change invalidates the pending approval. Draft policies can store unfinished editions. Saving an active or published policy may change what readers see immediately, so all its translations must be reviewed.

### Deployment from the workspace release

After the main builder completes, keep the existing route, universal receiver, shared configuration and web methods. Install `src/backend/SKANDI_CORE/documentTranslations.js`, update `documentCreator.js` and `policyControl.js` there, and update `src/pages/Policy Control.ec9p4.js` together in Wix. The current UI uses the new editor only when the corresponding bootstrap or LIST advertises `translationCenter`.

The existing private design payload and policy sections store the review evidence. The server derives it from the normalized source and target, the current staff session and a revision-checked save. Public readers, released templates and issued documents receive no review records. No database migration, provider changes or bulk republication are required. Previously released editions serve as a baseline when revised without inventing approval dates or reviewers. Existing draft translations require explicit approval. A previously staged manual retains its existing verified file.

In an isolated test, approve two languages independently, edit a paragraph, check the affected rows and confirm that publication blocks until review. Check a held language against a matching booking request, then open the next revision. Test policy preview, save conflicts and publication separately. Confirm the navy band and selected language on every preview page.

## Approval and version history · 2026-12-16

### Reusable versions and issued copies

**Review → Request independent review** locks the saved version and routes it to one staff ID. Existing direct release is available until an author chooses independent review for that design. Later revisions inherit the requirement. This supersedes the earlier direct publication instructions for those versions. Language approval remains a separate prerequisite for each included translation. Held editions are private and excluded from the reviewer's view.

**Require approval for each issued copy** continues to control individual copies. A template approval never satisfies that requirement or creates a signature. For example, a C01 template can receive independent review while still generating confirmations automatically if its issuance settings permit this. Existing booking and approval safeguards still apply.

1. Save the draft, check **Review**, and enter the reviewer's staff ID, an optional due date and a comment. The reviewer must be a different active staff member with Policy Control access, the applicable destination grant and a recorded department. The department must match the author's current department unless a system administrator routes the review. A department or job title alone cannot confer access.
2. The reviewer opens **Assigned to me**, checks the saved PDF and **Version history**, then adds a comment, requests changes with a reason, or approves. Only the current assignment grants access to someone else's private submission. Returning or approving ends that access. The authorized policy register retains its shared access model.
3. The author can recall a submitted or approved draft for editing. Changes require a new review. Publishing stays separate. Stage a manual, handbook, SOP or blank PDF in DocuNet after approval. DocuNet still owns the revision, audience, effective date, access checks and acknowledgement receipts.
4. Publish explicitly or use **Schedule publication** after independent approval. Select a future UTC date on or after the effective date. DocuNet materials must already be staged. **Cancel schedule** returns to the approved state. **Needs attention** and **Assigned to me** give in-app reminders. No email or external notifications are sent.
5. **New revision** preserves the existing distribution and checks the destination version. Earlier private versions stay linked by server-owned IDs. Legacy history is linked only where the previous receipt can be identified unambiguously. The history view compares the saved design with an earlier released version, highlights content and setting changes and records review decisions. The list is bounded to 500 released candidates per author and code. Edits between private saves are not separate published versions.

Expiry stops new template use at the start of the selected UTC day. **Withdraw version** applies only to the current destination version. For Document Control it closes the template to new copies without altering pinned documents. For DocuNet it archives the current document through DocuNet Administration. **Archive draft** closes an unused private draft without affecting a published version. Reviewer comments, release history and private language review records are excluded from customer content.

### Controlled policies

Use **Review and history** in a saved, inactive Draft policy with an effective date. The last saving author can request independent review. The comparison uses verified snapshots of that same policy from its existing revision register. Publication and archiving continue through the existing policy service. A policy opted into independent review is locked while published. To revise such a policy, archive it first, which removes reader access, then save as Draft and resubmit. Existing published policies are left in place. The previous direct-edit behavior continues for policies outside independent review.

### Runtime and checks

This release builds on #284. Install the matched backend modules, page controller and `src/backend/jobs.config` together. The new internal `documentWorkflow.js` has no public web methods. The staff profile lookup resolves the current assignment and grants without creating a session. The existing RIAINTRA receiver and message types stay in place. No new database table, permission grant, dependency or data migration is needed.

Wix checks up to 20 scheduled designs at minute 07 and 20 policies at minute 12 each hour. Only explicitly scheduled versions qualify. The jobs recheck grants, review fingerprints, dates and destination revision locks. A failed release must be inspected before retry. If an interruption leaves a source in Processing, verify the destination before taking further action. Review the Wix job log for errors. Reconcile unrelated jobs in a newer Wix configuration before installing this version.

In isolation, test two authorized staff accounts, a stale tab, an invalid department, a returned revision, an approved language change, a cancelled schedule, a revoked staff grant, a scheduled manual and policy, and a previous member copy after withdrawal. Verify jobs, registry projections and staff assignments in a non-production Wix environment before scheduling real releases.

## 2026-12-16 · Page layout and document references

Open **RIAINTRA Home → Connected systems → Document Creator**. The new header replaces the full routing panel in older examples. The 2026-12-24 update below moves the document ID, version and date to the footer. If the addressee is blank, the entire recipient area disappears. Booking ownership, required booking fields and signature rules are unchanged. Each language edition ends with one measured **Document control** block after its body and answer fields. The approved band, logo and repeated footer stay separate.

### Editing

- Choose **Design → Body font size**. Standard retains the existing type scale. Select 9–16 pt to set the body across all editions. The policy editor offers the same choice under **Letterhead and languages**. Small identifying text and page numbers stay compact.
- Type on the canvas or in Properties. The same editable content flows into A4 or US Letter sheets. Previous and Next move between pages. Browsers supporting wrapped columns stack pages vertically. Other browsers move horizontally. Zoom changes the display scale only. Use **Actual PDF preview** to confirm printed breaks. Browser and PDF font metrics may differ.
- In a policy, **Website preview** shows the responsive reader. Select **Page layout** for the paginated view.
- Place the cursor or select text, then choose **Reference → This document**. Renaming or moving a section preserves its destination. Link text remains editable independently. Conditional booking sections cannot be link targets. Update or unlink a missing destination before release.
- **Reference → Published documents** offers active published policies. Staff copies can also list assigned DocuNet publications and internal policies. Public policies and booking templates get the public list. The normal **Link** command still accepts an HTTPS address. The picker never inserts a signed PDF URL or a private instance.

### Integration and checks

The existing `CREATOR_REQUEST` bridge uses `LIST.layoutTools` and `REFERENCES`. Reader URLs use the canonical site map and configured site origin. The DocuNet controller passes only a document ID to the viewer. The viewer resolves the assigned current revision and requests access through the ordinary authenticated flow. The recipient needs independent access. If a publication is withdrawn or the recipient lacks access, the viewer does not substitute a different document.

Point size is optional in `issuerDetails` and policy letterhead JSON. Stable public section anchors are independent of private review identifiers. PDF destinations include the language to keep jumps within the same edition. No schema change, data rewrite, new receiver or scheduled job is required. Existing archived, signed or issued PDF files are unchanged.

Before release, check an empty recipient, a long recipient, a multi-page form, a table, a translated manual with a contents page and an internal policy. Change the body size, switch paper sizes and remove text to verify the page count contracts. Follow a section reference after an outline move. In DocuNet, verify both assigned and unavailable targets with authorized test accounts. Compare the PDF against the canvas, including the final control, page numbers and the navy band on continuation pages.

## 2026-12-24 · Letterhead template v2 (proposed)

The shared layout follows the supplied `skandi-letterhead-and-footer-template-v2.pdf` with a blank navy band (#022E64, 31 pt). The document brand appears on the left. The issuer, office and contact appear on the right over a pale rule with a teal accent. Use the values from the document. The example address and registration details in the reference are not defaults.

The PDF and paged editor repeat the letterhead on continuation sheets. The recipient appears once per language edition. The footer retains document identifiers, copy information and page numbering. Standard member-brand layouts show the Group Member artwork. Minimal footers retain their simplified presentation. The closing document control section remains in the body.

Verify A4 and US Letter, public and internal policies, filled and blank forms, and C01/C02 HTML output. Check that the booking edition adds no second bar. Rebuild the affected embeds with the matching backend before release. Existing stored PDFs, signatures and document records are unchanged.
