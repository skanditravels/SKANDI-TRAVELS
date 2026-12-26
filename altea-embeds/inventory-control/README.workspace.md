# Inventory Control · Workspace
## INFO / LOG · 2026-12-26

The Inventory Control page loads `skandi-inventory-workspace.css` and `skandi-inventory-workspace.js` after the workbook and before the existing React module. The companion takes the host's React instance and existing request function. The previous dashboard remains available under Directory & checks and as a fallback if the companion is unavailable.

| Area | Behavior |
| --- | --- |
| Explorer | Search the loaded inventory and aircraft by name, code, place, source, owner or QA text. Ctrl/Cmd+K focuses search in the control center. Tabs, recent records, pins and filters stay in page memory for the current session. |
| Record review | Open the owning editor. Compare changes now shows selected field changes and collection counts above the existing saved and draft previews. Draft recovery and history remain with the editor. |
| Images | Scan local files, add tags to checked files and save a pending plan. Reselect files and scan before restoring. The plan contains fingerprints, categories and tags. Treat it as private. It excludes image bytes, file paths, folders and approvals. Recheck the destination and permissions before uploading. |
| Revenue | Choose a product, variant and dates. Preview changes per row. Open one proposed row in the existing dated editor. Its revision and allocation safeguards still apply. Stopped, provider-managed or incomplete rows have no proposal shortcut. |
| Supplier review | Compare supported linked records, then carry the proposal and its revision into the existing reconciliation screen. No approval is preselected. |
| Specialist editors | Product-specific shortcuts open the original record, property and aircraft editors. |
| Distribution | Review saved content and check commercial readiness separately. A preview or open row does not confirm bookability. |
| Translation | Propose a translation for a configured target and carry the reviewed snapshot into the existing translation workflow. A stale proposal requires a new review. |
| Packages | Arrange component sequence with drag or arrow buttons. Roles, quantities and service days use the existing link fields. Date checks show potential matches only. No holds, quotes or reservations are created. |
| Reports | Group the filtered view, drill into a group or export its summary. QA counts cover records with findings in the loaded results. Optional rechecks run on return to the dashboard. |

## Verification

Run `node --test tests/inventory-workspace.test.mjs` and the repository build and test suite. Check a narrow and wide viewport, exercise both proposal handoffs without applying them, and confirm that the existing dashboard is reachable. Verify external services and permissions separately in an authorized environment. No new database schema, route, provider client or receiver is introduced.
