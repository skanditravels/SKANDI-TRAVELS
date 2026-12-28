# RIAINTRA START change log

## 2026-12-27

Added the authenticated desktop at `/riaintra/start`, the Staff Home shortcut, the optional wallpaper slot and a read-only view of the authorized asset library. The master handles this page through `#startEmbed`. No Wix, database or permission change is part of the source commit.

This adds one sibling of Staff Home to the December route migration. Earlier references placing every staff page below Home predate Start. Existing application paths and the default sign-in destination remain unchanged. See [the source and installation notes](INFO.md).

## 2026-12-27 — Workspace upgrade

Expanded Start with widgets, notifications, grouped application catalog, device-local authorized dock preferences, server-side asset search, incremental paging, file details, favorite/recent file views, selection and versioned rename/move through Media Control. Added scoped master message contracts and regression tests. Existing Home login landing, universal receiver, provider data ownership, and staff authorization remain unchanged. No Wix publication or production asset edits were performed. Parallel embedded application sessions and a privileged internal assistant require separate design and acceptance.
