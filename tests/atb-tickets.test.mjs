import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
const require=createRequire(new URL("../scripts/package.json",import.meta.url));
const {PDFDocument:Reader}=require("pdf-lib");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function core(name,bindings,exports){
  const src=read("src/backend/SKANDI_CORE/"+name+".js").replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
  return Function(...Object.keys(bindings),src+"\nreturn {"+exports+"}")(...Object.values(bindings));
}
const bookingId=randomUUID(),passengerId=randomUUID(),componentId=randomUUID(),segmentId=randomUUID();
const bcbp="M1"+"SYNTHETIC TEST DATA ".repeat(5)+"   ";
const inputs=[
  ["BOARDING_PASS","BOARDING_CARD","AIR","BOARDING PASS","GATE","BP"],
  ["TRANSFER_DOCUMENT","TRANSFER_TICKET","TRANSFER","TRANSFER TICKET","PICKUP TIME","TRF"],
  ["VOUCHER","TOUR_TICKET","GUIDED_TOUR","TOUR TICKET","GUIDE","TOUR"],
  ["ACTIVITY_TICKET","ACTIVITY_TICKET","ACTIVITY","ACTIVITY TICKET","ADMISSION","ACT"],
  ["EXCURSION_TICKET","EXCURSION_TICKET","GUIDED_TOUR","EXCURSION TICKET","MEETING POINT","EXC"],
  ["SERVICE_VOUCHER","SERVICE_VOUCHER","HOTEL","SERVICE VOUCHER","VALID TO","VCH"]
];
function fixture(kind){
  const records={
    altea_bookings:[{id:bookingId,booking_reference:"DEMO123",booking_type:"CHARTER",status:"confirmed"}],
    altea_passengers:[{id:passengerId,booking_id:bookingId,display_name:"Test & Guest",seat_number:"11B",payload:{bcbpPayload:bcbp}}],
    altea_segments:[{id:segmentId,booking_id:bookingId,segment_type:"FLIGHT",flight_number:"DEMO1",origin:"AAA",destination:"BBB",start_date:"2026-12-24",payload:{gate:"B12"}}],
    altea_booking_components:[{id:componentId,booking_id:bookingId,title:"Test service",component_type:kind,supplier:"SKANDI",status:"ACTIVE",quantity:1,
      payload:{meetingPoint:"Main entrance",activityTime:"10:00",pickupTime:"09:00",serviceDate:"2026-12-24",vehicleType:"Bus"}}],
    altea_documents:[],altea_booking_documents:[],altea_pnr_history:[]
  };
  const f={records,symbols:[],pdf:null,asset:null,session:{loggedIn:true,authorized:true,permissionKeys:["altea"],profile:{id:randomUUID()}}};
  const art=core("documentArtwork",{},"travelsMark");
  const renderer=core("atbTicket",{...art,Buffer,PDFDocument:require("pdfkit"),SVGtoPDF:require("svg-to-pdfkit"),
    bwip:{toSVG(options){f.symbols.push(options);return require("bwip-js").toSVG(options);}}},"renderAtbTicket,atbTicketPdf");
  const api=core("reservations",{...renderer,createHash,getStaffPortalSessionCore:async()=>f.session,
    reservationEdition:async()=>null,
    restRequest:async({table,method,body,query})=>{
      const rows=records[table];assert.ok(rows,table);
      if(method==="POST"){const row={id:randomUUID(),...structuredClone(body)};rows.push(row);return [structuredClone(row)];}
      const matches=rows.filter(row=>Object.entries(query).every(([k,v])=>!String(v).startsWith("eq.")||row[k]===v.slice(3)));
      if(method==="PATCH")matches.forEach(row=>Object.assign(row,structuredClone(body)));
      return structuredClone(matches);
    },
    prepareAssetUploadCore:async input=>{
      if(f.denied)throw Object.assign(Error("denied"),{code:"ASSET_WRITE_ACCESS_DENIED"});
      f.asset={id:randomUUID(),system:input.system,bucket:"skandi-private-assets",sha256:input.sha256,
        sizeBytes:input.file.size,mimeType:input.file.type,visibility:input.visibility};
      return {requestId:"request",upload:{bucket:f.asset.bucket,contentType:f.asset.mimeType,storagePath:"tickets/demo.pdf"}};
    },
    storageUploadBase64Object:async input=>{
      f.pdf=Buffer.from(input.dataBase64,"base64");
      return {ok:true,path:input.path,sizeBytes:f.pdf.length};
    },
    finalizeAssetUploadCore:async()=>({asset:f.wrong?{...f.asset,sha256:"mismatch"}:f.asset}),
    registerAssetUsageCore:async()=>{if(f.failLink)throw Error("unavailable");}
  },"generateAlteaBookingDocumentCore,requestedDocumentSpec,passengerPatch");
  f.generate=(documentType,options={})=>api.generateAlteaBookingDocumentCore({bookingId,passengerId,documentType,
    ...(kind==="AIR"?{segmentId}:{componentId}),...options});
  return Object.assign(f,api);
}
for(const [request,variant,kind,title,field,prefix] of inputs){
  test("ATB "+variant+" renders and stores one private ticket with local PDF417",async()=>{
    const f=fixture(kind);
    const {document:d,assetUpload,warnings}=await f.generate(request,{barcodePayload:"untrusted",bcbpPayload:"untrusted"});
    assert.deepEqual(warnings,[]);assert.equal(assetUpload,null);
    assert.equal(d.documentType,variant);assert.equal(d.assetStatus,"STORED");
    assert.equal(d.storageStatus,"issued");assert.equal(d.passengerId,passengerId);
    assert.equal(d.payload.segmentId,kind==="AIR"?segmentId:null);
    assert.equal(d.payload.componentId,kind==="AIR"?null:componentId);
    assert.ok(d.documentNumber.startsWith("SK-"+prefix+"-"));
    assert.equal(f.records.altea_booking_documents[0].status,"ACTIVE");
    assert.equal(f.records.altea_pnr_history[0].event_type,"DOCUMENT_GENERATED");
    assert.match(d.htmlSnapshot,/size:203\.2mm 82\.55mm/);
    assert.match(d.htmlSnapshot,/height="12" fill="#022e64"/);
    assert.ok(d.htmlSnapshot.includes('fill="#fff" text-anchor="middle">'+title+'</text>'));
    assert.ok(d.htmlSnapshot.includes(">"+field+"</text>"));assert.match(d.htmlSnapshot,/TEST &amp; GUEST/);
    assert.doesNotMatch(d.htmlSnapshot,/https:\/\/|<script|barcodeapi|metafloor|untrusted/);
    assert.equal(f.symbols[0].bcid,"pdf417");
    assert.equal(f.symbols[0].text,kind==="AIR"?bcbp:"SKANDI|"+variant+"|"+d.documentNumber);
    assert.equal(f.asset.visibility,"PRIVATE");assert.equal(f.asset.mimeType,"application/pdf");
    assert.equal(createHash("sha256").update(f.pdf).digest("hex"),f.asset.sha256);
    const pdf=await Reader.load(f.pdf);assert.equal(pdf.getPageCount(),1);
    const size=pdf.getPage(0).getSize();
    assert.ok(Math.abs(size.width-576)<.01&&Math.abs(size.height-234)<.01);
  });
}
test("board only the selected passenger and flight using an unambiguous stored DCS barcode",async()=>{
  const f=fixture("AIR"),r=f.records,p=r.altea_passengers[0];
  delete p.payload.bcbpPayload;
  await assert.rejects(f.generate("BOARDING_CARD",{bcbpPayload:bcbp}),/AUTHORITATIVE_BCBP/);
  r.altea_segments[0].payload.bcbp=bcbp;
  r.altea_passengers.push({...p,id:randomUUID()});
  await assert.rejects(f.generate("BOARDING_CARD"),/AUTHORITATIVE_BCBP/);
  r.altea_segments.push({...r.altea_segments[0],id:randomUUID()});
  await assert.rejects(f.generate("BOARDING_CARD",{segmentId:""}),/TICKET_FLIGHT_REQUIRED/);
  p.payload.bcbpBySegment={[segmentId]:bcbp};
  await assert.rejects(f.generate("BOARDING_CARD",{passengerId:randomUUID()}),/PASSENGER_REQUIRED/);
  assert.throws(()=>f.passengerPatch({payload:{bcbpPayload:bcbp}},p),/DCS_PAYLOAD_READ_ONLY/);
  assert.equal(r.altea_documents.length,0);
  await f.generate("BOARDING_CARD");assert.equal(f.symbols[0].text,bcbp);
});
test("ticketing keeps supplier, OPS, service and user access boundaries",async()=>{
  const f=fixture("TRANSFER"),c=f.records.altea_booking_components[0];
  assert.equal(f.requestedDocumentSpec("TOUR_TICKET",{component_type:"ACTIVITY"}).variant,"ACTIVITY_TICKET");
  assert.equal(f.requestedDocumentSpec("VOUCHER",{component_type:"EXCURSION"}).variant,"EXCURSION_TICKET");
  assert.equal(f.requestedDocumentSpec("TICKET").variant,"SERVICE_VOUCHER");
  assert.equal(f.requestedDocumentSpec("BAG_TAG").variant,"BAGGAGE_TAG");
  for(const type of ["ETKT","EMD","AIRLINE_BOARDING_PASS"])await assert.rejects(f.generate(type),/SUPPLIER_DOCUMENT/);
  f.records.altea_bookings[0].booking_type="FLIGHT_ONLY";
  await assert.rejects(f.generate("BOARDING_CARD"),/DCS_AUTHORITY/);
  await assert.rejects(f.generate("TOUR_TICKET"),/TICKET_COMPONENT_MISMATCH/);
  await assert.rejects(f.generate("TRANSFER_TICKET",{componentId:randomUUID()}),/TICKET_COMPONENT_REQUIRED/);
  c.payload.datedInventoryId=randomUUID();
  await assert.rejects(f.generate("VOUCHER"),/OPS_TRANSPORT_DCS/);
  c.status="CANCELLED";await assert.rejects(f.generate("TRANSFER_TICKET"),/TICKET_COMPONENT_REQUIRED/);
  f.session.permissionPreset="read-only";await assert.rejects(f.generate("VOUCHER"),/WRITE_ACCESS_DENIED/);
  assert.equal(f.records.altea_documents.length,0);
});
test("unverified storage and private write failures cannot issue a ticket",async()=>{
  for(const scenario of ["denied","wrong","failLink"]){
    const f=fixture("ACTIVITY");f[scenario]=true;
    const {document:d,warnings}=await f.generate("ACTIVITY_TICKET");
    assert.equal(d.storageStatus,"draft");assert.equal(d.assetStatus,"PREPARE_FAILED");
    assert.equal(f.records.altea_booking_documents[0].status,"DRAFT");
    assert.equal(warnings.length,1);
  }
});
test("the transfer scanner resolves an issued ticket only for the matching active service",()=>{
  const js=read("altea-embeds/altea-reservations/skandi-altea-reservations.part-03.js");
  const source=js.slice(js.indexOf("function transferTicketPassenger("),js.indexOf("function transferScan()"));
  const d={documentType:"TRANSFER_TICKET",documentNumber:"DEMO",provider:"SKANDI",storageStatus:"issued",bookingId,
    issuedAt:"test",assetStatus:"STORED",assetId:randomUUID(),passengerId,payload:{componentId}};
  const find=Function("booking","workspace","transferPaxId",source+";return transferTicketPassenger")(
    ()=>({id:bookingId}),()=>({documents:[d]}),p=>p.id);
  const passengers=[{id:randomUUID()},{id:passengerId}],code="SKANDI|TRANSFER_TICKET|DEMO";
  assert.equal(find(code,{bookingId,componentId},passengers),passengers[1]);
  assert.equal(find(code,{bookingId,componentId:randomUUID()},passengers),null);
  d.storageStatus="voided";assert.equal(find(code,{bookingId,componentId},passengers),null);
});
