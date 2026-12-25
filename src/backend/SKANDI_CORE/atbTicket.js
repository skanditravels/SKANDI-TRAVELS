// One physical ATB sheet for ALTEA HTML previews, printing and the private PDF.
import bwip from "bwip-js";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { Buffer } from "buffer";
import { travelsMark } from "backend/SKANDI_CORE/documentArtwork";

const titles=Object.freeze({
  BOARDING_CARD:"BOARDING PASS", TRANSFER_TICKET:"TRANSFER TICKET", TOUR_TICKET:"TOUR TICKET",
  ACTIVITY_TICKET:"ACTIVITY TICKET", EXCURSION_TICKET:"EXCURSION TICKET", SERVICE_VOUCHER:"SERVICE VOUCHER"
});
const W=203.2,H=82.55,navy="#022e64",ink="#121b28";
const clean=v=>typeof v==="string"||typeof v==="number"?String(v).replace(/[\x00-\x1f\x7f]/g," ").replace(/\s+/g," ").trim():"";
const value=(...items)=>items.map(clean).find(Boolean)||"";
const join=(...items)=>items.map(clean).filter(Boolean).join("  ·  ");
const caps=v=>clean(v).toUpperCase();
const xml=v=>String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const date=v=>{
  const m=clean(v).match(/^(\d{4})-(\d\d)-(\d\d)/);
  const month=m&&"JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ")[Number(m[2])-1];
  return month?m[3]+month+" "+m[1]:clean(v);
};
const time=v=>clean(v).match(/(?:^|T|\s)(\d{1,2}:\d{2})/)?.[1]||clean(v);
const route=(a,b)=>[clean(a),clean(b)].filter(Boolean).join(" / ");

// PDF417 is encoded in-process. The scanner receives the exact DCS bytes, including
// trailing spaces, or a SKANDI service reference without a passenger name or PNR.
function barcode(payload){
  if(!payload||payload.length>4000)throw Error("TICKET_BARCODE_SIZE");
  for(const columns of [7,9,11,14]){
    let svg;
    try{
      svg=bwip.toSVG({bcid:"pdf417",text:payload,columns,eclevel:3,scale:2,padding:6,rotate:"R"});
    }catch{continue;}
    const box=svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    if(!box)continue;
    const width=Number(box[1]),height=Number(box[2]),scale=Math.min(23/width,59/height);
    // Do not silently squeeze a dense symbol into the side panel.
    if(scale*2<.20)continue;
    const content=svg.slice(svg.indexOf(">")+1,svg.lastIndexOf("</svg>"));
    return `<g transform="translate(${188.4-width*scale/2} ${44.35-height*scale/2}) scale(${scale})" fill="#000">${content}</g>`;
  }
  throw Error("TICKET_BARCODE_SIZE");
}

