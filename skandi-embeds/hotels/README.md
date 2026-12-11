# Hotels discovery — INFO / LOG

## 2026-12-11

The complete HTML/CSS/JS source replaces the pending source triplet. It uses the existing destination flow bridge and published hotel catalog. Supports destination/property discovery, date and occupancy search, Collection and stay-type browsing, recently viewed published hotel IDs, and five-language core copy. No synthetic prices or offers.

**Integration blocker:** /hotels is registered in siteMap.js but no published static page or verified Wix controller/component was found. Do not add a guessed controller ID to the build registry. Create or identify the Wix Hotels page at /hotels and an HTML component (suggested NEW ID #hotelDiscoveryEmbed), then confirm the actual generated page filename and component ID. Bind the existing destinationFlowBridge with the SKANDI_AREA_HOTEL_SEARCH message family, add the verified integration to siteMap.js, build, and install the universal receiver once. See the existing Hotel List controller as the integration reference. No live Wix changes were performed.

Live offers and room rates remain in the existing booking flow. Brand enrichment and authenticated favorites require additional verified integration.
