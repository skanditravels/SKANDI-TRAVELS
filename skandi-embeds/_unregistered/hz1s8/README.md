# Unregistered Wix controller

## INFO / LOG · 2026-12-14 · Document access

The Wix directory lists `/travel-info/documen-filler` with its original spelling. The page controller still uses `#documentViewerHtml` and now binds writes to the displayed version. Only explicitly approved fields are editable. The placeholder triplet remains outside the build. See [Phase 1 and acceptance checks](../../../docs/releases/document-access-phase-1.md).

## Historical controller notes

Existing controller: src/pages/Document Viewer.hz1s8.js.

Canonical route and HTML component mapping are unverified. These source slots cannot be compiled or installed until their route and integration are verified in the existing canonical registry. Preserve the installed Wix implementation.
# 2026-11-03: Wix page name synchronization

The published Wix UI identifies page `hz1s8` as `Document Filler`. Its existing controller is now `src/pages/Document Filler.hz1s8.js`; the controller body was preserved. This does not establish a route or resolve registration.

