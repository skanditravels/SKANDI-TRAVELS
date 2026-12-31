# home

## INFO / LOG · 2026-12-31 · Nuitée search controls

Home now sends one `getHomeLivePrices` request for the displayed hotel and destination IDs. The backend resolves the published catalogue, batches up to 100 unique exact Nuitée mappings and assigns each destination its lowest eligible returned stay total. Direct hotel cards take priority, then the other destinations take turns. Unmapped hotels stay unpriced. This supersedes broad per-card location and hotel-name searches. Existing Duffel property IDs and configured flight-price baselines retain their original supplier.

The shared cache keeps only hotel IDs, amounts, currencies and timestamps for 10 minutes, or one minute for empty results. It separates dates, currency, market-derived nationality, party and room mix. A failed batch has a 20-second retry delay. The card labels the estimate and drops it on expiry. Checkout always uses a separate live selection. Destination suggestions still come from SKANDI and travelers can search standard rates by destination. No Nuitée Places, location discovery or Price Index endpoint is enabled. See [rollout and limits](../booking/README.md).

## INFO / LOG · 2026-12-31 · Nuitée Connect

The live price request includes market currency and language. Home and the embedded checkout share the existing placement and receiver. Hotel-only and package results use the [current hotel supplier flow](../booking/README.md). An active Nuitée hotel channel takes precedence over the older direct accommodation mapping. Card copy describes live hotel prices without assuming a particular supplier.

## INFO / LOG · 2026-12-30 · Checkout on Home

The public search, offers, traveler details, review, payment, confirmation and documents now use the same Home receiver. The hero stays mounted and is hidden while the customer is in checkout. Closing checkout removes the checkout DOM and restores the search. The bridge uses a new channel per journey, with a bounded ready handshake and no redirection for a Home search.

The builder resolves the inline page from the site map after validating the canonical Booking source. Home loads one copy of the global chrome and Alexandra widget. The widget receives a checkout flag only. Booking controls use scoped listeners and the mobile scroll area. Payment assets load on the payment step.

Deploy the Home and Booking controllers, the Explore, Our Destinations and Search controllers, the shared site map, booking search, booking host, Alexandra bridge and automation email configuration together with the new compiled Home. Keep both existing receiver IDs. No Wix layout or database changes are required for Home. See [Booking](../booking/README.md) for recovery and tests.

## Reference documents

- [HTML_REF/skandi/Home.md](references/skandi-home-md/README.md)
- [HTML_REF/skandi/Home Card Pricing.md](references/skandi-home-card-pricing-md/README.md)

## INFO / LOG — 2026-11-09

The active Home source is `skandi-home.{html,css,js}`. Flight-only From and To fields use the existing published location catalogue and debounced Duffel place suggestions through `Home.n73w8.js` and `travelReference.web`. Multi-airport cities and specific airports remain distinct through the booking handoff. The historical reference remains historical; no destination, hotel or package content ownership changes.

## INFO / LOG — 2026-11-11

2026-11-11 — Integrated the supplied Home mobile presentation and touch interactions into the canonical Home source. Traveler summaries derive from existing counters; calendar and search state remain with the existing Home flow. No message contracts or content owners changed. Source-tested; live Wix/provider validation remains required.

## INFO / LOG — 2026-11-27

The live desktop calendar opened behind the trust cards, and Wix Mobile Preview showed the fixed navigation covering Apply Dates. The calendar now expands below its date field, keeps its controls visible, and uses two months on wide screens and one on narrow screens. Apply saves the selected range. Closing the picker discards the draft. Search uses the complete selected range.

Hotels and SKANDI Collection now expose the same traveler and age controls as the other search tabs. Airport suggestions expand within the form on mobile and preserve the keyboard selection when provider results arrive. Distinct destinations that share an airport remain selectable. Home continues to send the selected trip to the existing `/booking` flow through `Home.n73w8.js`.

## INFO / LOG — Homepage and trip planning

Home at / opens on Flight + Hotel, with Flights and Hotels available alongside it. The calendar starts empty and commits only an applied date range. Travelers, ages, room count and applicable flight options share a single disclosure. SKANDI Collection links to its own published page, and the existing Signature form can reopen saved Signature searches.

A single discovery section uses published Inventory Control cards and suppresses duplicate titles and images. Each shown estimate includes its dates, travelers and eligible pricing basis. Media Control owns the hero image and editorial text through the public presentation bridge. VOY contributes at most one story from a published issue.

