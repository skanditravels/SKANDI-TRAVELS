# Recruiting lifecycle release — 2026-12-14

Status: development / draft PR #253. Not a live deployment. Base: 90c1f1b92ce01a681cf5f438ca72bb5b3a6c06bf.

## Canonical source and ownership
- /about/careers: skandi-embeds/careers source, Work at SKANDI.dyodg.js and SKANDI_CORE/careers.js + careers.web.js.
- /riaintra/success-factors: riaintra-embeds/success-factors source, Success Factors.sh6tw.js and SKANDI_CORE/orgStructure.js + orgStructure.web.js.
- Existing agent_users, org assignments, staff authentication, hire automation and role grant controls remain authoritative for staff identity. Candidate identity is independent of Wix customer membership; it is not staff authorization. Payroll, roster and corporate mailbox providers are not replaced by Recruiting.
- No receiver, route, master page or live data changes. Existing HTML_REF code snapshots are historical; do not use them to overwrite these active source changes.

## Changes
Verified candidate profile before application; email-bound sessions; multiple applications per profile; locked one-time-code consumption; private CV and requested document upload; UUID/business-reference compatibility; scoped packets and expiring direct links; staff-authorized temporary downloads; explicit posting publication; immutable approved offer issue and transactional acceptance/decline; new self-service hires require a recorded acceptance; employee conversion preserves candidate reference and selected profile details; six idempotent HR-owned onboarding gates and effective assignment checks before role release. For existing hires, prepare the onboarding plan from the selected candidate.

The required gates are identity, employment agreement/right-to-work, applicable role/jurisdiction requirements, effective organization assignment, verified work identity/mailbox, and HR release. Evidence references are mandatory. HR must complete the applicable actual checks, not merely mark a checklist. Role and provider selection remain authorized human decisions.

## Deployment sequence (do not run against production until reviewed)
1. Review the PR diff against current main and run the complete repository test/build workflow. Review migration in staging against actual schema, indexes, constraints and grants. Back up the relevant data; check for duplicate active OTP rows before adding the index.
2. Review and apply candidate-profiles-deployment.sql through the approved Supabase migration process. This is staged SQL, not an applied or CLI-generated migration. New RPCs must only be executable by service_role. Do not grant anon/authenticated table access. Validate RPC behavior, concurrency and negative authorization tests on staging.
3. Verify private Wix automation setup using docs/email-templates/automation-release.md, including the applicant code, receipt and position-specific reviewer events. Do not enable sending profiles until correct recipient and trigger delivery are demonstrated. Check corporate identity/mailbox service, Wix member approval, role mapping and staff verification delivery.
4. Coordinate publication of the tested backend, page controllers and generated embeds; do not independently publish the frontend against an old backend. Existing receivers do not need replacement solely for these source changes. Wix publication remains a separate authorized release.
5. Execute the complete acceptance scenario with synthetic candidate and vacancy: publish, first-time email verification, profile, CV, submission, HR review, interview, requested document upload and verification, offer issue/sign/decline, eligible hire, effective assignment, all six evidence gates, staff role grant and RIAINTRA sign-in. Repeat with another candidate, wrong/expired token, duplicate submission, concurrent OTP attempts, missing acceptance, missing evidence, unauthorized HR, wrong staff assignment, and provider failure. Verify no candidate can see another candidate's files. Confirm mobile and desktop and audit records.
6. For the existing hired record, review the existing employee link, assign an approved effective organization role, prepare required onboarding tasks and review evidence before release. Legacy unscoped packets are not silently exposed: reissue explicitly scoped documents through HR. Legacy sessions must sign in again. Direct links with no verified expiry are disabled.
7. If a rollout fails, revert the runtime together to the last approved version while preserving new candidate records and audit history; do not drop tables or overwrite accepted offer records. Reconcile provider actions separately.

## Open acceptance / functionality
No live SQL, applicant emails, Wix roles, mailbox provisioning or publication performed by this branch. External mailbox dispatch/replies and meeting invitations remain dependent on a configured provider; full interview response/rescheduling, offer withdrawal/reissue, automatic approved jurisdiction/role-specific forms and payroll/roster/training provisioning are not certified. The existing offer workflow intentionally does not overwrite signed terms. HR selects the actual applicable legal requirements and approved offer text. Company email provisioning must be validated with the actual workspace provider. No fabricated delivery or staff activation.

## Test evidence
Focused source-level mock: 13 identity, ownership, scope and authorization checks passed; hash and timing primitives substituted in the mock. Committed Node regression uses real crypto. Changed JavaScript parsed after stripping module imports/exports; this does not substitute for the Wix build, Node test suite, PostgreSQL execution or live browser test. The full repository workflow and deployment acceptance are required before merge/publication.
