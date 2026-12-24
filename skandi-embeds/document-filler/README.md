# Document Filler

## INFO / LOG · 2026-12-24 · DC-04 booking rows

The existing member sheet displays read-only tables from the assigned copy. It does not query orders, accept table edits or replace the rows when a booking changes. The usual member and document status checks still apply. See [DC-04](../../docs/releases/document-creator.md#dc-04-booking-tables).

## INFO / LOG · 2026-12-24 · DC-03 form layout

The shared sheet renders approved content blocks and places answers by field key and section anchor. Only the positions of member-visible fields cross the member boundary. A printed checklist or signature line has no editable value. Save, submit, signing and download permissions remain with the existing member controller and backend.

## INFO / LOG · 2026-12-16 · Document Creator language editions

The authorized member projection uses the assigned language, document layout and translated labels. Staff-only answer fields remain excluded. See [release notes](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-16 · Member form layout

The creator, staff drawer and member view share skandi-form-sheet.js and skandi-form-sheet.css. Only the group labels and widths of permitted fields reach the member, with the form heading and instructions. A new signature offer covers the saved heading. Legacy layouts remain supported. A failed access check clears the sheet and answers.

## INFO / LOG · 2026-12-16 · Booking member copies

Document Filler shows the instructions saved with the assigned form. Member consent includes those instructions. Staff-only answers stay out of the member view and issued PDF. Creator confirmations and invoices appear after issue. Assigned forms can still collect answers and signatures earlier. The existing component and message contract are unchanged.

See [authoring and release checks](../../docs/releases/document-creator.md).

## INFO / LOG · 2026-12-15 · Document acceptance

A direct link without a booking now offers My trips. A link with a booking but no form returns to Travel documents. Reload remains available for recoverable errors. Clearing an inaccessible form also removes its title, number, answers, signer and in-memory download. The form supplies a light background inside the common receiver. See [verification and rollout](../../docs/releases/document-acceptance-phase-8.md).

## INFO / LOG · 2026-12-15 · Document execution

Document Filler presents a pending signature to the booking member and requires a typed name and explicit consent to the displayed answers. Issued managed forms offer a customer-only PDF. The browser hashes the downloaded bytes for a separate receipt. Viewing, printing and acknowledging remain distinct. Keep `#documentViewerHtml` and the current receiver.

See [Phase 5 deployment and checks](../../docs/releases/document-execution-phase-5.md).

## INFO / LOG · 2026-12-14 · Registered page

The standalone page at `/travel-info/documen-filler` (hz1s8, existing spelling) uses `#documentViewerHtml`, child `SKANDI_DOCUMENT_FILLER` and parent `SKANDI_WIX_PARENT`. The controller also accepts `SKANDI_DOCUMENT_VIEWER`. The page uses the server projection, typed draft and submit actions, frozen issued answers, receipt acknowledgement and a return link to the same booking.

Current sources are `skandi-document-filler.{html,css,js}` in this directory. Registration in `src/public/siteMap.js` supersedes the unregistered status below. Keep the universal receiver if installed. See [Phase 2](../../docs/releases/document-lifecycle-phase-2.md).

## Historical unregistered notes

## INFO / LOG · 2026-12-14 · Document access

The Wix directory lists `/travel-info/documen-filler` with its original spelling. The page controller still uses `#documentViewerHtml` and now binds writes to the displayed version. Only explicitly approved fields are editable. The placeholder triplet remains outside the build. See [Phase 1 and acceptance checks](../../docs/releases/document-access-phase-1.md).

## Historical controller notes

Existing controller: src/pages/Document Viewer.hz1s8.js.

Canonical route and HTML component mapping are unverified. These source slots cannot be compiled or installed until their route and integration are verified in the existing canonical registry. Preserve the installed Wix implementation.
# 2026-11-03: Wix page name synchronization

The published Wix UI identifies page `hz1s8` as `Document Filler`. Its existing controller is now `src/pages/Document Filler.hz1s8.js`; the controller body was preserved. This does not establish a route or resolve registration.
