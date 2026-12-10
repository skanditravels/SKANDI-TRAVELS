# INFO / LOG — Travel Info

## 2026-12-10 — Airport flight finder

The active Travel Info source opens each published airport with a journey-specific flight finder, operating flight and codeshare matching, official map links and an opt-in connection to the existing My Trips projection. Existing airport guides now use persistent tab event handlers. The [active page notes](../../README.md) record the current message, data and Wix publish requirements. The historical payload below remains reference material.

## 2026-12-09 — Shared hotel transfer coverage

The active split source and publicContentInventoryProjection.js now share bounded published geographic ancestry matching with Destination Flow hotel detail. The earlier direct matching note is superseded only for this relationship traversal. The historical HTML payload below is retained without alteration; it is not a build input. See the active Travel Info and Hotel List INFO / LOG for deployment and eligibility. No live data, booking availability or receiver changes.

## 2026-12-09 — Published transfer discovery (source follow-up)

The active triplet and canonical publicContentInventoryProjection.js implement the new SKANDI Transfer card in the airport Getting there tab and Travel Info hotel guides. See the active [Travel Info README](../../README.md) for exact conditions, database-read evidence and deployment order. Transfer discovery uses published inventory only; missing eligibility yields no promotion, read errors produce a localized unavailable state without disabling independent transport or unrelated guide sections. This historical HTML payload is retained unchanged; the current builder uses the split source triplet, not this payload. No new receiver, schema, publication or live booking change.

## 2026-12-04 — Mobile Travel Info presentation correction

Following the live mobile screenshot of PR #164, the landing page now uses a compact Travel Info title, four unboxed primary shortcuts, a single expandable trip entry, an early single-row directory navigation, compact journey filters only within Travel Help, and a clean white guide list. Assistance and insurance remain accessible through the search and support actions. Mobile top spacing and bottom scroll clearance account for native chrome and the existing Alexandra launcher. All existing receiver IDs, guide data ownership, provider actions, trip authentication and backend contracts are preserved. No shared global launcher or Wix host styles are modified; native status-bar blending and exact floating-launcher placement need live device verification. No new image URLs have been hardcoded; existing approved inventory media remains in guide results and detail pages. This presentation supersedes the landing styling described below. Existing receiver: no replacement HTML or Velo changes for this correction. GitHub CI and live mobile rendering must be verified independently.

## 2026-12-04 — Travel Info concierge upgrade (source release)

The active travel-info HTML/CSS/JS now provides a journey-oriented landing page, multilingual shortcut and search labels (EN/SV/NO/DA/FI), direct carrier-topic results and shareable guide tabs. Airline guides use published Inventory Control content, public airline relationships, structured boarding and baggage data, cabin descriptions and existing approved media. Existing provider feeds, aircraft walkaround and route registry are retained. Missing data is shown as unavailable; general fare policies are not represented as purchased allowances.

The opt-in signed-in trip panel uses the existing customer-profile ownership chain and read-only Duffel order/stay methods. Its member-only projection excludes passenger names, contact details, PNRs, payment amounts and provider IDs. It exposes confirmed per-traveler baggage and booked component instructions; it does not create/link profiles, persist trip data or change bookings. Alexandra receives the selected public guide URL when starting a new session; ongoing/resumed sessions remain intact. No schema changes.

Deploy the generated Travel Info build using the existing receiver. Sync these complete Wix source files through the established repository workflow before publishing: `src/pages/Travel Info.m43d6.js`, `src/backend/SKANDI_CORE/publicContentInventoryProjection.js`, `src/backend/SKANDI_CORE/customerProfile.js`, `src/backend/SKANDI_CORE/customerProfile.web.js`, `src/public/alexandraGlobalBridge.js`. No new receiver or standalone widget HTML is required. This source change supersedes the earlier Travel Info presentation notes below, not their historical records. Verify CI, Wix guest/member trip states, airport feeds, language switching and Alexandra in the live environment before claiming production readiness. Source policy text remains in its supplied language unless localized inventory exists. Additional cabin imagery, route-specific structured rules and airport maps require approved content.

## 2026-11-28 Travel Help and carrier-specific policies

The Travel Help guide keeps its published general guidance and offers a selector for the relevant airline, airport, hotel, transfer or experience. Policy fields are read from the canonical reference projection. A paired airline is shown once in the directory and the traveler selects the operating code for its individual policy. The same projection feeds Baggage Allowance. Swedavia AirportInfo and FIDS retain their existing provider and message contracts.


> Current document: `skandi-embeds/travel-info/references/skandi-travel-info-md/README.md`. Original reference: `HTML_REF/skandi/Travel Info.md`.


- SOURCE FILE: `/HTML_REF/skandi/Travel Info.md`
- DISPLAY / PAGE NAME: Travel Info
- SYSTEM AREA: SKANDI
- WIX PAGE FILE: `/src/pages/Travel Info.m43d6.js`
- WIX ROUTE / SLUG: `/travel-info`
- WIX HTML ELEMENT: `#travelInfoHtml`
- CURRENT STATUS: Directory and passenger guide update in the active Travel Info source. Wix publication and live verification follow release.
- ACTIVE EMBED SOURCE: `skandi-embeds/travel-info/` triplet and script companions. The HTML snapshot below is historical.
- CANONICAL WEB FACADE: `/src/backend/SKANDI_CORE/publicContent.web.js`, `/src/backend/SKANDI_CORE/flightStatus.web.js` for airport context and FIDS, and `/src/backend/SKANDI_CORE/swedaviaAirports.web.js` for Swedavia feeds.
- CANONICAL CORE: `/src/backend/SKANDI_CORE/publicContent.js`, `/src/backend/SKANDI_CORE/flightStatus.js` for provider selection and airport context, and `/src/backend/SKANDI_CORE/swedaviaAirports.js` for read-only AirportInfo, WaitTime and FlightInfo v2 data.
- CANONICAL INVENTORY PROJECTION: `/src/backend/SKANDI_CORE/publicContentInventoryProjection.js` — overlays public airline/airport output from canonical `inventory_details` / `media_assets`; no second content store.
- SHARED DATABASE TRANSPORT: `/src/backend/SKANDI_CORE/supabaseServer.js`
- DATA AUTHORITY: Duffel provider facts -> Inventory Control / Supabase canonical record -> downstream page/core consumers. No embed is permitted to maintain an independent editable copy of shared airline, airport, hotel or destination reference facts.
- CANONICAL DETAIL STORAGE: `travel_info_airlines.inventory_details`, `travel_info_airports.inventory_details`, and `inventory_master_entities.details`; identity/lifecycle/query fields remain normal table columns. Legacy Travel Info columns are compatibility projections only after the supplied migration.
- CANONICAL MASTER LIBRARIES: HOTEL, TRANSFER, GUIDED_TOUR, ACTIVITY and PARTNER_TICKET downstream Travel Info content is projected from `inventory_public_entities_v`; legacy `travel_info_hotels/transfers/tours/activities/tickets` are not downstream authorities after this repair.
- PROVIDER SNAPSHOT: the provider evidence remains under `payload.duffel` (`normalized` + `raw`). The migration promotes the normalized provider-owned subset into the canonical Inventory detail object and retains a read-only `inventory_details.duffel` / `details.duffel` copy for audit/context; SKANDI enrichment remains editable only in Inventory Control.
- AUTHORIZATION: unchanged from current V12 page/facade/core boundaries. No frontend role or provider secret becomes authoritative.
- MESSAGE CONTRACTS / ELEMENT IDS: existing contracts preserved; generic Special Assistance content is removed from Travel Info and all Special Assistance entry points redirect through the existing `TRAVEL_INFO_NAVIGATE` contract to `/travel-info/special-assistance`. Existing Baggage Allowance separation, global `MASTER_SCROLL_TOP`, Airport/FIDS and support contracts remain unchanged.
- PRIOR VERIFIED: 2026-10-11 — current repo `skanditravels/SKANDI-TRAVELS`, branch `main`, HEAD `8ac77cf2bfa3ef90ffd0ebcb420bc101aed7aa6a`; current Travel Info blob `6570c9b32c1dbdd386c2dab3bdecc32656cc3b7f`, Special Assistance blob `eccd8f269ae62d83d709063b0bece7f9e115bec1`, master-page blob `953d0a998c415d481272c5ee75263cb02f457a46`, publicContent facade/core and canonical Inventory projection inspected. Wix live runtime was not executed in this session.

- LAST VERIFIED: 2026-10-19 — `skanditravels/SKANDI-TRAVELS` branch `main`, HTML_REF blob `b8e60283d3289e82f5dade68ba08296cfbce761e`, `src/pages/Travel Info.m43d6.js`, `src/backend/SKANDI_CORE/publicContent.web.js`, `src/backend/SKANDI_CORE/publicContent.js`, and canonical aircraft scene/view/hotspot select schema inspected. Direct supplied HTML matches repository HTML checksum; modified React module passed Node v22 syntax check and added CSS parsed without errors. Live Wix, Supabase persistence and actual panorama assets not tested.

## CHANGE LOG

- 2026-11-28 — The airport's Flight Info tab holds both Swedavia directions from the initial board response and links to future dates on Flight Status. The shared FIDS presentation exposes the full artwork with compact rows. The receiver and Wix embed ID remain in use.

- 2026-11-28 — The airport guide has a refreshed header and visual restaurant cards. Direct flights groups by country with a country selector and clickable A–Z index. Airport details prefer the public Inventory Control projection, with cached AirLabs geography for additional destinations. Dining images come from approved Media Control logos and published Swedavia imagery. The historical embed snapshot below is retained.

- 2026-11-28 — The Direct flights tab replaces the duplicate Destinations served listing. Swedavia Flight Info uses the provided Arlanda display design and the existing official feed. The active page notes identify the shared presentation assets and release path.

- 2026-11-28 — Swedavia guides gain searchable venue and direct-flight directories, terminal and security-area filters, and a separate Direct flights tab. The airport boards share Swedavia FlightInfo v2 through the existing Flight Status backend. See the [active page notes](../../README.md) for installation and live validation.

- 2026-11-28 — The active airport guides read Swedavia's directory, parking, scheduled destinations and checkpoint estimates through the existing Wix component. The provider details augment published Inventory Control guides. The HTML snapshot below predates this addition. See the [active page notes](../../README.md) for the message contract, credentials and release checks.

- 2026-11-27 — The active Travel Info page reads the selected Logo for the full airline and airport guide and the selected Thumbnail for the directory and search. Inventory Control uses the same roles. See the [active page notes](../../README.md).

- 2026-11-27 — The active embed consolidates the Travel Info directory and fixes detail rendering for help articles and published product records. Airport tabs group terminal guidance, transport and airport services alongside the existing flight board. See [the active page notes](../../README.md) for data ownership and release details.
- 2026-11-27 — The active Travel Info source now provides a compact airline passenger guide and one Walkaround camera. The embedded snapshot below describes the earlier separate aircraft modes and is retained as historical reference. See [the active page notes](../../README.md) for the current workflow and data contract.
- 2026-10-19 — Smart cabin walk-through upgrade: built a photo-first, keyboard/pointer/touch-operable cabin camera over the existing React 19 V12 airline explorer; real 2:1 equirectangular photography can be rendered with native WebGL as an opt-in 360° mode, with ordinary published cabin images retaining non-spherical pan/zoom and visible honest fallbacks. The walk-through now follows published `travel_info_aircraft_walk_scenes` ordering and `forward_scene_code`/`back_scene_code` links with image preloading, smoother scene transitions, interactive forward-path marker, route stop list, optional timed automatic tour, auto-pause on manual interactions, fullscreen where the hosting Wix iframe allows, zoom/reset and informational hotspots. The page and provider message contracts, airport FIDS, baggage/special-assistance routes, carrier references, booking data, Supabase ownership, and Wix controller remain unchanged. The direct uploaded HTML was byte-identical to the current GitHub `main` HTML_REF intended HTML before this scoped change. STATICALLY VERIFIED (JS syntax, new CSS parse, fixed source contracts); REQUIRES LIVE TEST with published scenes and panorama photos after Wix embed replacement/publication.
- 2026-10-11 — Special Assistance separation: removed Special Assistance/accessibility guidance from Travel Info airline/airport detail rendering and excludes assistance-specific help topics/articles from the main Travel Info featured/search/directory surfaces. Travel Info now exposes a dedicated Special Assistance quick action/search utility and detail action; each redirects to `/travel-info/special-assistance` through the existing safe `TRAVEL_INFO_NAVIGATE` contract. No airline, airport, FIDS, baggage, authorization or data-authority contract changed. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing the Travel Info embed and publishing Wix.
- 2026-10-11 — Baggage Allowance separation: removed Travel Info’s inline/generic baggage overlay and the baggage tab from airline detail. Baggage actions in the home utility/search surface, airport detail and airline detail now use the existing `TRAVEL_INFO_OPEN_BAGGAGE` message so the Wix page controller redirects through `APP_ROUTES.baggageAllowance`; this repair corrects that canonical route target to `/travel-info/baggage-allowance`. Airport FIDS, global scroll-top, customer media/structured-field rendering, other Travel Info tabs and data authority remain unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing the Travel Info embed, route registry and publishing Wix.
- 2026-10-11 — Global scroll-top contract: opening a Travel Info embedded detail now emits `MASTER_SCROLL_TOP` to the Wix master controller before the existing local iframe scroll. This makes the outer Wix viewport return to the top as well as the embedded document, while preserving the existing home-scroll restoration behavior when the detail closes. No route, data, FIDS, authorization, element ID or Inventory/Supabase behavior changed. Prepared against GitHub `main` HEAD `04f8206e857c329f5f55d75085a4a8080171ff2e`. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing the Travel Info embed and global master page and publishing Wix.
- 2026-10-11 — Customer media + structured-field rendering repair: airline and airport logo surfaces now identify canonical logo media independently from hero photography and render logos with constrained `object-fit: contain` sizing so the entire source logo remains visible instead of being cropped or stretched. Airport detail headers show the full canonical airport logo without using it as a full-bleed hero fallback. Customer-facing summaries, help copy, airport commerce/transfer copy, travel-requirement copy, baggage descriptions, weather/profile text and canonical Travel Info projection values now parse structured JSON strings, arrays and objects into readable customer text rather than exposing JSON syntax, comma-array output or `[object Object]`. Structured section values remain structured for the existing rich renderer instead of being flattened prematurely. Existing routes, messages, element IDs, Inventory/Supabase authority, FIDS behavior, authorization and data writes are unchanged. Prepared against GitHub `main` HEAD `b97394abbab7c71d378f36958c9c356a362459c3`. STATICALLY VERIFIED; REQUIRES LIVE TEST after replacing the Travel Info embed and canonical projection and publishing Wix.
- 2026-10-09 — Eight-column passenger FIDS: Flight Info now renders LOGO / FLIGHT NO / CODESHARE / TIME / TO-FROM / TERMINAL / GATE-BELT / REMARKS in a contemporary digital airport layout. Codeshare rows are consolidated into the physical operating flight and marketing flight numbers rotate in the isolated Codeshare column every 3.5 seconds. The stable operating carrier uses its Duffel-derived Logo Lockup URL from canonical Inventory/Supabase while the scheduled TOD/TOA remains fixed in Time. Departures use gate wayfinding; arrivals use `arr_baggage` as Belt with an arrivals-green accent. Completed flights remain hidden behind See earlier flights, and operational remarks retain completion time, boarding/final-call, delay, cancellation and en-route states. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication.
- 2026-10-09 — Modern current-time FIDS: the Travel Info Flight Info board now uses a flat contemporary digital-airport display, keeps the scheduled departure/arrival time fixed in the time column, moves actual completion time into status text (`DEPARTED HH:MM` / `LANDED HH:MM`), hides completed flights from the default current board, and exposes them through a rectangular `See earlier flights` control. Delayed/non-completed flights remain on the current board even when scheduled time has passed. The board displays the selected airport local clock, re-renders/refreshes while Flight Info is open, retains Departures/Arrivals only, and adds responsive mobile labels. No LIVE/READY/SYNC decorative state pills are introduced. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication.
- 2026-10-09 — FIDS airline branding: Flight Info now receives `airlineLogoUrl` from the canonical Supabase `travel_info_airlines.inventory_details.logoLockupUrl` field populated from Duffel, keyed by `iataCode`. The existing FIDS renderer already prefers `item.airlineLogoUrl`, so no embed/layout/message-contract change is required. Branding lookup is cached for five minutes and fails open to the existing logo fallback without interrupting AirLabs flight data. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication.
- 2026-10-09 — Airport-information convergence: the Flight Status airport profile/header and its airport-context modules move into each Travel Info airport detail. Airport details are true tabs and include a new `Flight Info` tab containing the selected airport FIDS with Departures/Arrivals only—no airport search and no date selector inside the tab. Travel Info reuses the canonical Flight Status facade/core rather than creating a second provider client. Decorative system-state pills such as LIVE/READY/SYNC are prohibited on this surface. STATICALLY VERIFIED; REQUIRES LIVE TEST after Wix publication.
- 2026-10-08 — One-true-source enforcement finalized: Duffel-linked provider identity/facts are read-only in Inventory Control and refresh through the provider workspace; provider technical snapshots are hidden from generic editable fields; compatibility columns are database-derived. Current GitHub `main` at `86deedb4705fae292851256726cd81e13669aa98` was inspected and preserved.
- 2026-10-08 — V12 one-true-source convergence prepared. Shared reference/master facts now have one editable Inventory/Supabase authority after provider import. Legacy Travel Info fields are derived compatibility projections, provider-key uniqueness is database-enforced, and current Duffel snapshots refresh provider-owned canonical facts without creating alternate data stores. The HTML design, IDs, message names, routes and permission boundaries are unchanged. STATICALLY VERIFIED; REQUIRES LIVE TEST after SQL/Wix publication.


- 2026-10-28 UTC — Updated `skandi-embeds/travel-info/skandi-travel-info.receiver.html` to follow the current shared receiver pattern with page-specific startup, progress and failure messages for **Travel Information** (`/travel-info`). The expected route matches `src/public/siteMap.js`; master-page handshake, staff authorization, manifest/SHA-256 checks and nested-iframe rejection remain intact.

## COMPLETE INTENDED HTML

```html
<!doctype html>
<!-- V12 DATA AUTHORITY: Duffel provider facts are curated/persisted through Inventory Control + Supabase before this public consumer receives them. This embed owns no duplicate reference data. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#061a30">
<title>Travel Info | SKANDI Travels</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{
  --ti-navy:#022e64;
  --ti-navy-deep:#061a30;
  --ti-navy-black:#03111f;
  --ti-blue:#0b3a7a;
  --ti-blue-soft:#1f6ba3;
  --ti-aqua:#5fc7cf;
  --ti-aqua-soft:#9de0e5;
  --ti-ivory:#fbfaf6;
  --ti-porcelain:#f5f1ea;
  --ti-champagne:#d1bc98;
  --ti-limestone:#d8d2c8;
  --ti-graphite:#1a1a1a;
  --ti-text:#102033;
  --ti-body:#4d5f74;
  --ti-muted:#66758a;
  --ti-line:rgba(255,255,255,.14);
  --ti-line-dark:rgba(2,46,100,.14);
  --ti-line-soft:rgba(2,46,100,.08);
  --ti-danger:#9f2f2f;
  --ti-success:#0a7051;
  --ti-warning:#8a6619;
  --ti-shadow:0 26px 80px rgba(1,13,28,.30);
  --ti-panel-shadow:0 24px 64px rgba(1,13,28,.24);
  --ti-soft-shadow:0 16px 46px rgba(2,46,100,.10);
  --ti-ease:cubic-bezier(.22,1,.36,1);
  --ti-fast:180ms;
  --ti-panel:340ms;
  --ti-content:1320px;
  /* Canonical Home service-card palette */
  --ti-home-primary:linear-gradient(135deg,#022e64,#0b5c85);
  --ti-home-white:#ffffff;
  --ti-home-aqua:#d9f1f1;
  --ti-home-sand:#f2e9dc;
  --ti-home-ice:#e9eef8;
  --ti-home-section:#f3f6f8;
  --ti-home-brown:#3c2f20;
  --ti-home-blue:#0b5c85;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;background:var(--ti-ivory)}
html.ti-lock,html.ti-lock body{overflow:hidden;overscroll-behavior:none}
body{
  margin:0;
  min-width:0;
  min-height:100%;
  overflow-x:hidden;
  background:var(--ti-ivory);
  color:var(--ti-text);
  font-family:"Montserrat",Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
}
button,input,select,textarea{font:inherit}
button{cursor:pointer}
button:disabled{cursor:not-allowed;opacity:.55}
a{color:inherit}
img,video{display:block;max-width:100%}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible{
  outline:3px solid rgba(95,199,207,.42);
  outline-offset:3px;
}
.ti-visually-hidden{
  position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;
  overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important
}
.ti-hidden{display:none!important}
.ti-wrap{width:min(var(--ti-content),calc(100% - 64px));margin-inline:auto}
.ti-icon{width:20px;height:20px;display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ti-icon.ti-icon-sm{width:16px;height:16px}
.ti-icon.ti-icon-lg{width:26px;height:26px}
.ti-kicker{
  display:inline-flex;align-items:center;gap:10px;color:var(--ti-aqua-soft);font-size:11px;font-weight:800;
  letter-spacing:.18em;text-transform:uppercase
}
.ti-kicker:before{content:"";width:34px;height:1px;background:currentColor;opacity:.8}
.ti-kicker.ti-kicker-dark{color:var(--ti-blue-soft)}
.ti-btn{
  min-height:46px;border:0;border-radius:999px;padding:0 18px;display:inline-flex;align-items:center;justify-content:center;
  gap:9px;font-size:12px;font-weight:800;letter-spacing:.01em;transition:transform var(--ti-fast) var(--ti-ease),
  background var(--ti-fast),border-color var(--ti-fast),color var(--ti-fast),box-shadow var(--ti-fast)
}
.ti-btn:hover:not(:disabled){transform:translateY(-1px)}
.ti-btn-primary{background:var(--ti-navy);color:#fff;box-shadow:0 12px 28px rgba(2,46,100,.18)}
.ti-btn-primary:hover:not(:disabled){background:#093d78}
.ti-btn-aqua{background:var(--ti-aqua);color:#04233f;box-shadow:0 12px 28px rgba(95,199,207,.18)}
.ti-btn-ghost{background:transparent;color:inherit;border:1px solid currentColor}
.ti-btn-light{background:#fff;color:var(--ti-navy);border:1px solid rgba(2,46,100,.12)}
.ti-btn-champagne{background:var(--ti-champagne);color:#30291f}
.ti-round-btn{
  width:44px;height:44px;border-radius:50%;border:1px solid rgba(2,46,100,.13);background:#fff;color:var(--ti-navy);
  display:grid;place-items:center;transition:transform var(--ti-fast),background var(--ti-fast)
}
.ti-round-btn:hover{transform:translateY(-1px);background:#f7fbff}

/* immersive opening */
.ti-atlas{
  position:relative;isolation:isolate;min-height:clamp(610px,78svh,850px);overflow:hidden;color:#fff;
  background:
    radial-gradient(circle at 78% 20%,rgba(95,199,207,.18),transparent 26%),
    radial-gradient(circle at 10% 90%,rgba(31,107,163,.28),transparent 30%),
    linear-gradient(145deg,var(--ti-navy-black) 0%,var(--ti-navy-deep) 43%,#08294d 100%);
}
.ti-atlas:before{
  content:"";position:absolute;inset:-12%;z-index:-2;opacity:.42;
  background-image:
    radial-gradient(circle at 26% 35%,rgba(255,255,255,.16) 0 1px,transparent 1.5px),
    radial-gradient(circle at 70% 58%,rgba(95,199,207,.22) 0 1px,transparent 1.5px),
    radial-gradient(circle at 48% 76%,rgba(255,255,255,.12) 0 1px,transparent 1.5px);
  background-size:78px 78px,112px 112px,156px 156px;
  mask-image:linear-gradient(to bottom,black 0 68%,transparent 100%);
}
.ti-atlas:after{
  content:"";position:absolute;inset:auto 0 0;height:180px;z-index:0;pointer-events:none;
  background:linear-gradient(to bottom,transparent,var(--ti-ivory));
}
.ti-orbit{
  position:absolute;z-index:-1;border:1px solid rgba(95,199,207,.16);border-radius:50%;pointer-events:none
}
.ti-orbit-a{width:760px;height:760px;right:-250px;top:-360px;transform:rotate(-12deg)}
.ti-orbit-b{width:520px;height:240px;right:8%;bottom:18%;transform:rotate(-8deg);border-color:rgba(209,188,152,.14)}
.ti-route-art{position:absolute;inset:0;z-index:-1;opacity:.5;pointer-events:none}
.ti-route-art path{fill:none;stroke:url(#tiRouteGradient);stroke-width:1.1;stroke-dasharray:3 7;animation:tiRouteDrift 18s linear infinite}
.ti-route-art circle{fill:var(--ti-aqua);filter:drop-shadow(0 0 8px rgba(95,199,207,.7))}
@keyframes tiRouteDrift{to{stroke-dashoffset:-180}}
.ti-atlas-inner{position:relative;z-index:2;min-height:inherit;padding:clamp(64px,9vh,108px) 0 132px;display:flex;align-items:center}
.ti-atlas-copy{max-width:940px}
.ti-atlas h1{
  margin:17px 0 20px;max-width:930px;font-size:clamp(52px,8.6vw,112px);font-weight:500;line-height:.88;
  letter-spacing:-.072em;text-wrap:balance
}
.ti-atlas-lede{max-width:720px;margin:0 0 34px;color:#c8d8ea;font-size:clamp(15px,1.5vw,19px);line-height:1.75;font-weight:500}
.ti-network-meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 28px;color:#a9bfd5;font-size:11px;font-weight:700}
.ti-network-meta span{display:inline-flex;align-items:center;gap:7px}
.ti-network-meta i{width:4px;height:4px;background:var(--ti-aqua);border-radius:50%;box-shadow:0 0 12px rgba(95,199,207,.7)}
.ti-command{
  width:min(820px,100%);position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;
  padding:10px 10px 10px 18px;border:1px solid rgba(255,255,255,.18);border-radius:22px;background:rgba(255,255,255,.10);
  box-shadow:0 24px 70px rgba(0,0,0,.2);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)
}
.ti-command input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:#fff;font-size:15px;padding:10px 4px}
.ti-command input::placeholder{color:#aebfd1}
.ti-command-key{color:#aebfd1;font-size:10px;font-weight:800;border:1px solid rgba(255,255,255,.18);padding:7px 9px;border-radius:9px}
.ti-action-rail{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}
.ti-action-chip{
  min-height:39px;padding:0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.055);
  color:#e8f3ff;display:inline-flex;align-items:center;gap:8px;font-size:10px;font-weight:750;transition:background var(--ti-fast),transform var(--ti-fast)
}
.ti-action-chip:hover{background:rgba(255,255,255,.11);transform:translateY(-1px)}
.ti-atlas-status{margin-top:18px;max-width:820px;min-height:0;color:#c1d4e6;font-size:11px;line-height:1.5}
.ti-atlas-status[hidden]{display:none}
.ti-atlas-codes{position:absolute;right:clamp(32px,5vw,80px);top:26%;display:grid;gap:11px;opacity:.62;pointer-events:none}
.ti-code-chip{display:flex;align-items:center;gap:10px;color:#9fc4db;font-size:10px;font-weight:800;letter-spacing:.12em}
.ti-code-chip strong{font-size:20px;color:#eef7ff;letter-spacing:.06em;font-weight:600}
.ti-code-chip:before{content:"";width:32px;height:1px;background:linear-gradient(90deg,transparent,var(--ti-aqua))}

/* home editorial */
.ti-home{position:relative;background:var(--ti-ivory)}
.ti-section{padding:74px 0}
.ti-section.ti-section-tight{padding:48px 0}
.ti-section-tint{background:linear-gradient(180deg,#fff 0%,#f7f5ef 100%)}
.ti-heading-row{display:flex;align-items:flex-end;justify-content:space-between;gap:30px;margin-bottom:30px}
.ti-heading-row h2{margin:8px 0 0;color:var(--ti-navy);font-size:clamp(30px,4vw,52px);font-weight:600;line-height:1;letter-spacing:-.055em}
.ti-heading-row p{max-width:610px;margin:0;color:var(--ti-body);font-size:13px;line-height:1.75}

/* journey rail */
.ti-journey-shell{position:relative}
.ti-journey-track{
  display:grid;grid-auto-flow:column;grid-auto-columns:minmax(250px,1fr);overflow-x:auto;overscroll-behavior-inline:contain;
  scroll-snap-type:x proximity;scrollbar-width:none;border-top:1px solid var(--ti-line-dark);border-bottom:1px solid var(--ti-line-dark)
}
.ti-journey-track::-webkit-scrollbar{display:none}
.ti-stage-btn{
  position:relative;scroll-snap-align:start;min-height:210px;border:0;border-right:1px solid var(--ti-line-dark);background:transparent;
  padding:26px 24px 25px;text-align:left;color:var(--ti-navy);overflow:hidden;transition:background var(--ti-panel),color var(--ti-panel)
}
.ti-stage-btn:last-child{border-right:0}
.ti-stage-btn:after{content:"";position:absolute;left:24px;right:24px;bottom:0;height:2px;background:var(--ti-aqua);transform:scaleX(0);transform-origin:left;transition:transform var(--ti-panel) var(--ti-ease)}
.ti-stage-btn:hover,.ti-stage-btn[aria-pressed="true"]{background:#fff}
.ti-stage-btn:hover:after,.ti-stage-btn[aria-pressed="true"]:after{transform:scaleX(1)}
.ti-stage-no{font-size:10px;color:var(--ti-blue-soft);font-weight:800;letter-spacing:.12em}
.ti-stage-btn h3{margin:48px 0 9px;font-size:18px;line-height:1.12;letter-spacing:-.03em;font-weight:650}
.ti-stage-btn p{margin:0;color:var(--ti-muted);font-size:11px;line-height:1.65}
.ti-stage-arrow{position:absolute;top:24px;right:20px;color:var(--ti-aqua);transform:translateX(-4px);opacity:.65;transition:transform var(--ti-fast),opacity var(--ti-fast)}
.ti-stage-btn:hover .ti-stage-arrow{transform:translateX(0);opacity:1}

/* featured help */
.ti-featured-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(320px,.65fr);gap:18px}
.ti-featured-main{
  position:relative;min-height:430px;border-radius:30px;overflow:hidden;color:#fff;background:linear-gradient(145deg,#092c53,#061a30);padding:40px;
  display:flex;flex-direction:column;justify-content:flex-end;box-shadow:var(--ti-soft-shadow)
}
.ti-featured-main:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 90% 5%,rgba(95,199,207,.25),transparent 34%),linear-gradient(to top,rgba(3,17,31,.9),transparent 65%);pointer-events:none}
.ti-featured-main>*{position:relative;z-index:1}
.ti-featured-main h3{max-width:720px;margin:12px 0 11px;font-size:clamp(27px,3.6vw,49px);line-height:1.02;letter-spacing:-.055em;font-weight:550}
.ti-featured-main p{max-width:690px;margin:0;color:#c5d8eb;font-size:13px;line-height:1.72}
.ti-featured-main button{align-self:flex-start;margin-top:22px}
.ti-featured-list{display:grid;border-top:1px solid var(--ti-line-dark)}
.ti-question-btn{
  min-height:104px;display:grid;grid-template-columns:34px minmax(0,1fr) 20px;gap:12px;align-items:center;width:100%;border:0;
  border-bottom:1px solid var(--ti-line-dark);background:transparent;text-align:left;padding:15px 4px;color:var(--ti-navy)
}
.ti-question-btn:hover{background:rgba(255,255,255,.65)}
.ti-question-index{color:var(--ti-aqua);font-size:10px;font-weight:800}
.ti-question-copy strong{display:block;font-size:13px;line-height:1.35}
.ti-question-copy span{display:block;margin-top:5px;color:var(--ti-muted);font-size:10px;line-height:1.5}

/* library gateways */
.ti-gateway-grid{display:grid;grid-template-columns:repeat(12,1fr);gap:14px}
.ti-gateway{
  position:relative;overflow:hidden;min-height:230px;border:0;border-radius:26px;text-align:left;padding:25px;color:#fff;
  box-shadow:var(--ti-soft-shadow);transition:transform var(--ti-panel) var(--ti-ease),box-shadow var(--ti-panel)
}
.ti-gateway:hover{transform:translateY(-4px);box-shadow:0 24px 64px rgba(2,46,100,.16)}
.ti-gateway:before{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(2,20,42,.9),rgba(2,20,42,.15));pointer-events:none}
.ti-gateway:after{content:"";position:absolute;width:190px;height:190px;right:-65px;top:-75px;border:1px solid rgba(255,255,255,.18);border-radius:50%;pointer-events:none}
.ti-gateway>*{position:relative;z-index:1}
.ti-gateway-a{grid-column:span 5;background:linear-gradient(145deg,#04254a,#0b477e)}
.ti-gateway-b{grid-column:span 4;background:linear-gradient(145deg,#0b3c5b,#126d78)}
.ti-gateway-c{grid-column:span 3;background:linear-gradient(145deg,#6b5d48,#ad9270)}
.ti-gateway-d{grid-column:span 3;background:linear-gradient(145deg,#142d4f,#496b8f)}
.ti-gateway-e{grid-column:span 3;background:linear-gradient(145deg,#183d3b,#3b736c)}
.ti-gateway-f{grid-column:span 3;background:linear-gradient(145deg,#28374b,#6b7280)}
.ti-gateway-g{grid-column:span 3;background:linear-gradient(145deg,#4f4639,#8d7557)}
.ti-gateway-icon{width:46px;height:46px;border-radius:16px;display:grid;place-items:center;background:rgba(255,255,255,.11);border:1px solid rgba(255,255,255,.17);margin-bottom:50px}
.ti-gateway h3{margin:0 0 8px;font-size:20px;letter-spacing:-.035em;font-weight:650}
.ti-gateway p{margin:0;color:rgba(255,255,255,.72);font-size:10.5px;line-height:1.55;max-width:420px}
.ti-gateway-count{display:inline-flex;margin-top:14px;padding:6px 9px;border-radius:999px;border:1px solid rgba(255,255,255,.17);font-size:9px;font-weight:800;color:#eaf5ff}

/* directory */
.ti-directory-shell{border-top:1px solid var(--ti-line-dark);padding-top:28px}
.ti-filter-row{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:22px;flex-wrap:wrap}
.ti-filter-tabs{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;max-width:100%}
.ti-filter-tabs::-webkit-scrollbar{display:none}
.ti-filter-btn{white-space:nowrap;min-height:37px;padding:0 12px;border-radius:999px;border:1px solid var(--ti-line-dark);background:#fff;color:var(--ti-navy);font-size:9px;font-weight:800}
.ti-filter-btn[aria-pressed="true"]{background:var(--ti-navy);border-color:var(--ti-navy);color:#fff}
.ti-result-count{font-size:10px;color:var(--ti-muted);font-weight:700}
.ti-directory-list{display:grid;gap:12px}
.ti-entity{
  position:relative;width:100%;border:1px solid var(--ti-line-dark);border-radius:22px;background:#fff;color:var(--ti-text);
  display:grid;grid-template-columns:180px minmax(0,1fr) 42px;min-height:150px;overflow:hidden;text-align:left;
  transition:transform var(--ti-fast),box-shadow var(--ti-fast),border-color var(--ti-fast)
}
.ti-entity:hover{transform:translateY(-2px);border-color:rgba(31,107,163,.32);box-shadow:var(--ti-soft-shadow)}
.ti-entity-media{position:relative;min-height:150px;background:linear-gradient(145deg,#eaf1f7,#f9fbfc);overflow:hidden;display:grid;place-items:center;color:var(--ti-navy)}
.ti-entity-media img{width:100%;height:100%;object-fit:cover}
.ti-entity-media.ti-logo-media{background:#fff}.ti-entity-media.ti-logo-media img{width:auto;height:auto;max-width:calc(100% - 32px);max-height:118px;object-fit:contain;object-position:center;background:#fff}
.ti-fallback-mark{font-size:34px;font-weight:650;letter-spacing:.06em;opacity:.55}
.ti-entity-copy{padding:23px 24px;min-width:0;display:flex;flex-direction:column;justify-content:center}
.ti-entity-type{font-size:9px;color:var(--ti-blue-soft);font-weight:800;letter-spacing:.13em;text-transform:uppercase}
.ti-entity-copy h3{margin:7px 0 7px;font-size:20px;line-height:1.16;color:var(--ti-navy);letter-spacing:-.035em;font-weight:650}
.ti-entity-copy p{margin:0;max-width:850px;color:var(--ti-muted);font-size:11px;line-height:1.62;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ti-entity-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.ti-mini-tag{display:inline-flex;padding:5px 8px;border-radius:999px;background:#f5f8fb;color:#617287;font-size:8.5px;font-weight:750}
.ti-entity-chevron{display:grid;place-items:center;color:var(--ti-aqua);padding-right:8px}
.ti-load-more{display:flex;justify-content:center;margin-top:24px}
.ti-empty-state{padding:46px 24px;text-align:center;border:1px dashed rgba(2,46,100,.2);border-radius:22px;color:var(--ti-muted);background:rgba(255,255,255,.5)}
.ti-empty-state strong{display:block;color:var(--ti-navy);font-size:16px;margin-bottom:7px}

/* contextual support chapter */
.ti-support-chapter{position:relative;overflow:hidden;background:var(--ti-navy-deep);color:#fff;padding:74px 0 84px}
.ti-support-chapter:after{content:"";position:absolute;width:500px;height:500px;border-radius:50%;right:-180px;top:-250px;border:1px solid rgba(95,199,207,.16)}
.ti-support-grid{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:40px;align-items:center}
.ti-support-grid h2{margin:10px 0 13px;font-size:clamp(34px,5vw,62px);line-height:.96;letter-spacing:-.06em;font-weight:550}
.ti-support-grid p{max-width:670px;margin:0;color:#b8cce0;font-size:13px;line-height:1.75}
.ti-support-actions{display:flex;gap:9px;flex-wrap:wrap;justify-content:flex-end}

/* detail */
.ti-detail-view{display:none;background:var(--ti-ivory);min-height:100vh}
.ti-detail-view[data-active="true"]{display:block}
.ti-backbar{padding:22px 0;position:relative;z-index:4}
.ti-back-btn{border:0;background:transparent;color:var(--ti-navy);display:inline-flex;align-items:center;gap:8px;font-size:11px;font-weight:800;padding:8px 0}
.ti-profile-hero{
  position:relative;min-height:470px;overflow:hidden;border-radius:32px;color:#fff;background:linear-gradient(145deg,#061a30,#0b3d70);
  display:grid;grid-template-columns:minmax(0,1.15fr) minmax(360px,.85fr);box-shadow:var(--ti-soft-shadow)
}
.ti-profile-hero:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 80% 12%,rgba(95,199,207,.18),transparent 30%),linear-gradient(90deg,rgba(3,17,31,.94) 0%,rgba(3,17,31,.76) 52%,rgba(3,17,31,.22) 100%);z-index:1;pointer-events:none}
.ti-profile-copy{position:relative;z-index:2;padding:clamp(34px,5vw,66px);display:flex;flex-direction:column;justify-content:flex-end;min-width:0}
.ti-profile-logo{width:86px;height:60px;border-radius:15px;background:#fff;display:grid;place-items:center;padding:10px;margin-bottom:34px;box-shadow:0 12px 30px rgba(0,0,0,.16)}
.ti-profile-logo img{width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain;object-position:center}
.ti-profile-code{font-size:clamp(42px,7vw,86px);font-weight:500;line-height:.9;letter-spacing:-.055em;margin-bottom:10px;color:#fff}
.ti-profile-copy h1{margin:7px 0 13px;font-size:clamp(38px,5vw,70px);font-weight:550;line-height:.95;letter-spacing:-.062em}
.ti-profile-copy p{max-width:720px;margin:0;color:#c7d7e7;font-size:13px;line-height:1.75}
.ti-profile-meta{display:flex;gap:7px;flex-wrap:wrap;margin-top:19px}
.ti-profile-meta span{padding:7px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);font-size:9px;font-weight:750;color:#e6f2ff}
.ti-profile-image{position:relative;min-height:470px;background:linear-gradient(145deg,#0c315a,#124b78);overflow:hidden}
.ti-profile-image img{width:100%;height:100%;object-fit:cover}
.ti-profile-image:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,26,48,.72),transparent 55%)}
.ti-profile-fallback{height:100%;min-height:470px;display:grid;place-items:center;position:relative;overflow:hidden}
.ti-profile-fallback:before{content:"";width:340px;height:340px;border-radius:50%;border:1px solid rgba(255,255,255,.16);position:absolute}
.ti-profile-fallback strong{font-size:78px;letter-spacing:.1em;color:rgba(255,255,255,.65);font-weight:500}
.ti-section-nav-wrap{position:sticky;top:0;z-index:20;background:rgba(251,250,246,.9);backdrop-filter:blur(16px);border-bottom:1px solid var(--ti-line-dark);margin-top:24px}
.ti-section-nav{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;padding:10px 0}
.ti-section-nav::-webkit-scrollbar{display:none}
.ti-section-link{white-space:nowrap;border:0;background:transparent;border-radius:999px;padding:10px 12px;color:var(--ti-muted);font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.06em}
.ti-section-link:hover,.ti-section-link[aria-current="true"]{background:#fff;color:var(--ti-navy);box-shadow:0 4px 14px rgba(2,46,100,.06)}
.ti-detail-body{padding:24px 0 80px;display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:32px;align-items:start}
.ti-story-stack{display:grid;gap:16px;min-width:0}
.ti-story-section{scroll-margin-top:80px;border-top:1px solid var(--ti-line-dark);padding:32px 0 10px}
.ti-story-section:first-child{border-top:0;padding-top:10px}
.ti-story-eyebrow{font-size:9px;color:var(--ti-blue-soft);font-weight:800;letter-spacing:.14em;text-transform:uppercase;margin-bottom:9px}
.ti-story-section h2{margin:0 0 14px;color:var(--ti-navy);font-size:clamp(25px,3vw,38px);font-weight:600;letter-spacing:-.05em;line-height:1.03}
.ti-story-section p,.ti-rich-text{margin:0;color:var(--ti-body);font-size:12px;line-height:1.78;white-space:pre-line}

.ti-section-nav[data-mode="airline-tabs"]{gap:8px;padding:11px 0}
.ti-section-nav[data-mode="airline-tabs"] .ti-section-link{font-size:9.5px;padding:11px 14px;border:1px solid transparent;background:rgba(255,255,255,.55)}
.ti-section-nav[data-mode="airline-tabs"] .ti-section-link:hover{border-color:rgba(95,199,207,.34)}
.ti-section-nav[data-mode="airline-tabs"] .ti-section-link[aria-selected="true"]{background:var(--ti-navy);border-color:var(--ti-navy);color:#fff;box-shadow:0 8px 20px rgba(2,46,100,.14)}
.ti-tab-panel[hidden]{display:none!important}
.ti-tab-panel{display:grid;gap:16px;min-width:0}
.ti-structured-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:4px}
.ti-structured-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.ti-structured-list li{position:relative;padding:10px 12px 10px 28px;border:1px solid var(--ti-line-soft);border-radius:14px;background:rgba(255,255,255,.68);color:var(--story-muted,var(--ti-body));font-size:11px;line-height:1.62}
.ti-structured-list li:before{content:"";position:absolute;left:12px;top:16px;width:6px;height:6px;border-radius:50%;background:var(--ti-aqua)}
.ti-structured-item{border:1px solid rgba(2,46,100,.08);border-radius:16px;background:rgba(255,255,255,.72);padding:15px;min-width:0}
.ti-structured-item h3{margin:0 0 7px;color:var(--story-title,var(--ti-navy));font-size:12px;line-height:1.35;letter-spacing:-.015em}
.ti-structured-item p{margin:0!important;color:var(--story-muted,var(--ti-body))!important;font-size:10.5px!important;line-height:1.65!important;white-space:normal!important}
.ti-structured-facts{display:grid;gap:0;margin-top:9px}
.ti-structured-fact{display:grid;grid-template-columns:minmax(88px,.4fr) minmax(0,1fr);gap:10px;padding:7px 0;border-top:1px solid rgba(2,46,100,.07);font-size:9.5px;line-height:1.5}
.ti-structured-fact b{color:var(--ti-muted);font-weight:750}.ti-structured-fact span{color:var(--story-muted,var(--ti-text));overflow-wrap:anywhere}
.ti-structured-block{margin-top:10px}.ti-structured-block:first-child{margin-top:0}
.ti-bullet-list{display:grid;gap:8px;margin-top:14px;padding:0;list-style:none}
.ti-bullet-list li{position:relative;padding-left:18px;color:var(--ti-body);font-size:11px;line-height:1.65}
.ti-bullet-list li:before{content:"";position:absolute;left:0;top:.7em;width:6px;height:6px;border-radius:50%;background:var(--ti-aqua)}
.ti-fact-strip{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
.ti-fact{min-width:110px;padding:11px 12px;border-radius:14px;background:#fff;border:1px solid var(--ti-line-dark)}
.ti-fact b{display:block;color:var(--ti-navy);font-size:12px;margin-bottom:3px}.ti-fact span{font-size:8.5px;color:var(--ti-muted);text-transform:uppercase;letter-spacing:.06em;font-weight:700}
.ti-detail-aside{position:sticky;top:70px;display:grid;gap:12px}
.ti-aside-card{border:1px solid var(--ti-line-dark);border-radius:22px;background:#fff;padding:20px;box-shadow:0 8px 28px rgba(2,46,100,.05)}
.ti-aside-card h3{margin:0 0 11px;color:var(--ti-navy);font-size:14px}
.ti-aside-card p{margin:0;color:var(--ti-muted);font-size:10.5px;line-height:1.6}
.ti-aside-actions{display:grid;gap:7px;margin-top:14px}
.ti-key-list{display:grid;gap:0}
.ti-key-row{display:grid;grid-template-columns:100px minmax(0,1fr);gap:10px;padding:9px 0;border-bottom:1px solid var(--ti-line-soft);font-size:9.5px;line-height:1.5}
.ti-key-row:last-child{border-bottom:0}.ti-key-row b{color:var(--ti-muted)}.ti-key-row span{color:var(--ti-text);overflow-wrap:anywhere}
.ti-weather-inline{display:none;margin-top:14px;border-top:1px solid var(--ti-line-soft);padding-top:14px}
.ti-weather-inline[data-visible="true"]{display:none!important}
.ti-weather-inline strong{display:block;color:var(--ti-navy);font-size:20px;margin-bottom:4px}.ti-weather-inline span{font-size:9.5px;color:var(--ti-muted)}

/* baggage detail composition */
.ti-baggage-cabins{display:grid;gap:12px;margin-top:18px}
.ti-baggage-block{border:1px solid var(--ti-line-dark);border-radius:20px;background:#fff;overflow:hidden}
.ti-baggage-head{padding:16px 18px;background:#f8fafc;display:flex;justify-content:space-between;gap:14px;align-items:center}
.ti-baggage-head strong{color:var(--ti-navy);font-size:13px}.ti-baggage-head span{font-size:9px;color:var(--ti-muted)}
.ti-fare-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:1px;background:var(--ti-line-soft)}
.ti-fare{background:#fff;padding:17px}.ti-fare h4{margin:0 0 9px;color:var(--ti-navy);font-size:11px}.ti-fare p{font-size:9.5px!important;line-height:1.55!important;margin-bottom:10px!important}
.ti-bag-fact{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--ti-line-soft);font-size:8.5px}.ti-bag-fact b{color:var(--ti-muted)}.ti-bag-fact span{color:var(--ti-text);text-align:right}

/* overlays and command palette */
.ti-overlay,.ti-search-layer{position:fixed;inset:0;z-index:9500;visibility:hidden;pointer-events:none}
.ti-overlay[data-open="true"],.ti-search-layer[data-open="true"]{visibility:visible;pointer-events:auto}
.ti-scrim{position:absolute;inset:0;background:rgba(3,17,31,.56);backdrop-filter:blur(6px);opacity:0;transition:opacity var(--ti-panel)}
.ti-overlay[data-open="true"] .ti-scrim,.ti-search-layer[data-open="true"] .ti-scrim{opacity:1}
.ti-sheet{
  position:absolute;right:0;top:0;bottom:0;width:min(540px,92vw);background:var(--ti-ivory);box-shadow:-24px 0 70px rgba(0,0,0,.22);
  transform:translateX(104%);transition:transform var(--ti-panel) var(--ti-ease);display:flex;flex-direction:column;overflow:hidden
}
.ti-overlay[data-open="true"] .ti-sheet{transform:translateX(0)}
.ti-sheet-head{padding:22px 24px;border-bottom:1px solid var(--ti-line-dark);display:flex;align-items:flex-start;justify-content:space-between;gap:18px;background:#fff}
.ti-sheet-head h2{margin:6px 0 4px;color:var(--ti-navy);font-size:25px;letter-spacing:-.04em}.ti-sheet-head p{margin:0;color:var(--ti-muted);font-size:10.5px;line-height:1.55}
.ti-sheet-body{padding:22px 24px 34px;overflow:auto;overscroll-behavior:contain;flex:1}
.ti-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ti-field{display:grid;gap:6px}.ti-field.ti-full{grid-column:1/-1}
.ti-field label{font-size:8.5px;color:var(--ti-muted);font-weight:800;text-transform:uppercase;letter-spacing:.08em}
.ti-field input,.ti-field select,.ti-field textarea{
  width:100%;border:1px solid rgba(2,46,100,.18);border-radius:13px;background:#fff;color:var(--ti-text);padding:12px 13px;outline:0
}
.ti-field textarea{min-height:135px;resize:vertical}
.ti-sheet-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:17px}
.ti-message-box{margin-top:16px;border-radius:14px;background:#fff;border:1px solid var(--ti-line-dark);padding:15px;color:var(--ti-body);font-size:10.5px;line-height:1.65}
.ti-message-box[data-tone="error"]{border-color:rgba(159,47,47,.25);background:#fff8f8;color:#7b2b2b}
.ti-message-box[data-tone="success"]{border-color:rgba(10,112,81,.22);background:#f6fffb;color:#245d4b}
.ti-message-box[hidden]{display:none}
.ti-airline-option{display:grid;grid-template-columns:46px minmax(0,1fr);gap:12px;align-items:center;padding:10px;border:1px solid var(--ti-line-dark);border-radius:14px;background:#fff;margin-top:10px}
.ti-airline-option img{width:42px;height:28px;object-fit:contain}.ti-airline-option strong{display:block;color:var(--ti-navy);font-size:11px}.ti-airline-option span{font-size:9px;color:var(--ti-muted)}
.ti-requirement-group{padding:16px 0;border-bottom:1px solid var(--ti-line-soft)}.ti-requirement-group:last-child{border-bottom:0}.ti-requirement-group h4{margin:0 0 8px;color:var(--ti-navy);font-size:12px}.ti-requirement-group p{margin:0;color:var(--ti-body);font-size:10px;line-height:1.6;white-space:pre-line}
.ti-requirement-field{padding:10px 0;border-bottom:1px solid var(--ti-line-soft)}.ti-requirement-field:last-child{border-bottom:0}.ti-requirement-field b{display:block;color:var(--ti-muted);font-size:8.5px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}.ti-requirement-field span{font-size:10.5px;color:var(--ti-text);line-height:1.55}

.ti-search-shell{
  position:absolute;left:50%;top:8vh;transform:translate(-50%,-14px);width:min(860px,calc(100% - 36px));max-height:84vh;
  background:#fff;border-radius:26px;box-shadow:0 30px 90px rgba(0,0,0,.28);overflow:hidden;opacity:0;transition:opacity var(--ti-panel),transform var(--ti-panel) var(--ti-ease)
}
.ti-search-layer[data-open="true"] .ti-search-shell{opacity:1;transform:translate(-50%,0)}
.ti-search-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--ti-line-dark)}
.ti-search-head input{border:0;outline:0;width:100%;font-size:16px;color:var(--ti-text);padding:12px 0;background:transparent}
.ti-search-esc{font-size:9px;color:var(--ti-muted);padding:6px 8px;border-radius:8px;border:1px solid var(--ti-line-dark)}
.ti-search-results{max-height:calc(84vh - 74px);overflow:auto;padding:10px;overscroll-behavior:contain}
.ti-search-group{padding:8px 6px 14px}.ti-search-group-title{font-size:8.5px;color:var(--ti-muted);font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:5px 8px 7px}
.ti-search-item{width:100%;border:0;border-radius:14px;background:transparent;display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:11px;align-items:center;padding:10px;text-align:left;color:var(--ti-text)}
.ti-search-item:hover,.ti-search-item[data-active="true"]{background:#f4f8fb}
.ti-search-icon{width:42px;height:42px;border-radius:13px;background:#edf6fa;color:var(--ti-navy);display:grid;place-items:center;overflow:hidden}.ti-search-icon img{width:100%;height:100%;object-fit:cover}.ti-search-icon.ti-search-logo{background:#fff;padding:7px}.ti-search-icon.ti-search-logo img{width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain;object-position:center;background:#fff}
.ti-search-copy strong{display:block;color:var(--ti-navy);font-size:11px}.ti-search-copy span{display:block;color:var(--ti-muted);font-size:9px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ti-search-type{font-size:8px;color:var(--ti-blue-soft);font-weight:800;text-transform:uppercase;letter-spacing:.05em}
.ti-search-empty{padding:42px 24px;text-align:center;color:var(--ti-muted);font-size:11px}

/* compact Alexandra launcher */
.ti-alexandra-launcher{position:fixed;right:18px;bottom:18px;z-index:7000;display:flex;align-items:center;gap:9px;border:1px solid rgba(2,46,100,.12);background:rgba(255,255,255,.94);backdrop-filter:blur(12px);border-radius:999px;padding:6px 12px 6px 6px;box-shadow:0 15px 42px rgba(2,46,100,.18);color:var(--ti-navy)}
.ti-alexandra-launcher:hover{transform:translateY(-1px)}
.ti-alexandra-avatar{width:40px;height:40px;border-radius:50%;overflow:hidden;background:var(--ti-navy)}.ti-alexandra-avatar video{width:100%;height:100%;object-fit:cover}
.ti-alexandra-launcher strong{font-size:9.5px}.ti-alexandra-launcher span{display:block;font-size:8px;color:var(--ti-muted);margin-top:2px}

/* React mount / fallback */
.ti-aircraft-host{margin-top:16px;min-height:180px}
.ti-aircraft-skeleton{border-radius:28px;overflow:hidden;background:linear-gradient(145deg,#0a2747,#0e3b65);min-height:300px;display:grid;place-items:center;color:#c4d7e9;border:1px solid rgba(95,199,207,.16)}
.ti-skeleton-lines{width:min(420px,76%);display:grid;gap:11px}.ti-skeleton-lines i{height:9px;border-radius:999px;background:linear-gradient(90deg,rgba(255,255,255,.05),rgba(255,255,255,.14),rgba(255,255,255,.05));background-size:200% 100%;animation:tiShimmer 1.4s linear infinite}.ti-skeleton-lines i:nth-child(2){width:72%}.ti-skeleton-lines i:nth-child(3){width:54%}
@keyframes tiShimmer{to{background-position:-200% 0}}
.ti-fleet-fallback{border-radius:26px;border:1px solid var(--ti-line-dark);background:#fff;padding:22px}
.ti-fleet-fallback h3{margin:0 0 7px;color:var(--ti-navy);font-size:18px}.ti-fleet-fallback>p{margin:0;color:var(--ti-muted);font-size:10.5px;line-height:1.6}
.ti-fallback-aircraft-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:18px}.ti-fallback-aircraft{border:1px solid var(--ti-line-dark);border-radius:18px;padding:15px}.ti-fallback-aircraft strong{display:block;color:var(--ti-navy);font-size:12px}.ti-fallback-aircraft span{display:block;color:var(--ti-muted);font-size:9px;margin-top:4px}.ti-fallback-cabins{display:flex;gap:5px;flex-wrap:wrap;margin-top:10px}.ti-fallback-cabins i{font-style:normal;font-size:8px;background:#f5f8fb;padding:5px 7px;border-radius:999px;color:#51647a}

/* Responsive */
@media(max-width:1080px){
  .ti-wrap{width:min(var(--ti-content),calc(100% - 40px))}
  .ti-atlas-codes{display:none}
  .ti-featured-layout{grid-template-columns:1fr}
  .ti-featured-list{grid-template-columns:1fr 1fr;gap:0 18px}
  .ti-gateway-a,.ti-gateway-b{grid-column:span 6}.ti-gateway-c,.ti-gateway-d,.ti-gateway-e,.ti-gateway-f,.ti-gateway-g{grid-column:span 4}
  .ti-profile-hero{grid-template-columns:1fr}.ti-profile-image{position:absolute;inset:0;z-index:0}.ti-profile-copy{min-height:470px}.ti-profile-hero:before{z-index:1;background:linear-gradient(90deg,rgba(3,17,31,.96),rgba(3,17,31,.76) 60%,rgba(3,17,31,.46))}
  .ti-detail-body{grid-template-columns:1fr}.ti-detail-aside{position:static;grid-template-columns:1fr 1fr}
}
@media(max-width:760px){
  .ti-wrap{width:calc(100% - 24px)}
  .ti-atlas{min-height:660px}.ti-atlas-inner{padding:58px 0 118px;align-items:flex-start}.ti-atlas h1{font-size:clamp(49px,15vw,76px);margin-top:14px}.ti-atlas-lede{font-size:14px;margin-bottom:26px}
  .ti-command{grid-template-columns:auto minmax(0,1fr) auto;border-radius:19px}.ti-command-key{display:none}.ti-command .ti-btn{width:44px;padding:0;font-size:0}.ti-command .ti-btn .ti-icon{width:18px;height:18px}
  .ti-action-rail{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-right:-12px;padding-right:12px}.ti-action-rail::-webkit-scrollbar{display:none}.ti-action-chip{white-space:nowrap}
  .ti-section{padding:54px 0}.ti-section.ti-section-tight{padding:38px 0}.ti-heading-row{display:block}.ti-heading-row p{margin-top:13px}.ti-heading-row h2{font-size:36px}
  .ti-journey-track{grid-auto-columns:82vw}.ti-stage-btn{min-height:185px}
  .ti-featured-main{min-height:390px;padding:26px}.ti-featured-list{grid-template-columns:1fr}.ti-question-btn{min-height:88px}
  .ti-gateway-grid{grid-template-columns:1fr}.ti-gateway-a,.ti-gateway-b,.ti-gateway-c,.ti-gateway-d,.ti-gateway-e,.ti-gateway-f,.ti-gateway-g{grid-column:auto;min-height:200px}.ti-gateway-icon{margin-bottom:36px}
  .ti-entity{grid-template-columns:98px minmax(0,1fr);min-height:132px}.ti-entity-media{min-height:132px}.ti-entity-chevron{display:none}.ti-entity-copy{padding:16px}.ti-entity-copy h3{font-size:16px}.ti-entity-copy p{-webkit-line-clamp:3;font-size:9.5px}.ti-entity-tags{margin-top:8px}
  .ti-support-grid{grid-template-columns:1fr}.ti-support-actions{justify-content:flex-start}
  .ti-backbar{padding:15px 0}.ti-profile-hero{border-radius:24px;min-height:430px}.ti-profile-copy{padding:28px 22px;min-height:430px}.ti-profile-copy h1{font-size:42px}.ti-profile-logo{margin-bottom:25px}.ti-profile-image,.ti-profile-fallback{min-height:430px}.ti-profile-code{font-size:54px}
  .ti-section-nav-wrap{margin-left:-12px;margin-right:-12px;padding:0 12px}.ti-detail-body{padding-top:16px;gap:16px}.ti-detail-aside{grid-template-columns:1fr}.ti-story-section{padding-top:25px}
  .ti-sheet{top:auto;left:0;right:0;bottom:0;width:100%;max-height:min(88svh,780px);border-radius:25px 25px 0 0;transform:translateY(104%)}.ti-overlay[data-open="true"] .ti-sheet{transform:translateY(0)}.ti-sheet-body{padding-bottom:calc(28px + env(safe-area-inset-bottom))}
  .ti-form-grid{grid-template-columns:1fr}.ti-field.ti-full{grid-column:auto}
  .ti-search-shell{inset:0;width:100%;height:100dvh;max-height:none;border-radius:0;transform:translateY(12px);left:0;top:0}.ti-search-layer[data-open="true"] .ti-search-shell{transform:none}.ti-search-results{max-height:calc(100dvh - 75px);padding-bottom:calc(20px + env(safe-area-inset-bottom))}.ti-search-esc{font-size:0;border:0;padding:8px}.ti-search-esc:before{content:"Close";font-size:9px}
  .ti-alexandra-launcher{right:10px;bottom:calc(10px + env(safe-area-inset-bottom));padding-right:8px}.ti-alexandra-launcher .ti-alexandra-label{display:none}
}
@media(max-width:460px){
  .ti-entity{grid-template-columns:82px minmax(0,1fr)}.ti-entity-copy{padding:13px}.ti-entity-tags .ti-mini-tag:nth-child(n+3){display:none}
  .ti-featured-main{min-height:360px}.ti-profile-meta span:nth-child(n+5){display:none}
}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important}
  .ti-route-art{display:none}
}

/* =========================================================
   SKANDI TRAVEL INFO V12 VISUAL SYSTEM
   Exact Home service-card palette + richer SKANDI motion.
   Presentation only. Existing Travel Info contracts remain unchanged.
   ========================================================= */
body{
  background:#fff;
}
.ti-home{
  background:#fff;
}
.ti-home main{
  position:relative;
  isolation:isolate;
  background:
    radial-gradient(circle at 8% 12%,rgba(95,199,207,.08),transparent 18%),
    radial-gradient(circle at 92% 46%,rgba(40,92,168,.06),transparent 18%),
    #fff;
}
.ti-home main::before{
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  pointer-events:none;
  opacity:.36;
  background-image:
    linear-gradient(rgba(2,46,100,.032) 1px,transparent 1px),
    linear-gradient(90deg,rgba(2,46,100,.032) 1px,transparent 1px);
  background-size:52px 52px;
  mask-image:linear-gradient(180deg,transparent 0,#000 10%,#000 78%,transparent 100%);
}
.ti-section{
  position:relative;
}
.ti-section-tint{
  background:var(--ti-home-section);
}

/* Hero becomes a richer digital travel atlas while staying SKANDI. */
.ti-atlas{
  --hero-x:72%;
  --hero-y:24%;
  min-height:clamp(640px,80svh,900px);
  background:
    radial-gradient(circle at var(--hero-x) var(--hero-y),rgba(95,199,207,.24),transparent 22%),
    radial-gradient(circle at 12% 78%,rgba(40,92,168,.34),transparent 28%),
    radial-gradient(circle at 88% 88%,rgba(11,92,133,.26),transparent 26%),
    linear-gradient(135deg,#03111f 0%,#022e64 52%,#0b5c85 100%);
  box-shadow:inset 0 -1px rgba(255,255,255,.08);
}
.ti-atlas:before{
  inset:-8%;
  opacity:.62;
  background-image:
    linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px),
    radial-gradient(circle at 26% 35%,rgba(255,255,255,.22) 0 1px,transparent 1.7px),
    radial-gradient(circle at 70% 58%,rgba(95,199,207,.30) 0 1px,transparent 1.7px),
    radial-gradient(circle at 48% 76%,rgba(255,255,255,.16) 0 1px,transparent 1.7px);
  background-size:44px 44px,44px 44px,78px 78px,112px 112px,156px 156px;
  animation:tiAtlasGrid 26s linear infinite;
  mask-image:linear-gradient(to bottom,black 0 72%,transparent 100%);
}
.ti-atlas:after{
  height:250px;
  background:
    linear-gradient(to bottom,
      transparent 0%,
      rgba(243,246,248,.08) 24%,
      rgba(243,246,248,.60) 72%,
      #fff 100%);
}
@keyframes tiAtlasGrid{
  from{background-position:0 0,0 0,0 0,0 0,0 0}
  to{background-position:88px 44px,44px 88px,78px 0,-112px 0,156px 0}
}
.ti-orbit{
  box-shadow:0 0 40px rgba(95,199,207,.04);
  animation:tiOrbitFloat 10s ease-in-out infinite alternate;
}
.ti-orbit-b{animation-delay:-3s}
@keyframes tiOrbitFloat{
  from{translate:0 0;opacity:.56}
  to{translate:-14px 9px;opacity:.96}
}
.ti-route-art{
  opacity:.72;
  filter:drop-shadow(0 0 10px rgba(95,199,207,.14));
}
.ti-route-art path{
  stroke-width:1.25;
  animation-duration:14s;
}
.ti-route-art circle{
  animation:tiRoutePulse 2.8s ease-in-out infinite;
}
@keyframes tiRoutePulse{
  50%{r:5px;opacity:.55}
}
.ti-atlas-copy{
  animation:tiHeroEnter .9s cubic-bezier(.16,1,.3,1) both;
}
.ti-atlas h1{
  text-shadow:0 16px 44px rgba(0,0,0,.20);
}
.ti-atlas-lede{
  color:#d4e1ee;
}
@keyframes tiHeroEnter{
  from{opacity:0;transform:translateY(24px)}
  to{opacity:1;transform:none}
}
.ti-command{
  border-color:rgba(255,255,255,.24);
  background:rgba(255,255,255,.12);
  box-shadow:0 26px 72px rgba(1,13,28,.28);
  backdrop-filter:blur(22px) saturate(1.16);
  -webkit-backdrop-filter:blur(22px) saturate(1.16);
  transition:transform .32s var(--ti-ease),background .28s ease,border-color .28s ease,box-shadow .28s ease;
}
.ti-command::before{
  content:"";
  position:absolute;
  inset:0;
  border-radius:inherit;
  pointer-events:none;
  background:linear-gradient(115deg,transparent 0 34%,rgba(255,255,255,.15) 48%,transparent 62%);
  background-size:220% 100%;
  background-position:-140% 0;
  transition:background-position .7s var(--ti-ease);
}
.ti-command:focus-within{
  transform:translateY(-3px);
  background:rgba(255,255,255,.16);
  border-color:rgba(95,199,207,.52);
  box-shadow:0 32px 82px rgba(1,13,28,.34),0 0 0 4px rgba(95,199,207,.08);
}
.ti-command:focus-within::before{background-position:160% 0}
.ti-action-chip{
  position:relative;
  overflow:hidden;
  background:rgba(255,255,255,.07);
  backdrop-filter:blur(12px);
  transition:transform .22s var(--ti-ease),background .22s ease,border-color .22s ease;
}
.ti-action-chip:hover{
  transform:translateY(-2px);
  background:rgba(217,241,241,.16);
  border-color:rgba(95,199,207,.42);
}
.ti-code-chip{
  padding:7px 10px;
  border-radius:12px;
  background:rgba(255,255,255,.045);
  backdrop-filter:blur(10px);
}

/* Headings */
.ti-heading-row h2{
  color:#022e64;
  letter-spacing:-.058em;
}
.ti-heading-row p{
  color:#5d6878;
}
.ti-kicker.ti-kicker-dark{
  color:#285ca8;
}

/* Journey rail becomes a modern Home-palette card rail. */
.ti-journey-track{
  gap:12px;
  padding:5px 2px 18px;
  border:0;
}
.ti-stage-btn{
  --stage-bg:#fff;
  --stage-fg:#022e64;
  --stage-copy:#667085;
  min-height:218px;
  border:1px solid rgba(2,46,100,.08);
  border-radius:22px;
  background:var(--stage-bg);
  color:var(--stage-fg);
  box-shadow:0 10px 28px rgba(2,46,100,.07);
  transition:transform .3s var(--ti-ease),box-shadow .3s ease,border-color .2s ease,background .2s ease;
}
.ti-stage-btn:nth-child(5n+1){
  --stage-bg:linear-gradient(135deg,#022e64,#0b5c85);
  --stage-fg:#fff;
  --stage-copy:rgba(255,255,255,.74);
}
.ti-stage-btn:nth-child(5n+2){--stage-bg:#fff}
.ti-stage-btn:nth-child(5n+3){--stage-bg:#d9f1f1}
.ti-stage-btn:nth-child(5n+4){
  --stage-bg:#f2e9dc;
  --stage-fg:#3c2f20;
  --stage-copy:#6d6254;
}
.ti-stage-btn:nth-child(5n+5){--stage-bg:#e9eef8}
.ti-stage-btn:last-child{border-right:1px solid rgba(2,46,100,.08)}
.ti-stage-btn:hover,.ti-stage-btn[aria-pressed="true"]{
  background:var(--stage-bg);
  transform:translateY(-5px);
  border-color:rgba(95,199,207,.42);
  box-shadow:0 20px 42px rgba(2,46,100,.14);
}
.ti-stage-btn h3{color:var(--stage-fg)}
.ti-stage-btn p{color:var(--stage-copy)}
.ti-stage-no{color:inherit;opacity:.64}
.ti-stage-arrow{color:inherit}
.ti-stage-btn:after{
  left:18px;right:18px;height:3px;
  background:#5fc7cf;
}

/* Popular help follows the same palette and no longer reads as a plain list. */
.ti-featured-main{
  background:linear-gradient(135deg,#022e64,#0b5c85);
  box-shadow:0 18px 46px rgba(2,46,100,.18);
  border:1px solid rgba(255,255,255,.12);
  transition:transform .32s var(--ti-ease),box-shadow .32s ease;
}
.ti-featured-main:before{
  background:
    radial-gradient(circle at 88% 8%,rgba(95,199,207,.30),transparent 30%),
    linear-gradient(120deg,transparent 0 34%,rgba(255,255,255,.08) 48%,transparent 62%),
    linear-gradient(to top,rgba(2,46,100,.72),transparent 68%);
  background-size:auto,220% 100%,auto;
  animation:tiFeaturedSweep 8s ease-in-out infinite;
}
@keyframes tiFeaturedSweep{
  0%,20%{background-position:center,-120% 0,center}
  72%,100%{background-position:center,170% 0,center}
}
.ti-featured-main:hover{
  transform:translateY(-5px);
  box-shadow:0 28px 62px rgba(2,46,100,.24);
}
.ti-featured-list{
  display:grid;
  gap:10px;
  border:0;
}
.ti-question-btn{
  --q-bg:#fff;
  --q-fg:#022e64;
  --q-copy:#667085;
  min-height:0;
  padding:18px;
  border:1px solid rgba(2,46,100,.08);
  border-radius:18px;
  background:var(--q-bg);
  color:var(--q-fg);
  box-shadow:0 8px 22px rgba(2,46,100,.055);
  transition:transform .24s var(--ti-ease),box-shadow .24s ease,border-color .2s ease;
}
.ti-question-btn:nth-child(4n+1){--q-bg:#fff}
.ti-question-btn:nth-child(4n+2){--q-bg:#d9f1f1}
.ti-question-btn:nth-child(4n+3){
  --q-bg:#f2e9dc;
  --q-fg:#3c2f20;
  --q-copy:#6d6254;
}
.ti-question-btn:nth-child(4n+4){--q-bg:#e9eef8}
.ti-question-btn:hover{
  background:var(--q-bg);
  transform:translateX(5px);
  border-color:rgba(95,199,207,.44);
  box-shadow:0 14px 30px rgba(2,46,100,.10);
}
.ti-question-copy strong{color:var(--q-fg)}
.ti-question-copy span{color:var(--q-copy)}
.ti-question-index{color:#285ca8}

/* Library gateway cards now use the exact Home service-card surfaces. */
.ti-gateway{
  border:1px solid rgba(2,46,100,.08);
  box-shadow:0 12px 30px rgba(2,46,100,.08);
  transform-style:preserve-3d;
  transition:transform .34s cubic-bezier(.16,1,.3,1),box-shadow .34s ease,border-color .2s ease;
}
.ti-gateway-a,.ti-gateway-f{
  background:linear-gradient(135deg,#022e64,#0b5c85);
  color:#fff;
}
.ti-gateway-b,.ti-gateway-g{
  background:#fff;
  color:#022e64;
}
.ti-gateway-c{
  background:#d9f1f1;
  color:#022e64;
}
.ti-gateway-d{
  background:#f2e9dc;
  color:#3c2f20;
}
.ti-gateway-e{
  background:#e9eef8;
  color:#022e64;
}
.ti-gateway:before{
  background:
    radial-gradient(circle at var(--fx-x,82%) var(--fx-y,12%),rgba(255,255,255,.30),transparent 26%),
    linear-gradient(120deg,rgba(255,255,255,.09),transparent 36%);
  opacity:.66;
}
.ti-gateway-a:before,.ti-gateway-f:before{
  background:
    radial-gradient(circle at var(--fx-x,82%) var(--fx-y,12%),rgba(95,199,207,.27),transparent 32%),
    linear-gradient(120deg,rgba(255,255,255,.11),transparent 38%);
}
.ti-gateway:after{
  border-color:currentColor;
  opacity:.13;
  transition:transform .55s var(--ti-ease),opacity .3s ease;
}
.ti-gateway:hover{
  transform:translateY(-7px);
  border-color:rgba(95,199,207,.42);
  box-shadow:0 24px 54px rgba(2,46,100,.16);
}
.ti-gateway:hover:after{
  transform:scale(1.14) translate(-7px,7px);
  opacity:.22;
}
.ti-gateway-icon{
  color:inherit;
  background:rgba(255,255,255,.15);
  border-color:rgba(255,255,255,.24);
  box-shadow:inset 0 1px rgba(255,255,255,.28);
}
.ti-gateway-b .ti-gateway-icon,.ti-gateway-c .ti-gateway-icon,.ti-gateway-d .ti-gateway-icon,.ti-gateway-e .ti-gateway-icon,.ti-gateway-g .ti-gateway-icon{
  background:rgba(2,46,100,.055);
  border-color:rgba(2,46,100,.08);
}
.ti-gateway h3{color:inherit}
.ti-gateway p{color:inherit;opacity:.72}
.ti-gateway-count{
  color:inherit;
  border-color:currentColor;
  opacity:.76;
}

/* Directory cards use the same Home five-card cycle. */
.ti-directory-list{gap:14px}
.ti-entity{
  --entity-bg:#fff;
  --entity-fg:#102033;
  --entity-title:#022e64;
  --entity-muted:#667085;
  --entity-tag-bg:#f5f8fb;
  --entity-tag-fg:#617287;
  background:var(--entity-bg);
  color:var(--entity-fg);
  border-color:rgba(2,46,100,.08);
  box-shadow:0 8px 24px rgba(2,46,100,.055);
  transition:transform .28s var(--ti-ease),box-shadow .28s ease,border-color .2s ease;
}
.ti-entity:nth-child(5n+1){
  --entity-bg:linear-gradient(135deg,#022e64,#0b5c85);
  --entity-fg:#fff;
  --entity-title:#fff;
  --entity-muted:rgba(255,255,255,.73);
  --entity-tag-bg:rgba(255,255,255,.12);
  --entity-tag-fg:#fff;
}
.ti-entity:nth-child(5n+2){--entity-bg:#fff}
.ti-entity:nth-child(5n+3){--entity-bg:#d9f1f1}
.ti-entity:nth-child(5n+4){
  --entity-bg:#f2e9dc;
  --entity-fg:#3c2f20;
  --entity-title:#3c2f20;
  --entity-muted:#6d6254;
  --entity-tag-bg:rgba(60,47,32,.07);
  --entity-tag-fg:#5c4d3c;
}
.ti-entity:nth-child(5n+5){--entity-bg:#e9eef8}
.ti-entity:hover{
  transform:translateY(-4px);
  border-color:rgba(95,199,207,.48);
  box-shadow:0 18px 38px rgba(2,46,100,.13);
}
.ti-entity-type{color:var(--entity-muted)}
.ti-entity-copy h3{color:var(--entity-title)}
.ti-entity-copy p{color:var(--entity-muted)}
.ti-mini-tag{
  background:var(--entity-tag-bg);
  color:var(--entity-tag-fg);
}
.ti-entity-chevron{color:var(--entity-title)}
.ti-entity-media{
  background:linear-gradient(145deg,#f3f6f8,#e9eef8);
}
.ti-entity-media::after{
  content:"";
  position:absolute;
  inset:0;
  pointer-events:none;
  background:linear-gradient(125deg,rgba(255,255,255,.20),transparent 36%);
}

/* Support chapter uses the Home hero-card gradient. */
.ti-support-chapter{
  background:linear-gradient(135deg,#022e64,#0b5c85);
  box-shadow:inset 0 1px rgba(255,255,255,.08);
}
.ti-support-chapter:before{
  content:"";
  position:absolute;
  inset:0;
  pointer-events:none;
  background:
    radial-gradient(circle at 10% 0%,rgba(95,199,207,.20),transparent 30%),
    radial-gradient(circle at 92% 80%,rgba(255,255,255,.08),transparent 26%),
    linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);
  background-size:auto,auto,46px 46px,46px 46px;
}
.ti-support-chapter:after{
  border-color:rgba(95,199,207,.26);
  animation:tiSupportOrbit 11s ease-in-out infinite alternate;
}
@keyframes tiSupportOrbit{
  to{transform:translate(-18px,20px) scale(1.08)}
}

/* Search and overlay glass treatment. */
.ti-search-shell{
  border:1px solid rgba(219,227,239,.92);
  box-shadow:0 34px 92px rgba(1,25,55,.28);
}
.ti-search-head{
  background:#fff;
}
.ti-search-item{
  transition:transform .18s ease,background .18s ease;
}
.ti-search-item:hover,.ti-search-item[data-active="true"]{
  background:#f3f6f8;
  transform:translateX(3px);
}
.ti-sheet{
  background:#f3f6f8;
}
.ti-sheet-head{
  background:rgba(255,255,255,.94);
  backdrop-filter:blur(18px);
}
.ti-field input,.ti-field select,.ti-field textarea{
  box-shadow:0 4px 14px rgba(2,46,100,.035);
  transition:border-color .2s ease,box-shadow .2s ease,transform .2s ease;
}
.ti-field input:focus,.ti-field select:focus,.ti-field textarea:focus{
  border-color:#5fc7cf;
  box-shadow:0 0 0 4px rgba(95,199,207,.12),0 10px 24px rgba(2,46,100,.08);
  transform:translateY(-1px);
}

/* Detail experience */
.ti-detail-view{
  background:
    radial-gradient(circle at 90% 8%,rgba(95,199,207,.09),transparent 20%),
    linear-gradient(180deg,#f3f6f8 0%,#fff 24%,#f7faff 100%);
}
.ti-profile-hero{
  background:linear-gradient(135deg,#022e64,#0b5c85);
  box-shadow:0 24px 64px rgba(2,46,100,.18);
}
.ti-profile-hero:before{
  background:
    radial-gradient(circle at 80% 12%,rgba(95,199,207,.24),transparent 30%),
    linear-gradient(90deg,rgba(2,46,100,.96) 0%,rgba(2,46,100,.80) 52%,rgba(2,46,100,.22) 100%);
}
.ti-profile-hero:after{
  content:"";
  position:absolute;
  inset:0;
  z-index:1;
  pointer-events:none;
  opacity:.42;
  background:
    linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);
  background-size:42px 42px;
  mask-image:linear-gradient(90deg,#000,rgba(0,0,0,.4),transparent);
}
.ti-profile-copy{z-index:3}
.ti-profile-image{z-index:0}
.ti-section-nav-wrap{
  background:rgba(255,255,255,.90);
  border-color:rgba(2,46,100,.08);
  box-shadow:0 10px 28px rgba(2,46,100,.055);
}
.ti-section-link:hover,.ti-section-link[aria-current="true"]{
  background:#e9eef8;
  color:#022e64;
}
.ti-story-stack{
  gap:14px;
}
.ti-story-section{
  --story-bg:#fff;
  --story-fg:#102033;
  --story-title:#022e64;
  --story-muted:#4d5f74;
  scroll-margin-top:94px;
  border:1px solid rgba(2,46,100,.07);
  border-radius:22px;
  padding:28px;
  background:var(--story-bg);
  box-shadow:0 9px 28px rgba(2,46,100,.055);
}
.ti-story-section:first-child{border-top:1px solid rgba(2,46,100,.07);padding-top:28px}
.ti-story-section:nth-child(4n+2){--story-bg:#e9eef8}
.ti-story-section:nth-child(4n+3){--story-bg:#d9f1f1}
.ti-story-section:nth-child(4n+4){
  --story-bg:#f2e9dc;
  --story-fg:#3c2f20;
  --story-title:#3c2f20;
  --story-muted:#6d6254;
}
.ti-story-section h2{color:var(--story-title)}
.ti-story-section p,.ti-rich-text,.ti-bullet-list li{color:var(--story-muted)}
.ti-story-eyebrow{color:#285ca8}
.ti-aside-card{
  border-color:rgba(2,46,100,.07);
  box-shadow:0 9px 28px rgba(2,46,100,.055);
}
.ti-detail-aside .ti-aside-card:nth-child(1){background:#e9eef8}
.ti-detail-aside .ti-aside-card:nth-child(2){background:#fff}
.ti-fact:nth-child(4n+1){background:#fff}
.ti-fact:nth-child(4n+2){background:#d9f1f1}
.ti-fact:nth-child(4n+3){background:#f2e9dc}
.ti-fact:nth-child(4n+4){background:#e9eef8}
.ti-fact{
  border-color:rgba(2,46,100,.07);
  box-shadow:0 5px 14px rgba(2,46,100,.035);
}

/* Alexandra */
.ti-alexandra-launcher{
  border-color:rgba(2,46,100,.09);
  background:rgba(255,255,255,.96);
  box-shadow:0 16px 44px rgba(2,46,100,.18);
  transition:transform .22s var(--ti-ease),box-shadow .22s ease;
}
.ti-alexandra-launcher::before{
  content:"";
  position:absolute;
  left:7px;
  top:7px;
  width:38px;
  height:38px;
  border-radius:50%;
  border:1px solid rgba(95,199,207,.42);
  animation:tiAlexPulse 2.4s ease-out infinite;
  pointer-events:none;
}
@keyframes tiAlexPulse{
  0%{transform:scale(.86);opacity:.72}
  80%,100%{transform:scale(1.55);opacity:0}
}
.ti-alexandra-launcher:hover{
  transform:translateY(-3px);
  box-shadow:0 22px 52px rgba(2,46,100,.24);
}

/* Scroll reveal + pointer-reactive surfaces */
.ti-motion-reveal{
  opacity:0;
  transform:translateY(24px) scale(.988);
}
.ti-motion-reveal.ti-motion-visible{
  opacity:1;
  transform:none;
  transition:
    opacity .72s cubic-bezier(.16,1,.3,1),
    transform .72s cubic-bezier(.16,1,.3,1);
}
.ti-reactive-card{
  --fx-x:50%;
  --fx-y:50%;
  will-change:transform;
}
.ti-reactive-card::selection{background:rgba(95,199,207,.24)}

@media(max-width:760px){
  .ti-atlas{min-height:680px}
  .ti-stage-btn{min-height:196px}
  .ti-question-btn:hover{transform:none}
  .ti-story-section{padding:22px;border-radius:18px}
  .ti-story-section:first-child{padding-top:22px}
}
@media(prefers-reduced-motion:reduce){
  .ti-atlas:before,.ti-orbit,.ti-route-art circle,.ti-featured-main:before,.ti-support-chapter:after,.ti-alexandra-launcher::before{
    animation:none!important;
  }
  .ti-motion-reveal{opacity:1!important;transform:none!important}
}

</style>
<style>

/* =========================================================
   SKANDI Travel Info V12 — V11/V12 HYBRID VISUAL SYSTEM
   V11 clarity + V12 motion, tabs, structured data and cabin interactions.
   Presentation only; V12 bridge, messages and data ownership are unchanged.
   ========================================================= */
:root{
  --hybrid-blue:#022e64;
  --hybrid-blue-2:#0b3a7a;
  --hybrid-aqua:#5FC7CF;
  --hybrid-soft:#f7f9fc;
  --hybrid-ice:#eef4fb;
  --hybrid-line:#e2e9f1;
  --hybrid-text:#15243a;
  --hybrid-muted:#607187;
  --hybrid-shadow:0 12px 34px rgba(2,46,100,.08);
  --hybrid-shadow-lg:0 22px 56px rgba(2,46,100,.13);
}
body{background:#fff;color:var(--hybrid-text)}
.ti-home{background:#fff}
.ti-wrap{width:min(1220px,calc(100% - 56px))}

/* V11 photo warmth + V12 immersive hero behavior */
.ti-atlas{
  min-height:560px;
  background:linear-gradient(135deg,#031b38,#0a3e70);
}
.ti-atlas:before{
  inset:0;
  opacity:1;
  mask-image:none;
  background:
    linear-gradient(105deg,rgba(2,26,55,.94) 0%,rgba(2,46,100,.78) 46%,rgba(2,46,100,.40) 100%),
    url('https://static.wixstatic.com/media/394052_5cdf82d3f14a4e76ae9fd32b558a16f0~mv2.png') center 38%/cover no-repeat;
}
.ti-atlas:after{height:92px;background:linear-gradient(to bottom,transparent,#fff)}
.ti-atlas-inner{min-height:560px;padding:76px 0 94px;align-items:center}
.ti-atlas-copy{max-width:840px}
.ti-atlas h1{font-size:clamp(48px,6.2vw,76px);font-weight:650;letter-spacing:-.055em;max-width:820px}
.ti-atlas-lede{font-size:16px;max-width:680px;line-height:1.7;color:#eef6ff}
.ti-orbit,.ti-route-art,.ti-atlas-codes,.ti-network-meta{display:none!important}
.ti-hero-search{max-width:760px;border-radius:16px;background:#fff;border:1px solid rgba(255,255,255,.78);box-shadow:0 16px 42px rgba(0,0,0,.18)}
.ti-hero-search input{font-size:13px;color:#1d2c40}
.ti-atlas-status{max-width:760px}

/* Airier V11 section rhythm */
.ti-section{padding:58px 0}
.ti-section.ti-section-tight{padding:42px 0}
.ti-section-tint{background:var(--hybrid-soft)}
.ti-heading-row{margin-bottom:22px;align-items:flex-end}
.ti-heading-row h2{font-size:clamp(29px,3.2vw,42px);font-weight:650;letter-spacing:-.045em}
.ti-heading-row p{font-size:12.5px;color:var(--hybrid-muted)}

/* Journey: V11 cards, V12 reactive motion */
.ti-journey-track{
  grid-auto-flow:row;
  grid-auto-columns:auto;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:15px;
  overflow:visible;
  border:0;
  scroll-snap-type:none;
}
.ti-stage-btn{
  min-height:172px;
  border:1px solid var(--hybrid-line)!important;
  border-radius:18px;
  background:#fff;
  padding:21px;
  box-shadow:0 7px 22px rgba(2,46,100,.045);
}
.ti-stage-btn:hover,.ti-stage-btn[aria-pressed="true"]{background:#fff;box-shadow:var(--hybrid-shadow);border-color:rgba(95,199,207,.55)!important}
.ti-stage-btn:after{left:21px;right:21px;background:var(--hybrid-aqua)}
.ti-stage-btn h3{margin:34px 0 8px;font-size:17px}
.ti-stage-btn p{font-size:10.5px;color:var(--hybrid-muted)}

/* Featured help: one strong V12 panel, lighter V11 supporting cards */
.ti-featured-layout{grid-template-columns:minmax(0,1.2fr) minmax(340px,.8fr);gap:16px}
.ti-featured-main{min-height:350px;border-radius:22px;padding:32px;background:linear-gradient(135deg,#022e64,#0b5c85);box-shadow:var(--hybrid-shadow-lg)}
.ti-featured-main:before{background:radial-gradient(circle at 88% 10%,rgba(95,199,207,.26),transparent 34%),linear-gradient(to top,rgba(2,26,55,.72),transparent 60%)}
.ti-featured-main h3{font-size:clamp(27px,3.2vw,42px)}
.ti-featured-list{border:0;gap:9px}
.ti-question-btn{min-height:88px;border:1px solid var(--hybrid-line);border-radius:16px;background:#fff;padding:14px;box-shadow:0 5px 17px rgba(2,46,100,.035)}
.ti-question-btn:hover{background:#fff;border-color:rgba(95,199,207,.48);box-shadow:var(--hybrid-shadow)}

/* Libraries: remove internal counts and dark mosaic clutter */
.ti-gateway-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.ti-gateway,.ti-gateway-a,.ti-gateway-b,.ti-gateway-c,.ti-gateway-d,.ti-gateway-e,.ti-gateway-f,.ti-gateway-g{
  grid-column:auto;
  min-height:190px;
  border:1px solid var(--hybrid-line);
  border-radius:19px;
  color:var(--hybrid-blue);
  background:#fff;
  box-shadow:0 7px 24px rgba(2,46,100,.05);
  padding:21px;
}
.ti-gateway:nth-child(4n+1){background:#eef4fb}
.ti-gateway:nth-child(4n+2){background:#edf8f8}
.ti-gateway:nth-child(4n+3){background:#f7f4ef}
.ti-gateway:nth-child(4n){background:#f4f7fb}
.ti-gateway:before,.ti-gateway:after{display:none}
.ti-gateway:hover{transform:translateY(-3px);border-color:rgba(95,199,207,.52);box-shadow:var(--hybrid-shadow)}
.ti-gateway-icon{margin-bottom:34px;background:#fff;border:1px solid rgba(2,46,100,.10);color:var(--hybrid-blue);box-shadow:0 5px 15px rgba(2,46,100,.05)}
.ti-gateway p{color:var(--hybrid-muted);opacity:1;font-size:10.5px}
.ti-gateway-count,.ti-result-count{display:none!important}

/* Directory: clean V11 list cards */
.ti-directory-shell{border-top:0;padding-top:8px}
.ti-filter-row{margin-bottom:17px}
.ti-filter-btn{min-height:38px;border-color:var(--hybrid-line);font-size:9.5px}
.ti-directory-list{gap:11px}
.ti-entity{grid-template-columns:150px minmax(0,1fr) 38px;min-height:132px;border-color:var(--hybrid-line);border-radius:17px;box-shadow:0 5px 18px rgba(2,46,100,.035)}
.ti-entity:hover{box-shadow:var(--hybrid-shadow);border-color:rgba(95,199,207,.50)}
.ti-entity-media{min-height:132px}
.ti-entity-copy{padding:19px 21px}
.ti-entity-copy h3{font-size:18px}
.ti-entity-tags{display:none}

/* V11-style detail hero with V12 information architecture */
.ti-detail-view{background:#fff}
.ti-backbar{padding:18px 0 12px}
.ti-back-btn{background:#f2f5f9;border-radius:999px;padding:10px 15px;font-size:10.5px}
.ti-back-btn:hover{background:#e9f1fa}
.ti-profile-hero{
  min-height:340px;
  border-radius:22px;
  color:var(--hybrid-blue);
  background:linear-gradient(135deg,#eef4fb,#f9fbfd);
  border:1px solid var(--hybrid-line);
  grid-template-columns:minmax(0,1.15fr) minmax(320px,.85fr);
  box-shadow:var(--hybrid-shadow);
}
.ti-profile-hero:before{display:none}
.ti-profile-copy{padding:38px 42px;justify-content:center}
.ti-profile-logo{width:78px;height:56px;margin-bottom:22px;box-shadow:0 7px 20px rgba(2,46,100,.08)}
.ti-profile-code{font-size:clamp(34px,5vw,58px);color:var(--hybrid-blue);font-weight:650;margin-bottom:5px}
.ti-profile-copy h1{font-size:clamp(34px,4.5vw,56px);color:var(--hybrid-blue);font-weight:650;letter-spacing:-.052em}
.ti-profile-copy p{color:var(--hybrid-muted);font-size:12.5px}
.ti-profile-meta{margin-top:16px}
.ti-profile-meta span{background:#fff;border:1px solid var(--hybrid-line);color:var(--hybrid-blue);font-size:8.5px;padding:6px 9px}
.ti-profile-meta span:nth-child(n+4){display:none}
.ti-profile-image,.ti-profile-fallback{min-height:340px}
.ti-profile-image:after{background:linear-gradient(90deg,rgba(238,244,251,.26),transparent 45%)}
.ti-profile-fallback{background:linear-gradient(135deg,#dfeaf6,#edf7f8)}
.ti-profile-fallback strong{color:rgba(2,46,100,.35);font-size:64px}
.ti-profile-fallback:before{border-color:rgba(2,46,100,.10)}

/* V12 tabs kept, V11 visual treatment */
.ti-section-nav-wrap{margin-top:16px;background:rgba(255,255,255,.94);border:1px solid var(--hybrid-line);border-radius:16px;box-shadow:0 8px 24px rgba(2,46,100,.05);top:8px;padding:0 8px}
.ti-section-nav{padding:8px 0}
.ti-section-link{font-size:9px;padding:9px 12px}
.ti-section-nav[data-mode="airline-tabs"] .ti-section-link{background:transparent;border:0;font-size:9.5px}
.ti-section-nav[data-mode="airline-tabs"] .ti-section-link[aria-selected="true"]{background:var(--hybrid-blue);color:#fff;box-shadow:none}

/* Cleaner detail cards */
.ti-detail-body{padding:18px 0 72px;gap:22px;grid-template-columns:minmax(0,1fr) 300px}
.ti-story-stack,.ti-tab-panel{gap:13px}
.ti-story-section{
  scroll-margin-top:90px;
  border:1px solid var(--hybrid-line)!important;
  border-radius:18px;
  background:#fff;
  padding:22px 23px!important;
  box-shadow:0 5px 19px rgba(2,46,100,.035);
}
.ti-story-section h2{font-size:clamp(22px,2.4vw,31px);margin-bottom:11px}
.ti-story-section p,.ti-rich-text{font-size:11.5px;line-height:1.72;color:#52657b}
.ti-structured-grid{gap:9px}
.ti-structured-item,.ti-structured-list li{background:#f9fbfd;border-color:var(--hybrid-line)}
.ti-detail-aside{top:76px;gap:10px}
.ti-aside-card{border-radius:17px;border-color:var(--hybrid-line);padding:18px;box-shadow:0 5px 18px rgba(2,46,100,.035)}
.ti-detail-aside .ti-aside-card:nth-child(1){background:#eef4fb}
.ti-weather-inline{display:none!important}

/* Less operational / diagnostic surface */
.cab-layout-note,.cab-map-note{display:none!important}

/* Keep V12 interaction, soften V12 motion */
.ti-motion-reveal{transform:translateY(14px);opacity:0}
.ti-motion-reveal.ti-motion-visible{transform:none;opacity:1}
.ti-reactive-card{will-change:transform}

@media(max-width:1040px){
  .ti-gateway-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ti-journey-track{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:760px){
  .ti-wrap{width:min(100% - 24px,1220px)}
  .ti-atlas{min-height:590px}
  .ti-atlas-inner{min-height:590px;padding:58px 0 82px;align-items:flex-start}
  .ti-atlas h1{font-size:48px;margin-top:12px}
  .ti-journey-track,.ti-gateway-grid{grid-template-columns:1fr}
  .ti-stage-btn{min-height:154px}
  .ti-featured-layout{grid-template-columns:1fr}
  .ti-featured-main{min-height:300px;padding:25px}
  .ti-profile-hero{grid-template-columns:1fr;min-height:410px}
  .ti-profile-image{position:absolute;inset:0;min-height:410px;opacity:.16}
  .ti-profile-image:after{background:linear-gradient(90deg,#eef4fb 0%,rgba(238,244,251,.92) 58%,rgba(238,244,251,.72) 100%)}
  .ti-profile-copy{min-height:410px;padding:28px 22px;z-index:3}
  .ti-profile-fallback{position:absolute;inset:0;min-height:410px;opacity:.26}
  .ti-section-nav-wrap{margin-left:0;margin-right:0;border-radius:14px}
  .ti-detail-body{grid-template-columns:1fr;gap:14px}
  .ti-detail-aside{position:static;grid-template-columns:1fr}
  .ti-entity{grid-template-columns:94px minmax(0,1fr);min-height:118px}
  .ti-entity-media{min-height:118px}.ti-entity-chevron{display:none}
}

</style>

<style id="tiAirportFlightInfoStyles">
#tiDetail{--sk-navy:#022e64;--sk-navy-deep:#0b3a7a;--sk-navy-black:#04254a;--sk-blue:#285ca8;--sk-blue-2:#0b5c85;--sk-aqua:#5fc7cf;--sk-aqua-soft:#d9f1f1;--sk-aqua-pale:#eef9fa;--sk-ice:#e9eef8;--sk-sand:#f2e9dc;--sk-porcelain:#f6faff;--sk-section:#f3f6f8;--sk-white:#fff;--sk-graphite:#111827;--sk-muted:#667085;--sk-body:#526274;--sk-border:#dbe3ef;--sk-champagne:#d1bc98;--sk-danger:#d85f66;--sk-warning:#d59a36;--sk-success:#2f9170;--ease:cubic-bezier(.16,1,.3,1);--content:1180px}
      }
        /* =========================================================
   FIDS HARDWARE SHELL
   ========================================================= */
        .terminal-bay {
            width: min(1240px, 100%);
            margin-inline: auto;
            position: relative;
            padding: 58px 34px 44px;
            border-radius: 34px;
            background: linear-gradient(180deg, rgba(255, 255, 255, .88), rgba(238, 244, 249, .94)), #f3f6f8;
            border: 1px solid rgba(2, 46, 100, .07);
            box-shadow: inset 0 1px rgba(255, 255, 255, .92), 0 30px 80px rgba(2, 46, 100, .12)
        }
        .terminal-bay::before {
            content: "";
            position: absolute;
            left: 24px;
            right: 24px;
            top: 25px;
            height: 2px;
            background: linear-gradient(90deg, transparent, rgba(2, 46, 100, .08), rgba(95, 199, 207, .26), rgba(2, 46, 100, .08), transparent)
        }
        .terminal-bay::after {
            content: "";
            position: absolute;
            inset: 0;
            border-radius: 34px;
            pointer-events: none;
            opacity: .42;
            background: linear-gradient(90deg, rgba(2, 46, 100, .035) 1px, transparent 1px), linear-gradient(rgba(2, 46, 100, .026) 1px, transparent 1px);
            background-size: 70px 70px;
            mask-image: linear-gradient(180deg, #000 0 22%, transparent 60%)
        }
        .terminal-overhead-signs {
            position: absolute;
            z-index: 4;
            top: 0;
            left: 34px;
            right: 34px;
            display: flex;
            align-items: flex-start;
            gap: 7px;
            transform: translateY(-18px)
        }
        .overhead-sign {
            min-height: 40px;
            display: inline-flex;
            align-items: center;
            gap: 10px;
            padding: 0 14px;
            border-radius: 8px;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .12em;
            text-transform: uppercase;
            box-shadow: 0 12px 24px rgba(2, 46, 100, .14)
        }
        .overhead-sign b {
            font-size: 14px;
            font-weight: 600
        }
        .sign-dark {
            background: #022e64;
            color: #fff
        }
        .sign-aqua {
            background: #d9f1f1;
            color: #022e64
        }
        .sign-light {
            background: #fff;
            color: #022e64;
            border: 1px solid rgba(2, 46, 100, .08)
        }
        .overhead-zone {
            margin-left: auto;
            padding-top: 13px;
            color: #8291a0;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .16em;
            text-transform: uppercase
        }
        .terminal-floor-reflection {
            position: absolute;
            left: 8%;
            right: 8%;
            bottom: -24px;
            height: 38px;
            background: radial-gradient(ellipse at center, rgba(2, 46, 100, .14), transparent 68%);
            filter: blur(12px);
            pointer-events: none
        }
        .flight-board-shell {
            width: min(1120px, 100%);
            margin-inline: auto;
            padding: 14px;
            border-radius: 24px;
            background: linear-gradient(180deg, rgba(255, 255, 255, .98), rgba(233, 238, 248, .96));
            box-shadow: 0 30px 60px rgba(2, 46, 100, 0.25), 0 40px 100px rgba(0, 0, 0, 0.3), inset 0 3px 0 #fff, inset 0 -2px 10px rgba(2, 46, 100, 0.1);
            border-top: 2px solid #fff;
        }
        .flight-board-shell::after {
            content: "";
            position: absolute;
            inset: 7px;
            border-radius: 19px;
            border: 1px solid rgba(255, 255, 255, .78);
            pointer-events: none
        }
        .board-top {
            position: relative;
            z-index: 2;
            display: grid;
            grid-template-columns: minmax(0, 1.1fr) minmax(280px, .72fr) auto;
            gap: 12px;
            align-items: center;
            margin-bottom: 9px;
            padding: 15px 17px;
            border-radius: 16px;
            background: radial-gradient(circle at 8% 0, rgba(95, 199, 207, .18), transparent 25%), linear-gradient(135deg, #04254a, #0b477e 68%, #126d78);
            color: #fff;
            box-shadow: 0 18px 38px rgba(2, 46, 100, .22)
        }
        .board-brand {
            display: flex;
            align-items: center;
            gap: 11px
        }
        .board-monogram {
            width: 40px;
            height: 40px;
            border-radius: 11px;
            display: grid;
            place-items: center;
            background: rgba(255, 255, 255, .10);
            border: 1px solid rgba(255, 255, 255, .16);
            color: #d9f1f1;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: .16em;
            box-shadow: inset 0 1px rgba(255, 255, 255, .12), 0 10px 20px rgba(0, 0, 0, .12)
        }
        .board-brand strong {
            display: block;
            font-size: 24px;
            font-weight: 600;
            letter-spacing: -.035em;
            line-height: .96
        }
        .board-brand span {
            display: block;
            margin-top: 4px;
            color: #afd0df;
            font-size: 7px;
            font-weight: 780;
            letter-spacing: .13em;
            text-transform: uppercase
        }
        .board-query {
            min-width: 0;
            padding: 9px 11px;
            border-radius: 10px;
            background: rgba(3, 17, 31, .22);
            border: 1px solid rgba(255, 255, 255, .11);
            backdrop-filter: blur(12px)
        }
        .board-query label {
            display: block;
            color: #8eb2c4;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .13em;
            text-transform: uppercase
        }
        .board-query strong {
            display: block;
            margin-top: 5px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: #eefaf9;
            font-size: 10px;
            letter-spacing: .05em
        }
        .board-live {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 10px;
            border-radius: 10px;
            background: rgba(255, 255, 255, .08);
            border: 1px solid rgba(255, 255, 255, .12);
            white-space: nowrap
        }
        .board-live span {
            color: #c8dce6;
            font-size: 8px;
            font-weight: 750;
            letter-spacing: .10em;
            text-transform: uppercase
        }
        .board-live strong {
            color: #fff;
            font-size: 9px
        }
        .board-screen {
            position: relative;
            z-index: 2;
            overflow: hidden;
            border-radius: 13px;
            background: radial-gradient(circle at 16% 0, rgba(95, 199, 207, .075), transparent 22%), linear-gradient(180deg, #061525, #04111e 48%, #03101c);
            border: 1px solid rgba(255, 255, 255, .06);
            box-shadow: inset 0 12px 24px rgba(0, 0, 0, 0.6), inset 0 2px 4px rgba(0, 0, 0, 0.8), 0 1px 1px rgba(255, 255, 255, 0.6);
        }
        .board-screen::after {
            content: "";
            position: absolute;
            z-index: 10;
            pointer-events: none;
            top: -18%;
            left: -30%;
            width: 34%;
            height: 150%;
            background: linear-gradient(105deg, transparent, rgba(255, 255, 255, 0.03) 25%, rgba(255, 255, 255, 0.08) 45%, transparent 50%);
            mask-image: linear-gradient(to bottom, #000 30%, transparent 100%);
            -webkit-mask-image: linear-gradient(to bottom, #000 30%, transparent 100%);
            transform: skewX(-16deg);
            animation: glassSweep 10s ease-in-out infinite;
        }
        @keyframes glassSweep {

            0%,
            35% {
                left: -34%
            }

            76%,
            100% {
                left: 122%
            }
        }
        #hardwareCasing.is-searching .board-screen::before {
            opacity: .55;
            animation: fidsPulse 1.6s ease-in-out infinite alternate
        }
        #hardwareCasing.is-searching .airport-update-led {
            animation: livePulse .72s ease-in-out infinite
        }
        @keyframes fidsPulse {
            to {
                filter: brightness(1.25)
            }
        }
        .board-airport-bar {
            position: relative;
            z-index: 2;
            display: grid;
            grid-template-columns: 1fr 1fr auto;
            gap: 1px;
            min-height: 54px;
            background: rgba(255, 255, 255, .026);
            border-bottom: 1px solid rgba(255, 255, 255, .06)
        }
        .board-airport-bar>div {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 13px;
            border-right: 1px solid rgba(255, 255, 255, .045)
        }
        .board-airport-bar>div:last-child {
            border-right: 0
        }
        .board-airport-bar small {
            color: #66889e;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .15em;
            text-transform: uppercase
        }
        .board-airport-bar strong {
            color: #fff;
            font-family: "Roboto Mono", monospace;
            font-size: 17px;
            font-weight: 700;
            letter-spacing: .05em
        }
        .board-columns {
            position: relative;
            z-index: 2;
            min-height: 37px;
            border-top: 1px solid rgba(255, 255, 255, .035);
            border-bottom: 1px solid rgba(255, 255, 255, .075);
            background: rgba(255, 255, 255, .035)
        }
        .board-columns > div {
  padding: 12px 14px;
  font-size: 11px; /* Even header typography sizing */
  font-weight: 700;
  letter-spacing: .08em;
  color: #f4ca58;
  text-transform: uppercase;
}
        .board-columns>div:last-child {
            border-right: 0
        }
        .board-scroll {
            position: relative;
            z-index: 2;
            overflow-x: hidden;
            overflow-y: auto;
            padding: 0 8px 8px;
            min-height: 360px;
            max-height: 480px;
            scrollbar-width: thin;
            scrollbar-color: #214560 transparent
        }
        .board-scroll::-webkit-scrollbar {
            width: 5px
        }
        .board-scroll::-webkit-scrollbar-thumb {
            background: #214560;
            border-radius: 999px
        }
        .flip-body {
            min-width: 0;
            display: grid;
            gap: 0
        }
        .board-screen[aria-busy="true"] {
            cursor: progress
        }
        /* FIDS FLIGHT ROWS — Physical Hardware Setup */
        .fids-row {
            position: relative;
            min-height: 64px;
            margin-bottom: 4px;
            border-radius: 8px;
            background: rgba(3, 16, 28, 0.4);
            border: 1px solid rgba(255, 255, 255, 0.03);
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.2);
            animation: rowEnter .52s var(--ease) both;
            animation-delay: calc(var(--row, 0)*55ms);
            transition: transform .2s ease, background .2s ease, border-color .2s ease;
        }
        .fids-row::before {
            content: "";
            position: absolute;
            left: 0;
            top: 8px;
            bottom: 8px;
            width: 3px;
            border-radius: 2px;
            background: #5fc7cf;
            opacity: 0;
            transition: opacity .2s ease;
        }
        .fids-row:hover {
            transform: translateY(-2px);
            background: rgba(255, 255, 255, 0.05);
            border-color: rgba(95, 199, 207, 0.3);
        }
        .fids-row:hover::before {
            opacity: 0.78
        }
        @keyframes rowEnter {
            from {
                opacity: 0;
                transform: translateY(9px) scale(.994)
            }

            to {
                opacity: 1;
                transform: none
            }
        }
        .fids-cell {
            min-height: 64px;
            padding: 8px 10px;
            display: flex;
            align-items: center;
            border-right: 1px solid rgba(255, 255, 255, .045);
            overflow: hidden
        }
        .fids-cell::before {
  content: attr(data-label);
  flex: 0 0 auto;
  color: #7194a9;
  font-family: "Roboto Mono", monospace;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: .11em;
  text-transform: uppercase;
}
        .fids-cell:last-child {
            border-right: 0
        }
        .fids-time {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 3px
        }
        .fids-time-main {
            color: #fff;
            font-family: "Roboto Mono", monospace;
            font-size: 21px;
            font-weight: 700;
            letter-spacing: .02em
        }
        .fids-time small {
            color: #6f91a5;
            font-family: "Roboto Mono", monospace;
            font-size: 7px;
            font-weight: 700;
            letter-spacing: .08em;
            text-transform: uppercase
        }
        .fids-destination {
            min-width: 0
        }
        .fids-layout {
  display: grid;
  grid-template-columns: 140px 110px 120px minmax(240px, 1fr) 90px 90px 160px;
  align-items: center;
}
        .fids-destination strong {
            display: block;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: #f3f8fc;
            font-size: 16px;
            font-weight: 650;
            letter-spacing: -.025em
        }
        .fids-destination small {
            display: block;
            margin-top: 4px;
            color: #6e93a8;
            font-family: "Roboto Mono", monospace;
            font-size: 8px;
            font-weight: 700;
            letter-spacing: .08em
        }
        .fids-flight {
            display: flex;
            align-items: center;
            gap: 8px
        }
        .fids-flight strong {
            color: #f4f8fb;
            font-family: "Roboto Mono", monospace;
            font-size: 13px;
            font-weight: 700;
            letter-spacing: .04em
        }
        .fids-tail {
            width: 42px;
            height: 36px;
            flex: 0 0 auto;
            border-radius: 6px;
            display: grid;
            place-items: center;
            overflow: hidden;
            background: #fff;
            box-shadow: 0 5px 14px rgba(0, 0, 0, .14)
        }
        .fids-tail img {
            max-width: 34px;
            max-height: 24px;
            object-fit: contain
        }
        .fids-tail.fallback {
            background: linear-gradient(145deg, #d9f1f1, #e9eef8);
            color: #022e64;
            font-family: "Roboto Mono", monospace;
            font-weight: 900;
            font-size: 10px
        }
        .fids-carrier-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: #90adbd;
            font-size: 8px;
            font-weight: 700;
            letter-spacing: .03em
        }
        .fids-status {
            display: inline-flex;
            align-items: center;
            min-height: 28px;
            color: #d9f1f1;
            font-family: "Roboto Mono", monospace;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: .03em
        }
        .fids-status::before {
            content: "";
            width: 6px;
            height: 6px;
            border-radius: 50%;
            margin-right: 8px;
            background: #67fca9;
            box-shadow: 0 0 9px rgba(103, 252, 169, .40)
        }
        .fids-status.flap-warn {
            color: #ffd27a
        }
        .fids-status.flap-warn::before {
            background: #ffd27a;
            box-shadow: 0 0 9px rgba(255, 210, 122, .35)
        }
        .fids-status.flap-bad {
            color: #ff9292
        }
        .fids-status.flap-bad::before {
            background: #ff7a7a;
            box-shadow: 0 0 9px rgba(255, 122, 122, .40)
        }
        /* =========================================================
          FIDS SPLIT-FLAP TRANSITION SYSTEM
         ========================================================= */
        .fids-layout .is-changing {
  animation: fidsSplitFlapTile 0.48s cubic-bezier(0.23, 1, 0.32, 1) both;
  backface-visibility: hidden;
  transform-style: preserve-3d;
  display: inline-block;
}
        @keyframes fidsSplitFlapTile {
  0% {
    transform: perspective(400px) rotateX(-90deg);
    filter: brightness(0.3);
    opacity: 0.5;
  }
  50% {
    filter: brightness(0.7);
    opacity: 0.9;
  }
  100% {
    transform: perspective(400px) rotateX(0deg);
    filter: brightness(1);
    opacity: 1;
  }
}
        .fids-gate {
            min-width: 54px;
            height: 40px;
            display: grid;
            place-items: center;
            border-radius: 7px;
            background: #d9f1f1;
            color: #022e64;
            font-family: "Roboto Mono", monospace;
            font-size: 15px;
            font-weight: 800;
            letter-spacing: .04em
        }
        .fids-gate.is-changing, .fids-time-main.is-changing, .fids-flight strong.is-changing {
            animation: fidsFieldFlip .58s cubic-bezier(.2, .72, .3, 1)
        }
        @keyframes fidsFieldFlip {
            0% {
                transform: perspective(600px) rotateX(0);
                filter: brightness(1)
            }

            42% {
                transform: perspective(600px) rotateX(-86deg);
                filter: brightness(.55)
            }

            62% {
                transform: perspective(600px) rotateX(16deg);
                filter: brightness(1.28)
            }

            100% {
                transform: perspective(600px) rotateX(0);
                filter: brightness(1)
            }
        }
        .board-message {
            min-height: 265px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 14px;
            border-radius: 15px;
            background: rgba(255, 255, 255, .015);
            border: 1px solid rgba(255, 255, 255, .04);
            color: #6f90a4;
            font-size: 9px;
            font-weight: 800;
            letter-spacing: .14em;
            text-transform: uppercase
        }
        .board-message-title {
            font-family: "Roboto Mono", monospace;
            letter-spacing: .04em
        }
        .board-message-note {
            color: #5f7a8f;
            font-size: 8px;
            letter-spacing: .10em
        }
        .board-footer {
            position: relative;
            z-index: 2;
            display: grid;
            grid-template-columns: 1fr auto auto;
            gap: 18px;
            align-items: center;
            margin-top: 7px;
            padding: 9px 11px;
            border-radius: 11px;
            background: #e9eef8;
            color: #587085;
            font-size: 8px;
            font-weight: 750;
            letter-spacing: .08em;
            text-transform: uppercase
        }
        .board-footer strong {
            color: #022e64
        }
        .status-lamp {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--sk-aqua);
            box-shadow: 0 0 0 5px rgba(95, 199, 207, .12);
            display: inline-block;
            margin-right: 7px;
            vertical-align: middle
        }
        .airport-priority-strip {
            width: min(1100px, 100%);
            margin: 20px auto 0;
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 1px;
            border: 1px solid rgba(2, 46, 100, .07);
            border-radius: 16px;
            overflow: hidden;
            background: rgba(2, 46, 100, .07);
            box-shadow: 0 14px 32px rgba(2, 46, 100, .06)
        }
        .airport-priority-strip>div {
            min-height: 90px;
            padding: 15px 17px;
            background: rgba(255, 255, 255, .94)
        }
        .priority-symbol {
            display: inline-grid;
            place-items: center;
            min-width: 26px;
            height: 22px;
            padding: 0 6px;
            border-radius: 5px;
            background: #e9eef8;
            color: #022e64;
            font-family: "Roboto Mono", monospace;
            font-size: 7px;
            font-weight: 800
        }
        .airport-priority-strip strong {
            display: block;
            margin-top: 10px;
            color: #022e64;
            font-size: 12px;
            letter-spacing: -.02em
        }
        .airport-priority-strip small {
            display: block;
            margin-top: 4px;
            color: #748496;
            font-size: 9px;
            line-height: 1.5
        }
        /* =========================================================
   AIRPORT CONTEXT UI
   ========================================================= */
        .airport-context {
            position: relative;
            background: #fff
        }
        .context-transition {
            height: 130px;
            margin-top: -1px;
            background: linear-gradient(180deg, #f3f6f8 0%, #fff 100%)
        }
        .context-welcome {
            padding: 72px 0 100px
        }
        .context-preview-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px
        }
        .context-preview {
            min-height: 260px;
            padding: 25px;
            border-radius: 24px;
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            box-shadow: 0 16px 38px rgba(2, 46, 100, .08);
            transition: transform .3s var(--ease), box-shadow .3s ease
        }
        .context-preview:hover {
            transform: translateY(-6px);
            box-shadow: 0 26px 52px rgba(2, 46, 100, .13)
        }
        .context-preview span {
            margin-bottom: auto;
            font-family: "Roboto Mono", monospace;
            font-size: 8px;
            font-weight: 700;
            letter-spacing: .14em;
            text-transform: uppercase;
            opacity: .65
        }
        .context-preview h3 {
            font-size: 27px;
            letter-spacing: -.045em;
            line-height: 1;
            margin-bottom: 9px
        }
        .context-preview p {
            font-size: 10.5px;
            line-height: 1.65;
            opacity: .72
        }
        .preview-navy {
            background: linear-gradient(145deg, #04254a, #0b477e);
            color: #fff
        }
        .preview-aqua {
            background: #d9f1f1;
            color: #022e64
        }
        .preview-sand {
            background: #f2e9dc;
            color: #3c2f20
        }
        .context-loading {
            padding: 76px 0 110px
        }
        .context-loading-screen {
            min-height: 280px;
            border-radius: 28px;
            padding: 34px;
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 30px;
            align-items: center;
            background: linear-gradient(145deg, #04254a, #0b477e 62%, #126d78);
            color: #fff;
            box-shadow: 0 28px 68px rgba(2, 46, 100, .18)
        }
        .loading-airport-code {
            font-size: clamp(60px, 10vw, 130px);
            font-weight: 700;
            line-height: .8;
            letter-spacing: -.08em;
            color: #d9f1f1
        }
        .loading-copy span {
            display: block;
            color: #8fd3ff;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .16em;
            text-transform: uppercase
        }
        .loading-copy strong {
            display: block;
            margin-top: 10px;
            font-size: 28px;
            line-height: 1.05;
            letter-spacing: -.045em;
            font-weight: 550
        }
        .loading-track {
            grid-column: 1/-1;
            height: 3px;
            border-radius: 99px;
            background: rgba(255, 255, 255, .10);
            overflow: hidden
        }
        .loading-track i {
            display: block;
            width: 34%;
            height: 100%;
            background: linear-gradient(90deg, transparent, #5fc7cf, #d1bc98, transparent);
            animation: contextLoad 1.45s ease-in-out infinite
        }
        @keyframes contextLoad {
            from {
                transform: translateX(-120%)
            }

            to {
                transform: translateX(390%)
            }
        }
        .context-content {
            animation: contextReveal .72s var(--ease) both
        }
        @keyframes contextReveal {
            from {
                opacity: 0;
                transform: translateY(14px)
            }

            to {
                opacity: 1;
                transform: none
            }
        }
        .airport-profile {
            --airport-primary: #022e64;
            --airport-accent: #5fc7cf;
            position: relative;
            isolation: isolate;
            overflow: hidden;
            min-height: 560px;
            color: #fff;
            background: linear-gradient(145deg, var(--airport-primary), #0b477e 62%, #126d78)
        }
        .airport-profile-media {
            position: absolute;
            inset: 0;
            z-index: -3;
            background-position: center;
            background-size: cover;
            transform: scale(1.025);
            transition: transform 1.4s var(--ease)
        }
        .airport-profile:hover .airport-profile-media {
            transform: scale(1.055)
        }
        .airport-profile-overlay {
            position: absolute;
            inset: 0;
            z-index: -2;
            background: linear-gradient(90deg, rgba(2, 17, 37, .94), rgba(2, 46, 100, .72) 52%, rgba(2, 46, 100, .28)), linear-gradient(180deg, rgba(3, 17, 31, .06), rgba(3, 17, 31, .74))
        }
        .airport-profile::after {
            content: "";
            position: absolute;
            inset: 0;
            z-index: -1;
            pointer-events: none;
            opacity: .28;
            background: linear-gradient(rgba(255, 255, 255, .07) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, .07) 1px, transparent 1px);
            background-size: 54px 54px;
            mask-image: linear-gradient(90deg, #000, transparent 80%)
        }
        .airport-profile-inner {
            min-height: 560px;
            padding: 76px 0 64px;
            display: grid;
            grid-template-columns: minmax(0, 1.2fr) minmax(300px, .58fr);
            gap: 58px;
            align-items: end
        }
        .airport-profile-code {
            color: rgba(255, 255, 255, .18);
            font-size: clamp(82px, 13vw, 170px);
            font-weight: 700;
            line-height: .70;
            letter-spacing: -.10em
        }
        .airport-profile-copy h2 {
            max-width: 820px;
            margin: 12px 0 17px;
            font-size: clamp(42px, 6vw, 76px);
            font-weight: 500;
            line-height: .94;
            letter-spacing: -.062em
        }
        .airport-profile-copy p {
            max-width: 690px;
            color: #d2e1ec;
            font-size: 13px;
            line-height: 1.76
        }
        .airport-profile-logo {
            width: min(190px, 48vw);
            height: 88px;
            display: grid;
            place-items: center;
            margin: 0 0 18px;
            padding: 12px 16px;
            border-radius: 14px;
            background: rgba(255, 255, 255, .96);
            box-shadow: 0 12px 30px rgba(0, 0, 0, .16);
            overflow: hidden
        }
        .airport-profile-logo img {
            width: auto;
            height: auto;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            object-position: center
        }
        .airport-profile-actions {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-top: 24px
        }
        .context-action {
            min-height: 42px;
            padding: 0 14px;
            border: 1px solid rgba(255, 255, 255, .18);
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            background: rgba(255, 255, 255, .08);
            color: #fff;
            text-decoration: none;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .10em;
            text-transform: uppercase;
            backdrop-filter: blur(12px);
            transition: transform .2s ease, background .2s ease
        }
        .context-action:hover {
            transform: translateY(-2px);
            background: rgba(255, 255, 255, .14)
        }
        .context-action.primary {
            background: #d9f1f1;
            color: #022e64;
            border-color: #d9f1f1
        }
        .airport-profile-facts {
            align-self: end;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 1px;
            overflow: hidden;
            border: 1px solid rgba(255, 255, 255, .14);
            border-radius: 20px;
            background: rgba(255, 255, 255, .10);
            backdrop-filter: blur(16px)
        }
        .profile-fact {
            min-height: 88px;
            padding: 15px;
            background: rgba(3, 17, 31, .28)
        }
        .profile-fact small {
            display: block;
            color: #85a7bb;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .13em;
            text-transform: uppercase
        }
        .profile-fact strong {
            display: block;
            margin-top: 7px;
            color: #fff;
            font-size: 14px;
            line-height: 1.2;
            font-weight: 600
        }
        .airport-context-grid {
            padding: 80px 0 30px;
            display: grid;
            grid-template-columns: repeat(12, 1fr);
            gap: 12px
        }
        .context-module {
            grid-column: span 4;
            min-height: 320px;
            padding: 24px;
            border-radius: 24px;
            background: #fff;
            border: 1px solid rgba(2, 46, 100, .08);
            box-shadow: 0 14px 36px rgba(2, 46, 100, .07);
            display: flex;
            flex-direction: column;
            transition: transform .28s var(--ease), box-shadow .28s ease
        }
        .context-module:hover {
            transform: translateY(-5px);
            box-shadow: 0 24px 50px rgba(2, 46, 100, .12)
        }
        .module-terminal {
            background: #e9eef8
        }
        .module-transport {
            background: #d9f1f1
        }
        .module-dining {
            background: #fff
        }
        .module-lounges {
            background: linear-gradient(145deg, #142d4f, #496b8f);
            color: #fff
        }
        .module-hotel {
            background: #f2e9dc;
            color: #3c2f20
        }
        .module-transfer {
            position: relative;
            overflow: hidden;
            grid-column: span 8;
            background: linear-gradient(145deg, #04254a, #0b477e 60%, #126d78);
            color: #fff
        }
        .module-transfer::after {
            content: "";
            position: absolute;
            width: 360px;
            height: 360px;
            border-radius: 50%;
            right: -180px;
            top: -190px;
            border: 1px solid rgba(95, 199, 207, .22)
        }
        .transfer-ribbon {
            position: absolute;
            right: 20px;
            top: 18px;
            color: #d9f1f1;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .16em
        }
        .module-head {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 22px
        }
        .module-sign {
            width: 38px;
            height: 38px;
            display: grid;
            place-items: center;
            border-radius: 10px;
            background: #022e64;
            color: #fff;
            font-family: "Roboto Mono", monospace;
            font-size: 10px;
            font-weight: 800
        }
        .module-lounges .module-sign, .module-transfer .module-sign {
            background: rgba(255, 255, 255, .10);
            border: 1px solid rgba(255, 255, 255, .13)
        }
        .module-hotel .module-sign {
            background: #3c2f20
        }
        .module-head small {
            display: block;
            color: #758599;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .12em;
            text-transform: uppercase
        }
        .module-lounges .module-head small, .module-transfer .module-head small {
            color: #91b1c4
        }
        .module-hotel .module-head small {
            color: #8d7557
        }
        .module-head h3 {
            margin-top: 2px;
            font-size: 23px;
            font-weight: 600;
            letter-spacing: -.045em
        }
        .module-body {
            display: grid;
            gap: 9px;
            margin-top: auto
        }
        .context-list-item {
            padding: 12px 13px;
            border-radius: 13px;
            background: rgba(255, 255, 255, .62);
            border: 1px solid rgba(2, 46, 100, .06)
        }
        .module-lounges .context-list-item, .module-transfer .context-list-item {
            background: rgba(255, 255, 255, .07);
            border-color: rgba(255, 255, 255, .08)
        }
        .module-hotel .context-list-item {
            background: rgba(255, 255, 255, .32)
        }
        .context-list-item strong {
            display: block;
            font-size: 11px;
            line-height: 1.3
        }
        .context-list-item span {
            display: block;
            margin-top: 4px;
            color: #728194;
            font-size: 9px;
            line-height: 1.55
        }
        .module-lounges .context-list-item span, .module-transfer .context-list-item span {
            color: #adc2d2
        }
        .module-hotel .context-list-item span {
            color: #756958
        }
        .context-empty {
            color: #7a8998;
            font-size: 10px;
            line-height: 1.65
        }
        .module-lounges .context-empty, .module-transfer .context-empty {
            color: #9eb6c7
        }
        .transfer-price {
            font-size: 35px;
            font-weight: 700;
            letter-spacing: -.06em;
            color: #fff
        }
        .transfer-price small {
            font-size: 10px;
            font-weight: 600;
            letter-spacing: 0;
            color: #9eb7c8
        }
        .transfer-cta {
            margin-top: 8px;
            min-height: 43px;
            border: 0;
            border-radius: 999px;
            padding: 0 16px;
            background: #d9f1f1;
            color: #022e64;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .10em;
            text-transform: uppercase
        }
        .airport-commerce {
            padding: 72px 0 82px;
            background: #f3f6f8
        }
        .commerce-grid {
            display: grid;
            grid-template-columns: repeat(12, 1fr);
            gap: 12px
        }
        .commerce-card {
            grid-column: span 4;
            position: relative;
            overflow: hidden;
            min-height: 330px;
            border-radius: 24px;
            padding: 24px;
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            border: 1px solid rgba(2, 46, 100, .07);
            background: #fff;
            box-shadow: 0 14px 34px rgba(2, 46, 100, .08);
            transition: transform .3s var(--ease), box-shadow .3s ease
        }
        .commerce-card:hover {
            transform: translateY(-6px);
            box-shadow: 0 25px 52px rgba(2, 46, 100, .14)
        }
        .commerce-card.no-media {
            background: linear-gradient(145deg, #04254a, #0b477e 62%, #126d78)
        }
        .commerce-card-media {
            position: absolute;
            inset: 0;
            background-position: center;
            background-size: cover;
            transition: transform .7s var(--ease)
        }
        .commerce-card:hover .commerce-card-media {
            transform: scale(1.045)
        }
        .commerce-card::after {
            content: "";
            position: absolute;
            inset: 0;
            background: linear-gradient(180deg, rgba(2, 46, 100, .02), rgba(2, 27, 54, .88))
        }
        .commerce-card-copy {
            position: relative;
            z-index: 2;
            color: #fff
        }
        .commerce-card-copy small {
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .13em;
            text-transform: uppercase;
            color: #b8dce0
        }
        .commerce-card-copy h3 {
            font-size: 25px;
            line-height: 1.02;
            letter-spacing: -.045em;
            margin: 8px 0
        }
        .commerce-card-copy p {
            font-size: 9.5px;
            line-height: 1.58;
            color: #cad9e5
        }
        .commerce-card-copy button {
            margin-top: 14px;
            min-height: 38px;
            padding: 0 13px;
            border: 1px solid rgba(255, 255, 255, .20);
            border-radius: 999px;
            background: rgba(255, 255, 255, .10);
            color: #fff;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .09em;
            text-transform: uppercase
        }
        .airport-destination-edit {
            padding: 80px 0;
            background: #fff
        }
        .destination-edit-head>div {
            display: flex;
            align-items: flex-end;
            gap: 24px
        }
        .destination-edit-code {
            color: #e9eef8;
            font-size: clamp(74px, 12vw, 145px);
            font-weight: 700;
            line-height: .72;
            letter-spacing: -.10em
        }
        .destination-edit-head h2 {
            margin-top: 8px;
            color: #022e64;
            font-size: clamp(34px, 4.8vw, 58px);
            font-weight: 550;
            letter-spacing: -.055em;
            line-height: .96
        }
        .destination-edit-grid {
            margin-top: 30px;
            display: grid;
            grid-template-columns: repeat(12, 1fr);
            gap: 12px
        }
        .destination-card {
            grid-column: span 4;
            min-height: 270px;
            border-radius: 22px;
            padding: 23px;
            border: 1px solid rgba(2, 46, 100, .07);
            background: #e9eef8;
            color: #022e64;
            display: flex;
            flex-direction: column;
            justify-content: flex-end
        }
        .destination-card:nth-child(3n+2) {
            background: #d9f1f1
        }
        .destination-card:nth-child(3n+3) {
            background: #f2e9dc;
            color: #3c2f20
        }
        .destination-card small {
            margin-bottom: auto;
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .12em;
            text-transform: uppercase;
            opacity: .62
        }
        .destination-card h3 {
            font-size: 23px;
            letter-spacing: -.04em;
            line-height: 1.03
        }
        .destination-card p {
            margin-top: 8px;
            font-size: 9.5px;
            line-height: 1.6;
            opacity: .70
        }
        .destination-card button {
            align-self: flex-start;
            margin-top: 14px;
            border: 0;
            background: transparent;
            color: inherit;
            padding: 0;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: .08em;
            text-transform: uppercase
        }
        .airport-practical {
            padding: 72px 0 90px;
            background: linear-gradient(180deg, #fff, #f3f6f8)
        }
        .practical-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px
        }
        .practical-card {
            min-height: 205px;
            padding: 22px;
            border-radius: 20px;
            background: #fff;
            border: 1px solid rgba(2, 46, 100, .07);
            box-shadow: 0 12px 28px rgba(2, 46, 100, .06)
        }
        .practical-card span {
            font-size: 7px;
            font-weight: 800;
            letter-spacing: .13em;
            text-transform: uppercase;
            color: #74869a
        }
        .practical-card h3 {
            margin-top: 10px;
            color: #022e64;
            font-size: 20px;
            letter-spacing: -.04em
        }
        .practical-card p {
            margin-top: 8px;
            color: #66788b;
            font-size: 9.5px;
            line-height: 1.62
        }
        .context-module.hidden, .airport-practical.hidden {
            display: none !important
        }
        
.ti-airport-experience{width:100%;padding-bottom:76px;background:#fff}.ti-airport-experience .wrap{width:min(1180px,calc(100% - 56px));margin-inline:auto}.ti-airport-experience .eyebrow{display:flex;align-items:center;gap:11px;color:var(--sk-blue);font-size:10px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}.ti-airport-experience .eyebrow:before{content:"";width:38px;height:1px;background:linear-gradient(90deg,var(--sk-aqua),transparent)}.ti-airport-experience .eyebrow.light{color:#c8e3e8}.ti-airport-experience .ti-section-nav-wrap{width:min(1180px,calc(100% - 56px));margin:18px auto 0}.ti-section-nav[data-mode="airport-tabs"]{gap:7px;padding:8px 0}.ti-section-nav[data-mode="airport-tabs"] .ti-section-link{border:0;background:transparent;font-size:9.5px}.ti-section-nav[data-mode="airport-tabs"] .ti-section-link[aria-selected="true"]{background:var(--ti-navy);color:#fff;box-shadow:none}.ti-airport-tab-panels{width:min(1180px,calc(100% - 56px));margin:22px auto 0}.ti-airport-tab-panels>.ti-tab-panel{gap:18px}.ti-airport-tab-panels .airport-context-grid{width:100%;margin:0}.ti-airport-tab-panels .airport-commerce,.ti-airport-tab-panels .airport-destination-edit,.ti-airport-tab-panels .airport-practical{margin-top:24px;border-radius:24px;overflow:hidden}.ti-airport-tab-panels .airport-commerce>.section-head,.ti-airport-tab-panels .airport-practical>.section-head{padding-left:0;padding-right:0}.ti-airport-tab-panels .commerce-grid,.ti-airport-tab-panels .destination-edit-grid,.ti-airport-tab-panels .practical-grid{width:100%}.ti-airport-flight-panel{display:grid;gap:20px}.ti-airport-flight-heading{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:end}.ti-airport-flight-heading h2{margin:8px 0;color:#022e64;font-size:clamp(28px,3.8vw,44px);font-weight:600;letter-spacing:-.05em}.ti-airport-flight-heading p{margin:0;color:#667085;font-size:11px;line-height:1.65}.ti-airport-flight-panel .airport-board-toggle{min-width:250px}.ti-airport-flight-panel .terminal-bay{width:100%;margin-top:4px}.ti-airport-flight-panel .flight-board-shell{width:100%}.ti-airport-flight-panel .board-footer{grid-template-columns:1fr auto}.ti-airport-board-retry{border:1px solid rgba(95,199,207,.4);background:transparent;color:#d9f1f1;padding:9px 13px;border-radius:8px;font-size:9px;font-weight:800}.ti-airport-experience .airport-profile{margin-top:8px}.ti-airport-experience .context-action{border-radius:10px}.ti-airport-experience .transfer-ribbon{border-radius:0 0 0 10px}.ti-airport-experience .commerce-card button,.ti-airport-experience .transfer-cta{border-radius:8px}.ti-airport-experience .airport-priority-strip{width:100%;margin-top:0}.ti-airport-experience .live-pill,.ti-airport-experience .board-live,.ti-airport-experience [data-system-state-pill]{display:none!important}
@media(max-width:760px){.ti-airport-experience .wrap,.ti-airport-experience .ti-section-nav-wrap,.ti-airport-tab-panels{width:calc(100% - 24px)}.ti-airport-flight-heading{grid-template-columns:1fr}.ti-airport-flight-panel .airport-board-toggle{min-width:0}.ti-airport-experience .airport-profile-inner{width:calc(100% - 24px)}.ti-airport-experience .terminal-bay{padding-left:8px;padding-right:8px}.ti-airport-experience .airport-priority-strip{grid-template-columns:1fr}}
</style>

<style id="tiModernAirportFids">
/* Modern airport FIDS: flat digital display, no decorative status pills/hardware. */
.ti-airport-flight-panel .terminal-bay{
  width:100%;
  margin:6px 0 0;
  padding:0!important;
  border-radius:0;
  background:transparent;
  box-shadow:none;
}
.ti-airport-flight-panel .terminal-bay::before,
.ti-airport-flight-panel .terminal-bay::after,
.ti-airport-flight-panel .terminal-floor-reflection,
.ti-airport-flight-panel .airport-priority-strip{display:none!important}
.ti-airport-flight-panel .flight-board-shell{
  width:100%;
  padding:0;
  border:1px solid #263747;
  border-radius:10px;
  overflow:hidden;
  background:#070c11;
  box-shadow:0 18px 44px rgba(2,18,32,.18);
}
.ti-airport-flight-panel .board-screen{
  border-radius:0;
  background:#070c11;
  box-shadow:none;
}
.ti-airport-flight-panel .board-screen::before,
.ti-airport-flight-panel .board-screen::after{display:none!important}
.ti-airport-flight-panel .board-airport-bar{
  min-height:62px;
  padding:0;
  display:grid;
  grid-template-columns:minmax(150px,.8fr) minmax(180px,1fr) minmax(170px,.8fr);
  align-items:stretch;
  border:0;
  border-bottom:1px solid #2b3a47;
  background:#0d1720;
}
.ti-airport-flight-panel .board-airport-bar>div{
  min-width:0;
  padding:12px 16px;
  display:flex;
  flex-direction:column;
  justify-content:center;
  gap:3px;
  border-right:1px solid #243440;
}
.ti-airport-flight-panel .board-airport-bar>div:last-child{
  border-right:0;
  align-items:flex-end;
  text-align:right;
}
.ti-airport-flight-panel .board-airport-bar small{
  color:#8394a2;
  font-family:"Roboto Mono",monospace;
  font-size:8px;
  font-weight:700;
  letter-spacing:.13em;
}
.ti-airport-flight-panel .board-airport-bar strong{
  color:#f7fafc;
  font-family:"Roboto Mono",monospace;
  font-size:22px;
  font-weight:700;
  letter-spacing:.045em;
  line-height:1;
}
.ti-airport-flight-panel .board-clock strong{color:#f1c84b}
.ti-airport-flight-panel .board-columns{
  min-height:40px;
  border:0;
  border-bottom:1px solid #344553;
  background:#14212b;
}
.ti-airport-flight-panel .board-columns>div{
  padding:12px 12px;
  color:#aebbc6;
  font-family:"Roboto Mono",monospace;
  font-size:9px;
  font-weight:700;
  letter-spacing:.08em;
  border-right:1px solid #2d3d49;
}
.ti-airport-flight-panel .board-columns>div:last-child{border-right:0}
.ti-airport-flight-panel .board-scroll{
  min-height:360px;
  max-height:620px;
  padding:0;
  background:#071018;
  scrollbar-color:#526676 #101a22;
}
.ti-airport-flight-panel .flip-body{gap:0}
.ti-airport-flight-panel .fids-row{
  min-height:68px;
  margin:0;
  border:0;
  border-radius:0;
  border-bottom:1px solid #26343f;
  background:#09131b;
  box-shadow:none;
  transition:background .14s ease;
}
.ti-airport-flight-panel .fids-row:nth-of-type(even){background:#0b1720}
.ti-airport-flight-panel .fids-row:hover{
  transform:none;
  background:#101f2a;
  border-color:#304552;
}
.ti-airport-flight-panel .fids-row::before{display:none}
.ti-airport-flight-panel .fids-row.is-earlier{opacity:.72}
.ti-airport-flight-panel .fids-cell{
  min-height:68px;
  padding:9px 12px;
  border-right:1px solid #22323d;
}
.ti-airport-flight-panel .fids-cell:last-child{border-right:0}
.ti-airport-flight-panel .fids-cell::before{display:none}
.ti-airport-flight-panel .fids-layout{
  grid-template-columns:150px 105px 150px minmax(240px,1fr) 86px 92px 178px;
}
.ti-airport-flight-panel .fids-tail{
  width:54px;
  height:34px;
  border-radius:3px;
  background:#fff;
  box-shadow:none;
}
.ti-airport-flight-panel .fids-tail img{
  max-width:46px;
  max-height:25px;
}
.ti-airport-flight-panel .fids-tail.fallback{
  background:#eaf0f4;
  border-radius:3px;
  color:#0b2d4f;
}
.ti-airport-flight-panel .fids-carrier-name{
  color:#a5b4bf;
  font-size:8px;
}
.ti-airport-flight-panel .fids-flight strong{
  color:#f8fafc;
  font-size:15px;
  letter-spacing:.035em;
}
.ti-airport-flight-panel .fids-time-main{
  color:#f1c84b;
  font-size:24px;
  letter-spacing:.02em;
}
.ti-airport-flight-panel .fids-destination strong{
  color:#f6f9fb;
  font-family:"Roboto Mono",monospace;
  font-size:14px;
  font-weight:700;
  letter-spacing:.01em;
}
.ti-airport-flight-panel .fids-destination strong span{color:#94a8b6}
.ti-airport-flight-panel .fids-terminal{
  color:#dce6ec;
  font-family:"Roboto Mono",monospace;
  font-size:15px;
  font-weight:700;
}
.ti-airport-flight-panel .fids-gate{
  min-width:0;
  width:auto;
  height:auto;
  display:block;
  border:0;
  border-radius:0;
  background:transparent;
  color:#f1c84b;
  font-family:"Roboto Mono",monospace;
  font-size:18px;
  font-weight:800;
  letter-spacing:.04em;
}
.ti-airport-flight-panel .fids-status{
  min-height:0;
  display:block;
  color:#79d9bd;
  font-family:"Roboto Mono",monospace;
  font-size:11px;
  font-weight:800;
  letter-spacing:.035em;
  white-space:normal;
}
.ti-airport-flight-panel .fids-status::before{display:none}
.ti-airport-flight-panel .fids-status.flap-warn{color:#f1c84b}
.ti-airport-flight-panel .fids-status.flap-bad{color:#ff7f86}
.ti-airport-flight-panel .fids-group-divider{
  min-height:34px;
  padding:8px 12px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:14px;
  border-bottom:1px solid #334550;
  background:#17232c;
  color:#f0c748;
  font-family:"Roboto Mono",monospace;
  text-transform:uppercase;
}
.ti-airport-flight-panel .fids-group-divider.is-current{
  border-top:1px solid #3a4d5a;
  color:#9bcfd4;
}
.ti-airport-flight-panel .fids-group-divider span{
  font-size:9px;
  font-weight:800;
  letter-spacing:.11em;
}
.ti-airport-flight-panel .fids-group-divider small{
  color:#8fa2af;
  font-size:8px;
  font-weight:700;
  letter-spacing:.08em;
}
.ti-airport-flight-panel .board-footer{
  min-height:46px;
  margin:0;
  padding:8px 12px;
  border:0;
  border-top:1px solid #263747;
  border-radius:0;
  display:grid;
  grid-template-columns:minmax(150px,auto) auto minmax(0,1fr);
  gap:14px;
  align-items:center;
  background:#0d1720;
  color:#8093a1;
  font-family:"Roboto Mono",monospace;
  font-size:8px;
  letter-spacing:.07em;
}
.ti-airport-flight-panel .board-footer>span:last-child{
  text-align:right;
  white-space:normal;
}
.ti-airport-flight-panel .fids-earlier-control{
  min-height:30px;
  padding:6px 10px;
  border:1px solid #566978;
  border-radius:3px;
  background:#111e28;
  color:#f4f7f9;
  font-family:"Roboto Mono",monospace;
  font-size:8px;
  font-weight:800;
  letter-spacing:.06em;
  text-transform:uppercase;
}
.ti-airport-flight-panel .fids-earlier-control:hover{
  border-color:#8ca0ae;
  background:#172733;
}
.ti-airport-flight-panel .fids-earlier-control[hidden]{display:none!important}
.ti-airport-flight-panel .board-message{
  min-height:260px;
  background:#09131b;
}
.ti-airport-flight-panel .board-message-title{color:#f1c84b}
.ti-airport-flight-panel .board-message-note{color:#8ca0ae}
@media(max-width:980px){
  .ti-airport-flight-panel .board-columns{display:none}
  .ti-airport-flight-panel .fids-layout{
    display:grid;
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
  .ti-airport-flight-panel .fids-row{
    margin:0;
    padding:3px 0;
    border-bottom:1px solid #344651;
  }
  .ti-airport-flight-panel .fids-cell{
    min-height:56px;
    padding:9px 12px;
    display:flex;
    align-items:flex-start;
    flex-direction:column;
    justify-content:center;
    gap:5px;
    border-right:1px solid #22323d;
    border-bottom:1px solid #1d2a33;
  }
  .ti-airport-flight-panel .fids-cell::before{
    content:attr(data-label);
    display:block;
    color:#748997;
    font-family:"Roboto Mono",monospace;
    font-size:7px;
    font-weight:800;
    letter-spacing:.1em;
    text-transform:uppercase;
  }
  .ti-airport-flight-panel .cell-place,
  .ti-airport-flight-panel .cell-remarks{grid-column:span 2}
  .ti-airport-flight-panel .fids-carrier{width:100%}
  .ti-airport-flight-panel .fids-destination strong{white-space:normal}
  .ti-airport-flight-panel .board-scroll{max-height:none;min-height:320px}
}
@media(max-width:620px){
  .ti-airport-flight-panel .board-airport-bar{
    grid-template-columns:1fr 1fr;
  }
  .ti-airport-flight-panel .board-airport-bar .board-clock{
    grid-column:span 2;
    align-items:flex-start;
    text-align:left;
    border-top:1px solid #243440;
    border-right:0;
  }
  .ti-airport-flight-panel .fids-layout{grid-template-columns:1fr 1fr}
  .ti-airport-flight-panel .cell-airline,
  .ti-airport-flight-panel .cell-place,
  .ti-airport-flight-panel .cell-remarks{grid-column:span 2}
  .ti-airport-flight-panel .board-footer{
    grid-template-columns:1fr;
    gap:8px;
    align-items:start;
  }
  .ti-airport-flight-panel .board-footer>span:last-child{text-align:left}
  .ti-airport-flight-panel .fids-earlier-control{justify-self:start}
}
</style>


<style id="tiEightColumnPassengerFids">
/* Eight-column contemporary passenger FIDS. Functional gate/belt badges are wayfinding, not decorative state pills. */
.ti-airport-flight-panel{
  --fids-accent:#f2c94c;
  --fids-accent-muted:#8e7a34;
  --fids-ok:#71d5b7;
  --fids-warn:#f2c94c;
  --fids-bad:#ff7d86;
}
.ti-airport-flight-panel.is-arrivals{
  --fids-accent:#72d7b6;
  --fids-accent-muted:#477f70;
}
.ti-airport-flight-panel .flight-board-shell{
  border-color:#26343d;
  border-radius:6px;
  background:#05090c;
  box-shadow:0 14px 38px rgba(2,18,32,.16);
}
.ti-airport-flight-panel .board-airport-bar{
  min-height:66px;
  grid-template-columns:minmax(150px,.78fr) minmax(180px,1fr) minmax(180px,.82fr);
  border-bottom-color:#34434d;
  background:#0a1218;
}
.ti-airport-flight-panel .board-airport-bar>div{border-right-color:#27343d}
.ti-airport-flight-panel .board-airport-bar small{color:#768894}
.ti-airport-flight-panel .board-airport-bar strong{
  color:#f7fafc;
  font-size:23px;
}
.ti-airport-flight-panel .board-airport-bar>div:nth-child(2) strong,
.ti-airport-flight-panel .board-clock strong{color:var(--fids-accent)}
.ti-airport-flight-panel .board-columns{
  min-height:42px;
  border-bottom-color:#3b4b56;
  background:#111c23;
}
.ti-airport-flight-panel .board-columns>div{
  padding:13px 10px;
  color:#9aaab5;
  font-family:"Roboto Mono",monospace;
  font-size:9px;
  font-weight:700;
  letter-spacing:.105em;
  text-transform:uppercase;
  border-right-color:#2c3a43;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-layout{
  grid-template-columns:150px 100px 110px 100px minmax(200px,1fr) 80px 85px minmax(180px,220px);
}
.ti-airport-flight-panel .fids-row{
  min-height:66px;
  background:#071018;
  border-bottom-color:#25333c;
}
.ti-airport-flight-panel .fids-row:nth-of-type(even){background:#09131b}
.ti-airport-flight-panel .fids-row:hover{background:#0d1a22}
.ti-airport-flight-panel .fids-cell{
  min-height:66px;
  padding:8px 10px;
  border-right-color:#202e37;
  overflow:hidden;
}
.ti-airport-flight-panel .cell-airline{padding-left:12px;padding-right:12px}
.ti-airport-flight-panel .fids-carrier{
  width:100%;
  height:100%;
  display:flex;
  align-items:center;
  justify-content:flex-start;
}
.ti-airport-flight-panel .fids-tail{
  width:118px;
  height:42px;
  padding:5px 8px;
  border-radius:3px;
  background:#fff;
  border:1px solid rgba(255,255,255,.75);
  display:flex;
  align-items:center;
  justify-content:center;
}
.ti-airport-flight-panel .fids-tail img{
  width:100%;
  height:100%;
  max-width:102px;
  max-height:30px;
  object-fit:contain;
}
.ti-airport-flight-panel .fids-tail.fallback{
  width:118px;
  height:42px;
  color:#0b2d4f;
  background:#eaf0f4;
  font-family:"Roboto Mono",monospace;
  font-size:18px;
  font-weight:800;
}
.ti-airport-flight-panel .fids-carrier-name{display:none!important}
.ti-airport-flight-panel .fids-flight strong{
  color:#f2c94c;
  font-family:"Roboto Mono",monospace;
  font-size:18px;
  font-weight:650;
  letter-spacing:.018em;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-codeshare{
  display:inline-flex;
  align-items:center;
  gap:7px;
  max-width:100%;
  color:#a2adb5;
  font-family:"Roboto Mono",monospace;
  font-size:14px;
  font-weight:500;
  letter-spacing:.015em;
  white-space:nowrap;
  transition:opacity .16s ease,transform .16s ease;
}
.ti-airport-flight-panel .fids-codeshare.is-changing{
  opacity:.18;
  transform:translateY(-3px);
}
.ti-airport-flight-panel .fids-codeshare-rotate{
  color:#657986;
  font-size:13px;
  line-height:1;
}
.ti-airport-flight-panel .fids-time-main{
  color:#f7fafc;
  font-family:"Roboto Mono",monospace;
  font-size:25px;
  font-weight:650;
  letter-spacing:.01em;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-destination strong{
  color:#f7fafc;
  font-family:"Roboto Mono",monospace;
  font-size:18px;
  font-weight:650;
  letter-spacing:.005em;
  line-height:1.14;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-destination strong span{color:#9aacb7}
.ti-airport-flight-panel .fids-terminal{
  color:#dce5ea;
  font-family:"Roboto Mono",monospace;
  font-size:18px;
  font-weight:400;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-gate{
  min-width:54px;
  min-height:30px;
  padding:5px 8px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  border:1px solid #55656f;
  border-radius:4px;
  background:#26323a;
  color:#f7fafc;
  font-family:"Roboto Mono",monospace;
  font-size:16px;
  font-weight:800;
  letter-spacing:.02em;
  white-space:nowrap;
}
.ti-airport-flight-panel .fids-gate.is-belt{
  border-color:#3e806b;
  background:#17392f;
  color:#9ce5ca;
}
.ti-airport-flight-panel .fids-status{
  display:inline-flex;
  align-items:center;
  gap:7px;
  color:var(--fids-ok);
  font-family:"Roboto Mono",monospace;
  font-size:12px;
  font-weight:800;
  letter-spacing:.025em;
  line-height:1.25;
  white-space:normal;
}
.ti-airport-flight-panel .fids-status::before{
  content:"";
  width:7px;
  height:7px;
  flex:0 0 7px;
  display:block;
  border-radius:50%;
  background:currentColor;
  box-shadow:0 0 8px color-mix(in srgb,currentColor 45%,transparent);
}
.ti-airport-flight-panel .fids-status.flap-warn{color:var(--fids-warn)}
.ti-airport-flight-panel .fids-status.flap-bad{color:var(--fids-bad)}
.ti-airport-flight-panel.is-arrivals .board-columns,
.ti-airport-flight-panel.is-arrivals .board-airport-bar{
  border-color:#2d4b42;
}
.ti-airport-flight-panel.is-arrivals .board-airport-bar>div,
.ti-airport-flight-panel.is-arrivals .board-columns>div,
.ti-airport-flight-panel.is-arrivals .fids-cell{
  border-color:#203c34;
}
.ti-airport-flight-panel .fids-group-divider{grid-column:1/-1}
@media(max-width:1180px) and (min-width:981px){
  .ti-airport-flight-panel .fids-layout{
    grid-template-columns:124px 92px 100px 88px minmax(170px,1fr) 72px 78px minmax(150px,190px);
  }
  .ti-airport-flight-panel .fids-tail{width:100px}
  .ti-airport-flight-panel .fids-tail img{max-width:88px}
  .ti-airport-flight-panel .fids-destination strong{font-size:16px}
  .ti-airport-flight-panel .fids-flight strong{font-size:17px}
  .ti-airport-flight-panel .fids-time-main{font-size:22px}
}
@media(max-width:980px){
  .ti-airport-flight-panel .fids-layout{
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
  .ti-airport-flight-panel .cell-airline,
  .ti-airport-flight-panel .cell-place,
  .ti-airport-flight-panel .cell-remarks{grid-column:span 2}
  .ti-airport-flight-panel .cell-codeshare{grid-column:span 1}
  .ti-airport-flight-panel .fids-tail{width:112px}
  .ti-airport-flight-panel .fids-destination strong{white-space:normal}
}
@media(max-width:620px){
  .ti-airport-flight-panel .fids-layout{grid-template-columns:1fr 1fr}
  .ti-airport-flight-panel .cell-airline,
  .ti-airport-flight-panel .cell-place,
  .ti-airport-flight-panel .cell-remarks{grid-column:span 2}
}
</style>

</head>
<body>
<div id="tiLive" class="ti-visually-hidden" aria-live="polite"></div>

<section id="tiHome" class="ti-home" aria-label="SKANDI Travel Info">
  <header class="ti-atlas">
    <div class="ti-orbit ti-orbit-a"></div>
    <div class="ti-orbit ti-orbit-b"></div>
    <svg class="ti-route-art" viewBox="0 0 1440 760" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="tiRouteGradient" x1="0" x2="1"><stop offset="0" stop-color="#5fc7cf" stop-opacity=".05"/><stop offset=".5" stop-color="#9de0e5" stop-opacity=".8"/><stop offset="1" stop-color="#d1bc98" stop-opacity=".18"/></linearGradient></defs>
      <path d="M-80,620 C270,300 525,285 810,430 C1060,558 1250,420 1510,140"/>
      <path d="M50,180 C350,360 650,125 940,250 C1180,352 1280,310 1470,215"/>
      <circle cx="810" cy="430" r="3"/><circle cx="940" cy="250" r="3"/><circle cx="1260" cy="410" r="2.5"/>
    </svg>
    <div class="ti-wrap ti-atlas-inner">
      <div class="ti-atlas-copy">
        <div class="ti-kicker">SKANDI Travel Companion</div>
        <h1>Travel info,<br>made effortless.</h1>
        <p class="ti-atlas-lede">Airline and airport guidance, baggage, accessibility, travel requirements and destination support, brought together for every stage of your journey.</p>
        <div id="tiNetworkMeta" class="ti-network-meta" aria-label="Published Travel Info summary"></div>
        <form id="tiHeroSearchForm" class="ti-command" role="search" autocomplete="off">
          <span id="tiHeroSearchIcon" aria-hidden="true"></span>
          <label class="ti-visually-hidden" for="tiHeroSearch">Search Travel Info</label>
          <input id="tiHeroSearch" type="search" placeholder="What do you need to know?" enterkeyhint="search" autocomplete="off">
          <button class="ti-btn ti-btn-aqua" type="submit"><span>Search</span><span id="tiSearchArrow" aria-hidden="true"></span></button>
        </form>
        <div class="ti-action-rail" aria-label="Travel Info quick actions">
          <button class="ti-action-chip" type="button" data-action="baggage"><span data-icon="bag"></span>Baggage</button>
          <button class="ti-action-chip" type="button" data-action="assistance"><span data-icon="help"></span>Special assistance</button>
          <button class="ti-action-chip" type="button" data-action="requirements"><span data-icon="passport"></span>Travel requirements</button>
          <button class="ti-action-chip" type="button" data-action="airports"><span data-icon="pin"></span>Airports</button>
          <button class="ti-action-chip" type="button" data-action="airlines"><span data-icon="aircraft"></span>Airlines</button>
          <button class="ti-action-chip" type="button" data-action="support"><span data-icon="help"></span>Support</button>
        </div>
        <div id="tiStatus" class="ti-atlas-status" hidden></div>
      </div>
    </div>
    <div id="tiAtlasCodes" class="ti-atlas-codes" aria-hidden="true"></div>
  </header>

  <main>
    <section class="ti-section ti-section-tight" aria-labelledby="tiJourneyHeading">
      <div class="ti-wrap">
        <div class="ti-heading-row">
          <div><div class="ti-kicker ti-kicker-dark">Your journey</div><h2 id="tiJourneyHeading">Know what matters, when it matters.</h2></div>
          <p>Move through your trip from planning to return. Each stage opens the guidance currently published for that part of the journey.</p>
        </div>
        <div class="ti-journey-shell"><div id="tiJourneyTrack" class="ti-journey-track"></div></div>
      </div>
    </section>

    <section class="ti-section ti-section-tint" aria-labelledby="tiPopularHeading">
      <div class="ti-wrap">
        <div class="ti-heading-row">
          <div><div class="ti-kicker ti-kicker-dark">Popular help</div><h2 id="tiPopularHeading">Answers travelers open first.</h2></div>
        </div>
        <div id="tiFeaturedHelp" class="ti-featured-layout"></div>
      </div>
    </section>

    <section class="ti-section" aria-labelledby="tiLibrariesHeading">
      <div class="ti-wrap">
        <div class="ti-heading-row">
          <div><div class="ti-kicker ti-kicker-dark">Explore Travel Info</div><h2 id="tiLibrariesHeading">A guide for every part of the trip.</h2></div>
          <p>Browse the live SKANDI information library. New published airlines, airports and travel products appear here automatically.</p>
        </div>
        <div id="tiGatewayGrid" class="ti-gateway-grid"></div>
      </div>
    </section>

    <section id="tiDirectory" class="ti-section ti-section-tint" aria-labelledby="tiDirectoryHeading">
      <div class="ti-wrap">
        <div class="ti-heading-row">
          <div><div class="ti-kicker ti-kicker-dark">Travel library</div><h2 id="tiDirectoryHeading">Browse Travel Info.</h2></div>
          <p id="tiDirectoryLead">Airlines, airports, stays, transfers and experiences, plus help articles for the questions that come up along the way.</p>
        </div>
        <div class="ti-directory-shell">
          <div class="ti-filter-row">
            <div id="tiFilterTabs" class="ti-filter-tabs" role="toolbar" aria-label="Travel Info filters"></div>
            <div id="tiResultCount" class="ti-result-count"></div>
          </div>
          <div id="tiDirectoryList" class="ti-directory-list"></div>
          <div id="tiLoadMoreWrap" class="ti-load-more" hidden><button id="tiLoadMore" class="ti-btn ti-btn-light" type="button">Show more</button></div>
        </div>
      </div>
    </section>

    <section class="ti-support-chapter" aria-labelledby="tiSupportHeading">
      <div class="ti-wrap ti-support-grid">
        <div>
          <div class="ti-kicker">SKANDI Support</div>
          <h2 id="tiSupportHeading">Need something more specific?</h2>
          <p>Alexandra can take you into the shared SKANDI support experience, or you can send a travel-information request directly to our support team.</p>
        </div>
        <div class="ti-support-actions">
          <button class="ti-btn ti-btn-ghost" type="button" data-action="alexandra"><span data-icon="spark"></span>Ask Alexandra</button>
          <button class="ti-btn ti-btn-aqua" type="button" data-action="support"><span data-icon="message"></span>Contact support</button>
        </div>
      </div>
    </section>
  </main>
</section>

<section id="tiDetail" class="ti-detail-view" data-active="false" aria-label="Travel Info detail">
  <div class="ti-wrap">
    <div class="ti-backbar"><button id="tiBack" class="ti-back-btn" type="button"><span data-icon="back"></span>Back to Travel Info</button></div>
    <div id="tiDetailMount"></div>
  </div>
</section>

<div id="tiSearchLayer" class="ti-search-layer" data-open="false" aria-hidden="true">
  <button class="ti-scrim" type="button" data-close-search aria-label="Close search"></button>
  <section class="ti-search-shell" role="dialog" aria-modal="true" aria-labelledby="tiSearchDialogTitle">
    <h2 id="tiSearchDialogTitle" class="ti-visually-hidden">Search Travel Info</h2>
    <div class="ti-search-head">
      <span id="tiSearchDialogIcon" aria-hidden="true"></span>
      <label class="ti-visually-hidden" for="tiSearchInput">Search the SKANDI Travel Info library</label>
      <input id="tiSearchInput" type="search" placeholder="Search airline, airport, baggage, accessibility, passport..." autocomplete="off">
      <button class="ti-search-esc" type="button" data-close-search>Esc</button>
    </div>
    <div id="tiSearchResults" class="ti-search-results"></div>
  </section>
</div>

<div id="tiOverlay" class="ti-overlay" data-open="false" aria-hidden="true">
  <button class="ti-scrim" type="button" data-close-overlay aria-label="Close panel"></button>
  <section id="tiSheet" class="ti-sheet" role="dialog" aria-modal="true" aria-labelledby="tiSheetTitle">
    <header class="ti-sheet-head">
      <div><div id="tiSheetKicker" class="ti-kicker ti-kicker-dark">Travel Info</div><h2 id="tiSheetTitle">Travel Info</h2><p id="tiSheetSubtitle"></p></div>
      <button id="tiSheetClose" class="ti-round-btn" type="button" data-close-overlay aria-label="Close panel"><span data-icon="close"></span></button>
    </header>
    <div id="tiSheetBody" class="ti-sheet-body"></div>
  </section>
</div>

<button id="tiAlexandraLauncher" class="ti-alexandra-launcher" type="button" aria-label="Ask Alexandra">
  <span class="ti-alexandra-avatar"><video src="https://video.wixstatic.com/video/394052_b44198f20fc44baa90b3fc03d87602ea/1080p/mp4/file.mp4" autoplay loop muted playsinline preload="metadata"></video></span>
  <span class="ti-alexandra-label"><strong>Ask Alexandra</strong><span>SKANDI Digital Support</span></span>
</button>

<script>
(()=>{
"use strict";

/* CONTRACT */
const SOURCE="SKANDI_PUBLIC_TRAVEL_INFO";
const PARENT="SKANDI_WIX_PARENT";
const VERSION="SKANDI-TRAVEL-INFO-V12";
const PAGE_SIZE=24;
const BOOTSTRAP_WATCHDOG_MS=20000;
const INITIAL_BRIDGE_WATCHDOG_MS=30000;
const REDUCED=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true;

/* SERVER STATE */
let DATA={
  airlines:[],airports:[],hotels:[],transfers:[],tours:[],activities:[],tickets:[],
  helpCenter:{groups:[],topics:[]},articles:[],travelRequirements:[]
};

/* UI STATE */
const STATE={
  dataState:"idle",
  activeLibrary:"all",
  activeJourneyGroup:"",
  activeDetail:null,
  activeAirlineTab:"overview",
  activeAirportTab:"overview",
  activeAirportBoardType:"departures",
  airportShowEarlier:false,
  airportContexts:new Map(),
  airportContextPending:new Set(),
  airportContextRequest:null,
  airportFlights:new Map(),
  airportFlightPending:new Set(),
  airportFlightRequest:null,
  airportRequestSerial:0,
  airportFlightRequestSerial:0,
  searchIndex:[],
  searchOpen:false,
  searchQuery:"",
  searchCursor:0,
  visibleCount:PAGE_SIZE,
  directoryOverride:null,
  homeScrollY:0,
  overlayMode:"",
  overlayReturnFocus:null,
  requirementsPending:false,
  supportPending:false,
  aircraftBundles:new Map(),
  aircraftPending:new Set(),
  weatherCache:new Map(),
  weatherPending:new Set()
};

const $=id=>document.getElementById(id);
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const text=v=>String(v??"").trim();
const lower=v=>text(v).toLowerCase();
const num=v=>Number.isFinite(Number(v))?Number(v):null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const human=v=>text(v).replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const uniq=a=>[...new Set(arr(a).map(text).filter(Boolean))];
const safeInternal=p=>/^\/(?!\/)[^\s]*$/.test(text(p));
const safeExternal=u=>{try{const x=new URL(text(u));return x.protocol==="https:"?x.href:""}catch(_){return""}};
const movement=()=>REDUCED?"auto":"smooth";

const ICONS={
  search:'<svg class="ti-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.7-3.7"></path></svg>',
  arrow:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg>',
  back:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M19 12H5"></path><path d="m11 18-6-6 6-6"></path></svg>',
  close:'<svg class="ti-icon" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"></path></svg>',
  bag:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><rect x="5" y="7" width="14" height="13" rx="2"></rect><path d="M9 7V5a3 3 0 0 1 6 0v2M9 11v5M15 11v5"></path></svg>',
  passport:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"></rect><circle cx="12" cy="11" r="3"></circle><path d="M9 17h6M12 8v6M9 11h6"></path></svg>',
  pin:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg>',
  aircraft:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M3 11.5 10 9V4.5c0-1.2.9-2.5 2-2.5s2 1.3 2 2.5V9l7 2.5v2L14 13v5l2.5 1.5V21L12 20l-4.5 1v-1.5L10 18v-5l-7 .5Z"></path></svg>',
  help:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M9.8 9a2.4 2.4 0 1 1 3.7 2c-1 .6-1.5 1.1-1.5 2.2"></path><path d="M12 17h.01"></path></svg>',
  message:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M5 18 3 21l5-1h9a4 4 0 0 0 4-4V7a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v7a4 4 0 0 0 2 4Z"></path></svg>',
  spark:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1-4.1-1.4 4.1-1.4L12 3Z"></path><path d="m18 14 .8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8L18 14Z"></path></svg>',
  hotel:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M3 20V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14M17 10h2a2 2 0 0 1 2 2v8M7 8h2M12 8h2M7 12h2M12 12h2M7 16h2M12 16h2M2 20h20"></path></svg>',
  transfer:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 7h13l3 4v6H4Z"></path><path d="M7 7V4h7v3M6 17v2M18 17v2"></path><circle cx="7" cy="17" r="2"></circle><circle cx="17" cy="17" r="2"></circle></svg>',
  tour:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 20V6l5-2 6 2 5-2v14l-5 2-6-2-5 2Z"></path><path d="M9 4v14M15 6v14"></path></svg>',
  ticket:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4Z"></path><path d="M12 7v12"></path></svg>',
  activity:'<svg class="ti-icon ti-icon-lg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"></circle><path d="m12 7 1.6 3.4L17 12l-3.4 1.6L12 17l-1.6-3.4L7 12l3.4-1.6L12 7Z"></path></svg>',
  chevron:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"></path></svg>',
  external:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M14 5h5v5M12 12l7-7"></path><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"></path></svg>',
  refresh:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M20 7v5h-5"></path><path d="M18.5 16a8 8 0 1 1 .8-8.4L20 12"></path></svg>',
  weather:'<svg class="ti-icon ti-icon-sm" viewBox="0 0 24 24"><path d="M7 17h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.8A3.2 3.2 0 0 0 7 17Z"></path></svg>'
};
function icon(name,cls=""){const raw=ICONS[name]||ICONS.help;return cls?raw.replace('class="ti-icon','class="ti-icon '+cls):raw}
function hydrateStaticIcons(root=document){root.querySelectorAll?.("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon)})}

function post(type,payload={}){
  try{window.parent.postMessage({source:SOURCE,type,payload,timestamp:new Date().toISOString()},"*")}catch(_){ }
}
function announce(message){$("tiLive").textContent=text(message)}
function setStatus(message,retry=false){
  const el=$("tiStatus");el.replaceChildren();const msg=text(message);el.hidden=!msg;if(!msg)return;
  const span=document.createElement("span");span.textContent=msg;el.append(span);
  if(retry){const button=document.createElement("button");button.type="button";button.className="ti-action-chip";button.style.marginLeft="10px";button.innerHTML=`${icon("refresh")} Try again`;button.addEventListener("click",retryData,{once:true});el.append(button)}
}
let bootstrapWatchdog=0;
function clearBootstrapWatchdog(){if(bootstrapWatchdog){clearTimeout(bootstrapWatchdog);bootstrapWatchdog=0}}
function armBootstrapWatchdog(delay=BOOTSTRAP_WATCHDOG_MS){
  clearBootstrapWatchdog();
  bootstrapWatchdog=setTimeout(()=>{
    bootstrapWatchdog=0;
    if(STATE.dataState!=="loading")return;
    STATE.dataState="error";
    const message="Travel information is taking longer than expected. Please try again.";
    setStatus(message,true);announce(message);
  },delay);
}
function transition(fn){if(!REDUCED&&document.startViewTransition){try{return document.startViewTransition(fn)}catch(_){}}return fn()}

function libraryDefs(){return[
  {key:"airlines",title:"Airline Information",short:"Airlines",icon:"aircraft",className:"ti-gateway-a",sub:"Baggage, check-in, onboard service and aircraft cabins."},
  {key:"airports",title:"Airport Information",short:"Airports",icon:"pin",className:"ti-gateway-b",sub:"Airport facts, transport, terminals and traveler guidance."},
  {key:"hotels",title:"Hotel Information",short:"Hotels",icon:"hotel",className:"ti-gateway-c",sub:"Stay information and practical hotel guidance."},
  {key:"transfers",title:"Transfer Information",short:"Transfers",icon:"transfer",className:"ti-gateway-d",sub:"Meeting points, routes, luggage and transfer instructions."},
  {key:"tours",title:"Tours",short:"Tours",icon:"tour",className:"ti-gateway-e",sub:"Tour details, meeting information and published itineraries."},
  {key:"activities",title:"Activities & Excursions",short:"Activities",icon:"activity",className:"ti-gateway-f",sub:"Experience information, entry guidance and local details."},
  {key:"tickets",title:"Tickets & Vouchers",short:"Tickets",icon:"ticket",className:"ti-gateway-g",sub:"How to use published tickets, vouchers and timed-entry documents."}
]}
function libraryDef(key){return libraryDefs().find(x=>x.key===key)}
function itemsFor(key){return key==="faq"?arr(DATA.helpCenter?.topics):key==="articles"?arr(DATA.articles):arr(DATA[key])}
function itemTitle(x){return formatTextValue(x?.name??x?.title??x?.shortName??x?.code??x?.iataCode??x?.iata)||"Untitled"}
function itemSummary(x){return formatTextValue(x?.summary??x?.subtitle??x?.description??x?.excerpt??x?.body??x?.information??x?.city??x?.country??"")}
function itemLogoUrl(x){return safeExternal(text(x?.logo||x?.logoIcon||x?.logoUrl||x?.logoIconUrl||""))}
function itemHeroUrl(x){return safeExternal(text(x?.heroImage||x?.heroImageUrl||x?.image||x?.image_url||x?.imageUrl||""))}
function itemImage(x){return itemHeroUrl(x)||itemLogoUrl(x)}
function itemCode(x){return text(x?.iataCode||x?.iata||x?.code||x?.icaoCode||x?.icao||"")}
function displayImageUrl(x){return itemImage(x)}
function isLogoMedia(x,url){const logo=itemLogoUrl(x);return Boolean(url&&logo&&url===logo)}
function libraryLabel(key){return key==="faq"||key==="articles"?"Travel Help":libraryDef(key)?.title||"Travel Info"}
function contentSearchText(x){
  return lower([itemTitle(x),itemCode(x),x?.icaoCode,x?.icao,x?.city,x?.country,x?.summary,x?.subtitle,x?.description,x?.excerpt,x?.body,x?.category,x?.destination,x?.aircraftFamilies,x?.loyaltyProgram,x?.baggageAllowance].flat().join(" "))
}
function normalizeContentItem(item,library){return {...item,_library:library,_label:libraryLabel(library),_search:contentSearchText(item)}}
function isSpecialAssistanceContent(x){
  const hay=lower([x?.title,x?.name,x?.slug,x?.category,arr(x?.tags).join(" ")].filter(Boolean).join(" "));
  return /(special assistance|accessib|wheelchair|reduced mobility|mobility assistance|medical assistance|medical equipment|service animal|service dog|guide dog|hidden disabil|disabil|oxygen|cpap)/.test(hay)
}
function publicHelpTopics(){return arr(DATA.helpCenter?.topics).filter(x=>!isSpecialAssistanceContent(x))}
function publicArticles(){return arr(DATA.articles).filter(x=>!isSpecialAssistanceContent(x))}

function buildSearchIndex(){
  const index=[];
  libraryDefs().forEach(def=>itemsFor(def.key).forEach(x=>{const typeTerms=def.key==="airlines"?"airline baggage check-in boarding cabin seat food wifi fleet":def.key==="airports"?"airport terminal transfer check-in security lounge transport":def.key==="hotels"?"hotel stay arrival facilities":def.key==="transfers"?"transfer meeting point luggage route":def.key==="tours"?"tour itinerary meeting pickup":def.key==="activities"?"activity excursion attraction entry":def.key==="tickets"?"ticket voucher qr entry":"";index.push({kind:"content",group:def.short,item:normalizeContentItem(x,def.key),search:`${contentSearchText(x)} ${typeTerms}`})}));
  publicHelpTopics().forEach(x=>index.push({kind:"content",group:"Travel Help",item:normalizeContentItem(x,"faq"),search:contentSearchText(x)}));
  publicArticles().forEach(x=>index.push({kind:"content",group:"Travel Help",item:normalizeContentItem(x,"articles"),search:contentSearchText(x)}));
  const utilities=[
    {id:"baggage",title:"Baggage allowance",sub:"Find baggage guidance by airline.",keywords:"baggage bag carry on checked luggage allowance weight suitcase",icon:"bag"},
    {id:"assistance",title:"Special assistance",sub:"Accessibility, mobility and medical guidance across your journey.",keywords:"special assistance accessibility wheelchair mobility medical oxygen service animal disability",icon:"help"},
    {id:"requirements",title:"Travel requirements",sub:"Check passport and entry guidance for your journey.",keywords:"passport visa entry requirements nationality transit document immigration",icon:"passport"},
    {id:"support",title:"Travel Support",sub:"Send a question to SKANDI Travel Support.",keywords:"support help contact booking question assistance",icon:"message"}
  ];
  utilities.forEach(u=>index.push({kind:"utility",group:"Quick actions",utility:u,search:lower(`${u.title} ${u.sub} ${u.keywords}`)}));
  STATE.searchIndex=index;
}

function networkCounts(){return{
  airlines:arr(DATA.airlines).length,
  airports:arr(DATA.airports).length,
  help:publicHelpTopics().length+publicArticles().length
}}
function renderNetworkMeta(){
  const c=networkCounts();const parts=[];
  if(c.airlines)parts.push(`${c.airlines} airline guide${c.airlines===1?"":"s"}`);
  if(c.airports)parts.push(`${c.airports} airport${c.airports===1?"":"s"}`);
  if(c.help)parts.push(`${c.help} help item${c.help===1?"":"s"}`);
  $("tiNetworkMeta").innerHTML=parts.length?parts.map((v,i)=>`<span>${i?"<i></i>":""}${esc(v)}</span>`).join(""):`<span>Travel guidance updates automatically.</span>`;
}
function renderAtlasCodes(){
  const airports=arr(DATA.airports).filter(a=>itemCode(a)).slice(0,4);
  $("tiAtlasCodes").innerHTML=airports.map(a=>`<div class="ti-code-chip"><strong>${esc(itemCode(a).slice(0,4))}</strong><span>${esc(formatTextValue(a.city??a.country))}</span></div>`).join("")
}

function fallbackJourneyGroups(){return[
  {id:"before",title:"Before you travel",subtitle:"Requirements, documents, baggage and planning."},
  {id:"day",title:"Day of travel",subtitle:"Airport, check-in, baggage and disruption guidance."},
  {id:"flight",title:"The flight",subtitle:"Airline, cabin, seating and onboard information."},
  {id:"hotel",title:"The hotel",subtitle:"Arrival, stay information and local guidance."},
  {id:"destination",title:"At your destination",subtitle:"Transfers, tours, activities and local support."},
  {id:"return",title:"Coming home",subtitle:"Return travel, airport and baggage guidance."}
]}
function journeyGroups(){const live=arr(DATA.helpCenter?.groups).slice().sort((a,b)=>(Number(a.sortOrder)||0)-(Number(b.sortOrder)||0));return live.length?live:fallbackJourneyGroups()}
function renderJourney(){
  const groups=journeyGroups();
  $("tiJourneyTrack").innerHTML=groups.map((g,i)=>`<button class="ti-stage-btn" type="button" data-group="${esc(text(g.id||g.groupId||g.group_id||`stage-${i}`))}" aria-pressed="${STATE.activeJourneyGroup===text(g.id||g.groupId||g.group_id)?"true":"false"}"><span class="ti-stage-no">${String(i+1).padStart(2,"0")}</span><span class="ti-stage-arrow">${icon("arrow")}</span><h3>${esc(formatTextValue(g.title)||"Travel help")}</h3><p>${esc(formatTextValue(g.subtitle??g.body)||"Browse guidance for this part of your journey.")}</p></button>`).join("");
  $("tiJourneyTrack").querySelectorAll("[data-group]").forEach(btn=>btn.addEventListener("click",()=>selectJourney(btn.dataset.group,btn.querySelector("h3")?.textContent||"Travel help")))
}
function selectJourney(id,title){
  STATE.activeJourneyGroup=id;STATE.activeLibrary="faq";STATE.visibleCount=PAGE_SIZE;
  const topics=publicHelpTopics().filter(t=>text(t.groupId||t.group_id)===text(id)).map(x=>normalizeContentItem(x,"faq"));
  STATE.directoryOverride=topics;
  renderJourney();renderFilters();renderDirectory();
  $("tiDirectoryHeading").textContent=title;$("tiDirectoryLead").textContent=topics.length?"Guidance for this stage of your journey.":"No guidance is currently assigned to this stage.";
  $("tiDirectory").scrollIntoView({behavior:movement(),block:"start"});
}

function featuredTopics(){let list=publicHelpTopics().filter(t=>t.featured===true);if(!list.length)list=publicHelpTopics().slice(0,6);return list.slice(0,6)}
function renderFeaturedHelp(){
  const topics=featuredTopics();const host=$("tiFeaturedHelp");
  if(!topics.length){host.innerHTML=`<div class="ti-empty-state" style="grid-column:1/-1"><strong>Travel answers are being updated.</strong><span>Published help topics will appear here automatically.</span></div>`;return}
  const lead=topics[0];const rest=topics.slice(1);
  host.innerHTML=`<article class="ti-featured-main"><div class="ti-kicker">Featured guidance</div><h3>${esc(formatTextValue(lead.title)||"Travel information")}</h3><p>${esc(formatTextValue(lead.subtitle??lead.excerpt??lead.body).slice(0,260))}</p><button class="ti-btn ti-btn-aqua" type="button" data-featured-open="0">Read guidance ${icon("arrow")}</button></article><div class="ti-featured-list">${rest.map((q,i)=>`<button class="ti-question-btn" type="button" data-featured-open="${i+1}"><span class="ti-question-index">${String(i+2).padStart(2,"0")}</span><span class="ti-question-copy"><strong>${esc(formatTextValue(q.title)||"Travel question")}</strong><span>${esc(formatTextValue(q.subtitle??q.excerpt??q.body).slice(0,120))}</span></span>${icon("chevron")}</button>`).join("")}</div>`;
  host.querySelectorAll("[data-featured-open]").forEach(btn=>btn.addEventListener("click",()=>openDetail(normalizeContentItem(topics[Number(btn.dataset.featuredOpen)],"faq"))))
}

function renderGateways(){
  $("tiGatewayGrid").innerHTML=libraryDefs().map(def=>`<button class="ti-gateway ${def.className}" type="button" data-library-gateway="${def.key}"><span class="ti-gateway-icon">${icon(def.icon)}</span><h3>${esc(def.title)}</h3><p>${esc(def.sub)}</p><span class="ti-gateway-count">${itemsFor(def.key).length} published</span></button>`).join("");
  $("tiGatewayGrid").querySelectorAll("[data-library-gateway]").forEach(btn=>btn.addEventListener("click",()=>setLibrary(btn.dataset.libraryGateway,true)))
}
function filterDefinitions(){return[{key:"all",title:"All"},...libraryDefs().map(d=>({key:d.key,title:d.short})),{key:"faq",title:"Travel Help"}]}
function setLibrary(key,scroll=false){
  STATE.activeLibrary=key;STATE.activeJourneyGroup="";STATE.directoryOverride=null;STATE.visibleCount=PAGE_SIZE;
  const def=libraryDef(key);$("tiDirectoryHeading").textContent=key==="all"?"Browse Travel Info.":key==="faq"?"Travel help.":def?.title||"Travel Info";
  $("tiDirectoryLead").textContent=key==="all"?"Airlines, airports, stays, transfers and experiences, plus help articles for the questions that come up along the way.":key==="faq"?"Help topics and articles for every stage of the journey.":def?.sub||"Travel Info.";
  renderJourney();renderFilters();renderDirectory();
  if(scroll)$("tiDirectory").scrollIntoView({behavior:movement(),block:"start"})
}
function renderFilters(){
  $("tiFilterTabs").innerHTML=filterDefinitions().map(d=>`<button class="ti-filter-btn" type="button" data-filter="${d.key}" aria-pressed="${STATE.activeLibrary===d.key?"true":"false"}">${esc(d.title)}</button>`).join("");
  $("tiFilterTabs").querySelectorAll("[data-filter]").forEach(btn=>btn.addEventListener("click",()=>setLibrary(btn.dataset.filter,false)))
}
function directoryRows(){
  if(STATE.directoryOverride)return STATE.directoryOverride;
  const rows=[];
  const add=(key,list)=>arr(list).forEach(x=>rows.push(normalizeContentItem(x,key)));
  if(STATE.activeLibrary==="all"){
    libraryDefs().forEach(d=>add(d.key,DATA[d.key]));add("faq",publicHelpTopics());add("articles",publicArticles())
  }else if(STATE.activeLibrary==="faq"){
    add("faq",publicHelpTopics());add("articles",publicArticles())
  }else add(STATE.activeLibrary,DATA[STATE.activeLibrary]);
  return rows.sort((a,b)=>(Number(a.sortOrder)||9999)-(Number(b.sortOrder)||9999)||itemTitle(a).localeCompare(itemTitle(b)))
}
function renderEntityMedia(x){
  const url=displayImageUrl(x),code=itemCode(x)||itemTitle(x).slice(0,2).toUpperCase(),logo=isLogoMedia(x,url);
  return `<div class="ti-entity-media${logo?" ti-logo-media":""}">${url?`<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<span class="ti-fallback-mark">${esc(code.slice(0,4))}</span>`}</div>`
}
function entityTags(x){const tags=[];const c=itemCode(x);if(c)tags.push(c);if(x.city)tags.push(x.city);if(x.country)tags.push(x.country);if(x.category)tags.push(x.category);return uniq(tags).slice(0,4)}
function renderDirectory(){
  const rows=directoryRows();const visible=rows.slice(0,STATE.visibleCount);$("tiResultCount").textContent=`${rows.length} ${rows.length===1?"result":"results"}`;
  if(!rows.length){$("tiDirectoryList").innerHTML=`<div class="ti-empty-state"><strong>No information here yet.</strong><span>Try another library or search the full Travel Info collection.</span></div>`;$("tiLoadMoreWrap").hidden=true;return}
  $("tiDirectoryList").innerHTML=visible.map((x,i)=>`<button class="ti-entity" type="button" data-directory-index="${i}" aria-label="Open ${esc(itemTitle(x))}">${renderEntityMedia(x)}<span class="ti-entity-copy"><span class="ti-entity-type">${esc(x._label||libraryLabel(x._library))}</span><h3>${esc(itemTitle(x))}</h3><p>${esc(itemSummary(x).slice(0,250))}</p><span class="ti-entity-tags">${entityTags(x).map(t=>`<span class="ti-mini-tag">${esc(t)}</span>`).join("")}</span></span><span class="ti-entity-chevron">${icon("chevron")}</span></button>`).join("");
  $("tiDirectoryList").querySelectorAll("[data-directory-index]").forEach(btn=>btn.addEventListener("click",()=>openDetail(visible[Number(btn.dataset.directoryIndex)])));
  $("tiLoadMoreWrap").hidden=visible.length>=rows.length;$("tiLoadMore").textContent=`Show ${Math.min(PAGE_SIZE,rows.length-visible.length)} more`;
}

function buildSearchResults(q){
  const term=lower(q);if(!term)return STATE.searchIndex.slice(0,14);
  return STATE.searchIndex.map(entry=>{
    let score=entry.search.includes(term)?40:0;const title=lower(entry.kind==="utility"?entry.utility.title:itemTitle(entry.item));
    if(title===term)score+=100;else if(title.startsWith(term))score+=65;
    if(entry.kind==="utility"&&entry.utility.id==="requirements"&&/(passport|visa|entry|requirement)/.test(term))score+=75;
    if(entry.kind==="utility"&&entry.utility.id==="baggage"&&/(baggage|bag|luggage|carry)/.test(term))score+=75;
    if(entry.kind==="utility"&&entry.utility.id==="assistance"&&/(assist|access|wheel|mobility|medical|oxygen|disabil|service dog|service animal)/.test(term))score+=75;
    if(entry.kind==="content"&&entry.item._library==="airlines"&&lower(itemCode(entry.item))===term)score+=85;
    if(entry.kind==="content"&&entry.item._library==="airports"&&lower(itemCode(entry.item))===term)score+=90;
    return{...entry,score}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,28)
}
function searchIconMarkup(entry){
  if(entry.kind==="utility")return icon(entry.utility.icon);
  const x=entry.item,url=displayImageUrl(x),isLogo=isLogoMedia(x,url);
  return url?`<span class="ti-search-icon${isLogo?" ti-search-logo":""}"><img src="${esc(url)}" alt="" loading="lazy"></span>`:`<span class="ti-search-icon">${icon(x._library==="airports"?"pin":x._library==="airlines"?"aircraft":x._library==="hotels"?"hotel":"help")}</span>`
}
function renderSearchResults(){
  const list=buildSearchResults(STATE.searchQuery);STATE.searchCursor=Math.max(0,Math.min(STATE.searchCursor,list.length-1));
  if(!list.length){$("tiSearchResults").innerHTML=`<div class="ti-search-empty">No Travel Info matches this search.</div>`;return}
  const groups=[];list.forEach((entry,index)=>{const name=entry.group||"Travel Info";let g=groups.find(x=>x.name===name);if(!g){g={name,items:[]};groups.push(g)}g.items.push({entry,index})});
  $("tiSearchResults").innerHTML=groups.map(g=>`<div class="ti-search-group"><div class="ti-search-group-title">${esc(g.name)}</div>${g.items.map(({entry,index})=>{const title=entry.kind==="utility"?entry.utility.title:itemTitle(entry.item);const sub=entry.kind==="utility"?entry.utility.sub:[itemCode(entry.item),entry.item.city,entry.item.country,itemSummary(entry.item)].filter(Boolean).join(" · ").slice(0,150);return`<button class="ti-search-item" type="button" data-search-index="${index}" data-active="${index===STATE.searchCursor?"true":"false"}">${searchIconMarkup(entry)}<span class="ti-search-copy"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="ti-search-type">${esc(entry.kind==="utility"?"Tool":entry.item._label||"Info")}</span></button>`}).join("")}</div>`).join("");
  $("tiSearchResults").querySelectorAll("[data-search-index]").forEach(btn=>btn.addEventListener("click",()=>activateSearchResult(list[Number(btn.dataset.searchIndex)])));
  $("tiSearchResults").querySelector('[data-active="true"]')?.scrollIntoView({block:"nearest"})
}
function openSearch(query=""){
  STATE.searchOpen=true;STATE.searchQuery=text(query);STATE.searchCursor=0;$("tiSearchLayer").dataset.open="true";$("tiSearchLayer").setAttribute("aria-hidden","false");document.documentElement.classList.add("ti-lock");
  $("tiSearchInput").value=STATE.searchQuery;renderSearchResults();requestAnimationFrame(()=>$("tiSearchInput").focus())
}
function closeSearch(){STATE.searchOpen=false;$("tiSearchLayer").dataset.open="false";$("tiSearchLayer").setAttribute("aria-hidden","true");document.documentElement.classList.remove("ti-lock");$("tiHeroSearch").focus({preventScroll:true})}
function activateSearchResult(entry){
  if(!entry)return;closeSearch();if(entry.kind==="utility"){openAction(entry.utility.id);return}openDetail(entry.item)
}

function saveHomeContext(){STATE.homeScrollY=window.scrollY}
function openDetail(x){
  if(!x)return;
  saveHomeContext();
  STATE.activeDetail=x;
  STATE.activeAirlineTab=x._library==="airlines"?"overview":"";
  STATE.activeAirportTab=x._library==="airports"?"overview":"";
  STATE.activeAirportBoardType="departures";
  STATE.airportShowEarlier=false;
  transition(()=>{$("tiHome").style.display="none";$("tiDetail").dataset.active="true";renderDetail(x)});
  emit("MASTER_SCROLL_TOP",{reason:"travel-info-detail-open"});
  window.scrollTo({top:0,behavior:movement()});
  announce(`${itemTitle(x)} opened`)
}
function closeDetail(){
  const detail=$("tiDetail"),home=$("tiHome"),mount=$("tiDetailMount");
  if(!detail||!home||!mount)return;
  const restoreY=Number.isFinite(Number(STATE.homeScrollY))?Number(STATE.homeScrollY):0;
  STATE.searchOpen=false;
  STATE.overlayMode="";
  STATE.activeDetail=null;
  STATE.activeAirlineTab="overview";
  STATE.activeAirportTab="overview";
  STATE.activeAirportBoardType="departures";
  STATE.airportShowEarlier=false;
  $("tiSearchLayer")?.setAttribute("data-open","false");
  $("tiSearchLayer")?.setAttribute("aria-hidden","true");
  $("tiOverlay")?.setAttribute("data-open","false");
  $("tiOverlay")?.setAttribute("aria-hidden","true");
  document.documentElement.classList.remove("ti-lock");
  detail.dataset.active="false";
  home.style.display="block";
  mount.replaceChildren();
  announce("Back to Travel Info");
  requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo({top:restoreY,behavior:"auto"})))
}
function detailFacts(x){
  const rows=[];const add=(k,v)=>{const value=formatTextValue(v);if(value)rows.push([k,value])};
  add("IATA",x.iataCode||x.iata);add("ICAO",x.icaoCode||x.icao);add("City",x.city);add("Country",x.country);add("Timezone",x.timezone);
  if(x.distanceToCityCenterKm!==null&&x.distanceToCityCenterKm!==undefined&&x.distanceToCityCenterKm!=="")add("City centre",`${x.distanceToCityCenterKm} km`);
  add("Loyalty",x.loyaltyProgram);add("Check-in",x.checkInDeadline);add("Duration",x.durationText);add("Meeting point",x.meetingPoint);add("From",x.fromLocation);add("To",x.toLocation);if(x.starRating)add("Rating",`${x.starRating} stars`);return rows
}
function parseStructuredValue(value,depth=0){
  if(depth>6||value===null||value===undefined)return value;
  if(typeof value==="string"){
    const raw=text(value);if(!raw)return"";
    const looksJson=(raw.startsWith("{")&&raw.endsWith("}"))||(raw.startsWith("[")&&raw.endsWith("]"));
    if(looksJson){try{return parseStructuredValue(JSON.parse(raw),depth+1)}catch(_){return raw}}
    return raw
  }
  if(Array.isArray(value))return value.map(item=>parseStructuredValue(item,depth+1)).filter(item=>item!==""&&item!==null&&item!==undefined);
  if(typeof value==="object"){
    const out={};Object.entries(value).forEach(([key,item])=>{const parsed=parseStructuredValue(item,depth+1);if(parsed!==""&&parsed!==null&&parsed!==undefined)out[key]=parsed});return out
  }
  return value
}
function formatTextValue(value){
  const v=parseStructuredValue(value);
  if(v===null||v===undefined||v==="")return"";
  if(typeof v==="string"||typeof v==="number")return text(v);
  if(typeof v==="boolean")return v?"Yes":"No";
  if(Array.isArray(v))return v.map(item=>formatTextValue(item)).filter(Boolean).join("\n");
  if(typeof v==="object"){
    const preferred=v.description??v.summary??v.body??v.text??v.notes??v.information??v.value;
    if(preferred!==undefined){const main=formatTextValue(preferred);if(main)return main}
    return Object.entries(v).flatMap(([key,item])=>{
      const formatted=formatTextValue(item);if(!formatted)return[];return[`${human(key)}: ${formatted.replace(/\n+/g," · ")}`]
    }).join("\n")
  }
  return""
}
function normalizeBullets(values){
  return arr(values).flatMap(value=>{
    const parsed=parseStructuredValue(value);
    if(typeof parsed==="string"||typeof parsed==="number"||typeof parsed==="boolean")return[formatTextValue(parsed)];
    const preferred=parsed&&typeof parsed==="object"?(parsed.label||parsed.title||parsed.body||parsed.description||parsed.notes||parsed.text):"";
    return preferred?[formatTextValue(preferred)]:[]
  }).filter(Boolean)
}
function sectionData(title,body,bullets=[],id=""){
  const raw=parseStructuredValue(body),bodyText=formatTextValue(raw),cleanBullets=normalizeBullets(bullets),displayTitle=formatTextValue(title)||"Travel information";
  return bodyText||cleanBullets.length?{title:displayTitle,body:bodyText,raw,bullets:cleanBullets,id:id||lower(displayTitle).replace(/[^a-z0-9]+/g,"-")}:null
}
function airlineSections(x){
  const s=obj(x.sections),result=[];
  result.push(sectionData("Overview",x.description||x.information||x.body||x.summary,[],"overview"));
  result.push(sectionData(s.checkin?.title||"Check-in",s.checkin?.body||x.checkInDeadline,s.checkin?.bullets,"check-in"));
  result.push(sectionData(s.boarding?.title||"Boarding",s.boarding?.body||x.boarding,s.boarding?.bullets,"boarding"));
  result.push(sectionData(s.cabins?.title||"Cabins & onboard",s.cabins?.body||x.cabins,s.cabins?.bullets,"cabins"));
  result.push(sectionData("Lounges",x.lounges,[],"lounges"));
  result.push(sectionData(s.food?.title||"Food & drink",s.food?.body||x.mealInfo,s.food?.bullets,"food"));
  result.push(sectionData(s.wifi?.title||"Wi-Fi & connectivity",s.wifi?.body||x.wifiInfo,s.wifi?.bullets,"wifi"));
  result.push(sectionData("Children & infants",x.childrenInfants,[],"children"));
  result.push(sectionData("Ticket information",x.ticketTypes,[],"tickets"));
  result.push(sectionData("Hubs",x.hubs,[],"hubs"));
  result.push(sectionData("Fleet summary",x.fleetSummary,[],"fleet"));
  return result.filter(Boolean)
}
function airportSections(x){
  const s=obj(x.sections),result=[];result.push(sectionData("Overview",x.description||x.information||x.body||x.summary,[],"overview"));
  const candidates=[
    ["Arrival",s.arrival?.body||x.arrival,s.arrival?.bullets,"arrival"],["Departure",s.departure?.body||x.departure,s.departure?.bullets,"departure"],
    ["Check-in",s.checkin?.body||x.checkIn,s.checkin?.bullets,"check-in"],["Security",s.security?.body||x.security,s.security?.bullets,"security"],
    ["Transfer",s.transfer?.body||x.transfer,s.transfer?.bullets,"transfer"],["Terminals",x.terminals,[],"terminals"],["Transport",x.transport,[],"transport"],
    ["Lounges",x.lounges,[],"lounges"],["Food & drink",x.foodDrinks,[],"food"],["Airport hotels",x.airportHotels,[],"hotels"],["Destinations served",x.destinationsServing,[],"destinations"],["Lost & found",x.lostFound,[],"lost-found"],
    ["Wi-Fi",s.wifi?.body||x.wifi,s.wifi?.bullets,"wifi"]
  ];candidates.forEach(([title,body,bullets,id])=>result.push(sectionData(title,body,bullets,id)));return result.filter(Boolean)
}
function genericSections(x){const s=obj(x.sections),out=[sectionData("Overview",x.description||x.information||x.body||x.summary,x.bullets,"overview")];Object.entries(s).forEach(([key,value])=>{const o=obj(value),title=o.title||human(key);if(isSpecialAssistanceContent({title,category:key}))return;const sec=sectionData(title,o.body||o.description||value,o.bullets,lower(key));if(sec)out.push(sec)});return out.filter(Boolean)}
function structuredTitle(item){
  const o=obj(item);
  if(formatTextValue(o.terminal))return `Terminal ${formatTextValue(o.terminal)}`;
  return formatTextValue(o.mode??o.name??o.title??o.label??o.category??o.type??o.cabinType??o.cabin??o.travelClass??o.code)
}
function structuredItemHtml(item){
  const value=parseStructuredValue(item);
  if(value===null||value===undefined||value==="")return"";
  if(typeof value!=="object")return `<li>${esc(formatTextValue(value))}</li>`;
  const o=obj(value),title=structuredTitle(o),body=formatTextValue(o.notes??o.description??o.summary??o.body??o.text??o.information??"");
  const consumed=new Set(["terminal","mode","name","title","label","category","type","cabinType","cabin","travelClass","code","notes","description","summary","body","text","information"]);
  const facts=Object.entries(o).flatMap(([key,nested])=>{
    if(consumed.has(key)||nested===null||nested===undefined||nested===""||nested===false)return[];
    const rendered=formatTextValue(nested);if(!rendered)return[];return[[human(key),rendered.replace(/\n+/g," · ")]]
  });
  return `<article class="ti-structured-item">${title?`<h3>${esc(title)}</h3>`:""}${body?`<p>${esc(body)}</p>`:""}${facts.length?`<div class="ti-structured-facts">${facts.map(([key,val])=>`<div class="ti-structured-fact"><b>${esc(key)}</b><span>${esc(val)}</span></div>`).join("")}</div>`:""}</article>`
}
function structuredBodyHtml(raw,bodyText=""){
  const value=parseStructuredValue(raw);
  if(value===null||value===undefined||value==="")return bodyText?`<p class="ti-rich-text">${esc(bodyText)}</p>`:"";
  if(Array.isArray(value)){
    if(!value.length)return"";
    const complex=value.some(item=>item&&typeof item==="object");
    return complex?`<div class="ti-structured-grid">${value.map(item=>item&&typeof item==="object"?structuredItemHtml(item):`<article class="ti-structured-item"><p>${esc(formatTextValue(item))}</p></article>`).join("")}</div>`:`<ul class="ti-structured-list">${value.map(item=>`<li>${esc(formatTextValue(item))}</li>`).join("")}</ul>`
  }
  if(typeof value==="object")return `<div class="ti-structured-grid">${structuredItemHtml(value)}</div>`;
  return `<p class="ti-rich-text">${esc(formatTextValue(value)||bodyText)}</p>`
}
function airlineTabDefinitions(sections){
  const available=new Set(sections.map(section=>section.id));
  return[
    {id:"overview",label:"Overview",sectionIds:["overview","tickets","hubs"]},
    {id:"airport",label:"Airport & boarding",sectionIds:["check-in","boarding","lounges"]},
    {id:"onboard",label:"On board",sectionIds:["cabins","food","wifi","children"]},
    {id:"aircraft",label:"Aircraft",sectionIds:["fleet","aircraft"],always:true},
  ].filter(tab=>tab.always||tab.sectionIds.some(id=>available.has(id)))
}
function storySectionHtml(sec){
  const body=structuredBodyHtml(sec.raw,sec.body);
  return `<section id="tiSec-${esc(sec.id)}" class="ti-story-section" data-detail-section="${esc(sec.id)}"><div class="ti-story-eyebrow">Travel information</div><h2>${esc(sec.title)}</h2>${body}${sec.bullets?.length?`<ul class="ti-bullet-list">${sec.bullets.map(b=>`<li>${esc(b)}</li>`).join("")}</ul>`:""}</section>`
}
function airlinePanelsHtml(tabs,sections,aircraftSlot,activeTab){
  const byId=new Map(sections.map(section=>[section.id,section]));
  return tabs.map(tab=>{
    const content=tab.sectionIds.map(id=>id==="aircraft"?aircraftSlot:(byId.has(id)?storySectionHtml(byId.get(id)):"")).join("");
    return `<div id="tiAirlinePanel-${esc(tab.id)}" class="ti-tab-panel" data-airline-panel="${esc(tab.id)}" role="tabpanel" aria-labelledby="tiAirlineTab-${esc(tab.id)}"${tab.id===activeTab?"":" hidden"}>${content}</div>`
  }).join("")
}
function activateAirlineTab(id,x,scroll=true){
  const root=$("tiDetailMount");if(!root)return;
  const button=root.querySelector(`[data-airline-tab="${CSS.escape(id)}"]`);if(!button)return;
  STATE.activeAirlineTab=id;
  root.querySelectorAll("[data-airline-tab]").forEach(tab=>{const active=tab===button;tab.setAttribute("aria-selected",active?"true":"false");tab.setAttribute("tabindex",active?"0":"-1")});
  root.querySelectorAll("[data-airline-panel]").forEach(panel=>{panel.hidden=panel.dataset.airlinePanel!==id});
  if(id==="aircraft"&&x)requestAircraft(x);
  if(scroll)root.querySelector(".ti-section-nav-wrap")?.scrollIntoView({behavior:movement(),block:"start"})
}
function tiAirportIata(x){return text(x?.iataCode||x?.iata||x?.code).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4)}
function tiAirportCacheKey(iata,boardType="departures"){return `${iata}|${boardType}`}
function tiAirportRequestContext(x){
  const iata=tiAirportIata(x);if(!iata)return;
  const key=iata;if(STATE.airportContextPending.has(key)||STATE.airportContexts.has(key))return;
  STATE.airportContextPending.add(key);const requestId=`airport-context-${++STATE.airportRequestSerial}-${Date.now()}`;STATE.airportContextRequest={requestId,iata};
  post("TRAVEL_INFO_AIRPORT_CONTEXT_REQUEST",{iata,boardType:"departures",requestId});
}
function tiAirportRequestFlights(x,boardType="departures",force=false){
  const iata=tiAirportIata(x);if(!iata)return;const type=boardType==="arrivals"?"arrivals":"departures";const key=tiAirportCacheKey(iata,type);
  if(!force&&STATE.airportFlights.has(key))return tiRenderAirportFlights();
  if(STATE.airportFlightPending.has(key))return;
  STATE.airportFlightPending.add(key);const requestId=`airport-flights-${++STATE.airportFlightRequestSerial}-${Date.now()}`;STATE.airportFlightRequest={requestId,iata,boardType:type,key};
  const host=$("tiAirportFlightRows");if(host)host.innerHTML=`<div class="board-message"><span class="board-message-title">LOADING FLIGHTS</span><span class="board-message-note">Retrieving ${esc(type)} for ${esc(iata)}</span></div>`;
  post("TRAVEL_INFO_AIRPORT_FLIGHTS_REQUEST",{iata,boardType:type,requestId});
}
function tiAirportList(value){const v=parseStructuredValue(value);return Array.isArray(v)?v:(v&&typeof v==="object"?[v]:[])}
function tiAirportContext(x){return STATE.airportContexts.get(tiAirportIata(x))||null}
function tiAirportResolved(x){const ctx=tiAirportContext(x);return {...x,...obj(ctx?.airport)}}
function tiAirportListRows(items,titleKeys=["name","title","terminal","mode"],detailKeys=["description","notes","location","access"]){
  const rows=tiAirportList(items).slice(0,6);if(!rows.length)return `<p class="context-empty">No published information for this section.</p>`;
  return rows.map(item=>{if(typeof item!=="object")return `<div class="context-list-item"><strong>${esc(item)}</strong></div>`;const title=titleKeys.map(k=>formatTextValue(item?.[k])).find(Boolean)||"Information";const detail=detailKeys.map(k=>formatTextValue(item?.[k])).find(Boolean)||"";return `<div class="context-list-item"><strong>${esc(title)}</strong>${detail?`<span>${esc(detail)}</span>`:""}</div>`}).join("")
}
function tiAirportHeaderHtml(x){
  const a=tiAirportResolved(x),iata=tiAirportIata(a),image=itemHeroUrl(a),logo=itemLogoUrl(a),summary=itemSummary(a)||`Passenger guide for ${iata}.`;
  const facts=[["IATA",iata],["City",a.city],["Country",a.country],["City center",a.distanceToCityCenterKm!==null&&a.distanceToCityCenterKm!==undefined&&a.distanceToCityCenterKm!==""?`${a.distanceToCityCenterKm} km`:""]].filter(([,v])=>formatTextValue(v));
  tiAirportList(a.quickFacts).forEach(q=>{if(facts.length>=6)return;const o=obj(q);const label=formatTextValue(o.label??o.name),value=formatTextValue(o.value??o.description??o.text);if(label&&value)facts.push([label,value])});
  const actions=[];const website=safeExternal(a.website),contact=safeExternal(a.contactUrl);if(website)actions.push(`<a class="context-action primary" href="${esc(website)}" target="_blank" rel="noopener noreferrer">Official airport site ↗</a>`);if(contact&&contact!==website)actions.push(`<a class="context-action" href="${esc(contact)}" target="_blank" rel="noopener noreferrer">Airport contact ↗</a>`);
  return `<section class="airport-profile" id="tiAirportProfile" style="${a.primaryColor?`--airport-primary:${esc(a.primaryColor)};`:""}${a.accentColor?`--airport-accent:${esc(a.accentColor)};`:""}"><div class="airport-profile-media" ${image?`style="background-image:url('${esc(image)}')"`:""}></div><div class="airport-profile-overlay"></div><div class="wrap airport-profile-inner"><div class="airport-profile-copy">${logo?`<div class="airport-profile-logo"><img src="${esc(logo)}" alt="${esc(itemTitle(a)||iata)} logo" loading="lazy" referrerpolicy="no-referrer"></div>`:""}<div class="airport-profile-code">${esc(iata||"---")}</div><div class="eyebrow light">${esc([formatTextValue(a.city),formatTextValue(a.country)].filter(Boolean).join(" · ")||"Airport guide")}</div><h2>${esc(itemTitle(a)||iata)}</h2><p>${esc(summary)}</p><div class="airport-profile-actions">${actions.join("")}</div></div><div class="airport-profile-facts">${facts.map(([label,value])=>`<div class="profile-fact"><small>${esc(label)}</small><strong>${esc(formatTextValue(value))}</strong></div>`).join("")}</div></div></section>`
}
function tiAirportCommerceCard(item,kind){const image=safeExternal(text(item?.imageUrl||item?.heroImageUrl||item?.image)),title=formatTextValue(item?.title??item?.name??kind),summary=formatTextValue(item?.summary??item?.description),id=text(item?.publicId||item?.id||item?.slug||title);return `<article class="commerce-card ${image?"has-media":"no-media"}">${image?`<div class="commerce-card-media" style="background-image:url('${esc(image)}')"></div>`:""}<div class="commerce-card-copy"><small>${esc(kind)}</small><h3>${esc(title)}</h3>${summary?`<p>${esc(summary)}</p>`:""}<button type="button" data-ti-airport-kind="${esc(kind.toUpperCase())}" data-ti-airport-id="${esc(id)}">Explore →</button></div></article>`}
function tiAirportOverviewHtml(x,overviewSection){
  const ctx=tiAirportContext(x),a=tiAirportResolved(x),commerce=obj(ctx?.commerce),iata=tiAirportIata(a);
  const terminals=tiAirportList(a.terminals),transport=tiAirportList(a.transport),food=tiAirportList(a.foodDrinks),lounges=tiAirportList(a.lounges),hotel=obj(a.airportHotel||a.airportHotels);
  const transfer=arr(commerce.transferOffers)[0];
  const cards=[...arr(commerce.hotels).map(item=>({item,kind:"HOTEL"})),...arr(commerce.tours).map(item=>({item,kind:"EXPERIENCE"}))].slice(0,6);
  const destinations=[...tiAirportList(a.destinationAds).map(item=>({item,kind:"DESTINATION"})),...arr(commerce.destinations).map(item=>({item,kind:"DESTINATION"}))].slice(0,6);
  const practical=[];if(a.distanceToCityCenterKm!==null&&a.distanceToCityCenterKm!==undefined&&a.distanceToCityCenterKm!=="")practical.push(["City center",`${a.distanceToCityCenterKm} km from the airport.`]);if(terminals.length)practical.push(["Terminal planning",`${terminals.length} published terminal ${terminals.length===1?"section":"sections"}.`]);if(transport.length)practical.push(["Ground transport",`${transport.length} documented way${transport.length===1?"":"s"} to continue from the airport.`]);if(lounges.length)practical.push(["Lounges",`${lounges.length} published lounge ${lounges.length===1?"option":"options"}.`]);if(food.length)practical.push(["Food & drink",`${food.length} published dining ${food.length===1?"entry":"entries"}.`]);
  return `<div class="airport-context-grid"><section class="context-module module-terminal"><div class="module-head"><span class="module-sign">T</span><div><small>Airport guide</small><h3>Terminals</h3></div></div><div class="module-body">${tiAirportListRows(terminals,["terminal","name","title"],["notes","description"])}</div></section><section class="context-module module-transport"><div class="module-head"><span class="module-sign">↗</span><div><small>Ground transport</small><h3>From the airport</h3></div></div><div class="module-body">${tiAirportListRows(transport,["mode","name","title"],["notes","description"])}</div></section>${transfer?`<section class="context-module module-transfer"><div class="transfer-ribbon">SKANDI TRANSFER</div><div class="module-head"><span class="module-sign">S</span><div><small>Available with SKANDI</small><h3>${esc(formatTextValue(transfer.title??transfer.name)||"Your transfer")}</h3></div></div><div class="module-body"><p>${esc(formatTextValue(transfer.summary??transfer.description??transfer.destination??transfer.meetingPoint)||"Continue from arrivals with a SKANDI transfer linked to this airport.")}</p><button class="transfer-cta" type="button" data-ti-airport-kind="TRANSFER" data-ti-airport-id="${esc(text(transfer.publicId||transfer.id||transfer.slug||transfer.title))}">View SKANDI Transfer →</button></div></section>`:""}<section class="context-module module-dining"><div class="module-head"><span class="module-sign">⌁</span><div><small>Before the gate</small><h3>Eat &amp; drink</h3></div></div><div class="module-body">${tiAirportListRows(food,["name","title","venue"],["location","notes","description"])}</div></section><section class="context-module module-lounges"><div class="module-head"><span class="module-sign">L</span><div><small>Wait differently</small><h3>Lounges</h3></div></div><div class="module-body">${tiAirportListRows(lounges,["name","title"],["location","access","description"])}</div></section>${Object.keys(hotel).length?`<section class="context-module module-hotel"><div class="module-head"><span class="module-sign">H</span><div><small>Close to the terminal</small><h3>Airport stay</h3></div></div><div class="module-body">${tiAirportListRows([hotel],["hotel","name","title"],["location","description"])}</div></section>`:""}</div>${overviewSection?storySectionHtml(overviewSection):""}${cards.length?`<section class="airport-commerce"><div class="section-head"><div><div class="eyebrow">Continue with SKANDI</div><h2>Turn arrival into the next part of the trip.</h2></div><p>Customer-visible products connected to ${esc(iata)}.</p></div><div class="commerce-grid">${cards.map(({item,kind})=>tiAirportCommerceCard(item,kind)).join("")}</div></section>`:""}${destinations.length?`<section class="airport-destination-edit"><div class="destination-edit-head"><div><span class="destination-edit-code">${esc(iata)}</span><div><div class="eyebrow">From the runway to the destination</div><h2>${esc(formatTextValue(a.city)?`Continue into ${formatTextValue(a.city)}.`:`Continue beyond ${iata}.`)}</h2></div></div></div><div class="destination-edit-grid">${destinations.map(({item})=>tiAirportCommerceCard(item,"DESTINATION")).join("")}</div></section>`:""}${practical.length?`<section class="airport-practical"><div class="section-head"><div><div class="eyebrow">Passenger essentials</div><h2>Useful at ${esc(iata)}.</h2></div></div><div class="practical-grid">${practical.map(([title,copy])=>`<article class="practical-card"><span>${esc(iata)}</span><h3>${esc(title)}</h3><p>${esc(copy)}</p></article>`).join("")}</div></section>`:""}`
}
const TI_AIRLINE_LOGOS=Object.freeze({AS:"https://static.wixstatic.com/shapes/394052_6535b791dd404055903a12f5350d61c3.svg",AA:"https://static.wixstatic.com/shapes/394052_47809f4547c04f6eb7e098c5602ff57c.svg",PG:"https://static.wixstatic.com/shapes/394052_3627db92f99544d8bc42c98e684ce5d4.svg",BA:"https://static.wixstatic.com/shapes/394052_85c56f21c63c42d2b5fba0273ee3b0a6.svg",DL:"https://static.wixstatic.com/shapes/394052_4f692ba92b43482292d87d1c6b7df036.svg",AY:"https://static.wixstatic.com/shapes/394052_97cf9b3a9a884781b3186ededecd7b45.svg",F9:"https://static.wixstatic.com/shapes/394052_cca48f82a42043d79743561a784e92c8.svg",IB:"https://static.wixstatic.com/shapes/394052_3726a2f12dcd44ab8dea7085713902b9.svg",FI:"https://static.wixstatic.com/shapes/394052_e09b3c2f6dfd4ca3a87497e34f538c53.svg",B6:"https://static.wixstatic.com/shapes/394052_d0e052d862be40cba0231eae50b4b5dd.svg",KL:"https://static.wixstatic.com/shapes/394052_0c2eaf7331a147648b444fdb12329073.svg",LH:"https://static.wixstatic.com/shapes/394052_76a1dce4673a429d86b4d816faf88b6d.svg",DY:"https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",D8:"https://static.wixstatic.com/shapes/394052_05f76b5094374d11951f14a93fa1ea88.svg",SK:"https://static.wixstatic.com/shapes/394052_bfbc7fc4f8b74360bf5398ac8d12a280.svg",LX:"https://static.wixstatic.com/shapes/394052_69b2702a5c434d03a9aa0182c430979e.svg",TG:"https://static.wixstatic.com/shapes/394052_c370132e76c64a29befdfd67496234fe.svg",UA:"https://static.wixstatic.com/shapes/394052_6002f849a3574cd4827d4ba1c3d339ef.svg"});
function tiSideEpoch(side,key="scheduled"){
  const raw=text(side?.[key]);
  if(!raw)return NaN;
  const value=new Date(raw).getTime();
  return Number.isFinite(value)?value:NaN
}
function tiProviderClock(value,fallbackRaw=""){
  const raw=text(value);
  if(raw)return raw;
  const source=text(fallbackRaw);
  if(!source)return"—:—";
  const d=new Date(source);
  return Number.isNaN(d.getTime())?source.slice(0,5):new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"UTC"}).format(d)
}
function tiScheduledFlightTime(side){
  return tiProviderClock(side?.scheduledLocal,side?.scheduled)
}
function tiActualFlightTime(side){
  return tiProviderClock(side?.actualLocal,side?.actual)
}
function tiAirportLocalClock(x){
  const zone=text(tiAirportResolved(x)?.timezone)||"UTC";
  try{
    return {
      time:new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:zone}).format(new Date()),
      date:new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"2-digit",month:"short",timeZone:zone}).format(new Date()).toUpperCase()
    }
  }catch(_){
    return {
      time:new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"UTC"}).format(new Date()),
      date:new Intl.DateTimeFormat("en-GB",{weekday:"short",day:"2-digit",month:"short",timeZone:"UTC"}).format(new Date()).toUpperCase()
    }
  }
}
function tiUpdateAirportClock(x){
  const clock=tiAirportLocalClock(x),time=$("tiAirportLocalTime"),date=$("tiAirportLocalDate");
  if(time)time.textContent=clock.time;
  if(date)date.textContent=clock.date
}
function tiAirportDirectoryLabel(side){
  const code=text(side?.iata||side?.icao).toUpperCase();
  const directory=arr(DATA.airports);
  const d=directory.find(a=>text(a.iataCode||a.iata).toUpperCase()===code||text(a.icaoCode||a.icao).toUpperCase()===code);
  const city=text(side?.city||d?.city).replace(/\s+/g," ").trim();
  const name=text(side?.airport||d?.title||d?.name)
    .replace(/\s*\([A-Z0-9]{3,4}\)\s*$/i,"")
    .replace(/\bInternational\b|\bAirport\b/gi,"")
    .replace(/\s+/g," ")
    .trim();
  const cityKey=city.toLowerCase();
  const metroCount=cityKey?directory.filter(a=>text(a?.city).toLowerCase()===cityKey).length:0;
  let place="";
  if(city){
    place=metroCount>1&&code?`${city}/${code}`:city;
  }else if(name){
    place=code?`${name}/${code}`:name;
  }else{
    place=code||"—";
  }
  return {place:place.toUpperCase(),code:""}
}
function tiFlightDisplay(value){
  const raw=text(value).toUpperCase().replace(/\s+/g,"");
  const m=
    raw.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/)||
    raw.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
  return m?`${m[1]} ${m[2]}`:(raw||"—")
}
function tiFlightToken(value){
  return text(value).toUpperCase().replace(/[^A-Z0-9]/g,"")
}
function tiFidsServiceDate(item){
  const side=obj(item?.departure);
  const raw=text(side.scheduled||side.estimated||side.actual);
  if(/^\d{4}-\d{2}-\d{2}/.test(raw))return raw.slice(0,10);
  return ""
}
function tiFidsGroupKey(item){
  const physical=tiFlightToken(item?.operatingFlightIata||item?.flightIata||item?.flightIcao);
  const dep=text(item?.departure?.iata||item?.departure?.airport).toUpperCase();
  const arrv=text(item?.arrival?.iata||item?.arrival?.airport).toUpperCase();
  return [physical,dep,arrv,tiFidsServiceDate(item)].join("|")
}
function tiFidsRichness(item){
  const dep=obj(item?.departure),arrv=obj(item?.arrival);
  return [
    dep.actual,dep.actualLocal,dep.estimated,dep.estimatedLocal,dep.gate,dep.terminal,
    arrv.actual,arrv.actualLocal,arrv.estimated,arrv.estimatedLocal,arrv.gate,arrv.baggage,arrv.terminal,
    item?.operatingAirlineLogoUrl,item?.airlineLogoUrl,item?.live
  ].reduce((score,value)=>score+(value!==undefined&&value!==null&&value!==""?1:0),0)
}
function tiFidsGroupFlights(items){
  const groups=new Map();
  arr(items).forEach(item=>{
    const key=tiFidsGroupKey(item);
    if(!key.replace(/\|/g,""))return;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item)
  });
  return [...groups.values()].map(rows=>{
    const physical=tiFlightToken(rows[0]?.operatingFlightIata||rows[0]?.flightIata||rows[0]?.flightIcao);
    const native=rows.find(row=>tiFlightToken(row?.flightIata)===physical&&!tiFlightToken(row?.operatingFlightIata));
    const representative=native||rows.slice().sort((a,b)=>tiFidsRichness(b)-tiFidsRichness(a))[0]||{};
    const operatingAirlineIata=text(
      rows.map(row=>row?.operatingAirlineIata).find(Boolean)||
      native?.airlineIata||
      representative?.operatingAirlineIata||
      representative?.airlineIata
    ).toUpperCase();
    const operatingLogo=
      rows.map(row=>safeExternal(row?.operatingAirlineLogoUrl)).find(Boolean)||
      safeExternal(rows.find(row=>text(row?.airlineIata).toUpperCase()===operatingAirlineIata)?.airlineLogoUrl)||
      safeExternal(representative?.airlineLogoUrl)||
      "";
    const operatingName=text(
      rows.find(row=>text(row?.airlineIata).toUpperCase()===operatingAirlineIata)?.airlineName||
      (text(representative?.airlineIata).toUpperCase()===operatingAirlineIata?representative?.airlineName:"")||
      operatingAirlineIata
    );
    const codeshareFlightIatas=[...new Set(rows.map(row=>{
      const marketing=tiFlightToken(row?.flightIata);
      return marketing&&marketing!==physical?marketing:""
    }).filter(Boolean))];
    return {
      ...representative,
      displayFlightIata:physical||tiFlightToken(representative?.flightIata||representative?.flightIcao),
      displayAirlineIata:operatingAirlineIata||text(representative?.airlineIata).toUpperCase(),
      displayAirlineLogoUrl:operatingLogo,
      displayAirlineName:operatingName,
      codeshareFlightIatas
    }
  })
}
function tiBelt(value){
  const raw=text(value).toUpperCase().replace(/^BELT\s*/i,"").trim();
  return raw?`BELT ${raw}`:"—"
}
function tiAirportCompleted(item,arrivals){
  const raw=lower(item?.status),side=arrivals?obj(item?.arrival):obj(item?.departure);
  if(raw.includes("cancel")||raw.includes("divert"))return false;
  if(arrivals){
    return Boolean(side.actual||side.actualLocal||raw.includes("land")||raw.includes("arriv"))
  }
  return Boolean(side.actual||side.actualLocal||raw.includes("depart")||raw==="en-route"||raw==="active")
}
function tiAirportFlightIsEarlier(item,arrivals){
  const side=arrivals?obj(item?.arrival):obj(item?.departure),now=Date.now(),raw=lower(item?.status);
  const actual=tiSideEpoch(side,"actual"),scheduled=tiSideEpoch(side,"scheduled");
  if(raw.includes("cancel")||raw.includes("divert")){
    return Number.isFinite(scheduled)?scheduled<now:false
  }
  if(!tiAirportCompleted(item,arrivals))return false;
  if(Number.isFinite(actual))return actual<=now;
  if(Number.isFinite(scheduled))return scheduled<now;
  return true
}
function tiAirportStatus(item,arrivals,meta){
  const raw=lower(item?.status),side=arrivals?obj(item?.arrival):obj(item?.departure),now=Date.now();
  if(raw.includes("cancel"))return["CANCELLED","flap-bad"];
  if(raw.includes("divert"))return["DIVERTED","flap-bad"];
  if(arrivals&&tiAirportCompleted(item,true)){
    const at=tiActualFlightTime(side);
    return[at==="—:—"?"LANDED":`LANDED ${at}`,"flap-ok"]
  }
  if(!arrivals&&tiAirportCompleted(item,false)){
    const at=tiActualFlightTime(side);
    return[at==="—:—"?"DEPARTED":`DEPARTED ${at}`,"flap-ok"]
  }
  const delay=Number(side?.delay||0);
  const estimated=tiProviderClock(side?.estimatedLocal,side?.estimated);
  const scheduled=tiScheduledFlightTime(side);
  if(delay>0||(
    estimated!=="—:—"&&
    scheduled!=="—:—"&&
    estimated!==scheduled&&
    !raw.includes("cancel")
  )){
    return[
      estimated!=="—:—"?`DELAYED ${estimated}`:`DELAYED ${Math.max(1,Math.round(delay))} MIN`,
      "flap-warn"
    ]
  }
  const operationalTs=tiSideEpoch(side,"estimated");
  const scheduledTs=tiSideEpoch(side,"scheduled");
  const ts=Number.isFinite(operationalTs)?operationalTs:scheduledTs;
  if(!arrivals&&Number.isFinite(ts)){
    const airline=text(item?.displayAirlineIata||item?.operatingAirlineIata||item?.airlineIata).toUpperCase();
    const rule=obj(obj(meta?.boardingRules)[airline]||obj(meta?.boardingRules).DEFAULT);
    const minutes=(ts-now)/60000;
    if(minutes<=Number(rule.final_call_window||15)&&minutes>-5)return["FINAL CALL","flap-warn"];
    if(minutes<=Number(rule.boarding_window||40)&&minutes>Number(rule.final_call_window||15))return["BOARDING","flap-warn"]
  }
  return[raw&&raw!=="unknown"?human(raw).toUpperCase():"ON TIME","flap-ok"]
}
function tiTerminal(v){
  const raw=text(v).toUpperCase().replace(/^TERMINAL\s*/i,"").replace(/^T(?=\d)/,"").trim();
  return raw||"—"
}
function tiFidsRowHtml(item,index,arrivals,entry,extraClass=""){
  const side=arrivals?obj(item.arrival):obj(item.departure);
  const place=arrivals?obj(item.departure):obj(item.arrival);
  const airline=text(item.displayAirlineIata||item.operatingAirlineIata||item.airlineIata).toUpperCase();
  const logo=
    safeExternal(item.displayAirlineLogoUrl)||
    safeExternal(item.operatingAirlineLogoUrl)||
    safeExternal(item.airlineLogoUrl)||
    TI_AIRLINE_LOGOS[airline]||
    "";
  const carrier=text(obj(entry.meta?.boardingRules)[airline]?.name||item.displayAirlineName||item.airlineName||airline||"Airline");
  const flight=tiFlightDisplay(item.displayFlightIata||item.operatingFlightIata||item.flightIata||item.flightIcao);
  const codeshares=arr(item.codeshareFlightIatas).map(tiFlightToken).filter(Boolean);
  const codeshareFirst=codeshares[0]?tiFlightDisplay(codeshares[0]):"—";
  const codeshareData=codeshares.join("|");
  const dest=tiAirportDirectoryLabel(place);
  const status=tiAirportStatus(item,arrivals,entry.meta);
  const facility=arrivals?tiBelt(item.arrival?.baggage):(text(side?.gate).toUpperCase()||"—");
  return `<div class="fids-row fids-layout ${esc(extraClass)}" role="row" style="--row:${index}">
    <div class="fids-cell cell-airline" data-label="Logo" role="cell"><div class="fids-carrier" title="${esc(carrier)}"><span class="fids-tail ${logo?"":"fallback"}" data-code="${esc(airline||"--")}">${logo?`<img src="${esc(logo)}" alt="${esc(carrier)}" decoding="async">`:`<span class="fids-logo-fallback">${esc(airline||"--")}</span>`}</span><span class="fids-carrier-name">${esc(carrier)}</span></div></div>
    <div class="fids-cell cell-flight" data-label="Flight No" role="cell"><div class="fids-flight"><strong>${esc(flight)}</strong></div></div>
    <div class="fids-cell cell-codeshare" data-label="Codeshare" role="cell"><span class="fids-codeshare" data-ti-codeshare data-codeshares="${esc(codeshareData)}" data-codeshare-index="0" aria-label="${esc(codeshares.length?`Codeshares ${codeshares.map(tiFlightDisplay).join(", ")}`:"No codeshare")}"><span data-ti-codeshare-value>${esc(codeshareFirst)}</span>${codeshares.length>1?`<span class="fids-codeshare-rotate" aria-hidden="true">↻</span>`:""}</span></div>
    <div class="fids-cell cell-time" data-label="Time" role="cell"><div class="fids-time"><strong class="fids-time-main">${esc(tiScheduledFlightTime(side))}</strong></div></div>
    <div class="fids-cell cell-place" data-label="${arrivals?"From":"To"}" role="cell"><div class="fids-destination"><strong>${esc(dest.place)}</strong></div></div>
    <div class="fids-cell cell-terminal" data-label="Terminal" role="cell"><span class="fids-terminal">${esc(tiTerminal(side.terminal))}</span></div>
    <div class="fids-cell cell-gate" data-label="${arrivals?"Belt":"Gate"}" role="cell"><span class="fids-gate ${arrivals?"is-belt":""}">${esc(facility)}</span></div>
    <div class="fids-cell cell-remarks" data-label="Remarks" role="cell"><span class="fids-status ${status[1]}">${esc(status[0])}</span></div>
  </div>`
}
function tiAdvanceCodeshareTicker(){
  document.querySelectorAll("#tiAirportFlightRows [data-ti-codeshare]").forEach(node=>{
    const list=text(node.dataset.codeshares).split("|").map(tiFlightToken).filter(Boolean);
    const value=node.querySelector("[data-ti-codeshare-value]");
    if(!value||list.length<2)return;
    const current=Number(node.dataset.codeshareIndex||0);
    const next=(current+1)%list.length;
    node.dataset.codeshareIndex=String(next);
    node.classList.add("is-changing");
    window.setTimeout(()=>{
      value.textContent=tiFlightDisplay(list[next]);
      node.classList.remove("is-changing")
    },160)
  })
}
function tiRenderAirportFlights(){
  const x=STATE.activeDetail;if(!x||x._library!=="airports")return;
  const iata=tiAirportIata(x),type=STATE.activeAirportBoardType||"departures",key=tiAirportCacheKey(iata,type),entry=STATE.airportFlights.get(key),host=$("tiAirportFlightRows");
  if(!host)return;
  const arrivals=type==="arrivals";
  $("tiAirportScreenCode")&&( $("tiAirportScreenCode").textContent=iata );
  $("tiAirportPlaceHeader")&&( $("tiAirportPlaceHeader").textContent=arrivals?"From":"To" );
  $("tiAirportFacilityHeader")&&( $("tiAirportFacilityHeader").textContent=arrivals?"Belt":"Gate" );
  tiUpdateAirportClock(x);
  if(!entry){
    host.innerHTML=`<div class="board-message"><span class="board-message-title">FLIGHT INFORMATION</span><span class="board-message-note">Open this tab to load ${esc(type)} for ${esc(iata)}.</span></div>`;
    return
  }
  if(entry.error){
    host.innerHTML=`<div class="board-message"><span class="board-message-title">BOARD UNAVAILABLE</span><span class="board-message-note">${esc(entry.error)}</span><button class="ti-airport-board-retry" type="button">Try again</button></div>`;
    host.querySelector("button")?.addEventListener("click",()=>tiAirportRequestFlights(x,type,true));
    return
  }
  const allItems=tiFidsGroupFlights(arr(entry.items)).slice().sort((a,b)=>{
    const sa=tiSideEpoch(arrivals?a?.arrival:a?.departure,"scheduled"),sb=tiSideEpoch(arrivals?b?.arrival:b?.departure,"scheduled");
    if(Number.isFinite(sa)&&Number.isFinite(sb))return sa-sb;
    if(Number.isFinite(sa))return-1;
    if(Number.isFinite(sb))return 1;
    return text(a?.displayFlightIata||a?.flightIata||a?.flightIcao).localeCompare(text(b?.displayFlightIata||b?.flightIata||b?.flightIcao))
  });
  const earlier=allItems.filter(item=>tiAirportFlightIsEarlier(item,arrivals));
  const current=allItems.filter(item=>!tiAirportFlightIsEarlier(item,arrivals));
  const earlierButton=$("tiAirportEarlierFlights");
  if(earlierButton){
    earlierButton.hidden=earlier.length===0;
    earlierButton.textContent=STATE.airportShowEarlier?`Hide earlier flights`:`See earlier flights${earlier.length?` (${earlier.length})`:""}`
  }
  const earlierRows=STATE.airportShowEarlier?earlier.slice().sort((a,b)=>{
    const sa=tiSideEpoch(arrivals?a?.arrival:a?.departure,"scheduled"),sb=tiSideEpoch(arrivals?b?.arrival:b?.departure,"scheduled");
    return (Number.isFinite(sb)?sb:0)-(Number.isFinite(sa)?sa:0)
  }).slice(0,24):[];
  if(!current.length&&!earlierRows.length){
    host.innerHTML=`<div class="board-message"><span class="board-message-title">NO CURRENT FLIGHTS</span><span class="board-message-note">${earlier.length?`Completed ${esc(type)} are available under See earlier flights.`:`No ${esc(type)} were returned for ${esc(iata)}.`}</span></div>`
  }else{
    let markup="";
    if(earlierRows.length){
      markup+=`<div class="fids-group-divider" role="row"><span>Earlier flights</span><small>Completed ${esc(type)}</small></div>`;
      markup+=earlierRows.map((item,index)=>tiFidsRowHtml(item,index,arrivals,entry,"is-earlier")).join("")
    }
    if(current.length){
      if(earlierRows.length)markup+=`<div class="fids-group-divider is-current" role="row"><span>Current flights</span><small>Now and upcoming</small></div>`;
      markup+=current.map((item,index)=>tiFidsRowHtml(item,index+earlierRows.length,arrivals,entry)).join("")
    }
    host.innerHTML=markup
  }
  host.querySelectorAll(".fids-tail img").forEach(img=>img.addEventListener("error",()=>{
    const tile=img.parentElement;if(!tile)return;
    tile.classList.add("fallback");
    tile.innerHTML=`<span class="fids-logo-fallback">${esc(tile.dataset.code||"--")}</span>`
  },{once:true}));
  const meta=$("tiAirportBoardMeta");
  if(meta){
    const count=current.length;
    meta.textContent=entry.meta?.note||`${count} current ${type}${earlier.length?` · ${earlier.length} earlier`:""}. Time shows the scheduled ${arrivals?"arrival":"departure"}; completion time appears in Remarks.`
  }
}
function tiAirportFlightPanelHtml(x){
  const iata=tiAirportIata(x),type=STATE.activeAirportBoardType||"departures",arrivals=type==="arrivals",clock=tiAirportLocalClock(x);
  return `<section class="ti-airport-flight-panel ${arrivals?"is-arrivals":"is-departures"}"><div class="ti-airport-flight-heading"><div><div class="eyebrow">Flight information</div><h2>${esc(iata)} ${arrivals?"arrivals":"departures"}</h2><p>Current and upcoming flights from the airport clock. Completed flights are available under See earlier flights.</p></div><div class="airport-board-toggle" role="group" aria-label="Arrivals or departures"><button type="button" class="airport-toggle ${!arrivals?"active":""}" data-ti-board-type="departures">Departures</button><button type="button" class="airport-toggle ${arrivals?"active":""}" data-ti-board-type="arrivals">Arrivals</button></div></div><div class="terminal-bay"><div class="flight-board-shell"><div class="board-screen" role="table" aria-label="${esc(iata)} passenger flight information display"><div class="board-airport-bar"><div><small>AIRPORT</small><strong id="tiAirportScreenCode">${esc(iata)}</strong></div><div><small>PASSENGER FLIGHT INFORMATION</small><strong>${arrivals?"ARRIVALS":"DEPARTURES"}</strong></div><div class="board-clock"><small id="tiAirportLocalDate">${esc(clock.date)}</small><strong id="tiAirportLocalTime">${esc(clock.time)}</strong></div></div><div class="board-columns fids-layout" role="row"><div role="columnheader">Logo</div><div role="columnheader">Flight No</div><div role="columnheader">Codeshare</div><div role="columnheader">Time</div><div role="columnheader" id="tiAirportPlaceHeader">${arrivals?"From":"To"}</div><div role="columnheader">Terminal</div><div role="columnheader" id="tiAirportFacilityHeader">${arrivals?"Belt":"Gate"}</div><div role="columnheader">Remarks</div></div><div class="board-scroll"><div class="flip-body" id="tiAirportFlightRows" role="rowgroup"><div class="board-message"><span class="board-message-title">FLIGHT INFORMATION</span><span class="board-message-note">Loading ${esc(type)} for ${esc(iata)}.</span></div></div></div></div><div class="board-footer"><span>Passenger flight information</span><button type="button" class="fids-earlier-control" id="tiAirportEarlierFlights" data-ti-earlier-flights hidden>See earlier flights</button><span id="tiAirportBoardMeta">Scheduled times remain fixed; operational times appear in Remarks.</span></div></div></div></section>`
}
function tiActivateAirportTab(id,x,scroll=true){
  const root=$("tiDetailMount"),button=root?.querySelector(`[data-airport-tab="${CSS.escape(id)}"]`);if(!root||!button)return;STATE.activeAirportTab=id;
  root.querySelectorAll("[data-airport-tab]").forEach(tab=>{const active=tab===button;tab.setAttribute("aria-selected",active?"true":"false");tab.setAttribute("tabindex",active?"0":"-1")});root.querySelectorAll("[data-airport-panel]").forEach(panel=>panel.hidden=panel.dataset.airportPanel!==id);
  if(id==="flight-info"){tiAirportRequestFlights(x,STATE.activeAirportBoardType||"departures");requestAnimationFrame(tiRenderAirportFlights)}if(scroll)root.querySelector(".ti-section-nav-wrap")?.scrollIntoView({behavior:movement(),block:"start"})
}
function tiBindAirportDetail(x){
  const root=$("tiDetailMount");if(!root)return;root.querySelectorAll("[data-airport-tab]").forEach(btn=>btn.addEventListener("click",()=>tiActivateAirportTab(btn.dataset.airportTab,x,true)));
  root.querySelectorAll("[data-ti-board-type]").forEach(btn=>btn.addEventListener("click",()=>{STATE.activeAirportBoardType=btn.dataset.tiBoardType==="arrivals"?"arrivals":"departures";STATE.airportShowEarlier=false;renderAirportDetail(x);tiActivateAirportTab("flight-info",x,false)}));
  root.querySelector("[data-ti-earlier-flights]")?.addEventListener("click",()=>{STATE.airportShowEarlier=!STATE.airportShowEarlier;tiRenderAirportFlights()});
  root.querySelectorAll("[data-ti-airport-kind]").forEach(btn=>btn.addEventListener("click",()=>{const kind=btn.dataset.tiAirportKind,id=btn.dataset.tiAirportId,ctx=tiAirportContext(x),all=[...arr(ctx?.commerce?.transferOffers),...arr(ctx?.commerce?.hotels),...arr(ctx?.commerce?.tours),...arr(ctx?.commerce?.destinations),...tiAirportList(ctx?.airport?.destinationAds)];const item=all.find(i=>text(i?.publicId||i?.id||i?.slug||i?.title||i?.name)===id)||{};post("TRAVEL_INFO_AIRPORT_ACTION",{kind,item,airportIata:tiAirportIata(x)})}));
}
function renderAirportDetail(x){
  tiAirportRequestContext(x);const sections=airportSections(x),overview=sections.find(s=>s.id==="overview"),other=sections.filter(s=>s.id!=="overview");const tabs=[{id:"overview",label:"Overview"},...other.map(s=>({id:s.id,label:s.title})),{id:"flight-info",label:"Flight Info"}];if(!tabs.some(t=>t.id===STATE.activeAirportTab))STATE.activeAirportTab="overview";
  $("tiDetailMount").innerHTML=`<div class="ti-airport-experience">${tiAirportHeaderHtml(x)}<div class="ti-section-nav-wrap"><nav class="ti-section-nav" data-mode="airport-tabs" role="tablist" aria-label="${esc(itemTitle(x))} airport information">${tabs.map(tab=>`<button id="tiAirportTab-${esc(tab.id)}" class="ti-section-link" type="button" role="tab" data-airport-tab="${esc(tab.id)}" aria-selected="${tab.id===STATE.activeAirportTab?"true":"false"}" tabindex="${tab.id===STATE.activeAirportTab?"0":"-1"}">${esc(tab.label)}</button>`).join("")}</nav></div><div class="ti-airport-tab-panels"><div class="ti-tab-panel" data-airport-panel="overview" role="tabpanel" ${STATE.activeAirportTab==="overview"?"":"hidden"}>${tiAirportOverviewHtml(x,overview)}</div>${other.map(sec=>`<div class="ti-tab-panel" data-airport-panel="${esc(sec.id)}" role="tabpanel" ${STATE.activeAirportTab===sec.id?"":"hidden"}>${storySectionHtml(sec)}</div>`).join("")}<div class="ti-tab-panel" data-airport-panel="flight-info" role="tabpanel" ${STATE.activeAirportTab==="flight-info"?"":"hidden"}>${tiAirportFlightPanelHtml(x)}</div></div></div>`;
  tiBindAirportDetail(x);if(STATE.activeAirportTab==="flight-info"){tiAirportRequestFlights(x,STATE.activeAirportBoardType||"departures");requestAnimationFrame(tiRenderAirportFlights)}
}


function renderDetail(x){
  if((x?._library||"")==="airports"){renderAirportDetail(x);return;}
  const kind=x._library||"",isAirline=kind==="airlines",isAirport=kind==="airports",sections=isAirline?airlineSections(x):isAirport?airportSections(x):genericSections(x);
  const image=displayImageUrl(x),logo=isAirline?safeExternal(text(x.logo||x.logoIcon||"")):"",code=itemCode(x),facts=detailFacts(x),website=safeExternal(x.website),contactUrl=safeExternal(x.contactUrl),loyaltyUrl=safeExternal(x.loyaltyProgramUrl),internalPath=[x.path,x.actionTarget,x.pageUrl].map(text).find(safeInternal)||"",meta=[x.city,x.country,x.alliance,x.loyaltyProgram].map(formatTextValue).filter(Boolean);
  const aircraftSlot=isAirline?`<section id="tiSec-aircraft" class="ti-story-section" data-detail-section="aircraft"><div class="ti-story-eyebrow">Onboard experience</div><h2>Aircraft & cabin explorer</h2><p>Explore the published aircraft, cabin views and walkthroughs available for this airline. Live seat availability is shown when you book.</p><div id="onboardReactRoot" class="ti-aircraft-host"><div class="ti-aircraft-skeleton"><div class="ti-skeleton-lines"><i></i><i></i><i></i></div></div></div></section>`:"";
  const airlineTabs=isAirline?airlineTabDefinitions(sections):[];
  const activeAirlineTab=isAirline&&(airlineTabs.some(tab=>tab.id===STATE.activeAirlineTab)?STATE.activeAirlineTab:airlineTabs[0]?.id||"overview");
  if(isAirline)STATE.activeAirlineTab=activeAirlineTab;
  const nav=isAirline?airlineTabs:sections.map(section=>({id:section.id,label:section.title}));
  $("tiDetailMount").innerHTML=`
    <article class="ti-profile-hero">
      <div class="ti-profile-copy">
        ${logo?`<div class="ti-profile-logo"><img src="${esc(logo)}" alt="${esc(itemTitle(x))} logo"></div>`:""}
        <div class="ti-kicker">${esc(x._label||libraryLabel(kind))}</div>
        ${isAirport&&code?`<div class="ti-profile-code">${esc(code)}</div>`:""}
        <h1>${esc(itemTitle(x))}</h1>
        <p>${esc(itemSummary(x)||"Published travel information for your journey.")}</p>
        <div class="ti-profile-meta">${[code?`${isAirport?"Airport":"Code"} ${code}`:"",...meta].filter(Boolean).map(m=>`<span>${esc(m)}</span>`).join("")}</div>
      </div>
      <div class="ti-profile-image">${image?`<img src="${esc(image)}" alt="${esc(itemTitle(x))}" referrerpolicy="no-referrer">`:`<div class="ti-profile-fallback"><strong>${esc((code||itemTitle(x).slice(0,3)).toUpperCase())}</strong></div>`}</div>
    </article>
    ${nav.length?isAirline?`<div class="ti-section-nav-wrap"><nav class="ti-section-nav" data-mode="airline-tabs" role="tablist" aria-label="${esc(itemTitle(x))} information categories">${nav.map(tab=>`<button id="tiAirlineTab-${esc(tab.id)}" class="ti-section-link" type="button" role="tab" data-airline-tab="${esc(tab.id)}" aria-controls="tiAirlinePanel-${esc(tab.id)}" aria-selected="${tab.id===activeAirlineTab?"true":"false"}" tabindex="${tab.id===activeAirlineTab?"0":"-1"}">${esc(tab.label)}</button>`).join("")}</nav></div>`:`<div class="ti-section-nav-wrap"><nav class="ti-section-nav" aria-label="${esc(itemTitle(x))} sections">${nav.map((item,index)=>`<button class="ti-section-link" type="button" data-section-link="${esc(item.id)}" aria-current="${index===0?"true":"false"}">${esc(item.label)}</button>`).join("")}</nav></div>`:""}
    <div class="ti-detail-body">
      <div class="ti-story-stack">${isAirline?airlinePanelsHtml(airlineTabs,sections,aircraftSlot,activeAirlineTab):sections.map(storySectionHtml).join("")}</div>
      <aside class="ti-detail-aside">
        ${facts.length?`<section class="ti-aside-card"><h3>At a glance</h3><div class="ti-key-list">${facts.map(([key,value])=>`<div class="ti-key-row"><b>${esc(key)}</b><span>${esc(value)}</span></div>`).join("")}</div>${isAirport?`<div id="tiWeatherInline" class="ti-weather-inline"><strong id="tiWeatherValue"></strong><span id="tiWeatherDescription"></span></div>`:""}</section>`:""}
        <section class="ti-aside-card"><h3>Continue your journey</h3><p>Use the published guide here, then move into the relevant SKANDI service when you are ready.</p><div class="ti-aside-actions">${internalPath?`<button class="ti-btn ti-btn-light" type="button" data-detail-path="${esc(internalPath)}">Open full guide ${icon("arrow")}</button>`:""}${website?`<a class="ti-btn ti-btn-light" href="${esc(website)}" target="_blank" rel="noopener noreferrer">Official website ${icon("external")}</a>`:""}${contactUrl&&contactUrl!==website?`<a class="ti-btn ti-btn-light" href="${esc(contactUrl)}" target="_blank" rel="noopener noreferrer">Contact information ${icon("external")}</a>`:""}${loyaltyUrl?`<a class="ti-btn ti-btn-light" href="${esc(loyaltyUrl)}" target="_blank" rel="noopener noreferrer">Loyalty program ${icon("external")}</a>`:""}${isAirport||isAirline?`<button class="ti-btn ti-btn-light" type="button" data-detail-action="baggage">Baggage allowance ${icon("bag")}</button>`:""}<button class="ti-btn ti-btn-light" type="button" data-detail-action="assistance">Special assistance ${icon("help")}</button><button class="ti-btn ti-btn-light" type="button" data-detail-action="alexandra">Ask Alexandra ${icon("spark")}</button><button class="ti-btn ti-btn-primary" type="button" data-detail-action="support">Contact support ${icon("message")}</button></div></section>
      </aside>
    </div>`;
  bindDetailInteractions(x,nav);
  if(isAirline)activateAirlineTab(activeAirlineTab,x,false);
}
function bindDetailInteractions(x,nav){
  const root=$("tiDetailMount");if(!root)return;
  root.querySelectorAll("[data-airline-tab]").forEach(btn=>{
    btn.addEventListener("click",()=>activateAirlineTab(btn.dataset.airlineTab,x,true));
    btn.addEventListener("keydown",event=>{if(event.key!=="ArrowRight"&&event.key!=="ArrowLeft"&&event.key!=="Home"&&event.key!=="End")return;const tabs=[...root.querySelectorAll("[data-airline-tab]")];if(!tabs.length)return;event.preventDefault();const index=tabs.indexOf(btn);const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;tabs[next].focus();activateAirlineTab(tabs[next].dataset.airlineTab,x,false)})
  });
  root.querySelectorAll("[data-section-link]").forEach(btn=>btn.addEventListener("click",()=>{root.querySelector(`#tiSec-${CSS.escape(btn.dataset.sectionLink)}`)?.scrollIntoView({behavior:movement(),block:"start"});root.querySelectorAll("[data-section-link]").forEach(item=>item.setAttribute("aria-current",item===btn?"true":"false"))}));
  root.querySelectorAll("[data-detail-action]").forEach(btn=>btn.addEventListener("click",()=>{const action=btn.dataset.detailAction;if(action==="alexandra")post("TRAVEL_INFO_OPEN_ALEXANDRA",{context:{title:itemTitle(x),library:x._library||""}});else openAction(action)}));
  root.querySelectorAll("[data-detail-path]").forEach(btn=>btn.addEventListener("click",()=>{if(safeInternal(btn.dataset.detailPath))post("TRAVEL_INFO_NAVIGATE",{path:btn.dataset.detailPath})}))
}

function openOverlay(mode,title,subtitle,bodyHtml,focusSelector=""){STATE.overlayMode=mode;STATE.overlayReturnFocus=document.activeElement;$("tiSheetKicker").textContent="Travel Info";$("tiSheetTitle").textContent=title;$("tiSheetSubtitle").textContent=subtitle||"";$("tiSheetBody").innerHTML=bodyHtml;hydrateStaticIcons($("tiSheetBody"));$("tiOverlay").dataset.open="true";$("tiOverlay").setAttribute("aria-hidden","false");document.documentElement.classList.add("ti-lock");bindOverlay(mode);requestAnimationFrame(()=>{const target=focusSelector?$("tiSheetBody").querySelector(focusSelector):$("tiSheetBody").querySelector("input,select,textarea,button");target?.focus()})}
function closeOverlay(){$("tiOverlay").dataset.open="false";$("tiOverlay").setAttribute("aria-hidden","true");document.documentElement.classList.remove("ti-lock");const target=STATE.overlayReturnFocus;if(target&&target.isConnected)target.focus({preventScroll:true});STATE.overlayMode=""}
function requirementsPanelHtml(){return`<div class="ti-form-grid"><div class="ti-field"><label for="tiPassportCountry">Passport nationality</label><input id="tiPassportCountry" autocomplete="country-name" placeholder="Country"></div><div class="ti-field"><label for="tiFromCountry">From</label><input id="tiFromCountry" autocomplete="off" placeholder="Country"></div><div class="ti-field"><label for="tiTransitCountry">Transit</label><input id="tiTransitCountry" autocomplete="off" placeholder="Optional"></div><div class="ti-field"><label for="tiToCountry">To</label><input id="tiToCountry" autocomplete="off" placeholder="Country"></div></div><div class="ti-sheet-actions"><button id="tiRequirementSubmit" class="ti-btn ti-btn-primary" type="button">Check requirements ${icon("arrow")}</button></div><div id="tiRequirementResult" class="ti-message-box" aria-live="polite">Enter your passport nationality and destination to check the current travel-requirements information. Always verify final entry rules with official authorities.</div><div class="ti-sheet-actions"><button id="tiPassportGuide" class="ti-btn ti-btn-light" type="button">Passport & visa guide ${icon("arrow")}</button></div>`}
function supportPanelHtml(){return`<div class="ti-form-grid"><div class="ti-field"><label for="tiSupportName">Name</label><input id="tiSupportName" autocomplete="name"></div><div class="ti-field"><label for="tiSupportEmail">Email</label><input id="tiSupportEmail" type="email" autocomplete="email"></div><div class="ti-field"><label for="tiSupportRef">Booking reference</label><input id="tiSupportRef" autocomplete="off"></div><div class="ti-field"><label for="tiSupportCategory">Category</label><select id="tiSupportCategory"><option>General</option><option>Before travel</option><option>Baggage</option><option>Airport</option><option>Airline</option><option>Hotel</option><option>Transfer</option><option>Tour / Activity</option><option>Ticket / Voucher</option><option>Booking</option></select></div><div class="ti-field ti-full"><label for="tiSupportMessage">Message</label><textarea id="tiSupportMessage"></textarea></div></div><div class="ti-sheet-actions"><button id="tiSupportSend" class="ti-btn ti-btn-primary" type="button">Send request ${icon("message")}</button></div><div id="tiSupportResult" class="ti-message-box" hidden aria-live="polite"></div>`}
function openAction(action){
  if(action==="baggage")post("TRAVEL_INFO_OPEN_BAGGAGE",{});
  else if(action==="assistance")post("TRAVEL_INFO_NAVIGATE",{path:"/travel-info/special-assistance"});
  else if(action==="requirements")openOverlay("requirements","Travel requirements","Check passport and entry guidance before departure.",requirementsPanelHtml(),"#tiPassportCountry");
  else if(action==="support")openOverlay("support","Contact Travel Support","Send an itinerary or travel-information question to SKANDI.",supportPanelHtml(),"#tiSupportName");
  else if(action==="airlines"||action==="airports")setLibrary(action,true);
  else if(action==="alexandra")post("TRAVEL_INFO_OPEN_ALEXANDRA",STATE.activeDetail?{context:{title:itemTitle(STATE.activeDetail),library:STATE.activeDetail._library||""}}:{});
}
function bindOverlay(mode){
  if(mode==="requirements"){$("tiRequirementSubmit")?.addEventListener("click",submitRequirements);$("tiPassportGuide")?.addEventListener("click",()=>post("TRAVEL_INFO_OPEN_PASSPORT_VISA",{}))}
  if(mode==="support")$("tiSupportSend")?.addEventListener("click",submitSupport)
}
function submitRequirements(){
  if(STATE.requirementsPending)return;const nationality=text($("tiPassportCountry")?.value),origin=text($("tiFromCountry")?.value),transit=text($("tiTransitCountry")?.value),destination=text($("tiToCountry")?.value),out=$("tiRequirementResult"),btn=$("tiRequirementSubmit");
  if(!nationality||!destination){out.dataset.tone="error";out.textContent="Enter at least passport nationality and destination.";return}
  STATE.requirementsPending=true;btn.disabled=true;out.dataset.tone="";out.textContent="Checking current travel requirements…";
  post("TRAVEL_INFO_REQUIREMENTS_SEARCH",{nationality,origin,transit,destination,documentType:"PASSPORT",language:"EN"})
}
function renderRequirementResult(payload){
  const host=$("tiRequirementResult");if(!host)return;const p=obj(payload),fields=Array.isArray(p.fields)?p.fields:Object.entries(obj(p.fields)).map(([key,value])=>({key,label:human(key),value})),guidance=arr(p.guidance),notices=arr(p.notices);const chunks=[];
  if(formatTextValue(p.summary))chunks.push(`<div class="ti-requirement-group"><h4>Travel requirements</h4><p>${esc(formatTextValue(p.summary))}</p></div>`);
  if(fields.length)chunks.push(`<div class="ti-requirement-group"><h4>Entry information</h4>${fields.map(f=>`<div class="ti-requirement-field"><b>${esc(f.label||human(f.key||"Requirement"))}</b><span>${esc(formatTextValue(f.value)||text(f.value))}</span></div>`).join("")}</div>`);
  guidance.forEach(g=>chunks.push(`<div class="ti-requirement-group"><h4>${esc(formatTextValue(g.title??g.country??g.category)||"Guidance")}</h4><p>${esc(formatTextValue(g.body??g.description??g.summary))}</p></div>`));
  if(notices.length)chunks.push(`<div class="ti-requirement-group"><h4>Important information</h4>${notices.map(n=>`<p style="margin-bottom:7px">${esc(formatTextValue(typeof n==="string"?n:(n.message??n.title??n.body)))}</p>`).join("")}</div>`);
  chunks.push(`<div class="ti-requirement-group"><h4>Before you travel</h4><p>Entry and transit rules can change. Confirm the final requirements with the relevant official authorities before departure.</p></div>`);
  host.dataset.tone="";host.innerHTML=chunks.join("")
}
function submitSupport(){
  if(STATE.supportPending)return;const name=text($("tiSupportName")?.value),email=text($("tiSupportEmail")?.value),message=text($("tiSupportMessage")?.value),out=$("tiSupportResult"),btn=$("tiSupportSend");out.hidden=false;
  if(!name||!email||!message){out.dataset.tone="error";out.textContent="Enter your name, email and message before sending.";return}
  STATE.supportPending=true;btn.disabled=true;out.dataset.tone="";out.textContent="Sending your request…";post("TRAVEL_SUPPORT_REQUEST",{name,email,bookingReference:text($("tiSupportRef")?.value),category:text($("tiSupportCategory")?.value),message})
}

function requestAircraft(x){
  const key=text(x.id||x.iataCode||x.code);if(STATE.aircraftBundles.has(key)){renderFleet(STATE.aircraftBundles.get(key));return}if(STATE.aircraftPending.has(key))return;STATE.aircraftPending.add(key);STATE.lastAircraftRequestKey=key;post("TRAVEL_INFO_REQUEST_AIRCRAFT",{airlineId:x.id,airlineCode:x.iataCode})
}
function renderFleetFallback(bundle,host){
  const aircraft=arr(bundle.aircraft),cabins=arr(bundle.cabins);if(!aircraft.length){host.innerHTML=`<div class="ti-fleet-fallback"><h3>Aircraft information</h3><p>No published aircraft information is currently available for this airline.</p></div>`;return}
  host.innerHTML=`<div class="ti-fleet-fallback"><h3>Aircraft & cabin information</h3><p>The interactive cabin explorer is temporarily unavailable, but the published aircraft information is still available below.</p><div class="ti-fallback-aircraft-list">${aircraft.map(a=>{const id=text(a.id),cs=cabins.filter(c=>text(c.aircraft_id||c.aircraftId)===id);return`<article class="ti-fallback-aircraft"><strong>${esc(a.display_title||a.displayTitle||a.aircraft_name||a.aircraftName||a.aircraft_code||a.aircraftCode||"Aircraft")}</strong><span>${esc([a.aircraft_code||a.aircraftCode,a.manufacturer,a.family,a.total_seats||a.totalSeats?`${a.total_seats||a.totalSeats} seats`:""].filter(Boolean).join(" · "))}</span>${cs.length?`<div class="ti-fallback-cabins">${cs.map(c=>`<i>${esc(c.cabin_name||c.cabinName||c.cabin_code||c.cabinCode||"Cabin")}</i>`).join("")}</div>`:""}</article>`}).join("")}</div></div>`
}
function renderFleet(bundle){
  const host=$("onboardReactRoot");if(!host)return;window.__SKANDI_ONBOARD_PENDING__={elementId:host.id,bundle:bundle||{},airline:STATE.activeDetail||{}};
  if(window.SKANDIOnboardReact?.mount){window.SKANDIOnboardReact.mount(host,bundle||{},STATE.activeDetail||{});return}
  host.innerHTML=`<div class="ti-aircraft-skeleton"><div class="ti-skeleton-lines"><i></i><i></i><i></i></div></div>`;
  setTimeout(()=>{if(host.isConnected&&!window.SKANDIOnboardReact?.mount)renderFleetFallback(bundle||{},host)},5000)
}
window.addEventListener("SKANDI_ONBOARD_REACT_READY",()=>{const p=window.__SKANDI_ONBOARD_PENDING__;if(!p)return;const host=$(p.elementId||"onboardReactRoot");if(host&&window.SKANDIOnboardReact?.mount)window.SKANDIOnboardReact.mount(host,p.bundle,p.airline)});

function weatherKey(x){return text(x.id||x.code||x.iata||itemTitle(x))}
function requestWeather(x){const key=weatherKey(x);if(STATE.weatherCache.has(key)){renderWeatherForDetail(STATE.weatherCache.get(key));return}if(STATE.weatherPending.has(key))return;STATE.weatherPending.add(key);post("TRAVEL_INFO_WEATHER_REQUEST",{locations:[{id:x.id||x.code||x.iata,title:itemTitle(x),latitude:Number(x.latitude),longitude:Number(x.longitude)}]})}
function renderWeatherForDetail(w){
  const host=$("tiWeatherInline");if(!host)return;if(!w||w.ok!==true){host.dataset.visible="false";return}const temp=num(w.tempC);$("tiWeatherValue").textContent=temp!==null?`${Math.round(temp)}°C`:text(w.temperature||"Current weather");$("tiWeatherDescription").textContent=formatTextValue(w.description??w.condition);host.dataset.visible="true"
}

function renderAll(){buildSearchIndex();renderNetworkMeta();renderAtlasCodes();renderJourney();renderFeaturedHelp();renderGateways();renderFilters();renderDirectory();hydrateStaticIcons()}
function findUpdatedDetail(current){
  if(!current)return null;const lib=current._library;if(lib==="faq")return arr(DATA.helpCenter?.topics).map(x=>normalizeContentItem(x,"faq")).find(x=>text(x.id||x.topicId)===text(current.id||current.topicId))||null;if(lib==="articles")return arr(DATA.articles).map(x=>normalizeContentItem(x,"articles")).find(x=>text(x.id||x.slug)===text(current.id||current.slug))||null;return arr(DATA[lib]).map(x=>normalizeContentItem(x,lib)).find(x=>text(x.id||x.code||x.iataCode)===text(current.id||current.code||current.iataCode))||null
}
function loadData(payload){
  clearBootstrapWatchdog();DATA={...DATA,...obj(payload),helpCenter:{...DATA.helpCenter,...obj(payload?.helpCenter)}};STATE.dataState="ready";setStatus("");renderAll();
  if(STATE.activeDetail){const updated=findUpdatedDetail(STATE.activeDetail);if(updated){STATE.activeDetail=updated;renderDetail(updated)}else closeDetail()}
}
function retryData(){STATE.dataState="loading";setStatus("Refreshing Travel Info…");armBootstrapWatchdog();post("TRAVEL_INFO_REFRESH",{settings:{language:"EN"}})}

function parseMessage(value){if(typeof value==="string"){try{return JSON.parse(value)}catch(_){return null}}return value&&typeof value==="object"?value:null}
window.addEventListener("message",event=>{
  const m=parseMessage(event.data);if(!m||m.source!==PARENT)return;const p=obj(m.payload);
  switch(m.type){
    case "TRAVEL_INFO_HOST_READY":STATE.dataState="loading";armBootstrapWatchdog();post("TRAVEL_INFO_READY",{settings:{language:"EN"},protocolVersion:VERSION});break;
    case "TRAVEL_INFO_PROGRESS":STATE.dataState="loading";setStatus(p.message||"Loading SKANDI Travel Info…");break;
    case "TRAVEL_INFO_DATA":loadData(p);break;
    case "TRAVEL_INFO_AIRCRAFT_DATA":{
      const first=arr(p.aircraft)[0];const responseKeys=[text(first?.airlineId),text(first?.airlineCode),text(STATE.lastAircraftRequestKey)].filter(Boolean);responseKeys.forEach(key=>{STATE.aircraftPending.delete(key);STATE.aircraftBundles.set(key,p)});const currentKey=STATE.activeDetail?text(STATE.activeDetail.id||STATE.activeDetail.iataCode||STATE.activeDetail.code):"";if(!responseKeys.length||responseKeys.includes(currentKey)||currentKey===text(STATE.lastAircraftRequestKey))renderFleet(p);break
    }
    case "TRAVEL_INFO_AIRPORT_CONTEXT_RESULT":{
      const req=STATE.airportContextRequest;if(req&&p.requestId&&p.requestId!==req.requestId)break;const airport=obj(p.airport);const iata=tiAirportIata(airport)||req?.iata||"";if(iata){STATE.airportContextPending.delete(iata);STATE.airportContexts.set(iata,p);if(STATE.activeDetail&&tiAirportIata(STATE.activeDetail)===iata)renderAirportDetail(STATE.activeDetail)}break
    }
    case "TRAVEL_INFO_AIRPORT_CONTEXT_ERROR":{
      const req=STATE.airportContextRequest;if(req){STATE.airportContextPending.delete(req.iata);STATE.airportContexts.set(req.iata,{airport:{...STATE.activeDetail,iata:req.iata},commerce:{},error:p.message||"Airport information is temporarily unavailable."});if(STATE.activeDetail&&tiAirportIata(STATE.activeDetail)===req.iata)renderAirportDetail(STATE.activeDetail)}break
    }
    case "TRAVEL_INFO_AIRPORT_FLIGHTS_RESULT":{
      const req=STATE.airportFlightRequest;if(req&&p.requestId&&p.requestId!==req.requestId)break;if(req){STATE.airportFlightPending.delete(req.key);STATE.airportFlights.set(req.key,{items:arr(p.items),meta:obj(p.meta)});if(STATE.activeDetail&&tiAirportIata(STATE.activeDetail)===req.iata)tiRenderAirportFlights()}break
    }
    case "TRAVEL_INFO_AIRPORT_FLIGHTS_ERROR":{
      const req=STATE.airportFlightRequest;if(req){STATE.airportFlightPending.delete(req.key);STATE.airportFlights.set(req.key,{items:[],meta:{},error:p.message||"Flight information is temporarily unavailable."});if(STATE.activeDetail&&tiAirportIata(STATE.activeDetail)===req.iata)tiRenderAirportFlights()}break
    }
    case "TRAVEL_INFO_REQUIREMENTS_SEARCHING":{const h=$("tiRequirementResult");if(h)h.textContent=p.message||"Checking current travel requirements…";break}
    case "TRAVEL_INFO_REQUIREMENTS_RESULT":STATE.requirementsPending=false;if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;renderRequirementResult(p);break;
    case "TRAVEL_INFO_REQUIREMENTS_ERROR":STATE.requirementsPending=false;if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;{const h=$("tiRequirementResult");if(h){h.dataset.tone="error";h.textContent=p.message||"Travel requirements are temporarily unavailable. Please verify with official authorities before departure."}}break;
    case "TRAVEL_SUPPORT_RESULT":
    case "TRAVEL_INFO_SUPPORT_RESULT":STATE.supportPending=false;if($("tiSupportSend"))$("tiSupportSend").disabled=false;{const h=$("tiSupportResult");if(h){h.hidden=false;h.dataset.tone=p.ok===false||p.error?"error":"success";h.textContent=p.message||p.error||"Your request has been received."}}break;
    case "TRAVEL_INFO_WEATHER":{
      const locations=arr(p.locations);locations.forEach(w=>{const key=text(w.id||w.locationId||w.title);if(key){STATE.weatherPending.delete(key);STATE.weatherCache.set(key,w)}});
      if(STATE.activeDetail){const key=weatherKey(STATE.activeDetail);if(!locations.length)STATE.weatherPending.delete(key);renderWeatherForDetail(STATE.weatherCache.get(key)||locations[0]||null)}break
    }
    case "TRAVEL_INFO_ERROR":clearBootstrapWatchdog();STATE.dataState="error";STATE.requirementsPending=false;STATE.supportPending=false;STATE.aircraftPending.clear();if($("tiRequirementSubmit"))$("tiRequirementSubmit").disabled=false;if($("tiSupportSend"))$("tiSupportSend").disabled=false;setStatus(p.message||"Travel information is temporarily unavailable.",true);{const target=STATE.overlayMode==="support"?$("tiSupportResult"):STATE.overlayMode==="requirements"?$("tiRequirementResult"):null;if(target){target.hidden=false;target.dataset.tone="error";target.textContent=p.message||"This service is temporarily unavailable. Please try again."}}break;
  }
});

function focusables(container){return [...container.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null)}
function trap(container,e){if(e.key!=="Tab")return;const f=focusables(container);if(!f.length)return;const first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}

document.addEventListener("keydown",e=>{
  if(STATE.searchOpen){if(e.key==="Escape"){e.preventDefault();closeSearch();return}if(e.key==="ArrowDown"||e.key==="ArrowUp"){const list=buildSearchResults(STATE.searchQuery);if(list.length){e.preventDefault();STATE.searchCursor=(STATE.searchCursor+(e.key==="ArrowDown"?1:-1)+list.length)%list.length;renderSearchResults()}return}if(e.key==="Enter"&&document.activeElement===$("tiSearchInput")){const list=buildSearchResults(STATE.searchQuery);if(list[STATE.searchCursor]){e.preventDefault();activateSearchResult(list[STATE.searchCursor])}return}trap($("tiSearchLayer"),e);return}
  if($("tiOverlay").dataset.open==="true"){if(e.key==="Escape"){e.preventDefault();closeOverlay();return}trap($("tiSheet"),e);return}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openSearch()}
});

$("tiHeroSearchForm").addEventListener("submit",e=>{e.preventDefault();openSearch($("tiHeroSearch").value)});
$("tiHeroSearch").addEventListener("click",()=>openSearch($("tiHeroSearch").value));
$("tiSearchInput").addEventListener("input",e=>{STATE.searchQuery=e.target.value;STATE.searchCursor=0;renderSearchResults()});
document.querySelectorAll("[data-close-search]").forEach(b=>b.addEventListener("click",closeSearch));
document.querySelectorAll("[data-close-overlay]").forEach(b=>b.addEventListener("click",closeOverlay));
$("tiBack").addEventListener("click",event=>{event.preventDefault();event.stopPropagation();closeDetail()});
$("tiLoadMore").addEventListener("click",()=>{STATE.visibleCount+=PAGE_SIZE;renderDirectory()});
document.addEventListener("click",e=>{const action=e.target.closest("[data-action]");if(action)openAction(action.dataset.action)});
$("tiAlexandraLauncher").addEventListener("click",()=>openAction("alexandra"));

hydrateStaticIcons();STATE.dataState="loading";renderAll();setStatus("Loading SKANDI Travel Info…");
armBootstrapWatchdog(INITIAL_BRIDGE_WATCHDOG_MS);
post("TRAVEL_INFO_READY",{settings:{language:"EN"},protocolVersion:VERSION});

setInterval(()=>{
  const x=STATE.activeDetail;
  if(!x||x._library!=="airports"||STATE.activeAirportTab!=="flight-info")return;
  tiAdvanceCodeshareTicker()
},3500);

setInterval(()=>{
  const x=STATE.activeDetail;
  if(!x||x._library!=="airports"||STATE.activeAirportTab!=="flight-info")return;
  tiRenderAirportFlights();
  tiAirportRequestFlights(x,STATE.activeAirportBoardType||"departures",true)
},60000);

window.SKANDITravelInfo={
  refresh:retryData,
  navigate:path=>{if(safeInternal(path))post("TRAVEL_INFO_NAVIGATE",{path})},
  openInsurance:()=>post("TRAVEL_INFO_OPEN_INSURANCE",{}),
  openSpecialAssistance:()=>post("TRAVEL_INFO_NAVIGATE",{path:"/travel-info/special-assistance"}),
  version:"V12"
};
})();
</script>


<script>
(()=>{
"use strict";
const REDUCED=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true;
const FINE=window.matchMedia?.("(pointer:fine)")?.matches===true;
const REVEAL_SELECTOR=[
  ".ti-heading-row",
  ".ti-stage-btn",
  ".ti-featured-main",
  ".ti-question-btn",
  ".ti-gateway",
  ".ti-entity",
  ".ti-support-grid",
  ".ti-profile-hero",
  ".ti-story-section",
  ".ti-aside-card"
].join(",");
const REACTIVE_SELECTOR=[
  ".ti-stage-btn",
  ".ti-featured-main",
  ".ti-gateway",
  ".ti-entity"
].join(",");
const seen=new WeakSet();
let observer=null;

if(!REDUCED&&"IntersectionObserver" in window){
  observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      entry.target.classList.add("ti-motion-visible");
      observer.unobserve(entry.target);
    }
  },{threshold:.10,rootMargin:"0px 0px -6% 0px"});
}

function enhanceNode(root=document){
  const nodes=[];
  if(root.nodeType===1&&root.matches?.(REVEAL_SELECTOR))nodes.push(root);
  root.querySelectorAll?.(REVEAL_SELECTOR).forEach(node=>nodes.push(node));
  nodes.forEach(node=>{
    if(seen.has(node))return;
    seen.add(node);
    node.classList.add("ti-motion-reveal");
    if(node.matches(REACTIVE_SELECTOR))node.classList.add("ti-reactive-card");
    if(observer)observer.observe(node);
    else node.classList.add("ti-motion-visible");
  });
}

enhanceNode(document);

const mutationObserver=new MutationObserver(records=>{
  records.forEach(record=>{
    record.addedNodes.forEach(node=>{
      if(node.nodeType===1)enhanceNode(node);
    });
  });
});
mutationObserver.observe(document.body,{childList:true,subtree:true});

const hero=document.querySelector(".ti-atlas");
if(hero&&!REDUCED&&FINE){
  hero.addEventListener("pointermove",event=>{
    const rect=hero.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const x=((event.clientX-rect.left)/rect.width)*100;
    const y=((event.clientY-rect.top)/rect.height)*100;
    hero.style.setProperty("--hero-x",`${x.toFixed(1)}%`);
    hero.style.setProperty("--hero-y",`${y.toFixed(1)}%`);
  },{passive:true});
  hero.addEventListener("pointerleave",()=>{
    hero.style.setProperty("--hero-x","72%");
    hero.style.setProperty("--hero-y","24%");
  },{passive:true});
}

if(!REDUCED&&FINE){
  let active=null;
  document.addEventListener("pointermove",event=>{
    const card=event.target.closest?.(REACTIVE_SELECTOR);
    if(active&&active!==card){
      active.style.transform="";
      active.style.removeProperty("--fx-x");
      active.style.removeProperty("--fx-y");
    }
    active=card||null;
    if(!card)return;
    const rect=card.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const x=((event.clientX-rect.left)/rect.width)*100;
    const y=((event.clientY-rect.top)/rect.height)*100;
    const rotateY=(x-50)*0.025;
    const rotateX=(50-y)*0.020;
    card.style.setProperty("--fx-x",`${x.toFixed(1)}%`);
    card.style.setProperty("--fx-y",`${y.toFixed(1)}%`);
    card.style.transform=`perspective(1000px) translateY(-4px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  },{passive:true});
  document.addEventListener("pointerout",event=>{
    const card=event.target.closest?.(REACTIVE_SELECTOR);
    if(!card||card.contains(event.relatedTarget))return;
    card.style.transform="";
    card.style.removeProperty("--fx-x");
    card.style.removeProperty("--fx-y");
    if(active===card)active=null;
  },{passive:true});
}

window.addEventListener("pagehide",()=>{
  mutationObserver.disconnect();
  observer?.disconnect();
},{once:true});
})();
</script>

<script type="importmap">{"imports":{"react":"https://esm.sh/react@19.3.0","react-dom/client":"https://esm.sh/react-dom@19.3.0/client?external=react","htm":"https://esm.sh/htm@3.1.1"}}</script>
<script type="module">
import React,{useEffect,useMemo,useState} from "react";
import {createRoot} from "react-dom/client";
import htm from "htm";
const html=htm.bind(React.createElement);
const roots=new WeakMap();
const A=v=>Array.isArray(v)?v:[];
const O=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const T=v=>String(v??"").trim();
const N=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
const raw=(o,...keys)=>{for(const k of keys){if(o&&o[k]!==undefined&&o[k]!==null&&o[k]!=="")return o[k]}return""};
const human=v=>T(v).replace(/[_-]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const canonical=(code,name="")=>{const v=T(code||name).toUpperCase().replace(/[_-]+/g," ");if(["F","J","W","Y"].includes(v))return v;if(/FIRST|LA PREMI/.test(v))return"F";if(/BUSINESS|SIGNATURE CLASS|DELTA ONE|POLARIS|CLUB WORLD|ROYAL SILK/.test(v))return"J";if(/PREMIUM|PLUS|COMFORT/.test(v)&&!/BUSINESS/.test(v))return"W";return"Y"};
const rank=c=>({F:4,J:3,W:2,Y:1})[c]||0;
const cabinLabel=c=>({F:"First",J:"Business",W:"Premium",Y:"Economy"})[c]||c;
const emit=(type,payload={})=>window.parent.postMessage({source:"SKANDI_PUBLIC_TRAVEL_INFO",type,payload,timestamp:new Date().toISOString()},"*");
const navigate=path=>emit("MASTER_NAVIGATE",{path});
function transition(fn){if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&document.startViewTransition){try{return document.startViewTransition(fn)}catch(_){}}return fn()}
function normalizeAircraft(a){return{...a,_id:T(raw(a,"id")),_code:T(raw(a,"aircraft_code","aircraftCode")),_name:T(raw(a,"display_title","displayTitle","aircraft_name","aircraftName"))||T(raw(a,"aircraft_code","aircraftCode"))||"Aircraft",_aircraftName:T(raw(a,"aircraft_name","aircraftName")),_manufacturer:T(raw(a,"manufacturer")),_family:T(raw(a,"family")),_variant:T(raw(a,"variant")),_seats:N(raw(a,"total_seats","totalSeats")),_hero:T(raw(a,"hero_image_url","heroImageUrl","exterior_image_url","exteriorImageUrl")),_seatmap:T(raw(a,"seatmap_image_url","seatmapImageUrl")),_configuration:O(raw(a,"configuration"))}}
function normalizeCabins(bundle,aircraftId){
  const source=A(bundle?.cabins).filter(c=>T(raw(c,"aircraft_id","aircraftId"))===T(aircraftId)&&raw(c,"active")!==false);const map=new Map();
  source.forEach(c=>{const code=canonical(raw(c,"cabin_code","cabinCode"),raw(c,"cabin_name","cabinName"));const name=T(raw(c,"cabin_name","cabinName"))||cabinLabel(code);const seats=N(raw(c,"seat_count","seatCount"));const key=`${code}|${name.toLowerCase()}|${seats}`;const canonicalCode=["F","J","W","Y"].includes(T(raw(c,"cabin_code","cabinCode")).toUpperCase());const old=map.get(key);if(!old||canonicalCode)map.set(key,{...c,_id:T(raw(c,"id")),_code:code,_name:name,_seats:seats,_rank:rank(code)})});
  return[...map.values()].sort((a,b)=>b._rank-a._rank||N(raw(a,"sort_order","sortOrder"))-N(raw(b,"sort_order","sortOrder")))
}
function legacyData(airline){const s=O(airline?.sections);return O(s.inflightExperience?.data||s.inflightExperience||airline?.inflightExperience||{})}
function legacyClassFor(legacy,cabin){const classes=A(legacy.classes);if(!classes.length)return null;const code=cabin?cabin._code:"Y";return classes.find(c=>canonical(c.id,c.label)===code)||classes.find(c=>T(c.label).toLowerCase().includes(cabinLabel(code).toLowerCase()))||classes[0]}
function amenityItems(cabin,legacyClass){
  const out=[];const add=(label,value="")=>{label=T(label);value=T(value);if(label&&!out.some(x=>x.label.toLowerCase()===label.toLowerCase()))out.push({label,value})};const am=raw(cabin,"amenities");
  if(Array.isArray(am))am.forEach(v=>typeof v==="string"?add(v):add(v?.label||v?.title,v?.value||v?.description));
  else Object.entries(O(am)).forEach(([k,v])=>{if(v===false||v===null||v==="")return;if(typeof v==="object")add(human(k),v.value||v.description||v.label||v.title||"");else add(human(k),v===true?"":String(v))});
  A(legacyClass?.amenities).forEach(v=>typeof v==="string"?add(v):add(v?.label||v?.title,v?.value||v?.description));return out.slice(0,16)
}
function configuredSeatLayout(cabin){const ds=O(raw(cabin,"display_settings","displaySettings"));const layout=raw(ds,"seatLayout","layout","seat_layout");if(Array.isArray(layout))return layout.map(g=>Array.isArray(g)?g.map(T).filter(Boolean):[]).filter(g=>g.length);if(typeof layout==="string"&&/^\d(?:-\d)+$/.test(layout)){let letter=0;return layout.split("-").map(count=>Array.from({length:N(count)},()=>String.fromCharCode(65+letter++)))}return[]}
function viewsFor(bundle,aircraft,cabin,legacyClass){
  const canonicalViews=A(bundle.views).filter(v=>T(raw(v,"aircraft_id","aircraftId"))===aircraft._id&&(T(raw(v,"cabin_id","cabinId"))===cabin?._id||!T(raw(v,"cabin_id","cabinId"))));
  if(canonicalViews.length)return canonicalViews.map(v=>({...v,_id:T(raw(v,"id")),_label:T(raw(v,"label","view_code","viewCode","view_type","viewType"))||"Cabin view",_image:T(raw(v,"image_url","imageUrl","mobile_image_url","mobileImageUrl"))}));
  return A(legacyClass?.views).map((v,i)=>({...v,_id:T(v.id)||`legacy-view-${i}`,_label:T(v.label||v.title)||"Cabin view",_image:T(v.image||v.imageUrl),_legacyHotspots:A(v.hotspots)}))
}
function hotspotsFor(bundle,view){return view?A(bundle.hotspots).filter(h=>T(raw(h,"view_id","viewId"))===T(view._id)).map((h,i)=>({...h,_id:T(raw(h,"id","hotspot_code","hotspotCode"))||`hot-${i}`})):[]}
function scenesFor(bundle,aircraft){return A(bundle.walkScenes||bundle.scenes).filter(s=>T(raw(s,"aircraft_id","aircraftId"))===aircraft._id).sort((a,b)=>N(raw(a,"sort_order","sortOrder"))-N(raw(b,"sort_order","sortOrder"))).map(s=>({...s,_code:T(raw(s,"scene_code","sceneCode"))}))}
function sceneHotspotsFor(bundle,scene){return scene?A(bundle.sceneHotspots).filter(h=>T(raw(h,"scene_id","sceneId"))===T(scene.id)).map((h,i)=>({...h,_id:T(raw(h,"id","hotspot_code","hotspotCode"))||`scene-hot-${i}`})):[]}
function useMobile(){const [m,setM]=useState(matchMedia("(max-width:760px)").matches);useEffect(()=>{const q=matchMedia("(max-width:760px)");const f=()=>setM(q.matches);q.addEventListener?.("change",f);return()=>q.removeEventListener?.("change",f)},[]);return m}

const css=`
.cab-root{--cab-navy:#061a30;--cab-blue:#0b3a7a;--cab-aqua:#5fc7cf;--cab-ivory:#fbfaf6;--cab-champ:#d1bc98;--cab-text:#102033;--cab-muted:#65758a;--cab-line:rgba(2,46,100,.12);font-family:Montserrat,Inter,system-ui,sans-serif;color:var(--cab-text)}
.cab-shell{border:1px solid var(--cab-line);border-radius:30px;overflow:hidden;background:var(--cab-ivory);box-shadow:0 22px 60px rgba(2,46,100,.1)}
.cab-top{position:relative;overflow:hidden;background:linear-gradient(145deg,#05192e,#0a3159);color:#fff;padding:28px 28px 22px}.cab-top:after{content:"";position:absolute;width:320px;height:320px;border-radius:50%;right:-120px;top:-190px;border:1px solid rgba(95,199,207,.18)}.cab-kicker{position:relative;z-index:1;color:#91dce2;font-size:9px;font-weight:850;text-transform:uppercase;letter-spacing:.16em}.cab-top h3{position:relative;z-index:1;margin:8px 0 7px;font-size:clamp(24px,3.5vw,38px);font-weight:550;line-height:1;letter-spacing:-.05em}.cab-top p{position:relative;z-index:1;margin:0;max-width:760px;color:#b9cee1;font-size:10.5px;line-height:1.65}
.cab-selectors{border-bottom:1px solid var(--cab-line);background:#fff}.cab-aircraft-strip,.cab-mode-strip,.cab-cabin-strip,.cab-view-strip{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:10px 15px}.cab-aircraft-strip::-webkit-scrollbar,.cab-mode-strip::-webkit-scrollbar,.cab-cabin-strip::-webkit-scrollbar,.cab-view-strip::-webkit-scrollbar{display:none}.cab-aircraft-strip{border-bottom:1px solid var(--cab-line)}.cab-pill{white-space:nowrap;border:1px solid var(--cab-line);border-radius:999px;background:#fff;color:#52677e;padding:9px 12px;font-size:8.5px;font-weight:800}.cab-pill[data-active="true"]{background:var(--cab-navy);border-color:var(--cab-navy);color:#fff}.cab-pill.cab-cabin[data-active="true"]{background:var(--cab-aqua);border-color:var(--cab-aqua);color:#06263c}
.cab-body{padding:18px}.cab-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(250px,.55fr);gap:14px}.cab-card{border:1px solid var(--cab-line);border-radius:22px;background:#fff;overflow:hidden}.cab-pad{padding:20px}.cab-title{margin:0 0 7px;color:#022e64;font-size:15px;font-weight:700}.cab-copy{margin:0;color:var(--cab-muted);font-size:10px;line-height:1.65;white-space:pre-line}.cab-facts{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px}.cab-fact{padding:8px 10px;border:1px solid var(--cab-line);border-radius:12px;background:#f8fafc}.cab-fact b{display:block;font-size:11px;color:#022e64}.cab-fact span{display:block;margin-top:2px;font-size:7.5px;color:#728196;text-transform:uppercase;letter-spacing:.06em}
.cab-aircraft-visual{position:relative;min-height:330px;background:linear-gradient(145deg,#e8f0f5,#f9faf7);overflow:hidden;display:grid;place-items:center}.cab-aircraft-visual img{width:100%;height:330px;object-fit:cover}.cab-visual-fallback{display:grid;place-items:center;text-align:center;color:#31516e;padding:28px}.cab-plane-svg{width:min(390px,80%);height:auto;opacity:.78}.cab-visual-fallback strong{display:block;margin-top:12px;color:#022e64;font-size:13px}.cab-visual-fallback span{display:block;margin-top:6px;color:#6d7f91;font-size:9px;line-height:1.5}.cab-cabin-list{display:grid;gap:8px;margin-top:15px}.cab-cabin-card{width:100%;border:1px solid var(--cab-line);border-radius:15px;background:#fff;padding:13px;text-align:left;color:#102033}.cab-cabin-card:hover,.cab-cabin-card[data-active="true"]{border-color:rgba(95,199,207,.75);box-shadow:0 7px 20px rgba(2,46,100,.06)}.cab-cabin-card strong{display:block;color:#022e64;font-size:10.5px}.cab-cabin-card span{display:block;margin-top:3px;color:#6b7c8e;font-size:8.5px}
.cab-media{position:relative;min-height:420px;background:linear-gradient(145deg,#0a2848,#0c355c);overflow:hidden}.cab-media img{width:100%;height:420px;object-fit:cover;transition:opacity .28s ease}.cab-media-fallback{height:420px;display:grid;place-items:center;text-align:center;padding:32px;color:#c3d5e5}.cab-media-fallback strong{display:block;font-size:22px;font-weight:550}.cab-media-fallback span{display:block;margin:8px auto 0;max-width:420px;font-size:9.5px;line-height:1.6;color:#9eb6cb}.cab-hotspot{position:absolute;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.8);background:rgba(95,199,207,.94);color:#06263c;font-size:8px;font-weight:900;box-shadow:0 0 0 5px rgba(95,199,207,.12);display:grid;place-items:center}.cab-hotspot:hover,.cab-hotspot[data-active="true"]{box-shadow:0 0 0 9px rgba(95,199,207,.15)}.cab-hotspot-label{position:absolute;left:16px;right:16px;bottom:16px;max-width:420px;padding:13px 14px;border-radius:15px;background:rgba(3,17,31,.8);backdrop-filter:blur(12px);color:#fff;border:1px solid rgba(255,255,255,.15)}.cab-hotspot-label strong{display:block;font-size:10px}.cab-hotspot-label span{display:block;margin-top:4px;color:#c0d1df;font-size:8.5px;line-height:1.5}.cab-amenities{display:flex;gap:6px;flex-wrap:wrap;margin-top:14px}.cab-amenity{padding:6px 8px;border-radius:999px;background:#f3f7f9;border:1px solid var(--cab-line);font-size:8px;color:#486076}.cab-amenity b{color:#223f58}
.cab-empty{border:1px dashed rgba(2,46,100,.2);border-radius:18px;padding:28px;text-align:center;color:#6c7d8f;background:#fbfcfc}.cab-empty strong{display:block;color:#022e64;font-size:13px;margin-bottom:6px}.cab-empty span{font-size:9.5px;line-height:1.55}
.cab-layout{padding:18px}.cab-layout-note{padding:10px 12px;border-radius:12px;background:#f6f8fa;color:#647689;font-size:8.5px;line-height:1.55;margin-bottom:13px}.cab-seatrows{display:grid;gap:7px;justify-content:center;overflow:auto;padding:8px 0}.cab-row{display:flex;align-items:center;gap:6px}.cab-rowno{width:20px;text-align:right;color:#8290a0;font-size:7.5px}.cab-seatgroup{display:flex;gap:4px}.cab-aisle{width:16px}.cab-seat{width:32px;height:34px;border:1px solid rgba(2,46,100,.18);border-radius:10px 10px 7px 7px;background:#eef3f6;color:#37536c;font-size:8px;font-weight:800}.cab-seat:hover,.cab-seat[data-active="true"]{border-color:#5fc7cf;background:#e2f6f7;color:#022e64}.cab-seatinfo{margin-top:14px;border-top:1px solid var(--cab-line);padding-top:14px}.cab-seatinfo strong{display:block;color:#022e64;font-size:12px}.cab-seatinfo span{display:block;margin-top:4px;color:#6b7c8e;font-size:9px;line-height:1.5}
.cab-scenes{display:grid;grid-template-columns:190px minmax(0,1fr);gap:12px}.cab-scene-list{display:grid;gap:6px;align-content:start;max-height:480px;overflow:auto}.cab-scene-btn{border:1px solid var(--cab-line);border-radius:13px;background:#fff;color:#51647a;padding:11px;text-align:left;font-size:8.5px}.cab-scene-btn[data-active="true"]{border-color:#5fc7cf;background:#edfafa;color:#022e64}.cab-scene-btn strong{display:block;font-size:9.5px}.cab-scene-btn span{display:block;margin-top:3px;color:#7c8a99}.cab-scene-nav{display:flex;gap:8px;justify-content:space-between;margin-top:9px}.cab-action{min-height:39px;border:1px solid var(--cab-line);border-radius:999px;background:#fff;color:#022e64;padding:0 13px;font-size:8.5px;font-weight:800}.cab-action:disabled{opacity:.4}.cab-action-primary{background:#022e64;color:#fff;border-color:#022e64}
.cab-map-card{padding:22px}.cab-map-svg{width:100%;height:auto;display:block;max-height:520px}.cab-zone{cursor:pointer;transition:opacity .15s,filter .15s}.cab-zone:hover,.cab-zone[data-active="true"]{filter:brightness(1.08)}.cab-zone-label{font-size:9px;font-weight:700;fill:#123a5d;text-anchor:middle;pointer-events:none}.cab-map-note{margin-top:12px;color:#6f8092;font-size:8.5px;line-height:1.55}.cab-footer{padding:13px 18px;border-top:1px solid var(--cab-line);background:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px}.cab-footer span{color:#708195;font-size:8.5px;line-height:1.45}.cab-footer button{border:0;border-radius:999px;background:#022e64;color:#fff;padding:9px 12px;font-size:8.5px;font-weight:800}
@media(max-width:900px){.cab-grid{grid-template-columns:1fr}.cab-scenes{grid-template-columns:1fr}.cab-scene-list{display:flex;overflow-x:auto;max-height:none}.cab-scene-btn{min-width:150px}.cab-media,.cab-media img,.cab-media-fallback{height:360px;min-height:360px}}
@media(max-width:560px){.cab-shell{border-radius:22px}.cab-top{padding:22px 18px 18px}.cab-body{padding:10px}.cab-media,.cab-media img,.cab-media-fallback{height:300px;min-height:300px}.cab-pad{padding:16px}.cab-aircraft-visual,.cab-aircraft-visual img{min-height:260px;height:260px}.cab-footer{display:block}.cab-footer button{margin-top:8px;width:100%}.cab-aircraft-strip,.cab-mode-strip,.cab-cabin-strip,.cab-view-strip{padding-left:10px;padding-right:10px}.cab-seat{width:28px;height:31px}.cab-aisle{width:10px}}
@media(prefers-reduced-motion:reduce){.cab-root *{transition:none!important;animation:none!important}}

/* SKANDI Travel Info v12 cabin visual alignment */
.cab-root{
  --cab-home-primary:linear-gradient(135deg,#022e64,#0b5c85);
  --cab-home-white:#fff;
  --cab-home-aqua:#d9f1f1;
  --cab-home-sand:#f2e9dc;
  --cab-home-ice:#e9eef8;
  --cab-home-section:#f3f6f8;
  --cab-home-brown:#3c2f20;
}
.cab-shell{
  background:var(--cab-home-section);
  border-color:rgba(2,46,100,.08);
  box-shadow:0 24px 64px rgba(2,46,100,.13);
}
.cab-top{
  background:var(--cab-home-primary);
  isolation:isolate;
}
.cab-top:before{
  content:"";
  position:absolute;
  inset:0;
  z-index:0;
  pointer-events:none;
  opacity:.48;
  background:
    radial-gradient(circle at 82% 10%,rgba(95,199,207,.28),transparent 28%),
    linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);
  background-size:auto,38px 38px,38px 38px;
  animation:cabGridDrift 18s linear infinite;
}
.cab-top>*{position:relative;z-index:1}
@keyframes cabGridDrift{to{background-position:center,76px 38px,38px 76px}}
.cab-selectors{
  background:rgba(255,255,255,.96);
  backdrop-filter:blur(16px);
}
.cab-pill{
  transition:transform .18s ease,background .18s ease,border-color .18s ease,box-shadow .18s ease;
}
.cab-pill:hover{
  transform:translateY(-1px);
  border-color:#5fc7cf;
  box-shadow:0 5px 14px rgba(2,46,100,.07);
}
.cab-pill[data-active="true"]{
  background:linear-gradient(135deg,#022e64,#0b5c85);
  border-color:#022e64;
}
.cab-pill.cab-cabin[data-active="true"]{
  background:#d9f1f1;
  border-color:#5fc7cf;
  color:#022e64;
}
.cab-body{
  background:
    radial-gradient(circle at 90% 4%,rgba(95,199,207,.08),transparent 20%),
    var(--cab-home-section);
}
.cab-card{
  border-color:rgba(2,46,100,.08);
  box-shadow:0 8px 24px rgba(2,46,100,.055);
  transition:transform .26s cubic-bezier(.16,1,.3,1),box-shadow .26s ease,border-color .18s ease;
}
.cab-card:hover{
  border-color:rgba(95,199,207,.34);
  box-shadow:0 16px 34px rgba(2,46,100,.10);
}
.cab-grid>.cab-card:nth-child(2){
  background:#e9eef8;
}
.cab-aircraft-visual{
  background:linear-gradient(145deg,#d9f1f1,#e9eef8);
}
.cab-media{
  background:linear-gradient(135deg,#022e64,#0b5c85);
}
.cab-media:after{
  content:"";
  position:absolute;
  inset:0;
  pointer-events:none;
  background:
    radial-gradient(circle at 84% 12%,rgba(95,199,207,.16),transparent 28%),
    linear-gradient(120deg,rgba(255,255,255,.08),transparent 38%);
}
.cab-hotspot{
  z-index:3;
  animation:cabHotPulse 2.2s ease-out infinite;
}
@keyframes cabHotPulse{
  0%,100%{box-shadow:0 0 0 5px rgba(95,199,207,.12)}
  50%{box-shadow:0 0 0 11px rgba(95,199,207,.04)}
}
.cab-hotspot-label{z-index:4}
.cab-cabin-card{
  transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease;
}
.cab-cabin-card:hover{
  transform:translateY(-2px);
}
.cab-fact:nth-child(4n+1){background:#fff}
.cab-fact:nth-child(4n+2){background:#d9f1f1}
.cab-fact:nth-child(4n+3){background:#f2e9dc}
.cab-fact:nth-child(4n+4){background:#e9eef8}
.cab-amenity:nth-child(4n+1){background:#fff}
.cab-amenity:nth-child(4n+2){background:#d9f1f1}
.cab-amenity:nth-child(4n+3){background:#f2e9dc}
.cab-amenity:nth-child(4n+4){background:#e9eef8}
.cab-seat{
  transition:transform .15s ease,background .15s ease,border-color .15s ease,box-shadow .15s ease;
}
.cab-seat:hover{
  transform:translateY(-2px);
  box-shadow:0 5px 12px rgba(2,46,100,.10);
}
.cab-action-primary,.cab-footer button{
  background:linear-gradient(135deg,#022e64,#0b5c85);
}
@media(prefers-reduced-motion:reduce){
  .cab-top:before,.cab-hotspot{animation:none!important}
}


/* V11/V12 hybrid cabin — photo first, light chrome, V12 interactions */
.cab-shell{background:#fff;border-color:#e2e9f1;border-radius:24px;box-shadow:0 16px 44px rgba(2,46,100,.10)}
.cab-top{background:#fff;color:#022e64;padding:22px 22px 17px;border-bottom:1px solid #e2e9f1}
.cab-top:before,.cab-top:after{display:none!important}
.cab-kicker{color:#0b5c85;font-size:9px}.cab-top h3{color:#022e64;font-size:clamp(22px,3vw,32px);font-weight:650}.cab-top p{display:none}
.cab-selectors{background:#fff;border-bottom:1px solid #e2e9f1}.cab-aircraft-strip{border-bottom:1px solid #eef2f6}
.cab-pill{font-size:9px;border-color:#dfe7ef;color:#476079;background:#f8fafc}.cab-pill[data-active="true"]{background:#022e64;color:#fff;border-color:#022e64}.cab-pill.cab-cabin[data-active="true"]{background:#d9f1f1;color:#022e64;border-color:#5fc7cf}
.cab-body{padding:14px;background:#fff}.cab-grid{grid-template-columns:minmax(0,1.72fr) minmax(235px,.58fr);gap:12px}.cab-card{border-color:#e2e9f1;border-radius:18px;box-shadow:0 5px 18px rgba(2,46,100,.04)}.cab-grid>.cab-card:nth-child(2){background:#f7f9fc}
.cab-media{min-height:540px;border-radius:18px;background:#061932}.cab-media img{height:540px;transition:transform .65s cubic-bezier(.16,1,.3,1),filter .3s ease}.cab-media:hover img{transform:scale(1.018);filter:saturate(1.04)}.cab-media-fallback{height:540px}
.cab-hotspot{width:32px;height:32px;border:2px solid #fff;background:#5fc7cf;box-shadow:0 0 0 7px rgba(95,199,207,.15),0 10px 28px rgba(0,0,0,.25);transition:transform .2s ease,box-shadow .2s ease}.cab-hotspot:before{content:"";position:absolute;inset:-3px;border-radius:50%;border:1px solid rgba(255,255,255,.64);animation:cabHybridPulse 1.9s ease-out infinite}.cab-hotspot:hover,.cab-hotspot[data-active="true"]{transform:translate(-50%,-50%) scale(1.12);box-shadow:0 0 0 11px rgba(95,199,207,.10),0 14px 34px rgba(0,0,0,.28)}@keyframes cabHybridPulse{0%{transform:scale(.72);opacity:.85}100%{transform:scale(1.85);opacity:0}}
.cab-hotspot-label{left:18px;right:18px;bottom:18px;max-width:520px;background:rgba(255,255,255,.94);color:#022e64;border:1px solid rgba(255,255,255,.72);box-shadow:0 12px 34px rgba(0,0,0,.18)}.cab-hotspot-label strong{font-size:11px}.cab-hotspot-label span{color:#50647a;font-size:9.5px}
.cab-pad{padding:18px}.cab-title{font-size:14px}.cab-copy{font-size:10.5px}.cab-amenity{background:#fff;border-color:#dfe7ef;padding:7px 9px;font-size:8.5px}
.cab-cabin-card{border-color:#dfe7ef;border-radius:13px;background:#fff}.cab-cabin-card:hover,.cab-cabin-card[data-active="true"]{background:#edf8f8;border-color:#5fc7cf;box-shadow:none}
.cab-aircraft-visual{min-height:390px;background:#eef4fb}.cab-aircraft-visual img{height:390px;object-fit:cover}
.cab-scenes{grid-template-columns:165px minmax(0,1fr)}.cab-scene-btn{font-size:9px;border-color:#dfe7ef}.cab-scene-btn span{display:none}.cab-scene-btn[data-active="true"]{background:#edf8f8;border-color:#5fc7cf}
.cab-footer{padding:11px 15px;border-top:1px solid #e2e9f1}.cab-footer span{display:none}.cab-footer{justify-content:flex-end}.cab-footer button{font-size:9px;padding:10px 14px}
.cab-layout-note,.cab-map-note{display:none!important}
@media(max-width:900px){.cab-grid{grid-template-columns:1fr}.cab-media,.cab-media img,.cab-media-fallback{height:470px;min-height:470px}.cab-aircraft-visual,.cab-aircraft-visual img{min-height:330px;height:330px}}
@media(max-width:560px){.cab-top{padding:19px 16px 14px}.cab-body{padding:8px}.cab-media,.cab-media img,.cab-media-fallback{height:360px;min-height:360px}.cab-aircraft-visual,.cab-aircraft-visual img{min-height:280px;height:280px}.cab-scenes{grid-template-columns:1fr}}
/* V12 immersive cabin navigation: uses published aircraft imagery and scene links only. */
.cab-smart-media{position:relative;overflow:hidden;background:#061a30!important;border-radius:18px}
.cab-immersive-viewer{position:relative;min-height:560px;height:clamp(420px,57vw,680px);overflow:hidden;touch-action:none;cursor:grab;outline-offset:-4px;background:linear-gradient(140deg,#041325,#0a3d63);color:#fff;isolation:isolate}
.cab-immersive-viewer:active{cursor:grabbing}
.cab-immersive-viewer:fullscreen{height:100dvh;width:100vw}
.cab-immersive-frame{position:absolute;inset:0;overflow:hidden}
.cab-immersive-frame:after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,12,28,.52),transparent 22%,transparent 66%,rgba(0,12,28,.38));z-index:2}
.cab-photo-plane{position:absolute;inset:0;transform-origin:center;will-change:transform;transition:transform .14s linear}
.cab-immersive-image{width:100%!important;height:100%!important;min-height:0!important;object-fit:cover;user-select:none;-webkit-user-drag:none;pointer-events:none;max-width:none}
.cab-ambient-motion{animation:cabAmbientDrift 13s ease-in-out infinite alternate}
@keyframes cabAmbientDrift{from{filter:saturate(1.0);transform:scale(1)}to{filter:saturate(1.055);transform:scale(1.045)}}
.cab-panorama-canvas{display:block;width:100%;height:100%;background:#071a2e}
.cab-viewer-top{position:absolute;z-index:7;top:0;left:0;right:0;padding:18px 20px;display:flex;align-items:flex-start;justify-content:space-between;gap:14px;pointer-events:none}
.cab-viewer-heading{display:grid;gap:4px;max-width:50%;min-width:0;text-shadow:0 2px 12px #0009}
.cab-viewer-heading span{font-size:8px;letter-spacing:.12em;font-weight:800;color:#aadce7}
.cab-viewer-heading strong{font-size:clamp(13px,1.5vw,20px);font-weight:700;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cab-viewer-tools{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:flex-end;pointer-events:auto}
.cab-glass-tool{min-width:36px;height:36px;padding:0 9px;border-radius:10px;background:rgba(5,23,45,.70);color:#fff;border:1px solid rgba(255,255,255,.35);backdrop-filter:blur(12px);font-size:14px;font-weight:750;display:grid;place-items:center;box-shadow:0 6px 18px #0003;transition:background .18s,border-color .18s}
.cab-glass-tool:hover,.cab-glass-tool[aria-pressed="true"]{background:#d9f1f1;color:#022e64;border-color:#5fc7cf}
.cab-glass-tool:disabled{opacity:.36;cursor:not-allowed}
.cab-viewer-instructions{position:absolute;z-index:5;left:18px;bottom:16px;display:flex;gap:7px;align-items:center;flex-wrap:wrap;max-width:calc(100% - 36px);padding:9px 12px;border-radius:10px;background:rgba(3,17,35,.64);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.14);font-size:9px;font-weight:650;color:#e7f8ff;pointer-events:none}
.cab-immersive-viewer .cab-hotspot{z-index:4;width:30px;height:30px}
.cab-immersive-viewer .cab-hotspot-label{z-index:9;max-width:440px;left:17px;right:17px;bottom:67px;background:rgba(255,255,255,.95);color:#022e64;pointer-events:auto;padding-right:40px}
.cab-immersive-viewer .cab-hotspot-label span{color:#566b7a}
.cab-hotspot-close{position:absolute;right:9px;top:8px;width:27px;height:27px;border:0;background:#e9eef8;color:#022e64;border-radius:8px;font-size:18px}
.cab-feature-rail{display:flex;gap:6px;overflow-x:auto;scrollbar-width:thin;padding:9px;background:#fff;border-top:1px solid #e2e9f1}
.cab-feature-rail button{white-space:nowrap;border:1px solid #dce9f0;border-radius:9px;background:#f6f9fc;padding:8px 10px;color:#315270;font-size:9px;font-weight:700}
.cab-feature-rail button[data-active="true"]{background:#d9f1f1;border-color:#5fc7cf;color:#022e64}
.cab-immersive-fallback{height:100%;min-height:420px}
.cab-smart-walk{display:grid;gap:13px}
.cab-walk-overview{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:6px 4px 10px}
.cab-walk-eyebrow{display:block;color:#0b5c85;letter-spacing:.16em;font-size:9px;font-weight:800}
.cab-walk-overview h4{margin:6px 0 5px;color:#022e64;font-size:clamp(20px,2.5vw,30px);letter-spacing:-.04em;font-weight:700}
.cab-walk-overview p{margin:0;color:#617487;font-size:10px;line-height:1.55}
.cab-walk-top-actions{display:flex;flex-wrap:wrap;gap:7px;flex:0 0 auto}
.cab-smart-walk-layout{display:grid;grid-template-columns:minmax(165px,.28fr) minmax(0,1fr);gap:12px;align-items:start}
.cab-walk-map{border:1px solid #e2e9f1;border-radius:17px;background:#f9fbfd;padding:17px 12px;position:sticky;top:16px}
.cab-walk-map-title{display:flex;justify-content:space-between;gap:12px;padding:0 5px 13px;font-size:9px;letter-spacing:.11em;font-weight:800;color:#355b74;border-bottom:1px solid #e2e9f1}
.cab-walk-map-title span{letter-spacing:0;color:#8196a5}
.cab-walk-map-list{display:grid;max-height:600px;overflow:auto;padding:12px 0;scrollbar-width:thin}
.cab-walk-stop{position:relative;display:grid;grid-template-columns:31px minmax(0,1fr);gap:9px;align-items:center;min-height:65px;border:0;background:transparent;border-radius:9px;padding:8px 4px;color:#51677d;text-align:left}
.cab-walk-stop:before{content:"";position:absolute;width:1px;top:0;bottom:0;left:19px;background:#c9d9e5}
.cab-walk-stop:first-child:before{top:50%}.cab-walk-stop:last-child:before{bottom:50%}
.cab-walk-node{position:relative;z-index:1;width:30px;height:30px;display:grid;place-items:center;border-radius:50%;background:#fff;border:1px solid #ccdce7;font-size:9px;font-weight:800;color:#58758e}
.cab-walk-stop[data-active="true"]{background:#e9f6f8;color:#022e64}
.cab-walk-stop[data-active="true"] .cab-walk-node{background:#022e64;color:#fff;border-color:#022e64;box-shadow:0 0 0 4px #d9f1f1}
.cab-walk-stop strong{display:block;font-size:10px;line-height:1.38}
.cab-walk-stop small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:3px;color:#8290a0;font-size:8px;line-height:1.4}
.cab-walk-map-footer{padding:11px 5px 0;margin:0;border-top:1px solid #e2e9f1;font-size:9px;color:#8191a1;line-height:1.5}
.cab-walk-stage{min-width:0;display:grid;gap:9px}
.cab-walk-scene-meta{display:flex;align-items:center;justify-content:space-between;gap:15px;background:#f1f6fa;border:1px solid #e2e9f1;border-radius:13px;padding:10px 13px}
.cab-walk-scene-meta>div:first-child{display:flex;gap:9px;align-items:center;min-width:0}
.cab-walk-scene-meta span{font-size:8px;font-weight:800;letter-spacing:.1em;color:#0b5c85;white-space:nowrap}
.cab-walk-scene-meta strong{font-size:10px;font-weight:800;color:#022e64;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cab-walk-autoprogress{height:4px;width:min(115px,24%);flex:none;border-radius:10px;background:#d7e6ee;overflow:hidden}
.cab-walk-autoprogress i{display:block;width:100%;height:100%;background:#0b5c85;transform-origin:left;animation:cabTourProgress 7.2s linear both}
@keyframes cabTourProgress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.cab-walk-scene-swap{animation:cabSceneReveal .65s cubic-bezier(.16,1,.3,1) both;min-width:0}
@keyframes cabSceneReveal{from{opacity:.4;transform:scale(.985);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}
.cab-walk-navigation{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.cab-walk-navigation button{min-height:62px;display:flex;align-items:center;justify-content:space-between;gap:9px;border-radius:12px;border:1px solid #dfe8ef;background:#f5f8fb;padding:11px 14px;color:#022e64;text-align:left}
.cab-walk-navigation button:disabled{opacity:.4;cursor:not-allowed}
.cab-walk-navigation button>span:first-child:last-child{min-width:0}
.cab-walk-navigation button>span[aria-hidden="true"]{font-size:24px;font-weight:400;color:#0b5c85}
.cab-walk-navigation button small{display:block;font-size:8px;font-weight:800;letter-spacing:.12em;color:#6c889a}
.cab-walk-navigation button strong{display:block;margin-top:4px;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cab-walk-navigation .cab-walk-next{background:#022e64;color:#fff;border-color:#022e64;text-align:right}
.cab-walk-navigation .cab-walk-next small,.cab-walk-navigation .cab-walk-next>span[aria-hidden="true"]{color:#a4dce3}
@media(max-width:1000px){.cab-smart-walk-layout{grid-template-columns:1fr}.cab-walk-map{position:static}.cab-walk-map-list{display:flex;overflow-x:auto;max-height:none;padding:10px 0;gap:8px}.cab-walk-stop{flex:0 0 165px;border:1px solid #e2e9f1;background:#fff;padding:11px;grid-template-columns:24px 1fr}.cab-walk-stop:before{display:none}.cab-walk-node{width:24px;height:24px}.cab-walk-map-footer{display:none}}
@media(max-width:660px){.cab-walk-overview{display:block}.cab-walk-top-actions{margin-top:12px}.cab-immersive-viewer{height:65svh;min-height:350px;max-height:560px}.cab-viewer-top{padding:11px;display:block}.cab-viewer-heading{max-width:100%}.cab-viewer-heading strong{font-size:14px}.cab-viewer-tools{margin-top:12px;justify-content:flex-start}.cab-glass-tool{width:34px;height:34px}.cab-walk-scene-meta{padding:9px}.cab-walk-navigation button{padding:9px}.cab-walk-navigation button strong{font-size:9px}.cab-viewer-instructions{font-size:8px}.cab-immersive-viewer .cab-hotspot-label{left:10px;right:10px;bottom:60px}}
@media(prefers-reduced-motion:reduce){.cab-ambient-motion,.cab-walk-scene-swap,.cab-walk-autoprogress i{animation:none!important}.cab-photo-plane{transition:none!important}}

.cab-walk-scene-swap{position:relative}
.cab-aisle-move{position:absolute;z-index:8;bottom:20%;left:50%;transform:translateX(-50%);display:grid;place-items:center;gap:3px;padding:9px 17px;border-radius:14px;border:1px solid rgba(255,255,255,.78);background:rgba(217,241,241,.93);color:#022e64;box-shadow:0 8px 28px #0005;backdrop-filter:blur(12px);font-size:9px;letter-spacing:.11em;transition:transform .2s ease,box-shadow .2s ease;white-space:nowrap}
.cab-aisle-move>span{font-size:23px;line-height:1;font-weight:700}
.cab-aisle-move:hover{transform:translateX(-50%) translateY(-4px);box-shadow:0 14px 32px #0005}
@media(max-width:660px){.cab-aisle-move{bottom:23%;padding:7px 12px;font-size:8px}.cab-aisle-move>span{font-size:17px}}
@media(prefers-reduced-motion:reduce){.cab-aisle-move{transition:none!important}}

`;

function PlaneSilhouette(){return html`<svg className="cab-plane-svg" viewBox="0 0 520 180" aria-hidden="true"><path d="M260 12c-9 0-15 15-17 34l-7 43-155 37c-12 3-18 10-16 17 2 7 11 9 21 7l145-21-5 34-45 16c-8 3-11 8-9 13 2 5 8 6 15 4l73-13 73 13c7 2 13 1 15-4 2-5-1-10-9-13l-45-16-5-34 145 21c10 2 19 0 21-7 2-7-4-14-16-17l-155-37-7-43c-2-19-8-34-17-34Z" fill="#8fb1c8" opacity=".82"/></svg>`}
function AircraftVisual({aircraft}){return html`<div className="cab-aircraft-visual">${aircraft._hero?html`<img src=${aircraft._hero} alt=${`${aircraft._name} aircraft`}/>`:html`<div className="cab-visual-fallback"><div><${PlaneSilhouette}/><strong>${aircraft._name}</strong><span>Illustrative aircraft orientation. Published configuration details are shown alongside it.</span></div></div>`}</div>`}
function Facts({aircraft,cabins}){const f=[["Aircraft code",aircraft._code],["Manufacturer",aircraft._manufacturer],["Family",aircraft._family],["Variant",aircraft._variant],["Total seats",aircraft._seats||""]].filter(([,v])=>T(v));return html`<div className="cab-facts">${f.map(([k,v])=>html`<span className="cab-fact"><b>${v}</b><span>${k}</span></span>`)}${cabins.length?html`<span className="cab-fact"><b>${cabins.length}</b><span>Published cabins</span></span>`:null}</div>`}
function Overview({aircraft,cabins,cabinId,setCabin}){return html`<div className="cab-grid"><div className="cab-card"><${AircraftVisual} aircraft=${aircraft}/><div className="cab-pad"><h4 className="cab-title">${aircraft._name}</h4><p className="cab-copy">${T(raw(aircraft,"display_summary","displaySummary"))||"Explore the published aircraft configuration and cabin products."}</p><${Facts} aircraft=${aircraft} cabins=${cabins}/></div></div><aside className="cab-card cab-pad"><h4 className="cab-title">Cabins on this aircraft</h4><p className="cab-copy">Select a cabin to keep it active as you move through the explorer.</p><div className="cab-cabin-list">${cabins.length?cabins.map(c=>html`<button className="cab-cabin-card" data-active=${c._id===cabinId?"true":"false"} onClick=${()=>setCabin(c._id)}><strong>${c._name}</strong><span>${[c._code,c._seats?`${c._seats} seats`:""].filter(Boolean).join(" · ")}</span></button>`):html`<div className="cab-empty"><strong>Cabin details are not available for this aircraft.</strong><span>Aircraft information remains available above.</span></div>`}</div></aside></div>`}
const cabClamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const cabReducedMotion=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
const cabIsPanoType=v=>/(^|[^A-Z0-9])(360|PANO|PANORAMA|EQUIRECTANGULAR|SPHERICAL)($|[^A-Z0-9])/i.test(T(v));

function PanoramaCanvas({image,yaw,pitch,zoom,onFailure}){
  const canvasRef=React.useRef(null),rendererRef=React.useRef(null),cameraRef=React.useRef({yaw,pitch,zoom});
  cameraRef.current={yaw,pitch,zoom};
  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas||!image)return;
    let disposed=false,raf=0,observer=null,texture=null,program=null,buffer=null;
    const gl=canvas.getContext("webgl",{alpha:false,antialias:false,preserveDrawingBuffer:false});
    if(!gl){onFailure?.();return}
    const vert=`attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}`;
    const frag=`precision highp float;
    uniform sampler2D uImage;uniform vec2 uResolution;uniform float uYaw;uniform float uPitch;uniform float uFov;
    const float PI=3.141592653589793;
    void main(){
      vec2 p=(gl_FragCoord.xy/uResolution)*2.0-1.0;
      p.x*=uResolution.x/uResolution.y;
      vec3 ray=normalize(vec3(p*tan(uFov*0.5),1.0));
      float cp=cos(uPitch),sp=sin(uPitch),cy=cos(uYaw),sy=sin(uYaw);
      vec3 t=vec3(ray.x,ray.y*cp+ray.z*sp,-ray.y*sp+ray.z*cp);
      vec3 d=normalize(vec3(t.x*cy+t.z*sy,t.y,-t.x*sy+t.z*cy));
      vec2 uv=vec2(fract(0.5+atan(d.x,d.z)/(2.0*PI)),0.5+asin(clamp(d.y,-1.0,1.0))/PI);
      gl_FragColor=texture2D(uImage,uv);
    }`;
    const shader=(type,source)=>{const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){gl.deleteShader(sh);throw Error("WEBGL_SHADER_UNSUPPORTED")}return sh};
    try{
      const v=shader(gl.VERTEX_SHADER,vert),f=shader(gl.FRAGMENT_SHADER,frag);program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("WEBGL_LINK_UNSUPPORTED");
      buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      gl.useProgram(program);const pos=gl.getAttribLocation(program,"aPosition");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      gl.uniform1i(gl.getUniformLocation(program,"uImage"),0);
    }catch(_){onFailure?.();return}
    let ready=false;
    const imageEl=new Image();imageEl.crossOrigin="anonymous";imageEl.decoding="async";
    const draw=(y,p,z)=>{
      if(!ready||disposed||gl.isContextLost())return;
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),d=Math.min(window.devicePixelRatio||1,2);
      const pw=Math.max(1,Math.floor(w*d)),ph=Math.max(1,Math.floor(h*d));
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
      gl.viewport(0,0,pw,ph);gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniform2f(gl.getUniformLocation(program,"uResolution"),pw,ph);
      gl.uniform1f(gl.getUniformLocation(program,"uYaw"),y*Math.PI/180);
      gl.uniform1f(gl.getUniformLocation(program,"uPitch"),p*Math.PI/180);
      gl.uniform1f(gl.getUniformLocation(program,"uFov"),(75/z)*Math.PI/180);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    imageEl.onload=()=>{
      if(disposed)return;
      try{
        texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,imageEl);
        ready=true;rendererRef.current=draw;
        draw(cameraRef.current.yaw,cameraRef.current.pitch,cameraRef.current.zoom);
        if(typeof ResizeObserver!=="undefined"){observer=new ResizeObserver(()=>draw(cameraRef.current.yaw,cameraRef.current.pitch,cameraRef.current.zoom));observer.observe(canvas)}
      }catch(_){if(!disposed)onFailure?.()}
    };
    imageEl.onerror=()=>{if(!disposed)onFailure?.()};imageEl.src=image;
    return()=>{disposed=true;rendererRef.current=null;cancelAnimationFrame(raf);observer?.disconnect();imageEl.onload=null;imageEl.onerror=null;if(texture)gl.deleteTexture(texture);if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program)};
  },[image]);
  useEffect(()=>{rendererRef.current?.(yaw,pitch,zoom)},[yaw,pitch,zoom]);
  return html`<canvas ref=${canvasRef} className="cab-panorama-canvas" aria-hidden="true"/>`;
}

function MediaStage({image,alt,hotspots=[],active,setActive,fallbackTitle,fallbackCopy,viewType="",sceneKey=""}){
  const viewerRef=React.useRef(null),gestureRef=React.useRef(null);
  const [camera,setCamera]=useState({x:0,y:0,yaw:0,pitch:0,zoom:1});
  const [imageInfo,setImageInfo]=useState(null),[imageError,setImageError]=useState(false);
  const [pano,setPano]=useState(false),[panoError,setPanoError]=useState(false);
  const [fullscreen,setFullscreen]=useState(false),[activity,setActivity]=useState(false);
  const selected=hotspots.find(h=>h._id===active)||null;
  const eligiblePano=Boolean(imageInfo&&imageInfo.w>=1024&&Math.abs(imageInfo.w/imageInfo.h-2)<.11);
  const isPano=eligiblePano&&pano&&!panoError;
  useEffect(()=>{setCamera({x:0,y:0,yaw:0,pitch:0,zoom:1});setImageInfo(null);setImageError(false);setPanoError(false);setPano(false);setActivity(false)},[image,sceneKey]);
  useEffect(()=>{if(eligiblePano&&cabIsPanoType(viewType)&&!panoError)setPano(true)},[eligiblePano,viewType,panoError]);
  useEffect(()=>{const listener=()=>setFullscreen(document.fullscreenElement===viewerRef.current);document.addEventListener("fullscreenchange",listener);return()=>document.removeEventListener("fullscreenchange",listener)},[]);
  const changeZoom=delta=>{setActivity(true);setCamera(c=>({...c,zoom:cabClamp(c.zoom+delta,1,2.5)}))};
  const pointerDown=e=>{if(!image||imageError||e.button!==0||e.target.closest("button"))return;gestureRef.current={id:e.pointerId,x:e.clientX,y:e.clientY,camera};setActivity(true);e.currentTarget.setPointerCapture?.(e.pointerId)};
  const pointerMove=e=>{const g=gestureRef.current;if(!g||e.pointerId!==g.id)return;const w=Math.max(1,e.currentTarget.clientWidth),h=Math.max(1,e.currentTarget.clientHeight);const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(isPano)setCamera(c=>({...c,yaw:g.camera.yaw-dx/w*125,pitch:cabClamp(g.camera.pitch+dy/h*85,-78,78)}));
    else {const max=Math.max(3,(g.camera.zoom-1)*40+3);setCamera(c=>({...c,x:cabClamp(g.camera.x+dx/w*100,-max,max),y:cabClamp(g.camera.y+dy/h*100,-max,max)}))}
  };
  const pointerUp=e=>{if(gestureRef.current?.id===e.pointerId)gestureRef.current=null};
  const handleKey=e=>{if(e.target!==e.currentTarget)return;const factor=e.shiftKey?2:1;let used=true;switch(e.key){
    case"ArrowLeft":case"a":case"A":setCamera(c=>({...c,yaw:c.yaw-12*factor,x:cabClamp(c.x+6*factor,-50,50)}));break;
    case"ArrowRight":case"d":case"D":setCamera(c=>({...c,yaw:c.yaw+12*factor,x:cabClamp(c.x-6*factor,-50,50)}));break;
    case"ArrowUp":case"w":case"W":setCamera(c=>({...c,pitch:cabClamp(c.pitch+9*factor,-78,78),y:cabClamp(c.y+6*factor,-50,50)}));break;
    case"ArrowDown":case"s":case"S":setCamera(c=>({...c,pitch:cabClamp(c.pitch-9*factor,-78,78),y:cabClamp(c.y-6*factor,-50,50)}));break;
    case"+":case"=":changeZoom(.18);break;
    case"-":case"_":changeZoom(-.18);break;
    case"0":setCamera({x:0,y:0,yaw:0,pitch:0,zoom:1});break;
    default:used=false}
    if(used){e.preventDefault();setActivity(true)}
  };
  const focusHotspot=h=>{setActive?.(h._id);setActivity(true);const fx=raw(h,"focus_x","focusX"),fy=raw(h,"focus_y","focusY"),fz=raw(h,"focus_zoom","focusZoom");
    if(fx!==""||fy!==""||fz!=="")setCamera(c=>({...c,x:fx!==""?cabClamp((50-N(fx,50))*.2,-35,35):c.x,y:fy!==""?cabClamp((50-N(fy,50))*.2,-35,35):c.y,zoom:fz!==""?cabClamp(N(fz,1.3),1,2.5):c.zoom}));
    if(isPano)setCamera(c=>({...c,yaw:(N(raw(h,"x","xPercent"),50)/100-.5)*360,pitch:(.5-N(raw(h,"y","yPercent"),50)/100)*150}));
  };
  const toggleFullscreen=()=>{const node=viewerRef.current;if(!node)return;if(document.fullscreenElement===node){document.exitFullscreen?.().catch?.(()=>{})}else{const res=node.requestFullscreen?.();res?.catch?.(()=>{})}};
  const title=T(fallbackTitle||alt||"Cabin view");
  return html`<div className="cab-card cab-smart-media"><div ref=${viewerRef} className="cab-immersive-viewer" tabIndex="0" role="region" aria-label=${`${title}. Drag to look around, scroll or use zoom controls, arrow keys to adjust camera.`} onPointerDown=${pointerDown} onPointerMove=${pointerMove} onPointerUp=${pointerUp} onPointerCancel=${pointerUp} onLostPointerCapture=${()=>{gestureRef.current=null}} onKeyDown=${handleKey} onWheel=${e=>{if(!image||imageError)return;e.preventDefault();changeZoom(e.deltaY>0?-.14:.14)}}>
    ${image&&!imageError?html`<div className="cab-immersive-frame">
      ${isPano?html`<${PanoramaCanvas} image=${image} yaw=${camera.yaw} pitch=${camera.pitch} zoom=${camera.zoom} onFailure=${()=>{setPanoError(true);setPano(false)}}/>`:html`<div className="cab-photo-plane" style=${{transform:`translate3d(${camera.x}%,${camera.y}%,0) scale(${Math.max(1.08,camera.zoom)})`}}><img className=${`cab-immersive-image ${activity||cabReducedMotion()?"":"cab-ambient-motion"}`} src=${image} alt=${alt} draggable="false" onLoad=${e=>{const im=e.currentTarget;setImageInfo({w:im.naturalWidth,h:im.naturalHeight})}} onError=${()=>setImageError(true)}/>${hotspots.map((h,i)=>html`<button type="button" className="cab-hotspot" key=${h._id||i} data-active=${h._id===active?"true":"false"} style=${{left:`${cabClamp(N(raw(h,"x","xPercent"),50),0,100)}%`,top:`${cabClamp(N(raw(h,"y","yPercent"),50),0,100)}%`}} aria-label=${T(h.label||h.title||`Cabin feature ${i+1}`)} onClick=${()=>focusHotspot(h)}>${i+1}</button>`)}</div>`}
    </div>`:html`<div className="cab-media-fallback cab-immersive-fallback"><div><strong>${imageError?"Unable to display this cabin image":title}</strong><span>${imageError?"The published cabin image could not be loaded.":fallbackCopy}</span></div></div>`}
    <div className="cab-viewer-top"><div className="cab-viewer-heading"><span>SKANDI CABIN EXPLORER</span><strong>${title}</strong></div><div className="cab-viewer-tools">
      ${eligiblePano?html`<button type="button" className="cab-glass-tool" aria-pressed=${isPano} onClick=${()=>{setActivity(true);setPano(!isPano)}} title="Use 360-degree projection only with equirectangular panorama photography">${isPano?"PHOTO":"360°"}</button>`:null}
      <button type="button" className="cab-glass-tool" onClick=${()=>changeZoom(-.2)} disabled=${!image||camera.zoom<=1} aria-label="Zoom out">−</button>
      <button type="button" className="cab-glass-tool" onClick=${()=>changeZoom(.2)} disabled=${!image||camera.zoom>=2.5} aria-label="Zoom in">+</button>
      <button type="button" className="cab-glass-tool" onClick=${()=>{setCamera({x:0,y:0,yaw:0,pitch:0,zoom:1});setActivity(false)}} aria-label="Reset view">↺</button>
      <button type="button" className="cab-glass-tool" onClick=${toggleFullscreen} aria-label=${fullscreen?"Exit fullscreen":"Enter fullscreen"}>${fullscreen?"↙":"⤢"}</button>
    </div></div>
    ${image&&!imageError?html`<div className="cab-viewer-instructions">${isPano?"Drag to turn · scroll to zoom":"Drag to explore · scroll to zoom"}<span aria-hidden="true">·</span> Arrow keys supported</div>`:null}
    ${selected?html`<div className="cab-hotspot-label" role="status"><strong>${T(selected.title||selected.label||"Cabin feature")}</strong>${T(selected.description||selected.summary||"")?html`<span>${T(selected.description||selected.summary)}</span>`:null}<button type="button" className="cab-hotspot-close" onClick=${()=>setActive?.("")} aria-label="Close feature detail">×</button></div>`:null}
  </div>${hotspots.length?html`<div className="cab-feature-rail" aria-label="Cabin features">${hotspots.map((h,i)=>html`<button type="button" key=${h._id||i} data-active=${h._id===active?"true":"false"} onClick=${()=>focusHotspot(h)}>${i+1}. ${T(h.label||h.title||"Feature")}</button>`)}</div>`:null}</div>`;
}

function CabinExplorer({bundle,aircraft,cabin,legacyClass}){
  const views=useMemo(()=>viewsFor(bundle,aircraft,cabin,legacyClass),[bundle,aircraft._id,cabin?._id]);const defaultView=views.find(v=>raw(v,"is_default","isDefault")===true)||views[0];const[viewId,setViewId]=useState(defaultView?._id||"");useEffect(()=>setViewId((views.find(v=>raw(v,"is_default","isDefault")===true)||views[0])?._id||""),[aircraft._id,cabin?._id]);const view=views.find(v=>v._id===viewId)||views[0];const canonicalHot=hotspotsFor(bundle,view);const hotspots=canonicalHot.length?canonicalHot:A(view?._legacyHotspots).map((h,i)=>({...h,_id:T(h.id||h.hotspotId)||`legacy-${i}`}));const[hot,setHot]=useState(hotspots[0]?._id||"");useEffect(()=>setHot(hotspots[0]?._id||""),[viewId]);const amenities=amenityItems(cabin,legacyClass);const desc=T(raw(cabin,"description","summary"))||T(raw(legacyClass,"summary"));
  return html`<div>${views.length?html`<div className="cab-view-strip">${views.map(v=>html`<button className="cab-pill" data-active=${v._id===view?._id?"true":"false"} onClick=${()=>transition(()=>setViewId(v._id))}>${v._label}</button>`)}</div>`:null}<div className="cab-grid"><${MediaStage} image=${view?._image||""} alt=${`${cabin?._name||"Cabin"} cabin view`} hotspots=${hotspots} active=${hot} setActive=${setHot} fallbackTitle=${cabin?._name||"Cabin explorer"} fallbackCopy=${views.length?"An image is not available for this view.":"No cabin imagery is currently published for this configuration."} viewType=${T(raw(view,"view_type","viewType"))}/><aside className="cab-card cab-pad"><h4 className="cab-title">${cabin?._name||"Cabin"}</h4><p className="cab-copy">${desc||"Cabin details will appear here when available."}</p>${amenities.length?html`<div className="cab-amenities">${amenities.map(a=>html`<span className="cab-amenity"><b>${a.label}</b>${a.value?` · ${a.value}`:""}</span>`)}</div>`:html`<div className="cab-empty" style=${{marginTop:"14px"}}><strong>Amenities are not available for this cabin.</strong><span>We do not infer cabin features that are not in the airline information.</span></div>`}<div className="cab-layout-note" style=${{marginTop:"14px"}}>${views.length?`${views.length} view${views.length===1?"":"s"} for this aircraft/cabin context.`:"Cabin views are not currently published."}</div></aside></div></div>`
}
function SeatExperience({aircraft,cabin,legacyClass}){const layout=configuredSeatLayout(cabin);const amenities=amenityItems(cabin,legacyClass);const[selected,setSelected]=useState("");if(!layout.length)return html`<div className="cab-grid"><div className="cab-card cab-pad"><div className="cab-empty"><strong>Cabin layout preview is not available.</strong><span>Seat positions, pitch, width and recline are not inferred. Seat availability is shown during booking.</span></div></div><aside className="cab-card cab-pad"><h4 className="cab-title">${cabin?._name||"Seat experience"}</h4><p className="cab-copy">${T(raw(cabin,"description","summary"))||"Published cabin information appears here when available."}</p>${amenities.length?html`<div className="cab-amenities">${amenities.map(a=>html`<span className="cab-amenity"><b>${a.label}</b>${a.value?` · ${a.value}`:""}</span>`)}</div>`:null}</aside></div>`;
  const rows=[1,2,3];return html`<div className="cab-grid"><div className="cab-card cab-layout"><div className="cab-layout-note"><strong>Cabin layout preview.</strong> This is an informational representation based on the published cabin layout setting, not a live seat map.</div><div className="cab-seatrows">${rows.map(r=>html`<div className="cab-row"><span className="cab-rowno">${r}</span>${layout.map((group,gi)=>html`<${React.Fragment} key=${gi}><span className="cab-seatgroup">${group.map(letter=>{const id=`${r}${letter}`;return html`<button className="cab-seat" data-active=${selected===id?"true":"false"} onClick=${()=>setSelected(id)}>${id}</button>`})}</span>${gi<layout.length-1?html`<span className="cab-aisle"></span>`:null}</${React.Fragment}>`)}</div>`)}</div><div className="cab-seatinfo"><strong>${selected||"Select a representative seat"}</strong><span>${selected?`${cabin?._name||"Cabin"} · availability, restrictions and pricing are shown during booking.`:"Choose a seat in the preview to see its cabin context."}</span></div></div><aside className="cab-card cab-pad"><h4 className="cab-title">Seat & cabin features</h4>${amenities.length?html`<div className="cab-amenities">${amenities.map(a=>html`<span className="cab-amenity"><b>${a.label}</b>${a.value?` · ${a.value}`:""}</span>`)}</div>`:html`<div className="cab-empty"><strong>Seat features are not available.</strong><span>Only configured cabin information is shown.</span></div>`}</aside></div>`
}
function Walkthrough({bundle,aircraft}){
  const scenes=useMemo(()=>scenesFor(bundle,aircraft),[bundle,aircraft._id]);
  const start=T(raw(aircraft,"walkthrough_start_scene_code","walkthroughStartSceneCode"));
  const initial=()=>scenes.some(s=>s._code===start)?start:scenes[0]?._code||"";
  const [code,setCode]=useState(initial);
  const [auto,setAuto]=useState(!cabReducedMotion());
  const [visible,setVisible]=useState(!document.hidden);
  const [hot,setHot]=useState("");
  useEffect(()=>{setCode(initial());setAuto(!cabReducedMotion());setHot("")},[aircraft._id]);
  useEffect(()=>{const onVisibility=()=>setVisible(!document.hidden);document.addEventListener("visibilitychange",onVisibility);return()=>document.removeEventListener("visibilitychange",onVisibility)},[]);
  const index=Math.max(0,scenes.findIndex(s=>s._code===code));
  const scene=scenes[index];
  const validCode=ref=>scenes.some(s=>s._code===ref&&s._code!==scene?._code)?ref:"";
  const nextCode=scene?validCode(T(raw(scene,"forward_scene_code","forwardSceneCode")))||scenes[index+1]?._code||"":"";
  const backCode=scene?validCode(T(raw(scene,"back_scene_code","backSceneCode")))||scenes[index-1]?._code||"":"";
  const hotspots=scene?sceneHotspotsFor(bundle,scene):[];
  const image=scene?T(raw(scene,"image_url","imageUrl","mobile_image_url","mobileImageUrl")):"";
  useEffect(()=>{setHot("")},[scene?._code]);
  useEffect(()=>{if(!auto||!visible||!nextCode||!image||cabReducedMotion())return;const id=window.setTimeout(()=>transition(()=>setCode(nextCode)),7200);return()=>window.clearTimeout(id)},[auto,visible,code,nextCode,image]);
  useEffect(()=>{if(!nextCode)return;const next=scenes.find(s=>s._code===nextCode);const url=T(raw(next,"image_url","imageUrl","mobile_image_url","mobileImageUrl"));if(!url)return;const preload=new Image();preload.src=url;return()=>{preload.src=""}},[nextCode,aircraft._id]);
  const visit=(target,manual=true)=>{if(!target||!scenes.some(s=>s._code===target))return;if(manual)setAuto(false);transition(()=>setCode(target))};
  if(!scenes.length)return html`<div className="cab-empty"><strong>No published cabin walkthrough is available for this aircraft.</strong><span>Cabin Explorer shows any available published cabin photography. Interactive walking requires linked walkthrough scenes configured for this aircraft.</span></div>`;
  const sceneTitle=T(scene?.short_title||scene?.shortTitle||scene?.title)||`Cabin stop ${index+1}`;
  return html`<div className="cab-smart-walk">
    <div className="cab-walk-overview"><div><span className="cab-walk-eyebrow">EXPLORE THE AIRCRAFT</span><h4>Walk through the cabin</h4><p>Move through published cabin scenes, look around each view, or follow the guided tour.</p></div>
      <div className="cab-walk-top-actions"><button type="button" className="cab-action" onClick=${()=>visit(initial())}>Start at entrance</button><button type="button" className="cab-action cab-action-primary" aria-pressed=${auto} disabled=${scenes.length<2||!image} onClick=${()=>setAuto(v=>!v)}>${auto&&nextCode?"Pause tour":auto?"Tour finished":"Start auto-tour"}</button></div>
    </div>
    <div className="cab-smart-walk-layout">
      <nav className="cab-walk-map" aria-label="Cabin tour stops"><div className="cab-walk-map-title">CABIN ROUTE <span>${index+1} / ${scenes.length}</span></div><div className="cab-walk-map-list">${scenes.map((s,i)=>html`<button type="button" key=${s._code||i} className="cab-walk-stop" data-active=${s._code===scene._code?"true":"false"} aria-current=${s._code===scene._code?"step":undefined} onClick=${()=>visit(s._code)}><span className="cab-walk-node">${String(i+1).padStart(2,"0")}</span><span><strong>${T(s.short_title||s.shortTitle||s.title)||s._code}</strong>${T(s.summary)?html`<small>${T(s.summary)}</small>`:null}</span></button>`)}</div><p className="cab-walk-map-footer">The route follows the published walkthrough sequence. Views may vary by aircraft configuration.</p></nav>
      <section className="cab-walk-stage" aria-label="Interactive cabin scene"><div className="cab-walk-scene-meta"><div><span>STOP ${String(index+1).padStart(2,"0")}</span><strong>${sceneTitle}</strong></div>${auto&&nextCode&&visible?html`<div className="cab-walk-autoprogress" role="progressbar" aria-label="Time until next cabin view"><i key=${scene._code}/></div>`:null}</div>
        <div className="cab-walk-scene-swap" key=${scene._code} onPointerDown=${()=>setAuto(false)}><${MediaStage} image=${image} alt=${T(scene.title)||"Aircraft cabin walkthrough"} hotspots=${hotspots} active=${hot} setActive=${setHot} fallbackTitle=${sceneTitle} fallbackCopy=${T(scene.summary)||"There is no published image for this stop."} sceneKey=${scene._code}/>${nextCode&&image?html`<button type="button" className="cab-aisle-move" onClick=${()=>visit(nextCode)} aria-label=${`Walk forward to ${T(scenes.find(s=>s._code===nextCode)?.title)||"next cabin stop"}`}><span aria-hidden="true">↑</span><strong>WALK FORWARD</strong></button>`:null}</div>
        <div className="cab-walk-navigation"><button type="button" disabled=${!backCode} onClick=${()=>visit(backCode)} aria-label="Move to previous cabin stop"><span aria-hidden="true">←</span><span><small>WALK BACK</small><strong>${backCode?T((scenes.find(s=>s._code===backCode)?.short_title)||(scenes.find(s=>s._code===backCode)?.title)||"Previous stop"):"Entrance"}</strong></span></button>
        <button type="button" className="cab-walk-next" disabled=${!nextCode} onClick=${()=>visit(nextCode)} aria-label="Move to next cabin stop"><span><small>WALK FORWARD</small><strong>${nextCode?T((scenes.find(s=>s._code===nextCode)?.short_title)||(scenes.find(s=>s._code===nextCode)?.title)||"Next stop"):"End of cabin"}</strong></span><span aria-hidden="true">→</span></button></div>
      </section>
    </div>
  </div>`;
}

function AircraftMap({aircraft,cabins,cabinId,setCabin}){const total=Math.max(1,cabins.reduce((n,c)=>n+Math.max(1,c._seats),0));let y=95;const zones=cabins.map(c=>{const h=Math.max(38,(Math.max(1,c._seats)/total)*245);const z={c,y,h};y+=h;return z});return html`<div className="cab-grid"><div className="cab-card cab-map-card"><h4 className="cab-title">Cabin layout overview</h4><p className="cab-copy">Illustrative nose-to-tail orientation generated from the configured cabin records. It is not an engineering diagram.</p><svg className="cab-map-svg" viewBox="0 0 360 470" role="img" aria-label="Illustrative aircraft cabin orientation"><path d="M180 18c-31 0-53 56-58 126l-7 183c-2 58 26 112 65 125 39-13 67-67 65-125l-7-183C233 74 211 18 180 18Z" fill="#e7eef2" stroke="#9db4c5" stroke-width="2"/><path d="M121 218 30 282l8 22 84-28M239 218l91 64-8 22-84-28" fill="#d9e5eb" stroke="#9db4c5" stroke-width="2"/>${zones.map(({c,y,h})=>html`<g className="cab-zone" data-active=${c._id===cabinId?"true":"false"} onClick=${()=>setCabin(c._id)} onKeyDown=${e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setCabin(c._id)}}} role="button" tabIndex="0" aria-label=${`Select ${c._name}`}><rect x="137" y=${y} width="86" height=${h-3} rx="14" fill=${c._id===cabinId?"#9de0e5":"#f9fbfc"} stroke=${c._id===cabinId?"#5fc7cf":"#bfd0dc"}/><text className="cab-zone-label" x="180" y=${y+h/2}>${c._name}</text></g>`)}</svg><div className="cab-map-note">Cabin-zone length is proportional to configured seat counts. Door, galley, lavatory and wing relationships appear only when configured.</div></div><aside className="cab-card cab-pad"><h4 className="cab-title">Cabins</h4><div className="cab-cabin-list">${cabins.map(c=>html`<button className="cab-cabin-card" data-active=${c._id===cabinId?"true":"false"} onClick=${()=>setCabin(c._id)}><strong>${c._name}</strong><span>${[c._code,c._seats?`${c._seats} seats`:""].filter(Boolean).join(" · ")}</span></button>`)}</div></aside></div>`}
function App({bundle,airline}){
  useMobile();const aircrafts=useMemo(()=>A(bundle?.aircraft).map(normalizeAircraft),[bundle]);const[aircraftId,setAircraftId]=useState(aircrafts[0]?._id||"");const aircraft=aircrafts.find(a=>a._id===aircraftId)||aircrafts[0];const cabins=useMemo(()=>aircraft?normalizeCabins(bundle,aircraft._id):[],[bundle,aircraft?._id]);const[cabinId,setCabinId]=useState(cabins[0]?._id||"");useEffect(()=>setCabinId(cabins[0]?._id||""),[aircraft?._id]);const cabin=cabins.find(c=>c._id===cabinId)||cabins[0];const[mode,setMode]=useState(()=>{const first=aircrafts[0];if(!first)return"overview";if(scenesFor(bundle,first).some(s=>T(raw(s,"image_url","imageUrl"))))return"walk";if(A(bundle?.views).some(v=>T(raw(v,"aircraft_id","aircraftId"))===first._id))return"cabin";return"overview"});const legacy=legacyData(airline),legacyClass=legacyClassFor(legacy,cabin);if(!aircraft)return html`<div className="cab-root"><style>${css}</style><div className="cab-shell"><div className="cab-empty" style=${{margin:"18px"}}><strong>Aircraft information is not currently available.</strong><span>The airline guide remains available above.</span></div></div></div>`;const modes=[["overview","Overview"],["cabin","Cabin Explorer"],["seat","Seat Experience"],["walk","Walkthrough"],["map","Aircraft Map"]];return html`<div className="cab-root"><style>${css}</style><section className="cab-shell"><header className="cab-top"><div className="cab-kicker">SKANDI · Aircraft & Cabin Explorer</div><h3>${T(airline?.name||airline?.title||aircraft.airline_code||"Airline")} · ${aircraft._name}</h3><p>Explore the aircraft and cabin experience. Aircraft substitutions can occur, and seat availability is shown during booking.</p></header><div className="cab-selectors"><div className="cab-aircraft-strip">${aircrafts.map(a=>html`<button className="cab-pill" data-active=${a._id===aircraft._id?"true":"false"} onClick=${()=>transition(()=>setAircraftId(a._id))}>${a._code||"Aircraft"} · ${a._name}</button>`)}</div><div className="cab-mode-strip">${modes.map(([id,label])=>html`<button className="cab-pill" data-active=${mode===id?"true":"false"} onClick=${()=>transition(()=>setMode(id))}>${label}</button>`)}</div>${cabins.length?html`<div className="cab-cabin-strip">${cabins.map(c=>html`<button className="cab-pill cab-cabin" data-active=${c._id===cabin?._id?"true":"false"} onClick=${()=>transition(()=>setCabinId(c._id))}>${c._name}${c._code?` · ${c._code}`:""}</button>`)}</div>`:null}</div><div className="cab-body">${mode==="overview"?html`<${Overview} aircraft=${aircraft} cabins=${cabins} cabinId=${cabinId} setCabin=${setCabinId}/>`:mode==="cabin"?html`<${CabinExplorer} bundle=${bundle} aircraft=${aircraft} cabin=${cabin} legacyClass=${legacyClass}/>`:mode==="seat"?html`<${SeatExperience} aircraft=${aircraft} cabin=${cabin} legacyClass=${legacyClass}/>`:mode==="walk"?html`<${Walkthrough} bundle=${bundle} aircraft=${aircraft}/>`:html`<${AircraftMap} aircraft=${aircraft} cabins=${cabins} cabinId=${cabinId} setCabin=${setCabinId}/>`}</div><footer className="cab-footer"><span>Aircraft and cabin information is provided for travel planning. The operating airline may change aircraft or configuration.</span><button type="button" onClick=${()=>navigate("/flights")}>Explore flights</button></footer></section></div>`
}
function mount(element,bundle,airline){if(!element)return;let root=roots.get(element);if(!root){root=createRoot(element);roots.set(element,root)}root.render(html`<${App} bundle=${bundle||{}} airline=${airline||{}}/>`)}
window.SKANDIOnboardReact={mount,version:"React 19.3 / SKANDI V12"};
window.dispatchEvent(new Event("SKANDI_ONBOARD_REACT_READY"));
const pending=window.__SKANDI_ONBOARD_PENDING__;if(pending){const el=document.getElementById(pending.elementId||"onboardReactRoot");if(el)mount(el,pending.bundle,pending.airline)}
</script>
</body>
</html>
```

## INFO / LOG — 2026-11-11

2026-11-11 — Active Travel Info source now incorporates the supplied baggage directory, mobile layout and cabin/walkthrough presentation; the historical payload below remains historical. The finder uses the canonical public airline projection and existing bridge. Page-specific Alexandra launcher removed. Source-tested; live Wix and inventory validation remain required.
