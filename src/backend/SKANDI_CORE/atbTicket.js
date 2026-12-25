// One physical ATB sheet for ALTEA HTML previews, printing and the private PDF.
import bwip from "bwip-js";
import PDFDocument from "pdfkit";
import SVGtoPDF from "svg-to-pdfkit";
import { Buffer } from "buffer";
import { atbRegular, atbBold } from "backend/SKANDI_CORE/atbPrintFonts";
import { atbWordmark } from "backend/SKANDI_CORE/atbWordmark";

const titles=Object.freeze({
  BOARDING_CARD:"BOARDING PASS", TRANSFER_TICKET:"TRANSFER TICKET", TOUR_TICKET:"TOUR TICKET",
  ACTIVITY_TICKET:"ACTIVITY TICKET", EXCURSION_TICKET:"EXCURSION TICKET", SERVICE_VOUCHER:"SERVICE VOUCHER"
});
const W=203.2,H=82.55,navy="#022e64",ink="#050505";
const clean=v=>typeof v==="string"||typeof v==="number"?String(v).replace(/[\x00-\x1f\x7f]/g," ").replace(/\s+/g," ").trim():"";
const value=(...items)=>items.map(clean).find(Boolean)||"";
const join=(...items)=>items.map(clean).filter(Boolean).join("  ·  ");
const caps=v=>clean(v).toUpperCase();
const xml=v=>String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const date=(v,withYear=true)=>{
  const m=clean(v).match(/^(\d{4})-(\d\d)-(\d\d)/);
  const month=m&&"JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ")[Number(m[2])-1];
  return month?m[3]+month+(withYear?" "+m[1]:""):clean(v);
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
    const width=Number(box[1]),height=Number(box[2]),scale=Math.min(20.5/width,59/height);
    // Do not silently squeeze a dense symbol into the side panel.
    if(scale*2<.20)continue;
    const content=svg.slice(svg.indexOf(">")+1,svg.lastIndexOf("</svg>"));
    return `<g data-atb-symbol="PDF417" data-width="${width}" data-height="${height}" transform="translate(${191.5-width*scale/2} ${46-height*scale/2}) scale(${scale})" fill="#000">${content}</g>`;
  }
  throw Error("TICKET_BARCODE_SIZE");
}

