# SKANDI INFO / LOG — OUR NETWORK + DESTINATIONS MERGED DISCOVERY

## INFO / LOG · 2026-12-16 · Document Creator language editions

The Explore controller passes the saved site language to new booking carts for document selection. See [release notes](../../docs/releases/document-creator.md).

## 2026-11-30 Travel planning update

The full-viewport map exposes the published directory as List. Map filters and place labels use full country names for country codes. Existing shared pin IDs remain stable. Published destination search results open their scoped Explore guides, and map pins still open their place panels.

## 2026-11-28 Explore entry and the place directory

Explore opens the map at `/destinations`. The directory uses Country → State → Region → City → Area → Hotels, with optional levels skipped. Inventory-backed map cards and contextual destination links open their existing detail or hotel-list routes. Explicit pin links still select items on the map.


## 2026-11-27 — Destinations map and place navigation

- `/destinations` uses the full viewport. Search, the country directory, the legend and the selected-place panel live over the map. The page has no editorial chapters or footer. The public desktop header and mobile navigation use the shared shell.
- Browse starts with published countries and narrows by region or state, destination and area. A mapped place opens the matching Explore page and offers a shortcut to its hotels when available. Collection pins open the published property. Older geography-query links on the map route forward to Explore or the scoped hotel page, and shared pin links still select on the map.
- The map uses MapLibre with OpenFreeMap. When WebGL or the basemap is unavailable, an interactive Canvas overview uses the same published positions and routes over Natural Earth land. This low-resolution land outline comes from `world-atlas@2.0.2`, `land-110m.json`. License and provenance are in [WORLD-ATLAS-LICENSE.txt](WORLD-ATLAS-LICENSE.txt) and the [upstream data reference](https://github.com/topojson/world-atlas#file-reference).
- Current inputs are the split source in this folder and the existing Wix component `#htmlSkandiMap`. The public network facade combines the existing RPC and published Inventory catalog. The map bridge and installed receiver keep their message contracts. Deploy the Wix controllers, public modules, backend projection and host CSS through the Git integration after the builder publishes the new output. Verify viewport sizing and navigation on the published site.
- In Wix Studio, the map’s dedicated section `#section13` has the custom CSS class `skandi-compiled-viewport-host`. Host CSS from `src/styles/global.css` sizes that section, its grid and `#htmlSkandiMap` to the same viewport. Assign the class in the section’s CSS Classes panel if the section is replaced.
- Published on November 27, 2026. Wix Mobile Preview confirmed the map, zoom controls and mobile navigation fit the 390 × 739 preview. The public map filled the live viewport, and the Stockholm guide, scoped hotel list, Scandic Continental detail and return to the list worked on the published site.

The sections below record earlier map layouts and route mappings.

2026-11-12 — The accessible network directory can narrow published inventory by Country, Region/State, Destination and Area. It reads the public inventory hierarchy and keeps existing map links as a fallback. Requires coordinated Wix backend deployment and live verification.

## 2026-11-11 — Mobile map detail and presentation

The active source triplet adds the supplied responsive presentation and a dismissible, expandable mobile selection sheet. The sheet starts hidden from assistive technology and is made available only while a selection is open. Map data, routes, selection messages and the canonical public network projection are unchanged. The original reference below is historical; the source triplet is the builder input. Source and controlled browser checks do not by themselves verify the published Wix site.


## 2026-11-10 — Map controls and network overview

The map title, view modes, search, region filters and optional map key now sit in a single responsive control panel instead of overlapping independent overlays. All four map modes remain available on mobile. The large destination-list overlay and the Trusted Connections chapter moved to the compact network overview on `/about`; the existing accessible map directory and booking handoff remain. The directory is collapsed by default and opens automatically when the map cannot start. This supersedes the older in-page directory and airline-chapter descriptions below. Map records and the existing Wix bridge remain owned by the canonical public network projection. The About page controller supplies that same projection to its new overview.

## 2026-11-10 — Responsive map controls

The map title, view modes, search, country filters and optional map key are grouped in one responsive control panel. All four view modes remain available on small screens, and region buttons report their selected state to assistive technology. The existing full destination list and partner-airline section stay in place until their coordinated About-page release is ready.

## 2026-11-06 — Current atlas and public links

The live catalog includes airports and airlines in addition to destinations, hotels and routes. The Wix facade now passes all five collections through. The map uses a lighter OpenFreeMap base, retains readable geographic labels and resolves overlapping map features in one click handler. Desktop detail actions retain their handlers and hotel clusters expand with the current MapLibre API.

Selecting a pin sets `/destinations?pin=<type>:<public-key>` in the top-level Wix URL. A fresh page load restores the selection from Wix. Directory links use the same contract. Collection cards open their specific hotel at `/destinations/explore/hotel-list` using the published hotel ID. The earlier paths below are retained as history.

> Current document: `skandi-embeds/destinations/README.md`. Original reference: `HTML_REF/skandi/Our Destinations.md`.


- Source identity: `/HTML_REF/skandi/Our Destinations.md`. System: SKANDI. Complete intended source; HTML_REF is never imported at runtime.
- Page: Our Destinations; `/src/pages/Our Destinations.wfe5g.js`; route `/destinations`; Wix HTML element `#htmlSkandiMap`.
- Current role: canonical top-level destination/network discovery surface. The existing Our Network map, layout, controls, Collection and airline content are preserved. A new `See our full Destinations list` control opens an in-code full-page directory without leaving the embed.
- Directory behavior: countries are sorted A–Z; destinations are sorted A–Z within each country. Country names navigate to the existing Country route `/destinations/country?country=<slug>`. Destination names navigate to `/destinations/country/destination?country=<slug>&destination=<slug>`.
- Merge boundary: `/src/pages/Our Destinations.ctnh1.js` redirects only the bare `/destinations` index to this page. Existing query-driven destination-flow states remain bound to the unchanged destination flow so Country, Destination, Area, Hotel List and Hotel Detail behavior is preserved.
- Data owner: unchanged `backend/SKANDI_CORE/networkMap.web.js` → `networkMap.js` → `publicContent` RPC boundary → existing public Supabase content RPC. No direct browser database/provider access was added.
- Runtime contract: child `SKANDI_PUBLIC_NETWORK_MAP`, parent `SKANDI_WIX_PARENT`; existing `SKANDI_MAP_READY`, `SKANDI_MAP_REFRESH`, `SKANDI_MAP_DATA`, `SKANDI_MAP_ERROR`, navigation/state/analytics messages remain unchanged.
- Source authority: the user-supplied complete Our Network HTML dated 2026-10-13 is the visual/source baseline for this merge and supersedes older Git bytes where they differ. Existing map design, responsive behavior, IDs, message names and navigation contracts are preserved.
- Verification: **STATICALLY VERIFIED** — complete HTML parsed, IDs checked for duplicates, inline JavaScript syntax checked with Node, and the unchanged Wix page-controller/backend contract was inspected. **REQUIRES LIVE TEST** — Wix embed replacement, published map payload, navigation to live Country/Destination pages and responsive browser behavior.
- No GitHub, Wix, Google Drive or Supabase writes were performed.
- Last inspected: 2026-10-13 UTC.

## PRESERVED HISTORY

# Our Network

STATUS: IN_PROGRESS  
SLUG: /about/our-network  
WIX PAGE: Our Network.wfe5g  
AREA: SKANDI  
LIVE HTML: YES  
ELEMENT: #htmlSkandiMap  
LAST SYNCED: 2026-09-16

### COMMENT HISTORY

1. 2026-09-17 3:02 PM — “Page might be restyled, but keeping same payloads, page not syncing correctly yet” / Samuel
2. 2026-09-17 4:00 PM — “I'm re-working it” / Samuel

## CHANGE LOG

- 2026-10-13 UTC — Preserved the supplied Our Network design/map/layout and merged destination discovery into the page. Added `See our full Destinations list`, an in-code full-screen directory grouped by country with alphabetical country/destination ordering, Country-route navigation and Destination-route navigation. Existing map payload, map modes, booking handoff, Collection, airline, search, panels and responsive behavior remain unchanged.
- 2026-10-13 UTC — Bare `/destinations` is intended to redirect to this merged discovery page through the updated Our Destinations Wix controller; destination detail states remain on their existing destination-flow routes.


- 2026-10-28 UTC — Updated `skandi-embeds/destinations/skandi-destinations.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **Our Destinations** (`/destinations`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.

## COMPLETE INTENDED HTML

> The matching executable source is maintained in this page folder.


## 2026-12-11 — Destination and hotel journey

Atlas upgrade: published hierarchy and property coordinates, separate place/hotel/airport/route modes, verified Collection filter and session view restoration. Legacy network payload arrays remain unchanged in scope for About; atlas-specific arrays carry additional pins. Existing receiver and pin links retained.

The active split source supersedes historical HTML_REF presentation. No Supabase schema/data change or Wix publication is part of this source revision. Verify the live integration after publication.

## 2026-12-12 — Globe-first Explore
The default published-catalog experience now uses the existing MapLibre engine with explicit globe projection, country polygons and a compact accessible country directory. Select a country to zoom and reveal its direct published states, regions or destinations, skipping absent levels. Country guide is a separate action. Subdivision selection opens the existing scoped Explore content page; direct links do not go through the globe. Explicit legacy network pins and the About network arrays remain supported. Selected country is remembered using the existing Wix session bridge.

Boundary provenance: Natural Earth world-atlas@2.0.2 countries-110m (public-domain Natural Earth cartography); geoBoundaries gbOpen ADM1 simplified geometry from its documented metadata API, with country/type/HTTPS host/path validation and attribution. ADM1 is matched by unambiguous normalized name, with explicit Stockholm/Norrbotten county aliases. Approved published details.mapBoundary polygons take priority; no inferred tourism boundaries are drawn. Götaland and Koh Samui require approved custom geometry; absent boundaries use published coordinates or the accessible list. Missing geometry/network/WebGL cannot block content navigation. Current inventory country codes supported for ADM1 are DK, FI, GR, NO, ES, SE, TH, US; additional countries need ISO3 where not in the built-in current catalog mapping. Country and region external data are read-only; no database migration or permission change. Legacy map mode and receiver contracts remain. External attribution is Natural Earth and geoBoundaries (including underlying source licensing; USA Census public domain, Sweden CC BY 3.0 Erik Frohne/geoBoundaries, Thailand ODbL OpenStreetMap/Wambacher). Refer to https://www.geoboundaries.org/api for metadata and license details.

## 2026-12-13 — SKANDI Explore map v2

Active split source only. Supersedes the immediate subdivision-to-guide behavior in the December 12 log: clicking any published geography drills into its direct children on the globe; a separate guide action opens the existing canonical detail page. Breadcrumbs, back/reset, contextual hotel, tour/ticket, transfer, airport and flight layers, Collection filtering and previews reuse public inventory. Actual tier membership comes from the searchable Collection projection, not geographic inheritance. Product pins require their own valid coordinates; unmapped items remain discoverable in the list. Transfer cards link to the existing Travel Info transfer section; no inferred road route or operational coverage polygon. Legacy About network arrays and pin URLs remain stable. The existing receiver and #htmlSkandiMap stay unchanged.

Flight discovery filters the published directions and airlines together, rather than interpreting an alphabetically grouped route as bidirectional. Published connections are not live schedules. Flight planning asks for both airports, dates, adult and child counts/ages, validates criteria through the Wix bridge, and calls canonical startBookingSearch before opening Booking. Infant, one-way and flight+hotel planning are not included in this map form; use existing booking flows for those. No provider checkout from the map. Scope, filters and camera are remembered in existing Wix session storage; shared links include scope/layer/tier/origin/airline. Existing boundary provenance, per-session boundary caching and fallback are retained. Core new map controls have EN/SV/NO/DA/FI labels, summaries use public localized content; some legacy map/directory labels are still English. Master Page supplies currency and Collection badges. No new schema or published data changes.

Acceptance: full builder, tests/explore-globe-discovery.test.mjs and tests/explore-map-v2.test.mjs. Preview desktop and narrow mobile; drill to state/region/city/area, verify back, direct guides, actual tier membership, unmapped products, hotel clusters, directional flight discovery, share/session restoration, keyboard/modal use, WebGL fallback and canonical booking session. Live provider availability, favorite synchronization, persistent boundary hosting/cache, budget/date-based live map filters and verified transfer geometry remain subsequent work. No Wix publication or production write in this source revision.

## 2026-12-13 — Centered Explore camera repair

Fit the selected area's verified boundary (cached at rendering), or its own coordinates, then verified descendant coordinates if necessary. Use level-specific zoom, shortest longitude bounds, measured overlay padding and a single padding application in MapLibre 5.24. Never let a superseded async boundary response move the camera. Mobile control dock is height constrained. No receiver, Wix controller, backend or data changes. Verify real desktop/mobile country, region, city and area centering in Wix after the main build. Automated tests cover target bounds and viewport padding, not actual WebGL pixels.
