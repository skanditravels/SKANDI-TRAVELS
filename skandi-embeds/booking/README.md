# Booking page source

## INFO / LOG · 2026-12-31 · Nuitée search controls

### Release dependency

This update adds a database prerequisite to the release sequence below. On an approved rollout, install [the usage migration](../../supabase/migrations/20261231160034_nuitee_usage_controls.sql) after the existing Nuitée stays migration and before switching the Velo runtime. Run [the usage test](../../supabase/tests/nuitee_usage.test.sql) with `psql -v ON_ERROR_STOP=1 -f supabase/tests/nuitee_usage.test.sql` only against an empty disposable PostgreSQL database. It creates test roles. Keep the existing Wix receivers. Verify in isolation that only the server role can run `nuitee_request_v1` and that Inventory Control reads the correct environment. A missing meter stops new requests. Reservation retrieval remains available during a meter outage.

### Which requests count

The initial allowance is 1,000 outbound `POST /hotels/rates` requests per UTC calendar month across Home, hotel and package search, room detail, Reservations and Inventory Control combined. Each batch uses one slot. An overnight arrival or another set of dates can require a separate request. The live and sandbox counters are isolated. Rotating the API key in the same mode keeps its count. Calls from outside this integration and traffic before installation are outside the counter. Reconcile those against the supplier dashboard before enabling traffic mid-month.

A short database transaction locks the environment settings and reserves a slot before sending. Failed and timed-out attempts still count. The lock is released before network I/O. The web host coalesces concurrent refreshes and room opens. Workers share pending claims and the public price cache. IDs, session-specific offers, encrypted selections and traveler details stay out of the usage tables except for exact public property IDs, prices, one-way request fingerprints and the administrator ID in the settings audit.

At the cap, current cached estimates can still display. New searches and room reads stop. Prebook, checkout verification, booking, retrieval and cancellation are counted separately and remain available. Book and cancel claims are retained for 24 hours after a successful or uncertain outcome. Always reconcile ambiguous supplier responses before another attempt. The existing cart payment and reservation protections remain in place.