function ticketFields({variant,booking:b,passenger:p,segment:s={},component:c={},documentNumber,authority,bcbpPayload}){
  const pp=p.payload||{},sp=s.payload||{},cp=c.payload||{};
  const ref=value(b.booking_reference,b.bookingReference,b.pnr_locator,b.pnrLocator);
  const first=value(p.first_name,p.firstName),last=value(p.last_name,p.lastName);
  const title=value(pp.title,p.title);
  const display=value(p.display_name,p.displayName);
  const fullName=[last,first,value(p.middle_name,p.middleName,pp.middleName)].filter(Boolean).join(" ");
  const passenger=first&&last?fullName+(title?"/"+title:""):display||fullName;
  const seq=value(p.sequence_number,p.sequenceNumber,pp.sequenceNumber);
  const sequence=/^\d{1,2}$/.test(seq)?seq.padStart(3,"0"):seq;
  const common={
    passenger,ref,sequence,documentNumber,
    club:value(pp.clubProfile?.memberNumber,pp.clubNumber)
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
    const ticket=value(pp.ticketNumber,pp.eticketNumber,p.ticket_number);
    const origin=value(s.origin,sp.originCode,b.origin);
    const destination=value(s.destination,sp.destinationCode,b.destination);
    const from=value(sp.originName,sp.departureStation,s.origin_name,origin);
    const to=value(sp.destinationName,sp.arrivalStation,s.destination_name,destination);
    const departure=value(s.start_date,s.departure_date,s.departureDate,sp.departingAt,sp.departureDate,b.departure_date);
    const seat=value(p.seat_number,p.seatNumber,pp.seat);
    return {...common,payload:bcbpPayload,ref:value(b.pnr_locator,b.pnrLocator,ref),
      details:[
        ["Flight",value(s.flight_number,s.flightNumber,sp.flightNumber,sp.serviceNumber),carrier,1],
        ["Date",date(departure,false),null,.7],
        ["Time",time(value(s.start_time,s.departure_time,s.departureTime,sp.departingAt,sp.departureTime)),null,.7],
        ["From",from,caps(from)!==caps(origin)?origin:"",1.2],
        ["To",to,caps(to)!==caps(destination)?destination:"",1.2],
        ["Term",sp.terminal||sp.departureTerminal||s.terminal,null,.5],
        ["Class",s.booking_class||s.bookingClass||sp.bookingClass,null,.5],
        ["Seq#",value(pp.bnNumber,pp.boardingNumber,p.boarding_number,sequence),null,.5]
      ],
      focus:[["Gate",sp.gate||pp.gate],["Boarding",time(sp.boardingTime||sp.boarding||pp.boardingTime)],
        ["Class",s.cabin_class||s.cabin||sp.cabinClass||sp.cabin||s.booking_class],["Seat",seat.replace(/^0+(?=[1-9]\d*[a-z]$)/i,"")]],
      ticket:ticket.replace(/^(\d{3})(\d{10})$/,"$1-$2"),note:bagRefs?"Bag(s): "+bagRefs:""
    };
  }
  const provider=value(cp.providerName,cp.operatorName,cp.operatedBy,c.supplier);
  const service=value(cp.serviceNumber,cp.transferNumber,cp.tourCode,cp.activityCode,cp.excursionCode,c.supplier_reference,c.supplierReference);
  const day=date(value(cp.activityDate,cp.serviceDate,cp.pickupDate,cp.startDate,c.start_date,c.serviceDate));
  const start=time(value(cp.activityTime,cp.startTime,cp.serviceTime,cp.departureTime));
  const meet=value(cp.meetingLocation,cp.meetingPoint,cp.pickupLocation,cp.pickupPoint);
  const destination=value(cp.destinationName,cp.destination,cp.areaName,cp.dropoffLocation,cp.dropoffPoint);
  const group=value(cp.groupName,cp.groupNumber,cp.group);
  const ticket={...common,payload:["SKANDI",variant,documentNumber].join("|"),
    note:join(service&&"Service "+service,cp.operatedBy&&cp.operatedBy!==provider&&"Operated by "+cp.operatedBy)};
  if(variant==="TRANSFER_TICKET"){
    const state=cp.transferDcsState||{},pax=pp.transferDcs?.[c.id]||{};
    const pickup=value(cp.pickupLocation,cp.pickupPoint,cp.origin,cp.from,cp.pickupCode,b.origin);
    const drop=value(cp.dropoffLocation,cp.dropoffPoint,cp.destination,cp.to,cp.hotelName,cp.dropoffCode,b.destination);
    const flight=value(cp.associatedFlight,cp.arrivalFlightNumber,cp.departureFlightNumber);
    return {...ticket,details:[["Transfer",service,provider,31],["Date",day,null,26],["From",pickup,null,44],["To",drop,null,44],
        ["Report",time(cp.reportTime||cp.meetingTime||cp.boardingTime),null,23]],
      focus:[["Bay",state.bay||cp.bay||cp.meetingPoint],["Pickup time",time(cp.pickupTime||cp.serviceTime||cp.scheduledDeparture||start)],
        ["Vehicle",state.vehicle||cp.vehicleName||cp.vehicleType||cp.coachType],["Seat",pax.seat||pp.transferSeat||cp.seat]],
      note:join(cp.direction,flight&&"Flight "+flight,state.vehicleRegistration,pax.bags!=null&&"Bags "+pax.bags)};
  }
  if(variant==="TOUR_TICKET")return {...ticket,
    details:[["Tour",cp.tourName||c.title,provider,56],["Date",day,null,26],["Meet",meet,null,47],["Destination",destination,null,39]],
    focus:[["Zone",cp.meetingZone||cp.zone],["Start",start],["Group",group],["Guide",cp.guideName||cp.guide]]};
  if(variant==="ACTIVITY_TICKET")return {...ticket,
    details:[["Activity",cp.activityName||c.title,provider,61],["Date",day,null,29],["Venue",cp.venueName||cp.venue||cp.location||meet||destination,null,78]],
    focus:[["Entrance",cp.entrance||cp.gate||cp.entryPoint],["Time",time(cp.entryTime||start)],["Category",cp.category||cp.ticketType],
      ["Admission",cp.admissionType||cp.admission||cp.participantType||p.pax_type]]};
  if(variant==="EXCURSION_TICKET")return {...ticket,
    details:[["Excursion",cp.excursionName||c.title,provider,53],["Date",day,null,29],
      ["Itinerary",value(cp.itinerary,route(cp.departurePoint||cp.origin||meet,destination)),null,86]],
    focus:[["Meeting point",meet||cp.departurePoint],["Departure",time(cp.departureTime||start)],["Group",group],["Seat",cp.seat||pp.excursionSeat]]};
  return {...ticket,
    details:[["Service",cp.serviceName||c.title,null,65],["Supplier",provider,null,58],["Reference",service||ref,null,45]],
    focus:[["Valid from",date(cp.validFrom||day)],["Valid to",date(cp.validTo||cp.endDate||c.end_date)],
      ["Location",cp.location||cp.venue||meet||destination],["Quantity",c.quantity??cp.quantity]]};
}

