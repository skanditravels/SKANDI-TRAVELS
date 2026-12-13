# flight-status

## Reference documents

- [HTML_REF/skandi/Flight Status.md](references/skandi-flight-status-md/README.md)

## Carrier logos — 2026-11-27

The Flight Status and Travel Info boards use the published carrier logo selected by Inventory Control. Codeshare rows use the logo of the carrier shown on the board. Existing assets remain available as fallbacks where the feed has no inventory match. The backend and existing receiver must serve the updated build.

## Swedavia airport boards · 2026-11-28

The standalone airport board and Travel Info share the supplied Arlanda screen presentation. The Swedavia screen uses a blue bezel, yellow directional header, separate rotating codeshares and labeled mobile rows. The airport, flight number and route controls continue to use the existing Flight Status controller and compiled receiver.

Airport lookups for Swedavia IATA or ICAO codes use FlightInfo v2 through the existing Flight Status facade. The board follows the Swedish local date, shows the feed update time when provided and uses Swedavia's passenger remarks. Confirmed Swedavia departures and arrivals show gates, terminals, codeshares and baggage belts when those fields are supplied.

The Swedavia key is read from `SWEDAVIA_FLIGHT_INFO_SUBSCRIPTION_KEY` in Wix Secrets Manager. A feed error can fall back to AirLabs and is identified on the board. AirLabs continues to serve other airports and flight-number and route lookups. The Wix page controller and message names are the same.

## Full-width carrier logos · 2026-11-28

Both boards look up the public Inventory Control airline by IATA code and use its selected logo and brand color. Wix image and vector references resolve to their public media URLs. The artwork keeps its proportions on a full-width colored field. A missing or failed image uses the existing carrier artwork when available and then displays the IATA code. Codeshares keep the mark of the carrier shown on the row.

## Logo fit and schedule snapshots · 2026-11-28

Both boards use compact rows and wider carrier fields. The full artwork keeps its proportions and original colors. Transparent artwork sits on white, and a solid asset with a matching edge color extends that color to the field. Existing light-wordmark fallback assets use their colored background to remain readable.

Swedavia airport results load departures and arrivals in one board response. Switching direction reuses the response for that airport and date. Neither public board polls the provider while open. Changing the airport or date loads a new board. Flight Status supports Swedavia schedules from today through 90 days ahead, subject to the published schedule for the airport. Future Swedavia dates keep a Swedavia error or empty result rather than substituting today's AirLabs data. See [Swedavia FlightInfo v2](https://apideveloper.swedavia.se/content/Using_the_FlightInfo_API.pdf).


## 2026-12-11 — Universal SKANDI FIDS and Brandfetch

