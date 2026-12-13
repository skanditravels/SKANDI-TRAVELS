# INFO / LOG — Hotel List

## 2026-12-09 — SKANDI Transfer coverage on property details

The existing Hotel List route and #hotelsEmbed now show SKANDI Transfer in Location & policies for eligible published transfer products, including the public meeting point, airport and a link to the existing Travel Info transfer guide. The backend Destination Flow catalog reuses getPublicSkandiTransferCoverageCore in publicContentInventoryProjection.js. Eligibility requires the published product and airport, matching airport reference/IATA, inbound or roundtrip direction, booking-enabled non-request-only SKANDI ownership, a target area/destination and public meeting point. The hotel must have the confirmed airport and direct, explicit or published area/city/destination ancestry match. The cached catalog carries only guide IDs, airport and meeting-point text; destinationContent.js resolves the localized title from published records. EN/SV/NO/DA/FI labels; other configured languages fall back to English labels. No price, date-specific availability or purchase claim. On a discovery read failure the section explicitly reports unavailability; no match produces no card. Existing hotel booking, provider mappings and navigation are unchanged. Publish the matching generated hotel-list and Travel Info builds using existing receivers; synchronize backend/SKANDI_CORE/destinationFlow.js, backend/SKANDI_CORE/publicContentInventoryProjection.js and public/destinationContent.js. No schema or live data change. Read-only database inspection found two matched published hotels (ARN and MCO), and no future dated rows for any of the three published transfers. Live Wix verification remains required.


## 2026-11-30 Travel planning update

The hotel list shows the locations and online booking flags present in the published catalog. A retained Wix embed restores scoped filters and scroll when returning from a property. A property shows photos when linked and offers the scoped list when online booking is unavailable. Rates and terms remain sourced from the existing booking provider flow.

## 2026-11-30 Room photos

Room cards use published Inventory images assigned to their room. The detail view opens on the primary image and provides thumbnails and previous/next controls when more photos are linked. An existing room image is the fallback. The property-wide Photos section and hotel booking continue to use their existing sources and controls.

The Destination Flow backend reads Room Link metadata only for active images already listed in the published hotel catalog. The public hotel page resolves selling configuration links through Physical Link and continues to recognize older links by room ID, code, or name.

## 2026-11-28 Hotel scopes and metadata

The list resolves the same optional geographic levels as Explore. A property retains the full scope in its canonical route and exposes its Inventory metadata in the Wix page head.


## 2026-11-27 — Scoped hotel list and property guide

- The list uses the published country, region or state, destination and area. Direct property visits resolve the published Inventory ID. Breadcrumbs link to each published place and back to the scoped hotel list.
- Card and breadcrumb links update the URL and request the selected list or property immediately in the existing embed. Wix location events also refresh the selected view on browser navigation.
- A shared Explore and Hotels layout keeps the property name, location and availability at the top. Overview, rooms, facilities, location and policies, and photos appear when the property has that information. The existing Inventory media choices, dates, party fields, optional flights and Duffel booking handoff remain the owners of their respective content and actions.
- The page continues to use `#hotelsEmbed` and the existing receiver. The notes below record the initial route and property implementation.

- Route `/destinations/explore/hotel-list`, registered in `src/public/siteMap.js`.
- Wix HTML component `#hotelsEmbed`. `Hotel List.iqhpp.js` binds the existing destination flow bridge for this route. The shared receiver loads the generated Hotel List build.
- The supplied Area Hotels reference informs the list layout. The current embed uses global chrome and published inventory, including the catalog's images, property information and scopes. The supplied preview properties and preview prices were excluded.
- Direct hotel links carry the published property ID and readable slug. Country, destination and area query parameters scope the hotel directory. The same route renders a selected property's detail view when opened from a link.
- Detail and list booking controls use the canonical `/booking` session handoff. A mapped hotel is searched by its Duffel accommodation ID. Add flights supplies the origin and uses the property's linked airport. Unlinked hotels keep their published detail and show “Booking not available.”
- 2026-11-06 — Added the route, listing, property detail, filters, canonical search handoff and links from Explore and the atlas. The original entry identified `#areaHotelsHtml` as the component; the later verification below supersedes that identification. Live booking requires a verified Duffel hotel mapping.
- 2026-11-07 — Wix Studio identifies `#areaHotelsHtml` as the page and `#hotelsEmbed` as its HTML component. Corrected the route and controller binding to the component. Expanded the property detail presentation using published inventory, including rooms, amenities and policies.


## 2026-12-11 — Collection thumbnail branding

Hotel list cards show a corner SVG only when the canonical destination DTO reports an active collection tier. Assets are supplied by Master Page. No new receiver or component IDs; synchronize destinationContent.js and the normal generated embed build. Legacy tier labels do not confer badges.


## 2026-12-11 — Destination and hotel journey

Hotel discovery upgrade: public preview projection, exact provider accommodation identity, scoped browsing and existing booking handoff, catalog facets, up to three comparison properties, retained criteria, photo gallery and share action, separate conditional dining, pools, facilities, location and policies. Existing component and receiver unchanged. Rates remain in the existing booking offer flow.

The active split source supersedes historical HTML_REF presentation. No Supabase schema/data change or Wix publication is part of this source revision. Verify the live integration after publication.

## 2026-12-12 — Local location maps
City, legacy destination, area and hotel content includes a shared lazy interactive MapLibre location section sourced from published catalog coordinates. Country/state/region content uses child destination cards instead of a second full map. Hotels display precise property coordinates when available; missing property positions are explicitly identified and never replaced by parent coordinates. Related catalog locations are bounded to the selected scope; map failures retain accessible links to the verified coordinates. Existing booking, routing and receiver contracts remain. No live deployment or Supabase write is part of this change.