function ticketFields({variant,booking:b,passenger:p,segment:s={},component:c={},documentNumber,authority,bcbpPayload}){
  const pp=p.payload||{},sp=s.payload||{},cp=c.payload||{};
  const ref=value(b.booking_reference,b.bookingReference,b.pnr_locator,b.pnrLocator);
  const club=pp.clubProfile||{};
  const common={
    passenger:value(p.display_name,p.displayName,[p.first_name||p.firstName,p.last_name||p.lastName].filter(Boolean).join(" ")),
    ref,club:join(club.tier,club.memberNumber||pp.frequentFlyer),documentNumber
  };
  if(!common.passenger||!documentNumber)throw Error("TICKET_IDENTITY_REQUIRED");
  if(variant==="BOARDING_CARD"){
    if(authority!=="SKANDI_CHARTER_DCS")throw Error("SKANDI_DCS_AUTHORITY_REQUIRED");
    if(!bcbpPayload)throw Error("AUTHORITATIVE_BCBP_PAYLOAD_REQUIRED");
    if(typeof bcbpPayload!=="string"||!/^M[1-4]/.test(bcbpPayload)||/[^\x20-\x7e]/.test(bcbpPayload))
      throw Error("BCBP_FORMAT_M_PAYLOAD_REQUIRED");
    const bags=pp.baggageTagNumbers||pp.bagTags;
    const bagRefs=Array.isArray(bags)?bags.map(v=>value(v?.number,v)).filter(Boolean).join(", "):value(pp.baggageLicensePlate,pp.baggageTagLicensePlate);
    const carrier=value(sp.marketingCarrierName,sp.carrierName,sp.marketingCarrier,s.supplier_code,s.supplier,b.supplier);
    const operator=value(sp.operatedBy,sp.operatingCarrierName,sp.operatingCarrier,sp.operatorCarrier);
    const ticket=value(pp.ticketNumber,pp.eticketNumber,p.ticket_number);
    return {...common,payload:bcbpPayload,caption:"BCBP",sub:"SKANDI DCS",
      right:join(pp.boardingZone||sp.boardingZone?"ZONE "+(pp.boardingZone||sp.boardingZone):"",clean(p.checkin_status||p.checkinStatus).replace(/_/g," ")),
      details:[
        ["Flight",value(s.flight_number,s.flightNumber,sp.flightNumber,sp.serviceNumber),carrier,26],
        ["Date",date(value(s.start_date,s.departure_date,s.departureDate,sp.departingAt,sp.departureDate,b.departure_date)),null,28],
        ["Time",time(value(s.start_time,s.departure_time,s.departureTime,sp.departingAt,sp.departureTime)),null,18],
        ["From",value(s.origin,sp.originCode,b.origin),sp.originName||sp.departureStation,27],
        ["To",value(s.destination,sp.destinationCode,b.destination),sp.destinationName||sp.arrivalStation,28],
        ["Term",sp.terminal||sp.departureTerminal||s.terminal,null,12],
        ["Class",s.booking_class||s.bookingClass||sp.bookingClass,null,13],
        ["Seq",value(p.sequence_number,p.sequenceNumber,pp.sequenceNumber),null,16]
      ],
      focus:[["Gate",sp.gate||pp.gate],["Boarding",time(sp.boardingTime||sp.boarding||pp.boardingTime)],
        ["Class",s.cabin_class||s.cabin||sp.cabinClass||sp.cabin||s.booking_class],["Seat",p.seat_number||p.seatNumber||pp.seat]],
      note:join(ticket&&"Ticket "+ticket,bagRefs&&"Bags "+bagRefs,operator&&"Operated by "+operator)
    };
  }
  const provider=value(cp.providerName,cp.operatorName,cp.operatedBy,c.supplier);
  const service=value(cp.serviceNumber,cp.transferNumber,cp.tourCode,cp.activityCode,cp.excursionCode,c.supplier_reference,c.supplierReference);
  const day=date(value(cp.activityDate,cp.serviceDate,cp.pickupDate,cp.startDate,c.start_date,c.serviceDate));
  const start=time(value(cp.activityTime,cp.startTime,cp.serviceTime,cp.departureTime));
  const meet=value(cp.meetingLocation,cp.meetingPoint,cp.pickupLocation,cp.pickupPoint);
  const destination=value(cp.destinationName,cp.destination,cp.areaName,cp.dropoffLocation,cp.dropoffPoint);
  const group=value(cp.groupName,cp.groupNumber,cp.group);
  const ticket={...common,sub:provider,right:c.status,payload:["SKANDI",variant,documentNumber].join("|"),caption:"SERVICE",
    note:join(service&&"Service "+service,cp.operatedBy&&cp.operatedBy!==provider&&"Operated by "+cp.operatedBy)};
  if(variant==="TRANSFER_TICKET"){
    const state=cp.transferDcsState||{},pax=pp.transferDcs?.[c.id]||{};
    const pickup=value(cp.pickupLocation,cp.pickupPoint,cp.origin,cp.from,cp.pickupCode,b.origin);
    const drop=value(cp.dropoffLocation,cp.dropoffPoint,cp.destination,cp.to,cp.hotelName,cp.dropoffCode,b.destination);
    const flight=value(cp.associatedFlight,cp.arrivalFlightNumber,cp.departureFlightNumber);
    return {...ticket,details:[["Transfer",service,null,31],["Date",day,null,26],["From",pickup,null,44],["To",drop,null,44],
        ["Report",time(cp.reportTime||cp.meetingTime||cp.boardingTime),null,23]],
      focus:[["Bay",state.bay||cp.bay||cp.meetingPoint],["Pickup time",time(cp.pickupTime||cp.serviceTime||cp.scheduledDeparture||start)],
        ["Vehicle",state.vehicle||cp.vehicleName||cp.vehicleType||cp.coachType],["Seat",pax.seat||pp.transferSeat||cp.seat]],
      note:join(cp.direction,flight&&"Flight "+flight,state.vehicleRegistration,pax.bags!=null&&"Bags "+pax.bags)};
  }
  if(variant==="TOUR_TICKET")return {...ticket,
    details:[["Tour",cp.tourName||c.title,null,56],["Date",day,null,26],["Meet",meet,null,47],["Destination",destination,null,39]],
    focus:[["Zone",cp.meetingZone||cp.zone],["Start",start],["Group",group],["Guide",cp.guideName||cp.guide]]};
  if(variant==="ACTIVITY_TICKET")return {...ticket,
    details:[["Activity",cp.activityName||c.title,null,61],["Date",day,null,29],["Venue",cp.venueName||cp.venue||cp.location||meet||destination,null,78]],
    focus:[["Entrance",cp.entrance||cp.gate||cp.entryPoint],["Time",time(cp.entryTime||start)],["Category",cp.category||cp.ticketType],
      ["Admission",cp.admissionType||cp.admission||cp.participantType||p.pax_type]]};
  if(variant==="EXCURSION_TICKET")return {...ticket,
    details:[["Excursion",cp.excursionName||c.title,null,53],["Date",day,null,29],
      ["Itinerary",value(cp.itinerary,route(cp.departurePoint||cp.origin||meet,destination)),null,86]],
    focus:[["Meeting point",meet||cp.departurePoint],["Departure",time(cp.departureTime||start)],["Group",group],["Seat",cp.seat||pp.excursionSeat]]};
  return {...ticket,
    details:[["Service",cp.serviceName||c.title,null,65],["Supplier",provider,null,58],["Reference",service||ref,null,45]],
    focus:[["Valid from",date(cp.validFrom||day)],["Valid to",date(cp.validTo||cp.endDate||c.end_date)],
      ["Location",cp.location||cp.venue||meet||destination],["Quantity",c.quantity??cp.quantity]]};
}

