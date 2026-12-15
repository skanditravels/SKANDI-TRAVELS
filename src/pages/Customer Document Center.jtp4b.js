import wixWindowFrontend from "wix-window-frontend";
import wixLocationFrontend from "wix-location-frontend";
import { APP_ROUTES } from "public/siteMap";
import { listMyBookingDocuments } from "backend/SKANDI_CORE/documentControl.web";

const HTML_ID = "#customerDocumentCenterHtml";
const CHILD = "SKANDI_CUSTOMER_DOCUMENT_CENTER", PARENT = "SKANDI_WIX_PARENT";

$w.onReady(() => {
  const html = $w(HTML_ID);
  let lightbox;
  try { lightbox = wixWindowFrontend.lightbox.getContext(); } catch (_) {}
  const query = wixLocationFrontend.query || {};
  const bookingId = String(lightbox?.bookingId || lightbox?.cartId || query.bookingId || query.cartId || "");
  const send = (type,payload) => html.postMessage({source:PARENT,type,payload,timestamp:new Date().toISOString()});
  let ids = new Set(), sequence = 0;

  async function load() {
    const cycle = ++sequence;
    ids.clear();
    if (!bookingId) {
      send("CUSTOMER_DOCUMENTS_ERROR",{code:"BOOKING_REQUIRED",message:"Open a trip in My SKANDI and select Booking forms & acknowledgements."});
      return;
    }
    try {
      const result = await listMyBookingDocuments({bookingId});
      if (cycle !== sequence) return;
      if (!Array.isArray(result?.documents)) throw new Error("DOCUMENTS_UNAVAILABLE");
      ids = new Set(result.documents.map(doc=>doc.id));
      send("CUSTOMER_DOCUMENTS_LOAD",{bookingId,documents:result.documents});
    } catch (_) {
      if (cycle === sequence) send("CUSTOMER_DOCUMENTS_ERROR",{
        message:"These documents are unavailable. Check that you’re signed in to the account for this booking."
      });
    }
  }
  html.onMessage(async event => {
    const m = event.data || {};
    if (m.source !== CHILD) return;
    if (["CUSTOMER_DOCUMENT_CENTER_READY","CUSTOMER_DOCUMENT_REFRESH"].includes(m.type)) return load();
    if (m.type === "CUSTOMER_DOCUMENT_CLOSE") {
      if (lightbox?.bookingId || lightbox?.cartId) return wixWindowFrontend.lightbox.close({action:"CLOSE",bookingId});
      return wixLocationFrontend.to(APP_ROUTES.myTrips);
    }
    if (!["CUSTOMER_DOCUMENT_OPEN","CUSTOMER_DOCUMENT_COMPLETE"].includes(m.type)) return;
    const documentId = m.payload?.documentId;
    if (!ids.has(documentId)) return;
    if (lightbox?.bookingId || lightbox?.cartId) {
      return wixWindowFrontend.lightbox.close({action:m.type==="CUSTOMER_DOCUMENT_COMPLETE" ?
        "COMPLETE_DOCUMENT":"OPEN_DOCUMENT",documentId,bookingId});
    }
    wixLocationFrontend.to(APP_ROUTES.documentFiller+"?bookingId="+encodeURIComponent(bookingId)+
      "&documentId="+encodeURIComponent(documentId));
  });
});
