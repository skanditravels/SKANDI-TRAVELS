# RIAINTRA Home

## INFO / LOG · 2026-12-27 · Start shortcut

Staff Home remains the default landing page. The app list now links to [RIAINTRA START](../../HTML_REF/riaintra/start/INFO.md) using the master-provided route and the existing authorized navigation message. The Home receiver is unchanged.

## INFO / LOG · 2026-12-16 · Illustrated staff home

The current home uses the supplied aircraft and wing illustrations, a compact app list and two months of roster information. The welcome and team photos come from Media Control. Company news uses the signed-in staff feed and each published story’s image. Other notices stay on their own board. Home now supplies its own navigation on all screen sizes, with the same access checks. The canonical Home exception in `src/public/siteMap.js` leaves the shared RIAINTRA navigation on child pages. See [release instructions](../../docs/releases/riaintra-staff-home.md).

## INFO / LOG · 2026-12-16 · Document Creator language editions

Connected systems now includes Document Creator for sessions that already have the policies application. Both the current and older Policy Control label navigate to the same server-provided path. See [release notes](../../docs/releases/document-creator.md).

Canonical route `/riaintra/home`, component `#staffHomeEmbed`, masterPage owner. The standard universal receiver builds `skandi-staff-home.{html,css,js}`. Existing staff and HR services remain authoritative. Layout reference: supplied intra.html, interpreted for current SKANDI branding and real staff data. No static demonstration records.

## INFO / LOG · 2026-12-16
New general intranet start page, replacing the former SuccessFactors dashboard. See [release instructions](../../docs/releases/riaintra-staff-home.md).
