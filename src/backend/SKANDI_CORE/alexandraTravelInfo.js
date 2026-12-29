// Shared by the authenticated LiveKit gateway and the server-side Alexandra agent.
import { getPublicTravelInfoPayloadCore } from "backend/SKANDI_CORE/publicContent";
import { applyInventoryAuthorityToTravelInfoCore } from "backend/SKANDI_CORE/publicContentInventoryProjection";

import { travelText, travelLanguage, matchTravelInfo } from "public/alexandraTravelSearch";

export async function alexandraTravelInfoQuery(body = {}) {
  const query = travelText(body.query, 240);
  if (!query) throw new Error("TRAVEL_INFO_QUERY_REQUIRED");
  const language = travelLanguage(body.locale);
  let payload;
  try {
    payload = await applyInventoryAuthorityToTravelInfoCore(
      await getPublicTravelInfoPayloadCore({ language })
    );
  } catch (error) {
    console.error("[Alexandra Travel Info] Public source read failed", {
      code:String(error?.code || "PUBLIC_READ_FAILED").slice(0, 80)
    });
    throw new Error("TRAVEL_INFO_SOURCE_UNAVAILABLE");
  }
  return matchTravelInfo(payload, query, language);
}
