# RIAINTRA START

The staff desktop is a separate entry at `/riaintra/start`. The canonical `staffStart` binding in `src/public/siteMap.js` maps `#startEmbed` to `src/pages/masterPage.js`. The builder reads `riaintra-embeds/staff-start/skandi-staff-start.{html,css,js}`. No page-specific Wix controller or nested app iframe is required.

## Access and content

- The existing universal receiver validates the page identity and compiled output. Start requires active staff authorization and a current RIAINTRA session. Direct sign-in returns to the exact Start route. Normal sign-in still lands on Staff Home.
- The desktop sends `SKANDI_STAFF_START` requests to the Wix parent. The master verifies the embed, route and session, and matches app IDs against fresh authorized destinations. It rechecks Launchpad applications, including GroupTalk, and respects the MyRoster desktop and EOS phone restrictions. Applications use their existing pages. INTRANET opens Staff Home.
- In Media Control, select **RIAINTRA START → Desktop → Desktop wallpaper** to publish a wide image. The built-in fjord artwork remains visible when the slot is empty or the image fails. The masthead and approved app images come from the master brand configuration.
- **All assets** preserves the permitted Media Control hierarchy. Other folders filter the same library by file type. Search matches applications, file names, paths and MIME types. Use the search icon or Cmd/Ctrl+K while focused inside the desktop.
- The file browser calls only `LIST_ASSETS` and `GET_ACCESS_URL` through the existing Media Control web method. Pages load on demand. Private files require an authorized temporary URL. The desktop drops its in-memory file index on close, refresh or loss of access. Document permissions remain with DocuNet and booking workspaces. Authorized staff can launch Media Control for edits.

## Installation and checks

1. After merge, verify the main build lists `staffStart` and `staffHome` as BUILT. The receiver resolves the main manifest.
2. Verify Wix has the current `src/pages/masterPage.js`, `src/public/siteMap.js` and `src/public/riaintraSession.js`. Install `riaintra-embeds/staff-start/skandi-staff-start.receiver.html` only in the new `#startEmbed` if it lacks the universal receiver.
3. Use a full-width viewport-height section and stretch the HTML component to fill it on desktop and mobile. Keep separate header, footer, mobile bar and outer scrolling off. Retain staff access settings and the existing Home receiver.
4. After authorized Wix publication, check signed-out return, authorized and limited roles, Launchpad apps, folder navigation, a private preview, account sign-out and mobile geometry. Source checks alone cannot verify Wix or provider behavior.
