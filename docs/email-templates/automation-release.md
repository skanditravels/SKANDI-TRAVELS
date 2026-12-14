# SKANDI automated email connections

14 December 2026 UTC · Kit 1.0 · Internal engineering review · No new sending profiles enabled

The live Wix builder is authoritative for active triggers, recipients and native sections. The source of truth for backend behavior is SKANDI_CORE. This release adds localized copy and privately dispatched events to that existing system. It does not publish the site, create a table, grant access or authorize an employment action.

## December 14 setup

The owner confirmed both email footers and the no-reply address on December 14, 2026. This update supersedes the earlier single-reviewer and English-only instructions. It covers email presentation and routing only. Registration and tax records are outside its scope.

| Approved market | Legal name | Postal address |
| --- | --- | --- |
| US | SKANDI GROUP Inc. | 450 Lexington Avenue, New York, NY 10017, United States |
| SE | SKANDI GROUP Aktiebolag | Biblioteksgatan 11, 111 46 Stockholm, Sweden |

Use `noreply@skanditravels.com` and its verified site sender profile. Match each route to the owner-approved sending entity. Never derive the entity from language, residence, browser location or currency. Both languages can serve either market. Keep a mixed-market event off until its authoritative owner is available. Existing dual-entity template layouts display each company directly above its own address. The new actions use only the selected market's name and address.

For each new service or points event, use the verified Wix member’s saved active language. Public Careers takes the site language selected when submitting an application or requesting a code. Missing preferences default to English. Unrecognized preferences, conflicting records and missing matching actions stop delivery. Staff alerts stay in US English. A language or contact change must never bypass a prior claim.

## Prepare a message

From the repository root with Node 24, use the committed catalog as follows.

```sh
npm run check
node installer/prepare-email-action.mjs SUPPORT_CASE_CREATED CUSTOMER en-US > /tmp/case-action.json
node installer/prepare-email-action.mjs SUPPORT_CASE_CREATED CUSTOMER sv-SE > /tmp/case-action-sv.json
node installer/prepare-email-action.mjs HIRING_APPLICATION EMPLOYEE en-US > /tmp/manager-action.json
node --test tests/automation-email-events.test.mjs tests/automation-control-workspace.test.mjs tests/booking-guest.test.mjs
```

Each export above produces editor content, schema, recipient settings, disabled delivery defaults and the two approved footer options. No trigger identifier, recipient data, topic or registration is supplied. Use only the action and content in Wix's mapping request. The other package messages export only content and required fields. Never import a package body over a native order, identity or financial component. Provider elements, permissions, conditions and links may be lost.

The compiler reads the localized variant only for an explicit package locale or a new package-only definition. Existing defaults remain available. The catalog has 140 workflow keys and 532 variants. External copy covers five languages. Availability of copy does not establish a site's enabled markets. The external release languages are en-US and sv-SE. Staff copy is en-US. No implicit language fallback is used when an explicit locale is supplied.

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
| HIRING_APPLICATION | Same application | One private generic alert per current manager at SK01. No candidate name, reference, attachments or position. No change to SuccessFactors permissions |
| RECRUITING_ACCESS | Current pending, matching, unexpired applicant challenge | Requesting applicant only. Critical, no subscription topic or code in subject |
| CLUB_POINTS_UPDATE | Posted TRAVEL_EARN ledger entry | Matching member with active enrollment and a rechecked Wix balance |

The original booking confirmation path remains separate. Guest actions now use SITE_MAP.support. Booking requests need an authoritative pending request transition, language selection, classification and routing. Do not derive requests from checkouts, payment intents or confirmed bookings. Leave the two booking-request drafts and the inactive points expiry, tier change and create-password sources off. Existing hire processing, cart recovery, other native automations and all unverified personnel decisions remain separate. A compiled message cannot initiate an event.

### Manager notices

