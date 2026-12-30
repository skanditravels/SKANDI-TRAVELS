# Success Factors release · 30 December 2026

## Scope

The active page remains `/riaintra/home/success-factors`, with `#staffHrEmbed` and the existing master page, builder and receiver. RIAINTRA Home and Start remain separate. The page uses SKANDI services. No SAP tenant, SAP product license or new payroll integration is assumed.

| Area | Behavior and owner |
| --- | --- |
| Employee Central | Local navigation, saved application shortcuts, action and people search, Spotlight, directory, direct reports, job history and scheduled projections. Date boundaries use UTC. |
| My Work | Needs Attention, personal requests, open and closed lists, activity, revision checks, CSV and published DocuNet references. The server determines available actions. All open work is included and closed history is capped at the latest 300 in the query scope. |
| People management | Goals, reviews, development and learning support assignment, progress, submission, return and verification. Feedback is visible to sender and recipient. Only HR management can nominate successors or submit compensation or offboarding proposals. |
| HR requests | Benefits, compensation and offboarding require independent approval and a separate fulfillment record. Payroll remains responsible for pay. An approved offboarding case requires the existing archive operation before fulfillment. |
| Recruiting | Six groups retain the underlying recruiting tools. Offers open the selected candidate. System-required onboarding checks link to Recruiting and cannot be completed or dismissed through a general task action. |
| Time and documents | MyRoster owns destination eligibility, hours, balances and leave requests. DocuNet owns document visibility and revisions. Attachments are published revision references. |
| Organization and analytics | Reporting relationships come from effective assignments. Open requisitions come from Recruiting. HR can drill into base counts and export totals. Certifications come from the existing register. |

## Deployment

1. Review and run `supabase/staging/employee_central.sql` on an isolated copy first. It creates a service-only work table and transaction function. Check existing organization constraints, service permissions and the RLS boundary. The SQL regression in `supabase/tests/employee_central.test.sql` uses fictional rows and rolls back. Use a disposable fixture with the organization table structure. Do not run test inserts in production.
2. Obtain approval for the database change and Wix deployment independently of Git review. Until the database is ready, new workflow storage is unavailable. The UI reports failures and does not fabricate workflow records.
3. Release the Wix server modules, scheduled job and controller together with the compiled page. Keep unrelated jobs in `src/backend/jobs.config`. No new route, HTML component, receiver, credentials or app permissions are required.
4. In authenticated Wix staging, test an employee, direct manager, recruiter, read-only HR user, HR submitter and independent reviewer. Verify both narrow and desktop layouts, time and document eligibility, denial of out-of-scope requests, application navigation and the six onboarding checks. Test assignment activation on disposable staff with no external integrations. Compare the previous assignment, current access, new effective date and audit event before authorizing production.

## Transfer behavior

An initial same-day assignment uses the existing provisioning service. Job changes are proposals. Reviewers can approve, decline, return, delegate or escalate. The subject and submitter cannot approve their own transfer. A returned justification can be revised. Withdraw and submit again to change structured job details or dates.

The hourly job runs at minute 03 UTC and processes up to 100 due changes. It rechecks both HR grants and the approved catalog snapshot. A single PostgreSQL transaction closes the previous assignment, creates the new one, updates the employee projection and writes the audit and work history. A changed record or rejected activation requires HR review. The approved date is a projection until the transaction succeeds. Unconfirmed requests must be refreshed before retrying.

## Verification and rollback

Run `node scripts/build-skandi-app.mjs --inventory`, `node --test tests/*.test.mjs` and `node scripts/build-skandi-app.mjs --fail-on-public` after installing the locked compiler dependencies under scripts. The SQL test is separate. A passing build does not verify live Wix, scheduler timing, provider data or browser rendering.

If release checks fail, pause the Employee Central job and restore the matching previous controller, server modules and compiled embed together. Retain the workflow and audit data. Reconcile scheduled and applied assignments before re-enabling releases. A code rollback cannot reverse a completed assignment.