Home and Booking use the existing booking search handoff. A recent search keeps travel criteria for up to 30 days in the browser. A resumable draft stays in the same tab, and the cart capability stays private to Booking. Signed-in My Trips uses the existing account and booking ownership. Explore anywhere uses published destinations and opens a date draft for the chosen month and stay length. Its optional budget filters comparable live Flight + Hotel totals in Booking. Empty results let travelers try adjacent dates with the rest of their criteria carried forward.

The active receivers remain #htmlHome and #bookingFlowEmbed. The existing builder supplies these pages and the VOY reader. Wix runtime and live-provider behavior are verified separately from the build.

## INFO / LOG — Homepage design refresh

Home uses a full-width landscape and a single desktop row for the route, dates, travelers and search action. The calendar expands within the search form and closes an open traveler panel. On narrow screens the form flows into smaller rows and the traveler controls open inline. The editorial trip grid uses the same published inventory, with a full-card action for each trip. Continue planning, Explore Anywhere and the Velo message contracts keep their existing behavior.

The default hero is skandi-embeds/home/assets/skandi-home-aegean.webp, an original generated editorial landscape inspired by the Aegean coast. The image is illustrative. The published home-hero slot in Media Control takes precedence. The existing builder compiles the bundled WebP with the active Home source.

## INFO / LOG — Original homepage design restored

The original Home appearance from ef1cd50 is the visual baseline. The centered headline, existing photograph, Montserrat, SKANDI navy and cyan, rounded booking panel and trust cards are active again. The preceding full-width coastal image and horizontal booking row are superseded. Media Control can still supply the published hero and copy.

The date calendar and open traveler controls remain in the form. Customers apply a range explicitly and can recover a recent search or explore published trips. The search header restores the Collection entry and sends it to the existing Collection page. Published discovery data, pricing, saved searches and the current Home and Booking receivers use their established contracts.

## INFO / LOG — 2026-11-28

Home now shows one Inventory Control entity type at a time, with separate tabs for destinations, resorts, countries, hotels and published offer categories when present. The last browser-local search ranks matching cards among the published records. VOY has a dedicated card with the latest published issue cover and feature link. The Explore Anywhere form, Home resource links and duplicate footer link columns are superseded.

Home’s Flights tab and the package departure field show named airports with IATA codes and available geography. Package and Hotels destination fields show published places with region and country. Package flights use the destination’s configured search airport. The Home controller still uses the canonical inventory, VOY and Duffel facades. The wider flight search allows up to four connections per direction unless the traveler selects nonstop. The existing Home receiver loads the generated Git build.

Booking can refresh expired availability or return to the saved search on Home. Recent criteria stay in the current browser for up to 30 days. Offer IDs, cart capabilities and prices are excluded from those preferences. Live Wix and provider checks remain required after publication.

## INFO / LOG — 2026-11-30

Home uses the complete shared desktop customer footer, including its four navigation columns. This supersedes the November 28 decision to hide those columns on Home.

## INFO / LOG — 2026-12-01

Home’s trip search uses an 18 px minimum for location entries and traveler dropdowns on touch screens up to the mobile navigation breakpoint. This gives the embedded fields room above Safari’s focus-zoom threshold. Calendars, traveler counts and the booking handoff use their existing controls and messages. Verify field focus on a physical iPhone in the live Wix page.


## 2026-12-11 — Commercial discovery homepage

The original booking/search experience, master navigation and VOY card remain. Separate package, destination, hotel and local experience sections replace the mixed-entity shelf. Discovery supports inventory-backed travel interests, hotel collection filters, season information, and a maximum total budget in the selected currency using the existing Flight + Hotel search contract. Quick actions link to existing customer routes; SKANDI Club and Before Travel provide service entry points. Titles and editorial descriptions are registered with the existing Media Control website register. New interface strings are translated in EN/SV/NO/DA/FI; other locales use the English fallback.

Hotel thumbnails use the existing Master Page SVGs: collectionSelectBadge, collectionSignatureBadge and collectionExcelsiorBadgeGold. Classification is derived exclusively from current active catalog membership, not legacy hotel tier text. The same corner treatment is used on Home, Hotel List and Collection. Provider offers without confirmed inventory linkage are outside this change. Duplicate inventory IDs, titles and photo identities are excluded across Home shelves; the existing hero and VOY photo are reserved. Empty shelves are hidden. No fabricated prices, campaigns, or stock.