Inventory Control → Hotels → open a property → Distribution → **Check usage** shows usage and warnings at 80% and exhaustion. System admins can set a new whole-number cap (zero pauses searches). Changes apply immediately and retain prior usage. Optional USD controls require both a conservative price per search and a monthly budget. The lower of the request cap and the calculated allowance wins. A price entered mid-month applies to all searches so far. Reducing it preserves previously reserved amounts. Leave both USD fields empty until a contractual amount is known. This is an estimate, and supplier billing can differ. See [Nuitée pricing](https://docs.nuitee.com/reference/api-pricing-usage-costs).

### Checkout verification

A fresh [prebook](https://docs.nuitee.com/reference/post_rates-prebook) verifies the same sealed offer before a new hotel or package payment intent and before an ALTEA purchase. A price, currency, room, board, fee, cancellation, tax or terms change requires a new selection. The server retains the replacement supplier hold without extending the original deadline. Older unverified carts must reselect a rate. Resuming an existing payment validates the payment reference and environment without creating another intent. A pending or completed booking still follows the reconciliation rules below.

## INFO / LOG · 2026-12-31 · Nuitée Connect

This entry supersedes the Duffel-only hotel instructions below. Home and the existing Booking controller share `bookingFlowHost.js`. General hotel searches, new hotel channels and the hotel part of packages use [Nuitée Connect](https://docs.nuitee.com/reference/post_hotels-rates). A specific `acc_` property, older Duffel results, quotes and reservations keep their original supplier. No automatic supplier substitution occurs on an error. Flights and cars continue through Duffel.

### Release sequence

1. Confirm this account has access to the Connect v3 hotel API and agency settlement. In an isolated Wix test site set `NUITEE_API_KEY` in Secrets Manager to the account's own sandbox key. Keep the existing `BOOKING_PAYLOAD_KEY` stable. Use Stripe test mode and Duffel test flights. A sandbox booking uses the supplier's simulated `ACC_CREDIT_CARD` payment method. Never put credentials in a receiver, GitHub or a browser.
2. After separate database approval, compare the current confirmed-cart trigger with migration `20261209233000`. Test and install [20261231160000_nuitee_stays.sql](../../supabase/migrations/20261231160000_nuitee_stays.sql) before taking bookings. It preserves the existing trigger binding and records the hotel supplier independently of the package flight. It changes no historical bookings. Run [the synthetic SQL test](../../supabase/tests/nuitee_stays.test.sql) only in an empty disposable database.
3. Deploy the matched Velo runtime after the normal branch review and builder workflow. Keep existing Home, Booking, Inventory Control and Reservations receivers. In Inventory Control, save a verified active **Nuitée** property channel with the exact Connect `lp…` ID for each SKANDI hotel to link. Check one published property, its availability and cancellation terms, an overnight package, the same guest mix with a different nationality and a failed authorization. Check the supplier dashboard, Stripe test capture and ALTEA for a single matching reservation. Explicitly check cancellation and subsequent reconciliation in the isolated environment.
4. For an approved production rollout set `NUITEE_API_KEY` to the production key and `NUITEE_PAYMENT_METHOD` to the exact method contracted for the agency (`WALLET`, `CREDIT` or `ACC_CREDIT_CARD`). Missing configuration stops booking. Match Stripe live mode and live flights. Verify hotel search and prebook before enabling real purchases. No live reservation is part of the automated tests.

### Selection and recovery

The server submits dates, location or exact property ID, market currency, lead guest nationality and one occupancy per room. Travelers can change the nationality on the results page. Adults are distributed across rooms before children and infants. Multiple rooms require a named adult lead in each. Published SKANDI content matches by exact property ID. Keep guest reviews separate from star ratings.

The [rate lookup](https://docs.nuitee.com/reference/post_hotels-rates) uses one search session through the room picker. Search selections expire locally after 20 minutes and room selections after 15. [Prebook](https://docs.nuitee.com/reference/post_rates-prebook) rechecks the entire party and total, room, meal plan, cancellation conditions and property charges. A 15-minute local ceiling also applies to a prebook, subject to earlier supplier expiry. These are selection limits, never guaranteed availability. Unsupported package-only, membership-required and property-pay-only rates are excluded. The hotel and flight amounts must have the same currency before a package can be sold. No exchange rate is assumed.

`nuiteeClient.js` owns credentials, endpoints and error handling. `nuiteeStays.js` signs and encrypts selections with the existing booking security service. The browser never chooses a settlement method or supplier price. Stripe authorizes the traveler amount first. [Booking](https://docs.nuitee.com/reference/post_rates-book) sends the guest leads, contact details and a stable client reference to Nuitée. Stripe capture follows supplier confirmation. Excluded property charges stay outside the online amount.

For a timeout, duplicate reference, unexpected reply, failed capture or incomplete package, verify the existing reservation and authorization before any new purchase. Look up the client reference `SK-<cart UUID>` for website orders. Staff orders use `SK-A-<rate selection suffix>`. In local IDs, `ntb_s_` and `ntb_l_` distinguish sandbox and live records. Use the value after the prefix for the supplier lookup. Customer cancellation requests go to support for fee and refund review. The linked staff cancellation operation requires an unexpired free window and leaves refund settlement for review.

Run `node --test tests/nuitee-booking.test.mjs tests/booking-guest.test.mjs` for the isolated API, authorization and frame tests. These simulate provider and payment responses. They do not certify account entitlements or a Wix publication.

## INFO / LOG · 2026-12-30 · Checkout on Home

This supersedes the standalone customer journey described below. New journey URLs use the Home path with a public cart or search reference and a step hint. Server checks still own access and determine the allowed step. A cart token stays in session storage. The Explore handoff no longer adds it to the query string.

Keep the old Wix Booking page and receiver for compatibility. It redirects old links to Home, forwarding only the public reference and step or edit hint. Existing payment callbacks can finish on the original host. New payments return to Home. No legacy HTML_REF component should replace the canonical triplet.

Run `node --test tests/home-checkout.test.mjs tests/booking-guest.test.mjs tests/alexandra-global.test.mjs` after installing the compiler dependencies. Before production use, check the published Home on desktop and mobile, edit a search twice, reload a saved cart, and verify confirmation and payment recovery in a controlled environment. No real payment is part of the automated tests.

## INFO / LOG · 2026-12-30 · Flight requests and hotel access

The mapper and Duffel Air adapter now send zero to two connections per direction, including for older saved searches. Explicit nonstop remains zero. This supersedes the four-connection default recorded on 2026-11-28. The package builder applies its display limits after checking the arrival date, departure date and currency. Each displayed package retains its lead flight.

When a complete package cannot be formed, a live component price can open a new single-product search through `BOOKING_SEARCH_COMPONENT`. The customer chooses the switch. Package budgets and unrelated fields are cleared. A failed Stays search can also show up to six public SKANDI hotel profiles for the selected place. `BOOKING_BROWSE_HOTEL` accepts only a current profile ID and uses its canonical Hotel List URL. Profiles have no sale price or cart action. Live rooms and packages require supplier access and a valid rate. On denial or throttling the backend skips the extra overnight lookup. No raw exception text is sent to customers.

Publish `src/backend/SKANDI_CORE/bookingMapper.js`, `duffelAir.js`, `customerBooking.js` and `src/public/bookingFlowHost.js` together after the normal embed build. The page controller, receiver, cart and payment contracts remain unchanged. Retest Flight + Hotel, Flights and Hotels on the public site.

## INFO / LOG · 2026-12-29 · Search recovery

The guided offer screen separates a failed supplier lookup from a valid empty result. A failure shows the route, dates and the affected services. Short fixed labels distinguish access, connection, timeout, date and location errors. Never render the original error message or provider response. Opening the booking URL without a search sends the customer back to Home via an explicit button and removes the stale loading state. The current Wix receiver and booking route stay in place.

## INFO / LOG · 2026-12-29 · Holiday builder

Keep `/booking` on `#bookingFlowEmbed` with `src/pages/Booking.e8twe.js`. The active triplet still compiles through the website builder. The Wix runtime changes are `src/public/bookingFlowHost.js` and `src/backend/SKANDI_CORE/customerBooking.js`. The page controller, web method permissions, receiver and payment provider configuration stay unchanged.

The host advertises journey 2. New offers collect travelers before optional baggage, transfer and seat choices. Hotel-only bookings bypass flight services. Older drafts retain their stored stage order. A new review stage is editable before the existing payment lock. An expired or unavailable room needs another selection. The host checks option IDs against the current search and the backend fetches the selected rate again before pricing. Flexible dates request two extra searches only when opened.

Published editorial content uses a unique accommodation ID match. Supplier inventory owns price, capacity, rate conditions and availability. Outbound arrival and return dates must agree with the quoted stay. The planner labels temporary service estimates and the server determines the amount shown for authorization.

Published transfer coverage is information only. The transfer service currently returns no sellable options. Tours, rental searches, insurance information and VOY open separately and never increase the payable total. Alexandra can open with an editable question. No payment, passenger or booking details are sent to chat by the booking page.

Check guests and members in Wix Preview with a test supplier account before release. Verify mobile keyboard and planner placement, room expiry, alternate flights, baggage, seat edits, canceled payment, redirect recovery, confirmation, calendar and document access. Use test payments only. Run `node --test tests/*.test.mjs` and `node scripts/build-skandi-app.mjs --fail-on-public` locally.

## INFO / LOG · 2026-12-16 · Document Creator workspace

For automatic C01, the shared edition service evaluates conditions on the confirmed cart and returns the matching language with eligible sections and visible fields. Document Creator test values do not enter checkout. Existing approval, signature, delivery and access checks still apply. This change neither issues new copies nor modifies the checkout receiver.

## INFO / LOG · 2026-12-16 · Document Creator language editions

Checkout records the site language. The existing documents step can renew access to a verified confirmation PDF or open the issued member copy after booking access checks. See [release notes](../../docs/releases/document-creator.md).

- **2026-12-14 UTC** Guest confirmation actions use the canonical help route. Member confirmations still open upcoming trips. No reservation or payment transition was added. See [email release and rollback](../../docs/email-templates/automation-release.md).

## 2026-12-12 — Optional travel cards

The member payment preparation path uses the existing Stripe client and existing authorized cart. Guests and single-use payments retain their regular flow. Checkout never creates a wallet. A member can start setup from My SKANDI → My Wallet → Travel cards. The optional portal and checkout session require the Wix secret `STRIPE_TRAVEL_WALLET_CONFIG` identifying a dedicated Stripe Billing Portal configuration for payment-method management only. Leave this unset until the appropriate environment and feature settings are approved. No provider configuration is committed here.

The server derives a scoped customer key from the authenticated Wix member ID. It rechecks the matching Stripe customer and refuses ambiguous or changed ownership. Lookup can lag after creation. Retry later if a new wallet is missing. An explicit portal request uses an idempotent customer create. Checkout checks the prepared intent and cart, then passes the short-lived CustomerSession to Stripe Elements for consent-based saving and eligible redisplay. Never persist browser session credentials. The optional flow cannot change the amount, capture or repeat a payment.

Before enabling, verify in Stripe test mode with the actual account and API version. Check portal add/remove and return to the private wallet, opt-in and opt-out, a second booking, customer isolation, redisplay eligibility, authentication challenges, a guest booking and temporary service loss. Verify that an intent mismatch blocks submission. Test Wix Store checkout independently. The travel session does not supply payment methods to Wix.

The passenger booking journey is one Wix page at `/booking` with one HTML component: `#bookingFlowEmbed`. Offer search, extras, hotel, transfer, traveler details, seats, payment, confirmation and documents are internal views rendered inside this embed. They are not separate Wix pages or separate HTML components.

## Canonical build input

- `skandi-booking-flow.html` contains all journey view markup and external script dependencies.
- `skandi-booking-flow.css` contains the full booking interface styling.
- `skandi-booking-flow.js` is the single merged journey runtime sidecar.

The `bookingFlow` entry in `src/public/siteMap.js` maps `/booking`, `#bookingFlowEmbed`, the existing Wix controller and this one source triplet. The builder compiles one page to `dist/booking/index.html`.

The Stripe.js dependency stays as a direct script include in the HTML source. The local JavaScript sidecar is supplied to the builder from Git; it is not a second Wix embed.

## Historical source

The former per-step files under `components/` and the duplicate merged copies under `html-ref/` are retained for provenance only. They are superseded by the canonical triplet above and are not individual routes, active Wix components or build inputs. The historical consolidated HTML is retained in the reference document below; it is superseded by the active triplet above.

The old `/offers` landing route is retired. Passengers now start or resume the complete booking journey at `/booking`.

## Reference documents

- [HTML_REF/skandi/Booking/README.md](references/skandi-booking-readme-md/README.md)

## Backend dependency and recovery

The booking web module loads the confirmation email service, which requires `@wix/automations`. The dependency, npm lockfile and Wix-generated dependency lock and metadata are kept at the repository root. The connected Wix runtime must resolve the dependency when the site is published; a Git build alone does not verify the published runtime.

When a search expires, the booking view provides a route back to Home. Provider failures are shown as unavailable rather than as an empty set of offers; partial results remain selectable and the search can be retried. The page keeps its existing `#bookingFlowEmbed` receiver and booking message contracts.

## Flight results — earlier implementation, superseded below

Flight-only results grouped offers by their complete, provider-identified itinerary and currency. Each outbound or return leg shows local times, duration, stops and available connection times. The customer opens flight details and selects a class and a provider-returned fare; the selected offer ID continues through the existing cart and price refresh. Round trips remain complete supplier offers: outbound and return flights from different offers are not combined.

When requested, the booking host asks the existing Duffel Air client for upsell offers. The backend refreshes the original offer, verifies the current search and exact segment identity, and excludes expired or mismatched alternatives. Airlines may not provide upsells or all cabins. Aircraft, operating carrier, meal details, baggage, conditions and estimated total CO₂ are displayed only when supplied; the CO₂ estimate covers all travelers on the whole offer. Search and booking must be tested in the published environment; prices can change when an offer is refreshed.

City and airport selection types travel with the existing search context. A city code may match a provider airport in that city, while a specifically selected airport must match that airport. The existing receiver and cart ownership boundary are unchanged.


## Flight results and Travel Planner — 2026-11-09

Flight-only results now show one outbound row per distinct flight and currency. Filters cover stops, available marketing airlines and available classes; sorting includes SKANDI suggestion, price, duration and departure. Selecting **Select Flights** opens the classes returned by the search and the existing upsell service in Economy-to-First order, initially selecting the searched class when available. Ticket cards show provider-supplied baggage, conditions and the complete-trip price. The class filter initially presents the chosen class and its price. Missing information is identified, not fabricated.

A round-trip outbound ticket is a client-side planning selection. Only return flights found in complete supplier offers with the same outbound flight, outbound fare, conditions and currency are shown. Selecting the return submits that real complete offer ID through the existing host and owned-cart/price-refresh validation. The initial outbound selection does not create an owned cart, reserve a flight or imply a standalone one-way price. The planner shows the lowest matching full-trip starting price, then the current cart quote and supplier-provided extras and seat prices as the customer proceeds. Extras and seats may be repriced during checkout; taxes already included in the cart total are not added again.

Recommendations consider distinct full itineraries and offering airlines in the search currency with known valid prices and total flight durations. A candidate must be within both the lowest-priced and fastest ten percent (rounded up, including ties) and belong to a published, active and customer-visible airline in the canonical inventory. Qualifying airlines rank Excelsior, Signature, Select, then Partner. The catalog supplies only airline code and tier to the search response; if classification data cannot be read or no flight meets all criteria, flights remain available and no suggestion is invented. Other currencies are not compared. The criteria are calculated across returned search results, not the airline's entire inventory.

The `/booking` controller, `#bookingFlowEmbed` receiver, route registry, authentication and cart message contracts remain unchanged. Git build results do not prove that Wix has loaded the changed backend or published the current receiver output. Test a real search and a complete checkout in the target Wix environment before claiming end-to-end validation.

## Guest booking and checkout safety — 2026-11-09

This section supersedes the earlier statement that booking authentication is unchanged. A customer may create a flight, hotel or flight-and-hotel cart without signing in. Signed-in carts remain scoped to their Wix member. A guest cart is scoped to a cryptographically random capability: its hash and seven-day expiry are stored in the existing cart payload, while the capability itself stays in the site's session storage. Every visitor-facing cart operation rechecks ownership. It is never sent to the embedded page or placed in a URL. The same browser tab can resume after reload or card verification; opening the booking in another tab or device does not confer access. A guest who loses the session must contact support with their booking reference. Standalone car rental remains on its existing member-only flow.

The traveler step restores the owner's saved details and booking contact; flight-only bookings no longer encounter an unrelated hotel screen, and the currently unconnected experiences screen is not presented. Payment, supplier ordering and reconciliation retain the existing server-side pricing and authorization checks. An atomic cart-state transition permits only one request to create an order; recovery requires supplier order metadata to match the cart and its payment. Package reconciliation does not finalize only its flight component. A supplier rejection only permits another payment attempt after cancellation of the previous authorization is verified; otherwise the booking remains in review. Editing is blocked while a payment session is active.

The existing SKANDI | Travel | Booking Confirmation Wix automation was a draft at the time of this change. Its trigger ID matches the configured SKANDI_BOOKING_CONFIRMATION_TRIGGER_ID secret, and its email action addresses the customerEmail trigger field. Its draft contact mapping and template were adjusted to match the actual confirmation payload and previewed with synthetic guest data. No message had been sent at that time. The guest email contains the confirmed itinerary, booking reference, price and any available fare-change/refund conditions; guest support links do not require a member account.

Guest payment is deliberately fail-closed until the confirmation automation is active and its end-to-end delivery has been verified. The backend requires the Wix secret SKANDI_GUEST_BOOKING_CONFIRMATION_READY to have the value true; an absent or different value prevents guest payment without affecting existing member checkout. Set that flag only after verifying the configured automation, recipient mapping, email content and delivery. Remove or reset it if confirmation delivery is no longer reliable. The site already has the #bookingFlowEmbed receiver; this change does not require a new HTML component. A GitHub build or an email preview does not verify the published Wix runtime, Stripe, Duffel, or actual email delivery.

### Deployment verification — 2026-11-09

The booking source was merged and the Wix site was published after the successful repository build. The booking confirmation automation was activated. A direct email-template test with fictional guest data was received at the site contact address and rendered the booking reference and traveler details.

A direct Wix REST custom-trigger test returned `FAILED_PRECONDITION` (HTTP 428); the separate test-mode activation did not establish delivery through the published Velo backend. This does not establish why the trigger failed or whether Wix's site runtime behaves identically. Keep `SKANDI_GUEST_BOOKING_CONFIRMATION_READY` unset until a synthetic guest test from the published Velo runtime confirms the complete trigger-to-recipient path. The live Stripe and supplier checkout paths also require separate verification. No real booking or charge was made during this test.

Wix's generic automation validator reported warnings that `customerEmail` and other mapped email fields are absent from the static trigger schema. The custom trigger's builder-defined payload may be handled separately; the warnings and their relationship to the rejected REST trigger require runtime investigation rather than an assumed fix.

### Confirmation follow-up — 2026-11-09

A follow-up formats `bookingDate` as `YYYY-MM-DD` and `confirmationDate` as a UTC timestamp without fractional seconds, matching the formats accepted by the configured trigger; invalid dates are omitted. With those formats, both a direct Wix trigger request and a synthetic backend-only Velo test returned successfully. Trigger acceptance is not proof of email delivery. The separate template test was received, but no delivery of a trigger-generated synthetic confirmation was verified. Wix reported the test recipient's deliverability status as `BOUNCED`; the cause has not been established. The temporary diagnostic was removed after testing. Keep the guest-payment readiness secret unset until a trigger-generated confirmation reaches an approved recipient and the published booking flow is verified.

## INFO / LOG — 2026-11-11

2026-11-11 — Integrated the supplied mobile progress header, responsive layout and collapsible filters/planner into the existing single booking flow. The controls reflect the existing journey and do not own a second cart or alter payment/provider contracts. Source-tested; actual Wix, Stripe, Duffel and confirmation delivery require live verification.

## INFO / LOG — 2026-11-28

The existing customer booking mapper and Duffel Air adapter accept up to four connections per flight direction by default. The explicit nonstop option is passed as zero. Previously selected and newly refreshed supplier offers are checked for expiration before checkout. BOOKING_SEARCH_AGAIN refreshes the active search or opens Home with the existing saved criteria. The restart action is offered on applicable pre-payment errors. Cart ownership and the existing #bookingFlowEmbed receiver remain in effect. Live Wix and Duffel verification remains required.
