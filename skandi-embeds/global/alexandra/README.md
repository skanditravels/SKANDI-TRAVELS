# Alexandra public chat

The public master controller owns the Wix HTML component `#skandiAlexandraGlobalEmbed`. The component uses the same `skandi-alexandra-chat.html`, `.css` and `.js` as the Help Center. When the sitewide component is available, the Help Center button and the mobile menu open that conversation.

## INFO / LOG — 2026-12-28 · Optional OpenAI agent

Alexandra keeps the current global chat, Help Center, portrait, greeting, Quick help and support form. The public master page still excludes internal routes. LiveKit remains the default. The earlier Wix AI launcher notes describe an older transport. The member-only Duffel Assistant is independent.

### How it works

The shared chat advertises `agentText` in `SUPPORT_CHAT_READY`. The public bridge calls `customerSupport.web.startAlexandraChatSession` for new supported chats. Older widgets and existing LiveKit resume tickets keep using `startAlexandraLiveKitSession`. Human conversations still use LiveKit. The former Wix AI methods remain available for compatibility.

The new mode is `ALEXANDRA_AGENT`. The bridge accepts `SUPPORT_CHAT_AGENT_MESSAGE` from its current widget and returns `SUPPORT_CHAT_AGENT_REPLY` or a matching error. `sendAlexandraAgentMessage` validates a signed, identity-bound continuation. Only the master bridge holds that continuation in memory. It is not passed to the iframe or written to browser storage. A full document reload can restore the visible conversation and draft, but starts fresh AI context. The agent receives no previous LiveKit messages, member profiles, support forms, case data, page paths or raw Inventory records.

The backend uses the OpenAI Responses API with `gpt-5.4-mini`, strict function definitions, a structured final response and `store: false`. The input consists of instructions, a public page category, locale, new chat text, up to four earlier exchanges from that agent session, and the necessary public results. The filter blocks common personal identifiers and credentials. Free text can still contain personal information. Review data handling and retention before activation.

- `search_travel_info` uses the same public information and Inventory projection as the authenticated LiveKit Travel Info gateway. The gateway still checks its bearer token before calling the shared query.
- `find_places` uses the published destination catalog, localized descriptions and selected hotel details. It cannot quote prices or reserve rooms.
- `check_flight_status` checks a traveler-supplied flight number against Flight Status. It returns matching flights and the provider lookup timestamp. The closest reported flight may be for a different day.

Each response can suggest one named action. Only the traveler can navigate or open a support request. Checkout suppresses navigation. The tools cannot access private trips, send messages, submit forms, modify bookings, take payments or issue refunds.

### Configuration and rollback

Leave `SKANDI_ALEXANDRA_PROVIDER` unset or set to `livekit` to stay on LiveKit. No credential is needed for an offline build. When an authorized rollout is planned, use Wix Secrets Manager on the target environment.

1. Add a dedicated project API key as `SKANDI_ALEXANDRA_OPENAI_API_KEY` and an independent high-entropy random signing value of at least 32 characters as `SKANDI_ALEXANDRA_OPENAI_SESSION_SECRET`. Never paste these values into the embed, client code or GitHub.
2. Install the updated backend, public bridge and standalone chat together. The existing Help Center, My Profile and Store receivers consume the compiled shared widget after the main build. Leave their receivers in place.
3. Review provider permissions, costs, rate limits, alerts, privacy disclosures and retention. Test signed-out and signed-in use on an isolated Wix site. To opt in, set `SKANDI_ALEXANDRA_PROVIDER` to exactly `openai` last. A missing key or invalid signing secret after opt-in returns an unavailable state.
4. Verify baggage, destination, hotel and flight queries, missing data, drafts, identity changes and the support form in all five languages. Confirm a form opens only on click, checkout remains on the page and internal pages hide the chat. Do not submit a production support case for testing.
5. To roll back, set the selector to `livekit` or remove it. New chats use LiveKit. Existing direct turns recheck the switch and stop when disabled. Reconnect deliberately. An unsuccessful turn is never resent automatically.

Each signed session lasts up to 30 minutes or 20 successful turns. Each turn allows three tool calls, up to four model requests and an 11-second response loop. Additional replay, concurrency and traffic limits operate per Wix worker. They are not an account-wide spending cap. The site does not log raw provider errors or conversation text in this agent module.

