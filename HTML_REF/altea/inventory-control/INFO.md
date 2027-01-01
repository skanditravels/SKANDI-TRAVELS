# Inventory Control

The canonical binding in [siteMap.js](../../../src/public/siteMap.js) uses /riaintra/home/altea/inventory-control, #inventoryControlEmbed and src/pages/Inventory Control.jsdik.js. The success-factors path in GLOBAL/PAGE_SETTINGS.csv is historical.

The current [Inventory Control sources and staff guide](../../../altea-embeds/inventory-control/README.md) drive the website builder. The page controller forwards INVENTORY_ messages through handleInventoryAction. Keep the existing receiver and master page.

The active hotel workspace lives in Property Director in the Inventory Control embed. It builds search and work queues from bootstrap records and catalog rows, then fetches a full bundle only when opening a saved hotel. Staff can also start a draft directly from the existing Nuitée import. Use the current staff guide for the eight sections, photo approval, retries and publication checks. The earlier references remain historical.