// Use the original 8 x 3.25 inch template's 192 dpi grid for both renderers.
// The white paper is 1536 x 624 units, excluding the gray screen background.
// The logo, title and sequence share the top line. Only the sequence is Courier.
const units=192/25.4;
const left=80.88,right=1362,footerLeft=39.3;
const matrixWidth=right-left,boxWidth=matrixWidth*.6;
const family="Arial,Helvetica,Liberation Sans,sans-serif";
const logo="data:image/jpeg;base64,"+atbWordmark;
const pdfRegular=Buffer.from(atbRegular,"base64"),pdfBold=Buffer.from(atbBold,"base64");
const compact=n=>Number(n.toFixed(3));

function composeTicket(t,title,boarding){
  // Use Helvetica advance widths (Arial-compatible) so names retain the template
  // sizes. Fit a long field only within its own column, never truncate it.
  const metrics=new PDFDocument({autoFirstPage:false});
  const parts=[];
  const width=(str,size,regular=false,spacing=0,mono=false)=>{
    metrics.font(mono?"Courier-Bold":regular?"Helvetica":"Helvetica-Bold").fontSize(size);
    return metrics.widthOfString(str)+str.length*spacing;
  };
  function text(v,x,y,size,max,options={}){
    const str=(options.mixed?clean(v):caps(v))||"—";
    if(/[^\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u.test(str))throw Error("TICKET_FONT_UNSUPPORTED");
    const {regular=false,spacing=0,mono=false,anchor="start",color=ink}=options;
    const natural=width(str,size,regular,spacing,mono);
    const scale=Math.min(1,max/natural);
    if(size*scale<Math.min(size,13.65))throw Error("TICKET_FIELD_TOO_LONG");
    parts.push(`<text x="${compact(x)}" y="${y}" font-family="${mono?"Courier New,Courier,monospace":family}" font-size="${compact(size*scale)}" font-weight="${regular?"normal":"bold"}" letter-spacing="${compact(spacing*scale)}" fill="${color}" text-anchor="${anchor}">${xml(str)}</text>`);
    return Math.min(max,natural);
  }
  const center={anchor:"middle"};
  const label={regular:true,spacing:.2*units};
  const labelSize=2.85*units;
  const secondary=2.4*units;
  const stripCenter=741.6;
  parts.push(`<rect width="${W}" height="${H}" fill="#fff"/><rect width="${W}" height="12" fill="${navy}"/><g transform="scale(${1/units})">`);
  parts.push(`<path d="M1.32 0V624M1534.68 0V624" stroke="#000" stroke-width="2.64" stroke-dasharray="1.89 4.535" stroke-opacity=".22" fill="none"/>`);
  text(title,stripCenter,73,14*192/72,760,{...center,color:"#fff",spacing:.62*units});
  parts.push(`<image x="84" y="93" width="310" height="74" preserveAspectRatio="xMidYMid meet" xlink:href="${logo}"/>`);
  text("SKANDI TRAVELS",stripCenter,118,8*192/72,460,center);
  if(t.sequence)text("SEQ "+t.sequence,1233,133,2.75*units,248,{...center,mono:true});

  // Passenger and record locator share a baseline with no extra separator.
  const locatorX=left+matrixWidth*2.8/5.3;
  text(t.passenger,left,246,32,locatorX-left-22);
  text(boarding?"PNR":"Booking reference",locatorX,202,2*units,right-locatorX,{...label,color:"#555"});
  text(t.ref,locatorX,246,6*units,right-locatorX,{spacing:1});

  // Preserve the reference's 1/.7/.7/1.2/1.2/.5/.5/.5 flight grid.
  // The carrier can use the free caption space up to the origin column.
  const weight=t.details.reduce((sum,col)=>sum+col[3],0);
  let x=left;
  for(const [i,[key,v,caption,fraction]] of t.details.entries()){
    const step=matrixWidth*fraction/weight;
    const available=step-9;
    text(key,x,302,labelSize,available,label);
    const str=caps(v);
    if(str.length>240)throw Error("TICKET_FIELD_TOO_LONG");
    if(!caption&&width(str,24)>available*1.35&&str.includes(" ")){
      const words=str.split(" ");
      let best=1,balance=Infinity;
      for(let n=1;n<words.length;n++){
        const longest=Math.max(width(words.slice(0,n).join(" "),24),width(words.slice(n).join(" "),24));
        if(longest<balance){balance=longest;best=n;}
      }
      text(words.slice(0,best).join(" "),x,332,24,available);
      text(words.slice(best).join(" "),x,358,24,available);
    }else{
      text(str,x,332,24,available);
      if(caption)text(caption,x,i===0?356:358,secondary,i===0&&boarding?matrixWidth*.37:available,{spacing:.2*units});
    }
    x+=step;
  }

  // One unfilled 60% frame with no dividers. Use the exact boarding
  // columns, and space longer service labels according to their widths.
  parts.push(`<rect x="82.5" y="381.5" width="${compact(boxWidth-3.4)}" height="81.8" fill="none" stroke="#000" stroke-width="3.4"/>`);
  const sizes=t.focus.map(([key,v])=>Math.max(width(caps(key),labelSize,true,label.spacing),width(caps(v)||"—",5*units)));
  const sum=sizes.reduce((a,b)=>a+b,0);
  const fit=Math.min(1,(boxWidth-88)/sum);
  const gap=(boxWidth-8-sum*fit)/4;
  x=left+4;
  t.focus.forEach(([key,v],i)=>{
    const step=sizes[i]*fit+gap;
    const mid=boarding?[156.5,333,571.7,777][i]:x+step/2;
    const available=boarding?[136,188,254,126][i]:step-12;
    text(key,mid,411,labelSize,available,{...label,...center});
    text(v,mid,446,5*units,available,center);
    x+=step;
  });

  const small=7*192/72;
  const foot={regular:true,mixed:true,spacing:.2*192/72,color:"#111"};
  const number=(boarding&&t.ticket)||t.documentNumber;
  const ticketWidth=text("Ticket No: "+number,footerLeft,520,small,t.note?555:right-footerLeft,foot);
  if(t.note){
    const noteX=footerLeft+ticketWidth+48;
    text(t.note,noteX,520,small,right-noteX,foot);
  }
  parts.push(`<rect x="${footerLeft}" y="536" width="${right-footerLeft}" height="2" fill="#000"/>`);
  text("SKANDI CLUB",footerLeft,565,small,400,label);
  if(t.club)text(t.club,footerLeft,587,small,760,{spacing:.9*192/72});
  text("SKANDI TRAVELS — TRAVEL DOCUMENT",right,589,1.75*units,515,{anchor:"end"});
  parts.push("</g>");
  metrics.end();
  parts.push(barcode(t.payload));
  return parts;
}

export function renderAtbTicket(input){
  const variant=input.variant;
  if(!Object.hasOwn(titles,variant))throw Error("TICKET_TYPE_INVALID");
  const title=titles[variant],t=ticketFields(input);
  const parts=composeTicket(t,title,variant==="BOARDING_CARD");

  const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" role="img" aria-label="SKANDI ${title}">${parts.join("")}</svg>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="skandi-atb" content="3">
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
  doc.registerFont("TicketRegular",pdfRegular);
  doc.registerFont("TicketBold",pdfBold);
  const chunks=[];
  const result=new Promise((resolve,reject)=>{
    doc.on("data",chunk=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
  });
  SVGtoPDF(doc,html.slice(html.indexOf("<svg "),html.lastIndexOf("</svg>")+6),0,0,{
    width:doc.page.width,height:doc.page.height,
    fontCallback:(name,bold)=>/courier/i.test(name)?"Courier-Bold":bold?"TicketBold":"TicketRegular",
    imageCallback:src=>{
      if(src!=="data:image/jpeg;base64,"+atbWordmark)throw Error("TICKET_IMAGE_INVALID");
      return src;
    },
    documentCallback:()=>{throw Error("TICKET_REFERENCE_INVALID");},
    warningCallback:()=>{throw Error("TICKET_PDF_RENDER_FAILED");}
  });
  doc.end();
  return result;
}
