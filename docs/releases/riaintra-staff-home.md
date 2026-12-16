# RIAINTRA staff homepage and route migration — 2026-12-16

## Scope

The supplied `intra.html` is a visual reference only: the new responsive staff homepage adopts its compact navigation rail, operational accordions, notices, editorial column and connected-systems grid. It does not use the historical flight/employee sample data or airline-specific workflow simulations. Current SKANDI shared assets, staff session, role-derived apps, portal news/tasks/notifications, MyRoster and DocuNet own the real data. SuccessFactors is the Employee Central / HR workspace and retains the existing employee record, recruiting, HR administration, self-service and organizational controls.

The existing staff login remains `/riaintra`. The new default sign-in destination and workspace return target is `/riaintra/home`. All staff application suffixes move from `/riaintra/success-factors/` to `/riaintra/home/`; the former SuccessFactors page itself moves to `/riaintra/home/success-factors`. Route keys, existing embed IDs, backend authorities, phone-only EOS and desktop-only MyRoster restrictions remain unchanged. The canonical mapping is `src/public/siteMap.js`. Do not create a second route registry or copy the general dashboard into the HR page.

## Wix installation

Use Git/Velo synchronization for changed runtime source files in this pull request. In Wix Studio change page parentage/URLs to match the canonical registry, retaining page IDs and all installed embed IDs. The new page already has `#staffHomeEmbed` and the universal receiver; it is registered with `src/pages/masterPage.js`, so no new page-code filename or additional receiver is required. Do not replace or edit the universal receiver. Keep staff login at its existing URL.

Synchronize the runtime changes in the PR together with the route moves. Do not publish only the route map before moving the pages: navigation and receiver authorization rely on the coordinated route mapping. The existing website builder will regenerate dist on main after merge; the branch is not a Wix deployment. Update any previously distributed old links through Wix's approved redirects if required (not included here). Existing source and HTML_REF historical records remain historical; this document supersedes old route instructions.

## Verification

Check the builder output for staff-home, success-factors, all riaintra and altea page builds; validate login redirects and deep links, direct staff-home access, desktop/mobile navigation, application RBAC, return-home controls and logout. Verify actual roster and DocuNet availability and personal record scope. No database migration or new permission grants are included. Media Control editorial page registration is moved to staffHome; check saved page-specific image assignments before publication. Full CI and live Wix verification remain release gates.
