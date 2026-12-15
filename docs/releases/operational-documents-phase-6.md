# Operational documents · Phase 6

This release covers item 07 in the document audit. The existing applications retain ownership of their records. It introduces no second registry, database migration, new route or permission grant.

## What staff can do

| Application | Workflow | Boundary |
| --- | --- | --- |
| ALTEA Reservations | Open Ticketing & Documents, choose a stored confirmation or service voucher and record an email request for the booking’s lead customer. The five latest requests appear under the register. | The booking, component, revision and linked asset must match. The PNR event records intent only. No email is sent and no delivery status changes. |
| Finance Control | Review revision, signature and approval indicators in Legal & Agreements. Open the matching record in Document Control. | A recorded indicator requires the linked evidence ID and document ID to match. Pending, unlinked, inconsistent and unavailable evidence are distinguished. Access to Finance does not grant access to document details. |
| SuccessFactors | Open Recruiting → Documents → Review packet. Compare document verification with the applicant’s recorded decision. | The staff view requires the selected candidate, current packet and recruiting permissions. HR manages employment offers. Applicants sign through the existing portal. A completed packet cannot be reopened by requesting a resend. |
| Payroll | Open My Payslips to retrieve a PDF summary of a finalized run. | Only calculated lines from the signed-in employee’s own finalized, sent or closed runs with a finalization date qualify. Rates, other employees and draft results stay outside the self-service PDF. This is a SKANDI run summary. It does not establish payment or replace a statutory provider document. |
| Uniform Control and Uniform Center | Save a versioned policy and have staff acknowledge the displayed text. Returning staff see the receipt for the exact content. | Changed content requires a new version. Only an active, effective policy is available to employees. An administrator-supplied HTTPS PDF is an external link. Without one, the backend renders the saved text with the existing PDF renderer. |

## Deployment

Use the active triplets and companion order in the website register. README entries beside those sources supersede migrated HTML_REF notes. The site map remains the sole route authority. Preserve all universal receivers.

After the main build, publish the eight changed backend files and five page controllers together in Wix, on top of the previous document releases. The private PDF actions depend on the Phase 5 documentPdf module and its existing packages. No live sign-off, storage writes or delivery tests are part of the automated build.

## Verification

Run `node scripts/build-skandi-app.mjs --inventory`, `node --test tests/*.test.mjs` and `node scripts/build-skandi-app.mjs --fail-on-public`. The service tests use synthetic rows and simulated provider calls.

For authorized acceptance in Wix, use separate test accounts and non-production records.

1. Try a different booking, a voided document, a mismatched asset and another recipient. Confirm only a valid request creates a history entry and the document status stays unchanged.
2. Return a signed agreement for correction. Verify the previous signature no longer satisfies the current revision. Confirm a restricted reviewer cannot open an out-of-station record.
3. Try another candidate’s packet and a completed resend. Verify that only HR can review an offer and that an applicant’s signed decision appears against the intended document.
4. Compare an open run with a finalized run. Download the owner’s copy, then repeat with another employee. Verify the figures against Payroll and check that no other employee’s data appears.
5. Open regulations on two devices. Publish a new version in the test environment. A stale acknowledgement must fail. Confirm the new text, acknowledge it and refresh. Verify the receipt stays tied to that staff account.

The existing provider tables use separate reads and writes. A request is evidence of the observed revision at request time. A future dispatch process must recheck authority and current status before sending. Verify externally linked Uniform PDF content whenever the regulations change.
