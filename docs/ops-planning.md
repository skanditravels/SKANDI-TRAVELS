# OPS planning and release notes

## One OPS workspace

Crew Tracking opens by default. Crew Rostering and Tail Assignment are separate views inside the same staff-only ALTEA component. All three use the existing controller, staff session, refresh cycle, and OPS message bridge. No additional page, receiver, fleet or employee register is needed. The implementation uses SKANDI records and its own scheduling rules. It does not call Jeppesen services or require a Jeppesen subscription.

## Staff planning

1. Open Crew Rostering, select a UTC start date, then choose 7, 14 or 28 visible days. The data window covers 28 days. Filters narrow the staff eligible for the **Fill open duties** suggestion.
2. Use **New duty** or an empty calendar cell. Enter UTC times, an optional base and role, and a person. Leave the owner blank for Open time. Daily and weekly repetitions are separate shifts. An invalid occurrence blocks the entire series.
3. **Fill open duties** considers eligible future roster shifts in the visible period. It gives preference to shifts with a specified role, then earlier starts. Within the eligible staff it chooses the fewest scheduled hours in the visible period. The preview accounts for proposals already made, unavailable staff, leave dates, overnight work and overlapping assignments. An employee's role is a planning filter. Check required credentials, legal limits, breaks and travel time separately.
4. Review and publish the proposed changes together. Published shifts use the existing `roster_shifts` columns consumed by MyRoster, EOS and Tracking. Existing linked work remains in its owning tool. Manual editing covers future OPS-planned shifts and eligible unassigned roster shifts. A time-off or trade request remains a separate review action.

## Vehicle planning

1. Open Tail Assignment and select a UTC day and base. **Vehicle** and **Bus service** open the existing Logistics forms. Those forms save directly using their existing controls. The timeline shows scheduled and draft records, with the complete service time available in the list under it.
2. Select a run to see the route, assigned staff, passenger count and ranked registrations. The list checks the registered base, class, seat count, availability, inspection and insurance through the service end date in its own time zone. Expiry on the final service day requires review. Both active services and drafts reserve preview time.
3. Choose **Use** for one registration or **Swap** when two overlapping services can exchange compatible vehicles. **Suggest assignments** considers larger parties first and ranks eligible vehicles by fewest spare seats, keeping the current registration on a tie. It leaves valid published assignments alone. It is a heuristic. Verify the real route, repositioning, turnaround, crew and driver hours before release.
4. Review the changes before publishing. Only future SKANDI-operated V2 bus and transfer records can be reassigned. Supplier services and approved no-Host exceptions stay with Logistics. Normal manifest triggers remain in effect where installed. Vehicle publication preserves service status, staffing, route, time and passenger count. A draft service stays a draft. Publication records the changes in `ops_transport_events`.

## Safety and rollout

- Proposals are held in the open embed. Switching workspaces and automatic refreshes retain them. Reloading the page clears them. Review a roster preview before changing the date range. A changed source revision requires review. A batch contains at most 100 proposed changes.
- OPS uses the existing site member web methods. The server rechecks the existing write permission, supplies the actor and allowlists the request fields. Publication calls `public.ops_publish_plan_v1(p_data jsonb)` once for a single roster or vehicle batch. The function is security invoker, with execution limited to the backend service role and database owners. Revision checks, staff and vehicle locks, and overlap checks run inside the transaction. Any failure rolls the batch back. An incomplete receipt prompts reconciliation. Check refreshed records before retrying.
- The reviewed SQL is [ops_publish_plan.sql](../supabase/staging/ops_publish_plan.sql). It depends on the existing roster, staff and OPS transport V2 schema. It creates no table, seed data or automatic schedule. Deploy separately through the approved Supabase migration process. Verify the exact signature, grants, and API schema reload.
- The Wix runtime changes are `src/backend/SKANDI_CORE/supabaseServer.js` and `src/backend/SKANDI_CORE/opsControl.js`. Publish them together with the current built OPS source. Keep the installed receiver and controller. An older backend returning no planning snapshot leaves the planners unavailable and Crew Tracking usable.
- Validate with `node --test tests/ops-*.test.mjs tests/staff-roster-sources.test.mjs` and the standard website workflow. With `@electric-sql/pglite@0.6.4` available to Node, run `node scripts/verify-ops-planning.mjs` against the included isolated fixtures. Production checks should use the staff page and verify date navigation, access and data freshness. Use an isolated database for publishing test duties and assignments.
