import { expandBookingTables } from "backend/SKANDI_CORE/documentBookingTables";
import { normalizeRichHtml } from "backend/SKANDI_CORE/documentRich";
// Shared by the creator, issuing services and booking dispatch. No network calls
// here. Only the caller may load an authorized source, booking or definition.
const locales=["en","sv","no","da","fi"];
export function documentLanguage(value){
  const code=String(value||"").trim().toLowerCase().split(/[-_]/)[0];
  return ["nb","nn"].includes(code)?"no":code==="dk"?"da":code==="se"?"sv":code;
}
export function bookingLanguage(row){
  const p=row?.payload||{};
  return documentLanguage(p.documentLanguage||p.customerLanguage||p.language||p.locale||
    p.search?.language||p.cart?.language||p.search?.locale||row?.language);
}
export function chooseEdition(source,requested,strict=false){
  const base=source.language||"en",language=documentLanguage(requested)||base;
  if(language===base)return base;
  if(locales.includes(language)&&Object.hasOwn(source.translations||{},language))return language;
  if(strict)throw new Error("DOCUMENT_LANGUAGE_UNAVAILABLE");
  return base;
}
export function letterhead(data={},strict=false){
  const clean=(v,n)=>{
    if(v!=null&&(typeof v!=="string"||v.length>n||/[\x00-\x1f]/.test(v)))throw new Error("DOCUMENT_ISSUER_INVALID");
    return (v||"").trim();
  };

  const region=data.region||"INT";
  const issuer=clean(data.issuer,100),office=clean(data.office,120),contact=clean(data.contact,90),registration=clean(data.registration,16);
  if(!["US","SE","INT"].includes(region)||strict&&(
    region!=="INT"&&(!issuer||!office)||region==="US"&&!contact||
    region==="SE"&&!/^\d{6}-?\d{4}$/.test(registration)))throw new Error("DOCUMENT_ISSUER_INVALID");
  const size=data.fontSize;
  if(size!==undefined&&(!Number.isInteger(size)||size<9||size>16))throw new Error("DOCUMENT_FONT_SIZE");
  return {region,issuer,office,contact,...(size!==undefined?{fontSize:size}:{}),registration:region==="SE"?registration:""};
}
// Translation content can never change permissions, source bindings, field keys,
// order, mandatory answers, jurisdiction or workflow.
export function translateDesign(d,requested){
  const language=chooseEdition(d,requested,true);
  const {translations,...base}=d;
  const t=translations?.[language];
  if(!t)return {...base,language};
  return {...base,language,title:t.title,sections:t.sections,...t.header,
    fields:d.fields.map(f=>({...f,...t.fields[f.key]}))};
}
export function localizedSchema(schema,requested){
  const {translations,...layout}=schema.layout;
  const language=chooseEdition(schema.layout,requested,true);
  const t=translations?.[language];
  if(!t)return {...schema,layout:{...layout,language}};
  const grid={},properties={};
  for(const key of schema.order){
    const copy=t.fields[key],field=schema.properties[key];
    if(!copy?.label)throw new Error("DOCUMENT_TRANSLATION_INCOMPLETE");
    properties[key]={...field,label:copy.label,...(field.enum?{enum:copy.options}:{})};
    grid[key]={...layout.grid[key],group:copy.group};
  }
  return {...schema,properties,layout:{...layout,language,title:t.title,sections:t.sections,grid,
    ...(layout.header?{header:{...layout.header,...t.header}}:{})}};
}

