# Alexandra public chat

## INFO / LOG — 2026-12-31 · Market language

The public market choice updates the welcome text, prompts, controls and language used for SKANDI lookups. The website sends the selected language with each LiveKit agent turn, including in an existing room. An explicit request for another reply language takes precedence until a market change. The visitor can write in another language without changing markets. The visible chat and saved site transcript retain the original message. Staff replies and telephone conversations keep their current routing.

The LiveKit Agent Builder instruction for `alexandra-prod` recognizes the `[SKANDI website · reply in …]` prefix as a language preference. It grants no access or permission. Site lookups, bookings, account checks and support actions retain their existing authorization. Check the rule if publishing an older agent version.

## INFO / LOG — 2026-12-29 · Mobile text entry

On mobile, opening or returning to chat and opening Quick help leave the keyboard closed until the visitor chooses a field or an editable prompt. The shared public shell and the standalone chat stylesheet set the mobile input size before focus. Manual zoom does not resize the chat a second time. The startup focus timer leaves a tap on the composer alone. Test with an existing draft, a newly opened chat, Quick help, and the support form in portrait and landscape.

## INFO / LOG — 2026-12-28 · Website hotel cards and chat

The welcome panel introduces Alexandra in the selected customer language. Existing LiveKit text and silent subscription settings still apply. The website instructions in Agent Builder should use the traveller’s previous words, accept incomplete plans, ask one useful question when necessary and avoid Markdown. A destination is enough for hotel discovery. Ask about dates and occupancy when the traveller needs availability.

| Client tool | Read-only website contract |
| --- | --- |
| `find_skandi_hotels` | String arguments `place` (a single geographic name), `hotel` (optional property name) and `preferences` (optional comma-separated center, airport, beach, pool, spa, family, quiet, boutique). Supply a place or named property. Call again for changed criteria. |
| `search_website_info` | One public `query` string for the website’s Travel Info page. This supersedes using the HTTP tool in the web widget. The existing authenticated gateway and secrets remain in place for other channels. |

Both client tools need Silent off and a connected website participant. They return `ok`, source, results and the number of cards rendered. Treat a failed read separately from an empty list. Use only returned facts. Never infer price, availability or a verified policy from a missing result. No hotel names from general knowledge.

The existing master routes `SUPPORT_CHAT_LOOKUP` and `SUPPORT_CHAT_LOOKUP_RESULT` through the selected public widget instance. Explore’s public catalogue, presentation helper and media rules supply up to three cards. Recorded centre distance up to 2 km or beach distance up to 0.5 km takes precedence over descriptive cues. Show the actual distance when recorded. Thumbnail failure tries a second photo of the same property, then leaves the text and action. The Wix host alone resolves a `SUPPORT_CHAT_OPEN_HOTEL` selection to a previously issued detail path. Checkout keeps the results on the page. Cards and links are temporary, only chat text is restored on navigation.

Publish `src/public/alexandraGlobalBridge.js`, `src/public/alexandraHotels.js`, `src/public/alexandraTravelSearch.js` and `src/backend/SKANDI_CORE/alexandraTravelInfo.js` together. Existing receivers load the generated widget. No permission or inventory changes are required. Test “hotels in Stockholm” then “a city center” and “actually by the airport”. Check the hotel detail page, the no-match case, a failed photo, timeout, checkout, sign-out, and a public airline query. A standalone agent simulation cannot exercise these browser tools.

## INFO / LOG — 2026-12-28 · LiveKit widget delivery

The public widget waits for the dispatched agent and its output before reporting **Connected**. The browser can join the room well before the agent. A message sent during that wait stays in the composer and goes out once when the agent is ready. Editing the draft cancels the queued send. Reconnecting never replays a transmitted question.

