# Recruiting and hiring release · 2 January 2027

This is the source and staging plan for the SKANDI implementation. A GitHub build does not activate Wix, create a provider account or apply SQL.

## Source and rollout

1. Review the roles and current active records before enabling the new flow. Keep staff records, existing applications, issued documents and access grants in place. Do not link people by name alone. The profile migration links prior applications only after mailbox verification.
2. In an approved staging database, run `psql -X -v ON_ERROR_STOP=1 -f supabase/staging/recruiting_release.sql` against an isolated copy of the SKANDI base schema. The entry point uses the canonical [candidate identity and offer script](candidate-profiles-deployment.sql), [Employee Central script](../../supabase/staging/employee_central.sql) and [rollback-only test](../../supabase/staging/recruiting_smoke.sql). The two DDL transactions commit independently. A failure stops further steps. Resolve duplicate pending codes or submission keys before continuing. Inspect the candidate profile, work queue, assignment function, offer issue and receipt functions and private upload bucket. Never make the bucket public. Use the approved migration process separately for production.
3. After merge, check the builder report for both pages. Retain the existing universal receivers, master page and site map. Use the reviewed revision of the two controllers, three changed backend modules, two new modules and the merged job schedule listed below. Release the frontend and backend together during a controlled window. An older controller cannot service the new responses. The prior December route in the lifecycle draft is superseded.
4. In Wix, verify the configuration below using staging recipients. No secrets belong in source. A successful *Test integrations* reports presence and read access. It cannot prove trigger delivery, membership, custom SQL execution or authorization of a particular hire.
5. For rollback, suspend new postings and the new reminder job, restore the prior matched controllers, runtime and compiled sources, and preserve the additive data. Do not drop tables, remove access grants or automatically replay unconfirmed messages. Reconcile any in-flight offers with HR.

| Page | Component | Wix controller |
| --- | --- | --- |
| /about/careers | #careersEmbed | src/pages/Work at SKANDI.dyodg.js |
| /riaintra/home/success-factors | #staffHrEmbed | src/pages/Success Factors.sh6tw.js |

Install `careers.js`, `careers.web.js`, `orgStructure.js`, `recruitingWorkflow.js` and `recruitingNotices.js` under `src/backend/SKANDI_CORE/`. Keep the existing `orgStructure.web.js` role boundary. In `src/backend/jobs.config` merge the hourly `runRecruitingSchedule` entry with any newer schedules. Do not replace unrelated schedules. Page sources, styles and the shared language dictionary use the normal GitHub builder. No generated HTML or new receiver is required.

## Wix release dependencies

| Configuration | Verification |
| --- | --- |
| SKANDI_EMAIL_RECRUITING_ACCESS | Verify one mailbox receives the six-digit code. The public response intentionally does not reveal registration or delivery status. |
| SKANDI_EMAIL_RECRUITING_APPLICATION_RECEIVED | Test the recorded application receipt. |
| SKANDI_EMAIL_HIRING_APPLICATION | Check a separate generic manager notice for each authorized reviewer. |
| SKANDI_HR_HIRE_AUTOMATION_TRIGGER_ID | Use the published custom hire trigger ID from the existing Success Factors hire automation. Confirm the contact link separately. |
| SKANDI_WIX_STAFF_ROLE_IDS | Map SKANDI_STAFF and each supported access code to distinct, approved Wix role UUIDs. Review the current preset before granting. |
| SKANDI_HR_RECRUITING_NOTICE_TRIGGER_ID | New private custom trigger for applicant messages. Use the ID of the published, tested automation. |

For the first three, follow the [email release contract](../email-templates/automation-release.md). They require approved workflow configurations, sender, market, content, language, topic where applicable and published revisions. A bare trigger ID cannot substitute for this configuration.

For the new trigger, define six string fields named `eventId`, `eventType`, `language`, `candidateEmail`, `subject` and `body`. Route exactly one transactional notification to `candidateEmail`. Use the approved sender, fixed Careers portal link, subject and plain-text body. Keep staff, notes, ratings, access codes, compensation and attachments out of this trigger. Supported events are INTERVIEW, CANCELLED, REMINDER, REJECTED, OFFER and DEADLINE. The messages use Swedish or English fallback. The mailbox reserves the message key before dispatch. A reminder is due in the 24 hours before an interview or 48 hours before an offer expires. An invitation is not a provider calendar reservation. Applicants can download an ICS file and request another time. Check Wix history for dispatching or unconfirmed events. Do not manually resend until reconciled.

## HR acceptance run

- Use two distinct authorized reviewers and fictional data. A recruiter submits a vacancy against a current base, role and manager. The other HR manager reviews the frozen terms, returns it with a reason or approves the saved revision. Publication and deadline are evaluated on listing and submission. Closing day runs through 23:59:59 UTC. A scheduled vacancy becomes visible on a fresh request. Closing a vacancy stops applications. To change approved terms, close, edit and resubmit.
- Test blank New, duplicate as draft, translated title/description with English fallback, no open jobs, and Retry when the list is unavailable. Apply with a verified mailbox and test CV. The talent pool lists only applicants who opted in.
- Schedule an interview. Check local time, calendar entry, confirmation, rescheduling, feedback, and that the applicant sees no panel or scorecard. Check rejection, reminders and the restricted notification history.
- Submit a New York offer or reviewed local terms. The local editor can import the plain text of a published agreement accessible through Document Creator. Resolve placeholders and check the exact applicant, pay and dates. An independent HR manager issues the reviewed snapshot. A signature and acknowledgement in the authenticated portal are required for linked applications. A declined offer releases its opening. An accepted offer reserves it. A manual, unlinked hire requires an HR approval reference.
- Confirm the staff identifier, private account link, planned mailbox, effective Employee Central assignment and manager. Review payroll in its own workspace. Record the handover reference in onboarding. Recruiting does not create a pay run, order uniforms or provision a corporate mailbox. Required tasks retain evidence and team responsibility. Use *Prepare onboarding plan* only after checking an older hire’s identity and employment state. Retrying preparation preserves completed checks.
- Confirm incomplete evidence, incorrect manager or access preset, conflicting identity, unavailable delivery configuration and a stale approval never produce a false success. Approve access only after all checks. Repeat the completion step and confirm no second grant. Capture delivery confirmations and provider results separately.

## Verification

The repository suite includes `tests/recruiting-journey.test.mjs`, `tests/recruiting-studio.test.mjs`, `tests/careers-page.test.mjs` and the existing employee, email, hiring and access tests. The journey test uses isolated provider and persistence adapters. The staging smoke test exercises PostgreSQL transactions with rollback. Neither replaces an authenticated Wix run.
