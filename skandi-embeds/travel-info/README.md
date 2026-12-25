# travel-info

## 2026-12-10 — Staff-only product guide previews

The actual Travel Info renderer accepts a separate parent-only preview protocol only inside a marked, sandboxed Inventory Control preview frame. The authenticated Inventory Control facade supplies the canonical projected draft guide for hotels, transfers, tours, activities and tickets. The preview does not request live services, send navigation/support/booking actions, or write public inventory. No draft is added to the public library. The normal customer bootstrapping and receiver remain unchanged. Airline and airport guides and provider-backed sections are outside this increment. Deploy the matching compiled Travel Info and Inventory Control builds and backend facade together; verify draft/public render parity in authenticated Wix.

## 2026-12-10 — Airport flight finder

Airport Information groups published guides by their published city or metro area and gives airport codes priority in the list. Each airport opens with Departing, Arriving and Connecting views. Connecting shows two independent flight searches and the published connection instructions. The airport guide keeps its terminal, service, transport, route and flight board tabs. Pointer and keyboard events bind to the persistent detail container so an airport context refresh can replace the content without losing its controls.

Flight lookup uses the existing Flight Status dispatcher to request the airport and travel date. The embed matches the marketed or operating number and codeshares against the airport, direction and local service date. Swedavia provides its date-scoped schedule. AirLabs provides the flights in its current tracking and timetable window. Display the most recent provider timestamp when supplied and the retrieval time otherwise. The airport fallback board displays provider boarding and final-call reports and removes clock-based guesses. Choosing security wait times from a flight filters the existing Swedavia checkpoint view by the reported terminal.

