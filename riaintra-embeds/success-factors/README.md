# success-factors

## INFO / LOG · 2027-01-02 · Recruiting readiness

Recruiting managers can open Administration → Integrations from Needs attention and run 19 checks. The report compares the two latest results. Older formats require a fresh run. The backend keeps full employee UUIDs when preparing onboarding and checking evidence. The current #staffHrEmbed receiver and controller remain unchanged. See docs/recruiting/hiring-release.md for scope and rollout.

## INFO / LOG · 2027-01-02 · Recruiting and hiring

The active `/riaintra/home/success-factors` page retains `#staffHrEmbed`. Recruiting now has a work queue, requisition review, interview feedback, independent pay approval and role-specific onboarding. The current review and release workflow supersedes the earlier direct publish and offer issue actions. Historical source snapshots below remain for reference. See [release and staging checks](../../docs/recruiting/hiring-release.md). No live activation is implied.

## INFO / LOG · 2026-12-30 · Employee Central

The active Success Factors page uses the existing #staffHrEmbed component and master page navigation at `/riaintra/home/success-factors`. Home, Spotlight, My Work, directory search, reporting lines, team activity, Admin Center and six Recruiting groups use the authenticated portal. The new EC_REQUEST and EC_RESULT messages carry a request ID. Approvals and workflow records require the reviewed staging change in `supabase/staging/employee_central.sql`. Keep the current receiver.

Existing employees use Submit job change. The server validates the job, base, manager and independent approval before the scheduled transaction can change an assignment. Ordinary profile edits remain separate. Payroll, DocuNet, MyRoster and Recruiting retain their existing responsibilities. See [release notes](../../docs/releases/employee-central.md) for deployment order and limitations. This entry supersedes older homepage, immediate reassignment and routing instructions below.

## INFO / LOG · 2026-12-25 · DC-07 Employee File

Employee File uses the existing portal app list for **Handbooks and forms** in DocuNet and **Agreement templates** in Document Control. Only granted apps appear. Navigation uses the existing master page bridge. Employee records, recruitment and signature workflows do not change.

## INFO / LOG · 2026-12-16 · Document Creator

The authorized policies application now appears as Document Creator and remains searchable by Policy Control. Earlier session responses with the old label are recognized. The existing app ID, favorites, routes, staff grants and the separate Document Control application are unchanged.

## INFO / LOG · 2026-12-15 · Operational documents

Review packet replaces the unavailable staff execution link. Staff can review assigned document statuses and matching candidate decisions without receiving signature files or execution tokens. The Applicant Portal retains signing authority. Offer review requires HR management access. Completed packets stay closed and a resend request has no delivery guarantee.

Keep the existing Wix component and receiver. See [Phase 6 release notes](../../docs/releases/operational-documents-phase-6.md).

## 2026-11-11 — Mobile workspace presentation

The active source triplet adds responsive workspace, offer-editor and labeled HR record layouts, plus shortcuts to the existing My Work, Applications and My Profile routes. A delayed bootstrap now offers a retry; a subsequent valid response can still load the workspace. Identity, authorization, data ownership and message contracts are unchanged. Authenticated Wix staff verification remains required.


## Reference documents

- [HTML_REF/riaintra/Success Factors.md](references/riaintra-success-factors-md/README.md)


## INFO / LOG

- 2026-12-14 — Draft PR #253 adds controlled recruiting offers, private attachment review, six required onboarding gates, idempotent plan preparation and staff-access release checks. No live deployment. [Release and acceptance](../../docs/recruiting/lifecycle-release.md). Historical references below are retained for provenance.

- 2026-12-01 — The verified `SUPER_ADMIN` assignment projects system administrator access for the RIAINTRA and ALTEA application catalogs and their service entry checks, even when the active preset omits the administrator flag. Wix page roles and application availability are verified separately.

- 2026-11-13 — The canonical staff application projection includes Automation Control for its existing system-administrator boundary, the document and help workspaces and the other verified internal routes. ALTEA applications appear in the Launchpad. Finance service actions now enforce role-derived access. No role presets were changed. Wix session and legacy page availability remain unverified.

- 2026-11-10 — Prepared employee deployment details, date validation, explicit ownership of onboarding tasks for a linked hire, and evidence references for document verification. Required pre-access tasks still need Recruiting review before Wix staff access is granted; no access is granted by assigning a task. Source tests only; Wix publication is pending.

- 2026-11-06 — Success Factors derives the visible application catalog, quick actions and favorite validation from the same staff session projection, with application routes owned by ALTEA Launchpad excluded. The Launchpad itself remains an authorized gateway. Policy Control now opens its registered route.
- 2026-11-06 — Master Page is the sole source of chrome, navigation and wordmarks. Removed the page controller's competing partial Master configuration. Tool tiles use the approved raster RIAINTRA mark with the tool name. The shared shell supplies mobile navigation and input sizing.
- Source verification matched embed requests to the controller or Master and checked the facade imports. Runtime verification still requires an authorized Wix staff session. The Recruiting mailbox dispatch and reply-sync actions require a configured provider. Candidate document execution remains in the Careers flow.

- 2026-11-07 — HR can complete a hired candidate’s onboarding after all applicable tasks are complete. The existing Wix work member receives the staff role and the role mapped to the effective SuccessFactors access assignment. See [Wix staff role setup](../../docs/wix-staff-role-onboarding.md).

