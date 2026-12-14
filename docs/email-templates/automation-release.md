# SKANDI automated email connections

14 December 2026 UTC · Kit 1.0 · Internal engineering review · No new sending profiles enabled

The live Wix builder is authoritative for active triggers, recipients and native sections. The source of truth for backend behavior is SKANDI_CORE. This release adds localized copy and privately dispatched events to that existing system. It does not publish the site, create a table, grant access or authorize an employment action.

## Prepare a message

From the repository root with Node 24, use the committed catalog as follows.

```sh
npm run check
node installer/prepare-email-action.mjs SUPPORT_CASE_CREATED CUSTOMER en-US > /tmp/case-action.json
node installer/prepare-email-action.mjs HIRING_APPLICATION EMPLOYEE en-US > /tmp/reviewer-action.json
node --test tests/automation-email-events.test.mjs tests/automation-control-workspace.test.mjs tests/booking-guest.test.mjs
```

The first two exports produce editor content and the expected schema and recipient settings for one private action each. They do not include a real address, a trigger identifier, a sender, a topic or a live registration. The other package messages export only content and required fields. Never import a package body over a native order, identity or financial component. Provider elements, permissions, conditions and links may be lost.

The compiler reads the localized variant only for an explicit package locale or a new package-only definition. Existing defaults remain available. The catalog has 140 workflow keys and 532 variants. External copy covers five languages. Availability of copy does not establish a site's enabled markets. Use en-US on this installation until another event-specific configuration is approved. Staff copy is en-US. No implicit language fallback is used when an explicit locale is supplied.

The Wix validator requires a UUID format for the contactId mapping. The exporter includes that constraint, a field title and a synthetic example for each trigger property. Keep examples inside the schema. Do not use them as event defaults. For Generate Action Input Mapping, extract content from the exported action and supply it alongside action at the request root. Add a verified sender and the correct topic to the action first. Confirm the topic label in the Wix editor. The expiry reminder topic is unsuitable for travel points credits.

The source copy is generated. To reproduce it, extract the original SKANDI Email Kit 1.0 on a trusted machine and run `node installer/import-email-kit.mjs /path/to/SKANDI-Email-Kit --check`. The importer pins the manifest fingerprint and checks each contributing file. Omitting `--check` regenerates the resource. Review changes before updating a pinned manifest.

## Event and recipient contract

| Workflow | Persisted event | Recipient and limit |
| --- | --- | --- |
| SUPPORT_CASE_CREATED | New open case and initial public customer message | Approved member matching the case and login email |
| SUPPORT_AGENT_REPLY | Public agent reply to the open case | Same verified customer, no transcript |
| SUPPORT_CASE_UPDATED | Fresh status change | Same verified customer, no internal notes |
| SUPPORT_CASE_CLOSED | First transition to solved or closed | Same verified customer, skip solved to closed |
| SUPPORT_REOPENED | Return from solved or closed | Same verified customer |
| RECRUITING_APPLICATION_RECEIVED | Recorded application in APPLIED state | Applicant for this position only |
| HIRING_APPLICATION | Same application | One designated active reviewer with current portal access and recruiting permissions for a listed position |
| RECRUITING_ACCESS | Current pending, matching, unexpired applicant challenge | Requesting applicant only. Critical, no subscription topic or code in subject |
| CLUB_POINTS_UPDATE | Posted TRAVEL_EARN ledger entry | Matching member with active enrollment and a rechecked Wix balance |

The original booking confirmation path remains separate. Guest actions now use SITE_MAP.support. Booking requests need an authoritative pending request transition, language selection, classification and routing. Do not derive requests from checkouts, payment intents or confirmed bookings. Leave the two booking-request drafts and the inactive points expiry, tier change and create-password sources off. Existing hire processing, cart recovery, other native automations and all unverified personnel decisions remain separate. A compiled message cannot initiate an event.

## Enable one authorized route

1. The business owner identifies one valid market, language, approved entity and postal address, sender, topic and intended audience. These profiles cover one market per workflow. Keep them off for mixed-market or mixed-language traffic. Obtain separate approval for the receiving action, testing and activation. Confirm the deployed backend, table constraints and Wix permissions in the intended environment.
2. Create a disabled custom trigger in the designated Wix site. Use the exported overrideSchema and a single direct triggered-emails action. Use the provider mapping generator and review each stored field. No other action, split, delay or alternate recipient is supported. An applicant action routes to the single event email. A member or staff action uses the contactId path. Transactional actions require an approved notification topic. Critical access has none. Keep event details out of provider activity logs where possible and verify protection of authentication data before enabling applicant access.
3. Re-read the exact stored draft revision including OVERRIDE_SCHEMA. Compare trigger registration, recipient, sender, topic, action mapping, field types and each link. Validate the draft. Use synthetic previews with omitted optional fields and narrow screens. In particular, check the portal links and any native unsubscribe controls. With explicit approval publish only that action. Keep the backend profile disabled during review.
4. Retrieve the stored email content from the published revision, inspect it against the source and run `node installer/prepare-email-action.mjs SUPPORT_CASE_CREATED CUSTOMER en-US --readback /private/content.json` with the applicable key and locale. This prints the SHA-256 of returned MJML after checking subject, preheader and variable names. Inspect visual differences manually before accepting this hash. Never use a preview HTML hash or publish a private payload.
5. In Wix Secrets Manager, an authorized operator can configure one private JSON value named `SKANDI_EMAIL_<WORKFLOW>`. Required fields are listed below. Never put real configuration in source, the browser or a ticket. Setting ready to true enables dispatch after the backend is deployed. Never enable it to test a production address without explicit authorization.

| Fields | Required values |
| --- | --- |
| siteId, workflow, revision | Exact site ID, uppercase workflow key and published revision as a decimal string |
| automationId, actionId, senderDetailsId | Actual verified Wix identifiers |
| topicId | Approved transactional topic ID. Omit for critical access |
| contentHash | Lowercase SHA-256 of the reviewed stored MJML |
| market, locale, greeting | Two-letter uppercase market, exact enabled locale and approved plain-text greeting |
| legalName, postalAddress | Approved plain text for that entity and market |
| reviewerId, positionIds | Internal reviewer agent UUID and an explicit array of permitted position IDs for HIRING_APPLICATION only |
| singleMarketApproved, ready | JSON booleans, both true only after approval and route verification |

## Acceptance and rollback

- Check the exact Wix response shape, read permissions, notification-topic behavior, sender and links for each deployment. Confirm that customer_notifications.notification_id and career_mailbox_messages.message_key enforce unique claims and that private markers do not appear in customer or applicant views. No schema migration is included.
- Verify the happy path with an explicitly authorized noncustomer test identity, then repeat with wrong owner, stale state, duplicate delivery, private note and revoked access. A successful trigger API response means only TRIGGER_ACCEPTED. Check the provider run, inbox and links separately. No live sends are part of the repository test suite.
- Missing profiles skip dispatch. A changed revision, contact, sender, topic, content hash or schema blocks it. The backend reserves a deterministic event key before dispatch. REQUIRES_REVIEW, ACCEPTED_AUDIT_UNCONFIRMED and a stale DISPATCHING claim require reconciliation against provider history. Never clear a claim and retry blindly. No code, CV, support text or payment details belong in these records.
- To stop new dispatches, set ready to false in the authorized configuration. Preserve claims. Review outstanding events before changing a route. Restore only verified provider revisions with intact schemas and safe subjects. Never roll staff sign-in back to a subject containing a code. Do not restore plaintext applicant codes. Any approved site rollback uses the normal protected pull request process.
