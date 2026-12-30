// Only the ledger and the common staff guard are required for a desk read.
// Keep provider, ticket, document and work-queue imports out of this path.
import { requireReservationsAccessCore } from "backend/SKANDI_CORE/reservationAccess";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";

const columns = [
  "id","booking_reference","pnr_locator","booking_type","product_type",
  "customer_name","customer_email","status","payment_status","origin","destination",
  "departure_date","return_date","currency","total_amount","supplier","supplier_order_id",
  "supplier_booking_reference","ticketing_status","updated_at"
].join(",");

export function reservationSummary(r) {
  return {
    id:r.id, bookingReference:r.booking_reference||"", pnrLocator:r.pnr_locator||"",
    bookingType:r.booking_type||"", productType:r.product_type||"FLIGHT_ONLY",
    customerName:r.customer_name||"", customerEmail:r.customer_email||"",
    status:r.status||"draft", paymentStatus:r.payment_status||"unpaid",
    origin:r.origin||"", destination:r.destination||"",
    departureDate:r.departure_date||"", returnDate:r.return_date||"",
    currency:r.currency||"SEK", totalAmount:Number(r.total_amount||0),
    supplier:r.supplier||"SKANDI", supplierOrderId:r.supplier_order_id||"",
    supplierBookingReference:r.supplier_booking_reference||"",
    ticketingStatus:r.ticketing_status||"pending", updatedAt:r.updated_at||""
  };
}

export async function readReservationLedgerCore(input={}) {
  const session=await requireReservationsAccessCore();
  const q=String(input.query||"").trim().slice(0,250).toLowerCase();
  const status=String(input.status||"").trim().slice(0,80).toLowerCase();
  const limit=Math.max(1,Math.min(250,Math.trunc(Number(input.limit))||250));
  // Keep the existing recent-record search window and literal substring matching.
  // Search input is never interpolated into the PostgREST query.
  const rows=await restRequest({table:"altea_bookings",method:"GET",prefer:"",query:{
    select:columns,order:"updated_at.desc,id.asc",limit:q||status?"800":String(limit)
  }});
  if(!Array.isArray(rows)||rows.some(row=>!row?.id))throw new Error("INVALID_LEDGER_RESPONSE");
  const matches=rows.filter(r=>
    (!status||String(r.status||"").toLowerCase()===status)&&
    (!q||[r.booking_reference,r.pnr_locator,r.customer_name,r.customer_email,
      r.supplier_order_id,r.supplier_booking_reference,r.origin,r.destination,
      r.booking_type,r.product_type].join(" ").toLowerCase().includes(q))
  );
  return {
    ok:true, bookings:matches.slice(0,limit).map(reservationSummary),
    session:{profile:{id:session.profile?.id||""},permissionPreset:session.permissionPreset||session.profile?.permissionPreset||""}
  };
}
