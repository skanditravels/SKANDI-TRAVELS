# VOY reader — release and installation record

Revision: 2026-12-14. Status: implementation prepared on `fix/voy-reader-layout`; publication and production acceptance require an authorized release. This record supersedes the earlier partial VOY renderer delivery, not its retained source history.

## What is included

The public reader and Media Control now use one authored-page renderer. The change preserves all 18 template IDs, page/block body content, secondary imagery and configured actions. Desktop spread/phone portrait reading is complemented by full-text mode and actual overflow warnings. Reader/PDF issue switching, cancellation, missing-content recovery, fallback navigation, page targets, modal keyboard handling, sharing and saved-issue feedback have targeted regression coverage.

Public issue/page content is selected from the existing immutable publication snapshot. Canonical public routes control navigation. The existing publication action validates persisted page readiness and structure before calling its existing RPC. No migration or permission change is included.

## Complete Wix/Velo runtime files and order

Use the complete files from the reviewed commit at these exact repository paths. Do not copy isolated snippets or historical HTML_REF content.

1. Sync `src/public/voyNavigation.js` together with the current existing `src/public/siteMap.js` dependency. The latter is unchanged by this work and remains the sole route registry.
2. Sync `src/backend/SKANDI_CORE/voyMagazine.js` and `src/backend/SKANDI_CORE/publicContent.js`. Their existing web facades and Supabase client are unchanged. Deploy backend helpers together with their public-module dependency.
3. Sync `src/pages/VOY Magazine.gecp7.js` into the existing page controller. Retain `#voyMagazineEmbed` and its original message identities. `masterPage.js` is unchanged; it already supplies the trusted master `baseUrl`.
4. Publish the reviewed Wix/Velo runtime under the owner's applicable authorization, then verify snapshot reads, permitted links and member favorite responses on the live site.

The existing receiver continues loading compiled main output. No replacement receiver, new HTML component or extra iframe is needed. The compiler consumes these complete source inputs:

- `skandi-embeds/voy/skandi-voy.{html,css,js}`
- `skandi-embeds/voy/voy-page-renderer.{js,css}`
- The changed `riaintra-embeds/media-control/` sources and existing ordered companions.

Merge and the generated main build must be coordinated with the runtime release: an already installed receiver may load new `dist/` from main without a separate Wix publication. Branch validation is separate from live deployment. Before an authorized merge, inspect the current `SKANDI_WIX_AUTOPUBLISH` path and actual Actions evidence; do not infer its current value from an earlier skipped run.

## Publication and compatibility gates

- A read-only counts check on 2026-12-14 found one active organization, one published issue and one current `voy_publications` snapshot. Missing, duplicate and orphan current snapshot counts were all zero; the snapshot envelope matched its issue/revision metadata. This check retrieved no record identifiers, editorial bodies or personal data. Individual page/link/image validity and live reading remain release acceptance gates. Invalid/snapshotless legacy issues are withheld rather than exposing editable rows; no snapshot was reconstructed.
- The public-organization gate currently passes the aggregated count check. Without an explicit public-tenant selector in the existing schema, more than one active organization is an actionable configuration failure; recheck if organization configuration changes.
- Staff use the existing page statuses `APPROVED` or `PUBLISHED` before publishing. Website `READY` status does not approve magazine pages.
- Global **Active** banners/categories/cards/interactions remain a separate presentation authority, not a snapshot revision. Private and explicit nonpublished fields/entities are excluded.
- The current publishing RPC cannot atomically compare expected page revisions or enforce approval states. App preflight is implemented; a simultaneous editor/publisher race remains a provider-contract limitation. A provider/RPC change is outside this release and needs separate authorization.
- Existing PDF snapshots can be read. The current publishing RPC still requires at least one structured page when creating a publication; no new PDF-only publishing workflow was invented.

## Acceptance evidence and limits

Local validation uses Node 24, the pinned compiler dependency lock, the complete test suite, route inventory and public-page compiler gate. New VOY tests execute real shared renderer functions and compiled reader/controller code with synthetic fixtures. Browser checks use real Chromium, PageFlip 2.0.7 and PDF.js 3.11.174 at desktop, tablet and phone widths, including long text and issue switching.

Local candidate validation completed on 2026-12-14:

| Gate | Result |
| --- | --- |
| Deterministic compiler dependencies | `npm ci --prefix scripts --ignore-scripts` passed |
| Route/source inventory | Passed; existing incomplete entries are unchanged |
| Complete Node test suite | 847 passed, 0 failed, 0 skipped; includes 64 new VOY tests |
| Public-page compiler gate | Passed; 57 built, 0 failed pages, 0 workflow-gated failures |
| Public Chromium checks | 1440, 768, 390 and 320 px; 18 templates at each width, with 130% full-text sizing |
| Media Control Chromium checks | 1440 and 390 px; authored colors/headings, unsaved preview, overflow notice and full-text print |
| PDF and recovery | Actual PDF.js four-page fixture, native page link, repeated PDF/structured changes, absent-library fallback and reduced-motion spreads passed |

The inventory retains eight entries pending source, one blocked entry and five aliases from the baseline; this release introduces no new page-build failure. The compiler changed only the VOY and Media Control HTML outputs plus their manifest metadata. Generated output is reviewed locally and will be produced by the PR/main workflow; it is not manually committed with source.

| Compiled output | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/voy/index.html` | 271954 | `52bb0ede6c305d78b7b34cd9e6261064840b22594195529f6185dc3ffb75fe48` |
| `dist/media-control/index.html` | 669639 | `0cec71bffafb3d433a4717f02eb296bfa26c1469626c92ada8169f18f58fd7e6` |

Automated/synthetic results do not prove current Wix publication, real magazine content quality, actual image licenses, production member permissions or provider data state. Confirm those in the authorized live acceptance session. Analytics retains its existing `recorded:false` backend behavior; this work does not claim real analytics collection.

## Owner actions

Review the tested PR and coordinate its merge/build with the Wix runtime deployment. Confirm the live publication/organization gates above, then exercise issue switching, full text, configured links, a PDF issue and a signed-in favorite. No database mutation, external message or production publication was performed as part of implementation.