For this Agent Builder pipeline, keep `autoSubscribe: false` and selectively subscribe to the **agent participant's microphone publication**. This is the agent's outgoing synthesized audio, which [LiveKit synchronizes with text](https://docs.livekit.io/agents/multimodality/text/). The widget never attaches the track to a player, requests the visitor's microphone, or subscribes to other participants. This supersedes the earlier advice to skip every subscription. Human support and direct OpenAI use their own existing paths.

Check both a fresh dispatch and a resumed room. Send a short greeting while the agent starts, then ask a second question. Verify one outgoing `lk.chat` message per send and one visible bubble per incoming `lk.transcription` stream, including while minimized. A stalled connection offers a retry after 40 seconds. A reply with no progress for 30 seconds also offers a retry. A text simulation skips the audio track and cannot verify this delivery path.

The standard GitHub receivers pick up the rebuilt public pages. This change needs no Wix page, backend or receiver replacement. A separately installed standalone HTML panel does not fetch the compiled widget.

## INFO / LOG — 2026-12-28 · LiveKit text replies

Production `alexandra-prod` now uses Agent Builder’s `pipeline` mode with `openai/gpt-5.4-mini` through LiveKit Inference and reasoning effort `none`. Keep the automatic spoken greeting off and background audio set to `none`. The existing website supplies the visual welcome. The instructions, tool definitions, dispatch name, Wix provider and widget are unchanged. The earlier tools-only rollout below is historical.

The previous realtime session received a typed message as its spoken greeting stopped, then produced no answer for 64 seconds. Version `abv_5a14xph7u7u` returned two text replies in one LiveKit text simulation. The first reply correctly disclosed that Travel Info was unavailable. The lookup returned HTTP 403. A conversational pass does not establish a successful lookup or a reply rendered in a browser.

Check the three paths separately after deployment.

1. Start a fresh public chat. Confirm a visitor message in the room, a nonempty agent message in the transcript and one visible answer in the widget. A connected room alone only confirms transport.
2. For a public Travel Info question, verify that the tool returns the matching published item. On HTTP 403, check the deployed endpoint, header template and shared gateway credential in both secure stores. The presence of both names cannot confirm equal values. Keep gateway authorization enabled and credentials out of prompts, logs and source.
3. Test the optional support form on the website with synthetic details and close the draft without submitting it. The provider simulation cannot exercise the Wix form.

## INFO / LOG — 2026-12-28 · LiveKit restored

Wix selected `livekit` through `SKANDI_ALEXANDRA_PROVIDER` for new chats. The optional direct agent and its configuration remain available. The AX references below apply only to direct OpenAI replies. The production Agent Builder deployment changed its tools only. No receiver or site code change is needed for that switch.

Wix explicitly dispatches `alexandra-prod` in the existing LiveKit project. Keep the widget's visitor text on `lk.chat` and plain agent replies on `lk.transcription`. The original no-subscription setting was superseded by the selective subscription above. After a change, verify a fresh room has a connected visitor and an agent before testing the tools.

| LiveKit action | Website contract |
| --- | --- |
| HTTP tool `search_travel_info` | Send a JSON POST to `https://www.skanditravels.com/_functions/alexandraTravelInfo` with required strings `query` and `locale`. Set `Authorization` to `Bearer {{secrets.SKANDI_ALEXANDRA_GATEWAY_TOKEN}}` and `Content-Type` to `application/json`. Keep Silent off. Use only public names and topics. |
| Client tool `open_support_form` | Open a draft after the traveler requests or accepts the form. Optional strings are `category`, `subject` and `message`. The traveler reviews and submits the draft. Keep Silent off. |

Use the same gateway credential in the agent and Wix secret stores. Never paste a raw credential or an instruction to insert a token into the HTTP header. The former `open_login`, `open_my_booking` and `open_travel_support` callbacks have no matching handlers in this widget. Use the existing My profile and My trips navigation. Leave human handoff and case writes outside this agent configuration.

Verify a published airline result and opening the baggage support form without submitting. If the room cannot connect, distinguish WebSocket signaling from the WebRTC peer connection. Check a 403 from the lookup separately against the shared gateway configuration. See [Agent Builder](https://docs.livekit.io/agents/start/builder/), [text streams](https://docs.livekit.io/agents/multimodality/text/) and [connection troubleshooting](https://docs.livekit.io/deploy/admin/firewall/).

## INFO / LOG — 2026-12-28 · Direct replies in Wix

Opening the chat verifies local settings and creates a signed session. Only a normal message tests a provider reply. The backend uses `wix-fetch` and enforces its 11-second deadline even when `AbortController` is absent. A delayed result cannot start another model or tool request after the timeout. Failed turns preserve the draft and require a deliberate retry.

If a reply fails, match the short reference in the widget to the `[Alexandra]` warning in Wix Logs at the time of the attempt. The log contains only the category, reference and numeric HTTP status (0 when none was recorded). A reference identifies a category shared by similar failures. Never request a customer's transcript or an API key.

| Reference | Check |
| --- | --- |
| AX-01 | Check the key and independent signing secret in the active Wix environment. |
| AX-02 | Verify Wix backend connectivity to the Responses endpoint. No HTTP response was received. |
| AX-03 | Check API authentication and any project IP restrictions. |
| AX-04 | Check project permissions, regional availability and permission to write Responses. |
| AX-05 | Verify the project can use the configured model. |
| AX-06 | Review the API credit balance and organization, project or key usage limits. |
| AX-07 | Check rate limits and retry later. |
| AX-08 | Check the HTTP status, request schema and supported model parameters. |
| AX-09 | Check provider availability and the HTTP status. |
| AX-10 | The local deadline expired or the provider reported a timeout. |
| AX-11 | The provider response was incomplete, unreadable or refused. |
| AX-12 | The answer failed format, source or safety checks. |
| AX-13 | Check tool arguments, call limits and eligible public sources. |
| AX-99 | Investigate an unexpected backend failure using an isolated test. |

Publish the updated backend and bridge together after the main build. Existing page receivers load the widget automatically. In a new signed-out session, send a simple greeting, then ask about a published airline. Verify the reply and source. If there is no reference on a failed turn, check the published versions, session and Wix web method delivery.

## INFO / LOG — 2026-12-28 · Public page coverage

The builder includes one Alexandra component in each public page. This supersedes the earlier instructions to add a Wix section to every customer template. Existing page receivers, including the Home receiver, load the widget with their page. No separate Alexandra HTML installation is needed for those pages.

- `src/public/siteMap.js` adds the same component to the registered public pages, including Booking and the Store. Aliases use their canonical build. Staff logins, RIAINTRA and ALTEA are excluded. Flight Status hides the launcher in kiosk mode.
- `masterPage.js` and `alexandraGlobalBridge.js` accept only the owning page component. The Help Center forwards its own messages. Special Assistance uses the existing single-component verification. Keep the registered Wix IDs unchanged.
- A current global widget can keep an existing conversation across pages. A receiver with direct chat support takes priority over a legacy section. The master deactivates the second widget and keeps the greeting, draft and conversation in the same tab. The room library loads on demand for LiveKit sessions.
- The current build covers 36 public pages and four aliases. Packages, Club Support and Travel Assistant await source files. The standalone `/hotels` route awaits a verified Wix binding. These routes and Wix-native surfaces without receivers can only use an existing supported Wix section. The destination hotel list is a separate working build.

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
2. Sync the updated backend and public bridge together. The existing public page receivers consume the compiled shared widget after the main build. Leave their receivers in place.
3. Review provider permissions, costs, rate limits, alerts, privacy disclosures and retention. Test signed-out and signed-in use on an isolated Wix site. To opt in, set `SKANDI_ALEXANDRA_PROVIDER` to exactly `openai` last. A missing key or invalid signing secret after opt-in returns an unavailable state.
4. Verify baggage, destination, hotel and flight queries, missing data, drafts, identity changes and the support form in all five languages. Confirm a form opens only on click, checkout remains on the page and internal pages hide the chat. Do not submit a production support case for testing.
5. To roll back, set the selector to `livekit` or remove it. New chats use LiveKit. Existing direct turns recheck the switch and stop when disabled. Reconnect deliberately. An unsuccessful turn is never resent automatically.

Each signed session lasts up to 30 minutes or 20 successful turns. Each turn allows three tool calls, up to four model requests and an 11-second response loop. Additional replay, concurrency and traffic limits operate per Wix worker. They are not an account-wide spending cap. The site does not log raw provider errors or conversation text in this agent module.

Provider references include [function calling](https://developers.openai.com/api/docs/guides/function-calling), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and [data controls](https://developers.openai.com/api/docs/guides/your-data).

## Wix Studio installation

1. After the PR merges, verify that the main build published the new manifest and page files. Keep each existing page receiver and the same Wix component ID. Allow for caching when testing on Wix.
2. Sync `src/public/siteMap.js`, `src/public/alexandraGlobalBridge.js`, `src/pages/masterPage.js` and `src/styles/global.css` together. The shared backend introduced in PR #319 must also be present. No provider settings change in this update.
3. Leave any existing `#skandiAlexandraGlobalEmbed` in its dedicated global section for legacy pages. Keep the section attached to the page layout so the master can manage its visibility and dimensions. Pages that use only the compiled receiver need no global section. Wix controls its native payment checkout separately.
4. In Wix Preview, check a guest and a signed-in customer on Home, Travel Info, Special Assistance, Help, Booking, Store checkout and a destination. Verify a single launcher, mobile menu access, language, minimizing, drafts and a page change. Confirm staff pages and the Flight Status kiosk stay clear. Publish only after approval.

## LiveKit conversation lifecycle

While the shared widget stays mounted, it keeps the active LiveKit connection and receives replies even when minimized. If Wix recreates the widget, the same browser tab restores the open state, draft and recent transcript. The backend uses a signed one-hour ticket to rejoin the original active room and reuses the customer's existing case for a live handoff. An ended room shows a reconnect message and preserves the visible transcript. LiveKit streams are real time, so a full reload can miss a reply that was transmitted while disconnected. The tab cache clears when the active Wix identity changes.

Alexandra receives text through the existing LiveKit stream. The browser silently receives only the agent's audio track so synchronized text can advance. The widget keeps its support-request form. The launcher and chat header share one portrait made from the existing Alexandra clip with its white backdrop removed. The still version follows the browser’s reduced-motion preference.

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