The shared airport-fids CSS and renderer now apply the Arlanda monitor design to all public airport boards, with navy (#1D2244), deep blue-teal rows, pale aqua destinations and gate emphasis, amber disruption warnings and red cancellations. All boards retain the separate codeshare column, compact airline wordmark, local clock and labeled mobile layout. Flight Status flight-number and route searches use the same monitor styling with route and departure/arrival context. The Swedavia date window, dual-direction snapshots and future schedules remain provider-specific; AirLabs continues for other airport and flight/route requests. A scheduled time passing does not itself establish a completed flight. No sample flights or inferred boarding calls are introduced.

Brandfetch's browser Logo API uses the published airline's official website from Inventory Control. The shared public inventoryMedia helper produces a light-background wordmark URL using the public Logo API client ID, not an API secret or a transient MCP credential. Flight boards prefer Brandfetch, then the existing approved inventory/provider asset, then the historical fallback and finally the carrier code. Marketing and operating carriers are independently resolved. Published airline directory projections retain curated inventory media and use the Logo API when no approved asset exists. Logo URLs are display-only and are not downloaded, stored as asset files, or sampled with canvas. Browser referrer policy is origin. No provider feed, credential, schema, or inventory publication changes. Read-only check: 23 of 24 published airlines have a website. Unmapped carriers use the existing fallback. Validate actual CDN authorization and browser rendering in Wix Preview. Full Brand API asset import, Media Control brand search, commerce and VOY integrations are separate work; the MCP connection is not a deployed Wix server connection.

Wix synchronization: src/public/inventoryMedia.js, src/backend/SKANDI_CORE/publicContentInventoryProjection.js and src/backend/SKANDI_CORE/flightStatus.js. Existing HTML receivers and page controllers unchanged. 

## 2026-12-11 — City/IATA and clean monitor

The common FIDS place formatter uses uppercase CITY/IATA, including the selected airport header and both endpoints of route results. Published airport geography takes precedence; the existing cached AirLabs airport geography supplies missing feed cities, with a bounded timeout. A missing city falls back to the reported airport label and code, or the known code alone. No location is fabricated. All screens preserve the original Arlanda order: time, to/from, airline, flight, codeshare, terminal, remarks, gate/belt. The lower information strip and reflection are removed; feed metadata and future-schedule actions are in the header, earlier flights above the list. Existing Brandfetch and provider handling are retained. The current receiver remains unchanged; synchronize the full backend/SKANDI_CORE/flightStatus.js for the city enrichment after the build.


## 2026-12-11 — Airline FIDS logo placement / INFO & LOG

The FIDS-specific airline media placement now takes precedence over Brandfetch and standard airline artwork, resolving marketing and operating carriers independently. Shared logo tiles use centered cover without padding or max-size restrictions, preserving the supplied opaque image background. The asset may be cropped at different viewport widths. Existing fallbacks, provider feeds and receivers remain unchanged.

Live Wix rendering and save/publication must be verified independently of compilation.

## 2026-12-11 — Airport-only FIDS / INFO & LOG

Airport selection is inside the display module. Standalone airport suggestions load the current service-day board automatically; the Show board action refreshes the current airport. The customer date, flight-number and route selectors are removed from standalone FIDS; earlier-flight visibility and arrivals/departures remain. Travel Info FIDS has an embedded airport selector which opens the corresponding airport guide in Flight Info, retaining direction, and no future-schedule control. Separate airport journey flight lookup forms remain unchanged. The internal date and existing provider message contract are retained; Swedavia uses Swedish service day. Old deep-link dates do not override the current board. Existing shared logo rendering, Wix controllers, backend and receiver are unchanged. Verify the generated desktop/mobile builds and live Wix receiver independently.

## 2026-12-11 — Integrated FIDS airport branding / INFO & LOG

Both public FIDS screens share a native airport dropdown populated from the existing published airport directory, sorted by city/IATA, with no free-text, date, Show board or Clear action. The selected airport immediately loads the current board; a linked airport must resolve to the published directory. Departures/Arrivals is adjacent to and left of the airport's approved logo at the right edge. Existing canonical directory artwork (standalone directory logoUrl, Travel Info logo/logoUrl) is used, with IATA fallback on absent or failed images. The logo preserves its proportions; no new assets or provider calls. Mobile places the airport dropdown above the direction and logo row. Separate airport journey lookup, provider, controller and receiver contracts remain unchanged. The standalone directory currently supplies its approved thumbnail/icon brand projection, which may differ from the full wordmark used in Travel Info. Live Wix verification remains required.

## 2026-12-11 — Duffel destination identity and FIDS directory repair

FIDS resolves missing city and airport names with exact IATA matches from the existing Duffel place search, including nested city airports. Existing city labels remain authoritative; AirLabs cached geography and airport/IATA names are fallbacks. Bounded concurrent lookup and per-code caching preserve live board availability; no inventory airport is automatically created. The dedicated airline directory table was missing from the server-only Supabase REST allowlist, causing SUPABASE_OBJECT_NOT_ALLOWED before database access. Registered only inventory_fids_airlines; database permissions and RLS remain unchanged. Imports now require a confirmed returned row. Synchronize the changed Wix runtime files together, verify staff lookup/import and both FIDS displays in preview. No new receiver needed.

## 2026-12-11 — Current-time FIDS / INFO & LOG

Both public airport boards use shared operating-flight/codeshare grouping scoped to route and scheduled occurrence, with earlier movements collapsed by default. Compare actual/estimated/scheduled instants (cancelled/diverted use scheduled time) against the current minute; display airport-local scheduled time and retain the provider's status. Unverifiable timestamps are not interpreted in the viewer's browser zone. Airport selection, direction and airport branding use matching control heights; visible flight totals and live monitor clocks are removed. Existing receiver, provider bridge, logo ownership and historical source references remain unchanged. No database or Wix runtime changes are required for this source-only revision. Verify live layouts and provider responses after the builder publishes.


## FIDS live runtime recovery — INFO / LOG (2026-12-11)

The canonical flightStatus core now runs optional airline branding and destination-city enrichment independently and bounds branding lookup. AirLabs live/detail lookups are bounded; schedule pagination preserves already received pages if a later request fails or exceeds its time budget and labels partial results. An initial provider failure remains a failure. Swedavia selected-day data is retained and labeled partial if the adjacent UTC-day request fails, including overnight; future Swedavia availability is not replaced by current AirLabs data. Existing flight identity, status, codeshare grouping, time formatting and provider precedence are unchanged. No invented flights, no receiver/controller changes, no credential edits. The exact live provider failure remains unconfirmed pending Wix and real-provider acceptance. The same core serves Travel Info.


## 2026-12-13 — Flight Status monitor modernization / INFO & LOG

Active sources: flight-status.html, flight-status.js, flight-status.css, shared airport-fids.js and airport-fids.css. The compiler generates dist/flight-status/index.html. Do not edit generated output or overwrite active source with retained HTML_REF. The standalone board remains a div-based ARIA table, with the same rowgroup, data-flight-key, data-fids-column, airport selector, direction controls, provider messages, airport/day snapshot logic and 3.5-second codeshare text cycle. The existing 15-second local minute/day check also refreshes the dual clock; no additional flight-feed polling. The filter searches the currently loaded flights, including earlier movements during filtering, without calling providers. Row drawers use click/Enter/Space and keep one expanded flight across rerenders within the same airport/date/direction. Urgency and GIDS remarks are derived from returned status, not elapsed time. Kiosk hides the compiled header/footer (including newsletter), mobile nav and support chrome, not separate native Wix controls outside the receiver. Escape from kiosk via its retained toggle.

Only the standalone monitor uses fixed 140 × 28 banner slots and the new styling. Existing approved FIDS / theme / provider / standard logo fallback URLs remain authoritative, with contain rather than cover and a same-size IATA text fallback; no confirmed repository airline SVG/PNG directory was found. Do not introduce unverified root-relative asset paths in the receiver. Alliance text only where supplied; no invented alliance imagery.

Both public FIDS screens share the naming function: canonical published airport display metadata (explicit fidsDisplayName when present, then metroCity/city/locationCity/title) precedes the backend display-only fidsPlaceLabel. The latter derives the requested explicit metro overrides, exact Duffel IATA/metro match, or cached AirLabs city and metropolitan code; a missing metro code does not imply a multi-airport city. The airport code suffix is separated by single spaces around a slash. Unknown labels fall back to provider name or code. Existing operational city/airport fields and all inventory rows remain intact; no schema or data changes. Canonical inventory_details metadata is read only; fidsDisplayName is optional and no new editor field is introduced.

Wix runtime synchronization after review: src/backend/SKANDI_CORE/flightStatus.js and src/backend/SKANDI_CORE/publicContentInventoryProjection.js. Existing page controller #flightStatusEmbed, facade, route and universal receiver are unchanged. Validate the branch via the existing pull-request website-builder workflow; publication of dist and live Wix acceptance are separate, and main may have Wix autopublish enabled. Do not merge/publish without authorization. Check desktop and phone widths, drawer focus and filter retention, live provider labels and logo fallbacks, DST/local clock and kiosk exit in Wix preview.