This temporary audience uses effective manager access at dispatch. SKANDI_CORE rechecks active employment, authorization, portal access, current company, role and preset, plus the approved Wix account and linked corporate contact. It never uses job titles, a manually maintained list or an owner fallback. A separate claim per application and contact prevents duplication during replay. A recipient losing access must not receive the notice. Only authorized reviewers should act in SuccessFactors. The candidate receives a separate message.

## Enable one authorized route

1. The business owner identifies one valid market, language, approved entity and postal address, sender, topic and intended audience. These profiles cover one market per workflow. For bilingual traffic prepare two independently verified actions under one workflow. Keep mixed-market traffic off. Obtain separate approval for the receiving action, testing and activation. Confirm the deployed backend, table constraints and Wix permissions in the intended environment.
2. Create a disabled custom trigger in the designated Wix site. Use the exported overrideSchema and a single direct triggered-emails action. Confirm Wix registered an independent custom trigger ID for each language in the builder. A valid preview and a VALID status alone cannot establish that. Never copy or invent a trigger ID. Use the provider mapping generator and review each stored field. No other action, split, delay or alternate recipient is supported. An applicant action routes to the single event email. A member or staff action uses the contactId path. Transactional actions require an approved notification topic. Critical access has none. Keep event details out of provider activity logs where possible and verify protection of authentication data before enabling applicant access.
3. Re-read the exact stored draft revision including OVERRIDE_SCHEMA. Compare trigger registration, recipient, sender, topic, action mapping, field types and each link. Validate the draft. Use synthetic previews with omitted optional fields and narrow screens. In particular, check the portal links and any native unsubscribe controls. With explicit approval publish only that action. Keep the backend profile disabled during review.
4. Retrieve the stored email content from the published revision, inspect it against the source and run `node installer/prepare-email-action.mjs SUPPORT_CASE_CREATED CUSTOMER en-US --readback /private/content.json` with the applicable key and locale. This prints the SHA-256 of returned MJML after checking subject, preheader and variable names. Inspect visual differences manually before accepting this hash. Never use a preview HTML hash or publish a private payload.
5. In Wix Secrets Manager, an authorized operator can configure one private JSON value named `SKANDI_EMAIL_<WORKFLOW>`. For bilingual release, store `ready`, `singleMarketApproved`, `market` and `locales` at the root. In `locales`, use the exact language codes `en-US` and `sv-SE` as keys. Each entry starts with its own disabled `deliveryDefaults`. Add the verified route fields and the exact legal name and address for the root market. Leave both root and per-language switches off until authorized. A single matching locale can still use a flat profile with the same checks. Never put real configuration in source, the browser or a ticket. Setting ready to true enables dispatch after the backend is deployed. Never enable it to test a production address without explicit authorization.

| Fields | Required values |
| --- | --- |
| siteId, workflow, revision | Exact site ID, uppercase workflow key and published revision as a decimal string |
| automationId, actionId, senderDetailsId, senderEmail | Verified IDs and exact no-reply sender in EMAIL_PLATFORM |
| topicId | Approved transactional topic ID. Omit for critical access |
| contentHash | Lowercase SHA-256 of the reviewed stored MJML |
| market, locale, greeting | Two-letter uppercase market, exact enabled locale and approved plain-text greeting |
| legalName, postalAddress | Approved plain text for that entity and market |
| recipientMode, companyCode | ACTIVE_MANAGERS and SK01 for HIRING_APPLICATION only |
| singleMarketApproved, ready | JSON booleans, both true only after approval and route verification |

## Acceptance and rollback