Provider references include [function calling](https://developers.openai.com/api/docs/guides/function-calling), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and [data controls](https://developers.openai.com/api/docs/guides/your-data).

## Wix Studio installation

1. Sync the tested GitHub code to the SKANDI TRAVELS Wix site. Install the complete standalone `skandi-alexandra-chat.html` from the Wix installation ZIP in the existing `#skandiAlexandraGlobalEmbed`, or create an HTML Embed Code component with that ID if it is absent.
2. Place the component directly in a dedicated global section named **Alexandra Chat**. Use **Global Sections → Add to More Pages** for customer pages and templates that accept it. Include the section in new public templates. My Club Profile, Store checkout and Store order confirmation can use the same chat through their existing universal receivers if Wix refuses the shared section. Wix hosts its separate native payment checkout outside the page editor. Keep the section and component visible at all breakpoints and retain their default positioning. The master applies Wix custom classes to the section and `src/styles/global.css` anchors it in the viewport and resizes the iframe. Keep the existing Help Center receiver and component ID.
3. Preview and test Home, Travel Info, the Help Center, a destination, Booking, and a native Stores page on desktop and mobile. Start one chat, switch pages, minimize and reopen it, and check that a draft and the same room survive. Check that the panel stays hidden on RIA INTRA and ALTEA. Publish the site after Wix preview validation and deployment approval.

## LiveKit conversation lifecycle

While the shared widget stays mounted, it keeps the active LiveKit connection and receives replies even when minimized. If Wix recreates the widget, the same browser tab restores the open state, draft and recent transcript. The backend uses a signed one-hour ticket to rejoin the original active room and reuses the customer's existing case for a live handoff. An ended room shows a reconnect message and preserves the visible transcript. LiveKit streams are real time, so a full reload can miss a reply that was transmitted while disconnected. The tab cache clears when the active Wix identity changes.

Alexandra receives text through the existing LiveKit stream and joins without subscribing to media tracks. The widget keeps its support-request form. The launcher and chat header share one portrait made from the existing Alexandra clip with its white backdrop removed. The still version follows the browser’s reduced-motion preference.

The compact launcher places the portrait in front of the rounded top and behind the navy band with Alexandra’s name.

The greeting appears once per browser tab session, after a short delay. Clicking it opens the chat, and the X dismisses it. Opening chat before the greeting, dismissing it, or navigating after it appears prevents another greeting in that tab, including after a reload.

## Reference documents

- [HTML_REF/skandi/Alexandra Global Launcher.md](references/skandi-alexandra-global-launcher-md/README.md)
- [HTML_REF/riaintra/Alexandra Chat.md](references/riaintra-alexandra-chat-md/README.md)
- [HTML_REF/riaintra/Alexandra Global Launcher.md](references/riaintra-alexandra-global-launcher-md/README.md)

## Change log

- 2026-11-27 — Wix Preview preserved an unsent draft from Home to Travel Info and showed the opened iframe clipped to its editor size. The containing Wix Section now owns the chat sizing. Wix moves a page-pinned element out of its global section, so keep the HTML component attached to the dedicated section.
- 2026-11-27 — Wix Studio returned an invalid section index for My Club Profile, the custom Store checkout and its order confirmation. These three pages compile the same Alexandra component into their existing receivers. The master accepts chat messages from the registered page component and prefers the global section when it is available.
- 2026-11-27 — Changed the widget to text-only playback, removed its human-chat button and added the frameless portrait and session greeting. The existing `#skandiAlexandraGlobalEmbed` needs the regenerated standalone HTML. The Help Center and other compiled receivers pick up the shared source in the website build.
- 2026-11-27 — Added the rounded launcher and foreground name band that overlap the moving portrait. Replace the HTML in `#skandiAlexandraGlobalEmbed` with the regenerated installation file.

- 2026-11-28 — The public launcher greeting asks “Where would you like to go next?” and updates from the current site language. The one-greeting-per-tab lifecycle and the existing support conversation are preserved. Update the standalone HTML in #skandiAlexandraGlobalEmbed. Compiled pages use the shared source from the website build.
