# Document workflows · Phase 8 acceptance

15 December 2026 · Reviewed main `0eb7b47`, including #270, #271 and #272.

## Isolated follow-up on 16 December 2026

Tested against the post-merge build at `fc20327` with the staging SQL and scanner corrections described below. No hosted services, accounts, permissions, schedules or stored documents were changed. The original observations and outstanding live checks below remain applicable.

- OPS previously acknowledged a different passenger selection as a retry. It also accepted some incomplete service records. The [allocation fixture](../../tests/sql/ops-transfer-allocation-acceptance.sql) now checks reordered and changed passengers, missing status, time and revision, and a legacy allocation against an unpublished service. In local PostgreSQL, the backend allocated two of three synthetic passengers. Only those two appeared after publication. An unassigned check-off was refused and the assigned check-off produced one history record.
- File Control kept a blocked duplicate inaccessible but the scanner logged it as cleared. The [scanner](../../supabase/maintenance/file-control-scan.mjs) now checks the stored decision for that revision. With two synthetic owners, a blocked original kept its copy restricted. A separate owner's file followed its own review path. The worker and scanner also handled changed bytes and a transient scanner failure.
- The database tests used disposable PGlite instances. The application checks used local HTTP adapters, synthetic identities and simulated scan verdicts. The compiled pages ran in Chromium at 390 and 1280 pixels. Hosted Storage, ClamAV, real staff and customer sessions, physical devices and publication remain unverified.
- There is no additional Wix runtime or receiver change. Keep the Phase 8 package. The OPS script remains staged and the File Control scanner remains a separate server process.

## Release decision

Source checks passed. Live acceptance is incomplete. The Wix page directory and a site revision cannot identify the Velo source installed in an individual page or backend module. No Wix publication, Supabase migration, worker deployment, new access grant, document registration or customer communication was performed during these checks.

### What was observed

| Area | Evidence and limits |
| --- | --- |
| GitHub | The website build commit follows both document merges and OPS-03. A fresh inventory, test run and build on that snapshot passed. The 17 affected page controllers in the build have matching Wix page IDs and paths. Their repository receivers match the universal receiver. No deployment checkpoint or publication note was present. |
| Wix | The domain and both customer document pages reported revision 1878. The published static page directory returned 65 entries. The signed-out Document Center displayed the trip prompt. A direct form link exposed internal parameter names and its Back button returned to My trips. The document area had dark text over a dark host background. These observations precede the fixes here. No customer booking was opened. |
| Supabase | Read-only checks found RLS enabled and no direct anonymous or authenticated table SELECT privileges on the 14 checked document, evidence and asset tables. Both canonical private buckets were private. The DocuNet bucket contained 24 objects and its register had zero documents and revisions. Storage counts alone do not establish ownership or eligibility for registration. |
| Missing provider resources | The File Control tables, intake bucket, claim function and worker were absent. The OPS allocation table and allocation and check-off functions were also absent. Approval and provider setup remain separate from GitHub and Wix. |
| Local checks | The customer pages, controllers and booking services were connected to synthetic users. The owner followed a form link. Refresh after a member change cleared the previous record in both views. Tests cover a dark host, missing context, protected transport resources, invalid receipts and read-only staff. Both the OPS allocation SQL fixture and File Control migration and lifecycle test passed in disposable PostgreSQL. |

### Repairs in this change

- Pin the background and foreground of the two customer document workspaces without changing shared chrome. Direct links guide the traveler to the right page. An unavailable or invalid form clears prior header data, inputs, signature and pending download state. Validation errors retain editable answers.
- Register the three fixed OPS-03 resources in the existing server transport. Previously the transport rejected the allocation read and both RPCs before reaching Supabase. OPS checks a matching service and transfer receipt, including release and idempotent replies. Existing staff and booking checks remain in effect. Other unknown resource names still fail.
- The Phase 6 copy of `reservations.js` predates the OPS-03 merge. Use the merged module with its current web facade. Installing the old copy would lose the managed manifest and check-off changes.

## Rollout and remaining acceptance

1. Use the current main build after this change merges. The Wix package covers the runtime delta after Phase 5 (`55e8e2e`), including OPS-03 and Phases 6–8. Compare the installed files and skip identical versions. The five files changed in Phase 8 are `supabaseServer.js`, `opsControl.js`, `opsControl.web.js`, `Customer Document Center.jtp4b.js` and `Document Filler.hz1s8.js`. Preserve existing page IDs, routes and receivers. Review the [website register](../../dist/website-structure.md) for component bindings. Confirm the actual OPS component in Studio.
2. After separate approval, validate [OPS-03](../../supabase/staging/ops_transfer_allocations.sql) against the intended test schema. Keep the [synthetic SQL fixture](../../tests/sql/ops-transfer-allocation-acceptance.sql) in a disposable database. Follow the [private intake release instructions](../file-control-cloud/README.md) for File Control. Do not announce either feature as operational based on a code merge. Do not import the DocuNet bucket wholesale. Use [DocuNet ownership review](docunet-governance-phase-4.md).
3. Compare the installed backend and page controllers with the release files, and record the deployed commit and Wix revision. Verify customer pages with a test booking and two distinct authorized test accounts. Confirm only the booking owner can list, open, save, sign, download and acknowledge that revision. Switch accounts and refresh. Check that the old document and fields disappear. Verify stale revisions are rejected.
4. In staging, repeat [the operational workflow checks](operational-documents-phase-6.md) for the appropriate staff roles. Validate a second employee cannot access the first employee's payslip. Verify independent approval, active policy receipts, document distribution and current revision checks. Test the allocation and check-off together using a test booking, with only the assigned travelers visible. Use test mailboxes and avoid live sends.
5. Confirm the two customer pages and staff workspaces on desktop and a physical phone. Check the keyboard, navigation, contrast, long answers, failed connections, recovery and receipt download. Test two admin accounts in File Control with a trusted scanner and disposable samples. Confirm pending or blocked content cannot be downloaded or handed off. Record results per environment before signing off.

For repeatable local verification run `node scripts/build-skandi-app.mjs --inventory`, `node --test tests/*.test.mjs` and `node scripts/build-skandi-app.mjs --fail-on-public`. The website builder owns generated output.