- Validate each language, including Swedish with a US footer and English with a Swedish footer. Check the exact Wix response shape, read permissions, notification-topic behavior, sender and links for each deployment. Confirm that customer_notifications.notification_id and career_mailbox_messages.message_key enforce unique claims and that private markers do not appear in customer or applicant views. No schema migration is included.
- Verify the happy path with an explicitly authorized noncustomer test identity, then repeat with wrong owner, stale state, duplicate delivery, private note and revoked access. A successful trigger API response means only TRIGGER_ACCEPTED. Check the provider run, inbox and links separately. No live sends are part of the repository test suite.
- Missing profiles skip dispatch. A changed revision, contact, sender, topic, content hash or schema blocks it. The backend reserves a deterministic event key before dispatch. REQUIRES_REVIEW, ACCEPTED_AUDIT_UNCONFIRMED and a stale DISPATCHING claim require reconciliation against provider history. Never clear a claim and retry blindly. No code, CV, support text or payment details belong in these records.
- To stop new dispatches, set ready to false in the authorized configuration. Preserve claims. Review outstanding events before changing a route. Restore only verified provider revisions with intact schemas and safe subjects. Never roll staff sign-in back to a subject containing a code. Do not restore plaintext applicant codes. Any approved site rollback uses the normal protected pull request process.

## CLUB points expiry — V4 Nordic charter (proposed release)

The private backend entry point is `SKANDI_CORE/automationEmailEvents.js → skandiClubExpiryHandler({payload})`. `clubExpiryData.js` reads the Wix Loyalty next-expiry amount/date, current balance, active program, member/contact identity and consent; it does not write points. The current English-only release is disabled until the actual native trigger and two receiving actions are reviewed. Never reactivate the old native email unchanged.

- Router: native Wix Loyalty points-expiry reminder, 30-day window; map the verified trigger contact identity to `payload.contactId`. Run Velo Code selects the above export. No subsequent Send an email step. Do not pass an outgoing `eventId`.
- Service: independent custom trigger and exactly one direct email action, `BUSINESS_TRANSACTIONAL`, verified points-expiry notification topic, recipient Trigger contact / `contactId`.
- Marketing: separate custom trigger and one direct email action, `PROMOTIONAL`, verified marketing topic and native suppression controls. Requires both profile marketing consent and current Wix SUBSCRIBED status. Missing consent or an unavailable marketing route selects the service route before a claim is reserved; no fallback after an attempted send.
- Use the V4 charter kit's SERVICE and MARKETING ACTION JSON/MJML, not the HTML previews. Both schemas require string `contactId` (UUID/contact), `eventId`, `greeting`, `expiring`, `ends`, `actionUrl`, `supportUrl`, `privacyUrl`, `legalName`, `postalAddress`, `clubPoints`, `remainingPoints`, `daysUntilExpiry`, `statementDate`. Marketing additionally requires `membershipTier`, `memberSince`, `rewardSuggestion`.
- Exact service subject/preheader: Your SKANDI Points are approaching their expiry date / Review the points affected, their validity date and your current balance.
- Exact marketing subject/preheader: Make the most of your SKANDI Points / Your upcoming expiry, points statement and available Club reward options.
- Secrets Manager profiles: `SKANDI_EMAIL_CLUB_EXPIRY_SERVICE` and `SKANDI_EMAIL_CLUB_EXPIRY_MARKETING`. Follow the single-market release shape above, with each actual action's IDs, revision, topic and SHA-256 of the reviewed **stored MJML**; use the V4 kit readback helper. Keep ready and singleMarketApproved false until the approved sender, recipient, market, schema and current provider revision are verified. This is not a mixed-market routing implementation. Do not infer the owner from language. Unsupported saved languages are blocked; missing preferences follow the existing English default.
- Both variants share one private claim keyed by site, member and exact provider expiration timestamp. Fresh state is checked after claim reservation. A stale or ambiguous claim stays reserved for reconciliation. No duplicate notification, new ledger, table, public endpoint, scheduled job, receiver or permission change. Confirm the existing unique claim constraint and live provider suppression before activating.
- Run `node --test tests/club-expiry.test.mjs tests/automation-email-events.test.mjs` plus the normal repository checks. Mock tests do not verify native Wix trigger shape or delivery. No activation or live test is implied by this source change. Rollback: disable both profiles and the router; preserve claims and reconcile provider history.
