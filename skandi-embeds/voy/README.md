# voy

## INFO — current runtime

Canonical route: `/voy-magazine` (`SITE_MAP.voy` in `src/public/siteMap.js`). Owning Wix component: `#voyMagazineEmbed` in `src/pages/VOY Magazine.gecp7.js`. The existing receiver and message identities are retained.

Active public source triplet:

- `skandi-embeds/voy/skandi-voy.html` — reader markup and explicit dependency order.
- `skandi-embeds/voy/skandi-voy.css` — public reader shell, desktop spread, phone layout, modal and reading controls.
- `skandi-embeds/voy/skandi-voy.js` — issue/PDF lifecycle, navigation, search, interactions and parent bridge.

`voy-page-renderer.js` and `voy-page-renderer.css` in this directory are shared by the public reader and Media Control. They preserve the 18 existing template identifiers. Local links are inlined by the normal compiler; no extra network service or iframe is introduced. Inline HTML is no longer the active runtime/style source. Retained HTML_REF and reference copies are historical contracts only.

### Reading and editorial integrity

- Magazine view keeps PageFlip 2.0.7 and desktop spreads/phone portrait pages. The container is recreated after teardown because PageFlip removes it from the DOM.
- A stable logical page is retained when selecting the right page of a spread, entering full-text mode, resizing or changing focus mode.
- **Read text** provides an unconstrained article view with selectable text and three text sizes. It preserves page body, block subtitles/bodies, configured imagery, captions/credits and supported editorial facts. PDF text uses the existing PDF.js extraction; image-only PDFs may have no extractable text and retain the original PDF option.
- Actual layout measurement flags magazine content extending outside its page/footer. The reader offers full text; Media Control shows an editor warning and full-text review. No character-count estimate is presented as proof of fit.
- The same renderer supplies Media Control preview and layout print. A separate full-text review print preserves long copy without page clipping. Empty fields do not create invented offers, prices, airlines, routes or partner benefits.
- Contents targets, configured page buttons, PDF annotations and authored hotspots remain usable. Public navigation is validated against the canonical route registry; disallowed routes report a recovery message.
- The no-library fallback displays the selected page and clamps navigation. Missing content clears the previous issue. Load generations prevent slow/cancelled PDFs from replacing a newer selection. The reader renders/indexes at most 120 PDF pages and clearly offers the original PDF for longer issues.
- Reader shortcuts respect focused controls, modal focus and normal article scrolling. Automatic thumbnail updates scroll only the thumbnail rail. Full screen includes the reader controls.
- Banners and travel cards use the existing active presentation data, including configured media and advertisement labels; no fallback campaign content is invented.
- Share uses the supplied public URL, resolving relative paths only against the trusted master `baseUrl`. Success is reported after actual share/copy completion. Favorites respect `saved:false`, prevent repeated in-flight clicks and correlate results with the originating issue/request.

### Published data boundary

`src/backend/SKANDI_CORE/voyMagazine.js` reads current immutable `magazine_manager.voy_publications.payload` snapshots for issue/page content, the featured story and saved-issue metadata. Editable `voy_issues` rows provide publication/archive membership only. Public loading does not query editable `voy_pages`.

The existing schema and `publish_voy_issue` function definition were inspected read-only on **2026-12-14** (PostgreSQL 17.6). The verified payload is camelCase `{issue,pages}` with matching publication revision/time and `PUBLISHED` statuses. A counts-only readiness check found one active organization, one published issue and one current publication snapshot, with no missing, duplicate or orphan current snapshot and a matching issue/revision envelope. No editorial content, record identifiers or personal data were retrieved, and no schema was changed. These aggregate checks do not validate every published page/link or establish live Wix behavior.

Malformed, missing, ambiguous or cross-organization snapshots fail closed. A valid catalogue can continue with a generic partial-availability warning. Legacy issues without a valid snapshot require reconciliation through the approved publishing workflow; they are not silently reconstructed from draft rows. Valid published PDF snapshots remain supported. Exactly one active organization is required because the existing schema has no explicit public-tenant selector.

Global categories, banners, travel cards and interactions retain their separate explicit **Active** presentation contract. They are projected through a public-field allowlist, and issue-linked entities require an available published issue. The publishing RPC does not snapshot these entities; they are not represented as part of an immutable issue revision.