// Single allowlist for the insert menu, the private cart projection, conditional
// sections and issued values. Client data never supplies a property path.
export const bookingSources=Object.freeze({
  reference:"Booking reference",date:"Booking created",status:"Booking status",currency:"Currency",total:"Booking total",
  product:"Product type",payment:"Payment status",airReference:"Airline reference",carrier:"First marketing carrier",
  flight:"First flight number",origin:"First departure airport",destination:"First arrival airport",
  departure:"First departure time",arrival:"First arrival time",hotel:"Hotel name",hotelReference:"Hotel reference",
  checkIn:"Hotel check-in",checkOut:"Hotel check-out",room:"First room type",transfer:"Transfer service",
  car:"Rental vehicle",carReference:"Rental reference",pickup:"Car pickup",dropoff:"Car return"
});
const segment="airOrder.slices.0.segments.0.";
const paths={
  product:"productType",payment:"payment.status",airReference:"airOrder.bookingReference",
  carrier:segment+"marketingCarrier.iataCode",flight:segment+"marketingFlightNumber",flightAlternative:segment+"flightNumber",
  origin:segment+"origin.iataCode",destination:segment+"destination.iataCode",departure:segment+"departingAt",arrival:segment+"arrivingAt",
  hotel:"stayBooking.accommodation.name",hotelReference:"stayBooking.reference",checkIn:"stayBooking.checkInDate",
  checkOut:"stayBooking.checkOutDate",room:"stayBooking.rooms.0.name",roomAlternative:"stayBooking.rooms.0.roomName",
  transfer:"transfer.title",transferName:"transfer.name",transferService:"transfer.serviceName",
  car:"carBooking.car.name",carReference:"carBooking.reference",pickup:"carBooking.pickupDateTime",dropoff:"carBooking.dropoffDateTime"
};
// Select only the permitted scalar leaves, never complete passenger, payment or order objects.
const alias=key=>"dc_"+key.toLowerCase();
export function bookingProjection(schema){
  const keys=new Set(Object.values(schema.properties||{}).map(field=>field.bookingSource));
  for(const section of schema.layout?.sections||[])if(section.when)keys.add(section.when.source);
  if(keys.has("room"))keys.add("roomAlternative");
  if(keys.has("flight"))keys.add("flightAlternative");
  if(keys.has("transfer")){keys.add("transferName");keys.add("transferService");}
  // Preserve JSON scalar types. An unexpected object must be rejected by scalar(),
  // never serialized into the document as if it were a string.
  return Object.entries(paths).filter(([key])=>keys.has(key)).map(([key,path])=>
    alias(key)+":payload->"+path.split(".").join("->")).join(",");
}

function scalar(value){
  if(typeof value==="number"&&Number.isFinite(value))return String(value);
  if(typeof value!=="string")return "";
  const clean=value.trim();
  return clean.length<=240&&!/[\u0000-\u001f]/.test(clean)?clean:"";
}
export function documentFacts(row){
  const read=key=>scalar(Object.hasOwn(row,alias(key))?row[alias(key)]:paths[key].split(".").reduce((v,k)=>v?.[k],row.payload));
  const facts={reference:scalar(row.booking_reference||row.pnr||row.cart_id||row.booking_id),
    date:scalar(row.created_at).slice(0,10),status:scalar(row.status),currency:scalar(row.currency),
    total:scalar(row.total??row.total_amount)};
  for(const key of Object.keys(bookingSources))if(Object.hasOwn(paths,key))facts[key]=read(key);
  facts.room ||= read("roomAlternative");
  facts.flight ||= read("flightAlternative");
  facts.transfer ||= read("transferName")||read("transferService");
  return facts;
}

export function validateCondition(when,strict=true){
  if(!when||typeof when.source!=="string"||!Object.hasOwn(bookingSources,when.source)||
    !["present","missing","equals","above","below"].includes(when.op))throw Error("CREATOR_CONDITION");
  const value=["present","missing"].includes(when.op)?"":scalar(when.value);
  if((["above","below"].includes(when.op)&&(when.source!=="total"||value&&!/^-?\d+(\.\d+)?$/.test(value)))||
    (strict&&["equals","above","below"].includes(when.op)&&!value))throw Error("CREATOR_CONDITION");
  return {source:when.source,op:when.op,value};
}
export function resolveBookingSections(layout,facts){
  if(!layout.sections?.some(s=>s.when))return layout;
  const sections=[];
  for(const {when,...section} of layout.sections){
    if(when){
      const rule=validateCondition(when),value=scalar(facts[rule.source]);
      if(rule.op==="missing"?!!value:!value)continue;
      if(rule.op==="equals"&&value.toLowerCase()!==rule.value.toLowerCase())continue;
      if(rule.op==="above"&&!(Number(value)>Number(rule.value)))continue;
      if(rule.op==="below"&&!(Number(value)<Number(rule.value)))continue;
    }
    sections.push(section);
  }
  // Pin only applicable text. A member cannot infer omitted conditions or read hidden sections.
  return {...layout,sections};
}