Use My Trips opens the existing member-owned trip panel. Its airport links prefill the booked flight, and arrival cards display pickup details when a booked inbound transfer carries the same airport and service date. These details clear when the member signs out. The published airport record can supply an official airport map link. The pilot links were verified with [Swedavia](https://www.swedavia.com/arlanda/finding-your-way-at-the-airport/) and the [Port Authority](https://www.jfkairport.com/explore-jfk/airport-map). The terminal directory prefers the linked airline's published short name, then its title. Review the BA record and configured terminal assignments in Inventory Control for any stale labels or assignments.

Use the established Travel Info receiver. Sync `src/pages/Travel Info.m43d6.js` and the complete `flightStatus.js`, `publicContentInventoryProjection.js`, `inventoryTravelGuide.js` and `customerProfile.js` modules under `src/backend/SKANDI_CORE/` together through the Wix Git integration. The embed displays its existing flight board link until the updated Wix controller advertises lookup support. After publishing, test ARN and JFK on a phone and desktop, including a missed search, an arrival codeshare, both connecting legs, terminal-specific security waits and a signed-in arrival with a confirmed transfer.

## 2026-12-09 — Shared property transfer coverage

The previous direct/explicit matching is extended to a bounded, cycle-safe published AREA/CITY/DESTINATION parent chain. The same canonical backend service now supplies Destination Flow hotel details; independent transport and provider context remain unchanged. No name matching, speculative coverage, pricing or live booking claim. Existing receiver and bridge remain unchanged. Synchronize the complete publicContentInventoryProjection.js and corresponding Destination Flow changes. No schema or live data mutation.


## 2026-12-09 — Published SKANDI Transfer discovery

The airport Getting there tab prioritizes a SKANDI Transfer card sourced from the existing public inventory projection. Hotel guides in Travel Info show the same card only when the hotel has the matching nearest airport and a direct parent or explicit destination/area match. A service must be in the published public inventory view, active, customer-visible, booking-enabled, not request-only, use the existing SKANDI or SKANDI_OWN_TRANSFER_SERVICE source, have a matching airport ID and IATA, an inbound/roundtrip direction, a destination/area and a meeting point. Only the public ID, localized title, airport code and public meeting point are sent in the card projection; no operating controls, costs, prices, dated availability or staffing details are exposed. Guide links reuse /travel-info?section=transfers&item=… and the existing navigation bridge. EN/SV/NO/DA/FI labels and advisory are supported; saved meeting-point text is used as supplied. Hidden, disabled and unmatched records have no card. Transfer-specific read failures instead show a localized unavailable state; the rest of Travel Info remains usable. Existing commerce links are deduplicated only by exact matching product ID. A read-only database check confirmed one directly matched published hotel each for ARN and MCO, and none for JFK. Independent transport and existing airport feeds remain unchanged. The additional read uses verified existing tables/columns; no database changes. The published-source check found ARN, JFK and MCO records that match the eligibility criteria; actual customer rendering and booking availability are unverified. Hotel ancestry beyond direct/explicit matches, the separate destination hotel-detail page and booking/My Trips integration are not part of this change. Synchronize the complete `src/backend/SKANDI_CORE/publicContentInventoryProjection.js` with Wix and use the existing Travel Info receiver after CI.


## 2026-12-08 — Airlines by terminal

Airport Terminals & check-in now includes a responsive Airlines by terminal card sourced from Inventory Control's terminal-airline assignments. Both the base public Travel Info payload and its canonical overlay resolve only published, active, customer-visible airline records. The overlay uses approved airline media and current names/IATA codes; no stored airline name copies or hardcoded logos. Airline buttons use the existing Travel Info navigation contract and link to the relevant airline guide. Heading and advisory are translated EN/SV/NO/DA/FI. Empty/unresolved assignments do not produce a misleading directory; existing terminal descriptions and Swedavia/flight-status services remain intact. This is a staff-maintained operating-carrier directory, not real-time flight terminal confirmation. No receiver, page binding, route, or Wix UI change is required.


## 2026-12-04 — Mobile Travel Info presentation correction

Following the live mobile screenshot of PR #164, the landing page now uses a compact Travel Info title, four unboxed primary shortcuts, a single expandable trip entry, an early single-row directory navigation, compact journey filters only within Travel Help, and a clean white guide list. Assistance and insurance remain accessible through the search and support actions. Mobile top spacing and bottom scroll clearance account for native chrome and the existing Alexandra launcher. All existing receiver IDs, guide data ownership, provider actions, trip authentication and backend contracts are preserved. No shared global launcher or Wix host styles are modified; native status-bar blending and exact floating-launcher placement need live device verification. No new image URLs have been hardcoded; existing approved inventory media remains in guide results and detail pages. This presentation supersedes the landing styling described below. Existing receiver: no replacement HTML or Velo changes for this correction. GitHub CI and live mobile rendering must be verified independently.

## 2026-12-04 — Travel Info concierge upgrade (source release)

The active travel-info HTML/CSS/JS now provides a journey-oriented landing page, multilingual shortcut and search labels (EN/SV/NO/DA/FI), direct carrier-topic results and shareable guide tabs. Airline guides use published Inventory Control content, public airline relationships, structured boarding and baggage data, cabin descriptions and existing approved media. Existing provider feeds, aircraft walkaround and route registry are retained. Missing data is shown as unavailable; general fare policies are not represented as purchased allowances.

The opt-in signed-in trip panel uses the existing customer-profile ownership chain and read-only Duffel order/stay methods. Its member-only projection excludes passenger names, contact details, PNRs, payment amounts and provider IDs. It exposes confirmed per-traveler baggage and booked component instructions; it does not create/link profiles, persist trip data or change bookings. Alexandra receives the selected public guide URL when starting a new session; ongoing/resumed sessions remain intact. No schema changes.

Deploy the generated Travel Info build using the existing receiver. Sync these complete Wix source files through the established repository workflow before publishing: `src/pages/Travel Info.m43d6.js`, `src/backend/SKANDI_CORE/publicContentInventoryProjection.js`, `src/backend/SKANDI_CORE/customerProfile.js`, `src/backend/SKANDI_CORE/customerProfile.web.js`, `src/public/alexandraGlobalBridge.js`. No new receiver or standalone widget HTML is required. This source change supersedes the earlier Travel Info presentation notes below, not their historical records. Verify CI, Wix guest/member trip states, airport feeds, language switching and Alexandra in the live environment before claiming production readiness. Source policy text remains in its supplied language unless localized inventory exists. Additional cabin imagery, route-specific structured rules and airport maps require approved content.

## 2026-11-30 Travel planning update

Travel Info now puts Flight status in the same shortcut group as baggage and entry tools. The trip-stage shortcuts use the published Travel Help groups and keep the directory filter in sync. Airline, airport and product guide links use the existing section and item URL. Airport departures and arrivals open the existing scoped Flight Status route. Provider payloads and freshness rules are unchanged.

## Reference documents

- [HTML_REF/skandi/Travel Info.md](references/skandi-travel-info-md/README.md)

## Change log

- 2026-11-05 — Transfer links open the existing Transfer Information directory using the canonical Travel Info query view. The Wix page controller passes the requested section to the embed; airport context is retained in links. The legacy `/transfers` Wix redirect, publishing and live verification remain outstanding.

- 2026-11-07 — Expanded the canonical published-inventory projection with public hotel amenities, room details, board, policies and practical tour and transfer information. Internal notes and supplier-only fields are excluded. Existing Travel Info sections remain authoritative when already supplied. Live verification requires publication.

## INFO / LOG — 2026-11-11

2026-11-11 — Integrated the supplied responsive layout, searchable airline baggage finder and mobile cabin/walkthrough enhancements. Baggage is read only from the existing published-airline payload; absent details remain unavailable. The page-specific Alexandra launcher was removed, while existing support links remain. Source-tested; live inventory and Wix verification remain required.


## INFO / LOG — 2026-11-27

- Reviewed the live SAS guide and A350-900 aircraft entry. The guide now shows one fare's baggage allowance alongside route-level check-in deadlines. Cabin classes and onboard services have their own tab. The fleet list shows model names.
- Walkaround is a single camera with an aircraft and scene selector. Move points follow staff-authored links. Notes and seat-row close-ups open in the camera. The Previous view control restores the scene and its camera position. Historic cabin images, scene links, and points are read from the same aircraft bundle. A point's coordinates match the full primary image at every width.
- The active sources are the Travel Info triplet and its existing script companions. Aircraft messages use the request ID and airline key returned by the existing Travel Info Wix controller. The response uses the public aircraft facade and published inventory.

- Wix Preview exposed an older SAS link whose label named a different cabin from its destination. Movement controls now use the linked scene title. Matching scene names receive view numbers so customers can distinguish the options.

### Travel Info directory and guides

- 2026-11-27 — The live directory repeated several navigation sections. Opening a hotel guide reproduced a renderer error that also affected the shared transfer, tour, activity, ticket and help views. The active embed uses one search and one category directory. Travel help can be filtered by trip stage.
- Airports group published information under Terminals & check-in, Getting there, Airport services and Flight Info. The Flight Info tab still requests departures and arrivals through the existing Wix controller. Stay times and address, transfer pickup and timing, experience meeting points and ticket entry rules appear at the top of their respective guides when published.
- Hotels, transfers, tours, activities and tickets come from the published Inventory Control projection. Help content comes from the existing Travel Help topics and articles. Staff set airport guide details in Airport guide, hotels in Property Director, and transfer and experience details in Product details.
- Release through the existing Travel Info and Inventory Control receivers. Publish `src/backend/SKANDI_CORE/publicContentInventoryProjection.js` from the linked Wix code branch for additional details already stored in inventory, including hotel addresses and tour meeting points. Verify an airport departure and arrival, a hotel, a transfer and a help article in Wix after publication.

### Inventory branding

- The carrier or airport guide displays the selected Logo. The directory and search use the selected Thumbnail. A custom logo also works as a compact mark when there is no custom thumbnail. Logo and thumbnail assets are kept out of the guide's hero image selection.
- The Flight Info board uses the same published carrier branding as Flight Status. Hotel and other product directory cards use the assigned thumbnail from Inventory Control. Existing receivers serve the compiled pages.

### Swedavia airport information · 2026-11-28

- Direct flights is the route list for guides with that tab. Guides without the tab can show their published Destinations served details.
- The supplied Arlanda screen is the design reference for the Swedavia Flight Info tab. The page shares `flight-status/airport-fids.css` and `flight-status/airport-fids.js` with the standalone board. The eight columns read Time, To/From, Airline, Flight, Codeshare, Terminal, Remarks and Gate/Belt. At narrow widths each flight displays as a labeled card. The existing receiver loads the compiled presentation.

- Published Swedavia guides group information under Terminals & security, Flight Info, Eat, shop & services, Getting there and Direct flights. The venue directory filters by category, terminal, security area and search terms. Direct flights filter by city, airport code and airline. Both directories open with up to 12 results and a Show more control. The parking block sends travelers to Swedavia to check availability for their dates.
- Swedavia FlightInfo v2 supplies airport boards for all ten supported airports. Travel Info and the standalone Flight Status page share the same provider selection. Swedavia results use the airport's local date and time, official remarks, codeshares, terminals, departure gates and arrival baggage belts. The board identifies an AirLabs fallback when Swedavia is unavailable. AirLabs also serves airports outside Swedavia and standalone flight-number and route lookups.
- Published airport records, destination names when available and SKANDI media come from Inventory Control. Swedavia supplies the venue and route lists and official board data.
- WaitTime v2 covers ARN, BMA and GOT. The wait panel requests the feed when opened or refreshed, uses airport-local time, and displays only estimates with a measurement from the past five minutes. Provider overflow suppresses the estimate. The backend shares one request per endpoint per Wix runtime during the one-minute wait cache. AirportInfo responses are cached for 10–60 minutes and available provider languages for six hours. See the [Swedavia API guides](https://apideveloper.swedavia.se/documentation) and [subscription usage limits](https://apideveloper.swedavia.se/faq).
- The existing page controller handles `TRAVEL_INFO_SWEDAVIA_REQUEST` and replies with `TRAVEL_INFO_SWEDAVIA_RESULT` using the same request ID, airport, language and scope. `src/backend/SKANDI_CORE/swedaviaAirports.web.js` allows public reads through the fixed airport and endpoint allowlists in `swedaviaAirports.js`. It fetches provider data on demand without storing it in Supabase.
- Wix Secrets Manager provides `SWEDAVIA_AIRPORT_INFO_SUBSCRIPTION_KEY`, `SWEDAVIA_WAIT_TIME_SUBSCRIPTION_KEY` and `SWEDAVIA_FLIGHT_INFO_SUBSCRIPTION_KEY` for the three Swedavia products. The labels are server-side lookups. To release the directories and official board, sync `src/backend/SKANDI_CORE/swedaviaAirports.js` and `src/backend/SKANDI_CORE/flightStatus.js` through the existing Wix Git integration and publish. Both existing receivers load the generated HTML from the standard builder. Verify arrivals, departures and the provider source on the live site.

### Airport guide visuals and country filters · 2026-11-28

- Direct flights groups current Swedavia routes by destination country, then sorts destinations within each group. The country selector and A–Z index work with the city, airport code and airline filters. Inventory Control provides the preferred airport details. A cached AirLabs airport directory fills in missing country, airport and city data. Airports with unresolved geography remain visible in their own group.
- The airport guide uses its published hero artwork and adds illustrated navigation and venue cards. Restaurants prefer an active public Media Control image in category `AIRPORT_RESTAURANT_LOGO` with the venue name in the Brand field. The guide also displays identifiable logos and venue photos supplied by Swedavia. A venue icon remains visible when imagery is unavailable.
- The existing Wix page messages and component ID carry the new country and image fields. Publish the synced backend code alongside the generated frontend through the existing Git integration.

### Airport board loading and layout · 2026-11-28

The Flight Info tab loads a Swedavia snapshot once for the airport, with departures and arrivals held in the page. The local clock and codeshare display can update from that snapshot. Future flights opens the same airport and direction on Flight Status, starting with tomorrow's schedule. The shared board displays full-size, unfiltered logos in wider fields and uses shorter rows. The existing receiver picks up the compiled changes. The two Wix controllers and Flight Status and Swedavia cores must be published for bundled board results and future dates.


## 2026-12-11 — Universal SKANDI FIDS and Brandfetch

The shared airport-fids CSS and renderer now apply the Arlanda monitor design to all public airport boards, with navy (#1D2244), deep blue-teal rows, pale aqua destinations and gate emphasis, amber disruption warnings and red cancellations. All boards retain the separate codeshare column, compact airline wordmark, local clock and labeled mobile layout. Flight Status flight-number and route searches use the same monitor styling with route and departure/arrival context. The Swedavia date window, dual-direction snapshots and future schedules remain provider-specific; AirLabs continues for other airport and flight/route requests. A scheduled time passing does not itself establish a completed flight. No sample flights or inferred boarding calls are introduced.

Brandfetch's browser Logo API uses the published airline's official website from Inventory Control. The shared public inventoryMedia helper produces a light-background wordmark URL using the public Logo API client ID, not an API secret or a transient MCP credential. Flight boards prefer Brandfetch, then the existing approved inventory/provider asset, then the historical fallback and finally the carrier code. Marketing and operating carriers are independently resolved. Published airline directory projections retain curated inventory media and use the Logo API when no approved asset exists. Logo URLs are display-only and are not downloaded, stored as asset files, or sampled with canvas. Browser referrer policy is origin. No provider feed, credential, schema, or inventory publication changes. Read-only check: 23 of 24 published airlines have a website. Unmapped carriers use the existing fallback. Validate actual CDN authorization and browser rendering in Wix Preview. Full Brand API asset import, Media Control brand search, commerce and VOY integrations are separate work; the MCP connection is not a deployed Wix server connection.

Wix synchronization: src/public/inventoryMedia.js, src/backend/SKANDI_CORE/publicContentInventoryProjection.js and src/backend/SKANDI_CORE/flightStatus.js. Existing HTML receivers and page controllers unchanged. 

## 2026-12-11 — City/IATA and clean monitor

The common FIDS place formatter uses uppercase CITY/IATA, including the selected airport header and both endpoints of route results. Published airport geography takes precedence; the existing cached AirLabs airport geography supplies missing feed cities, with a bounded timeout. A missing city falls back to the reported airport label and code, or the known code alone. No location is fabricated. All screens preserve the original Arlanda order: time, to/from, airline, flight, codeshare, terminal, remarks, gate/belt. The lower information strip and reflection are removed; feed metadata and future-schedule actions are in the header, earlier flights above the list. Existing Brandfetch and provider handling are retained. The current receiver remains unchanged; synchronize the full backend/SKANDI_CORE/flightStatus.js for the city enrichment after the build.


## 2026-12-11 — Airline FIDS logo placement / INFO & LOG

The airport Flight Info board uses the new FIDS_LOGO placement from published airline media, resolving the operating carrier independently. All logo tiles use the shared full-bleed cover styling; no additional receiver or page controller is needed. The airline draft preview uses the same board styles.

Live Wix rendering and save/publication must be verified independently of compilation.

## 2026-12-11 — Airport-only FIDS / INFO & LOG

Airport selection is inside the display module. Standalone airport suggestions load the current service-day board automatically; the Show board action refreshes the current airport. The customer date, flight-number and route selectors are removed from standalone FIDS; earlier-flight visibility and arrivals/departures remain. Travel Info FIDS has an embedded airport selector which opens the corresponding airport guide in Flight Info, retaining direction, and no future-schedule control. Separate airport journey flight lookup forms remain unchanged. The internal date and existing provider message contract are retained; Swedavia uses Swedish service day. Old deep-link dates do not override the current board. Existing shared logo rendering, Wix controllers, backend and receiver are unchanged. Verify the generated desktop/mobile builds and live Wix receiver independently.

## 2026-12-11 — Integrated FIDS airport branding / INFO & LOG

Both public FIDS screens share a native airport dropdown populated from the existing published airport directory, sorted by city/IATA, with no free-text, date, Show board or Clear action. The selected airport immediately loads the current board; a linked airport must resolve to the published directory. Departures/Arrivals is adjacent to and left of the airport's approved logo at the right edge. Existing canonical directory artwork (standalone directory logoUrl, Travel Info logo/logoUrl) is used, with IATA fallback on absent or failed images. The logo preserves its proportions; no new assets or provider calls. Mobile places the airport dropdown above the direction and logo row. Separate airport journey lookup, provider, controller and receiver contracts remain unchanged. The standalone directory currently supplies its approved thumbnail/icon brand projection, which may differ from the full wordmark used in Travel Info. Live Wix verification remains required.

## 2026-12-11 — Current-time FIDS / INFO & LOG

Both public airport boards use shared operating-flight/codeshare grouping scoped to route and scheduled occurrence, with earlier movements collapsed by default. Compare actual/estimated/scheduled instants (cancelled/diverted use scheduled time) against the current minute; display airport-local scheduled time and retain the provider's status. Unverifiable timestamps are not interpreted in the viewer's browser zone. Airport selection, direction and airport branding use matching control heights; visible flight totals and live monitor clocks are removed. Existing receiver, provider bridge, logo ownership and historical source references remain unchanged. No database or Wix runtime changes are required for this source-only revision. Verify live layouts and provider responses after the builder publishes.

## INFO / LOG — Airport Director Phase 05 (2026-12-11)
Airport services consume the existing public Inventory Control projection, now including shopping, amenities and accessibility; linked hotels and lounge airlines resolve from published references and opening schedules are formatted by the server. Swedavia live service and FIDS integrations remain independently provider-owned. Existing narrative content is preserved.


## FIDS live runtime recovery — INFO / LOG (2026-12-11)

Both airport Flight Info and standalone Flight Status reuse the repaired canonical flightStatus and swedaviaAirports cores. Valid provider flights survive optional airline/city lookup failures and partial schedule/overnight responses. No changes to airport guide ownership, existing public bindings, receiver, database data or permissions. Verify ARN arrivals/departures and a non-Swedavia airport such as JFK in Wix Preview after synchronizing backend modules; existing provider credentials and entitlements must be checked in Wix if the feed remains unavailable.

### INFO / LOG · 2026-12-25 · Guided Walkaround

The existing part-03 React camera follows the starting scene and its explicit forward chain for the route strip. It stops on cycles and unavailable scenes. Side views use saved point links. Movement uses a temporary outgoing still until the destination loads, with walk, turn, dissolve, return, day/night, open, close and comparison presets. Motion follows the device preference at startup and can be disabled. The scene selector, previous view, keyboard, zoom, panorama and point list remain available. There is no inferred seat map.

Measurements use published dimensions. Two image-relative endpoints drive arrows and offset witness lines on flat images. The overlay follows fitted image geometry, pan and zoom. The value remains text-accessible and can be compared with the same dimension on another view of this aircraft. A panorama uses text only. Close the detail to restore the saved camera. Service notes display inline. The optional trip button uses the existing TRAVEL_INFO_OPEN_MY_TRIPS route. No price, eligibility or purchase is inferred.

Public projection validates optional settings on active aircraft points, omits verification metadata and supports the previous schema during rollout. See the Inventory Control log for the database prerequisite. Validate the live page bridge, mobile layout, cross-view comparison, My Trips navigation and reduced motion before release. No Wix publication is implied.

### INFO / LOG · 2026-12-25 · Airline journey

Travel Info keeps the public guide URL and all six saved tab keys. Aircraft is a focused view within On board. The five primary tabs share one operator and keep the active button visible. Group artwork stays in the directory. Codes and topic searches resolve individual published operators. Switching operators clears the previous fare and segment. A policy naming only a paired operator is withheld for review. This check is advisory and cannot validate all free text.

My Trips remains opt-in. A member can select a flight in the trip panel, then switch segments or return to browsing in the airline header. A segment index lives only in the current page. Logout, trip changes and closing the panel clear personalized views. Share links carry the public operator and tab only. Confirmed passenger baggage stays distinct from fare examples. Matching the flight’s single named cabin and fare can preselect an example. A missing allowance never means zero.

The published inventory adapter only passes numeric bag limits matching the stored allowance text. The fit tool checks one bag, including dimension permutations, linear dimensions and weight. Route exceptions or incomplete limits require confirmation. Fare family descriptions require a stable code. Airport clocks need provider timestamps and airport zones. Offset-free times must resolve to one instant. Extra timings require exactly one operator, route and date match. Connections omit first-airport arrival advice. No charter classification is inferred.

The existing member-owned trip read may check post-booking baggage services with a bounded wait. Only an eligibility flag reaches the guide. A prompt to ask SKANDI support expires after five minutes or at departure. Skip unavailable services, existing baggage purchases and orders with reported airline changes. Other ancillary categories currently lack verified post-booking eligibility and remain hidden. No sale, message or purchase occurs on opening the prompt.

The Walkaround shows the published accuracy note above the camera. Cabin cards, measured points, route progress and the expanded dialog share the same camera. The diagram tracks authored stops and cannot identify a physical seat. Exact, unique equipment and cabin matches can open a relevant preview. An aircraft substitution remains possible.

For release, synchronize inventoryTravelGuide.js before publicContentInventoryProjection.js and customerProfile.js under src/backend/SKANDI_CORE, then use the generated Travel Info and Inventory Control builds. Existing controllers, receivers, permissions and database schema are unchanged. Check the signed-in handoff, provider timings, optional service eligibility, mobile dialog and localizations in Wix Preview before live sign-off.