// Coordinates are millimeters. Keep the 12 mm title band and barcode quiet
// zone independent of all variable-width fields.
export function renderAtbTicket(input){
  const variant=input.variant;
  if(!Object.hasOwn(titles,variant))throw Error("TICKET_TYPE_INVALID");
  const title=titles[variant],t=ticketFields(input);
  const parts=[];
  const rect=(x,y,w,h,fill)=>parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
  function label(v,x,y,size,width,options={}){
    const str=caps(v)||"—";
    const family=options.sans?"Helvetica,Arial,sans-serif":"Courier New,Courier,monospace";
    const factor=options.sans ? .75 : .61;
    // The site's built-in PDF fonts use WinAnsi. Never issue a corrupted name.
    if(/[^\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u.test(str))throw Error("TICKET_FONT_UNSUPPORTED");
    const font=Math.min(size,width/(str.length*factor));
    if(font<1.8)throw Error("TICKET_FIELD_TOO_LONG");
    parts.push(`<text x="${x}" y="${y}" font-family="${family}" font-size="${font}" font-weight="bold" fill="${options.color||ink}" text-anchor="${options.anchor||"start"}">${xml(str)}</text>`);
  }
  const tag=(v,x,y,w)=>label(v,x,y,2.12,w,{sans:true,color:navy});
  const center={anchor:"middle",sans:true},right={anchor:"end"};
  function cell(v,x,y,w,size,available=2){
    const str=caps(v)||"—";
    if(str.length*.61*2.75<=w||available===1)return label(str,x,y,size,w);
    let n=Math.ceil(str.length/2);
    const gap=str.lastIndexOf(" ",n+4);
    if(gap>n-5)n=gap;
    const lines=[str.slice(0,n).trim(),str.slice(n).trim()];
    const font=Math.min(3.05,w/(.61*Math.max(...lines.map(l=>l.length))));
    lines.forEach((line,i)=>label(line,x,y-1+i*3.4,font,w));
  }
  rect(0,0,W,H,"#fff");rect(0,0,W,12,navy);
  label(title,W/2,7.9,5.2,150,{...center,color:"#fff"});
  parts.push(`<image x="5.2" y="14" width="24" height="9.6" preserveAspectRatio="xMinYMid meet" xlink:href="data:image/png;base64,${travelsMark}"/>`);
  label(t.sub||"SKANDI TRAVELS",34,19.8,3.15,92);
  if(t.right)label(t.right,173,19.8,2.8,45,right);
  rect(5.2,25,167.8,.25,"#bbccda");rect(5.2,25,22,.4,"#009fa5");
  tag("Passenger",5.2,28.8,76);
  tag(variant==="BOARDING_CARD"?"PNR":"Booking reference",127,28.8,46);
  label(t.passenger,5.2,34.5,5.1,118);
  label(t.ref,127,34.5,5.1,46);
  rect(5.2,36.55,167.8,.33,ink);
  let x=5.2;
  for(const [key,v,caption,width] of t.details){
    tag(key,x,40.6,width-1);
    cell(v,x,45.6,width-1.45,4.1,caption?1:2);
    if(caption)label(caption,x,49.3,2.05,width-1);
    x+=width;
  }
  rect(5.2,51.3,167.8,14.45,"#ebf2f8");
  rect(5.2,51.3,1,14.45,"#009fa5");
  const widths=variant==="EXCURSION_TICKET"?[65,38,37,28]:
    variant==="SERVICE_VOUCHER"?[37,37,63,31]:[42,39,53,34];
  x=5.2;
  t.focus.forEach(([key,v],i)=>{
    const w=widths[i];
    if(i)rect(x,53.35,.23,10.15,"#b5c9da");
    tag(key,x+3,55.65,w-5);
    cell(v,x+3,62.45,w-5,5.2);
    x+=w;
  });
  label("No. "+t.documentNumber,5.2,70.25,2.7,65);
  if(t.note)label(t.note,173,70.25,2.42,101,right);
  rect(5.2,72.6,167.8,.25,"#bbccda");
  label(join("SKANDI CLUB",t.club),5.2,77.9,2.55,72,{color:navy});
  label(variant==="BOARDING_CARD"?"SKANDI TRAVELS  /  DCS":"SKANDI TRAVELS  /  SERVICE DOCUMENT",173,77.9,2.2,92,{...right,color:navy});
  parts.push(barcode(t.payload));
  label(t.caption,188.4,77.9,2.05,23,{...center,color:navy});
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" role="img" aria-label="SKANDI ${title}">${parts.join("")}</svg>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="skandi-atb" content="2">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
    <title>SKANDI ${title}</title><style>
      @page{size:${W}mm ${H}mm;margin:0}html,body{margin:0;padding:0;background:#edf1f5}
      svg{display:block;width:100%;max-width:${W}mm;height:auto;margin:0 auto;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      @media print{html,body,svg{background:white;width:${W}mm;height:${H}mm;margin:0;overflow:hidden}}
    </style></head><body>${svg}</body></html>`;
}

// Only pass the in-memory ticket just constructed above, never stored HTML or
// user-supplied markup. PDFKit uses the same vector paths as the preview.
export async function atbTicketPdf(html){
  const doc=new PDFDocument({size:[W*72/25.4,H*72/25.4],margin:0,info:{Author:"SKANDI Travels"}});
  const chunks=[];
  const result=new Promise((resolve,reject)=>{
    doc.on("data",chunk=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
  });
  SVGtoPDF(doc,html.slice(html.indexOf("<svg "),html.lastIndexOf("</svg>")+6),0,0,{
    width:doc.page.width,height:doc.page.height,
    fontCallback:name=>/courier/i.test(name)?"Courier-Bold":"Helvetica-Bold",
    imageCallback:src=>{
      if(src!=="data:image/png;base64,"+travelsMark)throw Error("TICKET_IMAGE_INVALID");
      return src;
    },
    documentCallback:()=>{throw Error("TICKET_REFERENCE_INVALID");},
    warningCallback:()=>{throw Error("TICKET_PDF_RENDER_FAILED");}
  });
  doc.end();
  return result;
}