// Check availability at creation time. Previously issued documents keep their
// pinned schema and access rights even after a template has expired.
export function templateAvailable(layout,day=new Date().toISOString().slice(0,10)){
  const release=layout?.release;
  return !release||(!release.withdrawnAt&&(!release.effectiveDate||release.effectiveDate<=day)&&
    (!release.expiresOn||release.expiresOn>day));
}
// Only customer-visible, server-owned booking facts may enter an automatic
// confirmation. Issued or approval-bound copies take a separate path.
export function bookingEdition(def,booking,{preview=false,rows={}}={}){
  if(!def?.field_schema?.layout?.creator)return null;
  if(!templateAvailable(def.field_schema.layout))throw Error("DOCUMENT_RELEASE_CLOSED");
  const schema=def.field_schema, layout=schema.layout;
  if(!def.active||!["C01","C02"].includes(def.code)||!layout.booking||
    layout.kind!==(def.code==="C01"?"CONFIRMATION":"INVOICE")||
    def.customer_instance_access!=="SECURE_MEMBER_OR_ACCESS_CODE")throw new Error("DOCUMENT_FORM_LOCKED");
  const local=localizedSchema(schema,bookingLanguage(booking));
  if(!preview&&(def.settings?.requires_signature||def.settings?.requires_approval))throw new Error("DOCUMENT_APPROVAL_REQUIRED");
  const facts=documentFacts(booking);
  local.layout=expandBookingTables(resolveBookingSections(local.layout,facts),rows);
  const fields=[];
  for(const key of local.order){
    const f=local.properties[key];
    if(!f.bookingSource||!f.customerVisible||!f.readOnly||!Object.hasOwn(facts,f.bookingSource)){
      if(!preview&&local.required.includes(key))throw new Error("DOCUMENT_REQUIRED_FIELDS_MISSING");
      continue;
    }
    const value=facts[f.bookingSource];
    if(value==null||value===""){
      if(local.required.includes(key))throw new Error("DOCUMENT_REQUIRED_FIELDS_MISSING");
      continue;
    }
    fields.push({key,label:f.label,text:String(value)});
  }
  if(!fields.some(f=>local.properties[f.key].bookingSource==="reference"))throw new Error("DOCUMENT_BOOKING_REQUIRED");
  return {code:def.code,version:def.template_version,layout:local.layout,fields};
}
// legal_policies.sections is already revisioned JSON. One namespaced envelope
// on the first section travels with the existing content hash and audit history.
// Strip it before sending a reader the selected language or building a PDF.
export function policyEdition(row,requested){
  const root=row.sections?.[0]?.editions;
  const sections=(row.sections||[]).map(({editions,...s})=>s);
  const language=chooseEdition(root||{},requested);
  const t=root?.translations?.[language];
  return {...row,sections,language,letterhead:root?.letterhead,
    languages:[root?.language||"en",...Object.keys(root?.translations||{})],
    ...(t?{title:t.title,summary:t.summary,introduction_html:t.introductionHtml,sections:t.sections,
      toc:[],body_html:"",body_plain_text:""}:{})};
}
export function policyLabel(row,language){
  const index=row.edition_index;
  const v=index?.[documentLanguage(language)];
  return v?.title?{...row,title:v.title,summary:v.summary}:row;
}