The existing publication action now checks persisted page ownership, existing `APPROVED`/`PUBLISHED` statuses, supported templates, consecutive unique page numbers, valid links/images and in-issue targets before invoking the RPC. **Provider limitation:** the RPC has no expected-revision argument or approval-state guard. Application preflight cannot atomically prevent a concurrent edit between checking and publishing. An atomic database change requires separate authorization and is not part of this branch.

### Validation and deployment

Regression suites: `tests/voy-page-renderer.test.mjs`, `tests/voy-reader-runtime.test.mjs`, `tests/voy-publication-navigation.test.mjs`, plus the existing Media Control, compiler, receiver and Wix syntax suites. Synthetic fixtures contain no real bookings or customer data. Browser acceptance uses compiled pages, the pinned PageFlip/PDF.js libraries, a simulated Wix parent and synthetic structured/PDF issues. It does not establish live Wix installation or provider data readiness.

Run the repository's standard gates:

```sh
npm ci --prefix scripts --ignore-scripts
node scripts/build-skandi-app.mjs --inventory
node --test tests/*.test.mjs
node scripts/build-skandi-app.mjs --fail-on-public
```

See `docs/releases/voy-reader-2026-12-14.md` for complete runtime paths, installation order and remaining live checks. Generated `dist/` is not hand edited. The existing receiver needs no replacement. A merge/build can update an already installed receiver's content from GitHub main even when Wix CLI publication is skipped.

## LOG

### 2026-12-14 — reader, editorial preview and publication integrity

Continues the initial editorial cleanup merged in PR #254 and the image/CTA work on `fix/voy-reader-layout`. Supersedes the incomplete earlier assumption that adding a body slot alone proved full content preservation. Shared rendering and targeted tests now cover body-plus-block combinations, preview/print parity, reader lifecycle, readable text, public routes and published snapshot isolation. Active inline code/styles were consolidated into the source triplet and shared companions. No template IDs, database schema, permissions, provider client or receiver were replaced.

### 2026-12-14 — editorial discovery, thumbnails and reading position (Phase 3 increment 1)

Featured issue and story links derive only from the public bootstrap and its structured pages. The reader offers a chapter selector based on authored cover/contents/section openers and explicit in-issue contents links; unlinked display numbers are not inferred. Structured thumbnails use authored hero or secondary imagery plus the page title; they are image-led navigation previews, not exact page facsimiles. PDF thumbnails retain the actual rendered page image. Missing/broken imagery has a title-only fallback.

Reading position is stored only in browser-local storage after page navigation, keyed by public issue ID and publication revision (12 issues, 90-day expiry). No account identifier, editorial text, or tracking request is added. Storage denial is nonfatal. A new publication revision does not restore the old position. Explicit page links take precedence; Start from cover clears that issue's position. The initial bootstrap does not overwrite a saved position. This is a browser preference, not synchronized member history.

Source-only frontend increment: existing controller, snapshot API, shared renderer, receiver and database remain unchanged. Real-browser and live acceptance are separate from the regression suite. Merge may update installed receivers via generated main output; obtain applicable release approval.

### 2026-12-14 — professional editorial templates (Phase 3 increment 2)

Added five templates while preserving all existing 18 IDs: `advertisement`, `photo-essay`, `interview`, `culinary`, and `itinerary`. All use the same shared magazine, full-text, editor and print renderers; the advertisement template visibly identifies itself as Advertisement, but does not claim a paid contract, impression or revenue. Image-led story previews include the new editorial layouts and exclude the advertisement template. New publication revision refreshes reset the previous reading position.

The current database was inspected read-only on 2026-12-14: `voy_pages.template` is text, `blocks` is JSONB, and no table check constraint enumerates templates. The existing backend save/preflight and public snapshot allowlists were extended together; no database migration or write was performed. The new layouts use existing public fields and block data contracts. New templates initialize without example pricing, claims or CTA destinations. A true coordinated double-page spread, advertiser contracts and analytics are separate work.

Release dependency: the public/Media Control generated HTML and both Wix backend cores must be updated together before staff save or publish the new templates. Sync complete `src/backend/SKANDI_CORE/publicContent.js` and `src/backend/SKANDI_CORE/voyMagazine.js` from the reviewed release; preserve the previous VOY runtime installation order, existing facades, route registry and receivers. Do not use the new template IDs in production until the backend and compiled renderer are verified compatible.

### 2026-12-14 — coordinated spreads and fullscreen (Phase 3 increment 3)

