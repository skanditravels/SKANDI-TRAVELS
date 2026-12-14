# VOY atomic publication cutover candidate

Status: PROPOSED — UNAPPLIED. December 14, 2026. Scope: SKANDI Travels / VOY.
Source: live read-only function signature/definition, constraints and grants inspected December 14, 2026; application main a2ec6821359577728a42bced185a47c633ecfd9e.

## Candidate implementation
[Checked-publish SQL](./voy-checked-publish-candidate.sql) wraps the existing immutable snapshot writer in the same transaction, compares exact typed saved issue and page records under table locks and refuses stale/invalid expectations. All current public snapshot fields and revision behavior remain owned by the existing writer. The locks deliberately prioritize integrity over simultaneous editorial writes; ordinary SELECT traffic remains possible. The candidate retains SECURITY INVOKER and proposes restricting RPC EXECUTE to the existing server role. No live ACL, function, table or record has been changed. The old function's anon/authenticated EXECUTE grants were observed; actual exposure depends on its invoker privileges, RLS, and table grants and is not asserted here.

## Application cutover after isolated verification and approval
1. Confirm current RPC definition, table constraints/indexes, schema exposure, service-role grants, RLS and all callers again. Confirm the single active magazine organization. Review the proposed ACL and lock impact with database owner. Back up function definitions, ACLs and schema.
2. Rehearse candidate in a disposable database with equivalent schema, grants and legacy function. Use a real provider API call under the same role, not a privileged SQL-editor substitute. Validate that composite JSON round trips accurately, including bigint and timestamps. No production data needed.
3. After approved migration, add only the checked RPC name to the existing server client allowlist; remove the old direct publishing RPC from the application allowlist after checking callers. In publishVoyIssueCore read the complete owned issue with select:* and exact page rows; retain current input stamp/approval/route/media/blocks/spread validation. Send those server-fetched rows as p_expected_issue and p_expected_pages, plus the existing organization/issue/member fields. Do not forward expected row bodies supplied by a browser. Do not fall back to the unchecked RPC. Preserve safe error reporting and require refresh on conflict or ambiguous response. Confirm result identity/revision/time and read the resulting current snapshot before reporting success.
4. Coordinate full backend/facade/controller/generated HTML installation and Wix authorization. No merge/build should execute SQL or be treated as live deployment.
5. Record approved migration, exact repository/runtime revisions, test results, current snapshot checks and rollback decision. Do not automatically restore unsafe public EXECUTE grants or revert to unchecked publish on an error; disable publication until the database owner approves recovery.

## Required isolated acceptance matrix
- Valid reviewed issue and ordered approved pages produce one new current snapshot, one revision increment and unchanged historical payloads.
- Modify an issue, page body (even without changing its timestamp), approval, layout, or number after backend validation: conflict, no new publication.
- Insert/delete a page after validation; duplicate or missing numbers; malformed expectation or foreign org/issue: reject and leave current publication unchanged.
- Concurrent two-session scenario: session A holds an issue/page write transaction, session B begins checked publish, A commits, B sees the committed change and rejects; test reverse order to show edits wait until publication commits.
- Simultaneous publish attempts with same expected records: at most one succeeds; second fails after comparison.
- Lock timeout and transaction failure leave existing publication unchanged. Measure lock wait and effect on other issues; if unacceptable replace the coarse locking design with a coordinated per-issue write lock across all mutation paths.
- Anonymous/authenticated RPC denied; service role can execute with existing table privileges, no SECURITY DEFINER or relaxed RLS.
- Read-only public current-snapshot retrieval continues; no historical/draft/private fields added to public response.
- Application failure/retry does not invoke old writer or blindly retry a possible success.

Status: SQL candidate prepared; PostgreSQL and provider integration execution PENDING (no disposable PostgreSQL instance available in the current session). No migration filename or applied migration is claimed. The current active application retains PR #260's preflight guard until approved cutover.

## Multilingual scope
The application now prepares actual local source worksheets for EN/SV/NO/DA/FI. The inspected issue/page schema has no locale column or edition relationship. Before building a public locale switcher, approve one authoritative edition/locale model, unique issue-family/locale rules, explicit fallback behavior, and publication per locale. Do not infer a language from title, edition or slug. No new public route or translation service is active.