- 2026-11-09 — Recruiting can prepare the supplied New York offer letter for a candidate, preview it, print it or download the completed HTML. An optional prepared offer is saved with the hire. After the candidate is successfully marked hired, the backend submits a custom Wix Automation trigger. A failed or unconfirmed automation is reported separately and can be manually retried by authorized HR after reviewing Wix history. The event is accepted asynchronously and does not itself prove delivery of an email or document. Source and controlled tests only; Wix publication, trigger setup and a live end-to-end test remain required.

## Hire automation setup

Create an automation in the site's Wix dashboard with the **Velo code trigger**. Use the example below in **Set Payload Data Structure**, and copy the trigger ID generated by Wix. In Wix Secrets Manager, set `SKANDI_HR_HIRE_AUTOMATION_TRIGGER_ID` to that ID. Select and configure the desired automation action, then activate it. `@wix/automations` and `@wix/essentials` are already declared in the root package. The backend-only `backend/SKANDI_CORE/hireAutomation.js` invokes the trigger after the existing Recruiting and HR authorization checks and successful hire; it is not a public web method.

```json
{
  "eventType": "CANDIDATE_HIRED",
  "eventId": "hire:f13df58c-f374-4fd1-a4b8-00b4fd3415a7:1794232800000",
  "occurredAt": "2026-11-09T14:00:00.000Z",
  "candidateId": "f13df58c-f374-4fd1-a4b8-00b4fd3415a7",
  "applicantId": "CAND-EXAMPLE",
  "firstName": "Alex",
  "lastName": "Example",
  "candidateEmail": "alex@example.test",
  "staffId": "AE1234",
  "corporateEmail": "alex.example@skanditravels.com",
  "positionId": "JOB-EXAMPLE",
  "jobTitle": "Travel Advisor",
  "department": "Guest Services",
  "workLocation": "New York, NY",
  "employmentType": "Full-time",
  "offerPrepared": true,
  "offerDate": "2026-11-09",
  "legalEmployer": "Example Employer LLC",
  "operatingBrand": "SKANDI Travels",
  "reportsTo": "Travel Manager",
  "startDate": "2026-12-07",
  "schedule": "Monday to Friday, 40 hours per week",
  "travel": "None",
  "responsibilities": "Assist travelers with their trips.",
  "basePay": "$28.00 per hour",
  "payDay": "Weekly, each Friday",
  "classification": "Nonexempt",
  "additionalPay": "None",
  "benefits": "Benefits and paid time off under the applicable policy.",
  "acceptanceDeadline": "2026-11-20",
  "hrContactName": "People and Culture",
  "hrContactEmail": "hr@example.test",
  "hrContactPhone": "+1 212 555 0100",
  "signerName": "Taylor Example",
  "signerTitle": "People and Culture Manager",
  "contactId": "c74534c5-49b1-40fd-8034-f27e4b384c1e"
}
```

The example contains fictional data. `contactId` is sent only when the linked employee has a verified Wix contact UUID; a Wix member ID is not substituted. Mark `contactId` in the trigger builder if an action requires a Wix contact, and handle hires without one. If no offer was prepared, `offerPrepared` is false and offer-specific strings are empty. The payload contains structured fields, not the completed HTML or a signed document; configure the chosen automation action accordingly. Offer details are visible only to HR managers and are not sent to diagnostic events.

A confirmed trigger is not retried automatically. If Wix does not confirm an attempt, check the automation history before using **Retry hire automation** on the candidate profile: a timeout may occur after Wix accepted the event. The same `eventId` is retained for the retry; configure downstream actions to deduplicate by that ID where supported. No Wix Automation, secret, database schema or live site is changed by this repository update.

## SuccessFactors workspace update — 2026-11-09

- Employment assignment uses the existing organization catalog in country, base, department, position and manager order. A base or department change clears dependent selections; assignment and authorization remain subject to the existing server-side rules.
- Existing employee saves submit changed fields only. Drafts survive tab switches and background updates, and personal email is projected consistently in employee and self-service views. Identity document last-four values and dates are validated without replacing legacy full document values.
- The employee directory and recruiting bootstrap are staggered after sign-in. Repeated bootstrap responses preserve the current workspace; background updates do not replace an edited form. Action failures are shown beside their originating control.
- Address suggestions use Mapbox Geocoding v6 through a staff-authorized backend method. Configure the backend secret `SKANDI_MAPBOX_ADDRESS_TOKEN` with a valid Mapbox token; suggestions may still be entered manually. The API request uses permanent geocoding because a selected address can be stored. The Mapbox account must support permanent geocoding, including any applicable billing requirements and charges. This repository change alone does not verify the account, API response or live Wix deployment.
- Media Control's existing presentation catalog registers `riaintra-welcome` and `riaintra-team` for `/riaintra/home/success-factors`. Upload the approved images and publish each slot in Media Control. These are presentation assets only; employee and organization data remain in their established systems. The existing universal receiver remains in use.
- `tests/success-factors-workspace.test.mjs` exercises the compiled page's assignment, drafts, refresh, identity, image, address and error contracts. Live authenticated verification is still required after publishing.


- 2026-11-09 — The phone workspace uses a compact welcome with expandable organization details. The last allowlisted non-sensitive workspace view is stored under a hashed employee-specific browser key only after authenticated bootstrap; explicit links and server authorization take precedence. HR pages, employee records and drafts are not stored as these preferences.


## INFO / LOG · 2026-12-16
The general staff dashboard moved to RIAINTRA Home. SuccessFactors is now Employee Central and HR self-service. Existing HR modules, employee data, roles and `#staffHrEmbed` remain in place. See [route migration](../../docs/releases/riaintra-staff-home.md).