Added `spread-left` and `spread-right` to the existing template set (25 identifiers total). An even-numbered left page and the immediately following odd-numbered right page must use the same HTTPS panoramic hero, cover fit and matching image position. Each page retains its own title, body, blocks, credits, page number and actions. Desktop landscape and layout print crop opposite halves of a shared image; portrait/static reading displays the complete panorama, and full-text mode remains unconstrained. Media Control provides a facing-page proof and warns on mismatched pairs. The batch single-page template action deliberately excludes paired spread templates. Publish preflight and public snapshot validation reject invalid pairs; drafts can be edited individually.

Fullscreen keeps its status and interactive dialog inside the fullscreen reader, restores their original locations on exit, and falls back to focus mode when unsupported. Escape exits focus mode after dialogs close. No new routes, receiver, database columns, permission grants or provider calls are introduced. The existing template text/JSONB contract remains in use. Fullscreen and panoramic crop geometry need actual browser visual acceptance in addition to synthetic tests. Deploy the matching backend cores and generated VOY/Media Control pages together per the prior release instructions.

### 2026-12-14 — fullscreen review correction

CI run 49353367459 failed after individual assertions completed due to an asynchronous JSDOM teardown error. The fixture now supplies an inert local video-frame response, waits for document/frame completion and drains scheduled layout callbacks before disposal. The dialog stays mounted inside the reader rather than moving a potentially live video iframe into and out of fullscreen; only status is relocated. The regression test checks the permanent mount and open-dialog preservation. Final CI and actual browser acceptance remain required.

### 2026-12-14 — test fixture disposal follow-up

Run 49355047812 still failed after the individual test assertions, with repeated asynchronous `_location` errors during fixture teardown. The earlier video-resource-only correction was insufficient. Inspection of the compiled global observers and pinned JSDOM v26.1.0 window/iframe disposal implementation identified additional lifecycle risks. The test fixture now dispatches pagehide, disconnects its tracked native MutationObservers only after assertions, stops pending resources and detaches nested frames before closing the top-level document. Uncaught-exception stack diagnostics are emitted without suppressing failures. No runtime feature, test assertion or build gate was removed. This is a test-harness change; the next CI run must establish whether it resolves the failure.

## Reference documents

- [HTML_REF/skandi/VOY.md](references/skandi-voy-md/README.md)


### 2026-12-14 — advertising planning boundary

The Phase 4 internal advertising planning subtype is stored in Media Control's existing campaign entity, never in a public publication snapshot. Page content remains independently authored and approved. Planning status and dates do not confer approval, reserve space or modify/expire published magazine pages. Only labeled advertisement pages are assignable in this increment; financial terms, contract and billing records, consent-aware measured analytics and automatic campaign enforcement remain separate authorized work. See Media Control's README for scope and installation details.


### 2026-12-14 — staff placement evidence

The backend-only placement helper reuses the canonical public catalogue validator and returns only revision/date and page IDs, numbers and template identifiers to the authorized staff report. It is not a public web method. Public output and tracking remain unchanged. The staff report verifies page assignment, not creative approval or actual customer impressions. No schema or permission change is included.


### 2026-12-14 — publication revision evidence

The staff-only history facade lists stored publication metadata without fetching raw payloads, and validates one requested snapshot using the canonical projection with an explicit historical-read option. Public bootstrap retains its strict current-snapshot requirement. Historical preview/print returns only authorized, projected magazine content, not internal notes, staff IDs, or direct historical PDF links. No restore, republish, current-flag update or schema change occurs. See Media Control README for review export and installation scope.


### 2026-12-14 — recovery boundary

Staff may copy the structured content of a validated historical revision into a fresh draft. Existing publication flags, public snapshot and campaigns are unchanged. Public URL, PDF link and prior approvals are excluded. Publication checks saved record versions before invoking the unchanged RPC. Atomic provider-side compare-and-publish and multilingual metadata remain separate approval-gated work.


### 2026-12-14 — localization preparation

Media Control exports an internal source worksheet for human localization using the requested EN/SV/NO/DA/FI subset of the current website language options. It does not translate, create locale variants, change public routes, or publish content. The public reader remains current-snapshot-only. Atomic checked publication is a separate unapplied SQL candidate pending isolated validation and authorization.

### 2026-12-14 — Phase 6: local translation review

The existing internal source worksheet now accepts validated target text for the same saved issue and locale pair, supports per-unit local review and exports local review JSON without changing source records. Saved version changes invalidate the current worksheet; stale recovery is copy-only. Imported review flags are reset, and a local review-complete label is not formal approval. No public reader, route, provider or schema change; persistence, publication and language routing require separately approved contracts. See Media Control README for details.
