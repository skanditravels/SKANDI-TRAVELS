# Controlled documents · Phase 1

14 December 2026 · Source and acceptance notes · Baseline `9c41e8c`

This release covers customer document access, form inputs and private library files. It does not publish pages, populate definitions, merge registries or change database grants. The current Wix directory lists Customer Document Center at `/travel-info/docu-sign` (jtp4b) and Document Filler at `/travel-info/documen-filler` (hz1s8). Both remain outside the generated page set. The directory confirms neither the installed component code nor its version.

## Ownership and transitions

- The existing member-only web methods resolve the signed-in Wix customer on the server. An assigned cart requires that member. An unassigned cart may match the verified login email. Ambiguous references fail closed. Either saved cart identifier can link an instance.
- The customer list returns summary fields only. The active definition must allow secure customer instances, and the instance must be current. A web caller cannot request the internal record or grant access by supplying its own identity or an access code.
- A draft, required form or form waiting for data can be saved or submitted. Submission moves the instance to READY. Staff issuance needs READY and no pending approval or signature. Acknowledgement needs a current ISSUED or SENT snapshot with no unresolved approval or signature. It records receipt only.
- Every customer write needs `expectedVersion` and `expectedUpdatedAt` from the loaded instance. The page controller supplies these for both viewer and filler messages. Any independent web-method caller must also supply them. The controller forwards the template version for edit validation when present.
- Conditional writes match the current document, booking, code, status, version, modification time, sign-off flags, issuance, delivery and replacement state. A zero-row update requires a reload. This protects the instance row. Definition and cart checks occur before that write, without a cross-table transaction.
- Staff issuance derives its actor from the staff session. Transport Compliance permission alone no longer grants Staff Document Control. Existing manager and Document Control permissions remain in place. Department and organization scoping still need their separate governance review.

## Form configuration

Keep a form read-only until its owner reviews its definition. Existing data mappings provide values. They cannot authorize editing. Define `field_schema` using a properties object or an array of descriptors with `name` or `id`. An example for review follows.

```json
{
  "properties": {
    "bookingReference": { "type": "string", "customerVisible": true, "readOnly": true },
    "arrivalDate": { "type": "string", "format": "date", "customerEditable": true },
    "requests": { "type": "string", "maxLength": 500, "customerEditable": true }
  },
  "required": ["arrivalDate"]
}
```

Grant customer editing only with `customerEditable: true`. Grant display of other fields explicitly with `customerVisible: true`. Mapped fields remain locked. Internal, hidden and write-only fields stay out of customer responses. Issued views use the issued snapshot. Supported input types are string, text, date, integer, number and boolean. The validator supports required fields, enum, length and range limits. It does not implement arbitrary JSON Schema. Review unsupported constraints before enabling a form. No sample configuration is installed by this release.

## File access

The shared library admits active public assets from the established public buckets. Private previews require the original staff uploader, current library write access, a recognized library source and system, and compatible active usage evidence. The maximum link lifetime is ten minutes. A matching file with different visibility cannot be substituted for an upload.

Use DocuNet for controlled materials and the ALTEA workspace for reservation records. Domain files and unowned private entries are excluded from general library access, including searches and duplicate results. Registering a usage does not confer file access. No storage objects are moved.

## Wix and acceptance

Apply the four backend files and the Document Filler page controller together after review. Keep the existing component IDs and receivers. The retained Document Center rendering changes are source-only until route integration. Do not install the historical HTML or the pending filler source.

1. Compare the installed code with the approved revision and preserve any newer Wix edits. Confirm the existing customer session, staff authentication, Supabase and error modules resolve.
2. In a controlled test environment, use two customer accounts and separate bookings. Check that the owner sees the expected summary and cannot act on an unrelated booking. Confirm another member cannot use a matching contact email.
3. With a reviewed test definition, save a draft, reload, submit and issue. Open the same revision in two tabs. Confirm the second write requires a reload. Confirm locked fields survive and only the issued snapshot is displayed for acknowledgement.
4. Verify public search, private preview by the original uploader and denied private access with unrelated staff. Verify existing DocuNet and ALTEA workflows independently.
5. Check the customer bridge with both supported message sources on desktop and mobile. The complete customer editor and canonical document routes remain later work. Record the Wix revision and authenticated results before marking this live.

Regression coverage lives in `tests/document-access.test.mjs` and `tests/private-asset-access.test.mjs`. Run the repository inventory, complete Node test suite and public build gate. These checks use local fixtures and do not certify production access.