export function editionHtml({code,version,layout,fields},includeTitle=false){
  const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const h=layout.letterhead||{};
  const size=Number.isInteger(h.fontSize)&&h.fontSize>=9&&h.fontSize<=16?h.fontSize+"pt":"14px";
  // Booking and invoice HTML is delivered outside the editor stylesheet.
  // Only apply fixed presentation to tags that survived the document sanitizer.
  function rich(html){
    const clean=normalizeRichHtml(html);
    if(clean.startsWith("<table><thead>")){
      // HTML confirmations and invoices do not load the shared form stylesheet.
      const cell="border:1px solid #b7c7da;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere";
      return clean.replace("<table>",'<table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:90%">')
        .replace(/<th>/g,'<th scope="col" style="'+cell+';background:#e8eff7">')
        .replace(/<td>/g,'<td style="'+cell+'">');
    }
    const styles={
      note:"background:#edf4fa;border-left:3px solid #022e64;padding:10px;margin:10px 0",
      important:"background:#fff6e7;border-left:3px solid #af7622;padding:10px;margin:10px 0",
      checklist:"list-style-type:square;padding-left:20px",
      columns:"width:100%;table-layout:fixed;border-spacing:12px",
      facts:"width:100%;table-layout:fixed;text-align:left;border-spacing:6px",
      caption:"color:#47617a;font-style:italic",
      signature:"margin-top:32px;padding-top:6px;border-top:1px solid #70869b;width:66%"
    };
    return clean.replace(/ data-block="([a-z]+)"/g,(attr,key)=>Object.hasOwn(styles,key)?attr+' style="'+styles[key]+'"':attr);
  }
  const fallback=layout.style==="form"&&layout.kind==="AGREEMENT"?"start":"end";
  const targets=new Set(layout.sections.map(s=>s.anchor).filter(Boolean));
  const slots=new Map();
  for(const field of fields){
    const slot=layout.style==="form"?layout.grid?.[field.key]?.afterSection:null;
    const key=targets.has(slot)||slot==="start"||slot==="end"?slot:fallback;
    if(!slots.has(key))slots.set(key,[]);
    slots.get(key).push(field);
  }
  const grid=slot=>!slots.has(slot)?"":`<div style="display:grid;grid-template-columns:repeat(12,1fr)">${slots.get(slot).map(f=>`<div style="grid-column:span ${Number(layout.grid?.[f.key]?.width)||12};border:1px solid #bdc9d6;padding:7px"><small>${esc(f.label)}</small><br>${esc(f.text)}</div>`).join("")}</div>`;
  let sectionNumber=0;
  const certificate=layout.profile==="certificate"&&layout.style==="letter";
  return `<section lang="${esc(layout.language)}" style="font:${size}/1.4 Arial;color:#022e64;background:white;padding:20px;border-top:12px solid #022e64;border-bottom:1px solid #bdc9d6">
    ${includeTitle?`<h1${certificate?' style="text-align:center;border-bottom:1px solid #af8a48"':""}>${esc(layout.title)}</h1>`:""}<small>${esc(code)} · v${esc(version)} · ${esc(layout.language.toUpperCase())}</small>
    ${grid("start")}${layout.sections.map(s=>{
      if(!s.standalone||s.format!=="paragraph")sectionNumber++;
      return `<div ${s.anchor?`id="${esc(s.anchor)}"`:""} style="${s.format==="break"?"break-before:page":""}">${s.format==="paragraph"?"":`<h3>${s.format==="heading"||layout.style==="letter"?"":sectionNumber+". "}${esc(s.title)}</h3>`}${s.bodyHtml?rich(s.bodyHtml):`<p style="white-space:pre-line">${esc(s.body)}</p>`}</div>${grid(s.anchor)}`;
    }).join("")}${grid("end")}
    <small>${esc([h.issuer,h.office,h.registration,h.contact].filter(Boolean).join(" · "))}</small></section>`;
}
