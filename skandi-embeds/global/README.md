# global

## INFO / LOG

- 2026-12-01 — The compiled public shell limits pinch and double-tap page zoom on mobile touch screens that support the gesture rule. This supersedes the earlier pinch-zoom behavior on these surfaces. Single-finger scrolling remains available. Editable fields in the shell and Wix host retain the 16 px minimum, including plain-text editors. Native Wix surfaces and iPhone behavior require device verification.

- Shared mobile viewport and scrolling — Standard compiled pages keep the menu in the bottom row with safe-area padding. The menu moves out of the way during text entry when the browser or Wix host reports a smaller viewport. The Back to top control scrolls the page content and keeps browser pinch zoom available. Same-page URL updates preserve scroll position, and Travel Info restores its list position when returning from a guide. Verify the actual Wix iframe and keyboard on iOS and Android.

- 2026-11-30 — The public mobile bar and slide-out menu share the customer header and footer palette, with translucent surfaces, blue accent lines, light and dark themes, and the existing official logo variants. This supersedes the November 28 navy-only treatment for these controls. The mobile dimensions, navigation and Wix drawer messages continue to use the existing contracts.

- 2026-11-30 — Replaced the shared customer header with the supplied translucent design, full-width search, settings and Club overlays, and slideout drawer. The compiled desktop shell reserves 88px for the header. The existing Wix message contracts, official brand assets and footer preferences bridge govern the new controls.

- 2026-11-30 — The desktop footer saves language and currency through the shared customer preferences. Compiled pages use the existing header-to-Wix bridge. The Wix master also accepts updates from a standalone customer footer. Each choice preserves the other preference and uses the existing browser storage.

- 2026-11-13 — Corrected account and careers footer route keys, exposed flight/cruise and cookie preference links, and corrected the EOS GroupTalk route comparison. Pending hotel and package destinations link to the existing destination and home experiences until their own sources are ready. Public policy slugs were checked read-only against published active records; live navigation remains to be verified.

- 2026-11-08 — The shared compiled shell lets RIAINTRA and ALTEA desktop pages scroll as a document, so their header and footer are not pinned around the workspace. Mobile navigation is unchanged. Requires live Wix verification across internal applications.

## Reference documents

- [HTML_REF/GLOBAL/SKANDI COOKIE CONSENT BANNER.md](references/global-skandi-cookie-consent-banner-md/README.md)
- [HTML_REF/GLOBAL/skandiFooter.md](references/global-skandifooter-md/README.md)
- [HTML_REF/GLOBAL/skandiHeader.md](references/global-skandiheader-md/README.md)
- [HTML_REF/skandi/Alexandra Chat.md](references/skandi-alexandra-chat-md/README.md)
- [HTML_REF/skandi/Alexandra global chat.md](references/skandi-alexandra-global-chat-md/README.md)
- [HTML_REF/skandi/Home Mobile App Navigation.md](references/skandi-home-mobile-app-navigation-md/README.md)
- [HTML_REF/GLOBAL/CONTENT_AUTHORITY.md](references/global-content-authority-md/README.md)
- [HTML_REF/GLOBAL/CURRENT_SOURCE_FINDINGS.md](references/global-current-source-findings-md/README.md)
- [HTML_REF/GLOBAL/NO_CODE_CHANGE_NOTE.md](references/global-no-code-change-note-md/README.md)
- [HTML_REF/GLOBAL/PAGE_SETTINGS.md](references/global-page-settings-md/README.md)
- [HTML_REF/GLOBAL/README.md](references/global-readme-md/README.md)
- [HTML_REF/GLOBAL/SKANDI GLOBAL OPS CONTROL & IFRAME AUTO-RESIZE — INFO.md](references/global-skandi-global-ops-control-iframe-auto-resize-info-md/README.md)
- [HTML_REF/GLOBAL/SKANDI TRAVEL LOYALTY POINTS.md](references/global-skandi-travel-loyalty-points-md/README.md)
- [HTML_REF/GLOBAL/WIX_EDITOR_CHECKLIST.md](references/global-wix-editor-checklist-md/README.md)
- [HTML_REF/GLOBAL/Wix Automations Integration.md](references/global-wix-automations-integration-md/README.md)

- 2026-11-05 — Mobile navigation fallback routes use `/tours-activities` and the Transfer Information section in Travel Info; master-page route configuration remains authoritative. Wix publication and live navigation remain unverified.

## INFO / LOG — 2026-11-11

2026-11-11 — The shared mobile navigation applies the supplied Home-specific sizing only when Home is present; other pages retain their existing navigation. Keyboard hiding is limited to the Home keyboard state. Source-tested; live mobile verification remains required.

## INFO / LOG — 2026-11-28

The current public mobile navigation uses Home, Explore, Travel Info and Menu. The taller navy tab bar and matching slide-out provide direct access to trip search, My Trips and Alexandra. Navigation links use the master page’s route configuration. The staff and ALTEA tabs continue to use their authenticated navigation. Home’s mobile hero and Wix host use the menu navy. Existing compiled receivers load the shared build. Legacy and native routes with a standalone global navigation embed require the complete updated HTML in #skandiMobileAppNavEmbed.