Deployment: merge through the normal checks/build workflow. Synchronize src/backend/SKANDI_CORE/homeContent.js, src/backend/SKANDI_CORE/destinationFlow.js, src/public/destinationContent.js and src/public/siteMap.js in Wix. Existing receivers, page bindings, masterPage.js and booking contracts stay unchanged. Live verification must include collection add/remove, all three SVGs, locale/currency switch, mobile layout, navigation and budget search.

Read-only inventory inspection: ten published hotels, eight current collection placements (three Select, five Signature), no published package entities. Package shelf will require eligible published inventory. No live data changes. Follow-up work: scheduled market campaigns, genuine last-minute/live fare calendar, member offers, consent-aware personalization, remaining locale translations, and badge support for externally sourced hotel results only when canonical identity can be verified.


## 2026-12-11 — The Store homepage promotion

The Store has a dedicated responsive advertisement between travel extras and SKANDI Club, separate from inventory cards. Manage it in Media Control → Website → Hero / Card / Ad Media Registry → Home → The Store — homepage advertisement → Store promotion. Choose Product / evergreen, Seasonal campaign, Special offer, or Hide advertisement; edit headline, description, CTA, optional exact public Store product ID, inclusive UTC start/end dates and a public Asset Library image with alt text. Publish the single media-slot record explicitly. Without a current published campaign, the default localized Store invitation appears. A published Hide advertisement record suppresses it for its date window. Special offers without a product ID open the Store sale filter; product IDs open the actual Store product page. Unavailable products show the existing unavailable state; prices and discounts are not copied into the promotion. The logo is the existing Master Page storeNavy asset. One campaign is configured at a time; this is not a multiple-campaign queue. No new schema, route registry, receiver or commerce owner. The current registry's record-save workflow applies; saving a draft of the same record removes the custom published promotion until republished. Verify publication, expiration, product and sale links in Wix Preview.

## INFO / LOG — 2026-12-28 · Home trip planner

The responsive Home layout follows the browser color scheme. The hero uses the active campaign, the Home hero slot, then the existing default image. This supersedes the earlier static hero and fixed shelf order. The SKANDI Collection and trip search use the existing customer routes. The campaign preview and conditional Home rendering require registered slots and published campaign data. Until then the existing Home hero remains in place.

Alexandra matches a request locally to published destinations and related cards. A suggestion opens editable controls. Only a confirmed search goes to Booking. The Flight + Hotel budget applies to the package. The map limit uses current accommodation totals in the selected currency. Missing, expired or flight-only prices cannot qualify for that limit.

The map reuses the destination land and overview scripts before Home. Cards can show up to six pictures when a gallery is provided. The current Home response supplies the primary image. The member view uses the existing trip and Club data when available. Home save controls stay hidden unless a member favorites list is supplied. The current controller only reads the trip summary. Test guests, signed-in customers, the date picker, mobile keyboard, stale quotes and campaign fallback before release.

<a id="seasonal-discovery"></a>

## INFO / LOG — 2026-12-28 · Seasonal discovery and hotel comparison

The active source stays in `skandi-home.{html,css,js}` at `/`. The hero, search, campaign imagery and Alexandra stay in place. Below the search, shortcuts target visible sections and the existing My Trips, flight status and support routes. Media Control retains the section copy, campaign visibility and ordering. The default order now brings experiences next to the stays. Hidden sections do not take a photo away from a visible card.

- Destination photos appear before the optional map. In-season suggestions use the local calendar month and published season ranges, including ranges across New Year. Month and interest choices can find another place category. Each grid still shows one type. Three cards appear first. Show all reveals the rest of the eligible Home records.
- Choose dates matches an inventory ID and place type to a search location. It opens Flight + Hotel with the configured airport, or Hotels for a hotel search or a place without a configured airport. Travelers still apply their own dates and submit the search. The discovery budget only filters current accommodation quotes.
- Guests and members can compare two hotels while Home is open. The comparison keeps only their IDs in memory, resolves them again on refresh and drops unavailable records. It shows prices together only for current exact-hotel quotes in the selected currency with matching dates, rooms and traveler details.
- Packages appear only when present. The 30-day departure filter requires a current dated charter package estimate. A booking deadline controls visibility, never the departure date. Dates without times remain inclusive through the UTC day.

The generated Home build uses the existing receiver, `#htmlHome`, `Home.n73w8.js`, `homeContent.web` and the existing master page. No Wix runtime, database or provider change is required. After merge, verify the generated build on main. Check the installed receiver, touch controls, live prices, signed-in trip state and campaign ordering on Wix before confirming release.
