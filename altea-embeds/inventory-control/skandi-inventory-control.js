
import React,{useEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import htm from "htm";
const html=htm.bind(React.createElement);


const SOURCE="SKANDI_INVENTORY_EMBED";
const PARENT="SKANDI_INVENTORY_PARENT";
const MASTER_PARENT="SKANDI_WIX_PARENT";
const VERSION="V12-INVENTORY-2026.12.10-AUTHORITY";
const GEOGRAPHY=["COUNTRY","STATE","REGION","DESTINATION","CITY","AREA"];
const NEW_REFERENCE_TYPES=["AIRLINE_ALLIANCE","HOTEL_GROUP","CORPORATE_GROUP","MANUFACTURER","VEHICLE_MODEL","PORT_TERMINAL","POINT_OF_INTEREST","CRUISE_LINE","RAIL_OPERATOR"];
const COMPANY_TYPES=["SUPPLIER","BRAND","AIRLINE_GROUP","AIRLINE_ALLIANCE","HOTEL_GROUP","CORPORATE_GROUP","MANUFACTURER","CRUISE_LINE","RAIL_OPERATOR"];
const STAFF_REFERENCE_TYPES=new Set(NEW_REFERENCE_TYPES);
const REFERENCE_LOCATIONS=["PORT_TERMINAL","POINT_OF_INTEREST"];
const TYPES=[...GEOGRAPHY,"AIRPORT","AIRLINE",...COMPANY_TYPES,...NEW_REFERENCE_TYPES.filter(t=>!COMPANY_TYPES.includes(t)),"HOTEL","FLIGHT","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"];
const SELLABLE=new Set(["HOTEL","FLIGHT","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"]);
const LABEL={COUNTRY:"Countries",DESTINATION:"Legacy places",CITY:"Cities",AREA:"Areas",STATE:"States",REGION:"Regions",BRAND:"Brands",AIRLINE_GROUP:"Airline groups",AIRLINE_ALLIANCE:"Airline alliances",HOTEL_GROUP:"Hotel groups",CORPORATE_GROUP:"Corporate groups",MANUFACTURER:"Manufacturers",VEHICLE_MODEL:"Vehicle models",PORT_TERMINAL:"Ports & terminals",POINT_OF_INTEREST:"Points of interest",CRUISE_LINE:"Cruise lines",RAIL_OPERATOR:"Rail operators",AIRPORT:"Airports",AIRLINE:"Airlines",SUPPLIER:"Suppliers",HOTEL:"Hotels",FLIGHT:"Flights",GUIDED_TOUR:"Guided Tours",ACTIVITY:"Activities",PARTNER_TICKET:"Partner Tickets",TRANSFER:"Transfers",CAR_RENTAL:"Car Rental",PACKAGE:"Packages",ANCILLARY:"Ancillaries"};
const MASTER_FILTERS=[...GEOGRAPHY,"AIRPORT","AIRLINE",...COMPANY_TYPES,...NEW_REFERENCE_TYPES.filter(t=>!COMPANY_TYPES.includes(t)),"HOTEL","FLIGHT","TOURS_ACTIVITIES","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY"];
const MASTER_FILTER_LABEL={...LABEL,TOURS_ACTIVITIES:"Tours & Activities"};
const STATUS=["DRAFT","REVIEW","PUBLISHED","HIDDEN","SUSPENDED","ARCHIVED"];
const requests=new Map();
const REQUEST_TIMEOUT_MS=30000;


const INTERNAL_ISSUE_PATTERN=/(?:\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}\b|\b(?:Wix|Duffel|Supabase|GraphQL|RLS|backend|web.?method|bootstrap|bridge|schema|database|provider|upstream|internal server|API endpoint|TypeError|ReferenceError|Cannot read properties|is not a function|HTTP [45][0-9]{2})\b)/i;
function logInventoryIssue(kind,details={}){
  // Internal-only diagnostics. Never include record data, customer data or credentials.
  console.error("[ALTEA Inventory Control]",{kind,at:new Date().toISOString(),...details});
}
function employeeErrorMessage(message,fallback="The action could not be completed. Please try again."){
  const raw=text(message).trim();
  if(/(?:AUTH_REQUIRED|NOT_AUTHENTICATED|SESSION_EXPIRED|LOGIN_REQUIRED)/i.test(raw))return "Your session has ended. Sign in again.";
  if(/(?:ACCESS_DENIED|PERMISSION_DENIED|FORBIDDEN|NOT_AUTHORIZED)/i.test(raw))return "You do not have access to this action.";
  if(/(?:RECORD_NOT_FOUND|ENTITY_NOT_FOUND)/i.test(raw))return "The selected record could not be found.";
  if(!raw||INTERNAL_ISSUE_PATTERN.test(raw)||raw.length>230)return fallback;
  return raw.replace(/\s*\[[A-Z][A-Z0-9_]{3,}\]\s*/g,"").trim()||fallback;
}
function sourceDisplayLabel(value){
  const key=text(value).toUpperCase();
  return ({DUFFEL:"Supplier information",SUPPLIER:"Supplier record",SKANDI_PARTNER:"SKANDI Partner",SKANDI:"SKANDI TRAVELS",MANUAL:"Entered by staff",INVENTORY_CONTROL:"ALTEA"})[key]||employeeErrorMessage(value,"Supplier");
}
function resourceTypeDisplay(value){
  return ({HOTEL:"Hotel",ACCOMMODATION:"Hotel",AIRLINE:"Airline",AIRPORT:"Airport",DESTINATION:"Destination",CITY:"City",AIRCRAFT:"Aircraft"})[text(value).toUpperCase()]||"Travel inventory";
}
function channelDisplayLabel(value,catalog){
  if(value==="NUITEE")return "Nuitée";
  if(catalog?.catalogType==="SKANDI_PARTNER"&&value!=="AMADEUS")return `SKANDI Partner ${text(value).toUpperCase()==="DUFFEL"?"channel 1":"channel 2"}`;
  const key=text(value).toUpperCase();
  return ({AMADEUS:"ALTEA",DUFFEL:"Supplier channel 1",HOTELBEDS:"Supplier channel 2"})[key]||"Supplier";
}
function employeeAuditAction(value){
  return text(value).replace(/^(?:INVENTORY_|VOY_|ASSET_|SKANDI_)+/,"")
    .replace(/_/g," ").toLowerCase().replace(/\b\w/g,ch=>ch.toUpperCase())||"Updated";
}
function employeeAuditMessage(value){
  const raw=text(value).trim();
  if(!raw)return"—";
  return employeeErrorMessage(raw,"Operation recorded.")
    .replace(/\b(?:Wix|Duffel|Supabase|Amadeus|Hotelbeds)\b/gi,"Supplier");
}
function request(type,payload={}){
  const requestId=`INV-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;
  return new Promise((resolve,reject)=>{
    const timeoutMs=type.startsWith("INVENTORY_V9_TRANSLATE_")?90000:REQUEST_TIMEOUT_MS;
    const timer=setTimeout(()=>{requests.delete(requestId);logInventoryIssue("request-timeout",{action:type,requestId});reject(new Error("The request took too long. Please try again."))},timeoutMs);
    requests.set(requestId,{resolve,reject,timer,type});
    window.parent.postMessage({source:SOURCE,type,payload,requestId,timestamp:new Date().toISOString()},"*");
  });
}
function sendReady(){
  window.parent.postMessage({source:SOURCE,type:"INVENTORY_V9_READY",payload:{version:VERSION},requestId:`READY-${Date.now()}`},"*");
}
const clone=v=>JSON.parse(JSON.stringify(v??null));
const text=v=>String(v??"");
const numOrNull=v=>v===""||v===null||v===undefined?null:(Number.isFinite(Number(v))?Number(v):null);
const bool=v=>v===true||v==="true"||v==="YES";
function setPath(obj,path,value){
  const keys=path.split(".");let cur=obj;
  keys.forEach((k,i)=>{if(i===keys.length-1)cur[k]=value;else{if(!cur[k]||typeof cur[k]!=="object"||Array.isArray(cur[k]))cur[k]={};cur=cur[k]}});
}
function getPath(obj,path){return path.split(".").reduce((a,k)=>a?.[k],obj)}
function blankRecord(type){
  return{id:"",publicId:"",entityType:type,code:"",name:"",slug:"",status:"DRAFT",active:recordCapabilities({entityType:type}).content,customerVisible:false,staffVisible:true,alteaVisible:true,featured:false,homepageFeatured:false,sortPriority:100,parentEntityId:"",supplierEntityId:"",source:"SKANDI",sourceReference:"",details:{},commercial:{currency:"USD"},operations:{},seo:{},publication:{},payload:{}};
}
function recordBundle(type){return{record:blankRecord(type),localizedContent:[],media:[],relations:[],catalog:null}}
function statusPill(s,label=s){return html`<span className=${`pill ${text(s).toUpperCase()}`}>${label||"—"}</span>`}
function normalizeLocalized(row={}){
  return{...row,language:text(row.language||"EN").toUpperCase(),title:row.title||"",eyebrow:row.eyebrow||"",shortDescription:row.shortDescription??row.short_description??"",fullDescription:row.fullDescription??row.full_description??"",highlights:Array.isArray(row.highlights)?row.highlights:[],included:Array.isArray(row.included)?row.included:[],notIncluded:Array.isArray(row.notIncluded??row.not_included)?(row.notIncluded??row.not_included):[],importantInformation:row.importantInformation??row.important_information??"",seoTitle:row.seoTitle??row.seo_title??"",seoDescription:row.seoDescription??row.seo_description??"",content:row.content||{}}
}
function normalizeMedia(row={}){
  const payload=row.payload&&typeof row.payload==="object"&&!Array.isArray(row.payload)?row.payload:{};
  return{...row,id:row.id||"",mediaType:row.mediaType??row.media_type??"IMAGE",role:row.role||"GALLERY",url:row.url||"",altText:row.altText??row.alt_text??"",caption:row.caption||"",credit:row.credit||"",language:row.language||"",sortOrder:row.sortOrder??row.sort_order??100,active:row.active!==false,focalX:row.focalX??row.focal_x??null,focalY:row.focalY??row.focal_y??null,sourceKind:row.sourceKind??row.source_kind??"URL",storageBucket:row.storageBucket??row.storage_bucket??"",storagePath:row.storagePath??row.storage_path??"",payload,assetId:payload.assetId||row.assetId||""}
}
function isSupplierMedia(row){
  return [row?.payload?.provider,row?.provider,row?.source,row?.sourceKind,row?.source_kind]
    .some(value=>["DUFFEL","SUPPLIER","PROVIDER"].includes(text(value).trim().toUpperCase()));
}
function isReferenceMediaDefault(row){
  return isSupplierMedia(row)||row.sourceKind==="LEGACY_PROJECTION_BACKFILL";
}
function isManualMedia(row){
  return !isReferenceMediaDefault(row)&&(Boolean(row.assetId)||["UPLOAD","ASSET_LIBRARY"].includes(text(row.sourceKind).toUpperCase()));
}
function mediaInSlot(media,roles){
  const rank=item=>isManualMedia(item)?0:isSupplierMedia(item)?1:2;
  return media.filter(item=>item.active!==false&&item.mediaType==="IMAGE"&&item.url&&roles.includes(item.role))
    .sort((a,b)=>rank(a)-rank(b)||roles.indexOf(a.role)-roles.indexOf(b.role)||a.sortOrder-b.sortOrder)[0];
}
function mediaWithLibraryAsset(row,role,asset){
  return normalizeMedia({...row,role,mediaType:asset.assetType||"IMAGE",active:true,url:asset.publicUrl,assetId:asset.id,sourceKind:"ASSET_LIBRARY",
    storageBucket:asset.bucket,storagePath:asset.storagePath,altText:row.altText||asset.altText||asset.displayName||"",
    payload:{...row.payload,...(row.payload?.originalAssetId&&asset.id!==row.assetId?{originalAssetId:null,crop:null}:{}),...(row.payload?.role?{role}:{}),assetId:asset.id,assetCode:asset.assetCode}});
}
function replaceDisplayMedia(rows,role,asset){
  const manual=mediaInSlot(rows.filter(row=>isManualSlotMedia(row,role)),[role,"ICON"]);
  if(manual)return rows.map(row=>row===manual?mediaWithLibraryAsset(row,role,asset):row);
  return [...rows,mediaWithLibraryAsset({},role,asset)];
}
function isManualSlotMedia(row,role){
  return isManualMedia(row)&&(row.role===role||(role==="THUMBNAIL"&&row.role==="ICON"));
}
function normalizeRelation(row={}){
  return{...row,id:row.id||"",relationType:row.relationType??row.relation_type??"RELATED",targetEntityId:row.targetEntityId??row.target_entity_id??"",targetRecordType:row.targetRecordType??row.target_record_type??"",targetRecordId:row.targetRecordId??row.target_record_id??"",sequenceNo:row.sequenceNo??row.sequence_no??100,active:row.active!==false}
}


const RELATION_TYPES=[
  {value:"HOTEL",label:"Hotel",target:"HOTEL"},
  {value:"FLIGHT",label:"Flight",target:"FLIGHT"},
  {value:"GUIDED_TOUR",label:"Guided tour",target:"GUIDED_TOUR"},
  {value:"ACTIVITY",label:"Activity",target:"ACTIVITY"},
  {value:"PARTNER_TICKET",label:"Ticket",target:"PARTNER_TICKET"},
  {value:"TRANSFER",label:"Transfer",target:"TRANSFER"},
  {value:"CAR_RENTAL",label:"Car rental",target:"CAR_RENTAL"},
  {value:"PACKAGE",label:"Package",target:"PACKAGE"},
  {value:"ANCILLARY",label:"Ancillary",target:"ANCILLARY"},
  {value:"AIRPORT",label:"Airport",target:"AIRPORT"},
  {value:"CHAIN",label:"Legacy company link",target:"SUPPLIER"},
  {value:"BRAND",label:"Brand",target:"BRAND"},
  {value:"AIRLINE_GROUP",label:"Airline group",target:"AIRLINE_GROUP"},
  {value:"AIRLINE_ALLIANCE",label:"Airline alliance",target:"AIRLINE_ALLIANCE"},
  {value:"HOTEL_GROUP",label:"Hotel group",target:"HOTEL_GROUP"},
  {value:"CORPORATE_GROUP",label:"Corporate group",target:"CORPORATE_GROUP"},
  {value:"MANUFACTURER",label:"Manufacturer",target:"MANUFACTURER"},
  {value:"VEHICLE_MODEL",label:"Vehicle model",target:"VEHICLE_MODEL"},
  {value:"PORT_TERMINAL",label:"Port / terminal",target:"PORT_TERMINAL"},
  {value:"POINT_OF_INTEREST",label:"Point of interest",target:"POINT_OF_INTEREST"},
  {value:"CRUISE_LINE",label:"Cruise line",target:"CRUISE_LINE"},
  {value:"RAIL_OPERATOR",label:"Rail operator",target:"RAIL_OPERATOR"},
  {value:"BOOKING_SUPPLIER",label:"Booking supplier",target:"SUPPLIER"},
  {value:"AIRLINE",label:"Airline",target:"AIRLINE"},
  {value:"AREA",label:"Area",target:"AREA"},
  {value:"DESTINATION",label:"Legacy place",target:"DESTINATION"},
  {value:"CITY",label:"City",target:"CITY"},
  {value:"REGION",label:"Region",target:"REGION"},
  {value:"STATE",label:"State",target:"STATE"},
  {value:"COUNTRY",label:"Country",target:"COUNTRY"}
];
function allowedHierarchyTypes(type){
  if(GEOGRAPHY.includes(type))return GEOGRAPHY.slice(0,GEOGRAPHY.indexOf(type));
  if(type==="BRAND")return ["COUNTRY","HOTEL_GROUP","CORPORATE_GROUP","AIRLINE_GROUP","MANUFACTURER"];
  if(type==="AIRLINE_ALLIANCE")return [];
  if(COMPANY_TYPES.includes(type))return ["COUNTRY","CORPORATE_GROUP"];
  if(type==="VEHICLE_MODEL")return ["MANUFACTURER","COUNTRY"];
  if(REFERENCE_LOCATIONS.includes(type))return [...GEOGRAPHY,"AIRPORT"];
  if(type==="AIRLINE")return ["BOOKING_SUPPLIER","AIRLINE_GROUP","AIRLINE_ALLIANCE","BRAND","COUNTRY","CITY","AIRPORT"];
  if(type==="AIRPORT")return ["CITY","COUNTRY","AIRLINE"];
  if(type==="HOTEL")return [...GEOGRAPHY,"AIRPORT","BOOKING_SUPPLIER","BRAND","HOTEL_GROUP","CHAIN"];
  if(type==="TRANSFER")return [...GEOGRAPHY,"AIRPORT","BOOKING_SUPPLIER","BRAND","VEHICLE_MODEL","PORT_TERMINAL","POINT_OF_INTEREST","RAIL_OPERATOR","ANCILLARY"];
  if(type==="CAR_RENTAL")return [...GEOGRAPHY,"AIRPORT","BOOKING_SUPPLIER","BRAND","VEHICLE_MODEL","PORT_TERMINAL","ANCILLARY"];
  if(["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(type))return [...GEOGRAPHY,"BOOKING_SUPPLIER","BRAND","POINT_OF_INTEREST","PORT_TERMINAL","ANCILLARY"];
  return RELATION_TYPES.map(x=>x.value).filter(kind=>!["CHAIN","AIRLINE_GROUP"].includes(kind));
}
function ownsGeographicParent(type){
  return ["STATE","REGION","DESTINATION","CITY","AREA","HOTEL","FLIGHT","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY","PORT_TERMINAL","POINT_OF_INTEREST"].includes(type);
}
function geographyAncestors(parentId,records){
  const byId=new Map((records||[]).map(row=>[row.id,row])),out=[],seen=new Set();
  for(let id=parentId;id&&!seen.has(id)&&out.length<8;){
    seen.add(id);const row=byId.get(id);
    if(!row||!["COUNTRY","STATE","REGION","DESTINATION","CITY","AREA"].includes(row.entityType))break;
    out.push(row);id=row.parentEntityId;
  }
  return out;
}

function geographicParentChoices(record,records,legalParents,countryFilter=""){
  const self=record.id, current=record.parentEntityId;
  return (records||[]).filter(item=>{
    if(item.id===self)return false;
    if(item.id===current)return true;
    if(!legalParents.includes(item.entityType)||item.active===false||item.status==="ARCHIVED")return false;
    const chain=geographyAncestors(item.id,records);
    if(chain.some(row=>row.id===self))return false;
    return !countryFilter||chain.some(row=>row.entityType==="COUNTRY"&&row.id===countryFilter);
  }).map(item=>{
    const chain=geographyAncestors(item.id,records);
    const label=[...chain].reverse().map(row=>row.name).join(" › ")||item.name;
    return {value:item.id,label:label+" · "+prettyKey(item.entityType)+(item.active===false?" (inactive)":"")};
  }).sort((a,b)=>a.label.localeCompare(b.label));
}
function geographicFactSource(ancestors,key){
 if(!["currency","timezone"].includes(key))return null;
 for(const row of ancestors||[]){
  if(row.active===false||row.status==="ARCHIVED")break;
  const d=row.details||{};
  if(Array.isArray(d.geographyInheritance)&&d.geographyInheritance.includes(key))continue;
  if(typeof d[key]==="string"&&d[key].trim())return {value:d[key],sourceId:row.id,sourceName:row.name,sourceType:row.entityType};
 }
 return null;
}
function GeographicFactEditor({record,field,records,update}){
 const key=field.path.split(".").at(-1),modes=Array.isArray(record.details?.geographyInheritance)?record.details.geographyInheritance:[];
 const inherited=modes.includes(key),source=geographicFactSource(geographyAncestors(record.parentEntityId,records),key);
 const value=getPath(record,field.path);
 function changeMode(next){
  if(next==="parent"){update("details.geographyInheritance",[...new Set([...modes,key])]);update(field.path,source?.value||"");}
  else {update("details.geographyInheritance",modes.filter(item=>item!==key));if(inherited)update(field.path,source?.value||"");}
 }
 return html`<div className="smartobject"><${Field} label=${field.label+" source"} type="select" options=${[{value:"local",label:"Local / saved value"},{value:"parent",label:"Inherit from parent"}]} value=${inherited?"parent":"local"} onChange=${changeMode}/>
 ${inherited?html`<${Field} label=${field.label} value=${source?.value||""} disabled=${true} help=${source?"Inherited from "+source.sourceName:"No parent has a current value. Review the parent or set a local value."}/>`:html`<${SchemaScalar} field=${field} records=${records} value=${value} onChange=${v=>update(field.path,v)}/>${source?html`<small>Parent value: ${source.value} · ${source.sourceName}</small>`:null}`}
 ${key==="timezone"?html`<small>Confirm the local time zone before inheriting; countries and regions may span multiple zones.</small>`:null}</div>`;
}
function CountryIdentityCode({record,codes,update}){
 let names;try{names=new Intl.DisplayNames(["en"],{type:"region"})}catch(_){}
 const label=code=>{try{return names?.of(code)||code}catch(_){return code}};
 const options=optionList((codes||[]).map(code=>({value:code,label:label(code)+" · "+code})).sort((a,b)=>a.label.localeCompare(b.label)),record.code);
 const change=code=>{update("code",code);if(code&&!text(record.name).trim())update("name",label(code));};
 return codes?.length?html`<${Field} label="ISO Country Code" type="select" options=${options} value=${record.code||""} onChange=${change} help="Select an ISO country or territory. If the name is blank, the country name fills it in."/>`:html`<${Field} label="ISO Country Code" value=${record.code||""} onChange=${v=>update("code",v.toUpperCase())} help="Country reference list is unavailable in this backend version."}/>`;
}
function GeographicParentPicker({record,records,legalParents,onChange,help}){
  const [country,setCountry]=useState("");
  const options=geographicParentChoices(record,records,legalParents,country);
  if(record.parentEntityId&&!options.some(item=>item.value===record.parentEntityId))options.unshift({value:record.parentEntityId,label:"Saved parent (unresolved) · "+record.parentEntityId});
  const countries=(records||[]).filter(row=>row.entityType==="COUNTRY"&&row.active!==false&&row.status!=="ARCHIVED").sort((a,b)=>a.name.localeCompare(b.name));
  const chain=geographyAncestors(record.parentEntityId,records);
  return html`<div className="smartgroup full">
    <div className="formgrid two">
      <${Field} label="Filter parent by country" type="select" options=${[{value:"",label:"All countries"},...countries.map(row=>({value:row.id,label:row.name}))]} value=${country} onChange=${setCountry}/>
      <${Field} label="Immediate geographic parent" type="select" options=${[{value:"",label:"Choose parent"},...options]} value=${record.parentEntityId||""} onChange=${onChange} help=${help||"Choose the closest containing place; optional levels may be skipped."}/>
    </div>
    ${chain.length?html`<p className="sub">Derived geography: ${[...chain].reverse().map(row=>row.name).join(" → ")}</p>`:record.parentEntityId?html`<p className="notice warn">The saved parent is not available in this directory. Review the existing reference before replacing it.</p>`:null}
  </div>`;
}

function hydrateHierarchy(bundle,records){
  const next=clone(bundle),rec=next.record||{},details=rec.details||{};
  next.relations=(next.relations||[]).map(normalizeRelation);
  // Geography belongs to the containing parent, never manufacture another
  // editable relationship from old copied IDs simply by opening the record.
  const additions=[["BOOKING_SUPPLIER",rec.supplierEntityId],["BRAND",details.brandId],["AIRLINE_GROUP",details.airlineGroupId],["AIRLINE_ALLIANCE",details.airlineAllianceId]];
  if(!ownsGeographicParent(rec.entityType))additions.push(["COUNTRY",details.countryId],["CITY",details.cityId]);
  for(const [kind,id] of additions)if(id&&!next.relations.some(r=>r.relationType===kind&&r.active!==false))next.relations.push(normalizeRelation({relationType:kind,targetEntityId:id}));
  return next;
}
function withHierarchyEdit(old,relations){
  const rec={...old.record,details:{...(old.record.details||{})}}, kinds=["COUNTRY","STATE","REGION","DESTINATION","CITY","AREA"];
  const get=kind=>{const row=relations.find(x=>x.relationType===kind&&x.active!==false);return row?(row.targetEntityId||row.targetRecordId||""):""};
  // Non-geographic relationship edits must never silently reparent a product.
  if(!ownsGeographicParent(rec.entityType)){
    for(const kind of kinds){const key=kind.toLowerCase()+"Id",value=get(kind);if(value)rec.details[key]=value;else if((old.relations||[]).some(x=>x.relationType===kind&&x.active!==false))delete rec.details[key]}
  }
  if((old.relations||[]).some(x=>x.relationType==="BOOKING_SUPPLIER"&&x.active!==false)||get("BOOKING_SUPPLIER"))rec.supplierEntityId=get("BOOKING_SUPPLIER");
  for(const [kind,key] of [["BRAND","brandId"],["AIRLINE_GROUP","airlineGroupId"],["AIRLINE_ALLIANCE","airlineAllianceId"]]){
    if(get(kind)||old.relations?.some(row=>row.relationType===kind&&row.active!==false))rec.details[key]=get(kind);
  }
  return {...old,record:rec,relations};
}
function withCanonicalParent(old,id,records){
  const kinds=["COUNTRY","STATE","REGION","DESTINATION","CITY","AREA"];
  const chain=geographyAncestors(id,records),details={...(old.record.details||{})};
  for(const kind of kinds)delete details[kind.toLowerCase()+"Id"];
  delete details.parentPublicId;delete details.destinationCode;
  for(const row of chain)details[row.entityType.toLowerCase()+"Id"]=row.id;
  if(chain[0]?.publicId)details.parentPublicId=chain[0].publicId;
  const locality=chain.find(row=>["CITY","DESTINATION"].includes(row.entityType));
  if(locality?.code)details.destinationCode=locality.code;
  // Retain old persisted links for audit/dependency history, but make the
  // former containing hierarchy inactive. The FK is the sole edited parent.
  const ancestors=new Set(chain.map(row=>row.id));
  const relations=(old.relations||[]).map(normalizeRelation).filter(row=>!kinds.includes(row.relationType)||row.id||ancestors.has(row.targetEntityId))
    .map(row=>kinds.includes(row.relationType)&&!ancestors.has(row.targetEntityId||row.targetRecordId)?{...row,active:false}:row);
  return {...old,record:{...old.record,parentEntityId:id,details},relations};
}
function multipleInventoryRelations(type,kind){
  if(type==="PACKAGE")return ["HOTEL","FLIGHT","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","ANCILLARY"].includes(kind);
  if(type==="ANCILLARY")return ["HOTEL","FLIGHT","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","AIRLINE"].includes(kind);
  if(type==="AIRPORT"&&kind==="AIRLINE")return true;
  return false;
}
function ownershipRelation(type,kind){
  return (["SUPPLIER","BRAND","AIRLINE_GROUP","HOTEL_GROUP","CORPORATE_GROUP","MANUFACTURER","CRUISE_LINE","RAIL_OPERATOR"].includes(type)&&kind==="CORPORATE_GROUP")||
    (type==="BRAND"&&["HOTEL_GROUP","AIRLINE_GROUP"].includes(kind));
}
function inventoryImpactNeeded(before,after){
  return !!before?.id&&["name","code","slug","parentEntityId"].some(key=>String(before[key]??"")!==String(after[key]??""));
}
async function loadInventoryImpact(record){
  const result=await request("INVENTORY_V9_IMPACT",{id:record.id,entityType:record.entityType});
  if(result?.ok!==true||result.id!==record.id||!Array.isArray(result.dependents)||!Array.isArray(result.direct)||!result.bookingReferences)throw Error("Dependency impact could not be verified.");
  return result;
}
async function confirmInventoryImpact(record,action){
  const report=await loadInventoryImpact(record);
  const rows=report.dependents;
  const names=rows.slice(0,12).map(row=>row.name+" ("+row.type+")").join("\n");
  return confirm(action+" "+record.name+"?\n\n"+rows.length+" linked downstream inventory records; "+report.bookingReferences.nonCancelledComponents+" non-cancelled ALTEA component references; "+report.bookingReferences.bookings+" historically linked bookings.\n"+names+(rows.length>12?"\n… "+(rows.length-12)+" more. Open Related inventory for full recorded dependency list.":"")+"\n\n"+report.scope+"\nProceed only after reviewing affected records.");
}
function InventoryImpactInspector({record,openRelated}){
  const [report,setReport]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
  const version=useRef(0);
  useEffect(()=>{setReport(null);return()=>{version.current++}},[record.id]);
  async function run(){
    const seq=++version.current;setLoading(true);setError("");setReport(null);
    try{const result=await loadInventoryImpact(record);if(version.current===seq)setReport(result)}
    catch(err){if(version.current===seq)setError(err.message)}
    finally{if(version.current===seq)setLoading(false)}
  }
  const renderRows=rows=>html`<div className="tablewrap"><table className="table"><thead><tr><th>Record</th><th>Depth / link</th><th>Status</th><th>Saved public URL</th></tr></thead><tbody>${rows.map(row=>html`<tr key=${row.id}><td>${row.name} · ${row.code} ${openRelated?html`<button className="btn small" onClick=${()=>openRelated({...row,entityType:row.type})}>Open</button>`:null}</td><td>${row.depth||"Direct"} · ${row.kinds.join(", ")}</td><td>${row.status}</td><td>${row.publicUrl||"—"}</td></tr>`)}</tbody></table></div>`;
  return html`<section className="smartgroup full"><div className="paneltitle"><span>Recorded dependency impact</span><button className="btn small" disabled=${!record.id||loading} onClick=${run}>${loading?"Checking…":"Check impact"}</button></div>
    ${error?html`<div className="notice bad" role="alert">${employeeErrorMessage(error)}</div>`:null}
    ${report?html`<div><small>${report.scope}</small><p>${report.dependents.length} downstream records · ${report.bookingReferences.nonCancelledComponents} non-cancelled component references · ${report.bookingReferences.bookings} historically linked bookings</p><h4>Direct references</h4>${renderRows(report.direct)}<h4>Downstream dependency chain</h4>${renderRows(report.dependents)}</div>`:null}
  </section>`;
}
function PackagePlanningFields({type,row,change}){
  if(!["PACKAGE","ANCILLARY"].includes(type)||!multipleInventoryRelations(type,row.relationType)||row.active===false)return null;
  const plan=row.payload?.packagePlanning||{},isPackage=type==="PACKAGE";
  const roles=isPackage?[{value:"INCLUDED",label:"Included component"},{value:"OPTIONAL",label:"Optional component"}]:[{value:"ELIGIBLE",label:"Eligible product"},{value:"EXCLUDED",label:"Excluded product"}];
  function set(key,value){const payload={...(row.payload||{})};if(key==="role"&&!value)delete payload.packagePlanning;else payload.packagePlanning={...plan,[key]:value};change({payload});}
  return html`<div className="formgrid three"><${Field} label=${isPackage?"Component planning role":"Eligibility planning role"} type="select" options=${[{value:"",label:"Not configured"},...roles]} value=${plan.role||""} onChange=${v=>set("role",v)}/>
  ${isPackage&&plan.role?html`<${Field} label="Planned quantity (optional)" type="number" min=${1} step=${1} value=${plan.quantity??""} onChange=${v=>set("quantity",v)}/><${Field} label="Service day (optional, starts at 1)" type="number" min=${1} step=${1} value=${plan.serviceDay??""} onChange=${v=>set("serviceDay",v)}/>`:null}</div>`;
}
function eligibleRelatedRecords(record,records,relations,kind){
  if(!multipleInventoryRelations(record.entityType,kind)||!allowedHierarchyTypes(record.entityType).includes(kind))return [];
  const linked=new Set(relations.map(normalizeRelation).filter(r=>r.active&&r.relationType===kind).map(r=>r.targetEntityId||r.targetRecordId));
  return records.filter(r=>r.id&&r.id!==record.id&&r.entityType===kind&&r.active!==false&&r.status!=="ARCHIVED"&&!linked.has(r.id));
}
function addRelatedRecords(draft,records,kind,selection){
  const rows=draft.relations||[];
  const available=eligibleRelatedRecords(draft.record,records,rows,kind);
  const indexed=new Map(available.map(r=>[r.id,r]));
  const additions=[];
  let sequence=rows.reduce((n,r)=>Math.max(n,Number(normalizeRelation(r).sequenceNo)||0),0);
  for(const id of new Set(selection)){
    if(!indexed.has(id))continue;
    const link=kind==="AIRLINE"?{targetRecordType:kind,targetRecordId:id}:{targetEntityId:id};
    sequence+=10;
    additions.push(normalizeRelation({relationType:kind,sequenceNo:sequence,...link}));
  }
  return additions.length?{...draft,relations:[...rows,...additions]}:draft;
}
function RelatedRecordPicker({record,records,rows,options,setDraft}){
  const [kind,setKind]=useState(options[0]?.value||"");
  const [query,setQuery]=useState(""),[selected,setSelected]=useState([]);
  const available=eligibleRelatedRecords(record,records,rows,kind);
  const choices=inventorySelectMatches(available.map(r=>({value:r.id,label:[r.name,r.code,r.status].filter(Boolean).join(" · ")})),query,null);
  const eligible=new Set(available.map(r=>r.id));
  const selection=selected.filter(id=>eligible.has(id));
  const checked=new Set(selection);
  if(!options.length)return null;
  return html`<details className="ic-batch-links">
    <summary>Link multiple records</summary>
    <div className="formgrid two">
      <${Field} label="Record category" type="select" value=${kind} options=${options} onChange=${v=>{setKind(v);setSelected([]);setQuery("")}}/>
      <${Field} label="Find records" type="search" value=${query} onChange=${setQuery} placeholder="Name or code"/>
    </div>
    <div className="ic-choice-grid">${choices.map(r=>html`<label key=${r.value}><input type="checkbox" checked=${checked.has(r.value)}
      onChange=${e=>setSelected(e.target.checked?[...selection,r.value]:selection.filter(id=>id!==r.value))}/>${r.label}</label>`)}</div>
    ${!choices.length?html`<p className="sub">No matching unlinked records. Try another category or clear the search.</p>`:null}
    <div className="toolbar">
      <button type="button" className="btn small" disabled=${!selection.length} onClick=${()=>setSelected([])}>Clear selection</button>
      <button type="button" className="btn small primary" disabled=${!selection.length} onClick=${()=>{
        setDraft(old=>addRelatedRecords(old,records,kind,selection));setSelected([]);setQuery("");
      }}>Add to draft (${selection.length})</button>
    </div>
  </details>`;
}
function RelationPanel({draft,setDraft,records=[],openRelated}){
  const record=draft.record||{}, rows=(draft.relations||[]).map(normalizeRelation);
  const planning=rows.filter(r=>r.active!==false&&multipleInventoryRelations(record.entityType,r.relationType));
  const used=new Set(rows.filter(r=>r.active!==false).map(r=>r.relationType));
  const hierarchyOwned=ownsGeographicParent(record.entityType);
  const allowed=new Set(allowedHierarchyTypes(record.entityType).filter(kind=>!hierarchyOwned||!GEOGRAPHY.includes(kind)));
  const canRepeat=kind=>multipleInventoryRelations(record.entityType,kind);
  const options=RELATION_TYPES.filter(r=>allowed.has(r.value)&&(!used.has(r.value)||canRepeat(r.value)));
  const refs=records.filter(r=>r.id!==record.id);
  const parent=refs.find(r=>r.id===record.parentEntityId),supplier=refs.find(r=>r.id===record.supplierEntityId);
  const parentChain=hierarchyOwned?geographyAncestors(record.parentEntityId,refs):[];
  const rank=Object.fromEntries(GEOGRAPHY.map((type,index)=>[type,GEOGRAPHY.length-index]));
  function compatible(target){
    if(!(target.entityType in rank))return true;
    for(const row of rows){const other=refs.find(x=>x.id===(row.targetEntityId||row.targetRecordId));if(!other||other.id===target.id||!(other.entityType in rank)||other.entityType===target.entityType)continue;
      const child=rank[target.entityType]<rank[other.entityType]?target:other,parent=child===target?other:target,seen=new Set();let node=child,found=null;
      while(node?.parentEntityId&&!seen.has(node.parentEntityId)){seen.add(node.parentEntityId);node=refs.find(x=>x.id===node.parentEntityId);if(node?.entityType===parent.entityType){found=node;break}}
      if(found&&found.id!==parent.id)return false;
    }
    return true;
  }
  function change(i,patch){setDraft(old=>{const list=[...(old.relations||[])];list[i]={...list[i],...patch};const next=withHierarchyEdit(old,list);const target=refs.find(x=>x.id===(list[i].targetEntityId||list[i].targetRecordId));if(old.record.entityType==="AIRLINE"&&list[i].relationType==="COUNTRY"&&target)next.record.details.country=target.name;if(old.record.entityType==="AIRLINE"&&list[i].relationType==="AIRLINE_ALLIANCE"&&target)next.record.details.alliance=target.name;return next})}
  const incoming=draft.incoming||{},linked=new Map();
  for(const record of incoming.allianceMembers||[])linked.set(`AIRLINE:${record.id}`,{record,reason:"Saved alliance name (review link)"});
  for(const record of incoming.aircraft||[])linked.set(`AIRCRAFT:${record.id}`,{record,reason:"Manufacturer"});
  for(const rel of incoming.relations||[]){const id=rel.source_entity_id||rel.source_record_id;const match=records.find(x=>x.id===id);if(match)linked.set(`${match.entityType}:${match.id}`,{record:match,reason:rel.relation_type})}
  for(const [kind,items] of [["Parent",incoming.children||[]],["Supplier",incoming.supplied||[]],["Geography",incoming.geographic||[]]])for(const item of items){const match=records.find(x=>x.id===item.id)||{id:item.id,entityType:item.entity_type,code:item.code,name:item.name};linked.set(`${match.entityType}:${match.id}`,{record:match,reason:kind})}
  return html`<div><${InventoryImpactInspector} record=${record} openRelated=${openRelated}/><div className="notice">A booking supplier is the contracted seller. A brand is the commercial identity. Corporate, hotel and airline groups describe ownership. Product links describe related inventory; they do not by themselves create a bookable package or change pricing.</div><div className="ic-relationship-links">${[["Explore parent",parent],["Booking supplier",supplier]].filter(([,item])=>item).map(([label,item])=>html`<div><b>${label}</b> ${item.name} ${openRelated?html`<button className="btn small" onClick=${()=>openRelated(item)}>Open record</button>`:null}</div>`)}</div>${parentChain.length?html`<div className="notice">Derived geography: ${[...parentChain].reverse().map(item=>item.name).join(" → ")}. Change the Explore parent in the record identity or Property Director; these references are not separate inputs.</div>`:null}<div className="paneltitle"><span>${record.entityType==="PACKAGE"?"Package components & related inventory":record.entityType==="ANCILLARY"?"Product eligibility & related inventory":"Related inventory"}</span><button className="btn small" disabled=${!options.length} onClick=${()=>setDraft(old=>({...old,relations:[...(old.relations||[]),normalizeRelation({relationType:options[0].value})]}))}>+ Add relation</button></div>
  <${RelatedRecordPicker} record=${record} records=${refs} rows=${rows} options=${options.filter(option=>canRepeat(option.value))} setDraft=${setDraft}/>
  ${["PACKAGE","ANCILLARY"].includes(record.entityType)?html`<div className="notice">${planning.length} linked product records · ${planning.filter(r=>r.payload?.packagePlanning?.role).length} with planning roles. Use the existing canonical links, not duplicate product records. Component roles, quantities, service days and eligibility are staff proposals only; no live price, stock, checkout or eligibility enforcement is created.</div>`:null}
  ${Workbench&&record.entityType==="PACKAGE"?html`<${Workbench.PackageBoard} rows=${rows} records=${refs} details=${record.details||{}} change=${change}
    move=${(plan,from,to)=>setDraft(old=>({...old,relations:window.SkandiInventoryWorkspace.reorder(old.relations,plan.map(p=>p.index),from,to)}))}/>`:null}
  ${rows.length?rows.map((row,i)=>{const def=RELATION_TYPES.find(x=>x.value===row.relationType);const targetValue=row.targetEntityId||row.targetRecordId||"";
    if(hierarchyOwned&&GEOGRAPHY.includes(row.relationType))return null;
    return html`<div key=${row.id||i} className="relitem"><div className="formgrid three">
  <${Field} label="Relation type" type="select" options=${[...(def?[]:[{value:row.relationType,label:`Existing: ${row.relationType}`}]),...RELATION_TYPES.filter(x=>x.value===row.relationType||(allowed.has(x.value)&&(!used.has(x.value)||canRepeat(x.value)))).map(x=>({value:x.value,label:record.entityType==="AIRLINE"&&x.value==="AIRPORT"?"Primary hub airport":record.entityType==="AIRLINE"&&x.value==="CHAIN"?"Airline group / supplier":record.entityType==="CORPORATE_GROUP"&&x.value==="CORPORATE_GROUP"?"Parent corporate group":x.label}))]} value=${row.relationType} onChange=${value=>change(i,{relationType:value,targetEntityId:"",targetRecordType:"",targetRecordId:"",payload:{}})}/>
  <${Field} label="Target record" type="select" options=${[{value:"",label:"Choose…"},...(targetValue&&!refs.some(x=>x.id===targetValue&&(!def||x.entityType===def.target))?[{value:targetValue,label:`Existing link requires review · ${refs.find(x=>x.id===targetValue)?.name||targetValue}`,disabled:true}]:[]),...refs.filter(x=>(!def||x.entityType===def.target)&&(x.id===targetValue||(x.active!==false&&x.status!=="ARCHIVED"&&compatible(x)&&!rows.some((other,j)=>j!==i&&other.active!==false&&other.relationType===row.relationType&&(other.targetEntityId||other.targetRecordId)===x.id)))).map(x=>({value:x.id,label:`${x.entityType} · ${x.name} (${x.code||"—"})`}))]} value=${targetValue} onChange=${value=>{const target=refs.find(x=>x.id===value),external=target&&["AIRPORT","AIRLINE"].includes(target.entityType);change(i,{targetEntityId:target&&!external?value:"",targetRecordType:external?target.entityType:"",targetRecordId:external?value:""})}}/>
  <button className="btn danger" onClick=${()=>setDraft(old=>withHierarchyEdit(old,(old.relations||[]).filter((_,n)=>n!==i)))}>Remove</button></div>
  ${!Workbench||record.entityType!=="PACKAGE"?html`<${PackagePlanningFields} type=${record.entityType} row=${row} change=${patch=>change(i,patch)}/>`:null}
  ${ownershipRelation(record.entityType,row.relationType)?html`<div className="formgrid three"><${Field} label="Ownership percentage (if verified)" type="number" min=${0} max=${100} step=${0.01} value=${row.payload?.ownershipPercent??""} onChange=${v=>change(i,{payload:{...(row.payload||{}),ownershipPercent:v}})}/><${Field} label="Ownership effective from" type="date" value=${row.payload?.effectiveFrom||""} onChange=${v=>change(i,{payload:{...(row.payload||{}),effectiveFrom:v}})}/><${Field} label="Ownership effective to" type="date" value=${row.payload?.effectiveTo||""} onChange=${v=>change(i,{payload:{...(row.payload||{}),effectiveTo:v}})} help="Historical date metadata; remove the current link when ownership ends."/></div>`:null}</div>`}):html`<div className="empty">No related inventory assigned.</div>`}
  <div className="sectiontitle">Used as related inventory by (${linked.size})</div><p className="sub">Direct dependencies in the loaded inventory. Review these records before changing ownership, geography or availability. This is not a full downstream booking-impact analysis.</p>${[...linked.values()].length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Type</th><th>Record</th><th>Relationship</th>${openRelated?html`<th>Action</th>`:null}</tr></thead><tbody>${[...linked.values()].map(({record:r,reason})=>html`<tr><td>${r.entityType}</td><td>${r.name} ${r.code?`(${r.code})`:""}</td><td>${reason}</td>${openRelated?html`<td><button className="btn small" onClick=${()=>openRelated(r)}>Open record</button></td>`:null}</tr>`)}</tbody></table></div>`:html`<div className="empty">No incoming relationships found.</div>`}</div>`;
}

const FILTER_GROUPS=[
 ["Geography",["COUNTRY","STATE","REGION","CITY","AREA","DESTINATION","POINT_OF_INTEREST"]],
 ["Companies & partnerships",["SUPPLIER","BRAND","CORPORATE_GROUP","HOTEL_GROUP","AIRLINE_GROUP","MANUFACTURER"]],
 ["Aviation",["AIRLINE","AIRLINE_ALLIANCE","AIRPORT","FLIGHT"]],
 ["Accommodation",["HOTEL"]],
 ["Ground transportation",["TRANSFER","CAR_RENTAL","VEHICLE_MODEL","RAIL_OPERATOR","PORT_TERMINAL"]],
 ["Experiences",["GUIDED_TOUR","ACTIVITY","TOURS_ACTIVITIES","PARTNER_TICKET","CRUISE_LINE"]],
 ["Commercial inventory",["PACKAGE","ANCILLARY"]]
];
function InventoryFilterOptions(){
  return FILTER_GROUPS.map(([label,types])=>html`<optgroup label=${label}>${types.filter(type=>MASTER_FILTERS.includes(type)).map(type=>html`<option key=${type} value=${type}>${MASTER_FILTER_LABEL[type]||type}</option>`)}</optgroup>`);
}
function inventorySelectMatches(options,filter,value){
  if(!filter.trim())return options;
  const fold=v=>text(v).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const terms=fold(filter).trim().split(/\s+/);
  return options.filter(option=>{
    const id=typeof option==="string"?option:option.value;
    const label=typeof option==="string"?option:option.label;
    return String(id)===String(value??"")||id===""||terms.every(t=>fold(label+" "+id).includes(t));
  });
}
function Field({label,value,onChange,type="text",options=[],help,disabled=false,full=false,placeholder="",pattern,min,max,step}){
  const id=React.useId();
  const hint=help?`${id}-help`:undefined;
  const [filter,setFilter]=useState(null);
  const searchable=type==="select"&&options.length>=12&&!disabled;
  const choices=searchable&&filter?inventorySelectMatches(options,filter,value):options;
  const validLegacy=type==="date"?/^\d{4}-\d{2}-\d{2}$/:type==="time"?/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/:null;
  const legacy=validLegacy&&value&&!validLegacy.test(value);
  if(type==="text"&&typeof label==="string"){
    if(/^(contact |office |support |emergency )?(phone|phone number|telephone|mobile|fax)$/i.test(label))type="tel";
    if(/^(contact |office |support )?e-?mail( address)?$/i.test(label))type="email";
    if(/^(official |booking |contact )?(website|url)$/i.test(label))type="url";
    if(/^(address|meeting point|venue \/ meeting location|pickup instructions)$/i.test(label))type="textarea";
  }
  return html`<div className=${`field ${full?"full":""}`}><div className="ic-field-label"><label htmlFor=${id}>${label}</label>
      ${searchable?html`<button type="button" className="ic-filter" aria-expanded=${filter!==null} aria-label=${"Filter "+label}
        onClick=${()=>setFilter(filter===null?"":null)}>${filter===null?"Filter":"Show all"}</button>`:null}</div>
    ${searchable&&filter!==null?html`<input className="input ic-select-search" type="search" autoFocus aria-label=${"Search "+label}
      value=${filter} placeholder="Find by name or code" onInput=${e=>setFilter(e.target.value)}
      onKeyDown=${e=>{if(e.key==="Escape"){e.stopPropagation();setFilter(null)}}}/>`:null}
    ${legacy?html`<small>Existing value kept as text. Clear to use the ${type} picker.</small>`:null}
    ${type==="textarea"
      ?html`<textarea id=${id} aria-describedby=${hint} className="textarea" value=${value??""} placeholder=${placeholder} disabled=${disabled} onInput=${e=>onChange(e.target.value)} />`
      :type==="select"
        ?html`<select id=${id} aria-describedby=${hint} className="select" value=${value??""} disabled=${disabled} onChange=${e=>{setFilter(null);onChange(e.target.value)}}>
            ${!choices.some(o=>(typeof o==="string"?o:o.value)==="")?html`<option value="">Choose…</option>`:null}
            ${choices.map((o,i)=>html`<option key=${i} value=${typeof o==="string"?o:o.value} disabled=${typeof o==="object"&&o.disabled===true}>${typeof o==="string"?o:o.label}</option>`)}
          </select>`
        :html`<input id=${id} aria-describedby=${hint} className="input" type=${legacy?"text":type} pattern=${pattern} min=${min} max=${max} step=${step??(type==="number"?"any":undefined)} value=${value??""} placeholder=${placeholder} disabled=${disabled} onInput=${e=>onChange(type==="number"?numOrNull(e.target.value):e.target.value)} />`}
    ${help?html`<small id=${hint}>${help}</small>`:null}
  </div>`
}
function parseStructuredInput(value){
  if(typeof value!=="string")return value;
  const raw=value.trim();
  if(!((raw.startsWith("{")&&raw.endsWith("}"))||(raw.startsWith("[")&&raw.endsWith("]"))))return value;
  try{return JSON.parse(raw)}catch(_){return value}
}
function ListField(props){
  const parsed=parseStructuredInput(props.value);
  if(parsed&&typeof parsed==="object"&&(!Array.isArray(parsed)||parsed.some(v=>parseStructuredInput(v)&&typeof parseStructuredInput(v)==="object")))
    return html`<${SmartValueEditor} label=${props.label} path=${props.label} value=${parsed} onChange=${props.onChange} full=${props.full}/>`;
  return html`<${PlainListField} ...${{...props,value:Array.isArray(parsed)?parsed:props.value}}/>`;
}
function PlainListField({label,value,onChange,separator="\n",splitPattern,parseItem,help,full=false,placeholder=""}){
  const values=Array.isArray(value)?value:[];
  const signature=JSON.stringify(values);
  const formatted=values.map(v=>text(v)).join(separator);
  const [draft,setDraft]=useState(formatted);
  const emittedSignature=useRef(signature);
  useEffect(()=>{
    if(signature!==emittedSignature.current){emittedSignature.current=signature;setDraft(formatted)}
  },[signature,formatted]);
  function change(raw){
    const next=raw.split(splitPattern||(separator==="\n"?/\r?\n/:/,/))
      .map(parseItem||(v=>v.trim())).filter(v=>v!==null&&v!=="");
    emittedSignature.current=JSON.stringify(next);
    // Keep the typed delimiter/blank line visible while storing parsed values.
    // Save therefore always sees current data without depending on a blur event.
    setDraft(raw);onChange(next);
  }
  return html`<${Field} label=${label} type=${separator==="\n"?"textarea":"text"} value=${draft} onChange=${change} help=${help} full=${full} placeholder=${placeholder}/>`;
}
function Toggle({label,value,onChange}){
  const id=React.useId();
  return html`<div className="field"><label htmlFor=${id}>${label}</label><select id=${id} className="select" value=${value?"YES":"NO"} onChange=${e=>onChange(e.target.value==="YES")}><option>YES</option><option>NO</option></select></div>`
}


const SMART_ENUMS={
  currency:["USD","SEK","NOK","DKK","EUR","GBP","THB"],
  pricebasis:["PER_PERSON","PER_BOOKING","PER_NIGHT","PER_ROOM","PER_VEHICLE","PER_TICKET","PER_ITEM"],
  transfertype:["SHARED","PRIVATE","COACH","SHUTTLE","TAXI","RAIL","FERRY"],
  vehicletype:["SEDAN","SUV","VAN","MINIBUS","COACH","LIMOUSINE"],
  vehicleclass:["ECONOMY","COMPACT","MIDSIZE","FULLSIZE","PREMIUM","SUV","VAN"],
  tickettype:["STANDARD","TIMED_ENTRY","OPEN_DATED","EVENT","ATTRACTION","TRANSPORT"],
  deliverymethod:["DIGITAL","EMAIL","MOBILE","VOUCHER","BOX_OFFICE","HOTEL_DELIVERY"],
  suppliertype:["HOTEL","DMC","TRANSPORT","AIRLINE","TOUR_OPERATOR","ATTRACTION","TICKETING","CAR_RENTAL","OTHER"],
  packagetype:["CHARTER","DYNAMIC_PACKAGE","CITY_BREAK","SUN_PACKAGE","ESCORTED","CRUISE","OTHER"],
  ancillarytype:["BAGGAGE","SEAT","MEAL","LOUNGE","FAST_TRACK","TRANSFER","INSURANCE","OTHER"],
  unit:["PER_PERSON","PER_BOOKING","PER_ROOM","PER_NIGHT","PER_VEHICLE","PER_ITEM"],
  cabin:["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],
  cabinclass:["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],
  status:["DRAFT","REVIEW","PUBLISHED","HIDDEN","SUSPENDED","ARCHIVED","OPEN","CLOSED","ACTIVE","INACTIVE"],
  source:["SKANDI","SUPPLIER","DUFFEL","MANUAL","INVENTORY_CONTROL"]
};
// R-003.6 explicit editor contract. Known fields never infer their control type
// from the current value. The fallback editor below is only for unknown stored
// compatibility keys, so schema additions cannot make existing data disappear.
const ENUM={
  currency:["USD","SEK","NOK","DKK","EUR","GBP","THB"],
  priceBasis:["PER_PERSON","PER_BOOKING","PER_NIGHT","PER_ROOM","PER_VEHICLE","PER_TICKET","PER_ITEM"],
  propertyType:["RESORT","CITY","BOUTIQUE","APARTMENT","VILLA","APARTHOTEL","HOSTEL","LODGE","GUESTHOUSE","MOTEL","OTHER"],
  smokingPolicy:["NON_SMOKING","DESIGNATED_AREAS","SMOKING_ALLOWED","UNKNOWN"],
  tourType:["SKANDI_GUIDED","PARTNER_GUIDED","PRIVATE","GROUP","WALKING","COACH","BOAT","COMBINATION"],
  difficulty:["EASY","MODERATE","CHALLENGING","DIFFICULT"],
  activityType:["EXPERIENCE","EXCURSION","WATER_SPORT","ADVENTURE","CULTURE","FOOD","WELLNESS","FAMILY","NIGHTLIFE","OTHER"],
  ticketType:["STANDARD","TIMED_ENTRY","OPEN_DATED","EVENT","ATTRACTION","TRANSPORT","MULTI_DAY","SEASON_PASS"],
  validityType:["DATE_TIME","DATE","OPEN_DATED","MULTI_DAY","SEASON_PASS"],
  deliveryMethod:["DIGITAL","EMAIL","MOBILE","VOUCHER","BOX_OFFICE","HOTEL_DELIVERY"],
  supplierType:["HOTEL","TOUR","TRANSFER","CAR_RENTAL","AIRLINE","TICKET","DMC","INSURANCE","DISTRIBUTION_PROVIDER","GROUND_TRANSPORT","CRUISE","RAIL","OTHER"],
  contractStatus:["PROSPECT","DRAFT","NEGOTIATION","ACTIVE","EXPIRING","EXPIRED","SUSPENDED","TERMINATED"],
  transferType:["SHARED_COACH","SHARED_MINIBUS","PRIVATE_CAR","PRIVATE_SUV","PRIVATE_VAN","LUXURY","WHEELCHAIR_ACCESSIBLE"],
  direction:[{value:"INBOUND",label:"Inbound · airport to destination"},{value:"OUTBOUND",label:"Outbound · destination to airport"},{value:"ROUNDTRIP",label:"Roundtrip · both directions"}],
  transportMode:["COACH","MINIBUS","CAR","SUV","VAN","FERRY","BOAT","MIXED","OTHER"],
  pickupType:["NONE","HOTEL","CENTRAL_POINT","CUSTOM"],
  pickupTimeBasis:["FIXED","FLIGHT_BASED","HOTEL_BASED","MANUAL"],
  returnPickupMethod:["FIXED","NOTIFIED","APP","SMS","HOTEL_RECEPTION","GUIDE"],
  vehicleCategory:["MINI","ECONOMY","COMPACT","MIDSIZE","FULLSIZE","SUV","PREMIUM","LUXURY","VAN","ELECTRIC","OTHER"],
  vehicleClass:["ECONOMY","COMPACT","MIDSIZE","FULLSIZE","PREMIUM","SUV","VAN","LUXURY","OTHER"],
  transmission:["AUTOMATIC","MANUAL"],
  fuel:["PETROL","DIESEL","HYBRID","ELECTRIC","OTHER"],
  mileagePolicy:["UNLIMITED","LIMITED","SUPPLIER_TERMS","OTHER"],
  fuelPolicy:["FULL_TO_FULL","SAME_TO_SAME","PREPURCHASE","SUPPLIER_TERMS","OTHER"],
  packageType:["CHARTER","DYNAMIC_PACKAGE","CITY_BREAK","SUN_PACKAGE","ESCORTED","CRUISE","OTHER"],
  ancillaryType:["BAGGAGE","SEAT","MEAL","INSURANCE","PRIORITY","LOUNGE","HOTEL_UPGRADE","TRANSFER_UPGRADE","CELEBRATION","AIRPORT_SERVICE","OTHER"]
};
const SF=(label,path,type="text",options=[],help="",refTypes=[])=>({label,path,type,options,help,refTypes});
const SL=(label,path,help="")=>({label,path,type:"list",help});
const SR=(label,path,fields,help="")=>({label,path,type:"repeat",fields,help});
const AIRPORT_SERVICE_LOCATION_FIELDS=[
    SF("Terminal","terminal","select"),
    SF("Security area","securityArea","select",[{value:"BEFORE_SECURITY",label:"Before security"},{value:"AFTER_SECURITY",label:"After security"}]),
    SF("Level, pier or landmark","location"),
    SF("Opening hours","openingHours"),
    SF("Website","website","url")
];
const ENTITY_SCHEMAS={
  COUNTRY:{details:[
    SF("ISO Country Code","details.countryCode"),SF("Region / Sub-region","details.region"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SF("High Season","details.highSeason"),SF("Low Season","details.lowSeason"),
    SL("Tags","details.tags"),SL("Good For","details.goodFor"),SL("Signature Reasons","details.signatureReasons"),SF("Climate","details.climate","textarea")
  ]},
  STATE:{details:[SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),SF("Subdivision code","details.subdivisionCode"),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number")]},
  REGION:{details:[SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number")]},
  CITY:{details:[SF("Nearest airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),SF("Secondary airport","details.secondaryAirportId","reference",[],"",["AIRPORT"]),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency)]},
  DESTINATION:{details:[
    SF("Region / Sub-region","details.region"),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),SF("Secondary Airport","details.secondaryAirportId","reference",[],"",["AIRPORT"]),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),
    SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SF("High Season","details.highSeason"),SF("Low Season","details.lowSeason"),SL("Tags","details.tags"),SL("Good For","details.goodFor"),SL("Signature Reasons","details.signatureReasons"),SF("Climate","details.climate","textarea")
  ]},
  AREA:{details:[
    SF("Region / Sub-region","details.region"),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),SF("Secondary Airport","details.secondaryAirportId","reference",[],"",["AIRPORT"]),
    SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Timezone","details.timezone"),SF("Currency","details.currency","select",ENUM.currency),SF("Best Time to Visit","details.bestTimeToVisit","textarea"),SL("Tags","details.tags"),SL("Good For","details.goodFor")
  ]},
  BRAND:{details:[SF("Brand type","details.brandType","select",["HOTEL","AIRLINE","TOUR","TRANSPORT","ATTRACTION","CAR_RENTAL","CRUISE","RAIL","INSURANCE","OTHER"]),SF("Official website","details.website","url"),SF("Brand summary","details.summary","textarea")]},
  AIRLINE_GROUP:{details:[SF("Legal group name","details.legalName"),SF("Official website","details.website","url"),SF("Group summary","details.summary","textarea")]},
  FLIGHT:{details:[SF("Operating Airline","details.airlineId","reference",[],"",["AIRLINE"]),SF("Flight Number","details.flightNumber"),SF("Departure Airport","details.originAirportId","reference",[],"",["AIRPORT"]),SF("Arrival Airport","details.destinationAirportId","reference",[],"",["AIRPORT"]),SF("Scheduled Departure — local","details.departureTime","time"),SF("Scheduled Arrival — local","details.arrivalTime","time"),SF("Arrival day offset","details.arrivalDayOffset","number",[],"Relative to departure calendar date: 0 same day, +1 following day, -1 previous day."),SF("Operating weekdays","details.operatingDays","weekdays"),SF("Effective from","details.effectiveDate","date"),SF("Effective through","details.discontinueDate","date"),SF("Equipment","details.equipment")]},
  SUPPLIER:{details:[
    SF("Supplier Type","details.supplierType","select",ENUM.supplierType),SF("Legal Name","details.legalName"),SF("Country","details.country"),SF("Contact Name","details.contactName"),SF("Contact Email","details.contactEmail","email"),SF("Phone","details.phone","tel"),SF("Website","details.website","url"),
    SF("Supplier Integration","details.apiProvider","boolean"),SF("Account Reference","details.accountReference"),SF("Contract Status","details.contractStatus","select",ENUM.contractStatus),SF("Payment Terms","details.paymentTerms","textarea"),SF("Commission Model","details.commissionModel")
  ]},
  HOTEL:{details:[
    SF("Brand","details.brand"),SF("Property Type","details.propertyType","select",ENUM.propertyType),SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Nearest Airport","details.nearestAirportId","reference",[],"",["AIRPORT"]),
    SF("Supplier Hotel Reference","details.providerAccommodationId"),SF("Address","details.address"),SF("City","details.city"),SF("Postal Code","details.postalCode"),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),
    SF("Official Star Rating","details.officialStarRating","number"),SF("SKANDI Rating","details.skandiRating","number"),SF("Guest Rating","details.guestRating","number"),SF("Review Count","details.reviewCount","number"),
    SF("Check-in Time","details.checkinTime","time"),SF("Check-out Time","details.checkoutTime","time"),SF("Minimum Check-in Age","details.minimumCheckinAge","number"),SF("Pets Allowed","details.petsAllowed","boolean"),SF("Smoking Policy","details.smokingPolicy","select",ENUM.smokingPolicy),
    SF("Distance to Beach km","details.distanceToBeach","number"),SF("Distance to Center km","details.distanceToCenter","number"),SF("Distance to Airport km","details.distanceToAirport","number"),SF("Transfer Time Minutes","details.transferTimeMinutes","number"),
    SL("Board Options","details.boardOptions"),SL("Facilities","details.facilities"),
    SR("Room Types","details.rooms",[SF("Code","code"),SF("Name","name"),SF("Room Type","roomType"),SF("Max Guests","maxGuests","number"),SF("Bed Type","bedType"),SF("Size m²","sizeSqm","number"),SF("Description","description","textarea")]),
    SR("Hotel Facts","details.facts",[SF("Label","label"),SF("Value","value")])
  ],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Operational Notes","operations.notes","textarea")]},
  GUIDED_TOUR:{details:[
    SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Category","details.category"),SF("Tour Type","details.tourType","select",ENUM.tourType),SF("Meeting point","details.meetingPoint","textarea"),SF("Duration Minutes","details.durationMinutes","number"),SF("Difficulty","details.difficulty","select",ENUM.difficulty),
    SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SF("Child Policy","details.childPolicy","textarea"),SF("Accessibility","details.accessibility","textarea"),SL("Languages","details.languages"),SF("Service timezone","details.timezone","timezone")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number"),SF("Infant Price","commercial.infantPrice","number"),SF("Private Price","commercial.privatePrice","number")],operations:[
    SF("Guide Required","operations.guideRequired","boolean"),SL("Guide languages required","operations.languagesRequired","One language per line; distinct from customer-facing languages."),SF("Guide Briefing","operations.guideBriefing","textarea"),
    SR("Itinerary","operations.itinerary",[SF("Sequence","sequence","number"),SF("Stop Name","stopName"),SF("Duration Minutes","durationMinutes","number"),SF("Latitude","latitude","number"),SF("Longitude","longitude","number"),SF("Description","description","textarea")]),
    SR("Pickup Points","operations.pickups",[SF("Name","name"),SF("Hotel","hotelId","reference",[],"",["HOTEL"]),SF("Time Offset Minutes","timeOffsetMinutes","number"),SF("Instructions","instructions","textarea")]),
    SF("Request Only","operations.requestOnly","boolean"),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Minimum Units / Guests","operations.minimum","number"),SF("Maximum Units / Guests","operations.maximum","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Amendment Policy","operations.amendmentPolicy","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")
  ]},
  ACTIVITY:{details:[
    SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Category","details.category"),SF("Subcategory","details.subcategory"),SF("Activity Type","details.activityType","select",ENUM.activityType),SF("Duration Minutes","details.durationMinutes","number"),
    SF("Start Location","details.startLocation"),SF("Meeting Point","details.meetingPoint","textarea"),SF("Pickup Available","details.pickupAvailable","boolean"),SF("Hotel Pickup Available","details.hotelPickupAvailable","boolean"),SF("Guide Type","details.guideType","select",["PROFESSIONAL","LOCAL","SELF_GUIDED","AUDIO_GUIDE","NONE","OTHER"]),SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SF("Child Policy","details.childPolicy","textarea"),SF("Accessibility","details.accessibility","textarea"),SL("Languages","details.languages"),SF("Service timezone","details.timezone","timezone")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Operational Notes","operations.notes","textarea"),SF("Request Only","operations.requestOnly","boolean"),SF("Minimum participants","operations.minimum","number"),SF("Maximum participants","operations.maximum","number"),
    SR("Pickup Points","operations.pickups",[SF("Name","name"),SF("Hotel","hotelId","reference",[],"",["HOTEL"]),SF("Time Offset Minutes","timeOffsetMinutes","number"),SF("Instructions","instructions","textarea")])
  ]},
  PARTNER_TICKET:{details:[
    SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Vendor Ticket ID","details.vendorTicketId"),SF("Category","details.category"),SF("Ticket Type","details.ticketType","select",ENUM.ticketType),SF("Validity Type","details.validityType","select",ENUM.validityType),SF("Duration","details.duration"),SF("Venue / Meeting Location","details.meetingLocation"),SF("Restrictions","details.restrictions","textarea"),SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SL("Languages","details.languages"),SF("Accessibility","details.accessibility","textarea"),SF("Service timezone","details.timezone","timezone")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Adult Price","commercial.adultPrice","number"),SF("Child Price","commercial.childPrice","number")],operations:[SF("Delivery Method","operations.deliveryMethod","select",ENUM.deliveryMethod),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Operational Notes","operations.notes","textarea")]},
  TRANSFER:{details:[
    SF("Transfer Type","details.transferType","select",ENUM.transferType),SF("Direction","details.direction","select",ENUM.direction),SF("Pickup location","details.fromLocation"),SF("Drop-off location","details.toLocation"),SF("Airport","details.airportId","reference",[],"",["AIRPORT"]),SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Terminal","details.terminal"),SF("Arrival Hall","details.arrivalHall"),SF("Airport Exit Number","details.airportExitNumber"),SF("Waiting Area","details.waitingArea"),SF("Meeting Point","details.meetingPoint"),SF("Meeting Point Description","details.meetingPointDescription","textarea"),SF("Emergency Phone","details.emergencyPhone","tel"),SF("Distance km","details.distanceKm","number"),SF("Primary zone code","details.zoneCode"),SF("Primary zone name","details.zoneName"),SF("Service timezone","details.timezone","timezone"),
    SF("Transport Mode","details.transportMode","select",ENUM.transportMode),SF("Vehicle Type","details.vehicleType","select",SMART_ENUMS.vehicletype),SF("Vehicle Class","details.vehicleClass","select",ENUM.vehicleClass),SF("Vehicle Capacity","details.vehicleCapacity","number"),SF("Luggage Capacity","details.luggageCapacity","number"),SF("Estimated minimum time (minutes)","details.publishedTimeMin","number"),SF("Estimated maximum time (minutes)","details.publishedTimeMax","number"),SF("Shared ride minimum (minutes)","details.sharedTimeMin","number"),SF("Shared ride maximum (minutes)","details.sharedTimeMax","number"),SF("Direct ride minimum (minutes)","details.directTimeMin","number"),SF("Direct ride maximum (minutes)","details.directTimeMax","number"),SF("Air Conditioning","details.airConditioning","boolean"),SF("Wi-Fi","details.wifi","boolean"),SF("Toilet","details.toilet","boolean"),SF("Accessible Vehicle Available","details.accessibleVehicleAvailable","boolean"),SF("Accessible Vehicle Guaranteed","details.accessibleVehicleGuaranteed","boolean"),SF("Accessibility Request Required","details.accessibilityRequestRequired","boolean"),SF("Accessibility Notes","details.accessibilityNotes","textarea"),
    SR("Transfer Zones","details.zones",[SF("Code","code"),SF("Name","name"),SF("Description","description","textarea")])
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price basis","commercial.priceBasis","select",[...ENUM.priceBasis,"PER_PERSON_ONE_WAY","PER_PERSON_ROUNDTRIP","PER_VEHICLE_ONE_WAY","PER_VEHICLE_ROUNDTRIP"]),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("One-way Supplier Cost","commercial.internalCostOneWay","number"),SF("One-way Public Price","commercial.oneWayPublicPrice","number"),SF("Roundtrip Supplier Cost","commercial.internalCostRoundtrip","number"),SF("Roundtrip Public Price","commercial.roundtripPublicPrice","number"),SF("Child Price","commercial.childPrice","number"),SF("Infant Price","commercial.infantPrice","number"),SF("Child Seat Fee","commercial.childSeatFee","number"),SF("Extra Bag Fee","commercial.extraBagFee","number"),SF("Sports Equipment Fee","commercial.sportsEquipmentFee","number")],operations:[
    SF("Flight Number Required","operations.flightNumberRequired","boolean"),SF("Flight Tracking Enabled","operations.flightTrackingEnabled","boolean"),SF("Delay Protection","operations.delayProtection","boolean"),SF("Maximum Delay Wait Minutes","operations.maximumDelayWaitMinutes","number"),SF("Meet & Greet","operations.meetAndGreet","boolean"),SF("One-way Available","operations.oneWayAvailable","boolean"),SF("Roundtrip Available","operations.roundtripAvailable","boolean"),SF("Hotel Pickup Type","operations.hotelPickupType","select",ENUM.pickupType),SF("Pickup Time Basis","operations.pickupTimeBasis","select",ENUM.pickupTimeBasis),SF("Return Pickup Method","operations.returnPickupMethod","select",ENUM.returnPickupMethod),SF("Reconfirmation Required","operations.reconfirmationRequired","boolean"),SF("Previous Day Notification","operations.previousDayNotification","boolean"),SF("SMS Enabled","operations.smsEnabled","boolean"),SF("App Notification Enabled","operations.appNotificationEnabled","boolean"),SF("Minimum Hotel Stops","operations.minimumHotelStops","number"),SF("Maximum Hotel Stops","operations.maximumHotelStops","number"),SF("Airport Arrival Buffer Minutes","operations.airportArrivalBufferMinutes","number"),SF("Pickup Location Instructions","operations.pickupLocationInstructions","textarea"),SF("After Baggage Instructions","operations.afterBaggageInstructions","textarea"),SF("No-show Rule","operations.noShowRule","textarea"),SF("Lost Baggage Delay Guidance","operations.lostBaggageDelayGuidance","textarea"),SF("Cancellation Policy","operations.cancellationPolicy","textarea"),SF("Amendment Policy","operations.amendmentPolicy","textarea"),SF("Internal Notes","operations.internalNotes","textarea")
  ]},
  CAR_RENTAL:{details:[
    SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Airport","details.airportId","reference",[],"",["AIRPORT"]),SF("Vehicle Category","details.vehicleCategory","select",ENUM.vehicleCategory),SF("Vehicle Name","details.vehicleName"),SF("Vehicle Class","details.vehicleClass","select",ENUM.vehicleClass),SF("Transmission","details.transmission","select",ENUM.transmission),SF("Fuel Type","details.fuelType","select",ENUM.fuel),SF("Seats","details.seats","number"),SF("Doors","details.doors","number"),SF("Large Bags","details.largeBags","number"),SF("Small Bags","details.smallBags","number"),SF("Air Conditioning","details.airConditioning","boolean"),SF("Minimum Driver Age","details.minimumDriverAge","number"),SF("Maximum driver age (if applicable)","details.maximumDriverAge","number"),SF("Mileage Policy","details.mileagePolicy","select",ENUM.mileagePolicy),SF("Fuel Policy","details.fuelPolicy","select",ENUM.fuelPolicy),SF("Deposit Policy","details.depositPolicy","textarea"),SF("Insurance Summary","details.insuranceSummary","textarea"),SF("Pickup Location","details.pickupLocation"),SF("Drop-off Location","details.dropoffLocation")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  PACKAGE:{details:[
    SF("City / legacy place","details.destinationId","reference",[],"",["CITY","DESTINATION"]),SF("Area","details.areaId","reference",[],"",["AREA"]),SF("Package Type","details.packageType","select",ENUM.packageType),SF("Start Date","details.startDate","date"),SF("End Date","details.endDate","date"),SF("Number of Days","details.numberOfDays","number"),SF("Number of Nights","details.numberOfNights","number")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number"),SF("Deposit Amount","commercial.depositAmount","number")],operations:[SF("Booking Flow","operations.bookingFlow","textarea"),SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  ANCILLARY:{details:[
    SF("Extra Type","details.extraType","select",ENUM.ancillaryType),SF("Minimum Age","details.minimumAge","number"),SF("Maximum Age","details.maximumAge","number"),SF("Max Quantity","details.maxQuantity","number"),SF("Refundable","details.refundable","boolean"),SF("Changeable","details.changeable","boolean"),SF("Description","details.description","textarea")
  ],commercial:[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")],operations:[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Cancellation Rule","operations.cancellationRule","textarea"),SF("Internal Operational Notes","operations.internalNotes","textarea")]},
  AIRPORT:{details:[
    SF("ICAO Code","details.icaoCode"),SF("Country","details.country"),SF("City","details.city"),SF("Timezone","details.timezone"),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Distance to City Center km","details.distanceToCityCenterKm","number"),SF("Website","details.website","url"),SF("Contact URL","details.contactUrl","url"),SF("Summary","details.summary","textarea"),SF("Information","details.information","textarea"),SF("Arrivals Information","details.arrivalInfo","textarea"),SF("Departures Information","details.departureInfo","textarea"),SF("Transfer Information","details.transferInfo","textarea"),SF("Check-in Information","details.checkinInfo","textarea"),SF("Security Information","details.securityInfo","textarea"),SF("Transport Information","details.transportInfo","textarea"),SF("Parking Information","details.parkingInfo","textarea"),
    SR("Quick Facts","details.quickFactsJson",[SF("Label","label"),SF("Value","value")]),
    SR("Terminals","details.terminalsJson",[SF("Terminal identifier","terminal"),SF("Name","name"),SF("Description","description","textarea"),SF("Arrival hall","arrivalHall"),SF("Meeting point","meetingPoint"),SF("Access instructions","accessInstructions","textarea")]),
    SR("Runways","details.runwaysJson",[SF("Runway designation","runway"),SF("Length (meters)","length_m","number"),SF("Legacy length description","length"),SF("Surface","surface","select",["ASPHALT","CONCRETE","GRASS","GRAVEL","OTHER"]),SF("Notes","notes","textarea")]),
    SR("Transport Options","details.transportJson",[SF("Type","type"),SF("Name","name"),SF("Description","description","textarea"),SF("URL","url","url")]),
    SR("Food & drink", "details.foodDrinksJson", [SF("Name","name"), SF("Category","category","select",["RESTAURANT","CAFÉ","BAR","FAST_FOOD","OTHER"]), ...AIRPORT_SERVICE_LOCATION_FIELDS, SF("Notes","description","textarea")]),
    SR("Lounges", "details.lounges", [SF("Name","name"),SF("Operating airline","operatingAirlineId","reference",[],"Optional linked airline; leave unset for independent lounges.",["AIRLINE"]), ...AIRPORT_SERVICE_LOCATION_FIELDS, SF("Access requirements","access","textarea"), SF("Notes","description","textarea")]),
    SR("Airport hotels", "details.airportHotels", [SF("Property inventory","propertyId","reference",[],"Link a saved property where available.",["HOTEL"]),SF("Name","name"), ...AIRPORT_SERVICE_LOCATION_FIELDS, SF("Notes","description","textarea")]),
    SR("Shops","details.shopsJson",[SF("Name","name"),SF("Category","category","select",["DUTY_FREE","FASHION","CONVENIENCE","PHARMACY","GIFTS","ELECTRONICS","OTHER"]),...AIRPORT_SERVICE_LOCATION_FIELDS,SF("Notes","description","textarea")]),
    SR("Amenities & passenger services","details.amenitiesJson",[SF("Name","name"),SF("Category","category","select",["ASSISTANCE","FAMILY","RESTROOM","PRAYER_ROOM","BAGGAGE","ATM","CHARGING","WORKSPACE","OTHER"]),...AIRPORT_SERVICE_LOCATION_FIELDS,SF("Notes","description","textarea")]),
    SF("Wi-Fi guidance","details.wifi","textarea"), SF("Accessibility guidance","details.accessibility","textarea"),
    SF("Official airport map","details.airportMapUrl","url"), SL("Published destinations","details.destinationsServing"),
    SR("Lost & Found","details.lostFoundJson",[SF("Name / Office","name"),SF("Location","location"),SF("Phone / Contact","contact"),SF("URL","url","url")]),
    SR("Reference links","details.sourceUrlsJson",[SF("Label","label"),SF("URL","url","url")])
  ]},
  AIRLINE:{details:[
    SF("ICAO Code","details.icaoCode"),SF("Short Name","details.shortName"),SF("Airline alliance","details.alliance","select",["Star Alliance","oneworld","SkyTeam","None"]),SF("Brand Group","details.brandGroup"),SF("Country","details.country"),SF("City / Base","details.city"),SF("Website","details.website","url"),SF("Contact URL","details.contactUrl","url"),SF("Summary","details.summary","textarea"),SF("Check-in","details.checkIn","textarea"),SF("Boarding","details.boarding","textarea"),SF("Lounges","details.lounges","textarea"),SF("Frequent flyer programme","details.loyaltyProgram"),SF("Frequent flyer programme website","details.loyaltyProgramUrl","url"),
    SR("Baggage Allowance","details.baggageAllowance",[SF("Cabin / Fare","name"),SF("Under-seat Bag","underSeatBag"),SF("Carry-on","overheadCarryOn"),SF("Checked Bag","checkedBag"),SF("Notes","description","textarea")]),
    SR("Food & Drinks","details.foodDrinksJson",[SF("Cabin / Fare","name"),SF("Service","service"),SF("Description","description","textarea")]),
    SR("Wi-Fi / Connectivity","details.wifiOnboardJson",[SF("Product / Supplier","name"),SF("Availability","availability"),SF("Price","price"),SF("Notes","description","textarea")]),
    SR("Fare families","details.ticketTypesJson",[SF("Stable fare code (assign once)","code"),SF("Marketing name","name"),SF("Standard cabin","cabin","select",["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"]),SF("Description","description","textarea")],"Assign a unique code to link a fare to baggage allowances. Existing uncoded fare descriptions remain valid."),
    SR("Children / Infants","details.childrenInfantsJson",[SF("Passenger Type","passengerType"),SF("Rule / Allowance","rule"),SF("Description","description","textarea")]),
    SR("Delays / Cancellations","details.delaysCancellationsJson",[SF("Topic","title"),SF("Rule / Policy","description","textarea"),SF("URL","url","url")]),
    SR("Damaged Baggage","details.damagedBaggageJson",[SF("Topic","title"),SF("Procedure","description","textarea"),SF("URL","url","url")]),
    SR("Lost & Found","details.lostFoundJson",[SF("Topic","title"),SF("Procedure","description","textarea"),SF("URL","url","url")]),
    SR("Quick Facts","details.quickFactsJson",[SF("Label","label"),SF("Value","value")]),
    SR("Cabins","details.cabinsJson",[SF("Cabin","name"),SF("Code","code"),SF("Description","description","textarea")]),
    SR("Hub information","details.hubsJson",[SF("Airport code","airport"),SF("Airport / city","city"),SF("Role","role")]),
    SR("Fleet Summary","details.fleetSummaryJson",[SF("Aircraft","aircraft"),SF("Count","count","number"),SF("Notes","notes","textarea")]),
    SR("Reference links","details.sourceUrlsJson",[SF("Label","label"),SF("URL","url","url")])
  ]}
};

// Additive staff reference categories. Existing keys and legacy value shapes are
// preserved; operational/public integrations remain with their current owners.
const companyReferenceFields=[
  SF("Registered legal name","details.legalName"),
  SF("Official website","details.website","url"),
  SF("Company summary","details.summary","textarea")
];
Object.assign(ENTITY_SCHEMAS,{
  AIRLINE_ALLIANCE:{details:[SF("Official website","details.website","url"),SF("Alliance summary","details.summary","textarea")]},
  HOTEL_GROUP:{details:[...companyReferenceFields]},
  CORPORATE_GROUP:{details:[...companyReferenceFields]},
  MANUFACTURER:{details:[...companyReferenceFields,SF("Manufacturer category","details.manufacturerType","select",["AIRCRAFT","ROAD_VEHICLE","RAIL","MARINE","OTHER"])]},
  CRUISE_LINE:{details:[...companyReferenceFields]},
  RAIL_OPERATOR:{details:[...companyReferenceFields]},
  VEHICLE_MODEL:{details:[SF("Model family","details.modelFamily"),SF("Vehicle type","details.vehicleType","select",SMART_ENUMS.vehicletype),SF("Seats","details.seats","number"),SF("Luggage capacity","details.luggageCapacity","number"),SF("Fuel type","details.fuelType","select",ENUM.fuel),SF("Accessibility notes","details.accessibilityNotes","textarea")]},
  PORT_TERMINAL:{details:[SF("Facility type","details.facilityType","select",["CRUISE_PORT","FERRY_TERMINAL","RAIL_STATION","BUS_TERMINAL","OTHER"]),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Official website","details.website","url"),SF("Address","details.address"),SF("Access guidance","details.summary","textarea")]},
  POINT_OF_INTEREST:{details:[SF("Place category","details.placeCategory","select",["LANDMARK","BEACH","PARK","MUSEUM","SHOPPING","ENTERTAINMENT","NATURE","OTHER"]),SF("Latitude","details.latitude","number"),SF("Longitude","details.longitude","number"),SF("Official website","details.website","url"),SF("Address","details.address"),SF("Visitor information","details.summary","textarea")]}
});
ENTITY_SCHEMAS.SUPPLIER.details.push(
  SF("Trading name","details.tradingName"),
  SF("Company registration number","details.registrationNumber"),
  SF("VAT / tax ID","details.taxId"),
  SF("Registered address","details.registeredAddress","textarea"),
  SF("Contract start","details.contractStart","date"),
  SF("Contract expiration","details.contractEnd","date"),
  SF("Notice period (days)","details.noticePeriodDays","number"),
  SF("Settlement currency","details.settlementCurrency","select",ENUM.currency),
  SF("Integration method","details.integrationMethod","select",["DIRECT_CONTRACT","API","MANUAL","EXTRANET","EMAIL","OTHER"]),
  SR("Department contacts","details.departmentContacts",[SF("Department","department","select",["RESERVATIONS","OPERATIONS","EMERGENCY","FINANCE","SALES","CONTRACTING","GROUPS","CUSTOMER_SERVICE","TECHNICAL_SUPPORT","MANAGEMENT","OTHER"]),SF("Name","name"),SF("Email","email","email"),SF("Telephone","telephone","tel"),SF("Operating hours","hours")])
);
ENTITY_SCHEMAS.BRAND.details.push(SF("Brand positioning","details.positioning","select",["BUDGET","MID_MARKET","UPSCALE","LUXURY","SPECIALIST","OTHER"]));
ENTITY_SCHEMAS.AIRLINE_GROUP.details.push(SF("Ownership notes","details.ownershipNotes","textarea"));
for(const type of ["STATE","REGION","CITY","AREA"]){
  const fields=ENTITY_SCHEMAS[type].details;
  for(const f of ENTITY_SCHEMAS.COUNTRY.details.filter(f=>["details.bestTimeToVisit","details.highSeason","details.lowSeason","details.tags","details.goodFor","details.signatureReasons","details.climate"].includes(f.path))){
    if(!fields.some(existing=>existing.path===f.path))fields.push(f);
  }
}
ENTITY_SCHEMAS.AIRLINE.details.push(SF("Legal airline name","details.legalName"),SF("Operating model","details.operatingModel","select",["FULL_SERVICE","LOW_COST","REGIONAL","CHARTER","LEISURE","HYBRID","ACMI","CARGO","OTHER"]),SF("Ticketing prefix","details.ticketingPrefix"),SF("Callsign","details.callsign"));
ENTITY_SCHEMAS.CAR_RENTAL.details.push(SF("ACRISS code (when supplied)","details.acrissCode"),SF("Young driver fee information","details.youngDriverFeeInfo","textarea"),SF("Driving license requirements","details.licenseRequirements","textarea"));

const DEFAULT_COMMERCIAL=[SF("Currency","commercial.currency","select",ENUM.currency),SF("Price Basis","commercial.priceBasis","select",ENUM.priceBasis),SF("Supplier Cost","commercial.supplierCost","number"),SF("Public Price","commercial.publicPrice","number")];
const DEFAULT_OPERATIONS=[SF("Booking Cutoff Hours","operations.bookingCutoffHours","number"),SF("Operational Notes","operations.notes","textarea")];
function isDistributionProvider(record){return record?.entityType==="SUPPLIER"&&(record?.details?.supplierType==="DISTRIBUTION_PROVIDER"||["DUFFEL","TIQETS"].includes(String(record.code||"").toUpperCase()));}

function recordCapabilities(record,registry={}){
 const type=record?.entityType,known=registry[type];
 if(known)return {...known,catalog:known.catalog===true||(known.partnerPlacement===true&&!isDistributionProvider(record))};
 // Safe compatibility fallback while the matching Wix backend is being synchronized.
 const internal=STAFF_REFERENCE_TYPES.has(type)||["SUPPLIER","BRAND","AIRLINE_GROUP","FLIGHT"].includes(type);
 const product=SELLABLE.has(type)&&type!=="FLIGHT";
 const content=!internal&&(GEOGRAPHY.includes(type)||["AIRPORT","AIRLINE"].includes(type)||product);
 return {purpose:type==="SUPPLIER"?"SUPPLIER":type==="FLIGHT"?"SCHEDULE":internal?"REFERENCE":product?"PRODUCT":content?"INFORMATION":"UNKNOWN",content,seo:content,catalog:content||(type==="SUPPLIER"&&!isDistributionProvider(record)),commercial:product,operations:product,salesReview:product,partnerPlacement:type==="SUPPLIER"};
}
function lifecycleLabel(record,capabilities){
 if(capabilities.content)return record.status||"DRAFT";
 if(record.status==="ARCHIVED")return "Archived";
 if(record.status==="SUSPENDED")return "Suspended";
 if(record.status==="PUBLISHED")return record.active===false?"Inactive":"Active";
 if(record.status==="HIDDEN")return "Inactive";
 if(record.status==="REVIEW")return capabilities.purpose==="SUPPLIER"?"Due diligence":"In review";
 return "Draft";
}
function recordSections(record,capabilities,operatingSections=[]){
 return ["identity","details",...(capabilities.content?["content"]:[]),"media",...(record.entityType==="AIRLINE"?["fids"]:[]),"relations",...operatingSections,...(capabilities.catalog?["catalog"]:[]),"publishing",...(capabilities.content?["preview"]:[])];
}
function inventoryTimezones(value){
 let zones=[];try{zones=Intl.supportedValuesOf("timeZone")}catch(_){}
 return optionList([...new Set(["UTC",...zones])],value);
}

const DISTRIBUTION_PROVIDER_GROUPS=[["Company & contacts","supplierType legalName tradingName registrationNumber taxId registeredAddress country website contactName contactEmail phone departmentContacts summary"],["Contract & settlement","contractStatus contractStart contractEnd noticePeriodDays accountReference settlementCurrency paymentTerms commissionModel"],["Distribution & integration","integrationMethod apiProvider distributionMode distributionProducts apiEnvironment apiAccessLevel partnerSitebrand partnerPortal documentationUrl fulfillmentOwner pricingOwner availabilityOwner integrationNotes"]];
const DISTRIBUTION_PROVIDER_FIELDS=[SF("Internal supplier description","details.summary","textarea"),SF("Distribution model","details.distributionMode","select",["AFFILIATE_REDIRECT","NATIVE_BOOKING","DIRECT_CONTRACT","REFERRAL","OTHER"]),SF("Distributed product categories","details.distributionProducts","multiselect",["FLIGHT","HOTEL","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","TRANSFER","CAR_RENTAL","PACKAGE","ANCILLARY","EVENT","ATTRACTION","RAIL","CRUISE","OTHER"],"Select contracted distribution categories. This does not enable API access."),SF("API environment","details.apiEnvironment","select",["PRODUCTION","TEST","BOTH"]),SF("API access / entitlement","details.apiAccessLevel"),SF("Sitebrand / attribution reference","details.partnerSitebrand"),SF("Partner portal","details.partnerPortal","url"),SF("API documentation","details.documentationUrl","url"),SF("Fulfillment owner","details.fulfillmentOwner","select",["PROVIDER","OPERATOR","SKANDI","SHARED"]),SF("Pricing owner","details.pricingOwner","select",["PROVIDER","OPERATOR","SKANDI","SHARED"]),SF("Availability owner","details.availabilityOwner","select",["PROVIDER","OPERATOR","SKANDI","SHARED"]),SF("Integration notes (no credentials)","details.integrationNotes","textarea")];

const SUPPLIER_COMMON_FIELDS=[
 SF("Supplier description","details.summary","textarea"),
 SF("Contract reference","details.contractReference"),
 SF("Contract renewal owner","details.contractOwner"),
 SF("Emergency assistance instructions","details.emergencyAssistance","textarea"),
 SR("Compliance documents","details.supplierCompliance",[
  SF("Document type","documentType","select",["BUSINESS_REGISTRATION","OPERATING_LICENSE","INSURANCE","GUIDE_QUALIFICATION","SAFETY_CERTIFICATE","CONTRACT","OTHER"]),
  SF("Document / approved internal reference","reference"),SF("Required for activation","required","boolean"),
  SF("Valid from","validFrom","date"),SF("Valid through","validTo","date"),
  SF("Document status","status","select",["ON_FILE","REJECTED"])
 ],"Record approved document references only. Do not enter private credentials or payment information.")
];
const SUPPLIER_SPECIAL_FIELDS={
 HOTEL:[SF("Accommodation agreement","details.accommodationAgreement","select",["FREE_SALE","ALLOTMENT","ON_REQUEST","DIRECT_CONTRACT","OTHER"]),SF("Default release period (days)","details.releasePeriodDays","number"),SF("Rate agreement notes","details.rateAgreementNotes","textarea")],
 TRANSFER:[SF("Transport operator type","details.transportOperatorType","select",["SKANDI_OPERATED","CONTRACTED_OPERATOR","BROKER","OTHER"]),SF("Operating license reference","details.operatingLicenseReference"),SF("Driver and vehicle requirements","details.driverRequirements","textarea")],
 CAR_RENTAL:[SF("Rental agreement terms","details.rentalAgreementTerms","textarea"),SF("Rental station support","details.rentalStationSupport","textarea")],
 AIRLINE:[SF("Ticketing arrangement","details.ticketingArrangement","select",["DIRECT","AGENCY","CONSOLIDATOR","CHARTER","OTHER"]),SF("Settlement arrangement","details.airlineSettlementArrangement","select",["BSP","ARC","DIRECT","OTHER"]),SF("Operational assistance","details.airlineOperationalAssistance","textarea")],
 TOUR:[SF("Guide qualification requirements","details.guideRequirements","textarea"),SF("Capacity agreement","details.capacityAgreement","textarea")],
 TICKET:[SF("Admission and fulfillment terms","details.admissionTerms","textarea"),SF("Voucher support","details.voucherSupport","textarea")],
 DMC:[SF("Destination coverage notes","details.destinationCoverageNotes","textarea"),SF("Local representative support","details.localRepresentativeSupport","textarea")],
 INSURANCE:[SF("Insurance contract and eligibility","details.insuranceAgreementNotes","textarea")],
 CRUISE:[SF("Cruise service agreement","details.cruiseAgreementNotes","textarea")],
 RAIL:[SF("Rail service agreement","details.railAgreementNotes","textarea")],
 OTHER:[]
};
SUPPLIER_SPECIAL_FIELDS.GROUND_TRANSPORT=SUPPLIER_SPECIAL_FIELDS.TRANSFER;
const SUPPLIER_PROTECTED_FIELDS=new Set(["integrationMethod","apiProvider","distributionMode","distributionProducts","apiEnvironment","apiAccessLevel","fulfillmentOwner","pricingOwner","availabilityOwner"]);
function supplierSpecificFields(record){
 const d=record.details||{},all=[...new Map(Object.values(SUPPLIER_SPECIAL_FIELDS).flat().map(field=>[field.path,field])).values()];
 const current=SUPPLIER_SPECIAL_FIELDS[d.supplierType]||[];
 // Preserve and expose previously entered values when a supplier changes type.
 return [...SUPPLIER_COMMON_FIELDS,...current,...all.filter(field=>!current.some(x=>x.path===field.path)&&getPath(record,field.path)!=null&&getPath(record,field.path)!=="")];
}
function supplierFieldSet(record,baseFields){
 const specific=supplierSpecificFields(record);
 const apiAgreement=isDistributionProvider(record)||record.details?.integrationMethod==="API"||record.details?.apiProvider===true;
 const fields=[...baseFields,...specific,...(apiAgreement?DISTRIBUTION_PROVIDER_FIELDS:DISTRIBUTION_PROVIDER_FIELDS.filter(field=>{const v=getPath(record,field.path);return v!=null&&v!==""&&v!==false&&(!Array.isArray(v)||v.length>0)}))];
 const provider=["DUFFEL","TIQETS"].includes(String(record.code||"").toUpperCase());
 return [...new Map(fields.map(f=>[f.path,f])).values()].map(f=>provider&&SUPPLIER_PROTECTED_FIELDS.has(f.path.split(".").at(-1))?{...f,readOnly:true,help:"Saved agreement metadata; current runtime capability is shown in the registered integration panel."}:f);
}
function supplierTimeline(details={},today=new Date().toISOString().slice(0,10)){
 const date=value=>{if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const n=Date.parse(value+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:null};
 const start=date(details.contractStart),end=date(details.contractEnd),current=date(today),n=Number(details.noticePeriodDays);
 const notice=details.noticePeriodDays!==undefined&&details.noticePeriodDays!==null&&details.noticePeriodDays!==""&&Number.isInteger(n)&&n>=0&&n<=3650;
 const noticeDate=end!==null&&notice?new Date(end-n*86400000).toISOString().slice(0,10):null;
 let effectiveStatus=details.contractStatus||"UNRECORDED";
 if(["ACTIVE","EXPIRING"].includes(effectiveStatus)&&current!==null){
  if(end!==null&&end<current)effectiveStatus="EXPIRED";
  else if(start!==null&&start>current)effectiveStatus="NOT_STARTED";
  else if(end!==null&&(noticeDate&&noticeDate<=today||end-current<=30*86400000))effectiveStatus="EXPIRING";
 }
 return {effectiveStatus,noticeDate,daysRemaining:end!==null&&current!==null?(end-current)/86400000:null};
}

function SupplierAgreementSummary({record}){
 const timeline=supplierTimeline(record.details||{}),p=record.supplierIntegration;
 return html`<div className="card panel"><div className="paneltitle"><span>Supplier agreement & runtime</span><span className="pill">${timeline.effectiveStatus.replaceAll("_"," ")}</span></div><div className="formgrid three"><${Field} label="Notice deadline" value=${timeline.noticeDate||"Not recorded"} disabled=${true}/><${Field} label="Days to contract expiration" value=${timeline.daysRemaining??"Not recorded"} disabled=${true}/></div>
 ${p?html`<div className="notice">Registered ${p.provider} integration. These are implemented capabilities, not confirmation of live connection or commercial entitlement.</div><div className="formgrid three">${[["Provider",p.provider],["Configured environment",p.environment],["Configured access",p.configuredAccess],["Booking mode",p.distributionMode],["Native booking",p.nativeBooking===false?"Disabled":p.nativeBooking===true?"Configured":"Not verified"],["Supported product interfaces",(p.productCategories||[]).join(", ")],["Pricing owner",p.pricingOwner],["Availability owner",p.availabilityOwner],["Fulfillment owner",p.fulfillmentOwner],["Connection status",p.connectionStatus],["Entitlement",p.entitlementStatus]].map(([label,value])=>html`<${Field} key=${label} label=${label} value=${value??"Not verified"} disabled=${true}/>`)} </div>`:isDistributionProvider(record)?html`<div className="notice">Agreement metadata only. No registered integration capability has been verified in this record.</div>`:null}</div>`;
}
function schemaFields(type,section){
  const own=ENTITY_SCHEMAS[type]?.[section];
  if(own)return own;
  if(section==="commercial"&&SELLABLE.has(type))return DEFAULT_COMMERCIAL;
  if(section==="operations"&&SELLABLE.has(type))return DEFAULT_OPERATIONS;
  return[];
}
function optionList(options,value){
  const base=(options||[]).map(o=>typeof o==="string"?{value:o,label:o}:o);
  const current=text(value).trim();
  if(current&&!base.some(o=>String(o.value)===current))return[{value:current,label:`Legacy / current · ${current}`},...base];
  return base;
}
function referenceList(records,types,value){
  const allowed=new Set(types||[]);
  const base=[{value:"",label:"Choose…"},...(records||[]).filter(r=>allowed.has(r.entityType)&&(r.id===value||(r.active!==false&&r.status!=="ARCHIVED"))).map(r=>({value:r.id,label:`${r.code?`${r.code} · `:""}${r.name}`}))];
  const current=text(value).trim();
  if(current&&!base.some(o=>o.value===current))base.splice(1,0,{value:current,label:`Legacy / unresolved · ${current}`});
  return base;
}
function parseSchemaListLine(value){
  const line=String(value??"").trim();
  if(!line)return null;
  if((line.startsWith("{")&&line.endsWith("}"))||(line.startsWith("[")&&line.endsWith("]"))){
    try{return JSON.parse(line)}catch(_){return line}
  }
  return line
}
function SchemaScalar({field,value,onChange,records}){
  if(field.readOnly)return html`<${Field} label=${field.label} value=${typeof value==="object"?JSON.stringify(value):value??""} disabled=${true} help=${field.help||"Managed by the authoritative record or provider."}/>`;
  if(field.type==="timezone"||field.path.split(".").at(-1)==="timezone"&&field.type==="text"){
    let supported=false;try{supported=Intl.supportedValuesOf("timeZone").length>0}catch(_){}
    return supported?html`<${Field} label=${field.label} type="select" options=${inventoryTimezones(value)} value=${value??""} onChange=${onChange} help="Select the local IANA time zone."/>`:html`<${Field} label=${field.label} value=${value??""} onChange=${onChange} help="Enter an IANA time zone, for example Europe/Stockholm."/>`;
  }
  if(field.type==="multiselect"){
    const parsed=parseStructuredInput(value);
    if(parsed!=null&&parsed!==""&&(!Array.isArray(parsed)||parsed.some(v=>typeof v!=="string")))return html`<${SmartValueEditor} label=${field.label+" (existing value)"} path=${field.path} value=${parsed} onChange=${onChange} full=${true}/>`;
    const selected=Array.isArray(parsed)?parsed:[];
    const choices=[...new Set([...(field.options||[]),...selected])];
    return html`<div className="field full"><label>${field.label}</label><div className="toolbar" style=${{flexWrap:"wrap",gap:"12px"}}>${choices.map(choice=>html`<label key=${choice}><input type="checkbox" checked=${selected.includes(choice)} onChange=${e=>onChange(e.target.checked?[...selected,choice]:selected.filter(v=>v!==choice))}/> ${choice}</label>`)}</div>${field.help?html`<small>${field.help}</small>`:null}</div>`;
  }
  if(field.type==="weekdays"){
    const selected=Array.isArray(value)?value:[];
    return html`<div className="field full"><label>${field.label}</label><div className="toolbar" style=${{flexWrap:"wrap",gap:"12px"}}>${["MON","TUE","WED","THU","FRI","SAT","SUN"].map(day=>html`<label key=${day}><input type="checkbox" checked=${selected.includes(day)} onChange=${e=>onChange(e.target.checked?[...selected,day]:selected.filter(v=>v!==day))}/> ${day}</label>`)}</div></div>`;
  }
  const structured=parseStructuredInput(value);
  if(structured&&typeof structured==="object"&&(field.type!=="list"||!Array.isArray(structured)||structured.some(v=>parseStructuredInput(v)&&typeof parseStructuredInput(v)==="object")))
    return html`<${SmartValueEditor} label=${field.label} path=${field.path} value=${structured} onChange=${onChange} full=${true}/>`;
  if(field.type==="boolean"){
    const current=value===null||value===undefined||value===""?"":String(bool(value));
    return html`<${Field} label=${field.label} type="select" value=${current} help=${field.help}
      options=${[{value:"",label:"Not set"},{value:"true",label:"Yes"},{value:"false",label:"No"}]}
      onChange=${next=>onChange(next===""?null:next==="true")}/>`;
  }
  if(field.path==="operations.languagesRequired"&&typeof value==="string"&&value)return html`<${Field} label=${field.label+" (legacy text)"} value=${value} onChange=${onChange} help="Existing text is retained. Clear it explicitly to enter a structured language list."/>`;
  if(field.type==="list")return html`<${ListField} label=${field.label+" — one per line"} value=${value} onChange=${onChange} parseItem=${parseSchemaListLine} help=${field.help}/>`;
  if(field.type==="reference")return html`<${Field} label=${field.label} type="select" options=${referenceList(records,field.refTypes,value)} value=${value||""} onChange=${onChange} help=${field.help}/>`;
  if(field.type==="select")return html`<${Field} label=${field.label} type="select" options=${optionList(field.options,value)} value=${value??""} onChange=${onChange} help=${field.help}/>`;
  const key=field.path.split(".").at(-1);
  if(field.type==="number"&&value!=null&&value!==""&&!Number.isFinite(Number(value)))return html`<${Field} label=${field.label+" (legacy value)"} value=${value} onChange=${onChange} help="Existing non-numeric value. Review before replacing."}/>`;
  const whole=["minimumCheckinAge","minimumAge","maximumAge","noticePeriodDays","durationMinutes","seats","luggageCapacity","reviewCount"].includes(key);
  const bounds={reviewCount:[0],latitude:[-90,90],longitude:[-180,180],officialStarRating:[0,5],guestRating:[0,10],minimumCheckinAge:[0,120],minimumAge:[0,120],maximumAge:[0,120],noticePeriodDays:[0,3650],durationMinutes:[0,525600],seats:[0,1000],luggageCapacity:[0,1000],sizeSqm:[0,10000]}[key]||[];
  const pattern={countryCode:"[A-Za-z]{2}",flightNumber:"([A-Za-z0-9]{2,3} *)?[0-9]{1,4}[A-Za-z]?"}[key];
  return html`<${Field} label=${field.label} type=${field.type||"text"} value=${value??""} onChange=${onChange}
    help=${field.help} pattern=${pattern} step=${whole?1:undefined} min=${bounds[0]} max=${bounds[1]} full=${field.type==="textarea"}/>`;
}
function normalizeStructuredRows(value,fields=[]){
  const first=fields[0]?.path||"value", second=fields[1]?.path||"description";
  let parsed=value;
  if(typeof parsed==="string"){const raw=parsed.trim();if(!raw)return[];try{parsed=JSON.parse(raw)}catch(_){return[{[first]:raw}]}}
  if(Array.isArray(parsed))return parsed.filter(v=>v!==null&&v!==undefined&&v!=="").map(v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{[first]:v});
  if(parsed&&typeof parsed==="object"){
    if(fields.some(f=>Object.prototype.hasOwnProperty.call(parsed,f.path)))return[parsed];
    return Object.entries(parsed).map(([k,v])=>({[first]:k,[second]:v}));
  }
  return parsed===null||parsed===undefined?[]:[{[first]:String(parsed)}];
}
function RepeatSchemaEditor({field,record,update,records}){
  const raw=getPath(record,field.path);const parsed=parseStructuredInput(raw);
  if(Array.isArray(parsed)&&parsed.length&&parsed.every(v=>typeof v==="string"))return html`<${ListField} label=${field.label+" — one per line"} value=${parsed} onChange=${v=>update(field.path,v)} full=${true}/>`;
  if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))return html`<${SmartValueEditor} label=${field.label} path=${field.path} value=${parsed} onChange=${v=>update(field.path,v)} full=${true}/>`;
  const rows=normalizeStructuredRows(raw,field.fields);
  const sequenceKey=field.path==="operations.itinerary"?"sequence":field.path==="details.boarding.procedure_sequence"?"sequence_number":"";
  const ordered=!!sequenceKey;
  const resequence=items=>ordered?items.map((row,index)=>({...row,[sequenceKey]:index+1})):items;
  const move=(index,delta)=>{const next=[...rows];[next[index],next[index+delta]]=[next[index+delta],next[index]];update(field.path,resequence(next))};
  const add=()=>{const item={};for(const f of field.fields)item[f.path]=f.type==="boolean"?false:f.type==="number"?null:["list","weekdays"].includes(f.type)?[]:"";if(ordered)item[sequenceKey]=Math.max(0,...rows.map(row=>Number(row[sequenceKey])||0))+1;update(field.path,[...rows,item])};
  return html`<div className="smartgroup full"><div className="paneltitle"><span>${field.label}</span><button className="btn small" onClick=${add}>+ Add</button></div>${field.help?html`<div className="sub">${field.help}</div>`:null}
    ${field.path==="operations.itinerary"&&rows.length?html`<div className="notice">Stops follow the saved sequence. Move stops to reorder and renumber. ${rows.every(row=>typeof row.durationMinutes==="number"&&row.durationMinutes>=0)?`Total stop duration: ${rows.reduce((sum,row)=>sum+row.durationMinutes,0)} minutes (excludes any unlisted travel time).`:"Enter all stop durations for a total."} <button type="button" className="btn small" onClick=${()=>{if(confirm("Renumber stops in their current displayed order?"))update(field.path,resequence(rows))}}>Renumber stops</button></div>`:null}
    ${rows.length?rows.map((row,i)=>html`<div className="smartobject"><div className="paneltitle"><span>${field.label} ${i+1}</span>${ordered?html`<button type="button" className="btn small" disabled=${i===0} onClick=${()=>move(i,-1)}>Move up</button><button type="button" className="btn small" disabled=${i===rows.length-1} onClick=${()=>move(i,1)}>Move down</button>`:null}<button className="btn small danger" onClick=${()=>update(field.path,resequence(rows.filter((_,x)=>x!==i)))}>Remove</button></div><div className="formgrid three">${field.fields.map(f=>html`<${SchemaScalar} field=${f} records=${records} value=${row?.[f.path]} onChange=${v=>update(field.path,rows.map((x,idx)=>idx===i?{...x,[f.path]:v}:x))}/>` )}</div><${SmartObjectEditor} value=${row} exclude=${field.fields.map(f=>f.path)} onChange=${v=>update(field.path,rows.map((x,idx)=>idx===i?v:x))}/></div>`):html`<div className="smartempty">No ${field.label.toLowerCase()} yet. Add the first one here.</div>`}
  </div>`;
}
const AIRLINE_LEGACY_FIELDS={"details.checkIn":"checkInDeadline","details.boarding":"boarding","details.lounges":"lounges","details.loyaltyProgram":"loyaltyProgram","details.loyaltyProgramUrl":"loyaltyProgramUrl","details.contactUrl":"contactUrl","details.baggageAllowance":"baggageAllowence","details.foodDrinksJson":"foodDrinksJson","details.wifiOnboardJson":"wifiOnboardJson","details.ticketTypesJson":"ticketTypesJson","details.childrenInfantsJson":"childrenInfantsJson","details.delaysCancellationsJson":"delayCancellationJson","details.damagedBaggageJson":"damagedBaggageJson","details.lostFoundJson":"lostFoundJson","details.quickFactsJson":"quickFactsJson","details.cabinsJson":"cabinsJson","details.hubsJson":"hubsJson","details.fleetSummaryJson":"fleetSummaryJson","details.sourceUrlsJson":"sourceUrlsJson"};
const AIRLINE_GROUPS=[
  {id:"before",label:"Baggage & check-in",paths:["baggageAllowance","checkIn","boarding","lounges","childrenInfantsJson"]},
  {id:"fares",label:"Cabins & fare families",paths:["cabinsJson","ticketTypesJson"]},
  {id:"onboard",label:"On board",paths:["foodDrinksJson","wifiOnboardJson"]},
  {id:"fleet",label:"Fleet & walkaround",paths:["fleetSummaryJson"]},
  {id:"profile",label:"Airline profile",paths:["icaoCode","shortName","legalName","operatingModel","ticketingPrefix","callsign","alliance","brandGroup","country","city","website","contactUrl","summary","loyaltyProgram","loyaltyProgramUrl","quickFactsJson","hubsJson"]},
  {id:"support",label:"Disruptions & sources",paths:["delaysCancellationsJson","damagedBaggageJson","lostFoundJson","sourceUrlsJson"]}
];
function airlineFieldValue(record,field){
  const current=getPath(record,field.path);
  return current!==undefined&&current!==null?current:record.sourceRecord?.[AIRLINE_LEGACY_FIELDS[field.path]];
}
function StructuredBagLimitEditor({label,legacy,value,onChange}){
  return html`<div className="smartobject"><b>${label}</b><small>Existing passenger guidance: ${typeof legacy==="string"?legacy:"Not recorded as text"}</small><${Toggle} label="Use structured allowance" value=${!!value} onChange=${v=>onChange(v?{mode:"",pieces:null,weightKg:null,maxPieceKg:null,lengthCm:null,widthCm:null,heightCm:null,linearCm:null,notes:typeof legacy==="string"?legacy:""}:null)}/>
  ${value?html`<div className="formgrid three"><${Field} label="Allowance basis" type="select" options=${["NOT_INCLUDED","PIECES","TOTAL_WEIGHT","UNKNOWN"]} value=${value.mode||""} onChange=${v=>onChange({...value,mode:v})}/>
  ${["PIECES","TOTAL_WEIGHT"].includes(value.mode)?html`${value.mode==="PIECES"?html`<${Field} label="Pieces" type="number" min=${1} step=${1} value=${value.pieces??""} onChange=${v=>onChange({...value,pieces:v})}/>`:null}<${Field} label=${value.mode==="PIECES"?"Weight per piece (kg)":"Total weight (kg)"} type="number" min=${0} value=${value.weightKg??""} onChange=${v=>onChange({...value,weightKg:v})}/>${[["Maximum weight per piece (kg)","maxPieceKg"],["Length (cm)","lengthCm"],["Width (cm)","widthCm"],["Height (cm)","heightCm"],["Combined dimensions (cm)","linearCm"]].map(([name,key])=>html`<${Field} label=${name} type="number" min=${0} value=${value[key]??""} onChange=${v=>onChange({...value,[key]:v})}/>`)}`:null}
  <${Field} label="Route, passenger and other exceptions" type="textarea" value=${value.notes||""} onChange=${v=>onChange({...value,notes:v})} full=${true}/><small className="full">Review the retained original text and edit exceptions before saving. Structured values replace the existing passenger-facing allowance text.</small></div>`:null}</div>`;
}
function AirlineBaggageEditor({value,onChange,tickets}){
  const ticketRows=parseStructuredInput(tickets);
  const families=Array.isArray(ticketRows)?ticketRows.filter(row=>row&&typeof row==="object"&&row.code&&row.name):[];
  const familyOptions=families.map(row=>({value:row.code,label:[row.cabin,row.name,row.code].filter(Boolean).join(" · ")}));
  const parsed=parseStructuredInput(value);
  if(parsed!=null&&parsed!==""&&!Array.isArray(parsed))return html`<${SmartValueEditor} label="Baggage information" path="baggageAllowance" value=${parsed} onChange=${onChange} full=${true}/>`;
  const rows=Array.isArray(parsed)?parsed:[];
  if(rows.some(row=>!row||typeof row!=="object"||Array.isArray(row)||(row.fares!=null&&(!Array.isArray(row.fares)||row.fares.some(f=>!f||typeof f!=="object"||Array.isArray(f))))))return html`<${SmartValueEditor} label="Baggage information" path="baggageAllowance" value=${rows} onChange=${onChange} full=${true}/>`;
  const setRow=(index,row)=>onChange(rows.map((old,i)=>i===index?row:old));
  return html`<div className="smartgroup full"><div className="paneltitle"><span>Baggage by cabin and fare</span><button type="button" className="btn small" onClick=${()=>onChange([...rows,{cabin_type:"",travel_class:"",fares:[]}])}>+ Add cabin</button></div><div className="sub">Allowances depend on itinerary and ticket. Record a source and review date before publishing.</div>
    ${rows.map((row,i)=>{const fares=Array.isArray(row.fares)?row.fares:[];const change=(key,val)=>setRow(i,{...row,[key]:val});return html`<div className="smartobject"><div className="paneltitle"><span>Cabin ${i+1}</span><button type="button" className="btn small danger" onClick=${()=>onChange(rows.filter((_,n)=>n!==i))}>Remove</button></div><div className="formgrid"><${Field} label="Cabin type" value=${row.cabin_type??row.cabinType??""} onChange=${v=>change("cabin_type",v)}/><${Field} label="Airline cabin name" value=${row.travel_class??row.travelClass??""} onChange=${v=>change("travel_class",v)}/></div>
      <div className="paneltitle"><span>Fare allowances</span><button type="button" className="btn small" onClick=${()=>change("fares",[...fares,{name:"",description:"",baggage_allowance:{under_seat_bag:"",overhead_carry_on:"",checked_bag:""}}])}>+ Add fare</button></div>
      ${fares.map((fare,j)=>{const bag=fare.baggage_allowance||fare.baggageAllowance||{};const setFare=next=>change("fares",fares.map((old,n)=>n===j?next:old));const setBag=(key,val)=>setFare({...fare,baggage_allowance:{...bag,[key]:val}});return html`<div className="smartobject"><div className="paneltitle"><span>Fare ${j+1}</span><button type="button" className="btn small danger" onClick=${()=>change("fares",fares.filter((_,n)=>n!==j))}>Remove</button></div><div className="formgrid three"><${Field} label="Linked fare family" type="select" options=${optionList(familyOptions,fare.fareFamilyCode)} value=${fare.fareFamilyCode||""} onChange=${code=>setFare({...fare,fareFamilyCode:code,name:families.find(x=>x.code===code)?.name||fare.name})} help="Assign stable codes under Fare families first. Existing uncoded fares may retain their names."/><${Field} label="Fare name" disabled=${!!fare.fareFamilyCode} value=${families.find(x=>x.code===fare.fareFamilyCode)?.name||fare.name||""} onChange=${v=>setFare({...fare,name:v})}/>${[["Personal item","under_seat_bag","underSeatBag"],["Cabin bag","overhead_carry_on","overheadCarryOn"],["Checked baggage","checked_bag","checkedBag"]].map(([label,key,alias])=>html`<div className="full">${fare.structuredAllowance?.[key]?null:html`<${Field} label=${label+" — existing guidance"} value=${bag[key]??bag[alias]??""} onChange=${v=>setBag(key,v)}/>`}<${StructuredBagLimitEditor} label=${label} legacy=${bag[key]??bag[alias]} value=${fare.structuredAllowance?.[key]} onChange=${v=>setFare({...fare,structuredAllowance:{...(fare.structuredAllowance||{}),[key]:v}})}/></div>`)}<${Field} label="Notes" type="textarea" value=${fare.description||""} onChange=${v=>setFare({...fare,description:v})}/></div><${SmartObjectEditor} value=${fare} exclude=${["name","description","baggage_allowance","baggageAllowance","fareFamilyCode","structuredAllowance"]} onChange=${setFare}/></div>`})}
      <${SmartObjectEditor} value=${row} exclude=${["cabin_type","cabinType","travel_class","travelClass","fares"]} onChange=${next=>setRow(i,next)}/></div>`})}
    ${!rows.length?html`<div className="smartempty">No cabin allowances added.</div>`:null}
  </div>`;
}
function AirlineBoardingEditor({value,onChange}){
  const parsed=parseStructuredInput(value);
  if(Array.isArray(parsed))return html`<${SmartValueEditor} label="Boarding information" path="boarding" value=${parsed} onChange=${onChange} full=${true}/>`;
  if(parsed&&typeof parsed!=="object")return html`<${Field} label="Boarding information" type="textarea" value=${parsed} onChange=${onChange} full=${true} help="Existing narrative information is preserved."/>`;
  const data=parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:{};
  if(data.gate_deadlines!=null&&(typeof data.gate_deadlines!=="object"||Array.isArray(data.gate_deadlines)||["domestic_flights","international_flights"].some(k=>data.gate_deadlines[k]!=null&&(typeof data.gate_deadlines[k]!=="object"||Array.isArray(data.gate_deadlines[k])))))return html`<${SmartValueEditor} label="Boarding information" path="boarding" value=${data} onChange=${onChange} full=${true}/>`;
  const deadlines=data.gate_deadlines||{};
  const set=(key,val)=>onChange({...data,[key]:val});
  function deadline(kind,key,val){set("gate_deadlines",{...deadlines,[kind]:{...(deadlines[kind]||{}),[key]:val}})}
  const sequence={label:"Boarding groups",path:"details.boarding.procedure_sequence",type:"repeat",fields:[SF("Group name","group_name"),SF("Boarding lane","lane_type"),SF("Order","sequence_number","number"),SF("Zones included","zones_included","list"),SF("Eligible passengers","eligible_passengers","list")]};
  return html`<div className="smartgroup full"><div className="sectiontitle">Boarding</div><div className="formgrid three"><${Field} label="Boarding method" value=${data.boarding_system||""} onChange=${v=>set("boarding_system",v)} placeholder="e.g. by zone"/>${[["domestic_flights","Domestic"],["international_flights","International"]].map(([kind,label])=>html`<div className="smartgroup"><b>${label} flights</b><${Field} label="Gate opens — minutes before departure" type="number" value=${deadlines[kind]?.gate_opens_minutes_before_departure??""} onChange=${v=>deadline(kind,"gate_opens_minutes_before_departure",v)}/><${Field} label="Gate closes — minutes before departure" type="number" value=${deadlines[kind]?.gate_closes_minutes_before_departure??""} onChange=${v=>deadline(kind,"gate_closes_minutes_before_departure",v)}/></div>`)}</div>${data.policy_notes==null||Array.isArray(data.policy_notes)?html`<${ListField} label="Boarding guidance — one per line" value=${data.policy_notes||[]} onChange=${v=>set("policy_notes",v)} full=${true}/>`:html`<${SmartValueEditor} label="Boarding guidance" path="policy_notes" value=${data.policy_notes} onChange=${v=>set("policy_notes",v)} full=${true}/>`}<${RepeatSchemaEditor} field=${sequence} record=${{details:{boarding:{procedure_sequence:data.procedure_sequence}}}} update=${(_path,val)=>set("procedure_sequence",val)} records=${[]}/><${SmartObjectEditor} value=${data} exclude=${["boarding_system","gate_deadlines","policy_notes","procedure_sequence"]} onChange=${onChange}/></div>`;
}
function AirlineQuickFactsEditor({value,record,onChange}){
  const parsed=parseStructuredInput(value),rows=Array.isArray(parsed)?parsed:[];
  if(parsed&&(!Array.isArray(parsed)||parsed.some(x=>!x||typeof x!=="object")))return html`<${SmartValueEditor} label="Additional facts" path="quickFacts" value=${parsed} onChange=${onChange} full=${true}/>`;
  const isDerived=item=>/^(iata|iata code|icao|icao code|alliance)$/i.test(text(item.label||item.name).trim());
  const extras=rows.map((item,index)=>({item,index})).filter(x=>!isDerived(x.item));
  return html`<div className="smartgroup full"><div className="paneltitle"><span>Additional airline facts</span><button type="button" className="btn small" onClick=${()=>onChange([...rows,{label:"",value:""}])}>+ Add fact</button></div><div className="sub">IATA, ICAO and alliance come from the airline profile and do not need to be entered again.</div>${extras.map(({item,index})=>html`<div className="smartobject"><div className="formgrid"><${Field} label="Fact" value=${item.label||""} onChange=${v=>onChange(rows.map((x,i)=>i===index?{...x,label:v}:x))}/><${Field} label="Value" value=${item.value||""} onChange=${v=>onChange(rows.map((x,i)=>i===index?{...x,value:v}:x))}/></div><button type="button" className="btn small danger" onClick=${()=>onChange(rows.filter((_,i)=>i!==index))}>Remove fact</button></div>`)}</div>`;
}
function AirlineDisplayEditor({record,records,update}){
  const config=record.details?.publicDisplay||{};
  const related=records.filter(row=>row.entityType==="AIRLINE"&&row.id!==record.id);
  const options=related.map(row=>({value:row.id,label:`${row.name} (${row.code})`}));
  return html`<div className="formgrid three ic-airline-display">
    <${Field} label="Public airline listing" type="select" value=${config.mode||""} options=${[
      {value:"",label:"List separately"},{value:"SIDE_BY_SIDE",label:"One listing · side-by-side images"},{value:"COMBINED",label:"One listing · combined images"}]}
      onChange=${mode=>update("details.publicDisplay",mode?{...config,mode}:null)}/>
    ${config.mode?html`<${Field} label="Other operating airline" type="select" options=${options} value=${config.partnerId||""} onChange=${partnerId=>update("details.publicDisplay",{...config,partnerId})}/>
    <${Field} label="Shared public name" value=${config.name||""} onChange=${name=>update("details.publicDisplay",{...config,name})} placeholder=${record.name}/>
    <p className="sub full">Both operating codes keep their own flight, fare and policy details. ${config.mode==="COMBINED"?"Add the combined logo and thumbnail in Media before saving.":"The existing images appear side by side."}</p>`:null}
  </div>`;
}

function airlineAllianceOptions(records,relations,legacy){
 const linked=relations.find(row=>row.relationType==="AIRLINE_ALLIANCE"&&row.active!==false)?.targetEntityId||"";
 const choices=[{value:"",label:"None / not assigned"}];
 if(!linked&&legacy&&legacy!=="None")choices.push({value:"__legacy",label:legacy+" · existing unlinked name"});
 for(const row of records.filter(row=>row.entityType==="AIRLINE_ALLIANCE"&&(row.id===linked||(row.active!==false&&row.status==="PUBLISHED"))).sort((a,b)=>a.name.localeCompare(b.name)))choices.push({value:row.id,label:row.name});
 if(linked&&!choices.some(row=>row.value===linked))choices.push({value:linked,label:"Existing unresolved alliance · "+linked});
 return choices;
}
function withAirlineAlliance(old,id,records){
 if(id==="__legacy")return old;
 const target=id?records.find(row=>row.id===id&&row.entityType==="AIRLINE_ALLIANCE"&&row.active!==false&&row.status==="PUBLISHED"):null;
 if(id&&!target)return old;
 const prior=(old.relations||[]).find(row=>row.relationType==="AIRLINE_ALLIANCE"&&row.active!==false);
 const rest=(old.relations||[]).filter(row=>row.relationType!=="AIRLINE_ALLIANCE"||row.active===false);
 if(prior&&prior.targetEntityId===id)return old;
 if(prior?.id)rest.push({...prior,active:false});
 if(target){
  const historical=rest.find(row=>row.relationType==="AIRLINE_ALLIANCE"&&row.targetEntityId===id);
  if(historical){const i=rest.indexOf(historical);rest[i]={...historical,active:true};}
  else rest.push(normalizeRelation({relationType:"AIRLINE_ALLIANCE",targetEntityId:id}));
 }
 const next=withHierarchyEdit(old,rest);
 return {...next,record:{...next.record,details:{...next.record.details,airlineAllianceId:target?.id||"",alliance:target?.name||"None"}}};
}

function AirlineHubEditor({value,onChange,records}){
 const parsed=parseStructuredInput(value);
 if(parsed!=null&&parsed!==""&&(!Array.isArray(parsed)||parsed.some(row=>!row||typeof row!=="object"||Array.isArray(row))))return html`<${SmartValueEditor} label="Existing hub information" path="hubsJson" value=${parsed} onChange=${onChange} full=${true}/>`;
 const rows=Array.isArray(parsed)?parsed:[];
 const airports=records.filter(r=>r.entityType==="AIRPORT"&&r.active!==false&&r.status!=="ARCHIVED");
 const set=(i,next)=>onChange(rows.map((r,j)=>i===j?next:r));
 return html`<div className="smartgroup full"><div className="paneltitle"><span>Airline hubs & bases</span><button type="button" className="btn small" onClick=${()=>onChange([...rows,{airport:"",city:"",role:""}])}>+ Add hub</button></div>${rows.map((row,i)=>html`<div className="smartobject"><div className="formgrid three"><${Field} label="Airport" type="select" options=${optionList(airports.map(a=>({value:a.code,label:a.code+" · "+a.name})),row.airport)} value=${row.airport||""} onChange=${code=>set(i,{...row,airport:code,city:airports.find(a=>a.code===code)?.name||row.city})}/><${Field} label="Airport / city label" value=${row.city||""} onChange=${v=>set(i,{...row,city:v})}/><${Field} label="Role" type="select" options=${optionList(["PRIMARY_HUB","SECONDARY_HUB","OPERATING_BASE","FOCUS_CITY","OTHER"],row.role)} value=${row.role||""} onChange=${v=>set(i,{...row,role:v})}/></div><button type="button" className="btn small danger" onClick=${()=>onChange(rows.filter((_,j)=>j!==i))}>Remove</button><${SmartObjectEditor} value=${row} exclude=${["airport","city","role"]} onChange=${next=>set(i,next)}/></div>`)}</div>`;
}

// Advisory checks on the current draft. Publication authority remains in the inventory core.
function airlineGuideFindings(record,records,localized,aircraft,today){
  const d=record.details||{},issues=[];
  const add=(group,message)=>issues.push({group,message});
  const info=k=>parseStructuredInput(airlineFieldValue(record,{path:"details."+k}));
  const filled=v=>typeof v==="string"?!!v.trim():Array.isArray(v)?v.some(filled):v&&typeof v==="object"?Object.values(v).some(filled):Number.isFinite(v);
  const bags=info("baggageAllowance");
  if(!filled(bags))add("before","No baggage guidance. Customers will be directed to My Trips.");
  else{
    const fares=Array.isArray(bags)?bags.flatMap(row=>Array.isArray(row?.fares)?row.fares:[]):[];
    if(!fares.length)add("before","No comparable fare rows. Retain narrative guidance until confirmed.");
    else{
      if(fares.some(f=>!f?.name||!filled(f.baggage_allowance||f.baggageAllowance)&&!filled(f.structuredAllowance)))
        add("before","A fare has no name or allowance. Check the cabin and fare links.");
      if(!fares.some(f=>Object.values(f?.structuredAllowance||{}).some(r=>["PIECES","TOTAL_WEIGHT"].includes(r?.mode)&&
        (r.lengthCm||r.linearCm||r.weightKg||r.maxPieceKg))))add("before","The bag checker needs numeric limits from a verified policy.");
    }
  }
  if(!filled(info("checkIn")))add("before","Add check-in and bag drop guidance.");
  if(!filled(info("boarding")))add("before","Boarding instructions are missing.");
  const peers=records.filter(a=>a.entityType==="AIRLINE"&&a.id!==record.id&&a.name?.length>3&&
    (a.id===d.publicDisplay?.partnerId||a.details?.publicDisplay?.partnerId===record.id));
  for(const field of ["checkIn","boarding","baggageAllowance","foodDrinksJson","wifiOnboardJson","lostFoundJson","damagedBaggageJson","delaysCancellationsJson"]){
    const value=JSON.stringify(info(field)||"").toLowerCase();
    const other=peers.find(a=>value.includes(a.name.toLowerCase())&&!value.includes((record.name||record.code||"").toLowerCase()));
    if(other)add(AIRLINE_GROUPS.find(g=>g.paths.includes(field))?.id||"profile",field+" names "+other.name+". Verify the operating airline.");
  }
  if(!filled(info("sourceUrlsJson")))add("support","Add an official source for passenger guidance.");
  if(!d.lastReviewed||d.lastReviewed>today||!Number.isFinite(Date.parse(d.lastReviewed)))add("support","Confirm the last review date.");
  if(d.reviewDue&&d.reviewDue<=today)add("support","Review is due. Confirm rules against the airline source.");
  if(Array.isArray(d.departureRules)&&d.departureRules.some(row=>row?.until<today))add("before","An airport timing rule has expired.");
  const missing=localized.filter(l=>!l.shortDescription?.trim()&&!l.fullDescription?.trim()).map(l=>l.language);
  if(missing.length)add("content","Missing localized introductions in Content · "+missing.join(", "));
  const configs=aircraft.filter(a=>a.airlineId===record.id&&a.active!==false);
  if(!configs.length)add("fleet","No active aircraft configuration in this workspace.");
  else if(configs.some(a=>!a.walkthroughAccuracyLabel))add("fleet","Review aircraft accuracy labels before promoting a tour.");
  return issues;
}
function AirlineHealth({record,records,localized,aircraft,setGroup,update}){
  const findings=airlineGuideFindings(record,records,localized,aircraft,new Date().toISOString().slice(0,10));
  return html`<details className="ic-air-health"><summary>Airline content health · ${findings.length} review items</summary>
    <p>Draft checks only. Confirm the operating airline, ticket conditions and publication dates before release.</p>
    <ul>${findings.map(({group,message})=>html`<li key=${message}>${message}
      ${group!=="content"?html`<button type="button" className="btn small" onClick=${()=>setGroup(group)}>${AIRLINE_GROUPS.find(g=>g.id===group)?.label}</button>`:null}</li>`)}</ul>
    <div className="formgrid three">${[["lastReviewed","Last reviewed"],["reviewDue","Next review"]].map(([key,label])=>html`<${Field} key=${key} label=${label} type="date" value=${record.details?.[key]||""} onChange=${v=>update("details."+key,v)}/>`)}</div>
  </details>`;
}
function DepartureRules({rules,update}){
  const rows=Array.isArray(rules)?rules:[];
  const save=values=>update("details.departureRules",values);
  return html`<details className="ic-air-health"><summary>Published airport timings · ${rows.length} routes</summary>
    <p>Use only verified timings that apply to every fare and service on this route for the entire date range. Leave exceptions, charter and airport-specific conditions in the written guide. Enter minutes before scheduled departure. Empty fields do not generate times.</p>
    ${rows.map((row,i)=>html`<fieldset key=${i}><legend>Route ${i+1}</legend><div className="formgrid three">
      ${[["origin","From (IATA)","text"],["destination","To (IATA)","text"],["sourceUrl","Public airline source","url"],["from","First departure","date"],["until","Last departure","date"],
        ["online","Online check-in opens"],["arrival","Recommended arrival"],["drop","Bag drop closes"],["boarding","Boarding starts"],["gate","Gate closes"]].map(([key,label,type="number"])=>html`<${Field} key=${key} label=${label} type=${type}
          min=${type==="number"?1:undefined} step=${1} value=${row[key]??""} onChange=${v=>save(rows.map((r,j)=>i===j?{...r,[key]:type==="text"?v.trim().toUpperCase():v}:r))}/>`)}
      </div><button type="button" className="btn small danger" onClick=${()=>save(rows.filter((r,j)=>i!==j))}>Remove rule</button></fieldset>`)}
    <button type="button" className="btn small" onClick=${()=>save([...rows,{}])}>Add route timings</button>
  </details>`;
}

function AirlineDetailsEditor({record,update,records,localized=[],aircraft=[],relations=[],openAircraft,reviewField,onAllianceChange}){
  const reviewGroup=reviewField==="code"?"profile":AIRLINE_GROUPS.find(item=>item.paths.includes(reviewField?.split(".").at(-1)))?.id;
  const [group,setGroup]=useState(reviewGroup||"before");
  useEffect(()=>{if(reviewGroup)setGroup(reviewGroup)},[reviewGroup]);
  const focus=useInventoryReviewFocus(reviewField);
  const selected=AIRLINE_GROUPS.find(x=>x.id===group)||AIRLINE_GROUPS[0];
  const fields=schemaFields("AIRLINE","details").filter(f=>selected.paths.includes(f.path.split(".").pop()));
  return html`<div><div className="notice">Edit the passenger guide here. Use Related inventory to link the airline’s country, supplier, group, alliance and primary hub.</div>
    <${AirlineHealth} record=${record} records=${records} localized=${localized} aircraft=${aircraft} setGroup=${setGroup} update=${update}/>
    <${AirlineDisplayEditor} record=${record} records=${records} update=${update}/>
    <div className="tabs">${AIRLINE_GROUPS.map(g=>html`<button type="button" className=${`tab ${group===g.id?"active":""}`} onClick=${()=>setGroup(g.id)}>${g.label}</button>`)}</div>
    ${group==="before"?html`<${DepartureRules} rules=${record.details?.departureRules} update=${update}/>`:null}
    ${group==="fleet"?html`<div className="ic-walkaround-fleet notice"><span>Aircraft configurations come from Aircraft & Cabin Studio. The existing fleet-count and reference notes below remain separately verified; configurations are not physical aircraft counts.</span>
      ${record.id&&openAircraft?html`<button type="button" className="btn small primary" onClick=${()=>openAircraft(record.id)}>Open Aircraft & Cabin Studio</button>`:null}</div><div className="tablewrap"><table className="table"><thead><tr><th>Equipment</th><th>Configuration</th><th>Verified seats</th><th>Status</th></tr></thead><tbody>${aircraft.filter(a=>a.active!==false&&(a.airlineId===record.id||a.airlineCode===record.code)).map(a=>html`<tr key=${a.id}><td>${a.aircraftCode}</td><td>${a.aircraftName}</td><td>${a.totalSeats??"—"}</td><td>${statusPill(a.status)}</td></tr>`)}</tbody></table></div>`:null}
    <div className="formgrid three">${group==="profile"?html`<div ref=${reviewField==="code"?focus:undefined} tabIndex=${reviewField==="code"?-1:undefined}><${Field} label="IATA code" value=${record.code||""} onChange=${v=>update("code",v.toUpperCase())}/></div>`:null}${fields.map(field=>{const value=airlineFieldValue(record,field);const withValue={...record,details:{...(record.details||{}),[field.path.split(".").pop()]:value}};const editor=field.path==="details.boarding"?html`<${AirlineBoardingEditor} value=${value} onChange=${v=>update(field.path,v)}/>`:field.path==="details.quickFactsJson"?html`<${AirlineQuickFactsEditor} value=${value} record=${record} onChange=${v=>update(field.path,v)}/>`:field.path==="details.baggageAllowance"?html`<${AirlineBaggageEditor} value=${value} tickets=${airlineFieldValue(record,{path:"details.ticketTypesJson"})} onChange=${v=>update(field.path,v)}/>`:field.path==="details.hubsJson"?html`<${AirlineHubEditor} value=${value} records=${records} onChange=${v=>update(field.path,v)}/>`:field.path==="details.alliance"?html`<${Field} label="Airline alliance" type="select" options=${airlineAllianceOptions(records,relations,value)} value=${relations.find(r=>r.relationType==="AIRLINE_ALLIANCE"&&r.active!==false)?.targetEntityId||((value&&value!=="None")?"__legacy":"")} onChange=${onAllianceChange} help="Select an active reference record. An existing unlinked name is preserved until you choose a replacement."}/>`:field.path==="details.country"&&relations.some(r=>r.relationType==="COUNTRY"&&r.active!==false&&r.targetEntityId)?html`<${Field} label="Country (linked)" value=${value||""} disabled=${true} help="Change the country in Related inventory."/>`:field.type==="repeat"?html`<${RepeatSchemaEditor} field=${field} record=${withValue} update=${update} records=${records}/>`:html`<${SchemaScalar} field=${field} value=${value} onChange=${v=>update(field.path,v)} records=${records}/>`;return field.path===reviewField?html`<div key=${field.path} ref=${field.path===reviewField?focus:undefined} tabIndex=${field.path===reviewField?-1:undefined} className=${field.type==="repeat"||field.type==="textarea"||["details.boarding","details.baggageAllowance"].includes(field.path)?"full":""}>${editor}</div>`:editor})}</div>
  </div>`;
}
// Date-specific duration preview. Never assume a constant offset across DST.
function flightLocalInstant(date,time,zone){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||"")||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time||"")||!zone)return null;
  try{
    const nominal=Date.parse(date+"T"+time.slice(0,5)+":00Z");
    if(!Number.isFinite(nominal)||new Date(nominal).toISOString().slice(0,10)!==date)return null;
    const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    const localStamp=t=>{const p=Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)};
    const offsets=new Set([-36,-24,-12,0,12,24,36].map(h=>{const t=nominal+h*3600000;return localStamp(t)-t}));
    const matches=[...offsets].map(offset=>nominal-offset).filter(t=>localStamp(t)===nominal);
    return matches.length===1?matches[0]:null;
  }catch(_){return null}
}
function flightDurationPreview(d,date,originZone,destinationZone){
  if(!date||!Number.isInteger(d.arrivalDayOffset)||d.arrivalDayOffset< -1||d.arrivalDayOffset>3)return null;
  if(d.effectiveDate&&date<d.effectiveDate||d.discontinueDate&&date>d.discontinueDate)return null;
  const day=Date.parse(date+"T00:00:00Z");if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date)return null;
  if(Array.isArray(d.operatingDays)&&d.operatingDays.length&&!d.operatingDays.includes(["SUN","MON","TUE","WED","THU","FRI","SAT"][new Date(day).getUTCDay()]))return null;
  const arrivalDate=new Date(day+d.arrivalDayOffset*86400000).toISOString().slice(0,10);
  const from=flightLocalInstant(date,d.departureTime,originZone),to=flightLocalInstant(arrivalDate,d.arrivalTime,destinationZone);
  return from===null||to===null||to<=from?null:(to-from)/60000;
}

function FlightDefinitionEditor({record,update,records,aircraft,reviewField}){
  const d=record.details||{}, origin=records.find(r=>r.id===d.originAirportId), destination=records.find(r=>r.id===d.destinationAirportId);
  const airline=records.find(r=>r.id===d.airlineId);
  const configs=aircraft.filter(a=>a.active!==false&&airline&&(a.airlineId===airline.id||a.airlineCode===airline.code));
  const equipment=optionList([...new Map(configs.map(a=>[a.aircraftCode,{value:a.aircraftCode,label:a.aircraftCode+" · "+a.aircraftName}])).values()],d.equipment);
  const fields=schemaFields("FLIGHT","details");
  const [previewDate,setPreviewDate]=useState("");
  const originZone=origin?.details?.timezone||origin?.timezone||"",destinationZone=destination?.details?.timezone||destination?.timezone||"";
  const duration=flightDurationPreview(d,previewDate,originZone,destinationZone);
  const shareField=SR("Marketing flights / codeshares","details.codeshares",[SF("Marketing airline","airlineId","reference",[],"",["AIRLINE"]),SF("Marketing flight number","flightNumber")],"Only reference the actual marketing flights; this does not change operating carrier or FIDS grouping.");
  const focus=useInventoryReviewFocus(reviewField);
  return html`<div className="notice">Flight definition only. Local airport times and operating dates do not release seats or create dated flight legs.</div><div className="formgrid three">${fields.map(field=>html`<div key=${field.path} ref=${field.path===reviewField?focus:undefined} tabIndex=${field.path===reviewField?-1:undefined} className=${field.type==="weekdays"?"full":""}>${field.path==="details.equipment"?html`<${Field} label="Aircraft equipment" type="select" options=${equipment} value=${d.equipment||""} onChange=${v=>update(field.path,v)} help="Choose a configuration code from the operating airline. Existing unlinked equipment is retained."/>`:html`<${SchemaScalar} field=${field} value=${getPath(record,field.path)} onChange=${v=>update(field.path,v)} records=${records}/>`}</div>`)}<div className="full notice">Departure time zone: ${originZone||"Not recorded"} · Arrival time zone: ${destinationZone||"Not recorded"}. Duration depends on the operating date and local daylight-saving rules.</div><${Field} label="Duration preview — operating date" type="date" value=${previewDate} min=${d.effectiveDate||undefined} max=${d.discontinueDate||undefined} onChange=${setPreviewDate}/><${Field} label="Calculated elapsed time" value=${duration===null?"Not calculated":Math.floor(duration/60)+"h "+duration%60+"m"} disabled=${true} help="Requires valid local times, both airport time zones, an explicit day offset and an operating date. Ambiguous or nonexistent local times are not guessed."/><${RepeatSchemaEditor} field=${shareField} record=${record} update=${update} records=${records.filter(r=>r.id!==d.airlineId)}/></div>`;
}

const GEOGRAPHY_GROUPS=[
  ["Location","countryCode region nearestAirportId secondaryAirportId latitude longitude timezone currency"],
  ["When to visit","bestTimeToVisit highSeason lowSeason climate"],
  ["Travel profile","tags goodFor signatureReasons"]
];
const INVENTORY_DETAIL_GROUPS={
  COUNTRY:GEOGRAPHY_GROUPS,
  REGION:GEOGRAPHY_GROUPS,
  CITY:GEOGRAPHY_GROUPS,
  STATE:GEOGRAPHY_GROUPS,
  DESTINATION:GEOGRAPHY_GROUPS,
  AREA:GEOGRAPHY_GROUPS,
  AIRPORT:[
    ["Terminals & airlines","terminalsJson"],
    ["Passenger journey","checkinInfo securityInfo arrivalInfo departureInfo transferInfo accessibility"],
    ["Getting there","transportJson transportInfo parkingInfo distanceToCityCenterKm"],
    ["Dining & shopping","foodDrinksJson shopsJson"],
    ["Lounges & hotels","lounges airportHotels"],
    ["Amenities & assistance","amenitiesJson wifi lostFoundJson"],
    ["Routes & reference","destinationsServing"],
    ["Location & contacts","icaoCode city country timezone latitude longitude website contactUrl airportMapUrl summary information"],
    ["Reference data","quickFactsJson runwaysJson sourceUrlsJson"]
  ],
  HOTEL:[
    ["Stay details","address city postalCode checkinTime checkoutTime minimumCheckinAge petsAllowed smokingPolicy"],
    ["Rooms & facilities","rooms boardOptions facilities"],
    ["Property & location","brand propertyType destinationId areaId nearestAirportId latitude longitude distanceToBeach distanceToCenter distanceToAirport transferTimeMinutes"],
    ["Ratings & references","officialStarRating skandiRating guestRating reviewCount providerAccommodationId facts"]
  ],
  TRANSFER:[
    ["Route & airport","direction fromLocation toLocation airportId destinationId areaId timezone"],
    ["Meeting & terminal","meetingPoint meetingPointDescription terminal arrivalHall airportExitNumber waitingArea emergencyPhone"],
    ["Vehicle & luggage","transferType transportMode vehicleType vehicleClass vehicleCapacity luggageCapacity airConditioning wifi toilet"],
    ["Coverage & journey times","distanceKm zoneCode zoneName publishedTimeMin publishedTimeMax sharedTimeMin sharedTimeMax directTimeMin directTimeMax zones"],
    ["Accessibility","accessibleVehicleAvailable accessibleVehicleGuaranteed accessibilityRequestRequired accessibilityNotes"]
  ],
  GUIDED_TOUR:[
    ["Classification","category tourType"],
    ["Meeting & duration","destinationId areaId meetingPoint durationMinutes timezone"],
    ["Participant requirements","difficulty minimumAge maximumAge childPolicy accessibility"],
    ["Customer languages","languages"]
  ],
  ACTIVITY:[
    ["Classification","category subcategory activityType"],
    ["Meeting & duration","destinationId areaId startLocation meetingPoint durationMinutes timezone"],
    ["Pickup","pickupAvailable hotelPickupAvailable"],
    ["Participant requirements","guideType minimumAge maximumAge childPolicy accessibility"],
    ["Customer languages","languages"]
  ],
  PARTNER_TICKET:[
    ["Supplier reference","vendorTicketId category"],
    ["Venue & entry","destinationId areaId meetingLocation ticketType validityType duration timezone"],
    ["Admission requirements","minimumAge maximumAge restrictions accessibility languages"]
  ],
  CAR_RENTAL:[
    ["Stations & location","destinationId airportId pickupLocation dropoffLocation"],
    ["Vehicle classification","vehicleCategory vehicleName vehicleClass acrissCode transmission fuelType"],
    ["Passengers & luggage","seats doors largeBags smallBags airConditioning"],
    ["Driver eligibility","minimumDriverAge maximumDriverAge youngDriverFeeInfo licenseRequirements"],
    ["Rental terms","mileagePolicy fuelPolicy depositPolicy insuranceSummary"]
  ],
  SUPPLIER:[
    ["Company & contacts","supplierType legalName tradingName registrationNumber taxId registeredAddress country contactName contactEmail phone website departmentContacts"],
    ["Account & terms","apiProvider integrationMethod accountReference contractStatus contractStart contractEnd noticePeriodDays settlementCurrency paymentTerms commissionModel"]
  ],
  PACKAGE:[
    ["Package classification","packageType"],
    ["Travel period & duration","destinationId areaId startDate endDate numberOfDays numberOfNights"]
  ],
  ANCILLARY:[
    ["Extra definition","extraType description"],
    ["Participant & quantity limits","minimumAge maximumAge maxQuantity"],
    ["Change & refund rules","refundable changeable"]
  ]
};

const GROUND_TRANSPORT_SECTION_GROUPS={
 PACKAGE:{commercial:[["Reference currency & basis","currency priceBasis"],["Reference cost, price & deposit","supplierCost publicPrice depositAmount"]],operations:[["Booking instructions & cutoff","bookingFlow bookingCutoffHours"],["Conditions & internal notes","cancellationRule internalNotes"]]},
 ANCILLARY:{commercial:[["Reference currency & basis","currency priceBasis"],["Reference cost & price","supplierCost publicPrice"]],operations:[["Cutoff & conditions","bookingCutoffHours cancellationRule"],["Internal notes","internalNotes"]]},
 GUIDED_TOUR:{commercial:[["Settlement & rate basis","currency priceBasis"],["Reference passenger fares","supplierCost publicPrice adultPrice childPrice infantPrice privatePrice"]],operations:[["Guide briefing","guideRequired languagesRequired guideBriefing"],["Itinerary","itinerary"],["Pickup points","pickups"],["Participant limits & cutoff","requestOnly minimum maximum bookingCutoffHours"],["Conditions & internal notes","cancellationRule amendmentPolicy internalNotes"]]},
 ACTIVITY:{commercial:[["Settlement & rate basis","currency priceBasis"],["Reference fares","supplierCost publicPrice adultPrice childPrice"]],operations:[["Pickup points","pickups"],["Participant limits & cutoff","requestOnly minimum maximum bookingCutoffHours"],["Conditions & internal notes","cancellationPolicy notes"]]},
 PARTNER_TICKET:{commercial:[["Settlement & rate basis","currency priceBasis"],["Reference fares","supplierCost publicPrice adultPrice childPrice"]],operations:[["Ticket delivery & cutoff","deliveryMethod bookingCutoffHours"],["Conditions & internal notes","cancellationPolicy notes"]]},
 TRANSFER:{
  commercial:[["Settlement & price basis","currency priceBasis"],["One-way fares","internalCostOneWay oneWayPublicPrice"],["Roundtrip fares","internalCostRoundtrip roundtripPublicPrice"],["Passenger prices & extras","childPrice infantPrice childSeatFee extraBagFee sportsEquipmentFee"],["Legacy / other price basis","supplierCost publicPrice"]],
  operations:[["Flight handling","flightNumberRequired flightTrackingEnabled delayProtection maximumDelayWaitMinutes meetAndGreet"],["Pickup & return","oneWayAvailable roundtripAvailable hotelPickupType pickupTimeBasis returnPickupMethod reconfirmationRequired previousDayNotification smsEnabled appNotificationEnabled airportArrivalBufferMinutes minimumHotelStops maximumHotelStops pickupLocationInstructions afterBaggageInstructions"],["Service conditions","noShowRule lostBaggageDelayGuidance cancellationPolicy amendmentPolicy internalNotes"]]
 },
 CAR_RENTAL:{commercial:[["Reference pricing only","currency priceBasis supplierCost publicPrice"]],operations:[["Reference conditions","bookingCutoffHours cancellationRule internalNotes"]]}
};
function transferPricePair(record){
 const basis=record.commercial?.priceBasis||"";
 if(["PER_PERSON_ONE_WAY","PER_VEHICLE_ONE_WAY"].includes(basis))return [["internalCostOneWay","supplierCost"],["oneWayPublicPrice","publicPrice"]];
 if(["PER_PERSON_ROUNDTRIP","PER_VEHICLE_ROUNDTRIP"].includes(basis))return [["internalCostRoundtrip","supplierCost"],["roundtripPublicPrice","publicPrice"]];
 return [];
}
function TransferPriceProjectionNotice({record,update}){
 const c=record.commercial||{},pairs=transferPricePair(record);
 const conflicts=pairs.filter(([key,alias])=>c[key]!=null&&c[alias]!=null&&Number(c[key])!==Number(c[alias]));
 return html`<div className="notice">Master fares are reference prices, not live availability. The selected price basis controls the existing customer-price compatibility fields. The current ALTEA dated sale path supports verified inbound per-person one-way services only.</div>
 ${conflicts.length?html`<div className="notice warn">Existing fare projections disagree: ${conflicts.map(([key,alias])=>key+" ("+c[key]+") / "+alias+" ("+c[alias]+")").join("; ")}. No values are silently overwritten. <button type="button" className="btn small" onClick=${()=>{if(confirm("Use the selected fare as the existing public/cost projection?"))for(const [key,alias] of conflicts)update("commercial."+alias,c[key])}}>Reconcile to selected fare</button></div>`:null}`;
}
function PackageLegacyConflicts({record,update}){
 const d=record.details||{},o=record.operations||{};
 const aliases=record.entityType==="PACKAGE"?[["bookingFlow","operations.bookingFlow",o.bookingFlow]]:record.entityType==="ANCILLARY"?[["ancillaryType","details.extraType",d.extraType],["maximumQuantity","details.maxQuantity",d.maxQuantity]]:[];
 const conflicts=aliases.filter(([key,,value])=>d[key]!==undefined&&value!==undefined&&JSON.stringify(d[key])!==JSON.stringify(value));
 if(!conflicts.length)return null;
 return html`<div className="smartgroup full"><div className="sectiontitle">Legacy field reconciliation</div><small>Both stored values remain until explicitly reconciled.</small>${conflicts.map(([key,path,value])=>html`<details className="smartobject"><summary>${prettyKey(key)}</summary><div className="formgrid"><${Field} label="Legacy value" value=${JSON.stringify(d[key])} disabled=${true}/><${Field} label="Current canonical value" value=${JSON.stringify(value)} disabled=${true}/></div><button type="button" className="btn small" onClick=${()=>{if(confirm("Keep the canonical value and discard this legacy alias?"))update("details."+key,undefined)}}>Keep canonical value</button><button type="button" className="btn small" onClick=${()=>{if(confirm("Replace the canonical value with the stored legacy value?")){update(path,d[key]);update("details."+key,undefined)}}}>Adopt legacy value</button></details>`)}</div>`;
}
function ExperienceLegacyConflicts({record,update}){
 const d=record.details||{},o=record.operations||{};
 const conflicts=["guideRequired","languagesRequired","guideBriefing","itinerary","pickups","pickupPoints"].flatMap(key=>{
   const target=key==="pickupPoints"?"pickups":key;
   return d[key]!==undefined&&o[target]!==undefined&&JSON.stringify(d[key])!==JSON.stringify(o[target])?[{key,target}]:[];
 });
 if(!conflicts.length)return null;
 return html`<div className="smartgroup full"><div className="sectiontitle">Legacy field reconciliation</div><small>Both stored values are preserved until you select the authoritative operating value.</small>${conflicts.map(({key,target})=>html`<details className="smartobject"><summary>${prettyKey(target)} · conflicting legacy ${key}</summary><div className="formgrid"><${Field} label="Existing legacy value" type="textarea" value=${JSON.stringify(d[key],null,2)} disabled=${true}/><${Field} label="Canonical operating value" type="textarea" value=${JSON.stringify(o[target],null,2)} disabled=${true}/></div><button type="button" className="btn small" onClick=${()=>{if(confirm("Keep the canonical operating value and discard this legacy alias?"))update("details."+key,undefined)}}>Keep operating value</button><button type="button" className="btn small" onClick=${()=>{if(confirm("Replace the operating value with the saved legacy value?")){update("operations."+target,d[key]);update("details."+key,undefined)}}}>Adopt legacy value</button></details>`)}</div>`;
}
function TiqetsExperiencePanel({record}){
 const providerId=record.sourceReference||"",snapshot=record.payload?.tiqets,product=snapshot?.normalized||{};
 const [from,setFrom]=useState(""),[to,setTo]=useState(""),[currency,setCurrency]=useState("EUR");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[affiliate,setAffiliate]=useState(null),[availability,setAvailability]=useState(null);
 async function check(kind){if(busy||!providerId)return;setBusy(true);setError("");if(kind==="affiliate")setAffiliate(null);else setAvailability(null);
 try{if(kind==="affiliate"){const result=await request("INVENTORY_TIQETS_AFFILIATE",{providerId});if(result?.ok!==true||String(result.productId)!==String(providerId))throw new Error("Supplier response could not be verified.");setAffiliate(result)}
 else{if(!from||!to||from>to)throw new Error("Choose a valid visit-date range.");const result=await request("INVENTORY_TIQETS_AVAILABILITY",{providerId,startDate:from,endDate:to,currency});if(result?.ok!==true||String(result.productId)!==String(providerId)||result.startDate!==from||result.endDate!==to)throw new Error("Supplier response could not be verified.");setAvailability(result)}}catch(e){setError(e.message)}finally{setBusy(false)}}
 return html`<section className="smartgroup full"><div className="paneltitle">Tiqets · supplier-owned product</div><div className="notice">Affiliate distribution only. No native SKANDI booking, local rates, schedule generation or stock release. Refresh the supplier snapshot through Supplier & Distribution; editorial content remains separate.</div>
 <div className="formgrid three"><${Field} label="Supplier product ID" value=${providerId} disabled=${true}/><${Field} label="Snapshot retrieved" value=${snapshot?.fetchedAt||"Not recorded"} disabled=${true}/><${Field} label="Snapshot sale status" value=${product.saleStatus||"Not supplied"} disabled=${true}/></div>
 <button type="button" className="btn" disabled=${busy||!providerId} onClick=${()=>check("affiliate")}>Verify affiliate checkout</button>
 ${affiliate?html`<div className="notice">Affiliate link: ${affiliate.affiliateReady?"Verified":"Not verified / unavailable"} · Supplier sale status: ${affiliate.saleStatus||"Not supplied"} · Native booking disabled.</div>`:null}
 <div className="formgrid three"><${Field} label="Visit from" type="date" value=${from} onChange=${v=>{setFrom(v);setAvailability(null)}} disabled=${busy}/><${Field} label="Visit through" type="date" value=${to} onChange=${v=>{setTo(v);setAvailability(null)}} disabled=${busy}/><${Field} label="Currency" type="select" options=${ENUM.currency} value=${currency} onChange=${v=>{setCurrency(v);setAvailability(null)}} disabled=${busy}/></div>
 <button type="button" className="btn" disabled=${busy||!providerId||!from||!to} onClick=${()=>check("availability")}>Check supplier availability</button>
 ${availability?html`<div className="notice">Supplier sales enabled: ${availability.salesEnabled===true?"Yes":availability.salesEnabled===false?"No":"Not supplied"} · ${availability.availabilityVerified?"Availability response verified":"Availability could not be verified"}. Checked ${availability.checkedAt||"time not supplied"}.</div>${availability.availabilityVerified&&Array.isArray(availability.dates)&&availability.dates.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Visit date</th><th>Availability</th><th>Supplier price</th><th>Time slots</th></tr></thead><tbody>${availability.dates.map(row=>html`<tr><td>${row.date}</td><td>${row.availability??"Not supplied"}</td><td>${row.price==null?"Not supplied":row.price+" "+(row.currency||"")}</td><td>${row.timeslots?.length??0}</td></tr>`)}</tbody></table></div>`:null}`:null}
 ${error?html`<div role="alert" className="notice bad">${error}</div>`:null}
 </section>`;
}
function TransferPriceField({field,record,update,records}){
 const c=record.commercial||{},key=field.path.split(".").at(-1),pair=transferPricePair(record).find(([k])=>k===key);
 if(!pair)return html`<${SchemaScalar} field=${field} value=${getPath(record,field.path)} onChange=${v=>update(field.path,v)} records=${records}/>`;
 return html`<${Field} label=${field.label} type="number" min=${0} value=${c[key]??c[pair[1]]??""} onChange=${v=>{update(field.path,v);update("commercial."+pair[1],v)}} help="Updates the matching compatibility price for the selected basis. Other direction fares remain separate."/>`;
}
function groupedInventoryFields(type,section,fields,record){
  const definitions=section==="details"?(type==="SUPPLIER"?[...(isDistributionProvider(record)?DISTRIBUTION_PROVIDER_GROUPS:INVENTORY_DETAIL_GROUPS[type]||[]),["Compliance & assistance","supplierCompliance emergencyAssistance"],["Service agreement","contractReference contractOwner accommodationAgreement releasePeriodDays rateAgreementNotes transportOperatorType operatingLicenseReference driverRequirements rentalAgreementTerms rentalStationSupport ticketingArrangement airlineSettlementArrangement airlineOperationalAssistance guideRequirements capacityAgreement admissionTerms voucherSupport destinationCoverageNotes localRepresentativeSupport insuranceAgreementNotes cruiseAgreementNotes railAgreementNotes"]]:INVENTORY_DETAIL_GROUPS[type]||[]):GROUND_TRANSPORT_SECTION_GROUPS[type]?.[section]||[];
  const remaining=new Map(fields.map(field=>[field.path.split(".").at(-1),field]));
  const groups=definitions.flatMap(([title,paths])=>{
    const members=paths.split(" ").flatMap(path=>{
      const field=remaining.get(path);
      remaining.delete(path);
      return field?[field]:[];
    });
    return members.length?[{title,fields:members}]:[];
  });
  if(remaining.size)groups.push({title:groups.length?"Additional details":section==="commercial"?"Pricing":section==="operations"?"Operating rules":"Details",fields:[...remaining.values()]});
  return groups;
}
function packageDurationPreview(start,end){
  if(!start||!end||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end))return null;
  const a=Date.parse(start+"T00:00:00Z"),b=Date.parse(end+"T00:00:00Z");
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||new Date(a).toISOString().slice(0,10)!==start||new Date(b).toISOString().slice(0,10)!==end)return null;
  const nights=(b-a)/86400000;
  return {numberOfDays:nights+1,numberOfNights:nights};
}
function TransferCoverageInspector({record,records,openRelated}){
  const [airportId,setAirportId]=useState(record.entityType==="AIRPORT"?record.id:record.details?.nearestAirportId||"");
  const [report,setReport]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
  const guard=useRef(false);
  const airports=(records||[]).filter(r=>r.entityType==="AIRPORT"&&r.active!==false);
  async function run(){
    if(guard.current)return;
    guard.current=true;setLoading(true);setError("");setReport(null);
    try{const result=await request("INVENTORY_V9_TRANSFER_COVERAGE",{id:record.id,entityType:record.entityType,airportId});if(result?.ok!==true)throw new Error("Transfer coverage could not be confirmed.");setReport(result)}
    catch(e){setError(e.message)}finally{guard.current=false;setLoading(false)}
  }
  return html`<section className="smartgroup full"><div className="paneltitle">SKANDI Transfer coverage</div><small>Saved inventory only. Airport and hotel geography must both match. Pickup details remain owned by the transfer; this does not check a flight, dated seats, price or booking availability.</small>
    ${record.entityType==="HOTEL"?html`<${Field} label="Arrival airport to inspect" type="select" options=${airports.map(a=>({value:a.id,label:a.code+" · "+a.name}))} value=${airportId} disabled=${loading} onChange=${v=>{setAirportId(v);setReport(null)}}/>`:null}
    <button className="btn small" disabled=${loading||!record.id||!airportId} onClick=${run}>${loading?"Checking…":"Check saved transfer coverage"}</button>
    ${error?html`<div className="notice bad" role="alert">${error}</div>`:null}
    ${report?html`<div><small>${report.airport?.code||""} ${report.reason||""}${report.truncated?" · Results limited; more records may exist.":""}</small>
      <div className="tablewrap"><table className="table"><thead><tr><th>Service</th><th>Pickup</th><th>Readiness</th></tr></thead><tbody>${(report.items||[]).map(row=>html`<tr><td>${row.name} · ${row.code}<small className="sub">${row.source==="SKANDI"?"SKANDI source":row.source||"Source not specified"}</small>${openRelated?html`<button className="btn small" onClick=${()=>{if(confirm("Open transfer? Unsaved edits will be discarded."))openRelated(row)}}>Open transfer</button>`:null}</td><td>${row.meetingPoint||"Not confirmed"}</td><td>${row.reasons.join("; ")||"Configuration matches — dated inventory not checked"}</td></tr>`)}</tbody></table></div></div>`:null}
  </section>`;
}
function TransferTerminalEditor({record,update}){
  const airportId=record.details?.airportId||"",link=record.details?.terminalReference;
  const [state,setState]=useState({airportId:"",rows:[],error:"",loading:false});
  useEffect(()=>{
    let active=true;
    if(!airportId){setState({airportId:"",rows:[],error:"",loading:false});return()=>{active=false}}
    setState({airportId,rows:[],error:"",loading:true});
    request("INVENTORY_V9_GET_RECORD",{id:airportId,entityType:"AIRPORT"}).then(response=>{
      if(!active)return;
      if(!response?.record||response.record.entityType!=="AIRPORT")throw new Error("Airport record not returned.");
      const source=parseStructuredInput(response.record.details?.terminalsJson);
      const rows=(Array.isArray(source)?source:[]).map(parseStructuredInput).filter(row=>row&&typeof row==="object"&&typeof row.terminal==="string"&&row.terminal.trim()).map(row=>({...row,terminal:row.terminal.trim()}));
      setState({airportId,rows:rows.filter(row=>rows.filter(x=>x.terminal===row.terminal).length===1),error:"",loading:false});
    }).catch(error=>{if(active)setState({airportId,rows:[],error:employeeErrorMessage(error.message),loading:false})});
    return()=>{active=false};
  },[airportId]);
  const rows=state.airportId===airportId?state.rows:[];
  const validLink=link?.airportId===airportId;
  const current=validLink?link.terminalCode||"":"";
  const choose=code=>{const terminal=rows.find(row=>row.terminal===code);update("details.terminalReference",terminal?{airportId,terminalCode:code}:null);if(terminal)update("details.terminal",code)};
  return html`<div className="smartgroup full"><div className="sectiontitle">Airport terminal</div>
  ${state.loading?html`<small>Loading airport terminal records…</small>`:state.error?html`<small>Airport terminals could not be loaded: ${state.error}</small>`:null}
  ${link&&!validLink?html`<div className="notice warn">The previously linked terminal belongs to a different airport. Select the correct terminal or clear the link.</div><button type="button" className="btn small" onClick=${()=>update("details.terminalReference",null)}>Clear previous link</button>`:null}
  <${Field} label="Linked terminal" type="select" options=${optionList([{value:"",label:"Manual / no linked terminal"},...rows.map(row=>({value:row.terminal,label:[row.terminal,row.name].filter(Boolean).join(" · ")}))],current)} value=${current} disabled=${!airportId||state.loading} onChange=${choose}/>
  <${Field} label="Terminal display name" value=${record.details?.terminal||""} disabled=${!!link&&validLink} onChange=${v=>update("details.terminal",v)} help="A linked terminal supplies the existing display field. Transfer-specific arrival and meeting instructions stay separate."/>
  ${rows.find(row=>row.terminal===current)?.meetingPoint?html`<small>Airport meeting point: ${rows.find(row=>row.terminal===current).meetingPoint}</small>`:null}
  </div>`;
}
function useInventoryReviewFocus(key){
  const target=useRef(null);
  useEffect(()=>{
    if(!key)return;
    const handle=requestAnimationFrame(()=>{
      target.current?.focus({preventScroll:true});
      target.current?.scrollIntoView({block:"nearest"});
    });
    return ()=>cancelAnimationFrame(handle);
  },[key]);
  return target;
}
function AirportTerminalAirlinesEditor({record,update,records,reviewTerminal,terminalCode}){
  const focus=useInventoryReviewFocus(reviewTerminal===undefined?null:"terminal:"+reviewTerminal);
  const rows=savedGuideRows(record.details?.terminalsJson).map(parseStructuredInput).filter(row=>row&&typeof row==="object"&&!Array.isArray(row)&&typeof row.terminal==="string"&&row.terminal.trim()).map(row=>({...row,terminal:row.terminal.trim()}));
  const terminals=rows.filter(row=>rows.filter(other=>other.terminal===row.terminal).length===1);
  const selectedTerminals=terminals.filter(row=>row.terminal===terminalCode);
  const assignments=Array.isArray(record.details?.terminalAirlineAssignments)?record.details.terminalAirlineAssignments:[];
  const carriers=(records||[]).filter(row=>row.entityType==="AIRLINE");
  const byId=new Map(carriers.map(row=>[row.id,row]));
  const [query,setQuery]=useState("");
  const matches=carriers.filter(row=>row.active!==false&&[row.name,row.code].some(v=>text(v).toLowerCase().includes(query.trim().toLowerCase()))).sort((a,b)=>text(a.name).localeCompare(text(b.name))||text(a.code).localeCompare(text(b.code)));
  const write=next=>update("details.terminalAirlineAssignments",next);
  const setAirlines=(terminalCode,ids)=>write([...assignments.filter(row=>row?.terminalCode!==terminalCode),...(ids.length?[{terminalCode,airlineIds:ids}]:[])]);
  const orphaned=assignments.map((row,index)=>({row,index})).filter(({row})=>!terminals.some(t=>t.terminal===row?.terminalCode));
  return html`<div className="smartgroup full"><div className="paneltitle"><span>Airlines operating per terminal</span></div>
    <div className="notice">Select operating carriers from Airline Inventory, not marketing codeshares. An airline may operate from more than one terminal. Only published customer-visible airlines appear in Travel Info. Confirm terminal assignments against the airport or airline before saving.</div>
    ${selectedTerminals.length?html`<${Field} label="Filter airlines by name or IATA code" value=${query} onChange=${setQuery} placeholder="Search airlines…"/>`:html`<div className="smartempty">Enter a unique terminal identifier to assign operating airlines.</div>`}
    ${selectedTerminals.map(terminal=>{
      const links=assignments.filter(row=>row?.terminalCode===terminal.terminal);
      const recorded=links.flatMap(row=>Array.isArray(row.airlineIds)?row.airlineIds:[]);
      const ids=[...new Set(recorded)];
      const duplicates=links.length>1||recorded.length>ids.length;
      const selected=reviewTerminal===terminal.terminal;
      return html`<div key=${terminal.terminal} ref=${selected?focus:undefined} tabIndex=${selected?-1:undefined} className=${"ic-record-relationships"+(selected?" ic-field-focus":"")}>
        ${duplicates?html`<div className="notice warn">This terminal has duplicate assignments. <button type="button" className="btn small" onClick=${()=>setAirlines(terminal.terminal,ids)}>Consolidate assignments</button></div>`:null}
        <${Field} label="Add operating airline" type="select" value="" options=${matches.filter(row=>!ids.includes(row.id)).map(row=>({value:row.id,label:[row.code,row.name].filter(Boolean).join(" · ")}))} onChange=${id=>{if(id&&!ids.includes(id))setAirlines(terminal.terminal,[...ids,id])}} disabled=${duplicates||!matches.some(row=>!ids.includes(row.id))}/>
        ${ids.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>IATA</th><th>Airline</th><th>Customer visibility</th><th></th></tr></thead><tbody>${ids.map(id=>{
          const airline=byId.get(id),visible=airline?.active!==false&&airline?.status==="PUBLISHED"&&airline?.customerVisible===true;
          return html`<tr key=${id}><td>${airline?.code||"—"}</td><td>${airline?.name||"Unavailable airline reference"}</td><td>${visible?"Published":"Not publicly visible"}</td><td><button type="button" className="btn small danger" aria-label=${"Remove "+(airline?.name||"airline")+" from "+terminal.terminal} disabled=${duplicates} onClick=${()=>setAirlines(terminal.terminal,ids.filter(item=>item!==id))}>Remove</button></td></tr>`;
        })}</tbody></table></div>`:html`<small>No airlines assigned to this terminal.</small>`}</div>`;
    })}
    ${orphaned.map(({row,index})=>{const code=text(row?.terminalCode),selected=reviewTerminal===code&&orphaned.find(item=>text(item.row?.terminalCode)===code)?.index===index;return html`<div key=${index} ref=${selected?focus:undefined} tabIndex=${selected?-1:undefined} className="notice warn">${code?"Terminal "+code+" is missing or ambiguous.":"An assignment is missing its terminal identifier."} <button type="button" className="btn small danger" onClick=${()=>write(assignments.filter((_row,i)=>i!==index))}>Clear links</button></div>`})}
  </div>`;
}

const AIRPORT_GUIDE_ROW_FIELDS = {
  "details.terminalsJson":"terminal", "details.foodDrinksJson":"venue", "details.lounges":"lounge", "details.airportHotels":"hotel","details.shopsJson":"shop","details.amenitiesJson":"amenity"
};
const AIRPORT_SERVICE_ROW_FIELDS = ["foodDrinksJson","lounges","airportHotels","shopsJson","amenitiesJson"];

function savedGuideRows(value){
  const parsed=parseStructuredInput(value);
  return Array.isArray(parsed)?parsed:parsed==null||parsed===""?[]:[parsed];
}
function guideRow(value,field){
  const parsed=parseStructuredInput(value);
  if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))return parsed;
  return {[field]:parsed};
}
function airportTerminalOptions(details){
  const entries=savedGuideRows(details?.terminalsJson).map(value=>guideRow(value,"description"));
  return entries.filter(row=>text(row.terminal).trim()&&entries.filter(item=>text(item.terminal).trim()===text(row.terminal).trim()).length===1)
    .map(row=>({value:text(row.terminal).trim(),label:[...new Set([text(row.terminal).trim(),text(row.name).trim()].filter(Boolean))].join(" · ")}));
}
function airportTerminalInUse(details,code){
  if(!code)return false;
  return (Array.isArray(details.terminalAirlineAssignments)&&details.terminalAirlineAssignments.some(row=>row?.terminalCode===code))||
    AIRPORT_SERVICE_ROW_FIELDS.some(key=>savedGuideRows(details[key]).some(value=>text(guideRow(value,"description").terminal).trim()===code));
}
function AirportServiceHours({row,onChange,onSchedule}){
 const schedule=row.hoursSchedule;const weekly=Array.isArray(schedule?.weekly)?schedule.weekly:[],exceptions=Array.isArray(schedule?.exceptions)?schedule.exceptions:[];
 const set=(key,rows)=>onSchedule({...schedule,[key]:rows});
 const render=(key,rows)=>html`<div className="smartgroup full"><div className="paneltitle"><span>${key==="weekly"?"Weekly opening hours":"Date exceptions"}</span><button type="button" className="btn small" onClick=${()=>set(key,[...rows,{...(key==="weekly"?{days:[]}:{date:""}),status:"OPEN",opens:"",closes:""}])}>Add ${key==="weekly"?"days":"exception"}</button></div>${rows.map((period,index)=>{const change=(field,value)=>set(key,rows.map((r,i)=>i===index?{...r,[field]:value}:r));return html`<div className="smartobject" key=${index}><div className="formgrid two">${key==="weekly"?html`<${SchemaScalar} field=${{label:"Days",path:"days",type:"weekdays"}} value=${period.days} onChange=${v=>change("days",v)}/>`:html`<${Field} label="Date" type="date" value=${period.date||""} onChange=${v=>change("date",v)}/>`}<${Field} label="Opening status" type="select" options=${["OPEN","CLOSED","24_HOURS"]} value=${period.status||"OPEN"} onChange=${v=>change("status",v)}/>${period.status==="OPEN"?html`<${Field} label="Opens (airport local time)" type="time" value=${period.opens||""} onChange=${v=>change("opens",v)}/><${Field} label="Closes (airport local time)" type="time" value=${period.closes||""} onChange=${v=>change("closes",v)}/>`:null}</div><button type="button" className="btn small danger" onClick=${()=>set(key,rows.filter((r,i)=>i!==index))}>Remove</button></div>`})}</div>`;
 return html`<div className="smartgroup full"><div className="paneltitle"><span>Opening hours</span></div><${Field} label="Hours source" type="select" options=${[{value:"NARRATIVE",label:"Existing / narrative hours"},{value:"WEEKLY",label:"Structured local schedule"}]} value=${schedule?"WEEKLY":"NARRATIVE"} onChange=${v=>onSchedule(v==="WEEKLY"?{weekly:[],exceptions:[]}:null)}/>${schedule?html`${render("weekly",weekly)}${render("exceptions",exceptions)}<small>One entry per weekday. Closing before opening means the next day. Dates are exceptions in airport local time.</small>`:html`<${Field} label="Opening hours" value=${row.openingHours||""} onChange=${onChange}/>`}</div>`;
}
function AirportGuideRows({field,record,update,records,reviewTerminal}){
  const details=record.details||{};
  const terminals=field.path==="details.terminalsJson";
  const name=field.label;
  const single=AIRPORT_GUIDE_ROW_FIELDS[field.path];
  const rows=savedGuideRows(getPath(record,field.path));
  const currentRows=rows.map(value=>guideRow(value,"description"));
  const [selected,setSelected]=useState(0);
  const index=Math.min(selected,Math.max(0,rows.length-1));
  const row=currentRows[index]||{};
  const terminalCode=text(row.terminal).trim();
  const linked=terminals&&airportTerminalInUse(details,terminalCode);
  const terminalOptions=airportTerminalOptions(details);
  useEffect(()=>{
    if(!terminals||reviewTerminal===undefined)return;
    const match=currentRows.findIndex(item=>text(item.terminal).trim()===reviewTerminal);
    if(match>=0)setSelected(match);
  },[terminals,reviewTerminal]);
  const change=(path,value)=>update(field.path,rows.map((item,i)=>i===index?{...row,[path]:value}:item));
  const add=()=>{setSelected(rows.length);update(field.path,[...rows,{}])};
  return html`<section className="smartgroup full ic-record-workspace">
    <div className="paneltitle"><span>${name}</span><button type="button" className="btn small primary" onClick=${add}>Add ${single}</button></div>
    ${rows.length?html`<${Field} label=${"Select "+single} type="select" value=${String(index)}
      options=${currentRows.map((item,i)=>({value:String(i),label:[item.terminal,item.name].filter(Boolean).join(" · ")||`${single} ${i+1}`}))}
      onChange=${value=>setSelected(Number(value))}/>`:html`<p className="sub">No ${name.toLowerCase()} recorded.</p>`}
    ${rows.length?html`<div className="smartobject">
      <div className="formgrid two">
        ${field.fields.map(input=>{
          if(!terminals&&input.path==="openingHours")return html`<${AirportServiceHours} key="openingHours" row=${row} onChange=${value=>change("openingHours",value)} onSchedule=${value=>change("hoursSchedule",value)}/>`;
          if(field.path==="details.airportHotels"&&input.path==="name"&&row.propertyId)return html`<${Field} key="name" label="Property name (linked)" value=${records.find(item=>item.id===row.propertyId)?.name||row.name||""} disabled=${true}/>`;
          if(terminals&&input.path==="terminal")return html`<${Field} key=${input.path} label=${input.label} value=${row.terminal||""}
            disabled=${linked} help=${linked?"Move the linked airlines and services before changing this identifier.":undefined} onChange=${value=>change("terminal",value)}/>`;
          const control=input.path==="terminal"?{...input,options:terminalOptions}:input;
          return html`<${SchemaScalar} key=${input.path} field=${control} value=${row[input.path]} onChange=${value=>change(input.path,value)} records=${records}/>`;
        })}
      </div>
      <button type="button" className="btn small danger" disabled=${linked} onClick=${()=>update(field.path,rows.filter((item,i)=>i!==index))}>Remove ${single}</button>
    </div>`:null}
    ${terminals?html`<${AirportTerminalAirlinesEditor} record=${record} update=${update} records=${records}
      terminalCode=${terminalCode} reviewTerminal=${reviewTerminal}/>`:null}
  </section>`;
}
const INVENTORY_FIELD_CONDITIONS={
  "details.hotelPickupAvailable":record=>record.details?.pickupAvailable===true,
  "operations.languagesRequired":record=>record.operations?.guideRequired===true,
  "operations.guideBriefing":record=>record.operations?.guideRequired===true,
  "operations.pickups":record=>record.entityType!=="ACTIVITY"||record.details?.pickupAvailable===true,
  "details.arrivalHall":record=>Boolean(record.details?.airportId),
  "details.waitingArea":record=>Boolean(record.details?.airportId),
  "details.sharedTimeMin":record=>String(record.details?.transferType||"").startsWith("SHARED"),
  "details.sharedTimeMax":record=>String(record.details?.transferType||"").startsWith("SHARED"),
  "details.directTimeMin":record=>!String(record.details?.transferType||"").startsWith("SHARED"),
  "details.directTimeMax":record=>!String(record.details?.transferType||"").startsWith("SHARED"),
  "operations.airportArrivalBufferMinutes":record=>["OUTBOUND","ROUNDTRIP","DEPARTURE"].includes(record.details?.direction),
  "details.airportExitNumber":record=>Boolean(record.details?.airportId),
  "details.accessibleVehicleGuaranteed":record=>record.details?.accessibleVehicleAvailable===true,
  "details.accessibilityRequestRequired":record=>record.details?.accessibleVehicleAvailable===true,
  "details.accessibilityNotes":record=>record.details?.accessibleVehicleAvailable===true,
  "operations.maximumDelayWaitMinutes":record=>record.operations?.delayProtection===true,
  "operations.returnPickupMethod":record=>record.operations?.roundtripAvailable===true||record.details?.direction==="ROUNDTRIP"
};
function showInventoryField(record,path,reviewField){
  const value=getPath(record,path);
  if(record.entityType==="SUPPLIER"&&["details.contactName","details.contactEmail","details.phone"].includes(path)&&Array.isArray(record.details?.departmentContacts)&&record.details.departmentContacts.length&&path!==reviewField&&!value)return false;
  if(isDistributionProvider(record)&&["details.apiEnvironment","details.apiAccessLevel","details.documentationUrl"].includes(path)&&path!==reviewField&&record.details?.apiProvider!==true&&record.details?.integrationMethod!=="API"&&!value)return false;
  if(isDistributionProvider(record)&&path==="details.partnerSitebrand"&&path!==reviewField&&record.details?.distributionMode!=="AFFILIATE_REDIRECT"&&!value)return false;
  const condition=INVENTORY_FIELD_CONDITIONS[path];
  return !condition||path===reviewField||condition(record)||(value!==undefined&&value!==null&&value!==""&&value!==false);
}
function ExplicitSchemaEditor({type,section,record,update,records,reviewField,reviewTerminal}){
  const priceReview=type==="TRANSFER"&&section==="commercial"?transferPricePair(record).find(([,alias])=>"commercial."+alias===reviewField):null;
  const focusField=priceReview?"commercial."+priceReview[0]:type==="AIRPORT"&&reviewField==="details.terminalAirlineAssignments"?"details.terminalsJson":reviewField;
  const baseFields=schemaFields(type,section);
  const hiddenProjection=type==="TRANSFER"&&section==="commercial"?transferPricePair(record).map(([,alias])=>"commercial."+alias):[];
  const fields=(type==="SUPPLIER"&&section==="details"?supplierFieldSet(record,baseFields):baseFields).filter(field=>!hiddenProjection.includes(field.path)&&!["details.countryId","details.regionId","details.destinationId","details.areaId"].includes(field.path)&&!(type==="COUNTRY"&&field.path==="details.countryCode")&&showInventoryField(record,field.path,focusField));
  if(section==="details"&&type!=="COUNTRY"&&!fields.some(field=>field.path==="details.website"))fields.push(SF("Official website","details.website","url"));
  const groups=groupedInventoryFields(type,section,fields.map(field=>record.source==="TIQETS"&&(field.path==="details.vendorTicketId"||section==="commercial")?{...field,readOnly:true,help:"Supplier-owned reference. Live offers are checked with Tiqets."}:field),record);
  const duration=type==="PACKAGE"&&section==="details"?packageDurationPreview(record.details?.startDate,record.details?.endDate):null;
  const reviewTopic=groups.find(group=>group.fields.some(field=>field.path===focusField))?.title;
  const [selected,setSelected]=useState(reviewTopic||"");
  useEffect(()=>{if(reviewTopic)setSelected(reviewTopic)},[reviewTopic]);
  const focus=useInventoryReviewFocus(reviewTerminal===undefined?focusField:null);
  const active=groups.find(group=>group.title===selected)||groups[0];
  if(!active)return html`<p className="smartempty">No standard fields for this record type.</p>`;
  return html`<div className="ic-editor-topic">
    ${["PACKAGE","ANCILLARY"].includes(type)?html`<div className="notice">${section==="details"?"Product definition. Configure component or eligibility links in the dedicated record section.":section==="commercial"?"Reference amounts and proposals only. Confirmed supplier quotes, currencies, deposits and final prices remain with the existing booking and payment services.":"Planning instructions only. Saving these fields does not activate commercial terms, eligibility or service fulfillment."}</div>`:null}
    ${type==="TRANSFER"&&section==="commercial"?html`<${TransferPriceProjectionNotice} record=${record} update=${update}/>`:null}
    ${type==="TRANSFER"&&section==="details"?html`<div className="notice">Service definition only. Use Related inventory for the vehicle model, supplier and eligible destination; actual vehicle assignment, driver/Host roster and hotel-stop sequence belong to ALTEA operations.</div>`:null}
    ${["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(type)&&section==="commercial"?html`<div className="notice">Reference fares are not live offers. Dated local sales currently require a single confirmed per-person price; market or age-specific fare rules are proposals only.</div>`:null}
    ${type==="CAR_RENTAL"?html`<div className="notice">Rental reference information only. Live vehicle class, availability, rate, deposit, protections and final conditions come from the selected Duffel Cars quote. Inventory Control does not reserve a rental vehicle or release local car stock.</div>`:null}
    ${groups.length>1?html`<${React.Fragment}><div className="ic-phone-section"><label>Information topic
      <select className="select" value=${active.title} onChange=${event=>setSelected(event.target.value)}>
        ${groups.map(group=>html`<option key=${group.title} value=${group.title}>${group.title}</option>`)}
      </select></label></div><div className="tabs ic-topic-tabs" role="group" aria-label="Information topics">
      ${groups.map(group=>html`<button key=${group.title} type="button" className=${`tab ${group===active?"active":""}`} aria-pressed=${group===active} onClick=${()=>setSelected(group.title)}>${group.title}</button>`)}
    </div><//>`:null}
    <fieldset className="ic-editor-fieldset"><legend>${active.title}</legend>
      <div className="formgrid three">${active.fields.map(field=>{const editor=GEOGRAPHY.indexOf(type)>0&&["details.currency","details.timezone"].includes(field.path)?html`<${GeographicFactEditor} key=${field.path} record=${record} field=${field} records=${records} update=${update}/>`:type==="AIRPORT"&&Object.hasOwn(AIRPORT_GUIDE_ROW_FIELDS,field.path)
        ?html`<${AirportGuideRows} key=${field.path} field=${field} record=${record} update=${update} records=${records} reviewTerminal=${field.path===focusField?reviewTerminal:undefined}/>`:type==="TRANSFER"&&field.path==="details.terminal"?html`<${TransferTerminalEditor} key=${field.path} record=${record} update=${update}/>`:duration&&["details.numberOfDays","details.numberOfNights"].includes(field.path)?html`<${Field} key=${field.path} label=${field.label} type="number" value=${duration[field.path.split(".").at(-1)]} disabled=${true} help="Calculated from the fixed start and end dates."/>`:field.type==="repeat"
        ?html`<${RepeatSchemaEditor} key=${field.path} field=${field} record=${record} update=${update} records=${records}/>`
        :type==="TRANSFER"&&section==="commercial"?html`<${TransferPriceField} key=${field.path} field=${field} record=${record} update=${update} records=${records}/>`:html`<${SchemaScalar} key=${field.path} field=${field} records=${records} value=${getPath(record,field.path)} onChange=${v=>update(field.path,v)}/>`;const focused=field.path===focusField&&reviewTerminal===undefined;return focused?html`<div key=${field.path} ref=${focused?focus:undefined} tabIndex=${focused?-1:undefined} className=${field.type==="repeat"||field.type==="textarea"||field.path==="details.terminal"?"full":""}>${editor}</div>`:editor})}</div>
    </fieldset>
  </div>`;
}

function CommercialRuleDraftEditor({record,update,records}){
  const path="commercial.ruleDraft",draft=record.commercial?.ruleDraft||{};
  const [topic,setTopic]=useState("prices");
  const marketOptions=["ALL",...INVENTORY_MARKETS.map(m=>m.code)];
  const schemas={
    prices:SR("Proposed price rules",path+".prices",[SF("Rule code","code"),SF("Market","market","select",marketOptions),SF("Currency","currency","select",ENUM.currency),SF("Passenger category","passenger","select",["ALL","ADULT","CHILD","INFANT","PRIVATE_GROUP"]),SF("Price basis","basis","select",ENUM.priceBasis),SF("Supplier cost","supplierCost","number"),SF("Selling price","sellingPrice","number"),SF("Valid from","validFrom","date"),SF("Valid to","validTo","date")]),
    cancellation:SR("Proposed cancellation rules",path+".cancellation",[SF("Terms owner","owner","select",["CUSTOMER","SUPPLIER"]),SF("Event","event","select",["CANCEL","NO_SHOW"]),SF("Minimum hours before service (cancellation only)","minimumHoursBefore","number"),SF("Charge percentage","chargePercent","number")],"Add a zero-hour cancellation tier for each terms owner. Higher notice must not increase the charge. No-show is a separate rule."),
    adjustments:SR("Proposed taxes, commissions and fees",path+".adjustments",[SF("Rule code","code"),SF("Type","kind","select",["TAX","COMMISSION","FEE"]),SF("Market","market","select",marketOptions),SF("Calculation method","method","select",["PERCENT","FIXED"]),SF("Calculation basis","basis","select",["SELLING_PRICE","SUPPLIER_COST","PER_BOOKING","PER_PERSON"]),SF("Amount / percentage","amount","number"),SF("Currency (fixed amount only)","currency","select",ENUM.currency),SF("Valid from","validFrom","date"),SF("Valid to","validTo","date")],"Percentage rules use selling price or supplier cost; fixed amounts use per person or per booking. Finance must approve actual application.")
  };
  const price=record.commercial?.publicPrice,cost=record.commercial?.supplierCost;
  const hasAmounts=price!=null&&price!==""&&cost!=null&&cost!==""&&Number.isFinite(Number(price))&&Number.isFinite(Number(cost));
  const [previewOwner,setPreviewOwner]=useState("CUSTOMER");
  const [previewEvent,setPreviewEvent]=useState("CANCEL");
  const [previewHours,setPreviewHours]=useState(24);
  const [previewAmount,setPreviewAmount]=useState(null);
  const eligible=Array.isArray(draft.cancellation)?draft.cancellation.filter(row=>row&&row.owner===previewOwner&&row.event===previewEvent&&(previewEvent==="NO_SHOW"||(typeof row.minimumHoursBefore==="number"&&previewHours!=null&&row.minimumHoursBefore<=previewHours))&&typeof row.chargePercent==="number"&&row.chargePercent>=0&&row.chargePercent<=100):[];
  const match=[...eligible].sort((a,b)=>(b.minimumHoursBefore||0)-(a.minimumHoursBefore||0))[0];
  return html`<div className="smartgroup full">
    <div className="sectiontitle">Commercial rule planning</div>
    <div className="notice warn">Staff planning only. These proposed rules do not replace live supplier prices, existing customer terms, tax calculation, or booking and refund rules.</div>
    ${hasAmounts?html`<div className="formgrid three"><${Field} label="Indicative gross profit before adjustments" value=${(Number(price)-Number(cost)).toFixed(2)+" "+(record.commercial?.currency||"")} disabled=${true}/><${Field} label="Indicative markup before adjustments" value=${Number(cost)>0?((Number(price)-Number(cost))/Number(cost)*100).toFixed(2)+"%":"Not calculable"} disabled=${true}/><${Field} label="Indicative margin before adjustments" value=${Number(price)>0?((Number(price)-Number(cost))/Number(price)*100).toFixed(2)+"%":"Not calculable"} disabled=${true}/></div>`:null}
    <div className="tabs ic-topic-tabs">${[["prices","Price proposals"],["cancellation","Cancellation proposals"],["adjustments","Taxes, fees & commission"]].map(([key,label])=>html`<button type="button" className=${"tab "+(topic===key?"active":"")} onClick=${()=>setTopic(key)}>${label}</button>`)}</div>
    <${RepeatSchemaEditor} key=${topic} field=${schemas[topic]} record=${record} update=${update} records=${records}/>
    ${topic==="cancellation"?html`<div className="smartobject"><b>Illustrative charge preview</b><div className="formgrid three"><${Field} label="Terms owner" type="select" options=${["CUSTOMER","SUPPLIER"]} value=${previewOwner} onChange=${setPreviewOwner}/><${Field} label="Event" type="select" options=${["CANCEL","NO_SHOW"]} value=${previewEvent} onChange=${setPreviewEvent}/>${previewEvent==="CANCEL"?html`<${Field} label="Hours before service" type="number" min=${0} value=${previewHours??""} onChange=${setPreviewHours}/>`:null}<${Field} label="Example amount" type="number" min=${0} value=${previewAmount??""} onChange=${setPreviewAmount}/><${Field} label="Illustrative charge" disabled=${true} value=${match&&previewAmount!=null&&previewAmount>=0?(previewAmount*match.chargePercent/100).toFixed(2)+" ("+match.chargePercent+"%)":"No matching complete rule / amount"}/></div><small>Preview only. Actual refunds and charges must use the confirmed booking terms.</small></div>`:null}
  </div>`;
}
function OperationalRuleDraftEditor({record,update,records}){
  const path="operations.ruleDraft",draft=record.operations?.ruleDraft||{},staffing=draft.staffing;
  const schedule=SR("Service schedule proposals",path+".schedules",[SF("Schedule code","code"),SF("Valid from","validFrom","date"),SF("Valid to","validTo","date"),SF("Operating days","weekdays","weekdays"),SF("Local start time","localTime","time"),SF("IANA timezone","timezone","text",[],"For example Europe/Stockholm or America/New_York."),SF("Minimum participants","minimumParticipants","number"),SF("Maximum participants","maximumParticipants","number"),SF("Booking cutoff (minutes)","bookingCutoffMinutes","number")]);
  const setStaff=(key,value)=>update(path+".staffing",{...(staffing||{}),[key]:value,...(key==="operation"&&value==="SKANDI_OWN_BUS"?{driverRequirement:"REQUIRED",hostRequirement:"RECOMMENDED",missingDriverAlertMinutes:120,missingHostAlertMinutes:null,hostAbsenceAcknowledgement:true}:key==="operation"&&value==="CONTRACTED_OPERATOR"?{driverRequirement:"SUPPLIER_MANAGED",hostRequirement:"REQUIRED",missingDriverAlertMinutes:240,missingHostAlertMinutes:120,hostAbsenceAcknowledgement:false}:{})});
  const own=staffing?.operation==="SKANDI_OWN_BUS",contracted=staffing?.operation==="CONTRACTED_OPERATOR";
  return html`<div className="smartgroup full"><div className="sectiontitle">Operating rule planning</div><div className="notice warn">Proposed service patterns only. Dated inventory still owns availability and capacity. No shifts, alerts or bookable departures are generated here.</div>
    <${RepeatSchemaEditor} field=${schedule} record=${record} update=${update} records=${records}/>
    ${record.entityType==="TRANSFER"?html`<div className="smartobject"><div className="sectiontitle">Transfer staffing policy proposal</div><${Toggle} label="Configure staffing policy" value=${!!staffing} onChange=${v=>update(path+".staffing",v?{operation:"",driverRequirement:"",hostRequirement:"",missingDriverAlertMinutes:null,hostAbsenceAcknowledgement:false}:null)}/>
    ${staffing?html`<div className="formgrid three"><${Field} label="Operating arrangement" type="select" options=${["SKANDI_OWN_BUS","CONTRACTED_OPERATOR","OTHER"]} value=${staffing.operation||""} onChange=${v=>setStaff("operation",v)}/><${Field} label="Driver requirement" type="select" options=${["REQUIRED","SUPPLIER_MANAGED"]} disabled=${own||contracted} value=${staffing.driverRequirement||""} onChange=${v=>setStaff("driverRequirement",v)}/><${Field} label="SKANDI Host" type="select" options=${own?["REQUIRED","RECOMMENDED"]:contracted?["REQUIRED"]:["REQUIRED","RECOMMENDED","NOT_REQUIRED"]} disabled=${contracted} value=${staffing.hostRequirement||""} onChange=${v=>setStaff("hostRequirement",v)}/><${Field} label=${contracted?"Supplier vehicle & driver details due (minutes before service)":"Missing driver escalation (minutes before service)"} type="number" min=${1} disabled=${own||contracted} value=${staffing.missingDriverAlertMinutes??""} onChange=${v=>setStaff("missingDriverAlertMinutes",v)}/>${own?html`<small>OPS acknowledgement of host absence is required. If a driver is missing two hours before service, OPS must arrange a standby driver.</small>`:contracted?html`<${Field} label="Missing Host escalation (minutes before service)" type="number" value=${staffing.missingHostAlertMinutes??""} disabled=${true}/><small>Supplier driver and vehicle details are due four hours before service. A SKANDI Host is required; OPS calls a standby Host at two hours if missing. No Host-absence exception.</small><button type="button" className="btn small" onClick=${()=>setStaff("operation","CONTRACTED_OPERATOR")}>Apply approved contracted bus policy</button>`:html`<${Toggle} label="OPS acknowledgement of host absence required" value=${staffing.hostAbsenceAcknowledgement===true} onChange=${v=>setStaff("hostAbsenceAcknowledgement",v)}/>`}</div>`:null}</div>`:null}
  </div>`;
}

function StoredInventoryFields({title,value,exclude,onChange}){
  if(!Object.keys(value||{}).some(key=>!exclude.includes(key)))return null;
  return html`<details className="ic-stored-fields"><summary>${title}</summary>
    <${SmartObjectEditor} value=${value} exclude=${exclude} onChange=${onChange}/>
  </details>`;
}

function knownSectionKeys(type,section){return schemaFields(type,section).map(f=>f.path.split(".")[1]).filter(Boolean)}


function prettyKey(key){
  return text(key).replace(/[_-]+/g," ").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/\b\w/g,m=>m.toUpperCase());
}
function keyToken(path){
  return text(path).split(".").pop().replace(/[^a-z0-9]/gi,"").toLowerCase();
}
function smartOptions(path,value){
  const token=keyToken(path);
  const options=SMART_ENUMS[token];
  if(!options)return null;
  const current=text(value).trim();
  return current&&!options.includes(current)?[current,...options]:options;
}
function smartTextType(path,value){
  const token=keyToken(path);
  if(/date$|reviewed$|validfrom$|validto$|publishat$|unpublishat$/.test(token))return"date";
  if(/time$|checkin$|checkout$|std$|sta$/.test(token))return"time";
  if(/email/.test(token))return"email";
  if(/(phone|telephone|phonenumber|mobilephone|fax)$/.test(token))return"tel";
  if(/(url|website|weblink|homepage)$/.test(token))return"url";
  if(/description|summary|information|notes|content|policy|instructions|reason|message/.test(token)||text(value).length>140)return"textarea";
  return"text";
}
function emptyStructuredTemplate(value){
  if(Array.isArray(value))return [];
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,emptyStructuredTemplate(item)]));
  return typeof value==="boolean"?false:typeof value==="number"?null:"";
}
function SmartValueEditor({label,path,value,onChange,full=false}){
  const parsed=parseStructuredInput(value);
  if(parsed!==value)return html`<${SmartValueEditor} label=${label} path=${path} value=${parsed} onChange=${onChange} full=${full}/>`;
  if(Array.isArray(value)){
    const objects=value.some(v=>parseStructuredInput(v)&&typeof parseStructuredInput(v)==="object");
    if(!objects){
      return html`<${ListField} label=${label+" — one per line"} value=${value} onChange=${onChange} full=${full}/>`
    }
    return html`<div className="smartgroup"><div className="paneltitle"><span className="smarttitle">${label}</span><button type="button" className="btn small" onClick=${()=>onChange([...value,emptyStructuredTemplate(value.find(v=>v&&typeof v==="object")||{})])}>+ Add</button></div>
      ${value.length?value.map((item,i)=>html`<div className="smartobject"><div className="paneltitle"><span>${item?.group_name||item?.title||item?.name||item?.label||`Item ${i+1}`}</span><button className="btn small danger" onClick=${()=>onChange(value.filter((_,x)=>x!==i))}>Remove</button></div><${SmartValueEditor} label=${`Item ${i+1}`} path=${path} value=${item} onChange=${next=>onChange(value.map((x,idx)=>idx===i?next:x))} full=${true}/></div>`):html`<div className="smartempty">No list items.</div>`}
    </div>`
  }
  if(value&&typeof value==="object"){
    return html`<div className="smartgroup"><div className="smarttitle">${label}</div><${SmartObjectEditor} value=${value} onChange=${onChange}/></div>`
  }
  if(typeof value==="boolean"){
    return html`<${Toggle} label=${label} value=${value} onChange=${onChange}/>`
  }
  const options=smartOptions(path,value);
  if(options){
    return html`<${Field} label=${label} type="select" options=${options} value=${value??""} onChange=${onChange} full=${full}/>`
  }
  const type=typeof value==="number"?"number":smartTextType(path,value);
  return html`<${Field} label=${label} type=${type} value=${value??""} onChange=${onChange} full=${full||type==="textarea"}/>`
}
function SmartObjectEditor({value,onChange,exclude=[]}){
  const obj=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  const hidden=new Set(exclude.map(x=>text(x)));
  const entries=Object.entries(obj).filter(([k])=>!hidden.has(k));
  if(!entries.length)return html`<div className="smartempty">No additional details.</div>`;
  return html`<div className="formgrid three">${entries.map(([k,v])=>html`<${SmartValueEditor} label=${prettyKey(k)} path=${k} value=${v} onChange=${next=>onChange({...obj,[k]:next})}/>` )}</div>`
}
function ConfigurationEditor({value,onChange}){
  const rows=Object.entries(value&&typeof value==="object"&&!Array.isArray(value)?value:{});
  const setRow=(index,key,seats)=>{
    const next={};
    rows.forEach(([k,v],i)=>{if(i===index){if(text(key).trim())next[text(key).trim()]=Math.max(0,Number(seats)||0)}else next[k]=v});
    onChange(next);
  };
  const add=()=>{
    let name="Economy";let i=2;while(Object.prototype.hasOwnProperty.call(value||{},name)){name=`Cabin ${i++}`}
    onChange({...value,[name]:0});
  };
  return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Seat Configuration</span><button className="btn small" onClick=${add}>+ Cabin</button></div>
    ${rows.length?html`<div className="smartlist">${rows.map(([k,v],i)=>html`<div className="smartrow"><div className="formgrid"><${Field} label="Cabin / Product Name" value=${k} onChange=${name=>setRow(i,name,v)}/><${Field} label="Seats" type="number" value=${v} onChange=${seats=>setRow(i,k,seats)}/></div><button className="btn small danger" onClick=${()=>{const next={...value};delete next[k];onChange(next)}}>Remove</button></div>`)}</div>`:html`<div className="smartempty">No cabin seat configuration stored. Add a cabin to build the configuration.</div>`}
  </div>`
}
const COMMON_AMENITIES=["Wi-Fi","Seatback entertainment","Streaming entertainment","USB-A power","USB-C power","AC power","Meal service","Snack service","Extra legroom","Lie-flat seat","Priority boarding","Lounge access"];
function AmenitiesEditor({value,onChange}){
  const list=Array.isArray(value)?value:[];
  const objectMode=list.some(v=>v&&typeof v==="object");
  const [choice,setChoice]=useState(COMMON_AMENITIES[0]);
  if(objectMode){
    return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Amenities</span><button className="btn small" onClick=${()=>onChange([...list,{label:"",available:true}])}>+ Amenity</button></div>
      ${list.map((item,i)=>html`<div className="smartobject"><div className="paneltitle"><span>Amenity ${i+1}</span><button className="btn small danger" onClick=${()=>onChange(list.filter((_,x)=>x!==i))}>Remove</button></div><${SmartObjectEditor} value=${item||{}} onChange=${next=>onChange(list.map((x,idx)=>idx===i?next:x))}/></div>`)}
    </div>`
  }
  return html`<div className="smartgroup"><div className="paneltitle"><span>Cabin Amenities</span><div className="toolbar"><select className="select w240" value=${choice} onChange=${e=>setChoice(e.target.value)}>${COMMON_AMENITIES.map(x=>html`<option value=${x}>${x}</option>`)}</select><button className="btn small" onClick=${()=>{if(!list.includes(choice))onChange([...list,choice])}}>Add</button></div></div>
    ${list.length?html`<div className="smartlist">${list.map((item,i)=>html`<div className="smartrow"><${Field} label=${`Amenity ${i+1}`} value=${text(item)} onChange=${v=>onChange(list.map((x,idx)=>idx===i?v:x))}/><button className="btn small danger" onClick=${()=>onChange(list.filter((_,x)=>x!==i))}>Remove</button></div>`)}</div>`:html`<div className="smartempty">No amenities have been added.</div>`}
  </div>`
}
let modalLockDepth=0;
let modalLockSnapshot=null;
function lockDocumentScroll(){
  if(modalLockDepth===0){
    modalLockSnapshot={
      htmlOverflow:document.documentElement.style.overflow,
      bodyOverflow:document.body.style.overflow,
      htmlOverscroll:document.documentElement.style.overscrollBehavior,
      bodyOverscroll:document.body.style.overscrollBehavior
    };
    document.documentElement.style.overflow="hidden";
    document.body.style.overflow="hidden";
    document.documentElement.style.overscrollBehavior="none";
    document.body.style.overscrollBehavior="none";
  }
  modalLockDepth++;
}
function unlockDocumentScroll(){
  modalLockDepth=Math.max(0,modalLockDepth-1);
  if(modalLockDepth===0&&modalLockSnapshot){
    document.documentElement.style.overflow=modalLockSnapshot.htmlOverflow;
    document.body.style.overflow=modalLockSnapshot.bodyOverflow;
    document.documentElement.style.overscrollBehavior=modalLockSnapshot.htmlOverscroll;
    document.body.style.overscrollBehavior=modalLockSnapshot.bodyOverscroll;
    modalLockSnapshot=null;
  }
}
function Modal({title,onClose,children,wide=false,actions=null,mobileRecord=false}){
  useEffect(()=>{lockDocumentScroll();return unlockDocumentScroll},[]);
  return html`<div className="modalback" onMouseDown=${e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className=${`modal ${wide?"wide":""} ${mobileRecord?"ic-record-modal":""}`} role="dialog" aria-modal="true" aria-label=${title}>
      <div className="modalhead"><h2>${title}</h2><div className="toolbar">${mobileRecord?html`<div className="ic-modal-actions">${actions}</div>`:actions}<button type="button" className="btn small ic-modal-close" onClick=${onClose}>Close</button></div></div>
      <div className="modalbody">${children}</div>
    </div>
  </div>`
}
function Pagination({page,totalPages,total,pageSize=100,onPage}){
  if(!total)return null;
  const start=(page-1)*pageSize+1,end=Math.min(page*pageSize,total);
  return html`<div className="pager"><div className="pagerinfo">Showing ${start}–${end} of ${total} · Page ${page} of ${totalPages}</div><div className="pagerbuttons"><button className="btn small" disabled=${page<=1} onClick=${()=>onPage(Math.max(1,page-1))}>‹ Previous Page</button><button className="btn small" disabled=${page>=totalPages} onClick=${()=>onPage(Math.min(totalPages,page+1))}>Next Page ></button></div></div>`
}


const ASSET_ROOTS=["SKANDI","AIRLINES","AIRCRAFT","AIRPORTS","COUNTRIES","DESTINATIONS","AREAS","HOTELS","TRANSFERS","TOURS","ACTIVITIES","TICKETS","CAR RENTAL","SUPPLIERS","PARTNERS","EMPLOYEES","UNIFORMS","VOY"];
const ROOT_BY_ENTITY={AIRLINE:"AIRLINES",AIRPORT:"AIRPORTS",COUNTRY:"COUNTRIES",DESTINATION:"DESTINATIONS",AREA:"AREAS",HOTEL:"HOTELS",TRANSFER:"TRANSFERS",GUIDED_TOUR:"TOURS",ACTIVITY:"ACTIVITIES",PARTNER_TICKET:"TICKETS",CAR_RENTAL:"CAR RENTAL",SUPPLIER:"SUPPLIERS"};
function humanBytes(bytes){const n=Number(bytes)||0;if(!n)return"—";const u=["B","KB","MB","GB"];let i=0,v=n;while(v>=1024&&i<u.length-1){v/=1024;i++}return`${v>=10||i===0?v.toFixed(0):v.toFixed(1)} ${u[i]}`}
async function sha256File(file){const d=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());return Array.from(new Uint8Array(d)).map(b=>b.toString(16).padStart(2,"0")).join("")}
function assetContextForRecord(rec,role="GALLERY"){
  const root=ROOT_BY_ENTITY[rec.entityType]||(["CITY","REGION","STATE"].includes(rec.entityType)?"DESTINATIONS":"SKANDI");
  const folder=root==="SKANDI"?(LABEL[rec.entityType]||rec.entityType||"Inventory"):(rec.name||rec.code||`Draft ${rec.entityType}`);
  const subfolder=root==="SKANDI"?(rec.name||rec.code||"General"):"";
  return{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:root,libraryFolder:folder,librarySubfolder:subfolder,category:role,brand:"SKANDI",system:"Inventory Control",contextSystem:"Inventory Control",contextRecordType:rec.entityType,contextRecordId:rec.id||"",recordCode:rec.code||"",fieldName:"media",role};
}
function assetContextForAircraft(boot,aircraft,category,fieldName,subfolder=""){
  const airline=(boot.airlines||[]).find(x=>x.id===aircraft.airlineId||x.code===aircraft.airlineCode);
  const airlineName=airline?.name||aircraft.airlineCode||"Unknown Airline";
  return{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:"AIRLINES",libraryFolder:airlineName,librarySubfolder:["Aircraft",aircraft.aircraftName||aircraft.aircraftCode||"Aircraft",subfolder].filter(Boolean).join(" / "),category,brand:"SKANDI",system:"Inventory Control",contextSystem:"Inventory Control",contextRecordType:"AIRCRAFT",contextRecordId:aircraft.id||"",fieldName,role:category};
}
const ENTRY_IMAGE_ROLES=["PRIMARY","HERO","CARD","MOBILE","GALLERY","OG","LOGO","LOGO_LIGHT","LOGO_DARK","MAP","ROOM","THUMBNAIL"];
const BATCH_MIME={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif","image/gif":"gif","image/svg+xml":"svg",
  "application/pdf":"pdf","video/mp4":"mp4","video/webm":"webm","audio/mpeg":"mp3","audio/wav":"wav"};
function entryRoleLabel(role){
  return {LOGO:"Standard logo (fallback)",LOGO_LIGHT:"Logo for light backgrounds",LOGO_DARK:"Logo for dark backgrounds",FIDS_LOGO:"FIDS logo",OG:"Social share image",COMBINED_LOGO:"Combined logo",COMBINED_THUMBNAIL:"Combined thumbnail",GALLERY:"Gallery",DOCUMENT:"Documents",VIDEO:"Videos",AUDIO:"Audio"}[role]||prettyKey(role);
}
function entryAssetName(record,role,file,digest){
  const slug=value=>text(value).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  const kind=slug(record.entityType),subject=slug(record.name||record.code).slice(0,58)||"entry";
  const detail=slug(file.name.replace(/\.[^.]+$/,"")).slice(0,35);
  return [kind,subject,slug(role),detail,digest.slice(0,8)].filter(Boolean).join("-")+"."+BATCH_MIME[file.type];
}
async function remoteEntryFile(value){
  const url=new URL(value);
  if(url.protocol!=="https:"||url.username||url.password)throw new Error("Enter a public HTTPS media URL.");
  const response=await fetch(url.href,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
  const type=response.headers.get("content-type")?.split(";")[0]?.trim();
  const limit=100*1024*1024;
  if(!response.ok||!response.body||!BATCH_MIME[type])throw new Error("The URL did not return a supported file.");
  if(Number(response.headers.get("content-length"))>limit)throw new Error("The file exceeds 100 MB.");
  const reader=response.body.getReader();
  const chunks=[];
  let size=0;
  for(;;){
    const {value:chunk,done}=await reader.read();
    if(done)break;
    size+=chunk.byteLength;
    if(size>limit){await reader.cancel();throw new Error("The file exceeds 100 MB.")}
    chunks.push(chunk);
  }
  return new File(chunks,url.pathname.split("/").pop()||"link",{type});
}
async function uploadEntryAsset(record,file,role){
  if(!BATCH_MIME[file.type]||!file.size||file.size>100*1024*1024)throw new Error("Choose a supported file under 100 MB.");
  const assetType=file.type.startsWith("image/")?"IMAGE":file.type.startsWith("audio/")?"AUDIO":file.type.startsWith("video/")?"VIDEO":"DOCUMENT";
  if(role!=="GALLERY"&&assetType!=="IMAGE")throw new Error("Choose Gallery to add a document, audio or video.");
  const sha256=await sha256File(file),name=entryAssetName(record,role==="GALLERY"&&assetType!=="IMAGE"?assetType:role,file,sha256);
  const setup=await request("INVENTORY_ASSET_PREPARE_UPLOAD",{...assetContextForRecord(record,role),assetType,file:{name,type:file.type,size:file.size},sha256,displayName:name});
  if(setup.duplicate){
    const match=setup.exactDuplicates?.find(asset=>asset.visibility==="PUBLIC"&&asset.assetType===assetType&&asset.publicUrl);
    if(match)return match;
    throw new Error("An identical file is already registered with restricted visibility.");
  }
  if(setup.needsReview)throw new Error("Review the possible duplicate in the Asset Library.");
  if(!setup.upload?.signedUrl)throw new Error("The upload could not be prepared.");
  const response=await fetch(setup.upload.signedUrl,{method:"PUT",headers:{"content-type":file.type,"cache-control":`max-age=${setup.upload.cacheControl||3600}`,"x-upsert":"false"},body:file});
  if(!response.ok)throw new Error(`The file could not be uploaded (${response.status}).`);
  const result=await request("INVENTORY_ASSET_FINALIZE_UPLOAD",{requestId:setup.requestId});
  if(!result.asset?.publicUrl)throw new Error("Registration of the public asset could not be confirmed.");
  return result.asset;
}
function sellingRoomKey(room){
  return text(room.id||room.code||room.key).trim();
}
function roomLinkOptions(sellingRooms,value,rooms=[]){
  const options=[{value:"",label:"No room link"}];
  for(const room of Array.isArray(rooms)?rooms:[]){
    if(room.id)options.push({value:room.id,label:"Physical room · "+[room.name,room.code].filter(Boolean).join(" · ")});
  }
  for(const room of sellingRooms){
    const key=sellingRoomKey(room);
    if(key&&!options.some(option=>option.value===key)){
      options.push({value:key,label:text(room.name).trim()||room.code||room.physId||"Unnamed selling configuration"});
    }
  }
  if(value&&!options.some(option=>option.value===value)){
    options.push({value,label:`Existing link requires review · ${value}`,disabled:true});
  }
  return options;
}
function withRoomLink(row,value){
  const updated={...row,payload:{...row.payload,roomLink:value}};
  delete updated.payload.room_link;
  delete updated.payload.physicalRoom;
  delete updated.roomLink;
  delete updated.room_link;
  return updated;
}
function physicalRoomOptions(rooms,value){
  const options=[{value:"",label:"Select PHY..."}];
  for(const room of rooms){
    const key=text(room.code&&room.code===value?room.code:room.id||room.code);
    if(key&&!options.some(option=>option.value===key)){
      options.push({value:key,label:[room.code,room.name].filter(Boolean).join(" · ")||"New room"});
    }
  }
  if(value&&!options.some(option=>option.value===value)){
    options.push({value,label:`Missing physical room · ${value}`,disabled:true});
  }
  return options;
}
function renamePhysicalRoom(details,index,code,makeId){
  const room=details.rooms[index];
  const sellingRooms=Array.isArray(details.sellingRooms)?details.sellingRooms:[];
  const byCode=sellingRoom=>room.code&&sellingRoom.physId===room.code;
  const moveLinks=sellingRooms.some(byCode)&&room.code!==code;
  const updated={...room,code};
  if(moveLinks)updated.id=room.id||makeId();
  return {
    ...details,
    rooms:details.rooms.map((item,i)=>i===index?updated:item),
    ...(moveLinks?{sellingRooms:sellingRooms.map(item=>byCode(item)?{...item,physId:updated.id}:item)}:{})
  };
}
function inventoryMediaPlacementDuplicates(active){
  const linked=row=>row.payload?.roomLink||row.payload?.room_link||row.roomLink||row.room_link||"";
  return active.filter((item,index)=>active.slice(0,index).some(other=>
    item.role===other.role&&linked(item)===linked(other)&&((item.assetId&&other.assetId===item.assetId)||item.url===other.url)
  ));
}
// The sequence references the record’s existing media. No separate asset library.
function GuideWalkEditor({record,media,update}){
  const scenes=Array.isArray(record.details?.travelWalk)?record.details.travelWalk:[];
  const assets=media.filter(m=>m.active!==false&&m.mediaType==="IMAGE"&&["GALLERY","HERO","MAP","ROOM","PRIMARY"].includes(m.role)&&
    (!m.visibility||m.visibility==="PUBLIC")&&m.customerVisible!==false&&m.customer_visible!==false&&/^https:\/\/[^/?#@\s]+\/[^\s#]*$/i.test(m.url)&&!/[?&](token|access_token|sig|signature|x-amz-signature|x-goog-signature)=/i.test(m.url));
  const clips=media.filter(m=>m.active!==false&&m.mediaType==="VIDEO"&&m.role==="GALLERY"&&
    (m.assetId||m.payload?.assetId)&&(!m.visibility||m.visibility==="PUBLIC")&&m.customerVisible!==false&&m.customer_visible!==false&&
    /^https:\/\/[^/?#@\\\s]+\/[^?#\\\s]+\.(mp4|webm)$/i.test(m.url));
  const save=rows=>update("details.travelWalk",rows);
  const patch=(i,edits)=>save(scenes.map((scene,j)=>i===j?{...scene,...edits}:scene));
  const move=(i,j)=>{const rows=scenes.slice();[rows[i],rows[j]]=[rows[j],rows[i]];save(rows)};
  const numeric=(label,value,write,max=100)=>html`<label>${label}<input type="number" inputMode="decimal" min="0" max=${max} step="any" value=${value??""}
    onChange=${e=>write(e.target.value===""?null:Number(e.target.value))}/></label>`;
  return html`<details className="smartgroup full ic-guide-walk">
    <summary>Travel Info Walkaround · ${scenes.length} views</summary>
    <p>Choose a public gallery, map, room, hero or primary image for each stop. Click the image to add a point, or use the position fields. Only enter verified measurements. Save and publish through the normal inventory review.</p>
    ${scenes.map((scene,i)=>{
      const image=assets.find(a=>a.url===scene.url),points=scene.points||[];
      const pin=(j,changes)=>patch(i,{points:points.map((p,k)=>j===k?{...p,...changes}:p)});
      const add=(x=50,y=50)=>{if(points.length<16)patch(i,{points:[...points,{title:"",description:"",x,y}]})};
      return html`<section key=${i}>
        <header><b>View ${i+1}</b>
        <button type="button" className="btn" disabled=${i===0} onClick=${()=>move(i,i-1)}>Earlier</button>
        <button type="button" className="btn" disabled=${i===scenes.length-1} onClick=${()=>move(i,i+1)}>Later</button>
        <button type="button" className="btn" onClick=${()=>{if(confirm("Remove this view and its points from this draft?"))save(scenes.filter((_,j)=>i!==j))}}>Remove view</button></header>
        <label>Image<select value=${scene.url} onChange=${e=>{
          if(!points.length||confirm("Changing the image resets all points on this view. Continue?"))patch(i,{url:e.target.value,points:[]});
          else e.target.value=scene.url;
        }}><option value="">Choose image</option>${assets.map((m,n)=>html`<option key=${n} value=${m.url}>${n+1} · ${m.role} · ${m.altText||m.caption||m.url.split("/").pop()}</option>`)}</select></label>
        <label>Public title<input maxLength="100" value=${scene.title} onChange=${e=>patch(i,{title:e.target.value})}/></label>
        <label>Public caption<input maxLength="400" value=${scene.caption} onChange=${e=>patch(i,{caption:e.target.value})}/></label>
        ${!image||!scene.title?.trim()?html`<p role="status">This view needs a linked image and title to appear.</p>`:null}
        ${image?html`<button type="button" className="ic-guide-canvas" aria-label="Add point on image" onClick=${e=>{
          const r=e.currentTarget.getBoundingClientRect();
          const pct=v=>Math.max(0,Math.min(100,Math.round(v*1000)/10));
          if(e.detail)add(pct((e.clientX-r.left)/r.width),pct((e.clientY-r.top)/r.height));else add();
        }}><img src=${image.url} alt=${scene.title} loading="lazy" referrerPolicy="no-referrer"/>
        ${points.map((p,j)=>html`<i key=${j} style=${{left:p.x+"%",top:p.y+"%"}}>${j+1}</i>`)}</button>`:null}
        ${points.map((p,j)=>html`<fieldset key=${j}><legend>Point ${j+1}</legend>
          <label>Label<input maxLength="100" value=${p.title} onChange=${e=>pin(j,{title:e.target.value})}/></label>
          <label>Note<input maxLength="600" value=${p.description} onChange=${e=>pin(j,{description:e.target.value})}/></label>
          ${numeric("X %",p.x,x=>pin(j,{x}))}${numeric("Y %",p.y,y=>pin(j,{y}))}
          <label>Action<select value=${p.mode||"focus"} onChange=${e=>pin(j,{mode:e.target.value})}><option value="focus">Zoom in</option><option value="measure">Measure</option><option value="video">Play video</option></select></label>
          ${p.mode==="video"?html`<label>Public gallery video<select value=${p.clipId||""} onChange=${e=>pin(j,{clipId:e.target.value})}>
            <option value="">Choose a video</option>${clips.map(m=>html`<option key=${m.url} value=${m.assetId||m.payload.assetId}>${m.caption||m.altText||m.url.split("/").pop()}</option>`)}
          </select><small>Attach a public MP4 or WebM to Gallery. Include captions in the video and a text alternative in Note.</small>
          ${!p.description?.trim()||!clips.some(m=>(m.assetId||m.payload.assetId)===p.clipId)?html`<strong role="status">Add a video and note for this point to appear.</strong>`:null}</label>`:null}
          ${p.mode==="measure"?html`<span>${numeric("End X %",p.bx,bx=>pin(j,{bx}))}${numeric("End Y %",p.by,by=>pin(j,{by}))}${numeric("Length in cm",p.cm,cm=>pin(j,{cm}),1000)}</span>`:null}
          <button className="btn" type="button" onClick=${()=>patch(i,{points:points.filter((_,k)=>j!==k)})}>Remove point</button>
        </fieldset>`)}
        <button type="button" className="btn" disabled=${!image||points.length>=16} onClick=${()=>add()}>Add point</button></section>`
    })}
    <button type="button" className="btn" disabled=${!assets.length||scenes.length>=20} onClick=${()=>save([...scenes,{title:"",caption:"",url:"",points:[]}])}>Add view</button>
  </details>`
}

function MediaPlacementInspector({record,media}){
  const [crop,setCrop]=useState("desktop");
  const [usage,setUsage]=useState({rows:[],loading:false,error:"",truncated:false});
  const active=media.filter(item=>item.active!==false&&item.mediaType==="IMAGE"&&item.url);
  const duplicates=inventoryMediaPlacementDuplicates(active);
  const roles=isDistributionProvider(record)?["LOGO","LOGO_LIGHT","LOGO_DARK","THUMBNAIL"]:["PRIMARY","HERO","CARD","MOBILE","THUMBNAIL","OG","LOGO","LOGO_LIGHT","LOGO_DARK",...(record.entityType==="AIRLINE"?["FIDS_LOGO"]:[]),...(record.entityType==="HOTEL"?["ROOM"]:[]),...(record.entityType==="AIRLINE"&&record.details?.publicDisplay?.mode==="COMBINED"?["COMBINED_LOGO","COMBINED_THUMBNAIL"]:[])];
  const labels={PRIMARY:"Main property or guide image",HERO:"Page header",CARD:"Discovery and results cards",MOBILE:"Narrow screen image",THUMBNAIL:"Compact listing",OG:"Social sharing",ROOM:"Hotel room gallery",LOGO:"Standard fallback identity",LOGO_LIGHT:"Artwork for light backgrounds",LOGO_DARK:"Artwork for dark backgrounds",FIDS_LOGO:"Flight information display · full-bleed artwork",COMBINED_LOGO:"Combined airline identity",COMBINED_THUMBNAIL:"Combined listing"};
  const suggested={FIDS_LOGO:[480,120],HERO:[1200,600],CARD:[600,320],THUMBNAIL:[240,140],ROOM:[640,360],MOBILE:[480,640],OG:[1200,630]};
  const ids=[...new Set(active.map(item=>item.assetId).filter(Boolean))];
  async function checkUsage(){
    setUsage(old=>({...old,loading:true,error:""}));
    try{
      const result=await request("INVENTORY_V9_MEDIA_USAGE",{assetIds:ids.slice(0,60)});
      if(result?.ok!==true||!Array.isArray(result.assets))throw new Error("Asset Library usage is unavailable.");
      setUsage({rows:result.assets,loading:false,error:"",truncated:result.truncated||ids.length>60});
    }catch(error){setUsage(old=>({...old,loading:false,error:employeeErrorMessage(error.message)}))}
  }
  return html`<details className="smartgroup full"><summary><b>Media placement inspector</b> · ${active.length} active images</summary>
    ${duplicates.length?html`<p className="notice warn">Duplicate image links in ${[...new Set(duplicates.map(item=>item.role))].join(", ")}.</p>`:null}
    <div className="toolbar">
      <button type="button" className="btn small" aria-pressed=${crop==="desktop"} onClick=${()=>setCrop("desktop")}>Desktop crop</button>
      <button type="button" className="btn small" aria-pressed=${crop==="mobile"} onClick=${()=>setCrop("mobile")}>Mobile crop</button>
      ${ids.length?html`<button type="button" className="btn small" disabled=${usage.loading} onClick=${checkUsage}>Check Asset Library usage</button>`:null}
    </div>
    ${usage.loading?html`<p role="status">Checking Asset Library…</p>`:null}${usage.error?html`<p className="notice warn" role="alert">${usage.error}</p>`:null}
    ${usage.truncated?html`<small>Usage results are limited to the first 60 assets and 2,000 registrations.</small>`:null}
    <small>The Asset Library supplies registered uses and recorded dimensions. Open Image studio for rights and version review.</small>
    <div className="ic-media-inspector">${roles.map(role=>{
      const items=active.filter(item=>item.role===role||(role==="THUMBNAIL"&&item.role==="ICON"));
      const dimension=suggested[role];
      return html`<div className="smartobject" key=${role}><b>${role}</b><small>${labels[role]}</small>
        ${items.length?items.map((item,index)=>{
          const asset=usage.rows.find(row=>row.id===item.assetId);
          const url=safeUrl(item.url),width=asset?.width??item.widthPx??item.width_px,height=asset?.height??item.heightPx??item.height_px;
          const lowResolution=dimension&&width&&height&&(width<dimension[0]||height<dimension[1]);
          const unsuitable=dimension&&width&&height&&((width>height)!==(dimension[0]>dimension[1]));
          const reused=active.some(other=>other.role!==item.role&&((item.assetId&&other.assetId===item.assetId)||other.url===item.url));
          return html`<div key=${item.id||item.assetId+":"+index}>${url?html`<img loading="lazy" className=${"ic-placement-image "+crop} src=${url} alt=${item.altText||asset?.alt||""}/>`:null}
            <small>${width&&height?width+" × "+height+" px":"Dimensions unknown"}${lowResolution?" · Review resolution":""}${unsuitable?" · Review crop":""}</small>
            <small>${item.altText||asset?.alt?"Alt text present":"Alt text missing"}${reused?" · Used in other roles":""}${asset?.status&&asset.status!=="ACTIVE"?" · "+prettyKey(asset.status):""}</small>
            ${asset?html`<small>${asset.uses.length?asset.uses.join(", "):"No registered usage"}</small>`:null}</div>`;
        }):html`<div className="notice">No explicit placement</div>`}</div>`;
    })}</div>
  </details>`;
}
// Replacements are private proposals. Never fan out a live URL change.
function replacementMatches(row,asset){
  return row.active!==false&&row.mediaType==="IMAGE"&&(row.assetId===asset.id||row.url===asset.publicUrl||row.payload.originalAssetId===asset.id);
}
function replaceableImage(row,asset){
  return replacementMatches(row,asset)&&row.assetId===asset.id&&row.url===asset.publicUrl&&
    isManualMedia(row)&&!row.payload.originalAssetId&&!/LOGO|MAP|ICON|WALK|DIAGRAM/.test(row.role);
}
async function reviewInventoryReplacement(source,next){
  if(document.querySelector(".ic-impact"))return;
  const dialog=document.createElement("dialog");dialog.className="as-dialog ic-impact";
  const make=(tag,copy)=>{const node=document.createElement(tag);node.textContent=copy;return node};
  const status=make("p","Checking inventory placements…"),list=make("section",""),apply=make("button","Stage private drafts"),all=make("button","Select verified placements"),close=make("button","Close");
  const choices=[];
  let writing=false;
  close.onclick=()=>{if(!writing)dialog.close()};
  dialog.oncancel=e=>{if(writing)e.preventDefault()};
  dialog.onclose=()=>dialog.remove();
  const preview=make("div","");preview.className="as-row";
  for(const a of [source,next]){
    const img=make("img","");img.src=a.publicUrl;img.alt=a.displayName||a.originalName;img.width=160;img.style.width="160px";preview.append(img,make("b",img.alt));
  }
  dialog.append(make("h2","Review image replacement"),preview,
    make("p","Current → replacement. Only verified manual inventory placements can be staged. Other systems, inherited images, original crops and legacy links require individual review. Restore each private draft to review and publish separately."),
    status,close,all,list,apply);
  document.body.append(dialog);dialog.showModal();apply.disabled=all.disabled=true;
  try{
    if(window.SkandiAssetStudio.review(next)!=="Cleared")throw Error("Confirm rights, scope and validity on the replacement before batch use.");
    let offset=0;
    const records=new Map();
    do{
      const result=await request("INVENTORY_V9_IMAGE_IMPACT",{assetId:source.id,offset});
      if(!result.ok||!Array.isArray(result.records)||result.next!==null&&(!Number.isInteger(result.next)||result.next<=offset))throw Error("Impact scan incomplete.");
      if(!dialog.open)return;
      for(const record of result.records)records.set(record.entityType+":"+record.id,record);
      offset=result.next;
    }while(offset!==null);
    for(const r of records.values()){
      if(!dialog.open)return;
      const bundle=await request("INVENTORY_V9_GET_RECORD",r);
      if(!bundle.bundleRevision||bundle.record?.id!==r.id||bundle.record.entityType!==r.entityType||!Array.isArray(bundle.media)||bundle.media.length>=1000)throw Error("Record could not be fully verified.");
      const media=bundle.media.map(normalizeMedia);
      const found=media.filter(item=>replacementMatches(item,source));
      const line=make("article",""),note=make("small","");
      line.append(make("strong",bundle.record.name+" · "+r.entityType+" · "+bundle.record.status));
      const group={media,target:{...r,bundleRevision:bundle.bundleRevision},note,checks:new Map()};
      for(const item of found){
        const check=make("input","");check.type="checkbox";
        check.disabled=!replaceableImage(item,source);
        const label=make("label",entryRoleLabel(item.role)+(check.disabled?" · review individually":""));
        label.prepend(check);line.append(label);group.checks.set(item,check);
      }
      if(!found.length)note.textContent="Reference changed. Review individually.";
      line.append(note);list.append(line);choices.push(group);
    }
    all.onclick=()=>{for(const group of choices)for(const c of group.checks.values())if(!c.disabled)c.checked=true};
    status.textContent=records.size+" inventory records found. Other references may still exist.";
    apply.disabled=all.disabled=!records.size;
  }catch(e){status.textContent=employeeErrorMessage(e.message);return}
  apply.onclick=async()=>{
    const groups=choices.filter(g=>[...g.checks.values()].some(c=>!c.disabled&&c.checked));
    if(!groups.length||writing||!confirm("Stage "+groups.length+" private drafts? Existing drafts will be skipped."))return;
    writing=true;all.disabled=close.disabled=apply.disabled=true;
    let count=0;
    for(const g of groups){
      const media=g.media.map(item=>g.checks.get(item)?.checked&&replaceableImage(item,source)?mediaWithLibraryAsset(item,item.role,next):item);
      for(const c of g.checks.values())c.disabled=true;
      try{
        const current=await request("INVENTORY_V9_GET_STORED_DRAFT",g.target);
        if(!current.ok||!current.configured||current.draft!==null){g.note.textContent="Skipped · existing draft or draft storage unavailable.";continue}
        const res=await request("INVENTORY_V9_SET_STORED_DRAFT",{...g.target,action:"KEEP",changes:{media}});
        if(!res.ok||!res.revision)throw Error();
        count++;g.note.textContent="Private draft staged. Review captions, translations and crop before publishing.";
      }catch{g.note.textContent="Unconfirmed. Reopen the record before retrying."}
    }
    status.textContent=count+" of "+groups.length+" drafts confirmed. No publication.";
    writing=false;close.disabled=false;
  };
}

function placementBox(width,height,ratio,{x,y,zoom}){
  const w=Math.min(width,height*ratio)/zoom,h=w/ratio;
  return {left:(width-w)*x/100,top:(height-h)*y/100,w,h};
}
function PlacementEditor({record,item,index,change,setDraft,setToast}){
  const [open,setOpen]=useState(false),[ratio,setRatio]=useState(item.role==="MOBILE"?"4:5":item.role==="CARD"?"4:3":"16:9");
  const [crop,setCrop]=useState({x:50,y:50,zoom:1}),[working,setWorking]=useState(false);
  const canvas=useRef(null),source=useRef(null),[ready,setReady]=useState(false);
  const originalId=item.payload?.originalAssetId||item.assetId;
  const [original,setOriginal]=useState(null);
  useEffect(()=>{
    if(!open)return;
    let stale=false;
    setReady(false);setOriginal(null);
    request("INVENTORY_ASSET_DETAILS",{assetId:originalId}).then(({asset})=>{
      if(stale)return;
      if(!window.SkandiAssetStudio.image(asset)||asset.id!==originalId)throw Error();
      const img=new Image();img.crossOrigin="anonymous";img.referrerPolicy="no-referrer";
      img.onload=()=>{if(!stale){source.current=img;setOriginal(asset);setReady(true)}};
      img.onerror=()=>{if(!stale)setToast("The original could not be opened for cropping.",true)};
      img.src=asset.publicUrl;
    }).catch(()=>{if(!stale)setToast("Original unavailable. The placement is unchanged.",true)});
    return()=>{stale=true};
  },[open,originalId]);
  useEffect(()=>{
    if(!ready||!open||!canvas.current)return;
    const [a,b]=ratio.split(":").map(Number),r=a/b,img=source.current,c=canvas.current;
    const box=placementBox(img.naturalWidth,img.naturalHeight,r,crop);
    c.width=Math.max(1,Math.round(Math.min(2400,box.w)));c.height=Math.max(1,Math.round(c.width/r));
    c.getContext("2d").drawImage(img,box.left,box.top,box.w,box.h,0,0,c.width,c.height);
  },[crop,ready,open,ratio]);
  function commit(asset,restore=false){
    setDraft(old=>{
      const rows=old.media.map(normalizeMedia),current=rows[index];
      if(!current||current.url!==item.url||current.assetId!==item.assetId)return old;
      const next=mediaWithLibraryAsset(current,current.role,asset);
      next.payload={...next.payload,originalAssetId:restore?null:originalId,crop:restore?null:{...crop,ratio}};
      rows[index]={...next,focalX:50,focalY:50};
      return {...old,media:rows};
    });
    setOpen(false);
  }
  async function save(){
    if(original&&["Expired","Restricted"].includes(window.SkandiAssetStudio.review(original)))return setToast("Review rights before cropping this image.",true);
    if(working||!ready||!confirm("Register the crop as a public WebP and apply it to this draft placement?"))return;
    setWorking(true);
    try{
      const blob=await new Promise(resolve=>canvas.current.toBlob(resolve,"image/webp",.9));
      if(blob?.type!=="image/webp")throw Error("WebP is unavailable.");
      const asset=await uploadEntryAsset(record,new File([blob],"crop.webp",{type:blob.type}),item.role);
      commit(asset);
    }catch(e){setToast(employeeErrorMessage(e.message),true)}finally{setWorking(false)}
  }
  if(!item.assetId||/LOGO|MAP|ICON|WALK|DIAGRAM/.test(item.role)||item.mediaType!=="IMAGE")return null;
  return html`<div className="ic-frame">
    <button type="button" className="btn small" disabled=${working} onClick=${()=>setOpen(!open)}>${open?"Close crop":"Crop this placement"}</button>
    ${open?html`<div className="ic-frame-editor">
      <select aria-label="Crop ratio" value=${ratio} onChange=${e=>setRatio(e.target.value)}>${["16:9","4:3","1:1","4:5","9:16"].map(r=>html`<option>${r}</option>`)} </select>
      <div className="ic-frame-image"><canvas ref=${canvas}></canvas><span>${record.name}</span></div>
      ${["x","y","zoom"].map(k=>html`<label>${k==="x"?"Horizontal":k==="y"?"Vertical":"Zoom"} <input type="range" min=${k==="zoom"?1:0} max=${k==="zoom"?4:100} step=${k==="zoom"?.05:1} value=${crop[k]} onInput=${e=>setCrop({...crop,[k]:Number(e.target.value)})}/></label>`)}
      <button type="button" className="btn primary" disabled=${!ready||working} onClick=${save}>Apply crop</button>
      <button type="button" className="btn" disabled=${!ready||working} onClick=${()=>commit(original,true)}>Restore original</button>
      <small>Text previews the overlay only. Use separate Hero and Mobile placements for different formats.</small>
    </div>`:null}
  </div>`;
}
function PlacementBoard({roles,media,choose,attach,setDraft,record,setToast}){
  const [drag,setDrag]=useState(null);
  const move=(from,to)=>{
    if(from===to)return;
    setDraft(old=>{
      const rows=old.media.map(normalizeMedia);
      if(!rows[from]||!rows[to]||isReferenceMediaDefault(rows[from])||isReferenceMediaDefault(rows[to])||rows[from].role!==rows[to].role)return old;
      const [row]=rows.splice(from,1);rows.splice(to,0,row);
      return {...old,media:rows.map((r,n)=>r.role===row.role&&!isReferenceMediaDefault(r)?{...r,sortOrder:(n+1)*10}:r)};
    });
  };
  return html`<div className="ic-placements">${roles.map(role=>{
    const rows=media.map((item,index)=>({item,index})).filter(({item})=>item.role===role&&item.active!==false&&item.mediaType==="IMAGE");
    return html`<div key=${role} className="ic-slot" onDragOver=${e=>e.preventDefault()} onDrop=${e=>{
      e.preventDefault();
      if(drag!==null&&media[drag]?.role!==role&&media[drag]?.assetId&&!onlyArtwork(media[drag].role,role)){
        const r=media[drag];attach([{id:r.assetId,publicUrl:r.url,bucket:r.storageBucket,storagePath:r.storagePath,altText:r.altText,assetCode:r.payload.assetCode}],role);
      }else if(e.dataTransfer.files.length) setToast("Use the upload queue to check files before assignment.",true);
      setDrag(null);
    }}>
      <button className="btn small" type="button" onClick=${()=>choose({role,index:-1})}>${entryRoleLabel(role)} · ${rows.length||"+"}</button>
      ${rows.map(({item,index},n)=>html`<div key=${index} className="ic-slot-item" draggable=${!!item.assetId&&!isReferenceMediaDefault(item)}
        onDragStart=${e=>{e.dataTransfer.setData("text/plain",String(index));setDrag(index)}} onDragEnd=${()=>setDrag(null)}
        onDragOver=${e=>e.preventDefault()} onDrop=${e=>{if(drag!==null&&media[drag]?.role===role){e.preventDefault();e.stopPropagation();move(drag,index);setDrag(null)}}}>
        <img draggable="false" src=${safeUrl(item.url)} alt=${item.altText||""} loading="lazy"/>
        <small>${isReferenceMediaDefault(item)?"Inherited":"Custom"}</small>
        ${n>0&&!isReferenceMediaDefault(item)&&!isReferenceMediaDefault(rows[n-1].item)?html`<button className="btn small" type="button" onClick=${()=>move(index,rows[n-1].index)}>Move up</button>`:null}
      </div>`)}
    </div>`;
  })}</div>`;
}
function onlyArtwork(from,to){return /LOGO|MAP|ICON|WALK|DIAGRAM/.test(from+" "+to)}


function RecordAssets({record,media,setDraft,setBusy,setToast,onlyFids=false}){
  const [role,setRole]=useState(onlyFids?"FIDS_LOGO":isDistributionProvider(record)?"LOGO":"GALLERY"),[files,setFiles]=useState([]),[links,setLinks]=useState("");
  const [progress,setProgress]=useState(""),[results,setResults]=useState([]),[picker,setPicker]=useState(null);
  const roles=onlyFids?["FIDS_LOGO"]:isDistributionProvider(record)?["LOGO","LOGO_LIGHT","LOGO_DARK","THUMBNAIL"]:record.entityType==="AIRLINE"?[...ENTRY_IMAGE_ROLES,"FIDS_LOGO",...(record.details?.publicDisplay?.mode==="COMBINED"?["COMBINED_LOGO","COMBINED_THUMBNAIL"]:[])]:ENTRY_IMAGE_ROLES;
  const rank=["LOGO","LOGO_LIGHT","LOGO_DARK","FIDS_LOGO","THUMBNAIL","COMBINED_LOGO","COMBINED_THUMBNAIL",...ENTRY_IMAGE_ROLES.filter(role=>!["LOGO","THUMBNAIL"].includes(role)),"DOCUMENT","VIDEO","AUDIO"];
  const groups=new Map();
  media.forEach((item,index)=>{
    if(onlyFids&&item.role!=="FIDS_LOGO")return;
    const key=item.mediaType!=="IMAGE"?item.mediaType:item.role==="ICON"?"THUMBNAIL":item.role;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({item,index});
  });
  const ordered=[...new Set([...rank,...groups.keys()])].filter(key=>groups.has(key));
  const sellingRooms=Array.isArray(record.details?.sellingRooms)?record.details.sellingRooms:[];
  function change(index,field,value){
    setDraft(old=>({...old,media:(old.media||[]).map((row,i)=>{
      if(i!==index)return row;
      if(field==="payload.roomLink"){
        const linked=withRoomLink(row,value);
        if(value&&Array.isArray(record.details?.rooms)&&record.details.rooms.some(room=>room.id===value))linked.payload.physicalRoom=true;
        return linked;
      }
      if(field.startsWith("payload."))return {...row,payload:{...row.payload,[field.slice(8)]:value}};
      return {...row,[field]:value};
    })}));
  }
  function attach(assets,placement,index=-1){
    setDraft(old=>{
      let rows=(old.media||[]).map(normalizeMedia);
      for(const asset of assets){
        if(index>=0){
          rows[index]=mediaWithLibraryAsset(rows[index],placement,asset);
        }else if(!["GALLERY","ROOM"].includes(placement)){
          rows=replaceDisplayMedia(rows,placement,asset);
        }else if(!rows.some(item=>item.role===placement&&(item.assetId===asset.id||item.url===asset.publicUrl))){
          rows.push(mediaWithLibraryAsset({sortOrder:(rows.length+1)*10},placement,asset));
        }
      }
      return {...old,media:rows};
    });
  }
  async function uploadBatch(){
    const queue=[...files.map(file=>({file,name:file.name})),...links.split(/\r?\n/).map(url=>url.trim()).filter(Boolean).map(url=>({url,name:url}))];
    if(!queue.length||progress)return;
    if(queue.length>50)return setToast("Add up to 50 files or links per batch.",true);
    if(!["GALLERY","ROOM"].includes(role)&&queue.length>1)return setToast("Choose Gallery or Room for a batch, or select one file for a single placement.",true);
    const done=[],assets=[];
    setResults([]);
    try{
      for(const [index,item] of queue.entries()){
        const status=`Adding ${index+1} of ${queue.length}…`;
        setProgress(status);setBusy(status);
        try{
          const file=item.file||await remoteEntryFile(item.url);
          assets.push(await uploadEntryAsset(record,file,role));
          done.push({name:item.name,message:"Ready to save"});
        }catch(error){
          const message=item.url&&error instanceof TypeError?"The server did not allow this page to download the file. Download it first and add it as a file.":error.message;
          done.push({name:item.name,message,failed:true});
        }
      }
      if(assets.length)attach(assets,role);
      setFiles([]);setLinks("");setResults(done);
    }finally{setProgress("");setBusy("")}
  }
  return html`<section className="ic-entry-media">
    ${!onlyFids?html`<details className="ic-visual" open><summary>Visual placements</summary><p className="sub">Choose a slot, drag a custom image to another slot or reorder a gallery. Original artwork stays in its own slot.</p><${PlacementBoard} roles=${roles} media=${media} choose=${setPicker} attach=${attach} setDraft=${setDraft} record=${record} setToast=${setToast}/></details>`:null}
    <div className="paneltitle"><span>${onlyFids?"FIDS logo":(record.name||"Record")+" assets"}</span></div>
    <div className="formgrid three">
      <${Field} label="Placement" type="select" value=${role} onChange=${setRole} options=${roles.map(value=>({value,label:entryRoleLabel(value)}))} disabled=${Boolean(progress)}/>
      <label className="field">Files<input type="file" multiple disabled=${Boolean(progress)} accept=${Object.keys(BATCH_MIME).join(",")} onChange=${event=>{setFiles(Array.from(event.target.files||[]));event.target.value=""}}/><small>${files.length} selected</small></label>
      <${Field} label="File URLs" type="textarea" value=${links} onChange=${setLinks} disabled=${Boolean(progress)} help="One public HTTPS link per line."/>
    </div>
    ${["LOGO_LIGHT","LOGO_DARK"].includes(role)?html`<p className="notice">Choose the original artwork intended for a ${role==="LOGO_DARK"?"dark":"light"} background. Keep the standard logo as fallback. Existing artwork is not recolored.</p>`:null}
    ${role==="FIDS_LOGO"?html`<p className="notice">Use opaque, wide artwork with the entire wordmark inside the center safe area. The image fills the display tile edge to edge; different screen widths may crop the edges. Start with 480 × 120 px (4:1) and check both previews before saving.</p>`:null}
    <div className="toolbar"><button type="button" className="btn primary" onClick=${uploadBatch} disabled=${Boolean(progress)||(!files.length&&!links.trim())}>${progress||"Add files and links"}</button>
    <button type="button" className="btn" onClick=${()=>setPicker({role,index:-1})} disabled=${Boolean(progress)}>Choose from Asset Library</button></div>
    ${results.length?html`<ul className="ic-asset-report" aria-live="polite">${results.map(row=>html`<li><b>${row.name}</b> · ${row.message}</li>`)}</ul>`:null}
    ${ordered.length?ordered.map(key=>html`<section key=${key} className="ic-entry-group"><h4>${entryRoleLabel(key)}</h4><div className="ic-entry-grid">${groups.get(key).map(({item,index})=>{
      const managed=isReferenceMediaDefault(item);
      const roomLink=text(item.payload.roomLink||item.payload.room_link||item.roomLink||item.room_link).trim();
      return html`<article className="ic-entry-asset" key=${item.id||`${item.role}-${item.assetId||item.url}-${index}`}>
        <div className="ic-entry-preview">${item.url&&item.mediaType==="IMAGE"?html`<img src=${item.url} alt=${item.altText||entryRoleLabel(key)} loading="lazy"/>`:html`<a href=${safeUrl(item.url)||undefined} target="_blank" rel="noopener noreferrer">Open ${entryRoleLabel(key).toLowerCase()}</a>`}</div>
        <p className="sub">${managed?(isSupplierMedia(item)?"Supplier asset":"Default asset"):(item.altText||item.storagePath.split("/").pop()||"Linked asset")}</p>
        ${managed||onlyFids?null:html`<${PlacementEditor} record=${record} item=${item} index=${index} change=${change} setDraft=${setDraft} setToast=${setToast}/>`}
        ${managed?null:html`<details><summary>Edit asset</summary><div className="formgrid">
          ${item.mediaType==="IMAGE"?html`<${Field} label="Placement" type="select" value=${item.role} options=${[...new Set([...roles,item.role])].map(value=>({value,label:entryRoleLabel(value)}))} onChange=${value=>change(index,"role",value)}/>`:null}
          ${[["Alt text","altText"],["Caption","caption"],["Credit","credit"],...(record.entityType==="HOTEL"?[["Tag","payload.tag"]]:[])].map(([label,field])=>html`<${Field} label=${label} value=${getPath(item,field)||""} onChange=${value=>change(index,field,value)}/>`)}
          ${record.entityType==="HOTEL"&&item.mediaType==="IMAGE"?html`<${Field} label="Room link" type="select" value=${roomLink} options=${roomLinkOptions(sellingRooms,roomLink,record.details?.rooms)} onChange=${value=>change(index,"payload.roomLink",value)}/>`:null}
          ${["focalX","focalY"].map(field=>html`<${Field} label=${field==="focalX"?"Horizontal focal point (%)":"Vertical focal point (%)"} type="number" value=${item[field]??""} onChange=${value=>change(index,field,value)}/>`)}
        </div><div className="toolbar"><button type="button" className="btn small" onClick=${()=>setPicker({role:item.role,index})}>Replace</button>
        <button type="button" className="btn small danger" onClick=${()=>setDraft(old=>({...old,media:old.media.filter((_,i)=>i!==index)}))}>Unlink</button></div></details>`}
      </article>`;
    })}</div></section>`):html`<p className="sub">No assets are linked to this record.</p>`}
    ${picker?html`<${AssetLibraryModal} context=${{...assetContextForRecord(record,picker.role),assetType:picker.role==="GALLERY"?(media[picker.index]?.mediaType||""):"IMAGE"}} onClose=${()=>setPicker(null)}
      onMany=${picker.index<0&&["GALLERY","ROOM"].includes(picker.role)?items=>{attach(items,picker.role);setPicker(null)}:null}
      onSelect=${asset=>{if(asset?.visibility!=="PUBLIC"||!asset.publicUrl||(picker.role!=="GALLERY"&&asset.assetType!=="IMAGE"))return setToast("Choose a public asset for this placement.",true);attach([asset],picker.role,picker.index);setPicker(null)}}
      setBusy=${setBusy} setToast=${setToast}/>`:null}
  </section>`;
}

function AssetCard({asset,onUse,onOpen,onManage,onFavorite,favorite=false,onCheck,checked=false,manageOnly=false}){
  const preview=asset.previewUrl||asset.publicUrl||"";
  return html`<div className="assetcard"><div className="assetthumb">${asset.assetType==="IMAGE"&&preview?html`<img loading="lazy" decoding="async" src=${preview} alt=${asset.altText||asset.displayName||""}/>`:html`<span className="assettype">${asset.assetType==="DOCUMENT"?"DOC":asset.assetType||"FILE"}</span>`}</div>
    <div className="assetbody"><div className="assetname" title=${asset.displayName}>${asset.displayName||asset.originalName}</div><div className="assetpath" title=${asset.folderPath}>${asset.libraryFolder||asset.libraryRoot} · ${asset.orientation||"Unknown orientation"}</div>${asset.relatedInventory?.length?html`<div className="assetpath" title=${asset.relatedInventory.map(x=>x.name+" ("+x.code+")").join(" · ")}>${asset.relatedInventory.slice(0,2).map(x=>x.name).join(" · ")}</div>`:null}
      <div className="assetbadges"><span className=${`badge ${asset.visibility==="PRIVATE"?"private":"public"}`}>${asset.visibility}</span><span className="badge">${humanBytes(asset.sizeBytes)}</span>${asset.isKnownDuplicate?html`<span className="badge dup">Duplicate ×${asset.duplicateCount}</span>`:null}${asset.source==="LEGACY_STORAGE_INDEX"?html`<span className="badge">Legacy indexed</span>`:null}</div>
      <div className="assetactions">${onCheck?html`<label><input type="checkbox" checked=${checked} onChange=${e=>onCheck(asset,e.target.checked)}/> Select</label>`:null}${onFavorite?html`<button className="btn small" aria-pressed=${favorite} onClick=${()=>onFavorite(asset)}>${favorite?"★":"☆"}</button>`:null}${!manageOnly&&onUse?html`<button className="btn small primary" onClick=${()=>onUse(asset)}>Use Asset</button>`:null}${onOpen?html`<button className="btn small" onClick=${()=>onOpen(asset)}>Open</button>`:null}${onManage?html`<button className="btn small" onClick=${()=>onManage(asset)}>Details / edit</button>`:null}</div>
    </div></div>`
}
const ASSET_CATEGORIES=["General","PRIMARY","HERO","CARD","MOBILE","GALLERY","OG","LOGO","MAP","ROOM","THUMBNAIL","AIRCRAFT","CABIN","WALKTHROUGH","HOTSPOT","DOCUMENT","FORM"];
function damText(value){return String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}
function damMatches(asset,query){
  const hay=damText([asset.displayName,asset.originalName,asset.assetCode,asset.folderPath,asset.libraryRoot,asset.libraryFolder,asset.category,asset.altText,asset.caption,...(asset.tags||[]),...(asset.collections||[]),...(asset.relatedInventory||[]).flatMap(x=>[x.name,x.code,x.type])].join(" "));
  return damText(query).split(/\s+/).filter(Boolean).every(term=>hay.includes(term));
}
function damScore(asset,context){
  if(!context)return 0;
  let score=asset.relatedToRecord===true?1000:0;
  if(asset.libraryRoot===context.libraryRoot)score+=10;
  if(context.libraryFolder&&damText(asset.libraryFolder)===damText(context.libraryFolder))score+=100;
  else if(context.libraryFolder&&damMatches(asset,context.libraryFolder))score+=60;
  if(context.recordCode&&damMatches(asset,context.recordCode))score+=40;
  if(context.category&&asset.category===context.category)score+=8;
  return score;
}
function damDuplicates(assets){const counts=new Map();const key=a=>a.sha256?"SHA:"+a.sha256:a.legacyEtag&&a.sizeBytes?"LEG:"+a.legacyEtag+":"+a.sizeBytes:"";for(const a of assets){const k=key(a);if(k)counts.set(k,(counts.get(k)||0)+1)}return assets.map(a=>({...a,isKnownDuplicate:!!key(a)&&counts.get(key(a))>1,duplicateCount:counts.get(key(a))||1}))}
function damFavorites(){try{return JSON.parse(localStorage.getItem("skandi-dam-device-favorites")||"[]").filter(x=>typeof x==="string")}catch(_){return []}}
function damEditDraft(asset){return {displayName:asset.displayName||asset.originalName||"",libraryRoot:asset.libraryRoot||"SKANDI",libraryFolder:asset.libraryFolder||"",librarySubfolder:asset.librarySubfolder||"",category:asset.category||"",tags:(asset.tags||[]).join(", "),altText:asset.altText||"",caption:asset.caption||"",credit:asset.credit||""}}
function damLocation(asset){return [asset.libraryRoot,asset.libraryFolder,...String(asset.librarySubfolder||"").split("/").map(v=>v.trim()).filter(Boolean)].filter(Boolean)}
function damFolderChildren(assets,path){
  const children=new Map();
  for(const asset of assets){const loc=damLocation(asset);if(loc.length<=path.length||!path.every((v,i)=>loc[i]===v))continue;const key=loc[path.length];children.set(key,(children.get(key)||0)+1)}
  return [...children].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}));
}
function AssetLibraryModal({context,onClose,onSelect,onMany,manageOnly=false,setBusy,setToast}){
  const [assets,setAssets]=useState([]),[search,setSearch]=useState("");
  const [folderPath,setFolderPath]=useState([]),[fileView,setFileView]=useState(manageOnly?"list":"grid");
  const [root,setRoot]=useState(context?.libraryRoot||"SKANDI"),[folder,setFolder]=useState(context?.libraryFolder||""),[subfolder,setSubfolder]=useState(context?.librarySubfolder||""),[category,setCategory]=useState(context?.category||"");
  const [visibility,setVisibility]=useState(manageOnly?"":context?.visibility||"PUBLIC"),[assetType,setAssetType]=useState(context?.assetType||""),[uploadVisibility,setUploadVisibility]=useState(context?.visibility||"PUBLIC");
  const [browse,setBrowse]=useState(manageOnly?"all":"recommended"),[collection,setCollection]=useState(""),[orientation,setOrientation]=useState(""),[favorites,setFavorites]=useState(damFavorites),[selected,setSelected]=useState([]),[edit,setEdit]=useState(null),[editDraft,setEditDraft]=useState({}),[canWrite,setCanWrite]=useState(false),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState(""),[showUpload,setShowUpload]=useState(false),[dimensions,setDimensions]=useState(null),[usage,setUsage]=useState(null);
  const detailGeneration=useRef(0);
  const [file,setFile]=useState(null),[hash,setHash]=useState(""),[dup,setDup]=useState(null),[uploading,setUploading]=useState(false),[page,setPage]=useState(1);
  const fileSelection=useRef(0),loadGeneration=useRef(0);
  const [bulkFiles,setBulkFiles]=useState([]),[bulkReport,setBulkReport]=useState([]),[bulkProgress,setBulkProgress]=useState("");
  const locked=!!context?.lockedContext;
  function selectAsset(asset){
    if(context?.visibility==="PUBLIC"&&(asset.visibility!=="PUBLIC"||!asset.publicUrl)){setToast("This file is private and cannot be used on a public page. Choose a public asset.",true);return false}
    if(context?.assetType==="IMAGE"&&asset.assetType!=="IMAGE"){setToast("Choose an image for this field.",true);return false}
    if(context?.assetType==="VIDEO"&&(asset.assetType!=="VIDEO"||!/^https:\/\/[^/?#@\\\s]+\/[^?#\\\s]+\.(mp4|webm)$/i.test(asset.publicUrl))){
      setToast("Choose a public MP4 or WebM video.",true);return false
    }
    if(onSelect)onSelect(asset);
    return true
  }
  async function load(){
    const generation=++loadGeneration.current;setLoading(true);setLoadError("");
    try{
      let offset=0;const rows=new Map();
      for(let count=0;count<100;count++){
        const r=await request("INVENTORY_ASSET_LIST",{visibility:visibility||undefined,assetType:assetType||undefined,workspace:true,contextRecordId:context?.contextRecordId||undefined,limit:250,offset});
        if(generation!==loadGeneration.current)return;
        if(!Array.isArray(r.assets))throw new Error("Incomplete asset response.");
        const prior=rows.size;for(const a of r.assets)if(a.id)rows.set(a.id,a);
        setCanWrite(r.organization?.canWrite===true);
        if(!r.hasMore){setAssets(damDuplicates([...rows.values()]));setPage(1);setSelected(old=>old.filter(id=>rows.has(id)));return;}
        if(!Number.isInteger(r.nextOffset)||r.nextOffset<=offset||rows.size===prior)throw new Error("Asset pagination could not be confirmed.");
        offset=r.nextOffset;
      }
      throw new Error("Asset list exceeds the review window.");
    }catch(e){if(generation===loadGeneration.current){setLoadError(e.message);setToast(e.message,true)}}
    finally{if(generation===loadGeneration.current)setLoading(false)}
  }
  useEffect(()=>{load();return()=>{loadGeneration.current++}},[visibility,assetType]);
  function toggleFavorite(asset){setFavorites(old=>{const next=old.includes(asset.id)?old.filter(id=>id!==asset.id):[...old,asset.id];try{localStorage.setItem("skandi-dam-device-favorites",JSON.stringify(next))}catch(_){}return next})}
  function toggleSelected(asset,checked){setSelected(old=>checked?[...new Set([...old,asset.id])].slice(0,24):old.filter(id=>id!==asset.id))}
  async function showDetails(asset){const token=++detailGeneration.current;setEdit([asset]);setEditDraft(damEditDraft(asset));setDimensions(null);setUsage({loading:true});try{const r=await request("INVENTORY_ASSET_DETAILS",{assetId:asset.id});if(token!==detailGeneration.current)return;if(r.asset?.id!==asset.id)throw new Error("Asset details response did not match.");setUsage(r)}catch(e){if(token===detailGeneration.current)setUsage({error:e.message})}}
  function showBulk(){detailGeneration.current++;setUsage(null);const list=assets.filter(a=>selected.includes(a.id));if(!list.length)return;if(list.length===1){void showDetails(list[0]);return;}setEdit(list);setEditDraft({...damEditDraft(list[0]),tags:"",category:"",altText:"",caption:"",credit:"",move:false});setDimensions(null)}
  function updateEdit(key,value){setEditDraft(old=>({...old,[key]:value}))}
  async function saveDetails(){
    if(!edit?.length||!canWrite)return;
    const single=edit.length===1, d=editDraft;
    const meta={};if(single){for(const key of ["category","altText","caption","credit"])meta[key]=d[key];meta.tags=d.tags.split(",").map(x=>x.trim()).filter(Boolean);if(dimensions)Object.assign(meta,dimensions)}
    else{if(d.category)meta.category=d.category;if(d.tags.trim())meta.tags=d.tags.split(",").map(x=>x.trim()).filter(Boolean)}
    const items=edit.map(a=>({assetId:a.id,expectedUpdatedAt:a.updatedAt,...(single?{displayName:d.displayName}:{}),metadata:single?meta:{...meta,...(meta.tags?{tags:[...new Set([...(a.tags||[]),...meta.tags])]}:{})}}));
    const move=d.move===true||(single&&["libraryRoot","libraryFolder","librarySubfolder"].some(k=>d[k]!==String(edit[0][k]||"")));
    const location=move?{libraryRoot:d.libraryRoot,libraryFolder:d.libraryFolder,librarySubfolder:d.librarySubfolder}:null;
    try{setUploading(true);const result=await request("INVENTORY_ASSET_ORGANIZE_BATCH",{assets:items,location});if(!Array.isArray(result.assets)||!Array.isArray(result.failures)||result.assets.length+result.failures.length!==items.length)throw new Error("Asset update could not be confirmed. Refresh.");
      const updated=new Map(result.assets.map(a=>[a.id,a]));setAssets(old=>damDuplicates(old.map(a=>updated.get(a.id)||a)));setSelected(old=>old.filter(id=>!updated.has(id)));
      if(result.failures.length){setEdit(null);setToast(updated.size+" saved; "+result.failures.length+" require review. Reopen failed assets from the refreshed selection.",true)}
      else{setEdit(null);setToast(updated.size+" asset(s) updated. File links unchanged.")}
      await load();
    }catch(e){setToast(e.message,true)}finally{setUploading(false)}
  }
  async function chooseFile(f){
    const selection=++fileSelection.current;setFile(f||null);setDup(null);setHash("");if(!f){setUploading(false);return}
    try{setUploading(true);const digest=await sha256File(f);if(selection!==fileSelection.current)return;setHash(digest);const r=await request("INVENTORY_ASSET_CHECK_DUPLICATE",{sha256:digest,sizeBytes:f.size,mimeType:f.type,originalName:f.name});
      if(selection!==fileSelection.current)return;
      if((r.exactDuplicates||[]).length)setDup({exact:r.exactDuplicates,possible:[]});else if((r.possibleLegacyDuplicates||[]).length)setDup({exact:[],possible:r.possibleLegacyDuplicates})}
    catch(e){if(selection===fileSelection.current)setToast(e.message,true)}finally{if(selection===fileSelection.current)setUploading(false)}
  }
  async function openAsset(asset){
    try{
      if(asset.publicUrl){window.open(asset.publicUrl,"_blank","noopener,noreferrer");return}
      const result=await request("INVENTORY_ASSET_ACCESS_URL",{assetId:asset.id,expiresIn:600});
      if(result.url)window.open(result.url,"_blank","noopener,noreferrer");
    }catch(e){setToast(e.message,true)}
  }
  async function upload(allowPossibleDuplicate=false){
    if(!file)return setToast("Choose a file first.",true);if(context?.assetType==="VIDEO"&&!["video/mp4","video/webm"].includes(file.type))return setToast("Choose an MP4 or WebM.",true);if(!manageOnly&&context?.assetType==="IMAGE"&&!file.type.startsWith("image/"))return setToast("Choose an image file.",true);if(!root||!folder)return setToast("Choose an Asset Library root and folder.",true);
    try{setUploading(true);setBusy("Uploading to SKANDI Asset Library…");const digest=await sha256File(file);
      const prep=await request("INVENTORY_ASSET_PREPARE_UPLOAD",{file:{name:file.name,type:file.type,size:file.size},sha256:digest,visibility:uploadVisibility,assetType:manageOnly?undefined:context?.assetType||undefined,libraryRoot:root,libraryFolder:folder,librarySubfolder:subfolder,category,brand:context?.brand||"SKANDI",system:context?.system||"Inventory Control",contextSystem:context?.contextSystem||"Inventory Control",contextRecordType:context?.contextRecordType||"",contextRecordId:context?.contextRecordId||"",fieldName:context?.fieldName||"",role:context?.role||category,allowPossibleDuplicate});
      if(prep.duplicate){setDup({exact:prep.exactDuplicates||[],possible:[]});return}if(prep.needsReview){setDup({exact:[],possible:prep.possibleLegacyDuplicates||[]});return}
      const response=await fetch(prep.upload.signedUrl,{method:"PUT",headers:{"content-type":file.type,"cache-control":`max-age=${prep.upload.cacheControl||3600}`,"x-upsert":"false"},body:file});
      if(!response.ok)throw new Error(`Asset upload failed (${response.status}).`);
      const done=await request("INVENTORY_ASSET_FINALIZE_UPLOAD",{requestId:prep.requestId});if(!done.asset)throw new Error("Asset uploaded but could not be registered.");
      setToast(done.duplicate?"That file already existed. Reusing the existing asset.":"Asset uploaded and registered.");await load();
      if(!manageOnly&&onSelect){if(selectAsset(done.asset))onClose()}else{setFile(null);setHash("");setDup(null)}
    }catch(e){setToast(e.message,true)}finally{setBusy("");setUploading(false)}
  }
  async function uploadBatch(){
    if(!bulkFiles.length)return setToast("Choose files or a folder first.",true);
    if(!root)return setToast("Choose a library root first.",true);
    const results=[];setUploading(true);setBulkReport([]);
    try{
      for(let i=0;i<bulkFiles.length;i++){
        const f=bulkFiles[i],relative=String(f.webkitRelativePath||f.name),parts=relative.split("/");parts.pop();
        const destinationFolder=folder||parts.shift()||"",destinationSubfolder=[subfolder,...parts].filter(Boolean).join(" / ");
        setBulkProgress(`Uploading ${i+1} of ${bulkFiles.length}: ${relative}`);
        try{
          if(!destinationFolder)throw new Error("Choose a destination folder before uploading individual files.");
          if(context?.assetType==="VIDEO"&&!["video/mp4","video/webm"].includes(f.type))throw new Error("Choose an MP4 or WebM.");
          if(!manageOnly&&context?.assetType==="IMAGE"&&!f.type.startsWith("image/"))throw new Error("This field accepts images only.");
          if(destinationSubfolder.length>500)throw new Error("Folder path exceeds the library limit.");
          const digest=await sha256File(f);
          const prep=await request("INVENTORY_ASSET_PREPARE_UPLOAD",{file:{name:f.name,type:f.type,size:f.size},sha256:digest,visibility:uploadVisibility,assetType:manageOnly?undefined:context?.assetType||undefined,libraryRoot:root,libraryFolder:destinationFolder,librarySubfolder:destinationSubfolder,category:category||"General",brand:"SKANDI",system:"Inventory Control",contextSystem:"Inventory Control"});
          if(prep.duplicate){results.push({name:relative,status:"Skipped: exact file already exists"});continue}
          if(prep.needsReview){results.push({name:relative,status:"Skipped: possible duplicate requires individual review"});continue}
          if(!prep.upload?.signedUrl)throw new Error("Upload was not prepared.");
          const response=await fetch(prep.upload.signedUrl,{method:"PUT",headers:{"content-type":f.type,"cache-control":`max-age=${prep.upload.cacheControl||3600}`,"x-upsert":"false"},body:f});
          if(!response.ok)throw new Error(`Upload failed (${response.status}).`);
          const done=await request("INVENTORY_ASSET_FINALIZE_UPLOAD",{requestId:prep.requestId});
          if(!done.asset)throw new Error("Upload completed but registration was not confirmed.");
          results.push({name:relative,status:done.duplicate?"Skipped: exact file already exists":"Uploaded"});
        }catch(e){results.push({name:relative,status:`Failed: ${e.message||"Unknown error"}`})}
        setBulkReport([...results]);
      }
      setBulkReport([...results]);setToast(`Batch finished: ${results.filter(r=>r.status==="Uploaded").length} uploaded, ${results.filter(r=>r.status!=="Uploaded").length} require review.`);await load();
    }finally{setBulkProgress("");setUploading(false)}
  }
  const collections=[...new Set(assets.flatMap(a=>a.collections?.length?a.collections:[a.libraryRoot]).filter(Boolean))].sort();
  const children=damFolderChildren(assets,folderPath);
  const destinations=[...new Set(assets.map(a=>JSON.stringify(damLocation(a))).filter(value=>JSON.parse(value).length>=2))].sort();
  const filtered=assets.filter(a=>{const loc=damLocation(a);return (!folderPath.length||folderPath.every((v,i)=>loc[i]===v)&&(search.trim()||browse!=="all"||loc.length===folderPath.length))&&damMatches(a,search)&&(!collection||(a.collections||[a.libraryRoot]).includes(collection))&&(!orientation||a.orientation===orientation)&&
    (browse!=="favorites"||favorites.includes(a.id))&&(browse!=="unclassified"||!(a.tags||[]).length)&&(browse!=="duplicates"||a.isKnownDuplicate)});
  filtered.sort((a,b)=>browse==="recommended"?damScore(b,context)-damScore(a,context)||String(b.createdAt||"").localeCompare(String(a.createdAt||"")):browse==="recent"?String(b.createdAt||"").localeCompare(String(a.createdAt||"")):String(a.displayName).localeCompare(String(b.displayName),undefined,{numeric:true}));
  const pageSize=24,totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)),safePage=Math.min(page,totalPages),pageAssets=filtered.slice((safePage-1)*pageSize,safePage*pageSize);
  const modeOptions=[["recommended","Recommended"],["all","All assets"],["recent","Recent"],["favorites","Favorites (device)"],["unclassified","Untagged"],["duplicates","Duplicate review"]];
  return html`<${Modal} title=${manageOnly?"SKANDI Asset Manager":"Choose asset"} onClose=${onClose} wide=${true}>
    <div className="dam-workspace">
      ${window.SkandiAssetStudio&&context?.assetType!=="VIDEO"&&visibility!=="PRIVATE"&&(!context?.assetType||context.assetType==="IMAGE")?html`<div className="toolbar"><button type="button" className="btn primary" disabled=${loading||!!loadError} onClick=${()=>window.SkandiAssetStudio.open({
        assets,canWrite,context,refresh:load,pick:manageOnly?null:selectAsset,multiple:onMany,
        replace:manageOnly&&canWrite?reviewInventoryReplacement:null,
        call:(key,payload)=>request("INVENTORY_ASSET_"+({studio:"STUDIO",prepare:"PREPARE_UPLOAD",finalize:"FINALIZE_UPLOAD",organize:"ORGANIZE_BATCH",details:"DETAILS"})[key],payload)
      })}>Image studio</button><span className="sub">Compare, organize and prepare public images</span></div>`:null}
      ${context?.libraryFolder&&!manageOnly?html`<div className="notice">Selecting for <b>${context.libraryFolder}</b> · ${entryRoleLabel(context.role||"GALLERY")}. All eligible images remain searchable.</div>`:null}
      <div className="dam-search"><input className="input" type="search" aria-label="Search entire asset library" value=${search} onInput=${e=>{setSearch(e.target.value);setPage(1)}} placeholder="Search names, locations, codes, tags…"/><button className="btn" onClick=${load}>Refresh</button>${canWrite?html`<button className="btn primary" onClick=${()=>setShowUpload(!showUpload)}>${showUpload?"Hide upload":"Upload files"}</button>`:null}</div>
      <div className="dam-tabs">${modeOptions.filter(([key])=>key!=="recommended"||!manageOnly).map(([key,label])=>html`<button className=${"btn "+(browse===key?"primary":"")} aria-pressed=${browse===key} onClick=${()=>{setBrowse(key);setPage(1)}}>${label}</button>`)}</div>
      <div className="toolbar"><button className="btn small" type="button" onClick=${()=>{setFolderPath([]);setPage(1)}}>All files</button>${folderPath.map((part,i)=>html`<button key=${i} className="btn small" type="button" onClick=${()=>{setFolderPath(folderPath.slice(0,i+1));setPage(1)}}>${part}</button>`)}<${Field} label="View" type="select" options=${[{value:"list",label:"Details list"},{value:"grid",label:"Thumbnails"}]} value=${fileView} onChange=${setFileView}/></div>
      ${children.length?html`<div className="toolbar" style=${{flexWrap:"wrap"}}>${children.map(([name,count])=>html`<button key=${name} className="btn" type="button" onClick=${()=>{setFolderPath([...folderPath,name]);setBrowse("all");setSearch("");setPage(1);const next=[...folderPath,name];setRoot(next[0]||"SKANDI");setFolder(next[1]||"");setSubfolder(next.slice(2).join(" / "))}}>▰ ${name} · ${count}</button>`)}</div>`:null}
      <div className="dam-filters"><${Field} label="Collection" type="select" options=${[{value:"",label:"All collections"},...collections]} value=${collection} onChange=${v=>{setCollection(v);setPage(1)}}/><${Field} label="Orientation" type="select" options=${[{value:"",label:"Any orientation"},"Landscape","Portrait","Square","Unknown"]} value=${orientation} onChange=${v=>{setOrientation(v);setPage(1)}}/>
      ${manageOnly?html`<${Field} label="Access" type="select" options=${[{value:"",label:"All permitted"},"PUBLIC","PRIVATE"]} value=${visibility} onChange=${setVisibility}/><${Field} label="File type" type="select" options=${[{value:"",label:"All files"},"IMAGE","DOCUMENT","VIDEO","AUDIO","FORM","OTHER"]} value=${assetType} onChange=${setAssetType}/>`:null}</div>
      ${canWrite?html`<div className="toolbar"><button className="btn" disabled=${!selected.length||uploading} onClick=${showBulk}>Edit / move ${selected.length} selected</button><button className="btn" onClick=${()=>setSelected([])}>Clear selection</button></div>`:null}
      ${edit?html`<div className="dam-detail card panel"><div className="paneltitle"><b>${edit.length===1?"Asset details":edit.length+" selected assets"}</b><button className="btn small" disabled=${uploading} onClick=${()=>{detailGeneration.current++;setEdit(null);setUsage(null)}}>Close</button></div>
        ${edit.length===1?html`<div className="dam-preview">${edit[0].assetType==="IMAGE"&&edit[0].publicUrl?html`<img src=${edit[0].publicUrl} onLoad=${e=>{const w=e.target.naturalWidth,h=e.target.naturalHeight;if(w&&h)setDimensions({widthPx:w,heightPx:h})}} alt=${editDraft.altText||editDraft.displayName}/>`:null}<div>${edit[0].assetCode} · ${humanBytes(edit[0].sizeBytes)} · ${edit[0].visibility}<p>${dimensions?dimensions.widthPx+" × "+dimensions.heightPx:edit[0].widthPx?edit[0].widthPx+" × "+edit[0].heightPx:"Dimensions not recorded"}</p><button className="btn" onClick=${()=>openAsset(edit[0])}>Open original</button></div></div>`:null}
        ${edit.length===1&&usage?html`<details><summary>Registered usage ${usage.loading?"· Loading":usage.error?"· Unavailable":usage.usageVisible?`· ${usage.usages?.length||0}${usage.usageTruncated?"+":""}`:"· Restricted"}</summary>${usage.error?html`<p role="alert">${usage.error}</p>`:usage.usageVisible?html`<p className="sub">Registered references only; historical URL use may not be recorded.</p>${(usage.usages||[]).map(u=>html`<div className="sub">${u.system} · ${u.record_type||"General"} · ${u.usage_role||u.field_name||"Asset"}</div>`)}`:null}</details>`:null}
        ${canWrite?html`<div className="formgrid"><${Field} label="Display name" value=${editDraft.displayName} disabled=${edit.length!==1} onChange=${v=>updateEdit("displayName",v)}/><${Field} label="Subject / category" value=${editDraft.category} onChange=${v=>updateEdit("category",v)}/><${Field} label=${edit.length===1?"Tags (comma separated)":"Add tags (comma separated)"} value=${editDraft.tags} onChange=${v=>updateEdit("tags",v)}/>${edit.length===1?html`<${Field} label="Alternative text" value=${editDraft.altText} onChange=${v=>updateEdit("altText",v)}/><${Field} label="Caption" value=${editDraft.caption} onChange=${v=>updateEdit("caption",v)}/><${Field} label="Credit (not permission)" value=${editDraft.credit} onChange=${v=>updateEdit("credit",v)}/>`:null}
        <label><input type="checkbox" checked=${!!editDraft.move} onChange=${e=>updateEdit("move",e.target.checked)}/> Move to another logical folder</label>${editDraft.move?html`<${Field} label="Choose existing destination (optional)" type="select" options=${[{value:"",label:"Enter a folder below"},...destinations.map(value=>({value,label:JSON.parse(value).join(" / ")}))]} value=${destinations.includes(JSON.stringify([editDraft.libraryRoot,editDraft.libraryFolder,...String(editDraft.librarySubfolder||"").split("/").map(v=>v.trim()).filter(Boolean)]))?JSON.stringify([editDraft.libraryRoot,editDraft.libraryFolder,...String(editDraft.librarySubfolder||"").split("/").map(v=>v.trim()).filter(Boolean)]):""} onChange=${value=>{if(!value)return;const parts=JSON.parse(value);setEditDraft(old=>({...old,libraryRoot:parts[0],libraryFolder:parts[1],librarySubfolder:parts.slice(2).join(" / ")}))}}/><${Field} label="Library collection" type="select" options=${ASSET_ROOTS} value=${editDraft.libraryRoot} onChange=${v=>updateEdit("libraryRoot",v)}/><${Field} label="Folder" value=${editDraft.libraryFolder} onChange=${v=>updateEdit("libraryFolder",v)}/><${Field} label="Subfolders" value=${editDraft.librarySubfolder} onChange=${v=>updateEdit("librarySubfolder",v)}/>`:null}</div><button className="btn primary" disabled=${uploading} onClick=${saveDetails}>Save changes</button><p className="sub">Renaming, tags and logical moves never change the original file URL. Use collection:Name tags to add virtual collections.</p>`:null}
      </div>`:null}
      <div className="paneltitle"><span>${loading?"Loading library…":filtered.length+" assets"}</span><span className="sub">${browse==="recommended"?"Ranked for current record":"Complete eligible library"}</span></div>
      ${loadError?html`<div role="alert" className="notice warn">${loadError} <button className="btn" onClick=${load}>Retry</button></div>`:null}
      <${Pagination} page=${safePage} totalPages=${totalPages} total=${filtered.length} pageSize=${pageSize} onPage=${setPage}/>
      ${pageAssets.length&&fileView==="list"?html`<div className="tablewrap"><table className="table"><thead><tr>${canWrite?html`<th>Select</th>`:null}<th>Name</th><th>Size</th><th>Modified</th><th>Access</th><th>Actions</th></tr></thead><tbody>${pageAssets.map(a=>html`<tr key=${a.id}>${canWrite?html`<td><input type="checkbox" aria-label=${"Select "+a.displayName} checked=${selected.includes(a.id)} onChange=${e=>toggleSelected(a,e.target.checked)}/></td>`:null}<td><b>${a.displayName||a.originalName}</b><small className="sub" style=${{display:"block"}}>${damLocation(a).join(" / ")}</small></td><td>${humanBytes(a.sizeBytes)}</td><td>${String(a.updatedAt||"").slice(0,10)||"—"}</td><td>${a.visibility}</td><td><div className="toolbar"><button className="btn small" onClick=${()=>openAsset(a)}>Open</button>${canWrite?html`<button className="btn small" onClick=${()=>showDetails(a)}>Rename / move</button>`:null}${!manageOnly?html`<button className="btn small primary" onClick=${()=>selectAsset(a)}>Use</button>`:null}<button className="btn small" aria-pressed=${favorites.includes(a.id)} onClick=${()=>toggleFavorite(a)}>${favorites.includes(a.id)?"★":"☆"}</button></div></td></tr>`)}</tbody></table></div>`:pageAssets.length?html`<div className="assetgrid dam-grid">${pageAssets.map(a=>html`<${AssetCard} key=${a.id} asset=${a} onUse=${selectAsset} onOpen=${openAsset} onManage=${showDetails} onFavorite=${toggleFavorite} favorite=${favorites.includes(a.id)} onCheck=${canWrite?toggleSelected:null} checked=${selected.includes(a.id)} manageOnly=${manageOnly}/>`)}</div>`:!loading?html`<div className="empty">No files in this view. Open a folder or clear the search.</div>`:null}
      <${Pagination} page=${safePage} totalPages=${totalPages} total=${filtered.length} pageSize=${pageSize} onPage=${setPage}/>
    </div>
    ${showUpload&&canWrite?html`<div className="assetfilters"><${Field} label="Upload collection" type="select" options=${ASSET_ROOTS} value=${root} onChange=${setRoot}/><${Field} label="Upload folder" value=${folder} onChange=${setFolder}/><${Field} label="Subfolders (optional)" value=${subfolder} onChange=${setSubfolder}/><${Field} label="Subject / category" value=${category} onChange=${setCategory}/>${manageOnly?html`<${Field} label="Upload access" type="select" options=${["PUBLIC","PRIVATE"]} value=${uploadVisibility} onChange=${setUploadVisibility}/>`:null}</div>`:null}
    ${showUpload&&canWrite?html`<div className="assetsection"><div className="uploadzone"><strong>Bulk upload</strong><p className="sub">Choose files or a folder. Folder uploads retain the selected directory structure in the library. Empty folders are not included by the browser. Existing identical files are listed for review.</p><div className="field"><label>Files</label><input type="file" multiple onChange=${e=>{setBulkFiles(Array.from(e.target.files||[]));setBulkReport([])}}/></div><div className="field"><label>Folder and contents</label><input type="file" multiple webkitdirectory="" directory="" onChange=${e=>{setBulkFiles(Array.from(e.target.files||[]));setBulkReport([])}}/></div><p className="sub">${bulkFiles.length} files selected. ${folder?`Destination: ${root} / ${folder}`:`A folder selection will create its top-level folder under ${root}.`}</p><button className="btn cyan" disabled=${uploading||!bulkFiles.length} onClick=${uploadBatch}>Upload selected files</button>${bulkProgress?html`<p role="status">${bulkProgress}</p>`:null}${bulkReport.length?html`<details open><summary>Batch results (${bulkReport.length})</summary><div style=${{maxHeight:"180px",overflow:"auto"}}>${bulkReport.map(r=>html`<div className="sub">${r.name}: ${r.status}</div>`)}</div></details>`:null}</div></div>`:null}
    ${showUpload&&canWrite?html`<div className="assetsection"><div className="uploadzone"><strong>Upload only if the file is not already available</strong>
      ${manageOnly&&!locked?html`<div className="notice">Choose the business folder above, e.g. AIRLINES → British Airways or SKANDI → Marketing.</div>`:null}
      <input className="fileinput" type="file" accept=${context?.assetType==="VIDEO"?"video/mp4,video/webm":assetType==="IMAGE"?"image/*":undefined} onChange=${e=>chooseFile(e.target.files?.[0]||null)}/>
      ${file?html`<div><b>${file.name}</b> · ${humanBytes(file.size)} · ${file.type||"unknown type"}</div>`:null}${uploading?html`<div className="sub">Checking file and Asset Library…</div>`:null}
      ${dup?.exact?.length?html`<div className="dupbox"><b>Exact file already exists.</b><div className="sub">Upload is disabled. Use an existing asset with the required visibility.</div><div className="assetgrid" style=${{marginTop:"8px"}}>${dup.exact.map(a=>html`<${AssetCard} asset=${a} onUse=${selectAsset} onOpen=${openAsset} manageOnly=${manageOnly}/>` )}</div></div>`:null}
      ${dup?.possible?.length?html`<div className="dupbox"><b>Possible legacy duplicate found.</b><div className="sub">Check these older files before creating another copy.</div><div className="assetgrid" style=${{marginTop:"8px"}}>${dup.possible.map(a=>html`<${AssetCard} asset=${a} onUse=${selectAsset} onOpen=${openAsset} manageOnly=${manageOnly}/>` )}</div><div className="assetactions"><button className="btn" onClick=${()=>upload(true)}>I checked — upload as new anyway</button></div></div>`:null}
      ${file&&!dup?.exact?.length&&!dup?.possible?.length?html`<button className="btn cyan" disabled=${uploading} onClick=${()=>upload(false)}>Upload to ${uploadVisibility==="PRIVATE"?"Private":"Public"} Asset Library</button>`:null}
    </div></div>`:null}
  <//>`
}
function AssetField({label,value,assetId,context,onSelect,setBusy,setToast,help=""}){
  const [open,setOpen]=useState(false);
  return html`<div className="field full"><label>${label}</label><div className="assetcurrent">${value?html`<div className="preview"><img src=${value} alt=${label}/></div>`:html`<div className="preview">No asset selected</div>`}
    <div className="toolbar"><button className="btn" onClick=${()=>setOpen(true)}>${value?"Replace / Browse Asset Library":"Browse Asset Library / Upload"}</button>${value?html`<span className="sub">${assetId?"Managed Asset Library file":"Legacy linked image — replace through Asset Library when edited"}</span>`:null}</div>${help?html`<small>${help}</small>`:null}</div>
    ${open?html`<${AssetLibraryModal} context=${context} onClose=${()=>setOpen(false)} onSelect=${a=>{onSelect(a);setOpen(false)}} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}
function AssetLibraryPanel({setBusy,setToast}){
  const [open,setOpen]=useState(true);
  return html`<div className="card panel"><div className="assetlibraryhero"><div><div className="eyebrow">SHARED ASSET MANAGER</div><div className="sectiontitle">SKANDI Asset Manager</div><div className="sub">Same files and management authority as Media Control. Use Media Control for moving whole folder trees and previewed bulk renaming.</div></div><button className="btn primary" onClick=${()=>setOpen(true)}>Browse and manage</button></div>
    ${open?html`<${AssetLibraryModal} context=${{libraryRoot:"SKANDI",libraryFolder:"",assetType:""}} manageOnly=${true} onClose=${()=>setOpen(false)} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}


const INVENTORY_MARKETS=[{code:"US",label:"United States"},{code:"SE",label:"Sweden"},{code:"NO",label:"Norway"},{code:"DK",label:"Denmark"},{code:"FI",label:"Finland"}];
function MarketSelector({value,onChange}){
  const selected=Array.isArray(value)?value:[],extra=selected.filter(code=>code!=="ALL"&&!INVENTORY_MARKETS.some(m=>m.code===code));
  const toggle=(code,checked)=>{if(code==="ALL"){onChange(checked?["ALL"]:[]);return}const next=selected.filter(x=>x!=="ALL"&&x!==code);onChange(checked?[...next,code]:next)};
  return html`<div className="field full"><label>Markets</label><small>Choose where this inventory may be offered. All markets overrides individual choices.</small><div className="toolbar" style=${{flexWrap:"wrap",gap:"12px"}}>${[{code:"ALL",label:"All markets"},...INVENTORY_MARKETS,...extra.map(code=>({code,label:`${code} (existing)`}))].map(m=>html`<label><input type="checkbox" checked=${selected.includes(m.code)} onChange=${e=>toggle(m.code,e.target.checked)}/> ${m.label}</label>`)}</div></div>`;
}
const TRANSLATABLE_FIELDS=["title","eyebrow","shortDescription","fullDescription","importantInformation",
  "seoTitle","seoDescription","highlights","included","notIncluded"];
function hasLocalizedText(value){
  return Array.isArray(value)?value.some(hasLocalizedText):typeof value==="string"&&Boolean(value.trim());
}
function translationFieldState(source,target,field){
  if(!hasLocalizedText(source[field]))return "NO_SOURCE";
  if(!hasLocalizedText(target[field]))return "MISSING";
  const snapshot=target.content?.translationReviewSource?.[field];
  if(snapshot===undefined)return "UNTRACKED";
  if(JSON.stringify(snapshot.target)!==JSON.stringify(target[field]))return "EDITED";
  return JSON.stringify(snapshot.source)===JSON.stringify(source[field])?"CURRENT":"CHANGED";
}
function inventoryTranslationInput(source,existing,fillMissing){
  return Object.fromEntries(TRANSLATABLE_FIELDS.filter(field=>
    hasLocalizedText(source[field])&&(fillMissing==="changed"?["MISSING","CHANGED"].includes(translationFieldState(source,existing,field)):!fillMissing||!hasLocalizedText(existing[field]))
  ).map(field=>[field,source[field]]));
}
function recordTranslationReview(rows,language){
  const all=(rows||[]).map(normalizeLocalized),source=all.find(x=>x.language==="EN")||{};
  return all.map(row=>row.language!==language?row:{...row,content:{...row.content,translationReviewSource:Object.fromEntries(TRANSLATABLE_FIELDS.filter(field=>hasLocalizedText(source[field])&&hasLocalizedText(row[field])).map(field=>[field,{source:source[field],target:row[field]}]))}});
}
function TranslationCoverage({rows,languages,lang,onSelect,onReview}){
  const all=(rows||[]).map(normalizeLocalized),source=all.find(x=>x.language==="EN")||{};
  const states=code=>TRANSLATABLE_FIELDS.map(field=>[field,translationFieldState(source,all.find(x=>x.language===code)||{},field)]);
  return html`<div className="smartgroup full"><div className="paneltitle">Translation coverage</div><small>Current means English source matches the last staff-confirmed editorial snapshot. Untracked legacy text is not presumed outdated.</small>
    <div className="ic-attention-summary">${[...new Set(languages||[])].filter(code=>code!=="EN").map(code=>{const active=states(code).filter(([,state])=>state!=="NO_SOURCE");return html`<div><button className="btn small" onClick=${()=>onSelect(code)}>${code}</button><b>${active.filter(([,state])=>state==="CURRENT").length}/${active.length}</b><span>${active.filter(([,state])=>state==="MISSING").length} missing · ${active.filter(([,state])=>state==="CHANGED").length} changed · ${active.filter(([,state])=>state==="UNTRACKED").length} untracked · ${active.filter(([,state])=>state==="EDITED").length} edited</span></div>`})}</div>
    ${lang!=="EN"?html`<div className="tablewrap"><table className="table"><tbody>${states(lang).filter(([,state])=>state!=="NO_SOURCE").map(([field,state])=>html`<tr><td>${prettyKey(field)}</td><td>${prettyKey(state)}</td></tr>`)}</tbody></table></div><button className="btn small" onClick=${onReview}>Confirm existing ${lang} content reviewed against English</button>`:null}
  </div>`;
}
function mergeInventoryTranslation(existing,input,translated,fillMissing){
  const next={...existing};
  for(const field of Object.keys(input)){
    if(!Object.prototype.hasOwnProperty.call(translated,field))throw new Error("Some content was not translated.");
    if(fillMissing!==true||!hasLocalizedText(existing[field]))next[field]=translated[field];
  }
  return next;
}
function InventoryTranslationActions({lang,busy,generate}){
  return html`<div className="toolbar">
    <button type="button" className="btn cyan" disabled=${busy} onClick=${()=>generate(true)}>${busy?"Translating…":`Fill missing ${lang} fields`}</button>
    <button type="button" className="btn" disabled=${busy} onClick=${()=>generate("changed")}>Translate missing / changed fields</button><button type="button" className="btn" disabled=${busy} onClick=${()=>generate(false)}>${`Regenerate ${lang} translation`}</button>
  </div>`;
}
function InventoryReadiness({record,requirements=[],catalog,onCatalog,capabilities=recordCapabilities(record)}){
  const publicNow=record.status==="PUBLISHED"&&record.active!==false&&record.customerVisible===true;
  const missing=requirements.filter(group=>!group.some(path=>{
    const value=getPath(record,path);
    if(path==="details.address"&&value&&typeof value==="object"){
      return [value.line1,value.lineOne,value.addressLine1,value.street].some(line=>typeof line==="string"&&!!line.trim());
    }
    return typeof value==="string"?!!value.trim():Number.isFinite(value);
  }));
  const tier=hotelTierForDisplay(record.details?.skandiTier,"");
  const mismatch=record.entityType==="HOTEL"&&tier&&(!catalog||catalog.catalogType!=="SKANDI_COLLECTION"||catalog.partnerTier!==tier)&&catalog?.clearLegacyTier!==true;
  return html`<section className="ic-readiness" aria-label="Record readiness">
    <div><b>${capabilities.content?"Publication":"Record lifecycle"}</b><span>${capabilities.content?(publicNow?"Public status selected":"Not public in this draft"):lifecycleLabel(record,capabilities)}</span></div>
    ${requirements.length?html`<div><b>Required fields</b><span>${missing.length?missing.map(group=>group.map(path=>prettyKey(path.split(".").pop())).join(" or ")).join(", "):"Complete"}</span></div>`:null}
    ${capabilities.catalog?html`<div><b>Catalog</b><span>${mismatch?"Tier needs reconciliation":catalog?.catalogType&&catalog.catalogType!=="NONE"?prettyKey(catalog.catalogType):"No catalog placement"}</span>${mismatch?html`<button className="btn small" onClick=${onCatalog}>Review placement</button>`:null}</div>`:null}
    ${capabilities.salesReview?html`<div><b>Sales settings</b><span>${record.operations?.requestOnly?"Request only":record.operations?.bookingAvailable?"Booking enabled in record — availability not checked":"Booking disabled"}</span></div>`:null}
  </section>`;
}
function inventoryEditorialRestoreTarget(change){
  if(change?.valueOmitted||change?.before===undefined)return null;
  const editablePaths=["name","code","slug","details.website","details.checkinTime","details.checkoutTime","details.officialStarRating","details.meetingPoint","details.terminal","details.vehicleCapacity"];
  if(editablePaths.includes(change.path)&&(change.before===null||typeof change.before==="string"||typeof change.before==="number"))
    return {path:change.path,value:change.before};
  const legacySeo={"seo.title":"seoTitle","seo.description":"seoDescription"}[change.path];
  const match=/^localized\.([A-Z]{2})\.([A-Za-z]+)$/.exec(change.path||"");
  const language=legacySeo?"EN":match?.[1], key=legacySeo||match?.[2];
  if(!language||!TRANSLATABLE_FIELDS.includes(key))return null;
  const list=["highlights","included","notIncluded"].includes(key);
  if(change.before!==null&&(list?!Array.isArray(change.before):typeof change.before!=="string"))return null;
  return {language,key,value:change.before??(list?[]:"")};
}
function restoreInventoryEditorialField(draft,change){
  const target=inventoryEditorialRestoreTarget(change);
  if(!target)return draft;
  const {language,key,value}=target;
  if(target.path){
    const record=clone(draft.record);
    setPath(record,target.path,value??"");
    return {...draft,record};
  }
  const rows=(draft.localizedContent||[]).map(normalizeLocalized);
  const index=rows.findIndex(row=>row.language===language);
  if(index<0)rows.push(normalizeLocalized({language,[key]:value}));
  else rows[index]={...rows[index],[key]:value};
  const seoKey=language==="EN"&&{seoTitle:"title",seoDescription:"description"}[key];
  return {...draft,localizedContent:rows,record:seoKey?{...draft.record,seo:{...draft.record.seo,[seoKey]:value}}:draft.record};
}
function inventoryInputLabel(event){
  const origin=event.payload?.inputOrigin;
  const staff=origin?.skId||event.agentName;
  if(origin?.kind==="MANUAL")return "Manual · "+(staff||"SK-ID unavailable");
  if(origin?.kind==="PROVIDER"){
    const source={DUFFEL:"Duffel",TIQETS:"Tiqets",FLEET_TEMPLATE:"Fleet template"}[origin.provider]||"Import";
    return staff?source+" · "+staff:source;
  }
  return event.agentName?event.agentName+" · Source not recorded":"Source not recorded";
}
function InventoryRecordHistory({recordId,onRestore}){
  const [events,setEvents]=useState([]),[state,setState]=useState("idle"),[error,setError]=useState("");
  const requestVersion=useRef(0);
  useEffect(()=>()=>{requestVersion.current++},[recordId]);
  async function load(){
    if(!recordId)return;
    const version=++requestVersion.current;setState("loading");setError("");
    try{const result=await request("INVENTORY_V9_GET_AUDIT",{entityId:recordId,limit:100});if(result?.ok!==true||!Array.isArray(result.audit))throw Error("Record history unavailable.");if(version===requestVersion.current){setEvents(result.audit);setState("loaded")}}
    catch(e){if(version===requestVersion.current){setError(e.message);setState("error")}}
  }
  const display=v=>v===null?"Not set":typeof v==="boolean"?(v?"Yes":"No"):typeof v==="string"?v:Array.isArray(v)?v.map(item=>typeof item==="string"?item:JSON.stringify(item)).join(" · "):"Not recorded";
  return html`<section className="smartgroup full"><div className="paneltitle"><span>Record change history</span><button type="button" className="btn small" disabled=${!recordId||state==="loading"} onClick=${load}>${state==="loading"?"Loading…":"Load / refresh history"}</button></div>
    <small>Only recorded changes are shown. Older audit events may not have field-level values.</small>
    ${error?html`<div className="notice bad" role="alert">${employeeErrorMessage(error)}</div>`:null}
    ${state==="loaded"&&!events.length?html`<div className="notice">No recorded events.</div>`:null}
    ${events.map(event=>html`<details key=${event.id} className="smartobject"><summary>${text(event.timestamp).slice(0,19).replace("T"," ")} UTC · ${employeeAuditAction(event.eventType)} · ${inventoryInputLabel(event)}</summary>
      <p>${employeeAuditMessage(event.message)}</p>
      ${Array.isArray(event.payload?.manualFields)&&event.payload.manualFields.length?html`<p><b>Entered manually · ${event.payload.inputOrigin?.skId||"SK-ID unavailable"}</b> · ${event.payload.manualFields.map(path=>prettyKey(path.split(".").pop())).join(", ")}</p>`:null}
      ${Array.isArray(event.payload?.inputFields)&&event.payload.inputFields.length?html`<p><b>Fields updated</b> · ${event.payload.inputFields.map(path=>prettyKey(path.split(".").pop())).join(", ")}</p>`:null}
      ${Array.isArray(event.payload?.fieldChanges)&&event.payload.fieldChanges.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Field</th><th>Before</th><th>After</th>${onRestore?html`<th>Action</th>`:null}</tr></thead><tbody>${event.payload.fieldChanges.map(change=>html`<tr><td>${change.path}</td><td>${display(change.before)}</td><td>${display(change.after)}</td>${onRestore?html`<td>${inventoryEditorialRestoreTarget(change)?html`<button className="btn small" onClick=${()=>{if(confirm("Use this earlier value in the current draft? Review the changed draft before saving."))onRestore(change)}}>Restore to draft</button>`:null}</td>`:null}</tr>`)}</tbody></table></div>`:html`<small>No field values recorded for this event.</small>`}</details>`)}
  </section>`;
}
const HOTEL_PREVIEW_SOURCE="https://raw.githubusercontent.com/skanditravels/SKANDI-TRAVELS/main/dist/hotel-list/index.html";

function InventoryHotelRendererPreview({draft,language,currency,device}){
  const [preview,setPreview]=useState({source:"",error:"",loading:false});
  const frame=useRef(null);
  const generation=useRef(0);
  const page=useRef(null);
  const timer=useRef(null);
  useEffect(()=>{
    function message(event){
      if(!frame.current||event.source!==frame.current.contentWindow)return;
      if(event.data?.type==="SKANDI_INVENTORY_HOTEL_PREVIEW_READY"&&page.current)
        frame.current.contentWindow.postMessage({type:"SKANDI_INVENTORY_HOTEL_PREVIEW",page:page.current},"*");
      if(event.data?.type==="SKANDI_INVENTORY_HOTEL_PREVIEW_RENDERED"){
        clearTimeout(timer.current);
        setPreview(old=>({...old,loading:false}));
      }
    }
    window.addEventListener("message",message);
    return ()=>{generation.current++;clearTimeout(timer.current);window.removeEventListener("message",message)};
  },[]);
  async function run(){
    const sequence=++generation.current;
    clearTimeout(timer.current);
    setPreview({source:"",error:"",loading:true});
    try{
      const record=draft.record;
      const [result,source]=await Promise.all([
        request("INVENTORY_V9_HOTEL_PREVIEW",{draft:{
          record:{id:record.id,entityType:record.entityType,name:record.name,slug:record.slug,parentEntityId:record.parentEntityId,details:record.details,seo:record.seo},
          localizedContent:draft.localizedContent,media:draft.media,relations:draft.relations,catalog:draft.catalog
        },language,currency}),
        fetch(HOTEL_PREVIEW_SOURCE,{credentials:"omit",signal:AbortSignal.timeout(10000)}).then(response=>{
          if(!response.ok)throw new Error("Published hotel renderer is unavailable.");
          return response.text();
        })
      ]);
      if(sequence!==generation.current)return;
      if(result?.ok!==true||!result.page||!source.includes("SKANDI_INVENTORY_HOTEL_PREVIEW_READY"))throw new Error("The active hotel renderer does not support staff preview yet.");
      page.current=result.page;
      setPreview({source:source.replace(/<head>/i,'<head><meta name="skandi-inventory-hotel-preview" content="true">'),error:"",loading:true});
      timer.current=setTimeout(()=>{if(sequence===generation.current)setPreview({source:"",loading:false,error:"The hotel preview did not load. Try again."})},12000);
    }catch(error){
      if(sequence===generation.current)setPreview({source:"",error:employeeErrorMessage(error.message),loading:false});
    }
  }
  return html`<div className="ic-hotel-renderer">
    <button type="button" className="btn small" disabled=${preview.loading} onClick=${run}>${preview.source?"Refresh hotel preview":"Load hotel preview"}</button>
    ${preview.loading?html`<span role="status"> Loading hotel preview…</span>`:null}
    ${preview.error?html`<p className="notice warn" role="alert">${preview.error}</p>`:null}
    ${preview.source?html`<iframe ref=${frame} title="Staff-only hotel detail preview" className=${device} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc=${preview.source}></iframe>`:null}
  </div>`;
}

const TRAVEL_INFO_PREVIEW_SOURCE="https://raw.githubusercontent.com/skanditravels/SKANDI-TRAVELS/main/dist/travel-info/index.html";
function InventoryTravelInfoRendererPreview({draft,language,device,walk}){
  const [preview,setPreview]=useState({source:"",error:"",loading:false});
  const frame=useRef(null),generation=useRef(0),payload=useRef(null),timer=useRef(null);
  useEffect(()=>{
    function message(event){
      if(!frame.current||event.source!==frame.current.contentWindow)return;
      if(event.data?.type==="SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_READY"&&payload.current)
        frame.current.contentWindow.postMessage({type:"SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW",payload:payload.current},"*");
      if(event.data?.type==="SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_RENDERED"){
        clearTimeout(timer.current);setPreview(old=>({...old,loading:false}));
      }
    }
    window.addEventListener("message",message);
    return ()=>{generation.current++;clearTimeout(timer.current);window.removeEventListener("message",message)};
  },[]);
  async function run(){
    const sequence=++generation.current;
    clearTimeout(timer.current);payload.current=null;setPreview({source:"",error:"",loading:true});
    try{
      const record=draft?.record;
      const [result,source]=await Promise.all([
        walk?{ok:true,payload:{language,initialSection:"walkaround",bundle:walk}}:request("INVENTORY_V9_TRAVEL_INFO_PREVIEW",{draft:{record:{id:record.id,entityType:record.entityType,name:record.name,code:record.code,slug:record.slug,details:record.details},
          localizedContent:draft.localizedContent,media:draft.media},language}),
        fetch(TRAVEL_INFO_PREVIEW_SOURCE,{credentials:"omit",signal:AbortSignal.timeout(10000)}).then(response=>{
          if(!response.ok)throw Error("Travel Info renderer is unavailable.");
          return response.text();
        })
      ]);
      if(sequence!==generation.current)return;
      if(result?.ok!==true||!result.payload||!source.includes("SKANDI_INVENTORY_TRAVEL_INFO_PREVIEW_READY")||!/<head>/i.test(source))
        throw Error("The generated Travel Info renderer does not support this preview yet.");
      payload.current=result.payload;
      setPreview({source:source.replace(/<head>/i,'<head><meta name="skandi-inventory-travel-info-preview" content="true">'),error:"",loading:true});
      timer.current=setTimeout(()=>{if(sequence===generation.current){payload.current=null;setPreview({source:"",loading:false,error:"The Travel Info preview did not load. Try again."})}},12000);
    }catch(error){if(sequence===generation.current)setPreview({source:"",error:employeeErrorMessage(error.message),loading:false})}
  }
  return html`<div className="ic-hotel-renderer">
    <p className="sub">${walk?"Test the route with the Travel Info renderer. Refresh after edits. This preview cannot open My Trips or publish changes.":"Actual Travel Info product renderer. Live services and navigation are disabled. Linked transfer discovery and provider information are not simulated."}</p>
    <button type="button" className="btn small" disabled=${preview.loading} onClick=${run}>${preview.source?"Refresh Travel Info preview":"Load Travel Info preview"}</button>
    ${preview.loading?html`<span role="status"> Loading Travel Info preview…</span>`:null}
    ${preview.error?html`<p className="notice warn" role="alert">${preview.error}</p>`:null}
    ${preview.source?html`<iframe ref=${frame} title=${walk?"Walkaround simulator":"Staff-only Travel Info product guide preview"} className=${device} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc=${preview.source}></iframe>`:null}
  </div>`;
}
function AirlineFidsPreview({record,media}){
  const [device,setDevice]=useState("desktop"),[direction,setDirection]=useState("departures");
  const board=useRef(null),arrivals=direction==="arrivals";
  const airportFids=window.SKANDI_AIRPORT_FIDS;
  const assigned=mediaInSlot(media,["FIDS_LOGO"]),regular=mediaInSlot(media,["LOGO","THUMBNAIL","ICON"]);
  const code=text(record.details?.iataCode||record.details?.iata||record.code).trim().toUpperCase();
  const name=record.name||code||"Airline";
  const fidsUrl=safeUrl(assigned?.url),logo=safeUrl(regular?.url);
  const labels=airportFids?.labels("EN",arrivals)||{};
  const markup=airportFids?.carrier({code,name,fidsLogo:fidsUrl,logo,color:record.details?.primaryColor});
  useEffect(()=>{if(board.current&&airportFids)airportFids.bindCarrierImages(board.current)},[markup]);
  if(!airportFids)return html`<div className="notice warn">FIDS preview renderer is unavailable. Reload Inventory Control.</div>`;
  const examples=[{time:"09:35",place:"STOCKHOLM/ARN",flight:(code||"XX")+"123",codeshare:"—",terminal:"5",remarks:arrivals?"LANDED":"BOARDING",facility:arrivals?"4":"F26",tone:arrivals?"flap-ok":"flap-warn"},{time:"11:20",place:"LONDON/LHR",flight:(code||"XX")+"456",codeshare:"—",terminal:"2",remarks:arrivals?"ON TIME":"DELAYED 11:45",facility:arrivals?"7":"B12",tone:arrivals?"flap-ok":"flap-warn"}];
  return html`<section className="card panel ic-fids-preview"><div className="paneltitle">FIDS screen preview</div>
    <p className="sub">Illustrative flights only — not live flight information. This preview uses the current unsaved media selection and the shared customer board stylesheet.</p>
    <div className="toolbar"><button type="button" className="btn small" aria-pressed=${device==="desktop"} onClick=${()=>setDevice("desktop")}>Desktop</button><button type="button" className="btn small" aria-pressed=${device==="mobile"} onClick=${()=>setDevice("mobile")}>Mobile</button><button type="button" className="btn small" aria-pressed=${!arrivals} onClick=${()=>setDirection("departures")}>Departures</button><button type="button" className="btn small" aria-pressed=${arrivals} onClick=${()=>setDirection("arrivals")}>Arrivals</button></div>
    <p className="sub">${fidsUrl?"Selected FIDS logo — takes precedence after publication.":logo?"No FIDS logo selected; showing existing airline artwork. Live boards may prefer Brandfetch.":"No FIDS logo selected; showing the airline code. Live boards may use a provider or Brandfetch fallback."}</p>
    <div className=${"ic-fids-viewport "+device}><div ref=${board} className="flight-board-shell airport-fids-screen" data-fids-direction=${direction}><div className="board-top"><div className="board-brand"><div className="board-monogram" aria-hidden="true"></div><div><strong>${labels.title}</strong><span>PREVIEW · ${name}</span></div></div><span className="board-header-clock">09:00</span></div>
    <div className="board-scroll"><div className="board-columns fids-layout" role="row">${airportFids.columns.map(column=>html`<div key=${column} data-fids-column=${column} role="columnheader">${labels[column]}</div>`)}</div>
    ${examples.map(row=>html`<div className="fids-row fids-layout" role="row" key=${row.flight}>${airportFids.columns.map(column=>html`<div className="fids-cell" key=${column} data-fids-column=${column} data-label=${labels[column]} role="cell">${column==="airline"?html`<div dangerouslySetInnerHTML=${{__html:markup}}/>`:column==="place"?html`<div className="fids-destination"><strong>${row.place}</strong></div>`:column==="remarks"?html`<span className=${"fids-status "+row.tone}>${row.remarks}</span>`:html`<strong className=${column==="time"?"fids-time-main":column==="facility"?"fids-gate":"fids-"+column}>${row[column]}</strong>`}</div>`)}</div>`)}</div></div></div>
  </section>`;
}
function InventoryDraftPreview({draft,languages=["EN"],hotelRenderer=false,travelInfoRenderer=false}){
  const [language,setLanguage]=useState("EN");
  const [device,setDevice]=useState("desktop");
  const [currency,setCurrency]=useState("USD");
  const record=draft.record||{},localized=(draft.localizedContent||[]).map(normalizeLocalized);
  const productGuide=travelInfoRenderer&&["HOTEL","TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(record.entityType);
  const selected=localized.find(x=>x.language===language);
  const fallback=localized.find(x=>x.language==="EN")||{};
  const copy=selected||fallback;
  const media=(draft.media||[]).map(normalizeMedia).filter(x=>x.active!==false);
  const hero=media.find(x=>x.role==="HERO")||media.find(x=>x.role==="PRIMARY");
  const heroUrl=safeUrl(hero?.url);
  const canonical=safeUrl(record.seo?.canonicalUrl);
  let publicLink="";try{const url=new URL(canonical);if(url.protocol==="https:"&&["www.skanditravels.com","skanditravels.com"].includes(url.hostname)&&!url.username&&!url.password)publicLink=url.href}catch(_){}
  const isPublic=record.status==="PUBLISHED"&&record.active!==false&&record.customerVisible===true;
  return html`<div className="card panel ic-preview"><div className="paneltitle">Content preview (staff only)</div>
    <p className="sub">Draft content and search appearance.</p>
    <div className="formgrid three">
      <${Field} label="Language" type="select" options=${[...new Set(["EN",...languages])]} value=${language} onChange=${setLanguage}/>
      ${productGuide||hotelRenderer&&record.entityType==="HOTEL"?html`<${Field} label="Device" type="select" options=${[{value:"desktop",label:"Desktop"},{value:"mobile",label:"Mobile"}]} value=${device} onChange=${setDevice}/>`:null}
      ${hotelRenderer&&record.entityType==="HOTEL"?html`<${Field} label="Currency" type="select" options=${ENUM.currency} value=${currency} onChange=${setCurrency}/>`:null}
    </div>
    ${hotelRenderer&&record.entityType==="HOTEL"?html`<p className="sub">Booking controls are disabled in the preview.</p><${InventoryHotelRendererPreview} key=${language+":"+currency} draft=${draft} language=${language} device=${device} currency=${currency}/>`:null}
    ${productGuide?html`<${InventoryTravelInfoRendererPreview} key=${language} draft=${draft} language=${language} device=${device}/>`:null}
    ${!selected&&language!=="EN"?html`<div className="notice warn">No ${language} content; showing English.</div>`:null}
    ${heroUrl?html`<img className="ic-preview-image" src=${heroUrl} alt=${hero?.altText||""}/>`:html`<div className="notice">No hero/primary image selected.</div>`}
    <small>${copy.eyebrow||""}</small><h2>${copy.title||record.name||"Untitled record"}</h2><p>${copy.shortDescription||""}</p>
    <p className="ic-preview-copy">${copy.fullDescription||""}</p>
    ${(copy.highlights||[]).length?html`<ul>${copy.highlights.map(x=>html`<li>${x}</li>`)}</ul>`:null}
    <p>${copy.importantInformation||""}</p>
    <div className="seo-preview"><div className="seo-url">${canonical||"No generated URL"}</div><div className="seo-title">${copy.seoTitle||record.seo?.title||record.name}</div><div className="seo-desc">${copy.seoDescription||record.seo?.description||""}</div></div>
    ${isPublic&&publicLink?html`<a href=${publicLink} target="_blank" rel="noopener noreferrer">Open saved public page</a>`:null}
  </div>`;
}
// Immediate recovery is memory-only and staff-identity scoped.
// Never persist private inventory data to browser storage.
function inventoryDraftKey(record){
  return record?.id&&record.updatedAt?record.entityType+":"+record.id:"";
}
function inventoryDraftCompatible(entry,baseline){
  return !!entry&&entry.revision===baseline.record.updatedAt&&entry.baseline===JSON.stringify(baseline);
}
function useInventoryDraftRecovery(store,draft,baseline,setDraft,translationReview,setTranslationReview,resetValidation){
  const key=inventoryDraftKey(baseline.current.record);
  const ownerStore=useRef(store);
  const [candidate,setCandidate]=useState(()=>key?store?.get(key)||null:null);
  const sameSession=ownerStore.current===store;
  const compatible=sameSession&&candidate&&inventoryDraftCompatible(candidate,baseline.current);
  useEffect(()=>{
    if(!sameSession||!store||!key||candidate)return;
    if(JSON.stringify(draft)===JSON.stringify(baseline.current)&&!Object.values(translationReview).some(Boolean)){store.delete(key);return}
    store.set(key,{revision:baseline.current.record.updatedAt,baseline:JSON.stringify(baseline.current),draft:clone(draft),translationReview:clone(translationReview)});
  },[store,key,draft,translationReview,candidate]);
  function restore(){
    if(!sameSession||!candidate||!inventoryDraftCompatible(candidate,baseline.current))return;
    setDraft(clone(candidate.draft));setTranslationReview(clone(candidate.translationReview||{}));resetValidation();setCandidate(null);
  }
  function discard(){if(sameSession&&key)store?.delete(key);setCandidate(null)}
  function saved(){if(sameSession&&key)store?.delete(key);setCandidate(null)}
  return {candidate:sameSession?candidate:null,compatible,restore,discard,saved};
}
function InventoryDraftRecoveryNotice({recovery}){
  if(!recovery.candidate)return null;
  return html`<div className="notice warn"><b>Unsaved edits from this staff session</b><p>${recovery.compatible?"The saved record is unchanged. Restore the previous draft, including translation review flags.":"The saved record or linked data has changed. This older draft cannot safely be restored over the current record."}</p><div className="toolbar">${recovery.compatible?html`<button className="btn small" onClick=${()=>{if(confirm("Replace current unsaved edits with the recovered draft?"))recovery.restore()}}>Restore draft</button>`:null}<button className="btn small" onClick=${recovery.discard}>Discard old draft</button></div></div>`;
}
function inventoryDraftDelta(draft,baseline,translationReview){
  const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const record=Object.fromEntries(Object.entries(draft.record).filter(([key,value])=>changed(value,baseline.record[key])));
  const delta={record,translationReview};
  for(const key of ["localizedContent","media","relations","catalog","reparentChildren"]){
    if(changed(draft[key],baseline[key]))delta[key]=draft[key];
  }
  return delta;
}

function applyStoredInventoryDraft(baseline,changes){
  const {record={},translationReview,...bundleFields}=changes;
  const recovered={...baseline.record,...record};
  for(const key of ["operations","publication"]){
    if(record[key])recovered[key]={...baseline.record[key],...record[key]};
  }
  if(record.details&&baseline.record.details?.duffel)recovered.details={...record.details,duffel:baseline.record.details.duffel};
  return {...baseline,...bundleFields,record:recovered};
}

function InventoryStoredDraft({enabled,draft,baseline,dirty,translationReview,onRestore}){
  const [state,setState]=useState({loading:true,configured:false,row:null,error:""});
  const [savedHere,setSavedHere]=useState("");
  const [auto,setAuto]=useState(false);
  const written=useRef(""), inFlight=useRef(false);
  const record=baseline.record,revision=baseline.bundleRevision;
  const input={id:record.id,entityType:record.entityType,bundleRevision:revision};
  const available=enabled&&record.id&&revision;
  useEffect(()=>{
    if(!available)return;
    let active=true;
    setAuto(false);written.current="";setSavedHere("");
    setState({loading:true,configured:false,row:null,error:""});
    request("INVENTORY_V9_GET_STORED_DRAFT",input).then(result=>{
      if(result?.ok!==true)throw new Error("Private draft recovery is unavailable.");
      if(active)setState({loading:false,configured:result.configured,row:result.draft,error:""});
    }).catch(error=>{if(active)setState(old=>({...old,loading:false,error:employeeErrorMessage(error.message)}))});
    return()=>{active=false};
  },[available,record.id,record.entityType,revision]);
  useEffect(()=>{
    if(!available||!auto||!dirty||!state.configured||state.loading||state.error||
      state.row&&state.row.revision!==savedHere)return;
    const token=JSON.stringify(inventoryDraftDelta(draft,baseline,translationReview));
    if(token===written.current)return;
    const timer=setTimeout(()=>change("KEEP"),1800);
    return()=>clearTimeout(timer);
  },[available,auto,dirty,draft,translationReview,state,savedHere,revision]);
  async function change(action){
    if(state.loading||inFlight.current)return;
    inFlight.current=true;
    setState(old=>({...old,error:"",loading:true}));
    try{
      const changes=action==="KEEP"?inventoryDraftDelta(draft,baseline,translationReview):undefined;
      const result=await request("INVENTORY_V9_SET_STORED_DRAFT",{...input,action,changes,expectedDraft:state.row?.revision});
      if(result?.ok!==true||!result.revision)throw new Error("The private draft change could not be confirmed.");
      written.current=changes?JSON.stringify(changes):"";
      if(action==="DISCARD")setAuto(false);
      setSavedHere(action==="KEEP"?result.revision:"");
      setState({configured:true,loading:false,row:action==="KEEP"?{revision:result.revision,compatible:true,changes}:null,error:""});
    }catch(error){setAuto(false);setState(old=>({...old,loading:false,error:employeeErrorMessage(error.message)}))}
    finally{inFlight.current=false}
  }
  if(!available)return null;
  const row=state.row;
  return html`<div className="ic-stored-draft">
    ${state.configured&&(!row||row.revision===savedHere)?html`<label><input type="checkbox" checked=${auto} disabled=${state.loading} onChange=${e=>setAuto(e.target.checked)}/> Autosave private drafts for this session</label>`:null}
    ${state.error?html`<div role="alert" className="notice warn">${state.error}</div>`:null}
    ${row&&row.revision!==savedHere?html`<div className="notice warn"><span>${row.compatible?"A private draft is available from an earlier session.":"This private draft is older than the saved record."}${row.expiresAt?" Available through "+row.expiresAt.slice(0,10)+" UTC.":""}</span>
      ${row.compatible?html` <button type="button" className="btn small" disabled=${state.loading} onClick=${()=>{if(!dirty||confirm("Replace current unsaved edits with the private draft?")){onRestore(applyStoredInventoryDraft(baseline,row.changes),row.changes.translationReview||{});setSavedHere(row.revision)}}}>Restore private draft</button>`:null}
      <button type="button" className="btn small" disabled=${state.loading} onClick=${()=>{if(confirm("Discard this private draft?"))change("DISCARD")}}>Discard private draft</button></div>`:null}
    ${state.configured&&dirty?html`<button type="button" className="btn small" disabled=${state.loading} onClick=${()=>{if(!row||row.revision===savedHere||confirm("Replace the earlier private draft with these edits?"))change("KEEP")}}>Keep draft for later</button>`:null}
    ${state.configured&&row?.revision===savedHere?html`<span className="sub" role="status">Private draft kept for seven days. Review your edits before saving.</span>`:null}
  </div>`;
}
function validateRoomPhotoLinks(record,media){
  const rooms=Array.isArray(record.details?.rooms)?record.details.rooms:[];
  const ids=new Map();
  for(const room of rooms){
    if(room?.id)ids.set(room.id,(ids.get(room.id)||0)+1);
  }
  for(const image of media||[]){
    if(!image||image.active===false)continue;
    const {physicalRoom,roomLink}=image.payload||{};
    if(physicalRoom!==true)continue;
    const sells=Array.isArray(record.details.sellingRooms)?record.details.sellingRooms:[];
    const matches=rooms.filter(room=>roomMediaMatches({...normalizeMedia(image),payload:{roomLink}},room,sells));
    if(ids.get(roomLink)!==1||matches.length!==1||matches[0].id!==roomLink){
      throw new Error("In Rooms & rates, link each room photo to one room on this hotel. Check for duplicate room codes.");
    }
  }
}
function validateEditorChanges(draft,baseline){
  const details=draft.record.details||{},prior=baseline.record.details||{};
  const present=key=>details[key]!=null&&details[key]!=="";
  const changed=key=>present(key)&&String(details[key])!==String(prior[key]??"");
  const labels={reviewCount:"Review count",minimumCheckinAge:"Minimum check-in age",minimumAge:"Minimum age",
    maximumAge:"Maximum age",noticePeriodDays:"Notice period in days",seats:"Seat count",luggageCapacity:"Luggage capacity"};
  for(const [key,label] of Object.entries(labels)){
    if(changed(key)&&(!Number.isSafeInteger(Number(details[key]))||Number(details[key])<0))throw new Error(label+" must be a non-negative whole number.");
  }
  if((changed("minimumAge")||changed("maximumAge"))&&present("minimumAge")&&present("maximumAge")&&Number(details.minimumAge)>Number(details.maximumAge)){
    throw new Error("Enter a minimum age that does not exceed the maximum age.");
  }
  if((changed("guestRating")||changed("guestRatingScale"))&&Number(details.guestRatingScale)===5&&Number(details.guestRating)>5){
    throw new Error("Enter a guest rating within the chosen five-point scale.");
  }
  if(draft.record.entityType==="HOTEL")validateRoomPhotoLinks(draft.record,draft.media);
}
function InventoryRecordActions({record,revision,dirty,canReviewSales,onSave,onValidate,onPublish,onUnpublish,onArchive,onSalesSaved,onLocate,setBusy,setToast,capabilities=recordCapabilities(record),activationAvailable=false}){
  const [sales,setSales]=useState(null);
  const [moreActions,setMoreActions]=useState(false);
  const input={id:record.id,entityType:record.entityType,bundleRevision:revision};
  const active=record.status!=="ARCHIVED";
  async function reviewSales(){
    if(dirty){setToast("Save or discard the current edits before reviewing sales.",true);return;}
    setBusy("Checking sales readiness…");
    try{
      const result=await request("INVENTORY_V9_REVIEW_SALES",input);
      if(result?.ok!==true||result.revision!==revision)throw new Error("Sales readiness could not be confirmed.");
      setSales(result);
    }catch(error){setToast(error.message,true)}
    finally{setBusy("")}
  }
  async function changeSales(){
    const action=sales.released?"STOP":"RELEASE";
    if(dirty||sales.revision!==revision)return;
    setBusy(action==="STOP"?"Stopping new sales…":"Releasing sales…");
    try{
      const result=await request("INVENTORY_V9_CHANGE_SALES",{...input,action});
      if(result?.ok!==true||result.released!==(action==="RELEASE"))throw new Error("The sales change could not be confirmed.");
      setSales(null);
      setToast(result.warning||(result.released?"Released for ALTEA package or service sales.":"Stopped new sales."),Boolean(result.warning));
      onSalesSaved(result);
    }catch(error){setToast(error.message,true)}
    finally{setBusy("")}
  }
  return html`<div className="toolbar ic-record-actions">
    <small role="status">${dirty?"Unsaved changes":record.id?"Saved":"New record"}</small>
    <button type="button" className="btn small ic-save-action" onClick=${onSave}>Save changes</button>
    <button type="button" className="btn small ic-more-toggle" aria-expanded=${moreActions} onClick=${()=>setMoreActions(v=>!v)}>More actions ${moreActions?"▴":"▾"}</button>
    <div className=${"ic-secondary-actions "+(moreActions?"is-open":"")} onClick=${e=>{if(e.target.closest("button"))setMoreActions(false)}}>
    <button type="button" className="btn small" onClick=${onValidate}>Validate</button>
    ${active&&(capabilities.content||activationAvailable&&(record.status!=="PUBLISHED"||record.active===false))?html`<button type="button" className="btn small primary" onClick=${onPublish}>${capabilities.content?"Publish":capabilities.purpose==="SCHEDULE"?"Activate schedule":"Activate"}</button>`:null}
    ${active&&revision&&canReviewSales&&capabilities.salesReview?html`<button type="button" className="btn small" onClick=${reviewSales}>${record.operations?.bookingAvailable===true&&record.operations?.requestOnly!==true?"Stop sale":"Release for sale"}</button>`:null}
    ${record.id&&record.status==="PUBLISHED"&&(capabilities.content||activationAvailable&&record.active!==false)?html`<button type="button" className="btn small" onClick=${onUnpublish}>${capabilities.content?"Unpublish":"Deactivate"}</button>`:null}
    ${record.id&&active&&onArchive?html`<button type="button" className="btn small danger" onClick=${onArchive}>Archive</button>`:null}
    </div>
    ${sales?html`<${Modal} title=${sales.released?"Stop sale":"Release for sale"} onClose=${()=>setSales(null)}>
      ${sales.released?html`<p>Stop accepting new sales through ALTEA for ${record.name}. Published information and confirmed bookings stay available.</p>`:html`<p>Sales readiness for ${record.name}. ALTEA accepts transfers only on eligible packages.</p>`}
      ${sales.issues?.length?html`<ul>${sales.issues.map(issue=>html`<li key=${[issue.section,issue.fieldPath,issue.issue].join(":")}>${issue.issue}${onLocate&&issue.section!=="dated"?html` <button type="button" className="btn small" onClick=${()=>{setSales(null);onLocate(issue)}}>Review field</button>`:null}</li>`)}</ul>`:html`<div className="notice">${sales.openDepartures} eligible departures checked.</div>`}
      ${sales.managed&&sales.mutationAvailable&&(sales.released||sales.ready)?html`<button type="button" className="btn primary" onClick=${changeSales}>${sales.released?"Confirm stop sale":"Confirm release for sale"}</button>`:null}
    <//>`:null}
  </div>`;
}
function InventoryAssignment({record,records=[],profile={},update,focus}){
  const id=React.useId();
  const owner=text(record.publication?.owner??record.contentOwner);
  const me=[profile.displayName,profile.fullName,profile.preferredName,profile.skId,profile.id].map(v=>text(v).trim()).find(Boolean);
  const choices=useMemo(()=>[...new Set(records.map(row=>text(row.publication?.owner??row.contentOwner).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),[records]);
  const [expanded,setExpanded]=useState(focus);
  const assign=value=>update("publication.owner",value);
  return html`<section className="ic-assign" aria-label="Record assignment">
    <div className="ic-assign-line">
      <strong>${LABEL[record.entityType]||record.entityType}</strong>
      ${record.code?html`<span className="ic-save-state">${record.code}</span>`:null}
      <button type="button" className="btn small" aria-controls=${id} aria-expanded=${expanded} onClick=${()=>setExpanded(!expanded)}>
        ${owner.trim()?"Owner · "+owner:"Assign owner"} ${expanded?"−":"+"}</button>
    </div>
    <div id=${id} hidden=${!expanded}>
      <div className="ic-assign-line">
        <label>Record owner<input className="input" type="text" list=${id+"-choices"} placeholder="Name or team" value=${owner}
          onInput=${e=>assign(e.target.value)} onBlur=${e=>{if(e.target.value!==e.target.value.trim())assign(e.target.value.trim())}}/></label>
        <datalist id=${id+"-choices"}>${choices.map(name=>html`<option key=${name} value=${name}/>`)}</datalist>
        ${me?html`<button type="button" className="btn small" disabled=${owner===me} onClick=${()=>assign(me)}>Assign to me</button>`:null}
        <button type="button" className="btn small" disabled=${!owner} onClick=${()=>assign("")}>Clear owner</button>
      </div>
      <small>Choose an existing owner or enter a name or team. Save the record to apply. Assignment does not change access.</small>
    </div>
  </section>`;
}
function RecordEditor({bundle,profile={},languages,records,aircraft=[],categoryCapabilities={},activationRequirements={},isoCountryCodes=[],publicationRequirements={},canReviewSales=false,canKeepDraft=false,canPreviewTravelInfo=false,onClose,onSaved,setBusy,setToast,openAircraft,initialSection,initialField,initialTerminal,openRelated,draftStore}){
  const [draft,setDraft]=useState(()=>hydrateHierarchy(bundle,records));
  const [tab,setTab]=useState(initialSection||"identity");
  const [lang,setLang]=useState(languages?.[0]||"EN");

  const [translationBusy,setTranslationBusy]=useState(false);
  const [translationReview,setTranslationReview]=useState({});
  const [validation,setValidation]=useState(null);
  const initialDraft=useRef(draft);
  const recovery=useInventoryDraftRecovery(draftStore,draft,initialDraft,setDraft,translationReview,setTranslationReview,()=>{setValidation(null)});
  const [fieldFocus,setFieldFocus]=useState(initialField||"");
  const focusInput=useInventoryReviewFocus(tab==="identity"||tab==="catalog"||tab==="media"?fieldFocus:"");
  const point=path=>path&&path&&fieldFocus===path?{ref:focusInput,tabIndex:-1}:{};
  function locate(issue){setFieldFocus(issue.fieldPath);setTab(issue.section)}

  const rec=draft.record;
  const distributor=isDistributionProvider(rec);
  const capabilities=recordCapabilities(rec,categoryCapabilities);
  const activationAvailable=Boolean(categoryCapabilities[rec.entityType])&&!capabilities.content;
  const requirements=(capabilities.content?publicationRequirements:activationRequirements)[rec.entityType]||[];
  const refs=records||[];
  const update=(path,value)=>setDraft(d=>{const n=clone(d);setPath(n.record,path,value);return n});
  const localized=useMemo(()=>{const a=(draft.localizedContent||[]).map(normalizeLocalized);for(const l of languages||[])if(!a.some(x=>x.language===l))a.push(normalizeLocalized({language:l}));return a},[draft.localizedContent,languages]);
  const currentLang=localized.find(x=>x.language===lang)||localized[0]||normalizeLocalized({language:lang});
  const updateLang=(key,value)=>{if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(k=>[k,true])));setDraft(d=>{const rows=(d.localizedContent||[]).map(normalizeLocalized);let i=rows.findIndex(x=>x.language===lang);if(i<0){rows.push(normalizeLocalized({language:lang}));i=rows.length-1}rows[i]={...rows[i],[key]:value};return{...d,localizedContent:rows}})};
  const updateLocalizedSeo=(key,value)=>{if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(k=>[k,true])));setDraft(d=>{const rows=(d.localizedContent||[]).map(normalizeLocalized);let i=rows.findIndex(x=>x.language===lang);if(i<0){rows.push(normalizeLocalized({language:lang}));i=rows.length-1}rows[i]={...rows[i],[key]:value};const record=lang==="EN"?{...d.record,seo:{...(d.record.seo||{}),[key==="seoTitle"?"title":"description"]:value}}:d.record;return{...d,record,localizedContent:rows}})};
  async function translateFromEnglish(fillMissing){
    const source=normalizeLocalized((draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()==="EN")||{});
    const existing=normalizeLocalized((draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()===lang)||{language:lang});
    const input=inventoryTranslationInput(source,existing,fillMissing);
    if(!TRANSLATABLE_FIELDS.some(field=>hasLocalizedText(source[field]))){setToast("Enter English page content first.",true);return}
    if(!Object.keys(input).length){setToast(`No eligible missing or changed ${lang} fields.`);return}
    if(fillMissing!==true&&Object.keys(input).some(field=>hasLocalizedText(existing[field]))&&!confirm(`Replace existing ${lang} text with a new translation?`))return;
    try{setTranslationBusy(true);setBusy(`Translating ${lang} content…`);const result=await request("INVENTORY_V9_TRANSLATE_CONTENT",{entityType:rec.entityType,targetLanguage:lang,source:input});
      if(result?.ok!==true||result.targetLanguage!==lang||result.reviewRequired!==true||!Object.keys(input).every(key=>Object.prototype.hasOwnProperty.call(result.translated||{},key)))throw new Error("The translation was incomplete. Try again.");
      setDraft(old=>{const rows=(old.localizedContent||[]).map(normalizeLocalized),i=rows.findIndex(x=>x.language===lang);
        const row=mergeInventoryTranslation(normalizeLocalized(i<0?{language:lang}:rows[i]),input,result.translated,fillMissing);
        if(i<0)rows.push(row);else rows[i]=row;return{...old,localizedContent:rows}});setTranslationReview(old=>({...old,[lang]:true}));setToast(`${lang} translation generated. Review it before saving.`)
    }catch(e){setToast(e.message||"Translation unavailable.",true)}finally{setTranslationBusy(false);setBusy("")}
  }
  const media=(draft.media||[]).map(normalizeMedia);
  const relations=(draft.relations||[]).map(normalizeRelation);
  const catalog=draft.catalog||{catalogType:"NONE",partnerTier:"",searchable:false,featured:false,homepageFeatured:false,searchPriority:rec.sortPriority||100,searchKeywords:[],marketCodes:["ALL"],salesChannels:["WEB"],publicLabel:"",badge:"",validFrom:"",validTo:"",notes:"",active:true};
  const setCatalog=(k,v)=>setDraft(d=>({...d,catalog:{...(d.catalog||catalog),...(k==="partnerTier"&&v?{catalogType:"SKANDI_COLLECTION"}:{}),[k]:v}}));
  const geoIndex=GEOGRAPHY.indexOf(rec.entityType);
  const legalParents=geoIndex===0?[]:geoIndex>0?GEOGRAPHY.slice(0,geoIndex):SELLABLE.has(rec.entityType)||REFERENCE_LOCATIONS.includes(rec.entityType)?GEOGRAPHY:[];

  function setParent(id){
    setDraft(old=>{
      return {...withCanonicalParent(old,id,refs),reparentChildren:undefined};
    });
  }
  const movable=geoIndex>0&&rec.parentEntityId?refs.filter(item=>{
    const childIndex=GEOGRAPHY.indexOf(item.entityType);
    return item.id!==rec.id&&item.parentEntityId===rec.parentEntityId&&
      (childIndex>geoIndex||SELLABLE.has(item.entityType));
  }).sort((a,b)=>a.name.localeCompare(b.name)):[];
  const moved=draft.reparentChildren??[];

  const airportAliases=rec.entityType==="AIRPORT"
    ?["iata","icao","wifiInfo","accessibilityInfo","sectionsJson","terminalAirlineAssignments","legacyAirportId"]: [];
  const airlineAliases=rec.entityType==="AIRLINE"?Object.values(AIRLINE_LEGACY_FIELDS):[];
  // Compatibility copies, identifiers and calculated fields are never a second editor.
  const detailKnown=[...knownSectionKeys(rec.entityType,"details"),...(rec.entityType==="SUPPLIER"?supplierFieldSet(rec,[]).map(field=>field.path.split(".")[1]):[]),...airportAliases,...airlineAliases,
    "countryId","stateId","regionId","destinationId","cityId","areaId","brandId","airlineGroupId","airlineAllianceId","terminalReference","publicDisplay",
    "parentPublicId","geographyInheritance","skandiTier","collectionType","collection","partnerTier","searchable","featured","homepageFeatured","searchPriority","searchKeywords",
    "travelWalk","logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets","duffel",
    ...(rec.entityType==="COUNTRY"?["countryName"]:[]),
    ...(rec.parentEntityId?["countryCode","countryName","destinationCode"]:[]),
    ...(rec.entityType==="GUIDED_TOUR"?["guideRequired","languagesRequired","guideBriefing","itinerary","pickups","pickupPoints"]:[]),
    ...(rec.entityType==="PARTNER_TICKET"?["durationMinutes"]:[]),
    ...(rec.entityType==="PACKAGE"?["bookingFlow"]:[]),
    ...(rec.entityType==="ANCILLARY"?["ancillaryType","maximumQuantity"]:[]),
    ...(rec.entityType==="HOTEL"?["rooms","sellingRooms","channels","mappings","currency"]:[])];
  const commercialKnown=[...knownSectionKeys(rec.entityType,"commercial"),"ruleDraft","marginPct","internalCost","hotelRatePlans"];
  const operationsKnown=[...knownSectionKeys(rec.entityType,"operations"),"ruleDraft","bookingAvailable","inventorySalesControlVersion"];
  const setSection=(key,next)=>setDraft(d=>({...d,record:{...d.record,[key]:next}}));
  const dirty=JSON.stringify(draft)!==JSON.stringify(initialDraft.current)||Object.values(translationReview).some(Boolean);
  const draftStatus=rec.status==="PUBLISHED"&&initialDraft.current.record.status!=="PUBLISHED"?"REVIEW":rec.status||"DRAFT";
  async function archive(){
    if(dirty){setToast("Save or discard the current edits before archiving.",true);return}
    try{
      setBusy("Checking archive impact…");
      if(!await confirmInventoryImpact(initialDraft.current.record,"Archive"))return;
      setBusy("Archiving record…");
      const result=await request("INVENTORY_V9_ARCHIVE_RECORD",{id:rec.id,entityType:rec.entityType,bundleRevision:draft.bundleRevision});
      if(result?.ok!==true)throw new Error("Record archive was not confirmed.");
      onSaved(result);onClose();setToast("Record archived.");
    }catch(error){setToast(error.message,true)}
    finally{setBusy("")}
  }
  async function save(status,mode="save"){
    if(mode==="unpublish"&&dirty){setToast("Save or discard current edits before unpublishing.",true);return}
    if(Object.values(translationReview).some(Boolean)){setToast("Review generated translations before saving.",true);return}
    try{
      if(mode!=="unpublish")validateEditorChanges(draft,initialDraft.current);
      setBusy(mode==="validate"||mode==="publish"?"Validating inventory…":"Saving complete record bundle…");
      const payload=clone(draft);
      payload.reparentChildren=moved;
      payload.record.status=status;
      if(mode==="unpublish"){payload.record.status="HIDDEN";payload.record.customerVisible=false;if(!capabilities.content)payload.record.active=false;}
      if(mode==="publish"){payload.record.customerVisible=capabilities.content;if(!capabilities.content)payload.record.active=true;}
      if(!capabilities.content)payload.record.customerVisible=false;
      payload.record.details={...(payload.record.details||{})};
      for(const key of ["logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets"])delete payload.record.details[key];
      if(capabilities.content)payload.localizedContent=localized;else delete payload.localizedContent;
      if(!rec.id||JSON.stringify(draft.media)!==JSON.stringify(initialDraft.current.media))payload.media=media;
      else delete payload.media;
      payload.relations=relations;
      if(!capabilities.catalog)delete payload.catalog;else payload.catalog=catalog.catalogType==="NONE"?{...catalog,catalogType:"NONE"}:catalog;
      if(mode==="validate"||mode==="publish"){
        const check=await request("INVENTORY_V9_VALIDATE_BUNDLE",{bundle:payload});
        setValidation(check);
        if(check?.valid!==true){setTab("publishing");return;}
        if(mode==="validate"||!confirm(capabilities.content?"Publication validation passed. Save this version with the selected visibility? This does not release inventory for sale.":"Activate this internal record? This does not publish a customer page or release inventory for sale."))return;
      }
      if(mode==="unpublish"&&!await confirmInventoryImpact(initialDraft.current.record,capabilities.content?"Unpublish":"Deactivate"))return;
      if(inventoryImpactNeeded(initialDraft.current.record,payload.record)&&mode!=="unpublish"&&!(await confirmInventoryImpact(initialDraft.current.record,"Save identity or location changes for")))return;
      const result=await request("INVENTORY_V9_SAVE_BUNDLE",{bundle:payload});
      if(result?.ok!==true||!result?.bundle?.record?.id)throw new Error("The record could not be saved.");
      const saved=result?.bundle?.record||result?.record||payload.record;
      const savedMedia=result?.bundle?.media||payload.media||[];
      let assetUsageFailed=false;
      for(const m of savedMedia){const assetId=m?.payload?.assetId||m?.assetId;if(assetId&&saved?.id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId,system:"Inventory Control",recordType:saved.entityType||rec.entityType,recordId:saved.id,usageRole:m.role||m.media_type||"MEDIA",fieldName:"inventory_media_assets"})}catch(_){assetUsageFailed=true}}
      recovery.saved();onSaved(result);const warnings=[...(result.warnings||[]),...(assetUsageFailed?["One or more asset usage links could not be registered."]:[])];setToast(warnings.length?"Record saved. "+warnings.join(" "):"Record saved.",warnings.length>0);onClose();
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }


  const operationalTabs=["commercial","operations"].filter(section=>capabilities[section]&&(schemaFields(rec.entityType,section).length||Object.keys(rec[section]||{}).length));
  const tabs=recordSections(rec,capabilities,operationalTabs);
  useEffect(()=>{if(!tabs.includes(tab))setTab("details")},[tabs.join("|"),tab]);
  const guideLabel=rec.entityType==="AIRLINE"?"Airline information":rec.entityType==="AIRPORT"?"Airport guide":SELLABLE.has(rec.entityType)?"Product details":"Details";
  const tabNames={identity:"Record & access",details:distributor?"Company & distribution":guideLabel,content:"Page content",media:"Media",fids:"FIDS",relations:rec.entityType==="PACKAGE"?"Package components":rec.entityType==="ANCILLARY"?"Product eligibility":"Related inventory",commercial:"Pricing",operations:"Operations",catalog:capabilities.partnerPlacement?"Partner placement":"Catalog placement",publishing:capabilities.seo?"History & SEO":"Change history",preview:"Preview"};
  return html`<${Modal} title=${`${rec.entityType} · ${rec.name||"New record"}`} onClose=${onClose} wide=${true} mobileRecord=${true}
    actions=${html`<${InventoryRecordActions} record=${initialDraft.current.record} revision=${draft.bundleRevision} dirty=${dirty} canReviewSales=${canReviewSales}
      capabilities=${capabilities} activationAvailable=${activationAvailable} onSave=${()=>save(draftStatus)} onValidate=${()=>save(draftStatus,"validate")} onPublish=${()=>save("PUBLISHED","publish")}
      onUnpublish=${()=>save("HIDDEN","unpublish")} onArchive=${archive} onLocate=${locate} setBusy=${setBusy} setToast=${setToast} onSalesSaved=${result=>{onSaved(result);onClose()}}/>`}>
    <div className="ic-phone-section"><label>Record section<select className="select" value=${tab} onChange=${e=>{setTab(e.target.value);e.target.closest(".modalbody")?.scrollTo({top:0})}}>${tabs.map(t=>html`<option key=${t} value=${t}>${tabNames[t]}</option>`)}</select></label></div>
    <${InventoryAssignment} record=${rec} records=${records} profile=${profile} update=${update} focus=${initialField==="publication.owner"}/>
    <${RecordReviewStrip} draft=${draft} baseline=${initialDraft.current} languages=${languages} travel=${canPreviewTravelInfo}/>
    <${InventoryDraftRecoveryNotice} recovery=${recovery}/>
    <${InventoryStoredDraft} enabled=${canKeepDraft} draft=${draft} baseline=${initialDraft.current} dirty=${dirty} translationReview=${translationReview} onRestore=${(restored,review)=>{setDraft(restored);setTranslationReview(review);setValidation(null)}}/>
    <${InventoryReadiness} record=${rec} requirements=${requirements} catalog=${catalog} capabilities=${capabilities} onCatalog=${()=>setTab(capabilities.catalog?"catalog":"details")}/>
    ${validation?html`<div role="status" className=${"notice "+(validation.valid?"":"bad")}>${validation.valid?"Last preflight passed. Changes made since validation will be checked again.":(validation.errors||[]).join(" ")}<button className="btn small" onClick=${()=>setValidation(null)}>Dismiss</button></div>`:null}
    ${tab==="preview"?html`<${InventoryDraftPreview} draft=${draft} languages=${languages} travelInfoRenderer=${canPreviewTravelInfo}/>`:null}
    <div className="tabs ic-editor-tabs" role="group" aria-label="Record sections">${tabs.map(t=>html`<button key=${t} type="button" className=${`tab ${tab===t?"active":""}`} aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${tabNames[t]}</button>`)}</div>
    ${tab==="identity"?html`<div className="formgrid three">
      <${Field} label="Record type" value=${rec.entityType} disabled=${true}/>
      ${rec.entityType!=="AIRLINE"?html`<div ...${point("code")}>${rec.entityType==="COUNTRY"?html`<${CountryIdentityCode} record=${rec} codes=${isoCountryCodes} update=${update}/>`:html`<${Field} label=${rec.entityType==="AIRPORT"?"IATA Code":"System Code"} value=${rec.code} disabled=${!!rec.id&&rec.entityType==="SUPPLIER"&&["DUFFEL","TIQETS"].includes(String(rec.code||"").toUpperCase())} onChange=${v=>update("code",v)}/>`}</div>`:null}
      <div ...${point("name")}><${Field} label=${rec.entityType==="AIRLINE"?"Airline name":"Record name"} value=${rec.name} onChange=${v=>update("name",v)}/></div>
      ${legalParents.length?html`<div ...${point("parentEntityId")}><${GeographicParentPicker} record=${rec} records=${refs} legalParents=${legalParents} onChange=${setParent}/></div>`:null}
      ${movable.length?html`<details className="field full"><summary>Move existing children here (${moved.length} selected)</summary><small>Selected records move here when you save. Each record keeps its own children.</small><div className="ic-child-options">${movable.map(item=>html`<label key=${item.id}><input type="checkbox" checked=${moved.includes(item.id)} onChange=${event=>{const checked=event.target.checked;setDraft(old=>({...old,reparentChildren:checked?[...moved,item.id]:moved.filter(id=>id!==item.id)}))}}/> ${item.name} · ${prettyKey(item.entityType)}</label>`)}</div></details>`:null}
      ${capabilities.content?html`<${Field} label="URL Slug" value=${rec.slug} onChange=${v=>update("slug",v)} help="Leave blank to generate from the title."/>`:null}
      <${Field} label=${capabilities.content?"Public ID":"Record ID"} value=${rec.publicId} onChange=${()=>{}} disabled=${true} help=${rec.id?"Assigned by SKANDI TRAVELS.":"Assigned when the record is saved."}/>
      <div ...${point("status")}><${Field} label=${capabilities.content?"Status":"Lifecycle"} type="select" options=${[...new Set(["DRAFT","REVIEW",rec.status])].map(status=>({value:status,label:lifecycleLabel({...rec,status},capabilities)}))} value=${rec.status||"DRAFT"} disabled=${!["DRAFT","REVIEW"].includes(initialDraft.current.record.status)} onChange=${v=>update("status",v)}/></div>
      ${capabilities.content?html`<${Toggle} label="Active" value=${rec.active!==false} onChange=${v=>update("active",v)}/>`:null}
      ${!capabilities.content?html`<div className="field"><label>Visibility</label><small>Internal record. Activation does not publish customer information or enable bookings.</small>${!activationAvailable?html`<small>Activation controls require the matching Inventory backend release.</small>`:null}</div>`:html`<${Field} label="Customer visibility" value=${rec.status==="PUBLISHED"&&rec.customerVisible===true?"Published":"Hidden"} disabled=${true}/>`}
      <${Toggle} label="Staff Visible" value=${rec.staffVisible!==false} onChange=${v=>update("staffVisible",v)}/>
      <${Toggle} label="ALTEA Visible" value=${rec.alteaVisible!==false} onChange=${v=>update("alteaVisible",v)}/>
    </div>`:null}
    ${tab==="details"?html`<div>${rec.entityType==="AIRPORT"?html`<div className="card panel"><div className="paneltitle">Flight information integration</div><div className="formgrid three"><${Field} label="Configured board source" value=${rec.airportFidsIntegration?.provider||"Save and reopen to resolve"} disabled=${true}/><${Field} label="Airport local time zone" value=${rec.airportFidsIntegration?.provider==="SWEDAVIA"?"Europe/Stockholm":rec.details?.timezone||"Not recorded"} disabled=${true}/><${Field} label="Live connection" value="Not tested in this editor" disabled=${true}/></div><small>Flight status and live airport services remain provider-owned. This is configuration, not a live health check.</small></div>`:null}${rec.source==="TIQETS"?html`<div className="card panel"><div className="paneltitle"><span>Tiqets supplier snapshot</span><span className="pill">Read-only</span></div><p className="sub">Refresh through Supplier & Distribution to update the supplier-owned facts. Editorial fields below remain SKANDI-owned.</p><div className="formgrid">${[["Product ID",rec.sourceReference],["Sale status",rec.payload?.tiqets?.normalized?.saleStatus],["Venue",rec.payload?.tiqets?.normalized?.venue?.name],["City",rec.payload?.tiqets?.normalized?.city],["Country",rec.payload?.tiqets?.normalized?.country],["Variant count",rec.payload?.tiqets?.normalized?.variants?.length],["Last checked",rec.payload?.tiqets?.fetchedAt]].filter(([,v])=>v!=null&&v!=="").map(([label,value])=>html`<div className="smartobject"><b>${label}</b><p>${value}</p></div>`)}</div></div>`:null}
      <div style=${{marginTop:"12px"}}>${rec.entityType==="AIRLINE"?html`<${AirlineDetailsEditor} localized=${localized} aircraft=${aircraft} reviewField=${fieldFocus} record=${rec} update=${update} records=${refs} relations=${relations} onAllianceChange=${id=>setDraft(old=>withAirlineAlliance(old,id,refs))} openAircraft=${openAircraft?id=>{if(draft===initialDraft.current||confirm("Discard unsaved airline edits and open Aircraft & Cabin Studio?"))openAircraft(id)}:null}/>`:rec.entityType==="FLIGHT"?html`<${FlightDefinitionEditor} record=${rec} update=${update} records=${refs} aircraft=${aircraft} reviewField=${fieldFocus}/>`:html`<${ExplicitSchemaEditor} key=${tab} type=${rec.entityType} section="details" reviewField=${fieldFocus} reviewTerminal=${initialTerminal} record=${rec} update=${update} records=${refs}/>`}</div>
      ${rec.entityType==="AIRPORT"?html`<${TransferCoverageInspector} record=${rec} records=${refs} openRelated=${openRelated}/>`:null}
      ${rec.entityType==="SUPPLIER"?html`<${SupplierAgreementSummary} record=${rec}/>`:null}
      ${["PACKAGE","ANCILLARY"].includes(rec.entityType)?html`<${PackageLegacyConflicts} record=${rec} update=${update}/>`:null}
      ${distributor?html`<p className="sub">Integration settings describe the supplier agreement; API credentials and runtime permissions remain managed on the server. Existing legacy fields are preserved.</p>`:html`<${StoredInventoryFields} title="Additional saved fields" value=${rec.details} exclude=${detailKnown} onChange=${v=>setSection("details",v)}/>`}
    </div>`:null}
    ${tab==="commercial"?html`<div>
      <${ExplicitSchemaEditor} key=${tab} type=${rec.entityType} section="commercial" reviewField=${fieldFocus} record=${rec} update=${update} records=${refs}/>
      ${rec.source==="TIQETS"?html`<${TiqetsExperiencePanel} record=${rec}/>`:SELLABLE.has(rec.entityType)?html`<${CommercialRuleDraftEditor} record=${rec} update=${update} records=${refs}/>`:null}
      <${StoredInventoryFields} title="Additional pricing fields" value=${rec.commercial} exclude=${commercialKnown} onChange=${v=>setSection("commercial",v)}/>
    </div>`:null}
    ${tab==="operations"?html`<div>
      ${rec.entityType==="GUIDED_TOUR"?html`<${ExperienceLegacyConflicts} record=${rec} update=${update}/>`:null}
      <${ExplicitSchemaEditor} key=${tab} type=${rec.entityType} section="operations" reviewField=${fieldFocus} record=${rec} update=${update} records=${refs}/>
      ${rec.source==="TIQETS"?html`<div className="notice">Supplier-owned schedules and availability. Inspect the live supplier response in Commercial or Supplier & Distribution.</div>`:SELLABLE.has(rec.entityType)?html`<${OperationalRuleDraftEditor} record=${rec} update=${update} records=${refs}/>`:null}
      <${StoredInventoryFields} title="Additional operating fields" value=${rec.operations} exclude=${operationsKnown} onChange=${v=>setSection("operations",v)}/>
    </div>`:null}
    ${tab==="content"?html`<div>
      <div className="langtabs">${languages.map(l=>html`<button className=${`lang ${lang===l?"active":""}`} onClick=${()=>setLang(l)}>${l}</button>`)}</div>
      <${TranslationCoverage} rows=${draft.localizedContent} languages=${languages} lang=${lang} onSelect=${setLang} onReview=${()=>{if(!confirm("Confirm that the populated translated fields were reviewed against the current English text?"))return;setDraft(old=>({...old,localizedContent:recordTranslationReview(old.localizedContent,lang)}));setTranslationReview(old=>({...old,[lang]:false}))}}/>
      ${lang!=="EN"?html`<div className="notice">Review translated names and facts before saving.</div><${InventoryTranslationActions} lang=${lang} busy=${translationBusy} generate=${translateFromEnglish}/>`:null}
      ${translationReview[lang]?html`<div className="notice warn">Review the generated content before saving. <button type="button" className="btn small" onClick=${()=>{if(!confirm("Confirm that the populated translated fields were reviewed against the current English text?"))return;setDraft(old=>({...old,localizedContent:recordTranslationReview(old.localizedContent,lang)}));setTranslationReview(old=>({...old,[lang]:false}))}}>Confirm ${lang} reviewed</button></div>`:null}
      <div className="formgrid">
        <${Field} label="Page Title" value=${currentLang.title} onChange=${v=>updateLang("title",v)}/>
        <${Field} label="Eyebrow" value=${currentLang.eyebrow} onChange=${v=>updateLang("eyebrow",v)}/>
        <${Field} label="Short Description" type="textarea" value=${currentLang.shortDescription} onChange=${v=>updateLang("shortDescription",v)} full=${true}/>
        <${Field} label="Full Description" type="textarea" value=${currentLang.fullDescription} onChange=${v=>updateLang("fullDescription",v)} full=${true}/>
        <${ListField} key=${lang} label="Highlights — one per line" value=${currentLang.highlights} onChange=${v=>updateLang("highlights",v)}/>
        <${Field} label="Important Information" type="textarea" value=${currentLang.importantInformation} onChange=${v=>updateLang("importantInformation",v)}/>
        <${Field} label="SEO Title" value=${currentLang.seoTitle} onChange=${v=>updateLocalizedSeo("seoTitle",v)}/>
        <${Field} label="SEO Description" type="textarea" value=${currentLang.seoDescription} onChange=${v=>updateLocalizedSeo("seoDescription",v)}/>
      </div>
    </div>`:null}
    ${tab==="fids"&&rec.entityType==="AIRLINE"?html`<${AirlineFidsPreview} record=${rec} media=${media}/><button type="button" className="btn" onClick=${()=>setTab("media")}>All airline media</button><${RecordAssets} key="fids-assets" onlyFids=${true} record=${rec} media=${media} setDraft=${setDraft} setBusy=${setBusy} setToast=${setToast}/>`:null}
    ${tab==="media"?html`<div ...${point("media")}><${MediaPlacementInspector} record=${rec} media=${media}/>
      ${["HOTEL","AIRPORT","ACTIVITY","GUIDED_TOUR","TRANSFER","PARTNER_TICKET"].includes(rec.entityType)?
        html`<${GuideWalkEditor} record=${rec} media=${media} update=${update}/>`:null}<${RecordAssets} record=${rec} media=${media} setDraft=${setDraft} setBusy=${setBusy} setToast=${setToast}/></div>`:null}
    ${tab==="relations"?html`<${RelationPanel} draft=${draft} setDraft=${setDraft} records=${refs} openRelated=${openRelated?row=>{if(confirm("Open related record? Existing-record edits may be recovered in this staff session if the saved bundle is unchanged. New records are not retained."))openRelated({id:row.id,type:row.entityType})}:undefined}/>`:null}
    ${tab==="catalog"?html`<div className="formgrid three">
      <${Field} label="Website Placement" type="select" options=${[{value:"NONE",label:"None"},...(capabilities.partnerPlacement?[]:[{value:"SKANDI_COLLECTION",label:"SKANDI Collection"}]),...(["SUPPLIER","AIRLINE"].includes(rec.entityType)?[{value:"SKANDI_PARTNER",label:"SKANDI Partner"}]:[])]} value=${catalog.catalogType||"NONE"} onChange=${v=>setCatalog("catalogType",v)}/>
      ${!capabilities.partnerPlacement?html`<${Field} label="SKANDI Collection Level" type="select" options=${[{value:"",label:"None"},...(["SELECT","SIGNATURE","EXCELSIOR"].map(value=>({value,label:value[0]+value.slice(1).toLowerCase()}))),...(!["","SELECT","SIGNATURE","EXCELSIOR"].includes(hotelTierForDisplay("",catalog.partnerTier))?[{value:hotelTierForDisplay("",catalog.partnerTier),label:`Previous value: ${hotelTierForDisplay("",catalog.partnerTier)} — review`,disabled:true}]:[])]} value=${hotelTierForDisplay("",catalog.partnerTier)} onChange=${v=>setCatalog("partnerTier",v)}/>`:null}
      <div className="field"><label>Search order</label><small>Automatic: Excelsior, Signature, Select, Partner, then other inventory. Featured items appear first within each level.</small></div>
      <${Toggle} label="Searchable" value=${catalog.searchable===true} onChange=${v=>setCatalog("searchable",v)}/>
      <${Toggle} label="Featured" value=${catalog.featured===true} onChange=${v=>setCatalog("featured",v)}/>
      <${Toggle} label="Homepage Featured" value=${catalog.homepageFeatured===true} onChange=${v=>setCatalog("homepageFeatured",v)}/>
      <${Field} label="Public Label" value=${catalog.publicLabel||""} onChange=${v=>setCatalog("publicLabel",v)}/>
      <${Field} label="Badge" value=${catalog.badge||""} onChange=${v=>setCatalog("badge",v)}/>
      <${ListField} label="Search Keywords — comma separated" value=${catalog.searchKeywords} separator=", " onChange=${v=>setCatalog("searchKeywords",v)} full=${true}/>
      <${MarketSelector} value=${catalog.marketCodes} onChange=${v=>setCatalog("marketCodes",v)}/>
      <${Field} label="Catalog valid from" type="date" value=${catalog.validFrom||""} onChange=${v=>setCatalog("validFrom",v)}/><${Field} label="Catalog valid to" type="date" value=${catalog.validTo||""} onChange=${v=>setCatalog("validTo",v)}/>
      <${ListField} label="Sales Channels — comma separated" value=${catalog.salesChannels} separator=", " onChange=${v=>setCatalog("salesChannels",v)}/>
      <${Toggle} label="Active Placement" value=${catalog.active!==false} onChange=${v=>setCatalog("active",v)}/>
    </div>`:null}
    ${tab==="publishing"?html`<div>
      <${InventoryRecordHistory} recordId=${rec.id} onRestore=${change=>{setDraft(old=>restoreInventoryEditorialField(old,change));setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));setValidation(null);setToast("Previous value copied to draft. Review and save normally.")}}/>
      <div className="formgrid three">
        ${capabilities.seo?html`<${Field} label="Website address" type="url" value=${rec.seo?.canonicalUrl||""} disabled=${true} help="Generated from the published page and its Explore path."/>
        <${Toggle} label="Exclude from Search Engines" value=${rec.seo?.noIndex===true} onChange=${v=>update("seo.noIndex",v)}/>
        <${ListField} label="SEO Keywords — one per line" value=${rec.seo?.keywords} onChange=${v=>update("seo.keywords",v)}/>`:null}
        ${capabilities.content?html`<${Field} label="Publish Date" type="date" value=${rec.publication?.publishAt||""} onChange=${v=>update("publication.publishAt",v)}/>
        <${Field} label="Unpublish Date" type="date" value=${rec.publication?.unpublishAt||""} onChange=${v=>update("publication.unpublishAt",v)}/>`:null}
        <${Field} label="Source" disabled=${rec.source==="TIQETS"} type="select" options=${(smartOptions("source",rec.source||"SKANDI")||[]).map(value=>({value,label:sourceDisplayLabel(value)}))} value=${rec.source||"SKANDI"} onChange=${v=>update("source",v)}/>
        <${Field} label="Source Reference" disabled=${rec.source==="TIQETS"} value=${rec.sourceReference||""} onChange=${v=>update("sourceReference",v)}/>
      </div>
      ${capabilities.seo?html`<div className="hr"></div><div className="sectiontitle">Social sharing</div>
      <div className="formgrid">
        <${Field} label="Page name" value=${rec.seo?.pageName||rec.name} disabled=${true}/>
        <${Field} label="Social title" value=${rec.seo?.ogTitle||""} onChange=${value=>update("seo.ogTitle",value)}/>
        <${Field} label="Social description" type="textarea" value=${rec.seo?.ogDescription||""} onChange=${value=>update("seo.ogDescription",value)}/>
        <${Field} label="Social image" value=${rec.seo?.ogImage||""} disabled=${true} help="Choose a Social share image in Media."/>
      </div>
      <div className="hr"></div><div className="sectiontitle">Additional SEO fields</div>
      <${SmartObjectEditor} value=${rec.seo||{}} exclude=${["title","seoTitle","canonicalUrl","noIndex","description","seoDescription","keywords","generated","pageName","canonicalSlug","ogDescription","ogTitle","ogImage","ogUrl","ogType"]} onChange=${v=>setSection("seo",v)}/>`:null}
      ${capabilities.content?html`<div className="hr"></div><div className="sectiontitle">Additional Publication Fields</div>
      <${SmartObjectEditor} value=${rec.publication||{}} exclude=${["reviewStatus","publishAt","unpublishAt","owner","approvedBy","verification","fieldVerification","fieldVerificationState"]} onChange=${v=>setSection("publication",v)}/>`:null}
    </div>`:null}
  <//>`;
}




function safeUrl(url){const v=text(url);return /^https?:\/\//i.test(v)?v:""}
function ProviderDetailGrid({resource,type}){
  const rows=[];
  const add=(label,value,kind="text")=>{if(value===undefined||value===null||value===""||(Array.isArray(value)&&!value.length))return;rows.push({label,value,kind})};
  add("Supplier Reference",resource?.id);
  add("Name",resource?.name);
  add("IATA code",resource?.iataCode);
  add("ICAO code",resource?.icaoCode);
  add("Country",resource?.iataCountryCode||resource?.location?.address?.countryCode);
  add("City",resource?.cityName||resource?.location?.address?.cityName);
  add("Time zone",resource?.timeZone);
  add("Latitude",resource?.latitude??resource?.location?.latitude);
  add("Longitude",resource?.longitude??resource?.location?.longitude);
  add("Rating",resource?.rating);
  add("Review score",resource?.reviewScore);
  add("Review count",resource?.reviewCount);
  add("Brand",resource?.brand?.name);
  add("Brand ID",resource?.brand?.id);
  add("Chain",resource?.chain?.name);
  add("Chain ID",resource?.chain?.id);
  add("Loyalty programme",resource?.supportedLoyaltyProgramme);
  add("Phone",resource?.phoneNumber);
  add("Email",resource?.email);
  add("Conditions of carriage",resource?.conditionsOfCarriageUrl,"url");
  add("Logo symbol",resource?.logoSymbolUrl,"url");
  add("Logo lockup",resource?.logoLockupUrl,"url");
  add("Airports",Array.isArray(resource?.airports)?resource.airports.map(x=>`${x.iataCode||""} ${x.name||""}`.trim()).join(", "):"");
  add("Address",resource?.location?.address?[resource.location.address.lineOne,resource.location.address.cityName,resource.location.address.region,resource.location.address.postalCode,resource.location.address.countryCode].filter(Boolean).join(", "):"");
  return html`<div className="detailgrid">${rows.map(r=>html`<div className="detailcell"><small>${r.label}</small><div>${r.kind==="url"&&safeUrl(r.value)?html`<a href=${r.value} target="_blank" rel="noreferrer">${r.value}</a>`:text(r.value)}</div></div>`)}</div>`
}

function updateSavedRecord(setBoot,result){
  const record=result?.bundle?.record||result?.record;
  if(!record?.id)return;
  setBoot(previous=>{
    if(!previous)return previous;
    const moved=new Set(result.reparented||[]);
    const replace=list=>[...(list||[]).filter(item=>!(item.id===record.id&&item.entityType===record.entityType))
      .map(item=>moved.has(item.id)?{...item,parentEntityId:record.id}:item),record];
    return {...previous,records:replace(previous.records),...(record.entityType==="AIRLINE"?{airlines:replace(previous.airlines)}:{}),...(record.entityType==="MANUFACTURER"?{aircraft:(previous.aircraft||[]).map(item=>item.manufacturerId===record.id?{...item,manufacturer:record.name}:item)}:{})};
  });
}
function supplierReviewValue(value){
  if(value===null||value===undefined||value==="")return "—";
  if(Array.isArray(value))return value.map(supplierReviewValue).join(", ")||"—";
  if(typeof value==="object")return Object.entries(value).map(([field,item])=>`${prettyKey(field)}: ${supplierReviewValue(item)}`).join(" · ")||"—";
  return text(value);
}
function SupplierComparisonTable({rows}){
  if(!rows?.length)return null;
  return html`<div className="tablewrap"><table className="table"><thead><tr><th>Field</th><th>SKANDI</th><th>Supplier</th><th>Decision</th></tr></thead>
    <tbody>${rows.map(row=>html`<tr key=${row.fieldPath}><td>${row.label}</td><td>${supplierReviewValue(row.staff)}</td><td>${supplierReviewValue(row.provider)}</td><td>${row.decision}</td></tr>`)}</tbody></table></div>`;
}
function BulkSupplierReconciliation({boot,setBusy,setToast,initialReview}){
  const [search,setSearch]=useState(initialReview?.record.name||""),[selected,setSelected]=useState(initialReview?[initialReview.record.id]:[]),
    [reviews,setReviews]=useState(initialReview?[{record:initialReview.record,review:initialReview.data,state:"REVIEW"}]:[]),[approved,setApproved]=useState([]),[running,setRunning]=useState(false);
  const lock=useRef(false);
  const records=(boot.records||[]).filter(r=>r.source==="DUFFEL"&&r.sourceReference&&r.active!==false&&r.status!=="ARCHIVED"&&["HOTEL","AIRLINE","AIRPORT","CITY","DESTINATION"].includes(r.entityType));
  const visible=records.filter(r=>[r.name,r.code,r.sourceReference].join(" ").toLowerCase().includes(search.toLowerCase())).slice(0,100);
  function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<8?[...old,id]:old);setReviews([]);setApproved([])}
  async function preview(){
    if(lock.current||!selected.length)return;
    lock.current=true;setRunning(true);setReviews([]);setApproved([]);
    const rows=[];
    try{for(const id of selected){const record=records.find(r=>r.id===id);if(!record)continue;
      setBusy("Previewing "+record.name+"…");
      try{const review=await request("INVENTORY_PROVIDER_PREVIEW_REFRESH",{id,entityType:record.entityType});if(review?.ok!==true||!/^[a-f0-9]{64}$/.test(review.revision))throw new Error("Preview unavailable.");rows.push({record,review,state:"REVIEW"})}catch(e){rows.push({record,state:"FAILED",message:e.message})}
      setReviews([...rows]);
    }}finally{lock.current=false;setRunning(false);setBusy("")}
  }
  async function apply(){
    if(lock.current||!approved.length||!confirm("Apply the selected supplier refresh proposals? Existing supplier snapshots may change and missing canonical facts may be filled. This does not publish or release inventory."))return;
    lock.current=true;setRunning(true);
    const rows=[...reviews];let saved=0;
    try{for(let i=0;i<rows.length;i++){
      const row=rows[i];if(row.state!=="REVIEW"||!approved.includes(row.record.id))continue;
      setBusy("Refreshing "+row.record.name+"…");
      try{const result=await request("INVENTORY_PROVIDER_REFRESH",{id:row.record.id,entityType:row.record.entityType,expectedReview:row.review.revision});if(result?.ok!==true)throw new Error("Refresh not confirmed.");rows[i]={...row,state:"SAVED"};saved++}catch(e){rows[i]={...row,state:"FAILED",message:e.message+" — reopen preview before retrying"}}
      setReviews([...rows]);
    }setToast(saved+" supplier refresh(es) confirmed. Check the per-record outcomes.",rows.some(r=>r.state==="FAILED"))}
    finally{setApproved([]);lock.current=false;setRunning(false);setBusy("")}
  }
  const display=value=>value==null?"—":typeof value==="object"?JSON.stringify(value):String(value);
  return html`<div className="card panel"><div className="paneltitle">Bulk supplier reconciliation</div><small>Select up to 8 existing Duffel-linked records. Preview first, then explicitly approve each proposal. Changes compare old and new supplier snapshots; local filled-field proposals are listed separately. Individual saves are audited; a batch is not atomic.</small>
    <${Field} label="Find linked records" value=${search} onChange=${setSearch} disabled=${running}/><small>${selected.length}/8 selected · first 100 matches shown</small>
    <div className="tablewrap"><table className="table"><tbody>${visible.map(row=>html`<tr><td><input type="checkbox" aria-label=${"Select "+row.name} checked=${selected.includes(row.id)} disabled=${running||(!selected.includes(row.id)&&selected.length>=8)} onChange=${()=>toggle(row.id)}/></td><td>${row.code} · ${row.name}</td><td>${row.entityType}</td></tr>`)}</tbody></table></div>
    <button className="btn cyan" disabled=${running||!selected.length} onClick=${preview}>Preview selected records</button>
    ${reviews.map(row=>html`<div className="smartobject"><div className="paneltitle"><b>${row.record.name}</b><span>${row.state}</span></div>${row.review?html`<div className="tablewrap"><table className="table"><thead><tr><th>Supplier field</th><th>Previous snapshot</th><th>Current supplier</th></tr></thead><tbody>${(row.review.changes||[]).map(change=>html`<tr><td>${change.field}</td><td>${display(change.before)}</td><td>${display(change.after)}</td></tr>`)}</tbody></table></div><small>Canonical fields proposed to fill: ${(row.review.filledFields||[]).join(", ")||"None"}.</small><${SupplierComparisonTable} rows=${row.review.comparison}/>`:null}
      ${row.message?html`<div className="notice bad">${row.message}</div>`:null}
      ${row.state==="REVIEW"?html`<label><input type="checkbox" checked=${approved.includes(row.record.id)} disabled=${running} onChange=${e=>setApproved(old=>e.target.checked?[...old,row.record.id]:old.filter(id=>id!==row.record.id))}/> Apply this reviewed proposal</label>`:null}</div>`)}
    ${reviews.length?html`<button className="btn primary" disabled=${running||!approved.length} onClick=${apply}>Apply ${approved.length} approved refresh(es)</button>`:null}
  </div>`;
}

function FidsAirlineDirectory({setBusy,setToast,initialQuery=""}){
  const [rows,setRows]=useState([]),[mainCodes,setMainCodes]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [query,setQuery]=useState(initialQuery),[filter,setFilter]=useState(""),[found,setFound]=useState([]),[selected,setSelected]=useState([]),[searched,setSearched]=useState(false);
  const [edit,setEdit]=useState(null),[picker,setPicker]=useState(null),[working,setWorking]=useState(false),[report,setReport]=useState([]);
  const [runtimeVersion,setRuntimeVersion]=useState(""),[artworkWarning,setArtworkWarning]=useState("");
  const [directoryReady,setDirectoryReady]=useState(false);
  const [directoryError,setDirectoryError]=useState("");
  const fidsError=(e,fallback)=>{const code=text(e?.code);return ({FIDS_RUNTIME_OUTDATED:"Wix backend is outdated: replace supabaseServer.js with the matching runtime.",INVENTORY_ACTION_NOT_SUPPORTED:"Wix Inventory backend does not support this FIDS action. Replace inventory.js and inventory.web.js together.",SUPABASE_OBJECT_NOT_ALLOWED:"Wix backend is outdated: the FIDS table is not in its allowlist.",FIDS_DIRECTORY_READ_FAILED:"The FIDS database could not be read. Check the Wix server connection.",FIDS_DIRECTORY_ACCESS_FAILED:"The server credential was rejected. Verify the existing Wix Supabase server credential.",FIDS_DIRECTORY_SCHEMA_FAILED:"The connected Supabase Data API does not recognize the directory table. Verify the project and schema cache.",FIDS_RESPONSE_INVALID:"The directory returned an invalid response.",FIDS_SUPPLIER_SEARCH_FAILED:"Duffel airline lookup failed. Check the supplier connection."})[code]||employeeErrorMessage(e?.message,fallback)+(code&&/^[A-Z][A-Z0-9_]{3,80}$/.test(code)?" ["+code+"]":"")};
  async function load(){
    setLoading(true);setDirectoryError("");setArtworkWarning("");setDirectoryReady(false);
    try{const result=await request("INVENTORY_FIDS_LIST");if(result.ok!==true||!Array.isArray(result.rows))throw Object.assign(new Error("Invalid directory response."),{code:"FIDS_RESPONSE_INVALID"});setRows(result.rows);setMainCodes(result.mainCodes||[]);setRuntimeVersion(result.version||"Previous runtime");setArtworkWarning(result.artworkWarning||"");setDirectoryReady(true)}catch(e){setDirectoryError(fidsError(e,"FIDS directory unavailable. Refresh to try again."))}finally{setLoading(false)}
  }
  async function search(term=query){
    setWorking(true);setError("");setSelected([]);setReport([]);setFound([]);setSearched(false);
    try{const result=await request("INVENTORY_FIDS_SEARCH",{query:term});if(result.ok!==true||!Array.isArray(result.items))throw Object.assign(new Error("Invalid supplier response."),{code:"FIDS_RESPONSE_INVALID"});setFound(result.items);setSearched(true)}catch(e){setError(fidsError(e,"Supplier search unavailable."))}finally{setWorking(false)}
  }
  useEffect(()=>{load();if(initialQuery)search(initialQuery)},[]);
  async function importSelected(){
    if(!selected.length||working||!directoryReady)return;
    setWorking(true);setReport([]);setError("");
    try{
      const outcomes=[];
      for(const providerId of selected){const result=await request("INVENTORY_FIDS_IMPORT",{providerIds:[providerId]});if(result.ok!==true||!Array.isArray(result.results)||!result.results.length)throw new Error("Import response could not be confirmed.");outcomes.push(...result.results);setReport([...outcomes]);}
      setSelected([]);
      await load();
      const refreshed=await request("INVENTORY_FIDS_SEARCH",{query});setFound(refreshed.items||[]);
    }catch(e){setError(fidsError(e,"Import failed. Review the directory before retrying."))}finally{setWorking(false)}
  }
  async function save(){
    if(!edit||working)return;
    setWorking(true);setError("");
    try{
      const payload={id:edit.id,updatedAt:edit.updated_at,icaoCode:edit.icao_code||"",active:edit.active};
      for(const key of ["logoLight","logoDark","fidsLogo"])if(edit.changedArtwork?.[key])payload[key+"AssetId"]=edit[key]?.id||"";
      const saved=await request("INVENTORY_FIDS_SAVE",payload);if(saved.ok!==true)throw new Error("The save could not be confirmed.");
      setEdit(null);await load();setToast("FIDS airline saved.");
    }catch(e){setToast(e.message,true)}finally{setWorking(false)}
  }
  async function refresh(row){
    setWorking(true);setError("");
    try{await request("INVENTORY_FIDS_REFRESH",{id:row.id});await load();setToast("Supplier identity refreshed.")}catch(e){setToast(e.message,true)}finally{setWorking(false)}
  }
  const options=[["logoLight","Logo for light backgrounds"],["logoDark","Logo for dark backgrounds"],["fidsLogo","FIDS logo (manual artwork)"]];
  const eligible=found.filter(item=>!item.main&&!item.exists),visible=rows.filter(row=>[row.airline_name,row.iata_code,row.icao_code,row.code].join(" ").toLowerCase().includes(filter.toLowerCase()));
  return html`<div className="grid">
    <div className="card panel">
      <div className="paneltitle"><span>FIDS-only airline references</span><button className="btn" disabled=${loading||working} onClick=${load}>Refresh directory</button></div>
      <p className="sub">These records supply airline identity and artwork to flight information displays only. Main airline inventory always takes precedence, including unpublished main records. Supplier logos and manually assigned FIDS artwork are separate.</p>
      <div className="formgrid"><${Field} label="Filter directory" value=${filter} onChange=${setFilter}/></div>
      ${directoryError?html`<p role="alert" className="notice bad">${directoryError}</p>`:null}
      ${runtimeVersion?html`<small>Backend: ${runtimeVersion}</small>`:null}${artworkWarning?html`<p role="status" className="notice warn">${artworkWarning}</p>`:null}
      ${error?html`<p role="alert" className="notice bad">${error}</p>`:null}
      ${loading?html`<p role="status">Loading directory…</p>`:!directoryReady?html`<div className="empty">Directory not connected. Refresh after checking the error above.</div>`:html`<div className="tablewrap"><table className="table"><thead><tr><th>Airline</th><th>Code</th><th>ICAO</th><th>FIDS artwork</th><th>Status</th><th></th></tr></thead><tbody>
      ${visible.length?visible.map(row=>html`<tr key=${row.id}><td><div className="providerresult"><div className="providerlogo">${row.supplier_logo_url?html`<img src=${row.supplier_logo_url} alt=""/>`:html`<b>${row.iata_code}</b>`}</div><div><b>${row.airline_name}</b><div className="sub">${row.code}</div></div></div></td><td>${row.iata_code}</td><td>${row.icao_code||"Not supplied"}</td><td>${row.fidsLogo?.publicUrl?html`<img className="fids-directory-preview" src=${row.fidsLogo.publicUrl} alt="Assigned FIDS logo"/>`:"Standard logo fallback"}</td><td>${row.superseded?"Main inventory takes precedence":row.active?"Active":"Inactive"}</td><td><div className="provideractions"><button className="btn small" disabled=${working} onClick=${()=>setEdit({...row})}>Edit</button><button className="btn small" disabled=${working} onClick=${()=>refresh(row)}>Sync supplier</button></div></td></tr>`):html`<tr><td colSpan="6" className="empty">No matching FIDS-only references.</td></tr>`}
      </tbody></table></div>`}
    </div>
    <div className="card panel">
      <div className="paneltitle"><span>Add from supplier · Duffel</span></div>
      <div className="formgrid"><${Field} label="Airline name or IATA" value=${query} onChange=${setQuery} help="Leave blank to browse the first 200 supplier airlines."/></div>
      <div className="toolbar"><button className="btn primary" disabled=${working} onClick=${()=>search()}>Search supplier</button><button className="btn" disabled=${working||!eligible.length} onClick=${()=>setSelected(eligible.slice(0,20).map(item=>item.providerId))}>Select up to 20</button><button className="btn primary" disabled=${working||!directoryReady||!selected.length} onClick=${importSelected}>Add selected to FIDS (${selected.length})</button></div>
      ${working?html`<p role="status">Processing supplier request…</p>`:null}
      ${report.length?html`<div className="notice" role="status">${report.map(item=>html`<div key=${item.providerId}>${item.iata||item.providerId} · ${prettyKey(item.status)}${item.code?" · "+item.code:""}${item.message?" · "+item.message:""}</div>`)}</div>`:null}
      ${searched?html`<div className="tablewrap"><table className="table"><thead><tr><th>Select</th><th>Airline</th><th>IATA</th><th>Status</th></tr></thead><tbody>${found.length?found.map(item=>html`<tr key=${item.providerId}><td><input type="checkbox" aria-label=${"Select "+item.name} disabled=${working||item.main||item.exists||(!selected.includes(item.providerId)&&selected.length>=20)} checked=${selected.includes(item.providerId)} onChange=${e=>setSelected(old=>e.target.checked?[...old,item.providerId]:old.filter(id=>id!==item.providerId))}/></td><td><div className="providerresult"><div className="providerlogo">${item.logo?html`<img src=${item.logo} alt=""/>`:html`<b>${item.iata}</b>`}</div><b>${item.name}</b></div></td><td>${item.iata}</td><td>${item.main?"Main inventory":item.exists?"Already in FIDS":"Available"}</td></tr>`):html`<tr><td colSpan="4">No results.</td></tr>`}</tbody></table></div>`:null}
      <small>Supplier ICAO codes are imported when supplied. Otherwise, verify and enter the correct ICAO code after import.</small>
    </div>
    ${edit?html`<${Modal} title=${edit.airline_name+" · "+edit.iata_code} onClose=${()=>{if(!working)setEdit(null)}} actions=${html`<button className="btn" disabled=${working} onClick=${()=>setEdit(null)}>Cancel</button><button className="btn primary" disabled=${working} onClick=${save}>Save changes</button>`}>
      <div className="formgrid"><${Field} label="Internal code" value=${edit.code} disabled=${true}/><${Field} label="IATA" value=${edit.iata_code} disabled=${true}/><${Field} label="ICAO (verified)" value=${edit.icao_code||""} onChange=${v=>setEdit(old=>({...old,icao_code:v.toUpperCase()}))}/><label className="field"><span>Active in FIDS</span><input type="checkbox" checked=${edit.active} onChange=${e=>setEdit(old=>({...old,active:e.target.checked}))}/></label></div>
      <p>Supplier reference: ${edit.source_reference} · Last sync: ${edit.synced_at}</p>
      <div className="smartobject"><b>Standard supplier logo</b>${edit.supplier_logo_url?html`<img className="fids-directory-preview" src=${edit.supplier_logo_url} alt="Supplier logo"/>`:html`<small>Not supplied</small>`}</div>
      <div className="formgrid">${options.map(([key,label])=>html`<div className="smartobject" key=${key}><b>${label}</b><div className=${"fids-logo-preview "+(key==="logoDark"?"dark":"light")}>${edit[key]?.publicUrl?html`<img src=${edit[key].publicUrl} alt=${label}/>`:html`<span>${edit.iata_code} · Not assigned</span>`}</div><div className="toolbar"><button className="btn small" onClick=${()=>setPicker(key)}>Choose asset</button>${edit[key]?html`<button className="btn small" onClick=${()=>setEdit(old=>({...old,[key]:null,changedArtwork:{...old.changedArtwork,[key]:true}}))}>Remove</button>`:null}</div></div>`)}</div>
    </${Modal}>`:null}
    ${picker&&edit?html`<${AssetLibraryModal} context=${{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:"AIRLINES",libraryFolder:edit.airline_name,category:picker==="fidsLogo"?"FIDS_LOGO":picker==="logoDark"?"LOGO_DARK":"LOGO_LIGHT",system:"Inventory Control",contextSystem:"Inventory Control",contextRecordType:"FIDS_AIRLINE",contextRecordId:edit.id,fieldName:picker,role:picker}} onClose=${()=>setPicker(null)} onSelect=${asset=>{const value=Array.isArray(asset)?asset[0]:asset;if(value?.id)setEdit(old=>({...old,[picker]:value,changedArtwork:{...old.changedArtwork,[picker]:true}}));setPicker(null)}} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`;
}

function ProviderWorkspace({boot,setBoot,setBusy,setToast,initialResource,setView,openAircraft,draftStore,openFidsDirectory,initialReview}){
  const typeOptions=[["HOTEL","Hotels"],["AIRLINE","Airlines"],["AIRPORT","Airports"],["DESTINATION","Destinations / Cities"],["AIRCRAFT","Aircraft reference"],["PARTNER_TICKET","Tiqets attractions & tickets"]];
  const [mode,setMode]=useState(initialReview?"bulk":"collection");
  const [incomingReview,setIncomingReview]=useState(initialReview);
  const [resourceType,setResourceType]=useState(()=>typeOptions.some(([type])=>type===initialResource)?initialResource:"HOTEL");
  const [query,setQuery]=useState("");
  const [results,setResults]=useState([]);
  const [detail,setDetail]=useState(null);
  const [editor,setEditor]=useState(null);
  const [destinationId,setDestinationId]=useState("");
  const [areaId,setAreaId]=useState("");
  const [countryId,setCountryId]=useState("");
  const [tiqetsParent,setTiqetsParent]=useState("");
  const [tiqetsStart,setTiqetsStart]=useState("");
  const [tiqetsEnd,setTiqetsEnd]=useState("");
  const [tiqetsAvailability,setTiqetsAvailability]=useState(null);
  const [tiqetsCountry,setTiqetsCountry]=useState(""),[tiqetsCity,setTiqetsCity]=useState(""),[tiqetsTag,setTiqetsTag]=useState("");
  const [tiqetsCountries,setTiqetsCountries]=useState([]),[tiqetsCities,setTiqetsCities]=useState([]),[tiqetsTags,setTiqetsTags]=useState([]);
  const [tiqetsPages,setTiqetsPages]=useState(null),[tiqetsSelected,setTiqetsSelected]=useState([]),[tiqetsBatch,setTiqetsBatch]=useState([]),[tiqetsAffiliate,setTiqetsAffiliate]=useState(null),[tiqetsRefError,setTiqetsRefError]=useState("");
  const [tiqetsCurrency,setTiqetsCurrency]=useState("EUR");
  const [rates,setRates]=useState([]);
  const [rateEdit,setRateEdit]=useState(null);
  const [rateLookup,setRateLookup]=useState("");
  const [rateLookupResults,setRateLookupResults]=useState([]);
  const [supplierReview,setSupplierReview]=useState(null);
  const supplierRefreshing=useRef(false);
  const destinations=(boot.records||[]).filter(r=>r.entityType==="DESTINATION"&&r.status!=="ARCHIVED");
  const areas=(boot.records||[]).filter(r=>r.entityType==="AREA"&&r.status!=="ARCHIVED");
  const countries=(boot.records||[]).filter(r=>r.entityType==="COUNTRY"&&r.status!=="ARCHIVED");
  async function loadTiqetsReferences(type,countryId=""){
    const rows=[];
    for(let page=1;page<=8;page++){
      const r=await request("INVENTORY_TIQETS_REFERENCE",{type,countryId,page,pageSize:100});
      rows.push(...(r.items||[]));if(!r.pagination?.hasMore)break;
      if(page===8)setTiqetsRefError("Reference list is limited to the first 800 results. Use product name search for other locations.");
    }
    return rows;
  }
  useEffect(()=>{
    if(resourceType!=="PARTNER_TICKET")return;
    let active=true;setTiqetsRefError("");
    Promise.allSettled([loadTiqetsReferences("countries"),loadTiqetsReferences("tags")]).then(([c,t])=>{
      if(!active)return;
      if(c.status==="fulfilled")setTiqetsCountries(c.value);else setTiqetsRefError("Country lookup unavailable. Product name search still works.");
      if(t.status==="fulfilled")setTiqetsTags(t.value);
    });
    return()=>{active=false};
  },[resourceType]);
  useEffect(()=>{
    setTiqetsCity("");setTiqetsCities([]);
    if(resourceType!=="PARTNER_TICKET"||!tiqetsCountry)return;
    let active=true;loadTiqetsReferences("cities",tiqetsCountry).then(rows=>{if(active)setTiqetsCities(rows)}).catch(()=>{if(active)setTiqetsRefError("City lookup unavailable. Search by product name.")});
    return()=>{active=false};
  },[resourceType,tiqetsCountry]);
  const tiqetsFilters=()=>resourceType==="PARTNER_TICKET"?{countryId:tiqetsCountry,cityId:tiqetsCity,tagId:tiqetsTag,currency:tiqetsCurrency,page:tiqetsPages?.page||1}:{};
  async function search(page=1){
    if(!Number.isInteger(page))page=1;
    if(resourceType==="HOTEL"&&query.trim().length<3)return setToast("Enter at least 3 characters for a hotel search.",true);
    if(["AIRPORT","DESTINATION"].includes(resourceType)&&!query.trim())return setToast("Enter an airport, city or IATA code.",true);
    try{setBusy(`Searching ${resourceType.toLowerCase()}…`);const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60,...tiqetsFilters(),page});setResults(r.items||[]);setTiqetsPages(r.pagination||null);setTiqetsSelected([]);setDetail(null);if(!(r.items||[]).length)setToast("No matching results found.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function inspect(item){
    setTiqetsAvailability(null);setTiqetsAffiliate(null);
    try{setBusy("Loading supplier details…");const r=await request("INVENTORY_PROVIDER_GET_RESOURCE",{resourceType:item.entityType,providerId:item.providerId});setDetail(r)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function openExisting(item){
    const existing=item?.existingRecord;if(!existing?.id)return;
    if(item.entityType==="HOTEL"){setView("property");return}
    try{setBusy("Opening record…");const r=await request("INVENTORY_V9_GET_RECORD",{id:existing.id,entityType:item.entityType});setEditor(r)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function importItem(item,{linkExisting=false}={}){
    if(item.entityType==="AIRCRAFT")return setToast("Aircraft is reference-only here. Use Aircraft & Cabin Studio for SKANDI aircraft configuration.",true);
    if(item.importSupported===false)return setToast("This record cannot be added.",true);
    if(linkExisting&&!confirm(`Link ${item.name} to the existing SKANDI ${item.entityType.toLowerCase()} record?`))return;
    if(!linkExisting&&!confirm(`Add ${item.name} to Travel Inventory as a draft?`))return;
    const payload={resourceType:item.entityType,providerId:item.providerId,linkExisting};
    if(item.entityType==="HOTEL"){if(destinationId)payload.destinationId=destinationId;if(areaId)payload.areaId=areaId}
    if(item.entityType==="DESTINATION"&&countryId)payload.parentEntityId=countryId;
    if(item.entityType==="PARTNER_TICKET"&&tiqetsParent)payload.parentEntityId=tiqetsParent;
    try{
      setBusy(linkExisting?"Linking supplier record…":"Adding to Travel Inventory…");
      const r=await request("INVENTORY_PROVIDER_IMPORT",payload);
      if(r.conflict){setToast("A matching SKANDI record already exists. Use Link Supplier instead.",true);return}
      setToast(r.alreadyExists?"This record is already in Travel Inventory.":(r.linked?"Supplier information linked to the SKANDI record.":"Added to Travel Inventory as a draft."));
      const record=r.bundle?.record||r.bundle?.bundle?.record;
      if(record?.id){
        if(item.entityType==="HOTEL"){
          const snapshot=await request("INVENTORY_V9_REFRESH",{});
          setBoot(snapshot);
          setView("property");
        }else{const full=await request("INVENTORY_V9_GET_RECORD",{id:record.id,entityType:item.entityType});setEditor(full)}
      }
      const refreshed=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60,...tiqetsFilters()});setResults(refreshed.items||[]);
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function previewSource(item){
    const existing=item?.existingRecord;if(!existing?.id)return;
    if(supplierRefreshing.current)return;
    supplierRefreshing.current=true;
    try{
      setBusy("Checking supplier details…");
      const review=await request("INVENTORY_PROVIDER_PREVIEW_REFRESH",{entityType:item.entityType,id:existing.id});
      if(review.ok!==true||!/^[a-f0-9]{64}$/.test(review.revision))throw new Error("Supplier preview could not be confirmed.");
      setSupplierReview({item,review});
    }catch(error){setToast(error.message,true)}
    finally{supplierRefreshing.current=false;setBusy("")}
  }
  async function refreshSource(){
    if(!supplierReview||supplierRefreshing.current)return;
    const {item,review}=supplierReview;
    supplierRefreshing.current=true;
    try{
      setBusy("Updating supplier details…");
      const updated=await request("INVENTORY_PROVIDER_REFRESH",{entityType:item.entityType,id:item.existingRecord.id,expectedReview:review.revision});
      if(updated.ok!==true)throw new Error("Supplier refresh could not be confirmed.");
      setSupplierReview(null);
      setToast("Supplier details updated. SKANDI edits were kept.");
      const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType,query:query.trim(),limit:60});
      setResults(r.items||[]);
    }catch(error){setToast(error.message,true)}
    finally{supplierRefreshing.current=false;setBusy("")}
  }
  async function loadRates(){
    try{setBusy("Loading negotiated rates…");const r=await request("INVENTORY_NEGOTIATED_RATES_LIST",{limit:200});setRates(r.items||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  useEffect(()=>{if(mode==="rates"&&!rates.length)loadRates()},[mode]);
  function newRate(){setRateEdit({id:"",displayName:"",rateAccessCode:"",liveMode:false,scope:"accommodations",chainId:"",accommodationIds:[]})}
  async function editRate(row){
    try{setBusy("Loading negotiated rate…");const r=await request("INVENTORY_NEGOTIATED_RATE_GET",{id:row.id});const x=r.item||row;setRateEdit({...x,scope:x.chainId?"chain":"accommodations",accommodationIds:x.accommodationIds||[]})}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveRate(){
    const x=rateEdit||{};const payload={id:x.id,displayName:x.displayName,rateAccessCode:x.rateAccessCode};
    if(x.scope==="chain")payload.chainId=x.chainId;else payload.accommodationIds=x.accommodationIds||[];
    try{setBusy(x.id?"Updating negotiated rate…":"Creating negotiated rate…");await request(x.id?"INVENTORY_NEGOTIATED_RATE_UPDATE":"INVENTORY_NEGOTIATED_RATE_CREATE",payload);setRateEdit(null);setRateLookupResults([]);setToast(x.id?"Negotiated rate updated.":"Negotiated rate created.");await loadRates()}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function deleteRate(row){
    if(!confirm(`Delete negotiated rate ${row.displayName}? This changes the supplier rate setup.`))return;
    try{setBusy("Deleting negotiated rate…");await request("INVENTORY_NEGOTIATED_RATE_DELETE",{id:row.id});setToast("Negotiated rate deleted.");await loadRates()}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function searchRateHotels(){
    if(rateLookup.trim().length<3)return setToast("Enter at least 3 characters to find a hotel.",true);
    try{setBusy("Searching hotels…");const r=await request("INVENTORY_PROVIDER_SEARCH",{resourceType:"HOTEL",query:rateLookup.trim(),limit:25});setRateLookupResults(r.items||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function chooseRateHotel(item,scope){
    try{
      setBusy("Loading hotel source details…");const r=await request("INVENTORY_PROVIDER_GET_RESOURCE",{resourceType:"HOTEL",providerId:item.providerId});const hotel=r.resource||{};
      if(scope==="chain"){
        if(!hotel.chain?.id)return setToast("No chain reference was found for this hotel.",true);
        setRateEdit(x=>({...x,scope:"chain",chainId:hotel.chain.id,accommodationIds:[]}));setToast(`Using chain ${hotel.chain.name||hotel.chain.id}.`)
      }else{
        setRateEdit(x=>({...x,scope:"accommodations",chainId:"",accommodationIds:Array.from(new Set([...(x.accommodationIds||[]),item.providerId]))}));setToast(`${item.name} added to the negotiated-rate scope.`)
      }
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  function removeAccommodation(id){setRateEdit(x=>({...x,accommodationIds:(x.accommodationIds||[]).filter(v=>v!==id)}))}


  async function importTiqetsSelected(){
    if(!tiqetsSelected.length||!confirm("Import selected products as drafts?"))return;
    setBusy("Importing Tiqets drafts…");setTiqetsBatch([]);
    const outcomes=[];
    try{
      for(const providerId of tiqetsSelected){
        const r=await request("INVENTORY_TIQETS_BATCH",{providerIds:[providerId],parentEntityId:tiqetsParent});
        outcomes.push(...(r.results||[]));setTiqetsBatch([...outcomes]);
      }
      setTiqetsSelected([]);await search(tiqetsPages?.page||1);
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function verifyTiqetsAffiliate(){
    try{setBusy("Verifying affiliate link…");setTiqetsAffiliate(await request("INVENTORY_TIQETS_AFFILIATE",{providerId:detail?.item?.providerId}));}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function checkTiqetsAvailability(){
    const productId=detail?.item?.providerId;
    if(!productId||!tiqetsStart||!tiqetsEnd)return setToast("Choose the visit date range.",true);
    try{setBusy("Checking Tiqets availability…");setTiqetsAvailability(null);const result=await request("INVENTORY_TIQETS_AVAILABILITY",{providerId:productId,startDate:tiqetsStart,endDate:tiqetsEnd,currency:tiqetsCurrency});setTiqetsAvailability(result)}
    catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  const detailItem=detail?.item||null, detailResource=detail?.resource||null;
  return html`<div>
    <div className="providerhero"><div><h2>Supplier Directory</h2><p>Find and manage supplier records.</p></div></div>
    <div className="tabs">${[["collection","Add to Inventory"],["bulk","Bulk reconciliation"],["rates","Negotiated Hotel Rates"]].map(([k,l])=>html`<button className=${`tab ${mode===k?"active":""}`} onClick=${()=>{if(k!=="bulk")setIncomingReview(null);setMode(k)}}>${l}</button>`)}</div>

    ${mode==="bulk"?html`<${BulkSupplierReconciliation} initialReview=${incomingReview} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:null}
    ${mode==="collection"?html`<div className="grid">
      <div className="card panel"><div className="paneltitle"><span>Find a Supplier</span><span className="matchtag duffel">Supplier</span></div>
        <div className="formgrid three"><${Field} label="Resource type" type="select" value=${resourceType} options=${typeOptions.map(([value,label])=>({value,label}))} onChange=${v=>{setResourceType(v);setResults([]);setDetail(null)}}/><${Field} label="Search" full=${true} value=${query} onChange=${setQuery} help=${resourceType==="PARTNER_TICKET"?"Search the live Tiqets catalogue by product name or numeric ID.":resourceType==="HOTEL"?"Hotel name, city or property search term":"Name, city, IATA/ICAO or aircraft code"}/><div className="field"><label>Search Supplier</label><button className="btn primary" onClick=${search}>Search</button></div></div>
        ${resourceType==="PARTNER_TICKET"?html`<div className="scopebox"><div className="sectiontitle">Tiqets · Essential API · Production</div><p>Partner 192199. Live catalogue search and pagination. Imports create reviewable drafts. Content publication follows normal validation. Native booking is disabled; affiliate links require verified Sitebrand attribution.</p><div className="formgrid"><${Field} label="Country" type="select" value=${tiqetsCountry} onChange=${setTiqetsCountry} options=${[{value:"",label:"All countries"},...tiqetsCountries.map(r=>({value:r.id,label:r.name}))]}/><${Field} label="City" type="select" value=${tiqetsCity} onChange=${setTiqetsCity} options=${[{value:"",label:"All cities"},...tiqetsCities.map(r=>({value:r.id,label:r.name}))]}/><${Field} label="Category / tag" type="select" value=${tiqetsTag} onChange=${setTiqetsTag} options=${[{value:"",label:"All tags"},...tiqetsTags.map(r=>({value:r.id,label:r.name}))]}/><${Field} label="Price currency" type="select" value=${tiqetsCurrency} onChange=${setTiqetsCurrency} options=${["EUR","USD","SEK","NOK","DKK"].map(v=>({value:v,label:v}))}/></div>${tiqetsRefError?html`<p className="notice">${tiqetsRefError}</p>`:null}<div className="field"><label>Existing city or area for import</label><select className="select" value=${tiqetsParent} onChange=${e=>setTiqetsParent(e.target.value)}><option value="">Automatically match city and country, otherwise assign later</option>${(boot.records||[]).filter(r=>["CITY","DESTINATION","AREA"].includes(r.entityType)&&r.status!=="ARCHIVED").map(r=>html`<option value=${r.id}>${r.name} · ${r.code}</option>`)}</select></div></div>`:null}
        ${resourceType==="DESTINATION"?html`<div className="scopebox" style=${{marginTop:"10px"}}><div className="sectiontitle">Import geography</div><div className="field"><label>Parent country for new SKANDI destination</label><select className="select" value=${countryId} onChange=${e=>setCountryId(e.target.value)}><option value="">No parent yet · keep Draft</option>${countries.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div></div>`:null}
        ${resourceType==="HOTEL"?html`<div className="scopebox" style=${{marginTop:"10px"}}><div className="sectiontitle">Optional SKANDI geography</div><div className="formgrid"><div className="field"><label>Destination</label><select className="select" value=${destinationId} onChange=${e=>setDestinationId(e.target.value)}><option value="">Assign later</option>${destinations.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div><div className="field"><label>Area</label><select className="select" value=${areaId} onChange=${e=>setAreaId(e.target.value)}><option value="">Assign later</option>${areas.map(r=>html`<option value=${r.id}>${r.code} · ${r.name}</option>`)}</select></div></div></div>`:null}
      </div>
      <div className="card panel"><div className="paneltitle"><span>Search results</span><span className="pill">${results.length}</span></div>${resourceType==="PARTNER_TICKET"?html`<div className="toolbar"><button className="btn" disabled=${!tiqetsPages||tiqetsPages.page<=1} onClick=${()=>search(tiqetsPages.page-1)}>Previous</button><span>Page ${tiqetsPages?.page||1}${tiqetsPages?.total!=null?" · "+tiqetsPages.total+" results":""}</span><button className="btn" disabled=${!tiqetsPages?.hasMore} onClick=${()=>search(tiqetsPages.page+1)}>Next</button><button className="btn" onClick=${()=>setTiqetsSelected(results.filter(i=>!i.alreadyInSkandiCollection&&!i.canonicalMatch).slice(0,20).map(i=>i.providerId))}>Select up to 20</button><button className="btn primary" disabled=${!tiqetsSelected.length} onClick=${importTiqetsSelected}>Import selected (${tiqetsSelected.length})</button></div>${tiqetsBatch.length?html`<div className="notice">${tiqetsBatch.map(x=>html`<div>${x.providerId} · ${x.status}${x.code?" · "+x.code:""}</div>`)}</div>`:null}`:null}
        ${results.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Resource</th><th>Code</th><th>Supplier Reference</th><th>Status</th><th></th></tr></thead><tbody>${results.map(item=>html`<tr><td><div className="providerresult">${item.provider==="TIQETS"&&!item.alreadyInSkandiCollection&&!item.canonicalMatch?html`<input type="checkbox" aria-label=${"Select "+item.name} checked=${tiqetsSelected.includes(item.providerId)} disabled=${tiqetsSelected.length>=20&&!tiqetsSelected.includes(item.providerId)} onChange=${e=>setTiqetsSelected(old=>e.target.checked?[...old,item.providerId]:old.filter(v=>v!==item.providerId))}/>`:null}<div className="providerlogo">${item.preview?.images?.[0]?.url?html`<img src=${item.preview.images[0].url} alt=${item.preview.images[0].altText||item.name} title=${item.preview.images[0].credit||""}/>`:item.preview?.logoSymbolUrl?html`<img src=${item.preview.logoSymbolUrl}/>`:html`<b>${item.code||item.entityType.slice(0,3)}</b>`}</div><div><b>${item.name||"Unnamed resource"}</b><div className="sub">${item.secondary||resourceTypeDisplay(item.entityType||item.providerResourceType)}</div></div></div></td><td><b>${item.code||"—"}</b></td><td>${item.providerId}</td><td>${item.alreadyInSkandiCollection?html`<span className="matchtag collection">${item.existingRecord?.collectionType==="SKANDI_PARTNER"?"SKANDI Partner":"In Inventory"}</span>`:item.canonicalMatch?html`<span className="matchtag match">Existing record</span>`:item.importSupported===false?html`<span className="matchtag block">Reference only</span>`:html`<span className="matchtag duffel">${item.existingRecord?.collectionType==="SKANDI_PARTNER"?"SKANDI Partner":"Supplier only"}</span>`}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>inspect(item)}>Details</button>${item.entityType==="AIRLINE"&&!item.canonicalMatch&&!item.alreadyInSkandiCollection&&item.importSupported!==false?html`<button className="btn small" onClick=${()=>openFidsDirectory(item.name)}>Add to FIDS Directory</button>`:null}${item.alreadyInSkandiCollection?html`<button className="btn small" onClick=${()=>openExisting(item)}>Open</button><button className="btn small" onClick=${()=>previewSource(item)}>Review refresh</button>`:item.canonicalMatch?html`<button className="btn small cyan" disabled=${item.provider==="TIQETS"} onClick=${()=>importItem(item,{linkExisting:true})}>${item.provider==="TIQETS"?"Resolve code conflict":"Link Supplier"}</button>`:item.importSupported!==false?html`<button className="btn small primary" onClick=${()=>importItem(item)}>Add to Inventory</button>`:null}</div></td></tr>`)}</tbody></table></div>`:html`<div className="empty">Search Supplier to find hotels, airlines, airports, destinations/cities or aircraft references.</div>`}
      </div>
    </div>`:null}


    ${mode==="rates"?html`<div className="grid"><div className="card panel"><div className="paneltitle"><span>Negotiated hotel rates</span><div className="toolbar"><button className="btn" onClick=${loadRates}>Refresh</button><button className="btn primary" onClick=${newRate}>+ Negotiated Rate</button></div></div><div className="notice">Manage negotiated hotel rates.</div><div className="tablewrap" style=${{marginTop:"12px"}}><table className="table"><thead><tr><th>Display name</th><th>RAC</th><th>Environment</th><th>Scope</th><th>Supplier Reference</th><th></th></tr></thead><tbody>${rates.length?rates.map(r=>html`<tr><td><b>${r.displayName}</b></td><td>${r.rateAccessCode}</td><td>${r.liveMode?"LIVE":"TEST"}</td><td>${r.chainId?`Chain · ${r.chainId}`:`${(r.accommodationIds||[]).length} accommodation(s)`}</td><td>${r.id}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>editRate(r)}>Edit</button><button className="btn small danger" onClick=${()=>deleteRate(r)}>Delete</button></div></td></tr>`):html`<tr><td colSpan="6"><div className="empty">No negotiated rates found.</div></td></tr>`}</tbody></table></div></div></div>`:null}


    ${detail?html`<${Modal} title=${`Supplier Details · ${detailItem?.name||detailResource?.name||resourceType}`} onClose=${()=>setDetail(null)} actions=${html`<button className="btn" onClick=${()=>setDetail(null)}>Close</button>`}><div className="notice">Review the supplier details before adding or linking the record.</div><div className="hr"></div>${detail?.provider==="TIQETS"?html`<div><div className="notice">Supplier facts · ${detailResource?.name} · ${detailResource?.saleStatus||"Status not supplied"}</div><p>${[detailResource?.city,detailResource?.country,detailResource?.timezone].filter(Boolean).join(" · ")}</p>
      <div className="formgrid">${[["Venue",detailResource?.venue?.name],["Address",detailResource?.meetingPoint],["Duration",detailResource?.duration],["Rating",detailResource?.rating],["Supplier display price",detailResource?.displayPrice!=null?detailResource.displayPrice+" "+detailResource.currency:null],["Included",detailResource?.included],["Excluded",detailResource?.excluded],["Tagline",detailResource?.tagline],["Guide languages",(detailResource?.guideLanguages||[]).join(", ")],["Audio guide",(detailResource?.audioGuideLanguages||[]).join(", ")],["Wheelchair access",detailResource?.wheelchairAccess==null?"Not supplied":detailResource.wheelchairAccess?"Yes":"No"],["Cancellation",detailResource?.cancellation?.policy]].filter(([,v])=>v!=null&&v!=="").map(([label,v])=>html`<div className="smartobject"><b>${label}</b><p>${v}</p></div>`)}</div>
      <div className="sectiontitle">Supplier images</div>${detailResource?.images?.length?html`<div className="formgrid">${detailResource.images.map(image=>html`<figure className="smartobject"><img style=${{width:"100%",maxHeight:"140px",objectFit:"contain"}} src=${image.url} alt=${image.altText||detailResource.name}/><figcaption>${image.credit||"Credit not supplied"}</figcaption></figure>`)}</div>`:html`<p>${detailResource?.imageAccess?"No approved images were returned for this product.":"Image access is disabled. Enable the provider entitlement and server setting before using supplier photos."}</p>`}<div className="sectiontitle">Checkout requirements</div>${Object.entries(detailResource?.checkout?.information||{}).filter(([,v])=>v).map(([k,v])=>html`<div className="notice"><b>${prettyKey(k)}</b><p>${v}</p></div>`)}
      <div className="sectiontitle">Ticket variants</div>${detailResource?.variants?.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Variant</th><th>ID</th><th>Type</th><th>Max tickets</th></tr></thead><tbody>${detailResource.variants.map(v=>html`<tr><td>${v.label}</td><td>${v.id}</td><td>${v.type}</td><td>${v.maxPerOrder??"Not supplied"}</td></tr>`)}</tbody></table></div>`:html`<p>No variant data returned.</p>`}
      ${detailResource?.exhibitions?.length?html`<div className="sectiontitle">Exhibitions</div>${detailResource.exhibitions.map(v=>html`<p>${v.title} · ${v.fromDate} – ${v.toDate}</p>`)}`:null}
      ${detailResource?.resourceErrors?.length?html`<p className="notice">Some supplier resources could not be loaded: ${detailResource.resourceErrors.map(e=>e.resource).join(", ")}</p>`:null}
      <button className="btn" onClick=${verifyTiqetsAffiliate}>Verify affiliate link</button>${tiqetsAffiliate?html`<p className="notice">${tiqetsAffiliate.affiliateReady?"Attribution verified.":"Affiliate attribution not verified. Configure the exact Sitebrand in Wix and check the product sale status."}</p>`:null}
      <div className="formgrid"><div className="field"><label>Visit from</label><input className="input" type="date" value=${tiqetsStart} onChange=${e=>setTiqetsStart(e.target.value)}/></div><div className="field"><label>Visit through</label><input className="input" type="date" value=${tiqetsEnd} onChange=${e=>setTiqetsEnd(e.target.value)}/></div></div><button className="btn" onClick=${checkTiqetsAvailability}>Check availability & opening hours</button>${tiqetsAvailability?html`<div className="notice">Sales enabled: ${tiqetsAvailability.salesEnabled===true?"Yes":tiqetsAvailability.salesEnabled===false?"No":"Not supplied"}. ${tiqetsAvailability.availabilityVerified?"Supplier availability response validated.":"Availability response not recognized."}</div><div className="tablewrap"><table className="table"><thead><tr><th>Visit date</th><th>Available</th><th>Supplier price</th></tr></thead><tbody>${(tiqetsAvailability.dates||[]).map(d=>html`<tr><td>${d.date}</td><td>${d.availability??"Not supplied"}</td><td>${d.price!=null?d.price+" "+d.currency:"Not supplied"}</td></tr>`)}</tbody></table></div>${tiqetsAvailability.openingTimes?.openings?.length?html`<div className="sectiontitle">Opening hours</div>${tiqetsAvailability.openingTimes.openings.map(v=>html`<p>${v.date} · ${v.from_time} – ${v.to_time} · ${v.timezone}</p>`)}`:null}`:null}</div>`:html`<${ProviderDetailGrid} resource=${detailResource||detailItem?.preview||{}} type=${detail?.entityType||resourceType}/>`}${detailResource?.description?html`<div><div className="hr"></div><div className="sectiontitle">Supplier description</div><div className="notice">${detailResource.description}</div></div>`:null}</${Modal}>`:null}

    ${supplierReview?html`<${Modal} title=${`Review supplier refresh · ${supplierReview.item.existingRecord.name||supplierReview.item.name}`} onClose=${()=>setSupplierReview(null)}
      actions=${html`<button type="button" className="btn" onClick=${()=>previewSource(supplierReview.item)}>Check again</button><button type="button" className="btn primary" onClick=${refreshSource}>Apply supplier refresh</button>`}>
      <p className="sub">Review the latest supplier facts. The refresh keeps SKANDI edits according to the existing field rules.</p>
      ${supplierReview.review.changes?.length?html`<div className="tablewrap"><table className="table">
        <thead><tr><th scope="col">Supplier field</th><th scope="col">Saved supplier snapshot</th><th scope="col">Latest supplier snapshot</th></tr></thead>
        <tbody>${supplierReview.review.changes.map(row=>html`<tr key=${row.field}><th scope="row">${prettyKey(row.field)}</th>
          <td>${supplierReviewValue(row.before)}</td><td>${supplierReviewValue(row.after)}</td></tr>`)}</tbody>
      </table></div>`:html`<div className="notice">No changes to the displayed supplier fields.</div>`}
      ${supplierReview.review.filledFields?.length?html`<p>Inventory fields to be filled from the supplier: ${supplierReview.review.filledFields.map(prettyKey).join(", ")}.</p>`:null}
    </${Modal}>`:null}


    ${editor&&editor?.record?.entityType!=="HOTEL"&&editor?.bundle?.record?.entityType!=="HOTEL"?html`<${RecordEditor} profile=${boot.session?.profile||{}} aircraft=${boot.aircraft||[]} draftStore=${draftStore} openAircraft=${openAircraft} bundle=${editor.bundle||editor} languages=${boot.languages||["EN"]} records=${boot.records||[]} categoryCapabilities=${boot.categoryCapabilities||{}} activationRequirements=${boot.activationRequirements||{}} isoCountryCodes=${boot.isoCountryCodes||[]} publicationRequirements=${boot.publicationRequirements||{}} canReviewSales=${boot.inventorySalesReview===true} canKeepDraft=${boot.staffDraftRecovery===true} canPreviewTravelInfo=${boot.travelInfoRendererPreview===true} onClose=${()=>setEditor(null)} onSaved=${result=>updateSavedRecord(setBoot,result)} setBusy=${setBusy} setToast=${setToast}/>`:null}


    ${rateEdit?html`<${Modal} title=${rateEdit.id?"Edit Negotiated Hotel Rate":"Create Negotiated Hotel Rate"} onClose=${()=>{setRateEdit(null);setRateLookupResults([])}} actions=${html`<button className="btn" onClick=${()=>{setRateEdit(null);setRateLookupResults([])}}>Cancel</button><button className="btn primary" onClick=${saveRate}>${rateEdit.id?"Save Changes":"Create Rate"}</button>`}><div className="formgrid three"><${Field} label="Display name" value=${rateEdit.displayName} onChange=${v=>setRateEdit(x=>({...x,displayName:v}))}/><${Field} label="Rate access code (RAC)" value=${rateEdit.rateAccessCode} disabled=${Boolean(rateEdit.id)} onChange=${v=>setRateEdit(x=>({...x,rateAccessCode:v.toUpperCase()}))} help=${rateEdit.id?"The rate access code cannot be changed after creation.":"Provided by the hotel/chain."}/><${Field} label="Scope" type="select" value=${rateEdit.scope} options=${[{value:"accommodations",label:"Specific accommodations"},{value:"chain",label:"Hotel chain"}]} onChange=${v=>setRateEdit(x=>({...x,scope:v,chainId:v==="chain"?x.chainId:"",accommodationIds:v==="accommodations"?x.accommodationIds:[]}))}/></div>
      <div className="scopebox" style=${{marginTop:"12px"}}><div className="sectiontitle">Find hotel / chain</div><div className="filters"><div className="field grow"><label>Hotel search</label><input className="input" value=${rateLookup} onInput=${e=>setRateLookup(e.target.value)} placeholder="Search hotel or chain"/></div><button className="btn" onClick=${searchRateHotels}>Search hotels</button></div>${rateLookupResults.length?html`<div className="tablewrap" style=${{marginTop:"10px"}}><table className="table"><thead><tr><th>Hotel</th><th>Supplier Reference</th><th></th></tr></thead><tbody>${rateLookupResults.map(item=>html`<tr><td><b>${item.name}</b><div className="sub">${item.secondary}</div></td><td>${item.providerId}</td><td><div className="provideractions"><button className="btn small" onClick=${()=>chooseRateHotel(item,"accommodations")}>Add Hotel</button><button className="btn small" onClick=${()=>chooseRateHotel(item,"chain")}>Use Its Chain</button></div></td></tr>`)}</tbody></table></div>`:null}</div>
      ${rateEdit.scope==="chain"?html`<div className="field" style=${{marginTop:"12px"}}><label>Chain Reference</label><input className="input" value=${rateEdit.chainId||""} onInput=${e=>setRateEdit(x=>({...x,chainId:e.target.value}))} placeholder="chn_…"/><small>Choose a hotel to use its chain.</small></div>`:html`<div style=${{marginTop:"12px"}}><${ListField} label="Hotel References" value=${rateEdit.accommodationIds} splitPattern=${/[\r\n,]+/} onChange=${v=>setRateEdit(x=>({...x,accommodationIds:v}))} placeholder="acc_… one per line"/><div className="selectedlist">${(rateEdit.accommodationIds||[]).map(id=>html`<span className="selectedchip">${id}<button onClick=${()=>removeAccommodation(id)}>×</button></span>`)}</div></div>`}
      <div className="notice" style=${{marginTop:"12px"}}>Enter a name and rate access code, then choose a hotel or chain.</div></${Modal}>`:null}
  </div>`
}


const INVENTORY_DIRECTORS={
  airDirector:{title:"Air Director",types:["AIRLINE","AIRLINE_GROUP","AIRLINE_ALLIANCE","FLIGHT"]},
  airportDirector:{title:"Airport Director",types:["AIRPORT","PORT_TERMINAL"]},
  destinationDirector:{title:"Destination Director",types:[...GEOGRAPHY,"POINT_OF_INTEREST"]},
  transferDirector:{title:"Transfer Director",types:["TRANSFER","VEHICLE_MODEL"]},
  experienceDirector:{title:"Experience Director",types:["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"]},
  supplierDirector:{title:"Supplier Director",types:["SUPPLIER"]},
  packageDirector:{title:"Package Director",types:["PACKAGE","ANCILLARY"]}
};

function MasterRecords({boot,setBoot,setBusy,setToast,masterFilter,setMasterFilter,setView,openAircraft,target,openRelated,draftStore,director}){
  const [scope,setScope]=useState(target?.bundle?.record?.entityType||"");
  const type=director?scope:masterFilter;
  const setType=next=>{if(director)setScope(next);else setMasterFilter(next);if(next==="HOTEL")setView("property")};
  useEffect(()=>{if(type==="HOTEL")setView("property")},[type,setView]);
  const [tourSubtype,setTourSubtype]=useState("");
  const [statusFilter,setStatusFilter]=useState("");
  const [customerFilter,setCustomerFilter]=useState("");
  const [alteaFilter,setAlteaFilter]=useState("");
  const [sortBy,setSortBy]=useState("UPDATED_DESC");
  const [search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const [editor,setEditor]=useState(target?.bundle||null);
  const [createPicker,setCreatePicker]=useState(false);
  const [createType,setCreateType]=useState("");
  const createTypeLabels={HOTEL_GROUP:"Hotel group",CORPORATE_GROUP:"Corporate group",MANUFACTURER:"Manufacturer",VEHICLE_MODEL:"Vehicle model",PORT_TERMINAL:"Port / terminal",POINT_OF_INTEREST:"Point of interest",CRUISE_LINE:"Cruise line",RAIL_OPERATOR:"Rail operator",COUNTRY:"Country",STATE:"State",REGION:"Region",CITY:"City",DESTINATION:"Legacy place",AREA:"Area",BRAND:"Brand",AIRLINE_GROUP:"Airline group",AIRLINE_ALLIANCE:"Airline alliance",AIRPORT:"Airport",AIRLINE:"Airline",SUPPLIER:"Supplier",HOTEL:"Hotel",FLIGHT:"Flight",GUIDED_TOUR:"Guided Tour",ACTIVITY:"Activity",PARTNER_TICKET:"Partner Ticket",TRANSFER:"Transfer",CAR_RENTAL:"Car Rental",PACKAGE:"Package",ANCILLARY:"Ancillary"};
  const matchesType=r=>r.entityType!=="HOTEL"&&(!director||director.types.includes(r.entityType))&&(!type||(type==="TOURS_ACTIVITIES"?["GUIDED_TOUR","ACTIVITY"].includes(r.entityType)&&(!tourSubtype||r.entityType===tourSubtype):r.entityType===type));
  const filtered=(boot.records||[]).filter(r=>matchesType(r)&&(!statusFilter||r.status===statusFilter)&&(!customerFilter||(customerFilter==="YES"?r.customerVisible===true:r.customerVisible!==true))&&(!alteaFilter||(alteaFilter==="YES"?r.alteaVisible===true:r.alteaVisible!==true))&&(!search||[r.code,r.name,r.slug,r.entityType,r.status].join(" ").toLowerCase().includes(search.toLowerCase())));
  const records=[...filtered].sort((a,b)=>sortBy==="TITLE_ASC"?text(a.name).localeCompare(text(b.name)):sortBy==="CODE_ASC"?text(a.code).localeCompare(text(b.code)):sortBy==="TYPE_ASC"?`${a.entityType}|${a.name}`.localeCompare(`${b.entityType}|${b.name}`):text(b.updatedAt).localeCompare(text(a.updatedAt)));
  const pageSize=100,totalPages=Math.max(1,Math.ceil(records.length/pageSize)),safePage=Math.min(page,totalPages),pageRecords=records.slice((safePage-1)*pageSize,safePage*pageSize);
  async function open(r){
    if(r.entityType==="HOTEL"){setView("property");return}
    try{setBusy("Loading complete record…");const x=await request("INVENTORY_V9_GET_RECORD",{id:r.id,entityType:r.entityType});setEditor(x)}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function archived(r,e){
    e.stopPropagation();if(r.entityType==="HOTEL"){setView("property");return}
    try{setBusy("Checking archive impact…");if(!(await confirmInventoryImpact(r,"Archive")))return;setBusy("Archiving record…");const result=await request("INVENTORY_V9_ARCHIVE_RECORD",{id:r.id,entityType:r.entityType,updatedAt:r.updatedAt});if(result?.ok!==true)throw Error("Record archive was not confirmed.");updateSavedRecord(setBoot,result);setToast("Record archived.")}catch(err){setToast(err.message,true)}finally{setBusy("")}
  }
  function startCreate(){
    if(type==="HOTEL"){setView("property");return}
    if(type){setEditor(recordBundle(type));return}
    if(director?.types.length===1){setEditor(recordBundle(director.types[0]));return}
    setCreateType("");
    setCreatePicker(true);
  }
  function confirmCreate(){
    if(createType==="HOTEL"){setCreatePicker(false);setMasterFilter("HOTEL");setView("property");return}
    if(!createType)return setToast("Choose a record type.",true);
    setCreatePicker(false);
    setType(createType);
    setTourSubtype("");
    setPage(1);
    setEditor(recordBundle(createType));
  }
  const createButtons=type==="HOTEL"
    ?html`<button className="btn primary" onClick=${()=>setView("property")}>Open Property Director</button>`
    :type==="TOURS_ACTIVITIES"
    ?html`<div className="toolbar"><button className="btn primary" onClick=${()=>setEditor(recordBundle("GUIDED_TOUR"))}>+ New Guided Tour</button><button className="btn primary" onClick=${()=>setEditor(recordBundle("ACTIVITY"))}>+ New Activity</button></div>`
    :html`<button className="btn primary" onClick=${startCreate}>+ New ${type?(createTypeLabels[type]||LABEL[type]||type):"Record"}</button>`;
  return html`<div className="card panel ic-travel-directory">
    <div className="paneltitle"><span>${director?"Records":"Travel Inventory"}</span><div className="toolbar">${director?.title==="Supplier Director"?html`<button className="btn" type="button" onClick=${()=>setView("provider")}>Provider integrations</button>`:null}${createButtons}</div></div>
    <div className="filters"><div className="field w240"><label htmlFor="icInventoryRecordType">Inventory type</label><select id="icInventoryRecordType" className="select" value=${type} onChange=${e=>{setType(e.target.value);setTourSubtype("");setPage(1)}}><option value="">All inventory types</option>${director?director.types.map(value=>html`<option key=${value} value=${value}>${createTypeLabels[value]||LABEL[value]||value}</option>`):html`<${InventoryFilterOptions}/>`}</select></div>${type==="TOURS_ACTIVITIES"?html`<div className="field w240"><label>Product Type</label><select className="select" value=${tourSubtype} onChange=${e=>{setTourSubtype(e.target.value);setPage(1)}}><option value="">All Tours & Activities</option><option value="GUIDED_TOUR">Guided Tour</option><option value="ACTIVITY">Activity</option></select></div>`:null}<div className="field w180"><label>Status</label><select className="select" value=${statusFilter} onChange=${e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>${STATUS.map(s=>html`<option value=${s}>${type&&type!=="TOURS_ACTIVITIES"?lifecycleLabel({entityType:type,status:s,active:true},recordCapabilities({entityType:type},boot.categoryCapabilities)):s==="PUBLISHED"?"Published / Active":s==="HIDDEN"?"Hidden / Inactive":s}</option>`)}</select></div><div className="field w180"><label>Customer Visible</label><select className="select" value=${customerFilter} onChange=${e=>{setCustomerFilter(e.target.value);setPage(1)}}><option value="">All</option><option value="YES">Yes</option><option value="NO">No</option></select></div><div className="field w180"><label>ALTEA Visible</label><select className="select" value=${alteaFilter} onChange=${e=>{setAlteaFilter(e.target.value);setPage(1)}}><option value="">All</option><option value="YES">Yes</option><option value="NO">No</option></select></div><div className="field w240"><label>Sort</label><select className="select" value=${sortBy} onChange=${e=>{setSortBy(e.target.value);setPage(1)}}><option value="UPDATED_DESC">Recently updated</option><option value="TITLE_ASC">Title A–Z</option><option value="CODE_ASC">Code A–Z</option><option value="TYPE_ASC">Type / Title</option></select></div><div className="field grow"><label>Search</label><input className="input" value=${search} onInput=${e=>{setSearch(e.target.value);setPage(1)}} placeholder="Code, title, slug, type or status"/></div></div>
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${records.length} pageSize=${pageSize} onPage=${setPage}/>
    <div className="tablewrap"><table className="table inventory-card-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">Type</th><th scope="col">Code</th><th scope="col">Title</th><th scope="col">Status</th><th scope="col">Customer</th><th scope="col">ALTEA</th><th scope="col">Updated</th><th scope="col">Actions</th></tr></thead><tbody role="rowgroup">
      ${pageRecords.length?pageRecords.map(r=>html`<tr className="clickrow" role="row" onClick=${()=>open(r)}><td data-label="Type" role="cell">${r.entityType==="GUIDED_TOUR"?"Guided Tour":r.entityType==="ACTIVITY"?"Activity":r.entityType}</td><td data-label="Code" role="cell"><b>${r.code}</b></td><td data-label="Title" role="cell">${r.name}</td><td data-label="Status" role="cell">${statusPill(r.status,lifecycleLabel(r,recordCapabilities(r,boot.categoryCapabilities)))}</td><td data-label="Customer" role="cell">${r.customerVisible?"Yes":"No"}</td><td data-label="ALTEA" role="cell">${r.alteaVisible?"Yes":"No"}</td><td data-label="Updated" role="cell">${text(r.updatedAt).slice(0,10)}</td><td data-label="Actions" role="cell"><div className="inventory-row-actions"><button type="button" className="btn small" onClick=${e=>{e.stopPropagation();open(r)}}>Open</button><button type="button" className="btn small danger" onClick=${e=>archived(r,e)}>Archive</button></div></td></tr>`):html`<tr><td colSpan="8"><div className="empty">No matching records.</div></td></tr>`}
    </tbody></table></div>
    <${Pagination} page=${safePage} totalPages=${totalPages} total=${records.length} pageSize=${pageSize} onPage=${setPage}/>
    ${createPicker?html`<${Modal} title="Add Inventory Record" onClose=${()=>setCreatePicker(false)} actions=${html`<button className="btn small primary" onClick=${confirmCreate}>Continue</button>`}>
      <div className="formgrid"><${Field} label="Record type" type="select" options=${(director?.types||TYPES.filter(t=>t!=="HOTEL")).map(t=>({value:t,label:createTypeLabels[t]||LABEL[t]||t}))} value=${createType} onChange=${setCreateType} help="Choose the Inventory record family to add. The existing record editor opens as a Draft."/></div>
    <//>`:null}
    ${editor?html`<${RecordEditor} profile=${boot.session?.profile||{}} aircraft=${boot.aircraft||[]} draftStore=${draftStore} openRelated=${openRelated} openAircraft=${openAircraft} bundle=${editor.bundle||editor} initialSection=${editor===target?.bundle?target.section:undefined} initialField=${editor===target?.bundle?target.fieldPath:undefined} initialTerminal=${editor===target?.bundle?target.terminalCode:undefined} languages=${boot.languages||["EN"]} records=${boot.records||[]} categoryCapabilities=${boot.categoryCapabilities||{}} activationRequirements=${boot.activationRequirements||{}} isoCountryCodes=${boot.isoCountryCodes||[]} publicationRequirements=${boot.publicationRequirements||{}} canReviewSales=${boot.inventorySalesReview===true} canKeepDraft=${boot.staffDraftRecovery===true} canPreviewTravelInfo=${boot.travelInfoRendererPreview===true} onClose=${()=>setEditor(null)} onSaved=${result=>updateSavedRecord(setBoot,result)} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </div>`
}


function HotelAllotmentWeek({rows}){
 const [start,setStart]=useState(()=>new Date().toISOString().slice(0,10));
 const stamp=Date.parse(start+"T00:00:00Z");const dates=Number.isFinite(stamp)?Array.from({length:7},(_,i)=>new Date(stamp+i*86400000).toISOString().slice(0,10)):[];
 const planned=rows.filter(row=>row.payload?.hotelAllotmentPlanning===true),pools=[...new Map(planned.filter(r=>r.payload.hotelPhysicalRoomId).map(r=>[r.payload.hotelPhysicalRoomId,r.variantName||r.variantCode])).entries()];
 return html`<section className="card panel"><div className="paneltitle"><span>Room allotment week</span></div><${Field} label="First night" type="date" value=${start} onChange=${setStart}/><small>Stopped planning pools only. Blank cells mean no saved allotment; not zero live availability.</small>${pools.length&&dates.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Physical room</th>${dates.map(day=>html`<th>${day.slice(5)}</th>`)}</tr></thead><tbody>${pools.map(([key,name])=>html`<tr><td>${name}</td>${dates.map(day=>{const matches=planned.filter(r=>r.serviceDate===day&&r.payload.hotelPhysicalRoomId===key);return html`<td>${matches.length>1?"Review duplicates":matches.length===1?`${matches[0].capacityTotal} planned`:"—"}</td>`})}</tr>`)}</tbody></table></div>`:html`<p className="sub">No saved room allotment pools for this property.</p>`}</section>`;
}
function DatedInventory({boot,setBusy,setToast,initialEntityId="",initialDatedId=""}){
  const [family,setFamily]=useState(()=>boot.records?.find(row=>row.id===initialEntityId)?.entityType||"");
  const [entity,setEntity]=useState(initialEntityId);
  const [edit,setEdit]=useState(null);
  const [liveDated,setLiveDated]=useState(()=>Array.isArray(boot.dated)?boot.dated:[]);
  const [lastSync,setLastSync]=useState(null);
  const [syncError,setSyncError]=useState("");
  const [stockFilter,setStockFilter]=useState("");
  const [focusedDatedId,setFocusedDatedId]=useState(initialDatedId);
  const [fromDate,setFromDate]=useState("");
  const [toDate,setToDate]=useState("");
  const [proposal,setProposal]=useState(null);
  const [proposalProduct,setProposalProduct]=useState(null);
  const [hotelProduct,setHotelProduct]=useState(null);
  const syncInFlight=useRef(null);
  const syncGeneration=useRef(0);
  const mountedRef=useRef(true);
  const allSellable=(boot.records||[]).filter(r=>SELLABLE.has(r.entityType));
  const matchesFamily=r=>!family||(family==="TOURS_ACTIVITIES"?["GUIDED_TOUR","ACTIVITY"].includes(r.entityType):r.entityType===family);
  const sellable=allSellable.filter(matchesFamily);
  const rows=liveDated.filter(r=>{
    if(focusedDatedId&&r.id!==focusedDatedId)return false;
    if(fromDate&&r.serviceDate<fromDate||toDate&&r.serviceDate>toDate)return false;
    if(stockFilter==="STOPPED"&&!(r.stopSale||r.blackout||["STOP_SALE","BLACKOUT"].includes(r.status)))return false;
    if(stockFilter==="ALLOCATED"&&!(r.held>0||r.sold>0))return false;
    if(stockFilter==="OPEN"&&(r.stopSale||r.blackout||!["OPEN","AVAILABLE"].includes(r.status)||r.available<=0))return false;
    if(entity)return r.entityId===entity;
    if(!family)return true;
    const product=allSellable.find(x=>x.id===r.entityId);return product&&matchesFamily(product);
  });
  const master=allSellable.find(r=>r.id===entity);


  async function loadDated({silent=false,entityId=entity}={}){
    if(syncInFlight.current?.entityId===entityId&&syncInFlight.current.generation===syncGeneration.current)return;
    const generation=++syncGeneration.current;
    syncInFlight.current={entityId,generation};
    try{
      if(!silent)setBusy("Refreshing dated capacity…");
      const result=await request("INVENTORY_V9_GET_DATED",entityId?{entityId}:{});
      const next=Array.isArray(result?.inventory)?result.inventory:Array.isArray(result?.dated)?result.dated:null;
      if(!next)throw new Error("Dated inventory response could not be verified.");
      if(mountedRef.current&&generation===syncGeneration.current){setLiveDated(next);setLastSync(new Date());setSyncError(next.length>=1200?"Result limit reached; select a product to narrow the review.":"")}
    }catch(e){
      if(mountedRef.current&&generation===syncGeneration.current){setSyncError("Capacity refresh failed. Displayed rows are not current.");if(!silent)setToast(e.message,true)}
    }finally{
      if(syncInFlight.current?.generation===generation)syncInFlight.current=null;
      if(!silent&&mountedRef.current)setBusy("");
    }
  }

  useEffect(()=>{
    mountedRef.current=true;
    setLiveDated([]);setLastSync(null);setSyncError("");
    loadDated({silent:true,entityId:entity});
    const timer=setInterval(()=>loadDated({silent:true,entityId:entity}),15000);
    const onFocus=()=>loadDated({silent:true,entityId:entity});
    const onVisibility=()=>{if(document.visibilityState==="visible")loadDated({silent:true,entityId:entity})};
    window.addEventListener("focus",onFocus);
    document.addEventListener("visibilitychange",onVisibility);
    return()=>{
      mountedRef.current=false;
      syncGeneration.current++;
      clearInterval(timer);
      window.removeEventListener("focus",onFocus);
      document.removeEventListener("visibilitychange",onVisibility);
    };
  },[entity]);


  async function save(){
    try{
      if(proposal&&(!proposal.priceCode||!proposal.scheduleCode||proposal.confirmed!==true))throw new Error("Choose both saved rules and confirm creation on stop-sale.");
      setBusy("Saving dated inventory…");
      await request("INVENTORY_V9_SAVE_DATED",{row:edit,...(proposal?{proposal}: {})});
      setEdit(null);setProposal(null);setProposalProduct(null);
      await loadDated({silent:true,entityId:entity});
      setToast("Dated inventory saved.");
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function del(row){
    if(row.held>0||row.sold>0){setToast("This departure has held or sold capacity. Use stop-sale instead.",true);return;}
    if(!confirm("Delete this unused dated inventory row? Departures with booking history cannot be deleted."))return;
    try{
      setBusy("Deleting dated inventory…");
      await request("INVENTORY_V9_DELETE_DATED",{id:row.id,updatedAt:row.updatedAt});
      await loadDated({silent:true,entityId:entity});
      setToast("Dated inventory deleted.");
    }catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  const newRow=async()=>{if(!entity)return setToast("Choose a product first.",true);if(master?.source==="TIQETS")return setToast("Tiqets availability is supplier-owned.",true);if(master?.entityType==="CAR_RENTAL")return setToast("Rental availability is provider-owned. Local dated rental stock is not supported.",true);let transferCurrency="";if(["TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(master?.entityType)){try{setBusy("Loading service definition…");const result=await request("INVENTORY_V9_GET_RECORD",{id:entity,entityType:master.entityType});if(result?.record?.source==="TIQETS")throw new Error("Tiqets availability is supplier-owned.");transferCurrency=result?.record?.commercial?.currency||"";if(!/^[A-Z]{3}$/.test(transferCurrency))throw new Error("Confirm the settlement currency in the service definition first.");}catch(e){setToast(e.message,true);return;}finally{setBusy("")}}if(master?.entityType==="HOTEL"){try{setBusy("Loading property room pools…");const result=await request("INVENTORY_V9_GET_RECORD",{id:entity,entityType:"HOTEL"});const h=result?.record;if(!h||h.details?.hotelInventoryMode!=="CONTRACTED_ALLOTMENT"||!h.commercial?.hotelAllotmentContractReference)throw new Error("Configure contracted allotment ownership and contract reference in Property Director first.");setHotelProduct(h);}catch(e){setToast(e.message,true);return;}finally{setBusy("")}}else setHotelProduct(null);setProposal(null);setProposalProduct(null);setEdit({id:"",entityId:entity,inventoryType:master?.entityType||"GENERAL",serviceDate:"",startTime:"",endTime:"",variantCode:"",variantName:"",capacityTotal:0,held:0,sold:0,waitlistLimit:0,overbookingLimit:0,stopSale:["HOTEL","TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(master?.entityType),blackout:false,status:["HOTEL","TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(master?.entityType)?"STOP_SALE":"OPEN",supplierCost:0,publicPrice:0,adultPrice:0,childPrice:0,infantPrice:0,privatePrice:0,currency:transferCurrency||"USD",priceBasis:master?.entityType==="HOTEL"?"PER_NIGHT":master?.entityType==="TRANSFER"?"PER_PERSON_ONE_WAY":"PER_PERSON",bookingCutoffHours:0,minStay:0,maxStay:0,releaseDays:0,supplierReference:"",payload:master?.entityType==="HOTEL"?{hotelAllotmentPlanning:true}:{} })};
  return html`<div className="card panel"><div className="paneltitle"><span>${family==="TOURS_ACTIVITIES"?"Tours & Activities Inventory":"Dated Capacity & Pricing"}</span><div className="toolbar"><span className="sub">${lastSync?`Last checked · ${lastSync.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})}`:syncError?"Refresh required":"Not yet checked"}</span><button className="btn" onClick=${()=>loadDated({silent:false,entityId:entity})}>Refresh Capacity</button><button className="btn primary" disabled=${master?.entityType==="CAR_RENTAL"||master?.source==="TIQETS"} onClick=${newRow}>+ Add Date / Variant</button></div></div>
    <div className="filters"><div className="field w240"><label>Product Family</label><select className="select" value=${family} onChange=${e=>{setFamily(e.target.value);setEntity("");setFocusedDatedId("")}}><option value="">All sellable products</option><option value="HOTEL">Hotels</option><option value="TOURS_ACTIVITIES">Tours & Activities</option><option value="PARTNER_TICKET">Partner Tickets</option><option value="TRANSFER">Transfers</option><option value="CAR_RENTAL">Car Rental</option><option value="PACKAGE">Packages</option><option value="ANCILLARY">Ancillaries</option></select></div><div className="field grow"><label>Product</label><select className="select" value=${entity} onChange=${e=>{setEntity(e.target.value);setFocusedDatedId("")}}><option value="">All in selected family</option>${sellable.map(r=>html`<option value=${r.id}>${r.entityType==="GUIDED_TOUR"?"Guided Tour":r.entityType==="ACTIVITY"?"Activity":r.entityType} · ${r.name}</option>`)}</select></div></div>
    ${syncError?html`<div className="notice warn" role="alert">${syncError}</div>`:null}
    ${Workbench&&master&&!focusedDatedId?html`<${Workbench.Calendar} key=${entity} master=${master} rows=${liveDated}
      synced=${!!lastSync&&!syncError} onEdit=${row=>{setProposal(null);setProposalProduct(null);setHotelProduct(null);setEdit(clone(row))}}/>`:null}
    ${focusedDatedId?html`<div className="notice">Showing the dated record selected in QA. <button type="button" className="btn small" onClick=${()=>setFocusedDatedId("")}>Show all product dates</button></div>`:null}
    <div className="formgrid three"><${Field} label="Service date from" type="date" value=${fromDate} onChange=${setFromDate}/><${Field} label="Service date through" type="date" value=${toDate} onChange=${setToDate}/><${Field} label="Capacity view" type="select" value=${stockFilter} options=${[{value:"",label:"All saved rows"},{value:"OPEN",label:"Open with capacity"},{value:"STOPPED",label:"Stopped / blackout"},{value:"ALLOCATED",label:"Held or sold"}]} onChange=${setStockFilter}/></div><small>${rows.length} matching saved rows. Open capacity is not a confirmed live quote or sales release.</small>
    ${["GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(master?.entityType)?html`<div className="notice">${master?.source==="TIQETS"?"Tiqets owns availability and pricing. Use supplier discovery.":"New local departures start on stop-sale. Only supported owned experiences may open after review; customer checkout is not enabled by this action."}</div>`:null}
    ${master?.entityType==="CAR_RENTAL"?html`<div className="notice">Rental stock is not created here. Use the live Duffel quote flow. Any existing historical local rows remain visible for reconciliation.</div>`:null}
    ${master?.entityType==="TRANSFER"?html`<div className="notice">New transfer departures are staged on stop-sale. Only the verified owned inbound one-way contract can open; roundtrip, contracted and other products retain their catalog data but cannot release unsupported dated stock.</div>`:null}
    ${master?.entityType==="HOTEL"?html`<${HotelAllotmentWeek} rows=${rows}/>`:null}
    <div className="tablewrap"><table className="table"><thead><tr><th>Date</th><th>Product</th><th>Variant</th><th>Capacity</th><th>Held</th><th>Sold</th><th>Available</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.length?rows.map(r=>html`<tr className="clickrow" onClick=${()=>{setProposal(null);setProposalProduct(null);setHotelProduct(null);setEdit(clone(r))}}><td>${r.serviceDate}</td><td>${(boot.records||[]).find(x=>x.id===r.entityId)?.name||r.entityId}</td><td>${r.variantName||r.variantCode||"Default"}</td><td>${r.capacityTotal??0}</td><td>${r.held??0}</td><td>${r.sold??0}</td><td><b>${r.available??0}</b></td><td>${r.payload?.hotelAllotmentPlanning?"Planning only":`${r.publicPrice??r.adultPrice??0} ${r.currency||""}`}</td><td>${statusPill(r.status)}</td><td><button className="btn small danger" disabled=${r.held>0||r.sold>0} onClick=${e=>{e.stopPropagation();del(r)}}>Delete</button></td></tr>`):html`<tr><td colSpan="10"><div className="empty">${syncError?"Capacity could not be confirmed. Refresh to check.":!lastSync?"Checking saved capacity…":"No saved dated rows match the current filters."}</div></td></tr>`}
    </tbody></table></div>
    ${edit?html`<${Modal} title="Dated Inventory" onClose=${()=>{setEdit(null);setProposal(null);setProposalProduct(null)}} actions=${html`<button className="btn small cyan" onClick=${save}>${proposal?"Create on stop-sale":"Save"}</button>`}>
    ${!edit.id&&["GUIDED_TOUR","ACTIVITY","TRANSFER"].includes(master?.entityType)?html`<div className="smartgroup"><div className="paneltitle"><span>Saved service proposals</span>${!proposal?html`<button type="button" className="btn small" onClick=${async()=>{try{setBusy("Loading service proposals…");const result=await request("INVENTORY_V9_GET_RECORD",{id:edit.entityId,entityType:master.entityType});const record=result?.record;if(!record||(["GUIDED_TOUR","ACTIVITY"].includes(master.entityType)?record.source!=="SKANDI"||(master.entityType==="GUIDED_TOUR"&&record.details?.tourType!=="SKANDI_GUIDED"):!["SKANDI","SKANDI_OWN_TRANSFER_SERVICE"].includes(record.source)||record.operations?.ruleDraft?.staffing?.operation!=="SKANDI_OWN_BUS"||record.details?.direction!=="INBOUND"||record.commercial?.priceBasis!=="PER_PERSON_ONE_WAY"))throw new Error("Only explicitly owned tours or activities or qualifying SKANDI inbound transfers can use saved proposals.");setProposalProduct(record);setProposal({priceCode:"",scheduleCode:"",confirmed:false})}catch(e){setToast(e.message,true)}finally{setBusy("")}}}>Use saved proposals</button>`:html`<button type="button" className="btn small" onClick=${()=>{setProposal(null);setProposalProduct(null)}}>Manual entry</button>`}</div>
      ${proposal?html`<div className="formgrid three"><${Field} label="Saved all-passenger price proposal" type="select" value=${proposal.priceCode} options=${(proposalProduct?.commercial?.ruleDraft?.prices||[]).filter(row=>row.market==="ALL"&&row.passenger==="ALL"&&row.basis==="PER_PERSON").map(row=>({value:row.code,label:row.code+" · "+row.currency+" "+row.sellingPrice}))} onChange=${v=>setProposal(p=>({...p,priceCode:v,confirmed:false}))}/><${Field} label="Saved operating schedule" type="select" value=${proposal.scheduleCode} options=${(proposalProduct?.operations?.ruleDraft?.schedules||[]).map(row=>({value:row.code,label:row.code+" · "+row.localTime+" · "+row.weekdays.join(", ")}))} onChange=${v=>setProposal(p=>({...p,scheduleCode:v,confirmed:false}))}/><${Toggle} label="Confirm a new stopped departure from the saved rules" value=${proposal.confirmed===true} onChange=${v=>setProposal(p=>({...p,confirmed:v}))}/><small className="full">The server re-reads the saved rules, validates date, weekday, capacity and currency, and creates a new STOP_SALE row. No existing departure is changed. Review the saved row before releasing capacity.</small></div>`:null}</div>`:null}
    ${edit.payload?.hotelAllotmentPlanning?html`<div className="smartgroup"><div className="paneltitle"><span>Physical room allotment</span></div>${!edit.id?html`<${Field} label="Physical room pool" type="select" options=${[{value:"",label:"Select physical room"},...(hotelProduct?.details?.rooms||[]).filter(r=>r.active!==false&&(r.id||r.code)&&Number.isSafeInteger(Number(r.maxGuests))&&Number(r.maxGuests)>0).map(r=>({value:r.id||r.code,label:[r.code,r.name].filter(Boolean).join(" · ")}))]} value=${edit.payload.hotelPhysicalRoomId||""} onChange=${id=>{const r=hotelProduct?.details?.rooms?.find(row=>(row.id||row.code)===id);setEdit(old=>({...old,variantCode:r?.code||id,variantName:r?.name||r?.code||id,payload:{...old.payload,hotelPhysicalRoomId:id}}))}}/>`:html`<${Field} label="Saved physical room pool" value=${edit.variantName||edit.variantCode} disabled=${true}/>`}<small>One pool per physical room and night; rates share this pool. Planning remains stopped until multi-night booking is supported.</small></div>`:null}
    <div className="formgrid three">
      ${[["Service Date","serviceDate","date"],["Start Time","startTime","time"],["End Time","endTime","time"],["Variant Code","variantCode"],["Variant Name","variantName"],["Capacity Total","capacityTotal","number"],["Held — reservations","held","number"],["Sold — reservations","sold","number"],["Waitlist Limit","waitlistLimit","number"],["Overbooking Limit","overbookingLimit","number"],["Public Price","publicPrice","number"],["Adult Price","adultPrice","number"],["Child Price","childPrice","number"],["Infant Price","infantPrice","number"],["Private Price","privatePrice","number"],["Supplier Cost","supplierCost","number"],["Currency","currency","select",ENUM.currency],["Price Basis","priceBasis","select",master?.entityType==="TRANSFER"?[...ENUM.priceBasis,"PER_PERSON_ONE_WAY"]:ENUM.priceBasis],["Booking Cutoff Hours","bookingCutoffHours","number"],["Minimum Stay","minStay","number"],["Maximum Stay","maxStay","number"],["Release Days","releaseDays","number"],["Supplier Reference","supplierReference"]].filter(([,k])=>(!proposal||["serviceDate","endTime","variantCode","variantName","supplierReference"].includes(k))&&(!(["TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET"].includes(allSellable.find(row=>row.id===edit.entityId)?.entityType)&&!edit.id)||!["overbookingLimit","waitlistLimit","minStay","maxStay","releaseDays"].includes(k))&&(!edit.payload?.hotelAllotmentPlanning||!["startTime","endTime","variantCode","variantName","publicPrice","supplierCost","adultPrice","childPrice","infantPrice","privatePrice","priceBasis","overbookingLimit","waitlistLimit"].includes(k))).map(([label,k,t="text",opts=[]])=>html`<${Field} label=${label} type=${t} options=${opts} value=${edit[k]??""} disabled=${["held","sold"].includes(k)||((edit.held>0||edit.sold>0)&&["serviceDate","startTime","endTime","variantCode","supplierReference"].includes(k))} onChange=${v=>{setEdit(x=>({...x,[k]:v}));if(proposal)setProposal(p=>({...p,confirmed:false}))}}/>`)}
      ${proposal?html`<small className="full">Capacity, start time, all passenger prices, cost, currency and cutoff are copied from the saved rules. Stop-sale is enforced.</small>`:html`${edit.payload?.hotelAllotmentPlanning?html`<${Field} label="Release status" value="Planning · Stop sale" disabled=${true}/>`:html`<${Toggle} label="Stop Sale" value=${edit.stopSale===true} onChange=${v=>setEdit(x=>({...x,stopSale:v}))}/>`}<${Toggle} label="Blackout" value=${edit.blackout===true} onChange=${v=>setEdit(x=>({...x,blackout:v}))}/>`}
    </div><div className="notice" style=${{marginTop:"12px"}}>Held and sold are reservation-owned and cannot be edited here. Available units and status are calculated by the database. If another employee or reservation changes this departure while you edit, reopen it before saving. Use stop-sale for departures with booking history.</div><div className="hr"></div>${!proposal?html`<div className="sectiontitle">Additional Dated Inventory Controls</div><${SmartObjectEditor} value=${edit.payload||{}} onChange=${v=>setEdit(x=>({...x,payload:v}))}/>`:null}</${Modal}>`:null}
  </div>`
}
function AirInventory({boot,setBusy,setToast}){
  const [kind,setKind]=useState("flight");
  const [edit,setEdit]=useState(null);
  const data=kind==="flight"?boot.air?.flight:kind==="class"?boot.air?.classes:kind==="schedule"?boot.air?.schedule:boot.air?.nesting;
  const configs={
    flight:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["equipment_type","Equipment"],["physical_capacity","Capacity"],["yield_index","Yield Index"],["control_mode","Control Mode"],["revenue_band","Revenue Band"],["status","Status"]],
    class:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["class_code","Class"],["cabin","Cabin"],["nest","Nest"],["authorized","Authorized"],["sold","Sold"],["available","Available"],["overbooking_limit","Overbooking"],["status","Status"]],
    schedule:[["season_code","Season"],["flight_number","Flight"],["days_of_operation","Days"],["board_point","Origin"],["off_point","Destination"],["via_point","Via"],["std","STD"],["sta","STA"],["equipment_type","Equipment"],["capacity","Capacity"],["effective_date","Effective"],["discontinue_date","Discontinue"],["status","Status"]],
    nesting:[["flight_number","Flight"],["departure_date","Date"],["board_point","Origin"],["off_point","Destination"],["class_code","Class"],["cabin","Cabin"],["nest","Nest"],["parent_class","Parent Class"],["bid_price","Bid Price"],["hurdle","Hurdle"],["authorized","Authorized"],["protection","Protection"],["status","Status"]]
  };
  const cols=configs[kind],rows=data||[];
  const airports=(boot.records||[]).filter(r=>r.entityType==="AIRPORT");
  const airportOptions=(current)=>optionList(airports.map(a=>({value:a.code,label:`${a.code} · ${a.name}`})),current);
  const equipmentOptions=(current)=>optionList([...new Map((boot.aircraft||[]).filter(a=>a.aircraftCode).map(a=>[a.aircraftCode,{value:a.aircraftCode,label:`${a.aircraftCode} · ${a.aircraftName||a.variant||"Aircraft"}`}])).values()],current);
  function editorFor(k,l){
    const value=edit[k]??"";
    if(["board_point","off_point","via_point"].includes(k))return html`<${Field} label=${l} type="select" options=${airportOptions(value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="equipment_type")return html`<${Field} label=${l} type="select" options=${equipmentOptions(value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="cabin")return html`<${Field} label=${l} type="select" options=${optionList(["FIRST","BUSINESS","PREMIUM_ECONOMY","ECONOMY"],value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    if(k==="status")return html`<${Field} label=${l} type="select" options=${optionList(["OPEN","CLOSED","ACTIVE","INACTIVE","CANCELLED"],value)} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
    const t=["physical_capacity","yield_index","nest","authorized","sold","available","overbooking_limit","capacity","bid_price","hurdle","protection"].includes(k)?"number":["departure_date","effective_date","discontinue_date"].includes(k)?"date":["std","sta"].includes(k)?"time":"text";
    return html`<${Field} label=${l} type=${t} value=${value} onChange=${v=>setEdit(x=>({...x,[k]:v}))}/>`;
  }
  async function save(){
    try{setBusy("Saving air inventory…");await request("INVENTORY_V9_SAVE_AIR_ROW",{kind,item:edit});setEdit(null);setToast("Air inventory saved.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  return html`<div className="card panel"><div className="paneltitle"><span>Air Inventory & Revenue Control</span><button className="btn primary" onClick=${()=>setEdit({status:"OPEN",payload:{}})}>+ New ${kind}</button></div>
    <div className="notice">Choose an airport and aircraft from the available records.</div>
    <div className="tabs">${[["flight","Flight Legs"],["class","Booking Classes"],["schedule","Schedules"],["nesting","Nesting / Revenue"]].map(([k,l])=>html`<button className=${`tab ${kind===k?"active":""}`} onClick=${()=>setKind(k)}>${l}</button>`)}</div>
    <div className="tablewrap"><table className="table"><thead><tr>${cols.map(([k,l])=>html`<th>${l}</th>`)}</tr></thead><tbody>
      ${rows.length?rows.map(r=>html`<tr className="clickrow" onClick=${()=>setEdit(clone(r))}>${cols.map(([k])=>html`<td>${k==="status"?statusPill(r[k]):text(r[k])||"—"}</td>`)}</tr>`):html`<tr><td colSpan=${cols.length}><div className="empty">No ${kind} inventory rows have been loaded yet.</div></td></tr>`}
    </tbody></table></div>
    ${edit?html`<${Modal} title=${`Air Inventory · ${kind}`} onClose=${()=>setEdit(null)} actions=${html`<button className="btn small cyan" onClick=${save}>Save</button>`}><div className="formgrid three">${cols.map(([k,l])=>editorFor(k,l))}<div className="full"><div className="sectiontitle">Additional Air Inventory Controls</div><${SmartObjectEditor} value=${edit.payload||{}} onChange=${v=>setEdit(x=>({...x,payload:v}))}/></div></div></${Modal}>`:null}
  </div>`
}


function aircraftStop(record,kind,points){
  const type=kind==="scene"?"SCENE":"VIEW";
  return {kind,record,points,ref:`${type}:${text(record.id).toUpperCase()}`,title:record.short_title||record.title||record.label||record.scene_code||record.view_code||"Scene"};
}
function walkaroundPointType(item){
  const action=text(item.action).toUpperCase();
  if(action.startsWith("MOVE:"))return "move";
  if(["SEAT_ROW","ZOOM","FOCUS"].includes(action)||item.hotspot_type==="SEAT_ROW")return "seat";
  const mode=item.walkaround_settings?.mode;
  return ["measure","service","trip","video"].includes(mode)?mode:"note";
}
const WALKAROUND_POINT_TYPES=[
  ["move","Move to another scene"],["note","Show a note"],["seat","Inspect a seat row"],
  ["measure","Show a measurement"],["video","Play a video"],["service","Onboard service"],["trip","Seat or upgrade options in My Trips"]
];
const WALKAROUND_MOVEMENTS=[
  ["walk","Walk forward"],["turnLeft","Turn left"],["turnRight","Turn right"],["return","Return to aisle"],
  ["sit","Sit down"],["stand","Stand up"],["dayNight","Change day / night"],["open","Open compartment"],["close","Close compartment"],["compare","Compare views"],["fade","Dissolve"]
];
const WALKAROUND_DIMENSIONS=[
  ["screen","Screen diagonal"],["pitch","Seat pitch"],["width","Seat width"],["bed","Bed length"],
  ["legrest","Legrest extension"],["recline","Recline angle"],["length","Other length"]
];
function newWalkaroundSettings(type,item){
  const camera={zoom:1,duration:850,focusX:50,focusY:50};
  const base={version:1,mode:type};
  if(type==="move")return {...base,...camera,transition:"walk"};
  if(type==="seat")return {...base,...camera,mode:"inspect",focusX:item.focus_x??item.x??50,focusY:item.focus_y??item.y??50,zoom:item.focus_zoom??2,duration:360};
  if(type==="measure")return {...base,dimension:"screen",unit:"in",ax:null,ay:null,bx:null,by:null,value:null,source:"",offset:0,zoom:1.5,duration:660};
  if(type==="service"||type==="trip"||type==="video")return base;
  return null;
}
function walkaroundIssue(item){
  const s=item.walkaround_settings;
  if(!s)return "";
  const valid=(k,min,max)=>Number.isFinite(s[k])&&s[k]>=min&&s[k]<=max;
  if(["move","measure","inspect"].includes(s.mode)){
    if(!valid("zoom",1,3)||!valid("duration",0,1800))return "Use zoom 1–3 and duration 0–1800 ms.";
    if(s.mode!=="measure"&&(!valid("focusX",0,100)||!valid("focusY",0,100)))return "Use focus coordinates between 0 and 100.";
  }
  if(s.mode==="measure"){
    if(!["ax","ay","bx","by"].every(k=>valid(k,0,100))||Math.hypot(s.ax-s.bx,s.ay-s.by)<1)return "Place both ends of the measurement on different points.";
    if(!valid("value",.01,s.unit==="deg"?180:1000)||!s.source)return "Enter the published value and public source.";
    if(s.unit!=="deg"&&!valid("offset",-35,35))return "Guide offset must be between −35 and 35%.";
  }
  if(s.mode==="video"&&!s.assetId)return "Choose a public video.";
  if(["service","trip","video"].includes(s.mode)&&!text(item.description).trim())return "Enter a passenger note.";
  return "";
}

function WalkaroundPointEditor({item,stop,stops,cabins,update,clipContext,setBusy,setToast}){
  const [picker,setPicker]=useState(false);
  const type=walkaroundPointType(item),settings=item.walkaround_settings;
  const [placing,setPlacing]=useState("pin");
  const drag=useRef(null);
  const destination=type==="move"?text(item.action).slice(5).toUpperCase():"";
  const candidates=stops.filter(s=>s.ref!==stop.ref&&s.record.active!==false&&(s.record.image_url||s.record.mobile_image_url));
  const image=stop.record.image_url||stop.record.mobile_image_url;
  const measure=type==="measure", angle=measure&&settings.dimension==="recline";
  const edit=patch=>update({walkaround_settings:{...settings,...patch}});
  const pos=measure&&placing!=="pin"?placing:"pin";
  const x=pos==="pin"?item.x:settings[pos+"x"],y=pos==="pin"?item.y:settings[pos+"y"];
  function setPosition(a,b,marker=pos){
    const bound=n=>Math.max(0,Math.min(100,Math.round(n*100)/100));
    if(marker==="pin")update({x:bound(a),y:bound(b)});
    else if(marker==="focus")edit({focusX:bound(a),focusY:bound(b)});
    else edit({[marker+"x"]:bound(a),[marker+"y"]:bound(b)});
  }
  const focusRecord=type==="move"?candidates.find(s=>s.ref===destination)?.record:stop.record;
  const focusImage=focusRecord?.image_url||focusRecord?.mobile_image_url;
  function beginDrag(event){
    if(event.button!==0||!event.isPrimary)return;
    const marker=event.target.dataset.marker||event.currentTarget.dataset.marker||pos;
    if(marker!=="focus")setPlacing(marker);
    drag.current={marker,id:event.pointerId};
    event.currentTarget.setPointerCapture(event.pointerId);
    place(event);
  }
  function place(event){
    if(!drag.current||drag.current.id!==event.pointerId)return;
    const rect=event.currentTarget.querySelector("img").getBoundingClientRect();
    if(rect.width&&rect.height)setPosition((event.clientX-rect.left)*100/rect.width,(event.clientY-rect.top)*100/rect.height,drag.current.marker);
  }
  function moveKey(event){
    const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(!moves[event.key])return;
    event.preventDefault();
    const [dx,dy]=moves[event.key],step=event.shiftKey?1:.1;
    setPosition((x??50)+dx*step,(y??50)+dy*step);
  }
  function changeType(value){
    setPlacing("pin");
    const refs={...item._assetRefs};delete refs.walkaround_settings;
    update({_assetRefs:refs,action:({move:"MOVE:",seat:"SEAT_ROW"})[value]||"DETAIL",target_cabin_code:null,
      walkaround_settings:newWalkaroundSettings(value,item),
      ...(stop.kind==="scene"?{hotspot_type:value==="seat"?"SEAT_ROW":"FEATURE"}:{focus_x:null,focus_y:null,focus_zoom:null})});
  }
  const numeric=(label,k,min,max)=>html`<${Field} key=${k} label=${label} type="number" value=${settings[k]} min=${min} max=${max} onChange=${v=>edit({[k]:v})}/>`;
  const options=pairs=>pairs.map(([value,label])=>html`<option key=${value} value=${value}>${label}</option>`);
  return html`<div className="ic-walkaround-point-form">
    <div className="formgrid">
      <label className="field"><span>Point action</span><select className="select" value=${type} onChange=${event=>changeType(event.target.value)}>${options(WALKAROUND_POINT_TYPES)}</select></label>
      ${type==="move"?html`<label className="field"><span>Destination scene</span><select className="select" value=${destination} onChange=${event=>update({action:`MOVE:${event.target.value}`})}>
        <option value="">Choose a scene</option>${candidates.map(s=>html`<option key=${s.ref} value=${s.ref}>${s.title}</option>`)}
      </select>${!candidates.length?html`<small>Add another active scene before creating a move point.</small>`:null}</label>`:null}
      <label className="field full"><span>${type==="move"?"Editor label (destination title shown to passengers)":"Point label"}</span><input className="input" value=${item.label??""} onInput=${event=>update({label:event.target.value,title:event.target.value})}/></label>
      ${type!=="move"?html`<label className="field full"><span>${type==="seat"?"Seat-row notes":"Passenger note"}</span><textarea className="textarea" value=${item.description??""} onInput=${event=>update({description:event.target.value})}/></label>`:null}
      ${type==="seat"?html`<${Field} label="Cabin (optional)" type="select" value=${item.target_cabin_code||""} options=${[{value:"",label:"No cabin selected"},...cabins.map(c=>({value:c.cabinCode,label:c.cabinName}))]} onChange=${v=>update({target_cabin_code:v})}/>`:null}
      ${type==="video"?html`<div className="ic-walk-clip full">
        <button type="button" className="btn" onClick=${()=>setPicker(true)}>${settings.assetId?"Replace video":"Choose or upload video"}</button>
        <p>Public MP4 or WebM. Include captions for speech and a text alternative in the passenger note. Playback starts on request.</p>
        ${settings.url?html`<video key=${settings.url} controls playsInline preload="none" src=${settings.url}/>`:null}
        ${picker?html`<${AssetLibraryModal} context=${{...clipContext,assetType:"VIDEO"}} onClose=${()=>setPicker(false)}
          onSelect=${asset=>{update({walkaround_settings:{...settings,assetId:asset.id,url:asset.publicUrl},_assetRefs:{...item._assetRefs,walkaround_settings:asset}});setPicker(false)}} setBusy=${setBusy} setToast=${setToast}/>`:null}
      </div>`:null}
      ${type==="trip"?html`<p className="full">Opens My Trips to check eligible options. Do not promise inventory, an upgrade or a price.</p>`:null}
      <${Field} label="Point order" type="number" min="0" step="1" value=${item.sort_order??100} onChange=${v=>update({sort_order:v})}/>
      <${Toggle} label="Active" value=${item.active!==false} onChange=${v=>update({active:v})}/>
      ${["move","seat"].includes(type)&&!settings?html`<button type="button" className="btn small" onClick=${()=>update({walkaround_settings:newWalkaroundSettings(type,item),action:type==="seat"?"SEAT_ROW":item.action})}>Customize camera</button>`:null}
      ${settings?.mode==="move"?html`<label className="field full"><span>Movement</span><select className="select" value=${settings.transition} onChange=${e=>edit({transition:e.target.value})}>${options(WALKAROUND_MOVEMENTS)}</select></label>`:null}
      ${measure?html`
        <label className="field"><span>Dimension</span><select className="select" value=${settings.dimension} onChange=${e=>edit({dimension:e.target.value,unit:e.target.value==="recline"?"deg":"in",value:null,offset:0})}>${options(WALKAROUND_DIMENSIONS)}</select></label>
        <label className="field"><span>Published unit</span><select className="select" value=${settings.unit} onChange=${e=>edit({unit:e.target.value,value:null})}>${options(angle?[["deg","Degrees"]]:[["in","Inches"],["cm","Centimeters"]])}</select></label>
        ${numeric("Published value","value",.01,angle?180:1000)}
        ${angle?html`<${Toggle} label="Clockwise" value=${settings.clockwise!==false} onChange=${v=>edit({clockwise:v})}/>`:numeric("Guide offset (% of image height)","offset",-35,35)}
        <${Field} label="Source URL" type="url" value=${settings.source} onChange=${v=>edit({source:v})} help="Public airline specification. No private links."/>
        <p className="full">${angle?"Place A at the pivot and B along the upright backrest. The angle is illustrative.":"Place A and B on opposite screen corners or on matching points in consecutive rows. These guides illustrate the published value."}</p>
      `:null}
      ${settings&&["measure","inspect","move"].includes(settings.mode)?html`
        ${numeric("Target zoom (1–3)","zoom",1,3)}${numeric("Animation (ms)","duration",0,1800)}
        ${!measure?html`${numeric("Target X (%)","focusX",0,100)}${numeric("Target Y (%)","focusY",0,100)}`:null}
      `:null}
    </div>
    <div className="ic-walkaround-position">
      <p>Drag a marker or choose it and tap the image. Arrow keys adjust by 0.1%. Hold Shift for 1%.</p>
      ${measure?html`<div className="ic-guide-targets">${[["pin","Active point"],["a","Endpoint A"],["b","Endpoint B"]].map(([k,label])=>html`<button type="button" className="btn small" key=${k} aria-pressed=${pos===k} onClick=${()=>setPlacing(k)}>${label}</button>`)}</div>`:null}
      ${image?html`<div className="ic-walkaround-image is-positioning" tabIndex="0" role="group" aria-label="Point position on the scene image" onPointerDown=${beginDrag} onPointerMove=${place} onLostPointerCapture=${()=>{drag.current=null}} onKeyDown=${moveKey}>
        <img src=${image} alt=${stop.title} draggable="false"/>
        <span className="ic-walkaround-mark" data-marker="pin" style=${{left:`${item.x??50}%`,top:`${item.y??50}%`}} aria-hidden="true">+</span>
        ${measure?html`
          ${["ax","ay","bx","by"].every(k=>Number.isFinite(settings[k]))?html`<svg className="ic-guide-line" aria-hidden="true">
            <line x1=${settings.ax+"%"} y1=${settings.ay+"%"} x2=${settings.bx+"%"} y2=${settings.by+"%"} stroke="white" strokeWidth="3"/>
          </svg>`:null}
          ${["a","b"].map(k=>settings[k+"x"]!=null&&settings[k+"y"]!=null?html`<span key=${k} aria-hidden="true" data-marker=${k} className="ic-walkaround-mark ic-guide-end" style=${{left:settings[k+"x"]+"%",top:settings[k+"y"]+"%"}}>${k.toUpperCase()}</span>`:null)}
        `:null}
      </div>`:html`<p className="notice warn">Add an image to this scene first.</p>`}
      ${image?html`<${PlacementAssist} key=${image} image=${image} points=${stop.points} apply=${(x,y)=>setPosition(x,y,"pin")}/>`:null}
      ${focusImage&&["move","inspect"].includes(settings?.mode)?html`<p key="help">Drag the camera center on the destination image, or use Target X and Y.</p>
        <div key="focus" className="ic-walkaround-image is-positioning" data-marker="focus" onPointerDown=${beginDrag} onPointerMove=${place} onLostPointerCapture=${()=>{drag.current=null}}>
          <img alt="Destination focus" src=${focusImage} draggable="false"/>
          <span className="ic-walkaround-mark" aria-hidden="true" style=${{left:settings.focusX+"%",top:settings.focusY+"%"}}>◎</span>
        </div>`:null}
      <output aria-live="polite">${x==null||y==null?"Awaiting position":x+"% across · "+y+"% down"}</output>
      <div className="formgrid">
        <${Field} label="Marker X (%)" type="number" min="0" max="100" value=${x} onChange=${n=>setPosition(n??0,y??50)}/>
        <${Field} label="Marker Y (%)" type="number" min="0" max="100" value=${y} onChange=${n=>setPosition(x??50,n??0)}/>
      </div>
    </div>
  </div>`;
}

// Local image contrast is a placement aid only. Never create labels, facts or published points.
function PlacementAssist({image,points,apply}){
  const [spots,setSpots]=useState(null),[busy,setBusy]=useState(false);
  async function suggest(){
    setBusy(true);
    try{
      const photo=new Image();
      photo.crossOrigin="anonymous";photo.referrerPolicy="no-referrer";photo.src=image;
      await photo.decode();
      const canvas=document.createElement("canvas");
      canvas.width=128;canvas.height=80;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(photo,0,0,128,80);
      const pixels=ctx.getImageData(0,0,128,80).data;
      const light=(x,y)=>{const i=4*(128*y+x);return (pixels[i]+2*pixels[i+1]+pixels[i+2])/4};
      const candidates=[],picked=[];
      for(let y=12;y<67;y+=3)for(let x=12;x<116;x+=3){
        const dx=Math.abs(light(x+2,y)-light(x-2,y)),dy=Math.abs(light(x,y+2)-light(x,y-2));
        if(Math.min(dx,dy)>12)candidates.push({x:Math.round(x/1.28),y:Math.round(y/.8),score:dx*dy});
      }
      for(const c of candidates.sort((a,b)=>b.score-a.score)){
        if([...picked,...points].every(p=>Math.hypot(c.x-p.x,c.y-p.y)>18))picked.push(c);
        if(picked.length===3)break;
      }
      setSpots(picked);
    }catch(_){setSpots([])}
    finally{setBusy(false)}
  }
  return html`<div className="ic-spot-assist"><button type="button" className="btn small" disabled=${busy} onClick=${suggest}>Suggest positions</button>
    ${spots?.length?html`<p>High-contrast areas away from other points. Choose a position to move the draft marker, then review it before saving.</p>
      ${spots.map(p=>html`<button type="button" className="btn small" key=${p.x+"-"+p.y} onClick=${()=>apply(p.x,p.y)}>
        <i style=${{backgroundImage:"url("+JSON.stringify(image)+")",backgroundPosition:p.x+"% "+p.y+"%"}}/>${p.x}%, ${p.y}%</button>`)}`:
      spots?html`<p role="status">No positions available. Place the point manually.</p>`:null}
  </div>`;
}

function inspectWalkaround(stops,startCode){
  const norm=v=>String(v||"").trim().toUpperCase();
  const active=stops.filter(s=>s.record.active!==false&&(s.record.image_url||s.record.mobile_image_url))
    .sort((a,b)=>(a.record.sort_order??100)-(b.record.sort_order??100));
  const scenes=active.filter(s=>s.kind==="scene");
  const byCode=new Map(scenes.map(s=>[norm(s.record.scene_code),s]));
  const byRef=new Map(active.map(s=>[s.ref,s]));
  const nodes=new Map(stops.map(s=>[s.ref,{stop:s,links:new Set(),warnings:[]}]));
  const forward=new Map();
  for(const {stop:s,links,warnings} of nodes.values()){
    if(s.record.active===false)continue;
    if(!byRef.has(s.ref)){warnings.push("Missing image");continue}
    function link(other,label){
      if(!other||other===s)warnings.push("Check destination · "+label);
      else links.add(other.ref);
    }
    if(s.kind==="scene")for(const k of ["forward_scene_code","back_scene_code"]){
      if(!s.record[k])continue;
      const dest=byCode.get(norm(s.record[k]));
      link(dest,s.record[k]);
      if(k==="forward_scene_code"&&dest)forward.set(s,dest);
    }
    const pins=s.points.filter(p=>p.active!==false);
    for(const [i,p] of pins.entries()){
      if(norm(p.action).startsWith("MOVE:"))link(byRef.get(norm(p.action).slice(5)),p.label);
      const issue=walkaroundIssue(p);
      if(issue)warnings.push(issue);
      // Conservative phone check against an uncropped 360 px wide 16:9 image.
      if(pins.slice(0,i).some(q=>Math.hypot((q.x-p.x)*3.6,(q.y-p.y)*2.025)<44))warnings.push("Check phone spacing · "+(p.label||p.title||i+1));
    }
  }
  const start=byCode.get(norm(startCode))||scenes.find(s=>forward.has(s)&&![...forward.values()].includes(s))||scenes[0]||active[0];
  const seen=new Set(),queue=start?[start.ref]:[];
  for(const ref of queue){
    if(seen.has(ref))continue;
    seen.add(ref);
    for(const to of nodes.get(ref).links)queue.push(to);
  }
  for(const s of active)if(!seen.has(s.ref))nodes.get(s.ref).warnings.push("Map access only");
  const done=new Set();
  for(const s of scenes){
    let next=s;const chain=new Set();
    while(next&&!done.has(next)){
      if(chain.has(next)){nodes.get(next.ref).warnings.push("Forward route loops");break}
      chain.add(next);next=forward.get(next);
    }
    for(const step of chain)done.add(step);
  }
  return {nodes:[...nodes.values()],start,missingStart:!!startCode&&!byCode.has(norm(startCode))};
}

// The sandbox receives only passenger display fields. Omit staff notes, asset
// references, source evidence and all private booking/operational fields.
function walkaroundPreview(aircraft,stops,cabins){
  const pick=(row,keys)=>Object.fromEntries(keys.split(" ").filter(k=>["string","number","boolean"].includes(typeof row?.[k])).map(k=>[k,row[k]]));
  const bundle={
    aircraft:[pick(aircraft,"id aircraftName aircraftCode variant walkthroughStartSceneCode walkthroughAccuracyLabel exteriorImageUrl heroImageUrl seatmapImageUrl defaultViewType defaultCabinCode")],
    cabins:cabins.filter(c=>c.active!==false).map(c=>({...pick(c,"id cabinName cabinCode seatCount summary"),aircraft_id:aircraft.id})),
    walkScenes:[],views:[],sceneHotspots:[],hotspots:[]
  };
  for(const {record,kind,points} of stops){
    if(record.active===false)continue;
    const scene=kind==="scene";
    const view=pick(record,"id scene_code view_code title short_title label image_url mobile_image_url caption summary credit alt_text cabin_id is_default view_type forward_scene_code back_scene_code sort_order");
    bundle[scene?"walkScenes":"views"].push({...view,aircraft_id:aircraft.id});
    for(const p of points){
      if(p.active===false)continue;
      const pin=pick(p,"id hotspot_code label title description hotspot_type thumbnail_url x y action target_cabin_code sort_order focus_x focus_y focus_zoom");
      if(p.walkaround_settings)pin.walkaround_settings=pick(p.walkaround_settings,"version mode unit value dimension ax ay bx by clockwise offset focusX focusY zoom duration transition url");
      pin[scene?"scene_id":"view_id"]=record.id;
      bundle[scene?"sceneHotspots":"hotspots"].push(pin);
    }
  }
  return bundle;
}
function RouteInspector({aircraft,stops,cabins,select}){
  const [device,setDevice]=useState("desktop"),[test,setTest]=useState(false);
  const graph=useMemo(()=>inspectWalkaround(stops,aircraft.walkthroughStartSceneCode),[stops,aircraft.walkthroughStartSceneCode]);
  const count=graph.nodes.reduce((sum,n)=>sum+n.warnings.length,Number(graph.missingStart));
  return html`<div className="ic-route-review">
    <details><summary>Route and checks · ${graph.nodes.length} views · ${count} to review</summary>
      ${graph.missingStart?html`<p role="alert">Choose a valid starting scene.</p>`:null}
      <p>Follow saved links and select a view to edit. Spacing warnings estimate a phone display. Check the actual image in the simulator.</p>
      <ol>${graph.nodes.map(({stop,links,warnings})=>html`<li key=${stop.ref}>
        <button type="button" className="btn small" onClick=${()=>select(stop.ref)}>${graph.start===stop?"Start · ":""}${stop.title}${stop.record.active===false?" · Inactive":""}</button>
        ${[...links].map(ref=>html`<button type="button" key=${ref} className="btn small" onClick=${()=>select(ref)}>→ ${stops.find(s=>s.ref===ref)?.title}</button>`)}
        ${warnings.map((w,i)=>html`<small key=${i}>${w}</small>`)}
      </li>`)}</ol>
    </details>
    <details onToggle=${e=>setTest(e.currentTarget.open)}><summary>Journey simulator</summary>
      ${test?html`<label key="size">Viewport <select value=${device} onChange=${e=>setDevice(e.target.value)}><option value="desktop">Desktop</option><option value="mobile">Phone</option></select></label>
        <${InventoryTravelInfoRendererPreview} key="aircraft" walk=${walkaroundPreview(aircraft,stops,cabins)} language="EN" device=${device}/>`:null}
    </details>
  </div>`;
}

function WalkaroundImport({aircraft,cabins,empty,cleanDraft,setBusy,setToast}){
  const [draft,setDraft]=useState(null),[message,setMessage]=useState(""),[picked,setPicked]=useState(""),[drag,setDrag]=useState(null);
  const [saving,setSaving]=useState(false),[replacement,setReplacement]=useState(null),[pin,setPin]=useState(null);
  const pending=useRef(false);
  const rows=draft?.rows||[],stops=useMemo(()=>rows.map(r=>aircraftStop(r.record,r.kind,r.points)),[draft]);
  const missing=rows.filter(row=>!row.asset),pointCount=rows.reduce((n,s)=>n+s.points.length,0);
  const errors=rows.flatMap(r=>r.points.map(walkaroundIssue).filter(Boolean));
  const current=rows.find(r=>r.ref===picked)||rows[0];
  const start=rows.find(r=>r.kind==="scene")?.ref;
  const correct=aircraft.aircraftCode&&aircraft.aircraftCode===draft?.aircraft&&aircraft.airlineCode&&
    (draft.operator===aircraft.airlineCode||draft.operator.endsWith("("+aircraft.airlineCode+")"));
  const allowed=correct&&empty&&cleanDraft&&aircraft.status==="DRAFT"&&!aircraft.customerVisible&&
    !errors.length&&!draft.issues.length&&!missing.length&&!rows.some(r=>["Restricted","Expired"].includes(window.SkandiAssetStudio.review(r.asset)));
  async function read(file){
    if(!file||pending.current)return;
    pending.current=true;setSaving(true);setMessage("Reading workbook locally…");setDraft(null);setPin(null);
    try{
      const book=await window.SkandiWalkBook.read(file);
      const items=new Map();let offset=0;
      for(;;){
        const result=await request("INVENTORY_ASSET_LIST",{visibility:"PUBLIC",assetType:"IMAGE",limit:250,offset,workspace:true});
        if(!Array.isArray(result.assets))throw Error("The image list is unavailable.");
        const previous=items.size;
        for(const asset of result.assets)items.set(asset.id,asset);
        if(!result.hasMore)break;
        if(!Number.isInteger(result.nextOffset)||result.nextOffset<=offset||items.size===previous||items.size>50000)throw Error("Image list incomplete.");
        offset=result.nextOffset;
      }
      const plan=window.SkandiWalkBook.plan(book,[...items.values()],cabins);
      setDraft(plan);setPicked(plan.rows[0].ref);setMessage("");
    }catch(e){setMessage(employeeErrorMessage(e.message,"Check the workbook format and try again."))}
    finally{pending.current=false;setSaving(false)}
  }
  function reorder(from,to){
    setDraft({...draft,rows:window.SkandiWalkBook.reorder(rows,from,to)});
  }
  function pick(ref){setPicked(ref);setPin(null)}
  return html`<details className="ic-visual"><summary>Preview and arrange a walkthrough</summary>
    <p>Choose the Excel walkthrough workbook. Only active rows are staged. Photos match public library filenames. Changes stay in this local preview. Closing it discards changes.</p>
    <input type="file" accept=".xlsx" aria-label="Walkthrough workbook" disabled=${saving} onChange=${e=>{read(e.target.files[0]);e.target.value=""}}/>
    <p role="status">${message}</p>
    ${draft?html`<fieldset disabled=${saving} className="ic-story">
      <legend>${draft.operator} · ${draft.name} · ${rows.length} stops · ${pointCount} points · ${missing.length} unmatched</legend>
      ${!correct?html`<p className="notice warn">The saved operator or equipment code does not match this workbook.</p>`:null}
      ${!empty||!cleanDraft||aircraft.status!=="DRAFT"||aircraft.customerVisible?html`<p className="notice">Preview only. Import requires an empty, saved, nonpublic aircraft draft with the matching cabins.</p>`:null}
      ${[...draft.issues,...new Set(errors)].map(error=>html`<p className="notice warn">${error}</p>`)}
      <p>Drag to reorder within a section. Moving a scene rebuilds the forward and back links in strip order. Side links follow the point destination.</p>
      <div className="ic-strip">${rows.map((s,i)=>html`<article key=${s.ref} draggable="true" onDragStart=${e=>{e.dataTransfer.setData("text/plain",s.ref);setDrag(i)}} onDragEnd=${()=>setDrag(null)} onDragOver=${e=>e.preventDefault()} onDrop=${e=>{e.preventDefault();if(drag!==null)reorder(drag,i);setDrag(null)}}>
        <button type="button" className="btn" aria-pressed=${s===current} onClick=${()=>pick(s.ref)}>
          ${s.asset?html`<img draggable="false" src=${s.asset.publicUrl} loading="lazy" alt=""/>`:s.count?"Ambiguous":"Missing"}
          ${s.ref} · ${s.record.short_title||s.record.label}</button>
        ${i&&rows[i-1].kind===s.kind?html`<button type="button" className="btn small" onClick=${()=>reorder(i,i-1)}>Move earlier</button>`:null}
      </article>`)}</div>
      <div className="toolbar"><b>${current.file}</b><span>${current.asset?window.SkandiAssetStudio.review(current.asset):"Match required"}</span>
        <button className="btn" type="button" onClick=${()=>setReplacement(current)}>Choose original</button>
      </div>
      ${current.asset?html`<div className="ic-pin-stage" onClick=${e=>{
        if(!pin)return;const box=e.currentTarget.getBoundingClientRect();
        const percent=n=>Math.min(100,Math.max(0,Math.round(n*1000)/10));
        const x=percent((e.clientX-box.left)/box.width),y=percent((e.clientY-box.top)/box.height);
        setDraft({...draft,rows:rows.map(r=>r!==current?r:{...r,points:r.points.map(p=>p.id===pin?{...p,x,y}:p)})});setPin(null);
      }}>
        <img src=${current.asset.publicUrl} alt=${current.record.alt_text||current.file}/>
        ${current.points.map((p,n)=>html`<button type="button" key=${p.id} title=${p.label} style=${{left:p.x+"%",top:p.y+"%"}} aria-pressed=${pin===p.id} onClick=${e=>{e.stopPropagation();setPin(pin===p.id?null:p.id)}}>${n+1}</button>`)}
      </div>`:null}
      <p>${pin?"Click the new position on the image.":"Select a numbered pin to reposition it."}</p>
      ${current.points.map((p,n)=>html`<small>${n+1} · ${p.label} · ${p.x}%, ${p.y}% ${p.walkaround_settings?.mode==="measure"?p.walkaround_settings.value+" "+p.walkaround_settings.unit:""}</small>`)}
      ${missing.length?null:html`<${RouteInspector} aircraft=${{...aircraft,walkthroughStartSceneCode:start}} stops=${stops} cabins=${cabins} select=${ref=>pick(ref.split(":")[1])}/>`}
      <p role="status">${allowed?"Initial checks passed. Review image rights and the journey before import.":"Resolve the flagged items before import."} This preview cannot write to the aircraft.</p>
      <button type="button" className="btn" onClick=${()=>{setDraft(null);setMessage("")}}>Discard preview</button>
    </fieldset>`:null}
    ${replacement?html`<${AssetLibraryModal} context=${{visibility:"PUBLIC",assetType:"IMAGE",libraryRoot:"AIRLINES"}} setBusy=${setBusy} setToast=${setToast} onClose=${()=>setReplacement(null)} onSelect=${asset=>{
      if(replacement.points.length&&!confirm("Confirm this is the same original composition. Recheck every pin and measurement after selecting it."))return;
      setDraft({...draft,rows:rows.map(r=>r===replacement?{...r,asset,record:{...r.record,image_url:asset.publicUrl}}:r)});setReplacement(null)
    }}/>`:null}
  </details>`;
}


function AircraftWalkaroundEditor({aircraft,stops,cabins,addView,activeStop,setActiveStop,addScene,editScene,addPoint,editPoint,setStart,setAccuracy}){
  const selected=stops.find(s=>s.ref===activeStop)||stops[0];
  const scenes=stops.filter(s=>s.kind==="scene");
  const activeScenes=scenes.filter(s=>s.record.active!==false&&(s.record.image_url||s.record.mobile_image_url));
  const image=selected?.record.image_url||selected?.record.mobile_image_url;
  const brokenLinks=selected?.kind==="scene"?[selected.record.forward_scene_code,selected.record.back_scene_code]
    .filter(code=>code&&!activeScenes.some(scene=>scene.record.scene_code===code)):[];
  return html`<section className="ic-walkaround-editor">
    <div className="paneltitle"><span>Walkaround</span><div><button type="button" className="btn small" onClick=${addView}>+ Cabin view / 360°</button>
      <button type="button" className="btn small primary" onClick=${addScene}>+ Add scene</button></div></div>
    ${stops.length?html`<${RouteInspector} aircraft=${aircraft} stops=${stops} cabins=${cabins} select=${setActiveStop}/>`:null}
    <div className="ic-walkaround-settings">
      <label className="field"><span>Starting scene</span><select className="select" value=${aircraft.walkthroughStartSceneCode||""} onChange=${event=>setStart(event.target.value)}>
        <option value="">Automatic</option>${activeScenes.map(s=>html`<option key=${s.ref} value=${s.record.scene_code}>${s.title}</option>`)}
      </select><small>Save Aircraft to apply the starting scene.</small></label>
      <label className="field"><span>Scene to edit</span><select className="select" value=${selected?.ref||""} onChange=${event=>setActiveStop(event.target.value)}>
        ${stops.length?stops.map(s=>html`<option key=${s.ref} value=${s.ref}>${s.title}${s.record.active===false?" (inactive)":""}</option>`):html`<option value="">No scenes yet</option>`}
      </select></label>
    </div>
    <details className="ic-walkaround-disclosure"><summary>Image accuracy note</summary><${Field} label="Note shown to passengers" value=${aircraft.walkthroughAccuracyLabel||""} onChange=${setAccuracy} help="Use Save Aircraft to apply." /></details>
    ${!selected?html`<p className="empty">Add a scene with an image, then place movement, service, seat or measurement points.</p>`:html`
      <div className="ic-walkaround-workspace">
        <div>
          <div className="ic-walkaround-scene-head"><h3>${selected.title}</h3><button className="btn small" type="button" onClick=${()=>editScene(selected)}>Edit scene</button></div>
          ${image?html`<div className="ic-walkaround-image"><img src=${image} alt=${selected.title}/>
            ${selected.points.filter(point=>point.active!==false).map(point=>html`<button key=${point.id} type="button" className="ic-walkaround-mark" style=${{left:`${point.x??50}%`,top:`${point.y??50}%`}} aria-label=${`Edit ${point.label||point.title||"point"}`}
              onClick=${()=>editPoint(selected,point)}>${{move:"→",note:"i",seat:"+",measure:"↔",video:"▶",service:"✦",trip:"↗"}[walkaroundPointType(point)]}</button>`)}
          </div>`:html`<p className="empty">This scene needs an image.</p>`}
          ${brokenLinks.length?html`<p className="notice warn">A saved movement link points to an unavailable scene. Update it in Edit scene.</p>`:null}
        </div>
        <div className="ic-walkaround-points">
          <div className="ic-walkaround-scene-head"><h3>Interactive points</h3><button className="btn small" type="button" disabled=${!image} onClick=${()=>addPoint(selected)}>+ Add point</button></div>
          ${selected.points.length?selected.points.map(point=>{
            const type=walkaroundPointType(point),target=type==="move"?stops.find(s=>s.ref===text(point.action).slice(5).toUpperCase()):null;
            return html`<button type="button" key=${point.id} className="ic-walkaround-point-row" onClick=${()=>editPoint(selected,point)}>
              <strong>${point.label||point.title||"Untitled point"}</strong>
              <span>${point.active===false?"Inactive · ":""}${type==="move"?(target?`To ${target.title}`:"Choose destination"):WALKAROUND_POINT_TYPES.find(x=>x[0]===type)?.[1]}</span>
            </button>`;
          }):html`<p className="sub">No points on this scene.</p>`}
        </div>
      </div>`}
  </section>`;
}

function nextAircraftChildCode(prefix,items,key){
  const used=new Set((items||[]).map(x=>text(x[key]).toUpperCase()));let n=1;while(used.has(`${prefix}_${n}`))n++;return `${prefix}_${n}`;
}
function CabinLayoutEditor({item,update}){
 const settings=item.display_settings||{}, layout=settings.seatLayout||{};
 const [exitText,setExitText]=useState(()=>Array.isArray(layout.exitRows)?layout.exitRows.join(","):"");
 const change=(key,value)=>update({display_settings:{...settings,seatLayout:{...layout,[key]:value}}});
 const positions=layout.firstRow&&layout.lastRow&&layout.lastRow>=layout.firstRow&&/^[1-9][0-9]?(?:-[1-9][0-9]?)*$/.test(layout.seatPattern||"")?(layout.lastRow-layout.firstRow+1)*layout.seatPattern.split("-").reduce((n,x)=>n+Number(x),0):null;
 return html`<div className="smartgroup"><div className="sectiontitle">Seat layout & measurements</div><div className="formgrid three"><${Field} label="Deck" type="select" options=${optionList(["MAIN","UPPER","LOWER"],layout.deck)} value=${layout.deck||""} onChange=${v=>change("deck",v)} help="Specify the deck before comparing cabin row boundaries."/>${[["First row","firstRow"],["Last row","lastRow"],["Seat pitch (cm)","pitchCm"],["Seat width (cm)","widthCm"],["Recline (degrees)","reclineDegrees"]].map(([label,key])=>html`<${Field} label=${label} type="number" min=${1} step=${key.endsWith("Row")?1:undefined} value=${layout[key]??""} onChange=${v=>change(key,v)}/>`)}<${Field} label="Seats across aisles" value=${layout.seatPattern||""} placeholder="3-3" onChange=${v=>change("seatPattern",v)}/><${Field} label="Exit rows (comma-separated)" value=${exitText} onChange=${v=>{setExitText(v);change("exitRows",v.trim()?v.split(",").filter(x=>x.trim()).map(x=>Number(x.trim())):[])}}/><${Field} label="Seat type" type="select" options=${optionList(["STANDARD","RECLINER","ANGLE_FLAT","LIE_FLAT","SUITE"],layout.seatType)} value=${layout.seatType||""} onChange=${v=>change("seatType",v)}/></div><div className="notice">${positions==null?"Enter row range and seat pattern to calculate maximum positions.":positions+" maximum positions; actual capacity must account for missing seats and cabin geometry."} This is descriptive layout data, not provider seat availability.</div></div>`;
}

function AircraftStudio({boot,setBoot,setBusy,setToast,initialAirline="",target}){
  const [filter,setFilter]=useState("");
  const [selected,setSelected]=useState(target?.bundle.aircraft.id||null);
  const [bundle,setBundle]=useState(target?.bundle||null);
  const [savedAircraft,setSavedAircraft]=useState(()=>target?JSON.stringify(target.bundle.aircraft):"");
  const [mode,setMode]=useState(target?.section||"aircraft");
  const [aircraftSection,setAircraftSection]=useState("identity");
  const [airlineFilter,setAirlineFilter]=useState(initialAirline);
  const [childEdit,setChildEdit]=useState(null);
  const [activeStop,setActiveStop]=useState("");
  const childSaving=useRef(false);
  const list=(boot.aircraft||[]).filter(a=>(!airlineFilter||a.airlineId===airlineFilter)&&(!filter||[a.airlineCode,a.aircraftCode,a.aircraftName,a.manufacturer,a.family,a.variant].join(" ").toLowerCase().includes(filter.toLowerCase())));
  async function open(a){
    try{setBusy("Opening aircraft…");const x=await request("INVENTORY_V9_GET_AIRCRAFT",{aircraftId:a.id});setSelected(a.id);setBundle(x);setSavedAircraft(JSON.stringify(x.aircraft));setMode("aircraft");setAircraftSection("identity");setActiveStop("")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  function newAircraft(){setSelected(null);setSavedAircraft("");setBundle({aircraft:{id:"",airlineId:"",airlineCode:"",aircraftCode:"",aircraftName:"",manufacturerId:"",manufacturer:"",totalSeats:null,configuration:{},status:"DRAFT",customerVisible:false,staffVisible:true,active:true,defaultViewType:"CABIN"},cabins:[],views:[],hotspots:[],scenes:[]});setMode("aircraft");setAircraftSection("identity");setActiveStop("")}
  async function sync(){
    if(!confirm("Reconcile airline fleet templates with Aircraft & Cabin Studio? Existing curated imagery and content will be preserved."))return;
    try{setBusy("Reconciling aircraft and cabins…");const r=await request("INVENTORY_V9_SMART_SYNC_AIRCRAFT",{buildMissingCabins:true});const latest=await request("INVENTORY_V9_REFRESH",{});setBoot(latest);setToast(r.message||"Fleet synchronization complete.")}catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveAircraft(){
    const aircraft=bundle.aircraft;
    if((boot.aircraft||[]).some(x=>x.id!==aircraft.id&&x.airlineId===aircraft.airlineId&&text(x.aircraftCode).trim().toUpperCase()===text(aircraft.aircraftCode).trim().toUpperCase()&&aircraft.aircraftCode)){setToast("An aircraft with this airline and equipment code already exists. Open that record to edit it.",true);return}
    if(bundle.aircraft.totalSeats!=null&&(!Number.isInteger(bundle.aircraft.totalSeats)||bundle.aircraft.totalSeats<0)){setToast("Total seats must be a non-negative whole number.",true);return}
    try{setBusy("Saving aircraft…");const refs=bundle.aircraft?._assetRefs||{};const r=await request("INVENTORY_V9_SAVE_AIRCRAFT",{aircraft:bundle.aircraft});
      for(const [field,asset] of Object.entries(refs))if(asset?.id&&r.aircraft?.id)try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId:asset.id,system:"Inventory Control",recordType:"AIRCRAFT",recordId:r.aircraft.id,usageRole:field,fieldName:field})}catch(_){}
      setBundle(b=>({...b,aircraft:{...r.aircraft,_assetRefs:refs}}));setSelected(r.aircraft.id);setSavedAircraft(JSON.stringify({...r.aircraft,_assetRefs:refs}));setBoot(b=>({...b,aircraft:[...(b.aircraft||[]).filter(x=>x.id!==r.aircraft.id),r.aircraft]}));setToast("Aircraft saved.")}
    catch(e){setToast(e.message,true)}finally{setBusy("")}
  }
  async function saveChild(){
    if(!childEdit||childSaving.current)return;
    const {kind,item,stop}=childEdit;
    if(kind==="cabin"&&allCabins.some(c=>c.id!==item.id&&text(c.cabinCode).toUpperCase()===text(item.cabin_code).toUpperCase())){setToast("This aircraft already has that cabin code.",true);return}
    if(kind==="cabin"&&item.seat_count!=null&&(!Number.isInteger(item.seat_count)||item.seat_count<0)){setToast("Enter a non-negative whole number of seats.",true);return}
    if((kind==="scene"||kind==="view")&&!text(item.title||item.label).trim()){setToast("Enter a title for this scene.",true);return}
    if(stop){
      const type=walkaroundPointType(item);
      if(item.active!==false&&type==="move"&&!stops.some(s=>s.ref!==stop.ref&&s.record.active!==false&&(s.record.image_url||s.record.mobile_image_url)&&s.ref===text(item.action).slice(5).toUpperCase())){setToast("Choose another active scene with an image.",true);return}
      const issue=walkaroundIssue(item);
      if(issue){setToast(issue,true);return}
      if((type!=="move"||item.walkaround_settings)&&!text(item.label||item.title).trim()){setToast("Enter a point label.",true);return}
      if(type==="note"&&!text(item.description).trim()&&!item.thumbnail_url&&!item.target_cabin_code){setToast("Enter the note passengers should see.",true);return}
    }
    childSaving.current=true;
    try{
      setBusy("Saving aircraft detail…");
      const saved=await request("INVENTORY_V9_SAVE_AIRCRAFT_CHILD",{kind,item});
      let assetsLinked=true;
      for(const [field,asset] of Object.entries(item._assetRefs||{})){
        if(asset?.id&&saved.item?.id){
          try{await request("INVENTORY_ASSET_REGISTER_USAGE",{assetId:asset.id,system:"Inventory Control",recordType:`AIRCRAFT_${kind.toUpperCase()}`,recordId:saved.item.id,usageRole:field,fieldName:field})}
          catch(_){assetsLinked=false}
        }
      }
      setChildEdit(null);
      if((kind==="scene"||kind==="view")&&saved.item?.id)setActiveStop(aircraftStop(saved.item,kind,[]).ref);
      // Keep the saved record visible even if refreshing the workspace fails.
      const collection={cabin:"cabins",view:"views",scene:"scenes",hotspot:"hotspots",sceneHotspot:"sceneHotspots"}[kind];
      if(saved.item?.id)setBundle(previous=>({...previous,[collection]:[...(previous[collection]||[]).filter(record=>record.id!==saved.item.id),saved.item]}));
      try{
        const refreshed=await request("INVENTORY_V9_GET_AIRCRAFT",{aircraftId:selected});
        setBundle(previous=>({...refreshed,aircraft:previous.aircraft}));
        setToast(assetsLinked?"Saved.":"Saved. Asset Library usage could not be refreshed.",!assetsLinked);
      }catch(_){setToast("Saved. The workspace could not refresh.",true)}
    }catch(e){setToast(e.message,true)}
    finally{childSaving.current=false;setBusy("")}
  }
  if(!bundle){
    return html`<div className="card panel"><div className="paneltitle"><span>Aircraft & Cabin Studio</span><div className="toolbar"><button className="btn" onClick=${sync}>Sync Airline Fleet</button><button className="btn primary" onClick=${newAircraft}>+ Add Aircraft</button></div></div>
      <div className="notice">Open an aircraft to edit its cabin configuration and customer walkaround.</div>
      <div className="filters" style=${{marginTop:"12px"}}><${Field} label="Airline" type="select" value=${airlineFilter} options=${[{value:"",label:"All airlines"},...(boot.airlines||[]).map(x=>({value:x.id,label:`${x.code} · ${x.name}`}))]} onChange=${setAirlineFilter}/><div className="field grow"><label>Find Aircraft</label><input className="input" value=${filter} onInput=${e=>setFilter(e.target.value)} placeholder="Airline, code, family or aircraft"/></div></div>
      <div className="tablewrap"><table className="table"><thead><tr><th>Airline</th><th>Aircraft</th><th>Name</th><th>Seats</th><th>Status</th><th>Images</th></tr></thead><tbody>${list.map(a=>html`<tr className="clickrow" onClick=${()=>open(a)}><td><b>${a.airlineCode}</b></td><td>${a.aircraftCode}</td><td><button type="button" className="ic-walkaround-fleet-link" onClick=${event=>{event.stopPropagation();open(a)}}>${a.aircraftName}</button></td><td>${a.totalSeats??"—"}</td><td>${statusPill(a.status)}</td><td>${a.heroImageUrl||a.seatmapImageUrl?"Media linked":"Needs media"}</td></tr>`)}</tbody></table></div>
    </div>`
  }
  const a=bundle.aircraft,allCabins=bundle.cabins||[],views=bundle.views||[],scenes=bundle.scenes||[];
  const stops=[
    ...scenes.map(scene=>aircraftStop(scene,"scene",(bundle.sceneHotspots||[]).filter(p=>p.scene_id===scene.id))),
    ...views.map(view=>aircraftStop(view,"view",(bundle.hotspots||[]).filter(p=>p.view_id===view.id)))
  ];
  const titles=new Map();
  for(const stop of stops){
    const title=text(stop.title).trim().toUpperCase();
    titles.set(title,(titles.get(title)||0)+1);
  }
  for(const stop of stops){
    if(titles.get(text(stop.title).trim().toUpperCase())>1){
      const recordCode=stop.record.scene_code||stop.record.view_code;
      stop.title=`${stop.title} · ${stop.kind==="view"?"Photo":"Scene"} ${recordCode}`;
    }
  }
  // Show every active cabin rather than silently hiding records that look alike.
  const cabins=allCabins.filter(c=>c.active!==false);
  const countKnown=c=>{const n=c.seatCount??c.seat_count;return n!=null&&n!==""&&Number.isSafeInteger(Number(n))&&Number(n)>=0&&text(c.cabinName??c.cabin_name).trim()!==""};
  const missingCabinCounts=cabins.filter(c=>!countKnown(c)).length;
  const seatTotal=cabins.filter(countKnown).reduce((sum,c)=>sum+Number(c.seatCount??c.seat_count),0);
  const seatsReconciled=cabins.length>0&&!missingCabinCounts&&a.totalSeats!=null&&a.totalSeats!==""&&Number(a.totalSeats)===seatTotal;
  const cabinSummary=new Map();
  for(const c of cabins.filter(countKnown)){const name=text(c.cabinName??c.cabin_name).trim();cabinSummary.set(name,(cabinSummary.get(name)||0)+Number(c.seatCount??c.seat_count))}
  const displayedConfiguration=seatsReconciled?Object.fromEntries(cabinSummary):a.configuration||{};
  const setA=(k,v)=>setBundle(b=>({...b,aircraft:{...b.aircraft,[k]:v}}));
  const mapTotal=Math.max(1,seatTotal);
  const childFields={
    cabin:[["Cabin type","cabin_code","cabin_type"],["Cabin name","cabin_name"],["Seat count","seat_count","number"],["Rank","rank","number"],["Summary","summary","textarea"],["Description","description","textarea"],["Meal title","meal_title"],["Meal description","meal_description","textarea"],["Sort order","sort_order","number"]],
    view:[["Scene title","label"],["Image type","view_type","view_type"],["Cabin","cabin_id","cabin_ref"],["Image description","alt_text"],["Caption","caption","textarea"],["Credit","credit"],["Sort order","sort_order","number"]],
    scene:[["Scene title","title"],["Short title","short_title"],["Caption","summary","textarea"],["Forward scene","forward_scene_code","scene_ref"],["Back scene","back_scene_code","scene_ref"],["Sort order","sort_order","number"]]
  };
  function setAircraftAsset(field,asset){setBundle(b=>({...b,aircraft:{...b.aircraft,[field]:asset.publicUrl||asset.previewUrl||"",_assetRefs:{...(b.aircraft?._assetRefs||{}),[field]:asset}}}))}
  function updateChild(patch){setChildEdit(d=>({...d,item:{...d.item,...patch}}))}
  function setChildAsset(field,asset){
    const old=childEdit?.item;
    if(field==="image_url"&&old?.id&&old.image_url!==asset.publicUrl&&stops.some(s=>s.record.id===old.id&&s.points.length)&&
       !confirm("This image has interactive points. Verify the original composition and recheck all pins and endpoints before saving."))return;
    setChildEdit(d=>({...d,item:{...d.item,[field]:asset.publicUrl||asset.previewUrl||"",_assetRefs:{...(d.item._assetRefs||{}),[field]:asset}}}))}
  function startChild(kind,item={},stop=null){
    const base={...item,active:item.active!==false,sort_order:item.sort_order??item.sortOrder??100};
    if(kind==="cabin"){
      base.aircraft_id=item.aircraft_id??item.aircraftId??a.id;
      base.cabin_code=item.cabin_code??item.cabinCode??"";
      base.cabin_name=item.cabin_name??item.cabinName??"";
      base.seat_count=item.seat_count??item.seatCount??null;
      base.meal_title=item.meal_title??item.mealTitle??"";
      base.meal_description=item.meal_description??item.mealDescription??"";
      base.display_settings=item.display_settings??item.displaySettings??{};
      base.rank=item.rank??100;
    }
    if(["scene","view"].includes(kind)&&!base.aircraft_id)base.aircraft_id=a.id;
    setChildEdit({kind,item:base,stop});
  }
  function editPoint(stop,item={}){
    const scene=stop.kind==="scene";
    const kind=scene?"sceneHotspot":"hotspot";
    const parent=scene?"scene_id":"view_id";
    startChild(kind,{[parent]:stop.record.id,hotspot_code:nextAircraftChildCode("POINT",stop.points,"hotspot_code"),x:50,y:50,action:"DETAIL",...item,label:item.label||item.title||""},stop);
  }
  return html`<div className="card panel"><div className="paneltitle"><span>${a.aircraftName?`${a.airlineCode||"Airline"} · ${a.aircraftName}`:"New aircraft"}</span><div className="toolbar"><button className="btn small" onClick=${()=>{if(savedAircraft?JSON.stringify(a)!==savedAircraft:Boolean(a.airlineId||a.aircraftCode||a.aircraftName))if(!confirm("Discard unsaved aircraft details and return to the fleet?"))return;setBundle(null);setSelected(null);setSavedAircraft("")}}>Back to Fleet</button><button className="btn small primary" onClick=${saveAircraft}>Save Aircraft</button></div></div>
    ${!a.id?html`<div className="notice">Choose the airline, enter the aircraft code and name, then save to add cabins and scenes.</div>`:html`<div className="notice">Use Save Aircraft for aircraft details and the starting scene. Cabin, scene and point edits are saved individually.</div>`}
    <div className="notice">Aircraft capacity: ${a.totalSeats??"not recorded"} · Active cabins: ${cabins.length} · Known seats: ${seatTotal}${missingCabinCounts?" (incomplete)":""} · Walkaround scenes: ${stops.length}.</div>
    <div className="cabinmap" style=${{margin:"13px 0"}}>${cabins.length?cabins.map(c=>html`<div className="cabinzone" style=${{flex:`${Math.max(1,(Number(c.seatCount)||1)/mapTotal)}`}}><div><b>${c.cabinCode} · ${c.cabinName}</b><small>${c.seatCount??"Unknown"} seats</small></div></div>`):html`<div className="empty">No cabin records.</div>`}</div>
    ${cabins.length&&!seatsReconciled?html`<div className="notice warn">Seat reconciliation needs review: verified aircraft total ${a.totalSeats??"not set"}; known active cabin seats ${seatTotal}${missingCabinCounts?` (${missingCabinCounts} cabin counts or names incomplete)`:""}. Existing published totals and summaries are retained. ${!missingCabinCounts&&seatTotal>0&&a.status!=="PUBLISHED"?html`<button type="button" className="btn small" onClick=${()=>{if(confirm("Confirm that the complete cabin count is the correct aircraft capacity?"))setA("totalSeats",seatTotal)}}>Use reviewed cabin total (${seatTotal})</button>`:null}</div>`:null}
    <div className="tabs" style=${{marginTop:"12px"}}>${[["aircraft","Aircraft details"],["cabins","Cabins & seats"],["walkaround","Walkaround"]].map(([k,label])=>html`<button className=${`tab ${mode===k?"active":""}`} disabled=${!a.id&&k!=="aircraft"} onClick=${()=>setMode(k)}>${label}</button>`)}</div>
    ${mode==="aircraft"?html`<div><div className="tabs">${[["identity","Identity & seats"],["display","Public display"],["media","Images"],["review","Review & visibility"]].map(([key,label])=>html`<button type="button" className=${`tab ${aircraftSection===key?"active":""}`} onClick=${()=>setAircraftSection(key)}>${label}</button>`)}</div>
      ${aircraftSection==="identity"?html`<div className="formgrid three">
      <${Field} label="Operating airline" type="select" value=${a.airlineId||""} options=${referenceList(boot.airlines||[],["AIRLINE"],a.airlineId)} disabled=${Boolean(a.id)} onChange=${id=>{const airline=(boot.airlines||[]).find(x=>x.id===id);setBundle(b=>({...b,aircraft:{...b.aircraft,airlineId:id,airlineCode:airline?.code||""}}))}} help="Select the airline that operates this configuration."/>
      <${Field} label="Aircraft / equipment code" value=${a.aircraftCode||""} disabled=${Boolean(a.id)} onChange=${v=>setA("aircraftCode",v.toUpperCase())} help="Use the airline or supplier equipment code. Airline and equipment code are fixed after creation to protect linked records."/>
      <${Field} label="Aircraft name" value=${a.aircraftName||""} onChange=${v=>setA("aircraftName",v)} placeholder="e.g. Airbus A350-900"/>
      <${Field} label="Manufacturer reference" type="select" options=${optionList([{value:"",label:"Unknown / legacy manufacturer"},...(boot.records||[]).filter(r=>r.entityType==="MANUFACTURER"&&r.active!==false&&(r.details?.manufacturerType||r.manufacturerType)==="AIRCRAFT").map(r=>({value:r.id,label:r.name+" ("+r.code+")"}))],a.manufacturerId)} value=${a.manufacturerId||""} onChange=${id=>{const ref=(boot.records||[]).find(r=>r.id===id&&r.entityType==="MANUFACTURER");setBundle(b=>({...b,aircraft:{...b.aircraft,manufacturerId:id,manufacturer:ref?.name||""}}))}} help="Stores the permanent manufacturer UUID. The name is synchronized from the master reference."/><${Field} label="Manufacturer name" value=${a.manufacturerId?(boot.records||[]).find(r=>r.id===a.manufacturerId)?.name||a.manufacturer||"":a.manufacturer||""} disabled=${!!a.manufacturerId} onChange=${v=>setA("manufacturer",v)} help="Unlinked legacy names are retained until a canonical manufacturer is explicitly selected."/><${Field} label="Aircraft family" value=${a.family||""} onChange=${v=>setA("family",v)}/><${Field} label="Variant / configuration" value=${a.variant||""} onChange=${v=>setA("variant",v)}/><${Field} label="Verified total seats" type="number" min=${0} step=${1} value=${a.totalSeats??""} onChange=${v=>setA("totalSeats",v)} help="Independently verified aircraft capacity. Never replaced by partial cabin counts."/>
      </div><div className="hr"></div><div className="sectiontitle">Seat configuration summary</div><div className="notice">${seatsReconciled?"Automatically calculated from the reconciled cabin records.":"Last saved summary; complete or verify the cabin counts before replacing it."}</div><div className="smartgroup">${Object.entries(displayedConfiguration).length?Object.entries(displayedConfiguration).map(([name,seats])=>html`<div className="smartrow"><span>${name}</span><b>${seats} seats</b></div>`):html`<div className="smartempty">No summary saved yet.</div>`}</div>`:null}
      ${aircraftSection==="display"?html`<div className="formgrid three"><${Field} label="Display title" value=${a.displayTitle||""} onChange=${v=>setA("displayTitle",v)}/><${Field} label="Display summary" type="textarea" value=${a.displaySummary||""} onChange=${v=>setA("displaySummary",v)}/><${Field} label="Default cabin" type="select" options=${optionList(cabins.map(c=>({value:c.cabinCode,label:`${c.cabinCode} · ${c.cabinName}`})),a.defaultCabinCode)} value=${a.defaultCabinCode||""} onChange=${v=>setA("defaultCabinCode",v)}/></div>`:null}
      ${aircraftSection==="review"?html`<div className="formgrid three"><${Field} label="Source website" type="url" value=${a.sourceUrl||""} onChange=${v=>setA("sourceUrl",v)}/><${Field} label="Last reviewed" type="date" value=${a.lastReviewed||""} onChange=${v=>setA("lastReviewed",v)}/><${Field} label="Review notes" type="textarea" value=${a.reviewNotes||""} onChange=${v=>setA("reviewNotes",v)}/><${Field} label="Status" type="select" options=${STATUS} value=${a.status||"DRAFT"} onChange=${v=>setA("status",v)}/><${Toggle} label="Customer visible" value=${a.customerVisible===true} onChange=${v=>setA("customerVisible",v)}/><${Toggle} label="Staff visible" value=${a.staffVisible!==false} onChange=${v=>setA("staffVisible",v)}/><${Toggle} label="Active" value=${a.active!==false} onChange=${v=>setA("active",v)}/></div>`:null}
      ${aircraftSection==="media"?html`<div className="formgrid">
      <div className="full"><div className="sectiontitle">Aircraft Assets</div></div>
      <${AssetField} label="Hero Image" value=${a.heroImageUrl} assetId=${a._assetRefs?.heroImageUrl?.id} context=${assetContextForAircraft(boot,a,"Hero","hero_image_url")} onSelect=${asset=>setAircraftAsset("heroImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Exterior Image" value=${a.exteriorImageUrl} assetId=${a._assetRefs?.exteriorImageUrl?.id} context=${assetContextForAircraft(boot,a,"Exterior","exterior_image_url")} onSelect=${asset=>setAircraftAsset("exteriorImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Seat Map Image" value=${a.seatmapImageUrl} assetId=${a._assetRefs?.seatmapImageUrl?.id} context=${assetContextForAircraft(boot,a,"Seat Map","seatmap_image_url")} onSelect=${asset=>setAircraftAsset("seatmapImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
      <${AssetField} label="Thumbnail Image" value=${a.thumbnailImageUrl} assetId=${a._assetRefs?.thumbnailImageUrl?.id} context=${assetContextForAircraft(boot,a,"Thumbnail","thumbnail_image_url")} onSelect=${asset=>setAircraftAsset("thumbnailImageUrl",asset)} setBusy=${setBusy} setToast=${setToast}/>
    </div>`:null}</div>`:null}
    ${mode==="cabins"?html`<div><div className="paneltitle"><span>Cabin Configuration</span><button className="btn small" onClick=${()=>startChild("cabin",{cabin_code:"",cabin_name:"",seat_count:null})}>+ Cabin</button></div>${allCabins.map(c=>html`<div className="childitem" onClick=${()=>startChild("cabin",c)}><b>${c.cabinCode} · ${c.cabinName}</b> · ${c.seatCount??"Unknown"} seats ${c.active===false?html`<span className="pill">Inactive</span>`:null} <span className="sub">${c.summary||""}</span></div>`)}</div>`:null}
    ${mode==="walkaround"&&window.SkandiWalkBook?html`<${WalkaroundImport} key=${a.id} aircraft=${a} cabins=${cabins} empty=${!stops.length} cleanDraft=${JSON.stringify(a)===savedAircraft} setBusy=${setBusy} setToast=${setToast}
/>`:null}
    ${mode==="walkaround"?html`<${AircraftWalkaroundEditor} cabins=${cabins} addView=${()=>startChild("view",{view_code:nextAircraftChildCode("VIEW",views,"view_code"),view_type:"CABIN",label:"",image_url:""})} aircraft=${a} stops=${stops} activeStop=${activeStop} setActiveStop=${setActiveStop}
      setStart=${value=>setA("walkthroughStartSceneCode",value)} setAccuracy=${value=>setA("walkthroughAccuracyLabel",value)} addScene=${()=>startChild("scene",{scene_code:nextAircraftChildCode("SCENE",scenes,"scene_code"),title:"",image_url:""})}
      editScene=${stop=>startChild(stop.kind,stop.record)} addPoint=${stop=>editPoint(stop)} editPoint=${editPoint}/>`:null}
    ${childEdit?html`<${Modal} title=${childEdit.stop?(childEdit.item.id?"Edit point":"Add point"):childEdit.kind==="cabin"?"Edit cabin":childEdit.item.id?"Edit scene":"Add scene"}
      onClose=${()=>setChildEdit(null)} actions=${html`<button className="btn small primary" type="button" onClick=${saveChild}>Save</button>`}>
      ${childEdit.stop?html`<${WalkaroundPointEditor} item=${childEdit.item} stop=${childEdit.stop} stops=${stops} cabins=${cabins} update=${updateChild} setBusy=${setBusy} setToast=${setToast} clipContext=${assetContextForAircraft(boot,a,"Walkaround video","walkaround_settings",childEdit.stop.title)}/>${childEdit.kind==="hotspot"&&!["move","video"].includes(walkaroundPointType(childEdit.item))?html`<${AssetField} label="Point image (optional)" value=${childEdit.item.thumbnail_url} assetId=${childEdit.item._assetRefs?.thumbnail_url?.id} context=${assetContextForAircraft(boot,a,"Hotspot Thumbnail","thumbnail_url",`Walkaround / ${childEdit.stop.title}`)} onSelect=${asset=>setChildAsset("thumbnail_url",asset)} setBusy=${setBusy} setToast=${setToast}/>`:null}`:html`
        <div className="formgrid three">${childFields[childEdit.kind].map(([label,field,type="text"])=>{
          const value=childEdit.item[field]??"";
          const lists={
            cabin_type:[{value:"F",label:"First (F)"},{value:"J",label:"Business (J)"},{value:"W",label:"Premium economy (W)"},{value:"Y",label:"Economy (Y)"}],
            view_type:[{value:"CABIN",label:"Photo"},{value:"OVERVIEW",label:"Overview"},{value:"PANORAMA",label:"360° panorama (2:1)"},{value:"SEATMAP",label:"Seat map"}],
            cabin_ref:cabins.map(c=>({value:c.id,label:`${c.cabinCode} · ${c.cabinName}`})),
            scene_ref:stops.filter(s=>s.kind==="scene"&&s.record.id!==childEdit.item.id&&s.record.active!==false&&s.record.image_url).map(s=>({value:s.record.scene_code,label:s.title}))
          };
          return html`<${Field} key=${field} label=${label} type=${lists[type]?"select":type} options=${lists[type]?optionList(lists[type],value):[]} value=${value} disabled=${childEdit.kind==="cabin"&&field==="cabin_code"&&!!childEdit.item.id} onChange=${v=>updateChild({[field]:v})}/>`;
        })}
        ${childEdit.kind==="cabin"?html`<div className="full"><${CabinLayoutEditor} item=${childEdit.item} update=${updateChild}/><${AmenitiesEditor} value=${childEdit.item.amenities||[]} onChange=${v=>updateChild({amenities:v})}/></div>`:html`
          <div className="full"><div className="sectiontitle">Scene images</div>
            ${[["Scene image","image_url",childEdit.kind==="view"?"Cabin View":"Walkthrough"],["Mobile image (optional)","mobile_image_url",childEdit.kind==="view"?"Cabin View Mobile":"Walkthrough Mobile"],
              ...(childEdit.kind==="view"?[["Scene thumbnail","thumbnail_url","Thumbnail"]]:[])].map(([label,field,role])=>html`
              <${AssetField} key=${field} label=${label} value=${childEdit.item[field]} assetId=${childEdit.item._assetRefs?.[field]?.id} context=${assetContextForAircraft(boot,a,role,field,`Walkaround / ${childEdit.item.title||childEdit.item.label||childEdit.item.scene_code||"Scene"}`)}
                onSelect=${asset=>setChildAsset(field,asset)} setBusy=${setBusy} setToast=${setToast}/>`)}
          </div>
          ${childEdit.kind==="view"?html`<${Toggle} label="Use as opening image when no scene is configured" value=${childEdit.item.is_default===true} onChange=${v=>updateChild({is_default:v})}/>`:null}
        `}
        <${Toggle} label="Active" value=${childEdit.item.active!==false} onChange=${v=>updateChild({active:v})}/>
        </div>`}
    </${Modal}>`:null}
  </div>`
}


function inventoryIssueGroups(issues={}){
  return [
    {title:"Missing publication fields",rows:issues.incompleteFields||[]},
    {title:"Hotel catalog placement mismatch",rows:issues.catalogMismatches||[]},
    {title:"Missing geographic parent",rows:issues.missingParents||[]},
    {title:"Published transfers needing dated capacity",rows:issues.missingTransferDepartures||[]},
    {title:"Commercial release review",rows:issues.commercialReadiness||[]},
    {title:"Dated capacity integrity",rows:issues.datedIntegrity||[]},
    {title:"Supplier discrepancies",rows:issues.supplierDiscrepancies||[]},
    {title:"Supplier contracts & compliance",rows:issues.supplierContractReview||[]},
    {title:"Hotel distribution gaps",rows:issues.hotelDistributionGaps||[]},
    {title:"Fleet information requires review",rows:issues.fleetReview||[]},
    {title:"Transfer pickup instructions",rows:issues.transferMeetingPoints||[]},
    {title:"Airport terminal assignments not recorded",rows:issues.terminalAssignmentsMissing||[]},
    {title:"Translations missing or changed",rows:issues.translationReviewRequired||[]},
    {title:"English localized source not recorded",rows:issues.translationSourceMissing||[]},
    {title:"Cabin seat mismatches",rows:issues.cabinSeatMismatches||[],type:"AIRCRAFT",section:"cabins"},
    {title:"Aircraft without cabins",rows:issues.aircraftWithoutCabins||[],type:"AIRCRAFT",section:"cabins"},
    {title:"Aircraft without views",rows:issues.aircraftWithoutViews||[],type:"AIRCRAFT",section:"walkaround"},
    {title:"Published hotel/destination records without media",rows:issues.publicRecordsWithoutMedia||[]}
  ];
}

function openInventoryIssue(group,row,openRecord){
  const type=group.type||row.type;
  openRecord({id:row.id,type,name:row.name,section:row.section||group.section||(type==="HOTEL"?"CMS":"media"),...(row.fieldPath?{fieldPath:row.fieldPath}:{}),...(row.terminalCode!==undefined?{terminalCode:row.terminalCode}:{}),...(row.datedId?{datedId:row.datedId}:{})});
}

function QualityIssueGroup({group,openRecord}){
  const [page,setPage]=useState(1);
  const size=50,total=group.rows.length,pages=Math.max(1,Math.ceil(total/size)),current=Math.min(page,pages);
  return html`<div className="card panel"><div className="paneltitle"><span>${group.title}</span><span className="pill">${total}</span></div>
    ${total?html`<div className="tablewrap"><table className="table"><tbody>
      ${group.rows.slice((current-1)*size,current*size).map(row=>html`<tr key=${[row.id,row.fieldPath,row.terminalCode,row.issue].join(":")}>${Object.entries(row).filter(([key])=>key!=="section").slice(0,7).map(([key,value])=>html`<td key=${key}><b>${prettyKey(key)}</b><br/>${text(value)}</td>`)}<td><button className="btn small" type="button" onClick=${()=>openInventoryIssue(group,row,openRecord)} aria-label=${"Review "+(row.name||row.code||"record")}>Review</button></td></tr>`)}
    </tbody></table></div><${Pagination} page=${current} totalPages=${pages} total=${total} pageSize=${size} onPage=${setPage}/>`:html`<div className="empty">No issues found.</div>`}
  </div>`;
}
function LanguageReadinessSummary({report}){
  if(!report)return null;
  const countsTable=totals=>html`<div className="tablewrap"><table className="table"><thead><tr><th>Language</th><th>Current</th><th>Missing</th><th>Changed</th><th>Untracked</th><th>Edited</th></tr></thead><tbody>${Object.entries(totals||{}).map(([code,row])=>html`<tr key=${code}><td>${code}</td><td>${row.current}</td><td>${row.missing}</td><td>${row.changed}</td><td>${row.untracked}</td><td>${row.edited}</td></tr>`)}</tbody></table></div>`;
  return html`<section className="card panel"><div className="paneltitle">Published inventory · translation readiness</div><p className="sub">${report.records} published records inspected; ${report.noEnglish} without recorded English localized source. Counts are individual English-source fields.</p>${countsTable(report.totals)}
    ${(report.categories||[]).map(category=>html`<details className="smartobject" key=${category.type}><summary>${prettyKey(category.type)} · ${category.records} records · ${category.noEnglish} without English source</summary>${countsTable(category.totals)}</details>`)}
  </section>`;
}
function BulkInventoryTranslation({records=[],initialReview}){
  const [term,setTerm]=useState(initialReview?.record.name||"");
  const [language,setLanguage]=useState(initialReview?.language||"SV");
  const [selected,setSelected]=useState(initialReview?[initialReview.record]:[]);
  const [results,setResults]=useState(initialReview?[{record:initialReview.record,result:initialReview.data,state:"Review"}]:[]);
  const [approved,setApproved]=useState([]);
  const [running,setRunning]=useState(false);
  const pending=useRef(false);
  const visible=records.filter(row=>row.active!==false&&row.status!=="ARCHIVED"&&
    [row.name,row.code,LABEL[row.entityType]].join(" ").toLowerCase().includes(term.trim().toLowerCase())).slice(0,40);
  function invalidate(){setResults([]);setApproved([])}
  async function preview(){
    if(pending.current||!selected.length)return;
    pending.current=true;setRunning(true);invalidate();
    const rows=[];
    try{
      for(const record of selected){
        try{
          const result=await request("INVENTORY_V9_TRANSLATE_BATCH_PREVIEW",{id:record.id,entityType:record.entityType,language});
          if(result?.ok!==true||!Array.isArray(result.fields))throw Error("Could not prepare translation.");
          rows.push({record,result,state:result.fields.length?"Review":"No eligible fields"});
        }catch(error){rows.push({record,state:"Preview failed",error:employeeErrorMessage(error.message)});}
        setResults([...rows]);
      }
    }finally{pending.current=false;setRunning(false)}
  }
  async function apply(){
    if(pending.current||!approved.length||!confirm("Save the selected, reviewed translations?"))return;
    pending.current=true;setRunning(true);
    const rows=[...results];
    try{
      for(const [i,row] of rows.entries()){
        if(row.state!=="Review"||!approved.includes(row.record.id))continue;
        const {record,result}=row;
        try{
          const changed=await request("INVENTORY_V9_TRANSLATE_BATCH_APPLY",{id:record.id,entityType:record.entityType,language,
            revision:result.revision,proposed:result.proposed,approved:true});
          if(changed?.ok!==true||changed.fields!==result.fields.length)throw Error("The save could not be confirmed.");
          rows[i]={...row,state:"Saved"};
        }catch(error){rows[i]={...row,state:"Save failed",error:employeeErrorMessage(error.message)};}
        setResults([...rows]);
      }
    }finally{pending.current=false;setApproved([]);setRunning(false)}
  }
  return html`<details className="card panel" open=${!!initialReview}><summary><b>Bulk translation review</b></summary>
    <p className="sub">Preview missing or changed English-source fields. Existing untracked and manually edited translations are kept.</p>
    <div className="formgrid"><${Field} label="Find inventory for translation" value=${term} onChange=${setTerm}/><${Field} label="Translate to" type="select" value=${language} options=${["SV","NO","DA","FI"]} disabled=${running} onChange=${value=>{setLanguage(value);invalidate()}}/></div>
    <div className="ic-child-options">${visible.map(record=>html`<label key=${record.id}><input type="checkbox" checked=${selected.some(row=>row.id===record.id)} disabled=${running||selected.length>=8&&!selected.some(row=>row.id===record.id)}
      onChange=${event=>{setSelected(old=>event.target.checked?[...old,record]:old.filter(row=>row.id!==record.id));invalidate()}}/> ${record.name} · ${record.code}</label>`)}</div>
    <div className="toolbar"><small>${selected.length} of 8 records selected</small><button type="button" className="btn small" disabled=${running||!selected.length} onClick=${preview}>Preview translations</button></div>
    ${running?html`<p role="status">Processing selected records…</p>`:null}
    ${results.map(({record,result,state,error})=>html`<div className="smartobject" key=${record.id}>
      <div className="paneltitle"><span>${record.name}</span><small>${state}</small></div>
      ${result?.fields.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Field</th><th>English source</th><th>Current ${language}</th><th>Proposed ${language}</th></tr></thead><tbody>
        ${result.fields.map(row=>html`<tr key=${row.field}><td>${prettyKey(row.field)}</td><td>${supplierReviewValue(row.source)}</td><td>${supplierReviewValue(row.before)}</td><td>${supplierReviewValue(result.proposed[row.field])}</td></tr>`)}
      </tbody></table></div>`:null}
      ${error?html`<div role="alert" className="notice warn">${error}</div>`:null}
      ${state==="Review"?html`<label><input type="checkbox" disabled=${running} checked=${approved.includes(record.id)} onChange=${event=>setApproved(old=>event.target.checked?[...old,record.id]:old.filter(id=>id!==record.id))}/> Approve these translated fields</label>`:null}
    </div>`)}
    ${results.length?html`<button type="button" className="btn primary" disabled=${running||!approved.length} onClick=${apply}>Save approved translations</button>`:null}
  </details>`;
}
function BulkCatalogClassification({boot}){
  const [term,setTerm]=useState("");
  const [tier,setTier]=useState("SELECT");
  const [selected,setSelected]=useState([]);
  const [results,setResults]=useState([]);
  const [approved,setApproved]=useState([]);
  const [running,setRunning]=useState(false);
  const [refreshError,setRefreshError]=useState("");
  const pending=useRef(false);
  const eligible=new Set((boot.catalog||[]).filter(c=>c.active===true&&c.catalogType==="SKANDI_COLLECTION").map(c=>c.targetEntityId));
  const visible=(boot.records||[]).filter(row=>eligible.has(row.id)&&row.status!=="ARCHIVED"&&
    ["HOTEL","FLIGHT","TRANSFER","GUIDED_TOUR","ACTIVITY","PARTNER_TICKET","CAR_RENTAL","PACKAGE","ANCILLARY"].includes(row.entityType)&&
    [row.name,row.code,LABEL[row.entityType]].join(" ").toLowerCase().includes(term.trim().toLowerCase())).slice(0,40);
  function invalidate(){setResults([]);setApproved([]);setRefreshError("")}
  async function preview(){
    if(pending.current||!selected.length)return;
    pending.current=true;setRunning(true);invalidate();
    const rows=[];
    try{
      for(const record of selected){
        try{
          const result=await request("INVENTORY_V9_CATALOG_BATCH_PREVIEW",{id:record.id,entityType:record.entityType,tier});
          if(result?.ok!==true||typeof result.changed!=="boolean"||!result.revision)throw Error("Could not prepare classification.");
          rows.push({record,result,state:result.changed?"Review":"Already aligned"});
        }catch(error){rows.push({record,state:"Preview failed",error:employeeErrorMessage(error.message)})}
        setResults([...rows]);
      }
    }finally{pending.current=false;setRunning(false)}
  }
  async function apply(){
    if(pending.current||!approved.length||!confirm("Apply the approved catalog classifications? This changes public collection placement, not publication or sales authorization."))return;
    pending.current=true;setRunning(true);setRefreshError("");
    const rows=[...results];
    try{
      for(const [i,row] of rows.entries()){
        if(row.state!=="Review"||!approved.includes(row.record.id))continue;
        try{
          const result=await request("INVENTORY_V9_CATALOG_BATCH_APPLY",{id:row.record.id,entityType:row.record.entityType,tier,revision:row.result.revision,approved:true});
          if(result?.ok!==true||result.changed!==true)throw Error("The save could not be confirmed.");
          rows[i]={...row,state:"Saved"};
        }catch(error){rows[i]={...row,state:"Not confirmed",error:employeeErrorMessage(error.message)+" — reopen preview before retrying."}}
        setResults([...rows]);
      }
      try{await request("INVENTORY_V9_REFRESH",{})}catch(_){setRefreshError("Refresh Inventory Control to load the latest catalog state. Review record history before retrying an uncertain save.")}
    }finally{pending.current=false;setRunning(false);setApproved([])}
  }
  return html`<details className="card panel"><summary><b>Bulk collection classification</b></summary>
    <p className="sub">Change existing active collection tiers only. Review the catalog tier, legacy compatibility value and automatically calculated search order. Publication, sales, supplier and media settings remain unchanged.</p>
    <div className="formgrid"><${Field} label="Find collection inventory" value=${term} onChange=${setTerm}/><${Field} label="New collection tier" type="select" value=${tier} options=${["SELECT","SIGNATURE","EXCELSIOR"]} disabled=${running} onChange=${value=>{setTier(value);invalidate()}}/></div>
    <div className="ic-child-options">${visible.map(record=>html`<label key=${record.id}><input type="checkbox" checked=${selected.some(row=>row.id===record.id)} disabled=${running||selected.length>=8&&!selected.some(row=>row.id===record.id)}
      onChange=${event=>{setSelected(old=>event.target.checked?[...old,record]:old.filter(row=>row.id!==record.id));invalidate()}}/> ${record.name} · ${record.code}</label>`)}</div>
    <div className="toolbar"><small>${selected.length} of 8 records selected</small><button type="button" className="btn small" disabled=${running||!selected.length} onClick=${preview}>Preview classification</button></div>
    ${running?html`<p role="status">Processing selected records…</p>`:null}
    ${results.map(({record,result,state,error})=>html`<div className="smartobject" key=${record.id}>
      <div className="paneltitle"><span>${record.name}</span><small>${state}</small></div>
      ${result?html`<div className="tablewrap"><table className="table"><thead><tr><th>Field</th><th>Current</th><th>Proposed</th></tr></thead><tbody>
        ${[["tier","Catalog tier"],["legacyTier","Compatibility tier"],["searchPriority","Automatic search order"]].map(([key,label])=>html`<tr key=${key}><td>${label}</td><td>${supplierReviewValue(result.before[key])}</td><td>${supplierReviewValue(result.after[key])}</td></tr>`)}
      </tbody></table></div>`:null}
      ${error?html`<div role="alert" className="notice warn">${error}</div>`:null}
      ${state==="Review"?html`<label><input type="checkbox" disabled=${running} checked=${approved.includes(record.id)} onChange=${event=>setApproved(old=>event.target.checked?[...old,record.id]:old.filter(id=>id!==record.id))}/> Approve classification for this record</label>`:null}
    </div>`)}
    ${refreshError?html`<p role="alert">${refreshError}</p>`:null}
    ${results.length?html`<button type="button" className="btn primary" disabled=${running||!approved.length} onClick=${apply}>Apply approved classifications</button>`:null}
  </details>`;
}
function Quality({report:q,loading,error,run,openRecord,boot,initialReview}){
  return html`<div className="grid">
    <div className="card panel"><div className="paneltitle"><span>Publishing & Quality Control</span><button className="btn" onClick=${run}>Run Again</button></div>
      ${loading?html`<p role="status">Checking inventory…</p>`:null}
      ${error?html`<div className="notice bad" role="alert">${error}</div>`:null}
      ${q?.revenueScope?html`<p className="sub">Saved dated inventory reviewed from ${q.revenueScope.from} (UTC): ${q.revenueScope.rows} rows; ${q.revenueScope.unmatchedRows} without a canonical product match. This is not a live supplier or checkout certification.</p>`:null}
      ${q?.aircraftSync?.missing?html`<p className="sub">${q.aircraftSync.missing} aircraft records need attention.</p>`:null}
    </div>
    ${boot.bulkTranslationReview===true?html`<${BulkInventoryTranslation} records=${boot.records} initialReview=${initialReview}/>`:null}
    ${boot.bulkCatalogClassification===true?html`<${BulkCatalogClassification} boot=${boot}/>`:null}
    ${q?html`${inventoryIssueGroups(q.issues).map(group=>html`<${QualityIssueGroup} key=${group.title} group=${group} openRecord=${openRecord}/>`)}
      ${q.languageReadiness?html`<details className="card panel ic-record-expand"><summary>Published language coverage</summary>
        <${LanguageReadinessSummary} report=${q.languageReadiness}/></details>`:null}`:null}
  </div>`
}


function Audit({setBusy,setToast}){
  const [rows,setRows]=useState([]);
  async function load(){try{setBusy("Loading audit…");const r=await request("INVENTORY_V9_GET_AUDIT",{limit:300});setRows(r.audit||[])}catch(e){setToast(e.message,true)}finally{setBusy("")}}
  useEffect(()=>{load()},[]);
  return html`<div className="card panel"><div className="paneltitle"><span>Inventory Audit</span><button className="btn" onClick=${load}>Refresh</button></div><div className="tablewrap"><table className="table"><thead><tr><th>Time</th><th>Event</th><th>Domain</th><th>Record</th><th>Message</th><th>Source / SK-ID</th></tr></thead><tbody>${rows.length?rows.map(r=>html`<tr><td>${text(r.timestamp).replace("T"," ").slice(0,19)}</td><td>${employeeAuditAction(r.eventType)}</td><td>${employeeAuditAction(r.domain)}</td><td>${r.entityId||r.productKey||"—"}</td><td>${employeeAuditMessage(r.message)}</td><td>${inventoryInputLabel(r)}</td></tr>`):html`<tr><td colSpan="6"><div className="empty">No audit events.</div></td></tr>`}</tbody></table></div></div>`
}



/* Property Director — original five-module reference layout, canonical V12 HOTEL record bundles. */
const BOARD_OPTIONS=[["RO","Room Only"],["SC","Self Catering"],["BB","Bed & Breakfast"],["HB","Half Board"],["HB+","Half Board Plus"],["FB","Full Board"],["FB+","Full Board Plus"],["AI","All Inclusive"],["UAI","Ultra All Inclusive"]];
function BoardPlanSelector({value,onChange}){
  const rows=Array.isArray(value)?value:null;
  if(value!=null&&value!==""&&!rows)return html`<${ListField} label="Board options — existing format" value=${value} onChange=${onChange}/>`;
  const selected=rows||[];
  const normalized=v=>typeof v==="string"?v.toUpperCase().replace(/[^A-Z0-9+]/g,""):"";
  const aliases={BB:["BEDANDBREAKFAST","BREAKFAST","BEDBREAKFAST"],HB:["HALFBOARD"],FB:["FULLBOARD"],AI:["ALLINCLUSIVE"],SC:["SELFCATERING"],RO:["ROOMONLY"],"HB+":["HALFBOARDPLUS"],"FB+":["FULLBOARDPLUS"],UAI:["ULTRAALLINCLUSIVE"]};
  const match=(v,code,label)=>[normalized(code),normalized(label),...(aliases[code]||[])].includes(normalized(v))&&!!normalized(v);
  const unknown=selected.filter(v=>!BOARD_OPTIONS.some(([code,label])=>match(v,code,label)));
  return html`<div className="field full"><label>Available board options</label><div className="toolbar" style=${{flexWrap:"wrap",gap:"12px"}}>${BOARD_OPTIONS.map(([code,label])=>html`<label><input type="checkbox" checked=${selected.some(v=>match(v,code,label))} onChange=${e=>onChange(e.target.checked?[...selected,label]:selected.filter(v=>!match(v,code,label)))}/> ${label}</label>`)}</div>${unknown.length?html`<small>Existing non-standard or supplier-specific board information is preserved.</small><${SmartValueEditor} label="Other board plans" value=${unknown} path="boardOptions" onChange=${v=>onChange([...selected.filter(item=>!unknown.includes(item)),...(Array.isArray(v)?v:[])])}/>`:null}</div>`;
}

function PDField({label,value,onChange,type="text",options=[],disabled=false,help="",placeholder="",full=false,max}){
  const bounds={"Latitude":[-90,90],"Longitude":[-180,180],"Star Rating":[0,5],"Guest Rating":[0,10],
    "Review Count":[0,undefined,1],"Distance to Airport (km)":[0],"Minimum check-in age":[0,120,1]}[label]||[];
  const parsed=parseStructuredInput(value);
  if(parsed&&typeof parsed==="object"&&!disabled)return html`<${SmartValueEditor} label=${label} path=${label} value=${parsed} onChange=${onChange||(()=>{})} full=${full}/>`;
  if(parsed&&typeof parsed==="object"&&disabled){const flatten=v=>Array.isArray(v)?v.map(flatten).filter(Boolean).join(" · "):v&&typeof v==="object"?Object.values(v).map(flatten).filter(Boolean).join(" · "):String(v??"");value=flatten(parsed)}
  return html`<${Field} label=${label} value=${value??""} onChange=${onChange||(()=>{})} min=${bounds[0]} max=${max??bounds[1]} step=${bounds[2]} type=${type} options=${options} disabled=${disabled} help=${help} placeholder=${placeholder} full=${full}/>`;
}
function roomWindow(room){
  if(typeof room.window==="boolean")return room.window;
  return /\b(no window|windowless)\b/i.test(String(room.roomType||""))?false:null;
}
function hotelTierForDisplay(detailsTier,catalogTier){
  const value=text(catalogTier||detailsTier).trim().toUpperCase();
  return value==="SIGNATURE COLLECTION"?"SIGNATURE":value;
}
function PDSection({children,title,actions=null,first=false}){
  return html`<div className=${first?"sectiontitle":"sectiontitle pd-module-title"}>${title}${actions?html`<span>${actions}</span>`:null}</div>${children}`;
}
/* Property Director map: presentation-only; coordinates persist through the existing hotel bundle save. */
let propertyMapModulePromise = null;
function loadPropertyMapModule(){
  if(!propertyMapModulePromise){
    propertyMapModulePromise=(async()=>{
      const cssUrl="https://unpkg.com/maplibre-gl@6.15.0/dist/maplibre-gl.css";
      if(!document.querySelector('link[data-skandi-property-map-css]')){
        const sheet=document.createElement("link");
        sheet.rel="stylesheet";
        sheet.href=cssUrl;
        sheet.setAttribute("data-skandi-property-map-css","");
        document.head.appendChild(sheet);
      }
      return import("https://unpkg.com/maplibre-gl@6.15.0/dist/maplibre-gl.mjs");
    })().catch(error=>{propertyMapModulePromise=null;throw error});
  }
  return propertyMapModulePromise;
}
function propertyMapCoordinates(latitude,longitude){
  if(latitude==null||longitude==null||String(latitude).trim()===""||String(longitude).trim()==="")return null;
  const lat=Number(latitude),lng=Number(longitude);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90||lng < -180||lng > 180)return null;
  return {lat,lng};
}
function PDPropertyMap({latitude,longitude,onCoordinates}){
  const containerRef=useRef(null);
  const mapRef=useRef(null);
  const markerRef=useRef(null);
  const createMarkerRef=useRef(null);
  const latestCoordinatesRef=useRef({latitude,longitude});
  const onCoordinatesRef=useRef(onCoordinates);
  const [loadingState,setLoadingState]=useState("loading");
  latestCoordinatesRef.current={latitude,longitude};
  onCoordinatesRef.current=onCoordinates;
  useEffect(()=>{
    let active=true;
    loadPropertyMapModule().then(lib=>{
      const host=containerRef.current;
      if(!active||!host)return;
      const initial=propertyMapCoordinates(latestCoordinatesRef.current.latitude,latestCoordinatesRef.current.longitude);
      const map=new lib.Map({
        container:host,
        style:"https://tiles.openfreemap.org/styles/liberty",
        center:initial?[initial.lng,initial.lat]:[0,20],
        zoom:initial?13:1.6,
        attributionControl:true
      });
      mapRef.current=map;
      map.addControl(new lib.NavigationControl({showCompass:false}),"top-right");
      const setMarker=point=>{
        if(!markerRef.current){
          markerRef.current=new lib.Marker({color:"#005EB8",draggable:true})
            .setLngLat([point.lng,point.lat]).addTo(map);
          markerRef.current.on("dragend",()=>{
            const p=markerRef.current?.getLngLat();
            if(p)onCoordinatesRef.current(Number(p.lat.toFixed(6)),Number(p.lng.toFixed(6)));
          });
        }else markerRef.current.setLngLat([point.lng,point.lat]);
      };
      createMarkerRef.current=setMarker;
      if(initial)setMarker(initial);
      map.on("click",event=>{
        const point=event.lngLat;
        if(!point)return;
        setMarker(point);
        onCoordinatesRef.current(Number(point.lat.toFixed(6)),Number(point.lng.toFixed(6)));
      });
      map.on("load",()=>{if(active){map.resize();setLoadingState("ready")}});
      map.on("error",event=>{
        console.warn("[SKANDI Property Map] Map rendering issue",event?.error||event);
        if(active&&!map.isStyleLoaded())setLoadingState("unavailable");
      });
      requestAnimationFrame(()=>{if(active)map.resize()});
    }).catch(error=>{
      console.warn("[SKANDI Property Map] Map unavailable",error);
      if(active)setLoadingState("unavailable");
    });
    return()=>{
      active=false;
      createMarkerRef.current=null;
      markerRef.current=null;
      if(mapRef.current){mapRef.current.remove();mapRef.current=null;}
    };
  },[]);
  useEffect(()=>{
    const map=mapRef.current;
    if(!map||!createMarkerRef.current)return;
    const point=propertyMapCoordinates(latitude,longitude);
    if(point){
      createMarkerRef.current(point);
      map.easeTo({center:[point.lng,point.lat],zoom:Math.max(map.getZoom(),11),duration:250});
    }else if(markerRef.current){
      markerRef.current.remove();
      markerRef.current=null;
    }
  },[latitude,longitude]);
  return html`<div>
    <div className="pd-map" aria-label="Property location map">
      <div ref=${containerRef} style=${{position:"absolute",inset:"0",width:"100%",height:"100%"}}></div>
      ${loadingState!=="ready"?html`<div className="pd-map-empty" style=${{position:"relative",pointerEvents:"none",background:"#E1E6EB",padding:"10px"}}>${loadingState==="unavailable"?"Map unavailable. Enter coordinates above.":"Loading property map…"}</div>`:null}
    </div>
    <div className="pd-muted" style=${{marginTop:"4px"}}>Select a location or drag the pin to set coordinates.</div>
  </div>`;
}
// Readiness helpers use the existing physical/selling/channel/rate structure.
// Unknown occupancy is not an approval, and a mapped room is not a live quote.
function occupancyResult(room,party){
  const people=["adults","children","infants"], equipment=["extraBeds","cots"];
  const counts={extraBeds:0,cots:0,...party};
  const keys=[...people,...equipment];
  const present=v=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
  if(keys.some(key=>!present(counts[key]))||counts.adults<1)return {state:"UNKNOWN",reason:"Enter valid guest and equipment counts"};
  if(counts.extraBeds>counts.adults+counts.children||counts.cots>counts.infants)return {state:"NO",reason:"Equipment exceeds the number of eligible guests"};
  if((present(room.maxGuests)&&people.reduce((sum,key)=>sum+counts[key],0)>room.maxGuests)||keys.some(key=>present(room[key])&&counts[key]>room[key]))return {state:"NO",reason:"Exceeds recorded room or equipment limits"};
  if(equipment.some(key=>counts[key]>0&&!present(room[key])))return {state:"UNKNOWN",reason:"One or more equipment limits are unknown"};
  const combos=Array.isArray(room.occupancyCombinations)?room.occupancyCombinations:[];
  if(combos.length){
    const matching=combos.filter(row=>people.every(key=>row[key]===counts[key]));
    if(matching.some(row=>equipment.every(key=>row[key]===counts[key])))return {state:"YES",reason:"Explicit recorded combination"};
    if(matching.some(row=>equipment.some(key=>row[key]==null)))return counts.extraBeds||counts.cots
      ? {state:"UNKNOWN",reason:"Equipment was not recorded for this combination"}
      : {state:"YES",reason:"Explicit recorded passenger combination"};
    return {state:"NO",reason:"Not an approved recorded combination"};
  }
  if(!present(room.maxGuests)||people.some(key=>counts[key]>0&&!present(room[key])))return {state:"UNKNOWN",reason:"One or more occupancy limits are unknown"};
  return {state:"REVIEW",reason:"Within maxima; exact combination not verified"};
}
function HotelOccupancySimulator({rooms}){
  const [party,setParty]=useState({adults:2,children:0,infants:0,extraBeds:0,cots:0});
  return html`<section className="smartgroup full"><div className="paneltitle">Occupancy simulator</div><small>Checks recorded guest, extra-bed and cot limits. A supplier offer is still required.</small>
    <div className="formgrid three">${Object.keys(party).map(k=>html`<${Field} key=${k} label=${prettyKey(k)} type="number" min=${k==="adults"?1:0} step=${1} value=${party[k]} onChange=${v=>setParty(old=>({...old,[k]:v}))}/>`)}</div>
    <div className="tablewrap"><table className="table"><thead><tr><th>Room</th><th>Assessment</th><th>Reason</th></tr></thead><tbody>${rooms.map(room=>{const r=occupancyResult(room,party);return html`<tr key=${room.id||room.code}><td>${room.name||room.code||"Unnamed room"}</td><td>${r.state}</td><td>${r.reason}</td></tr>`})}</tbody></table></div>
  </section>`;
}
function hotelDistributionReadiness(details={},commercial={},today=new Date().toISOString().slice(0,10)){
  const arr=v=>Array.isArray(v)?v:[],present=v=>typeof v==="string"&&!!v.trim();
  const rooms=arr(details.rooms),channels=arr(details.channels),maps=arr(details.mappings),plans=arr(commercial.hotelRatePlans);
  const local=details.hotelInventoryMode==="CONTRACTED_ALLOTMENT",provider=details.hotelInventoryMode==="PROVIDER"||(!local&&details.hotelInventoryMode!=="REQUEST_ONLY")||channels.some(c=>c.active!==false);
  const findOne=(rows,test)=>{const hits=rows.filter(test);return hits.length===1?hits[0]:null};
  return arr(details.sellingRooms).map(sell=>{
    const id=sellingRoomKey(sell),room=findOne(rooms,r=>present(sell.physId)&&[r.id,r.code].includes(sell.physId));
    const reasons=[];
    if(sell.active===false)reasons.push("Selling configuration inactive");
    if(!room)reasons.push("Physical room missing or ambiguous");
    else if(!Number.isSafeInteger(room.maxGuests)||room.maxGuests<1)reasons.push("Maximum occupancy not confirmed");
    const linked=channels.filter(c=>c.active!==false&&present(c.propId)&&present(c.id)).filter(c=>{
      const m=findOne(maps,m=>m.roomId===id&&m.channelId===c.id);
      return m&&present(m.roomCode)&&present(m.rateCode);
    });
    if(provider&&!linked.length)reasons.push("No complete active channel mapping");
    const rates=plans.filter(p=>p.active===true&&p.sellingRoomId===id&&linked.some(c=>c.id===p.channelId)&&p.board&&p.board!=="UNKNOWN"&&p.flexibility&&p.flexibility!=="UNKNOWN"&&(!p.validFrom||p.validFrom<=today)&&(!p.validTo||p.validTo>=today));
    if(provider&&!rates.length)reasons.push("No mapped active rate plan with board and terms");
    const localRates=local?plans.filter(p=>p.rateAuthority==="LOCAL_CONTRACT"&&p.active===true&&p.sellingRoomId===id&&(!p.validFrom||p.validFrom<=today)&&(!p.validTo||p.validTo>=today)&&p.board&&p.board!=="UNKNOWN"&&p.flexibility&&p.flexibility!=="UNKNOWN"&&arr(commercial.ruleDraft?.prices).some(price=>price.code===p.priceRuleCode&&["PER_NIGHT","PER_ROOM"].includes(price.basis)&&typeof price.sellingPrice==="number"&&Number.isFinite(price.sellingPrice)&&price.sellingPrice>=0)):[];
    if(local&&!commercial.hotelAllotmentContractReference)reasons.push("Approved allotment contract reference missing");
    if(local&&!localRates.length)reasons.push("No current local room/night price proposal and rate terms");
    return {name:sell.name||id||"Unnamed configuration",room:room?.name||room?.code||"—",channels:linked.map(c=>c.provider),plans:[...rates.map(p=>p.code),...localRates.map(p=>p.code+" (local planning)")],reasons};
  });
}
function HotelDistributionInspector({record}){
  const rows=hotelDistributionReadiness(record.details,record.commercial);
  return html`<div className="smartgroup full"><div className="paneltitle">Distribution readiness</div><small>Configuration check only. Validity dates, occupancy, actual supplier prices and live availability must still be checked on the selected stay.</small>
  ${rows.length?html`<div className="tablewrap"><table className="table"><thead><tr><th>Selling configuration</th><th>Physical room</th><th>Mapped channels / rate plans</th><th>Review</th></tr></thead><tbody>${rows.map(r=>html`<tr><td>${r.name}</td><td>${r.room}</td><td>${[...r.channels,...r.plans].join(" · ")||"—"}</td><td>${r.reasons.join("; ")||(record.details?.hotelInventoryMode==="CONTRACTED_ALLOTMENT"?"Configured — local planning, not released":record.details?.hotelInventoryMode==="REQUEST_ONLY"?"Request only — confirm with supplier":"Configured — live offer required")}</td></tr>`)}</tbody></table></div>`:html`<small>No selling configurations yet.</small>`}</div>`;
}
function NuiteeUsage(){
  const [data,setData]=useState(null), [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(""), [limit,setLimit]=useState(null);
  const [unit,setUnit]=useState(null), [budget,setBudget]=useState(null);
  const pending=useRef(false);
  const usage=data?.usage, calls=usage?.calls||{};
  const usd=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:6});
  async function read(save=false){
    if(pending.current)return;
    const settings={};
    if(save){
      if(!data?.canEdit)return;
      if(!Number.isInteger(limit)||limit<0||limit>1000000)return setMessage("Enter a whole number from 0 to 1,000,000.");
      const unitMicros=unit==null?null:Math.round(unit*1e6);
      const budgetCents=budget==null?null:Math.round(budget*100);
      if((unit==null)!==(budget==null) || (unit!=null && (unitMicros<1 || unitMicros>1e8 ||
         budgetCents<0 || budgetCents>1e8 || unitMicros/1e6!==unit || budgetCents/100!==budget)))
        return setMessage("Enter both USD fields or clear both. Use up to six decimals per search and two for the monthly budget.");
      Object.assign(settings,{save:true,mode:usage.mode,revision:usage.revision,limit,unitMicros,budgetCents});
    }
    pending.current=true;setBusy(true);setMessage("");
    try{
      const res=await request("INVENTORY_V9_NUITEE_USAGE",settings);
      if(!res?.ok||!res.usage)throw Error("Missing usage");
      const value=res.usage;
      setData(res);setLimit(value.limit);
      setUnit(value.unitMicros==null?null:value.unitMicros/1e6);
      setBudget(value.budgetCents==null?null:value.budgetCents/100);
      if(save)setMessage("Monthly limits saved for "+value.mode+".");
    }catch(_){
      setMessage(save?"Could not confirm the change. Refresh usage and check the current limits before retrying.":"Usage unavailable. Check the hotel connection and usage database.");
    }finally{pending.current=false;setBusy(false)}
  }
  return html`<section className="smartgroup full">
    <div className="paneltitle"><span>Nuitée · SKANDI usage</span>
      <button className="btn small" type="button" disabled=${busy} onClick=${()=>read()}>${busy?"Checking…":usage?"Refresh usage":"Check usage"}</button></div>
    <p className="sub">One shared monthly search limit for the website and staff. Resets on the first day of the month at 00:00 UTC.</p>
    ${usage?html`<div>
      <strong>${usage.mode.toUpperCase()} · ${usage.month.slice(0,7)} · ${usage.searches.toLocaleString()} of ${usage.limit.toLocaleString()} searches · ${usage.remaining.toLocaleString()} available</strong>
      ${usage.remaining===0?html`<p className="notice" role="status">New searches and hotel imports have stopped. Existing reservations and checkout checks remain available.</p>`
        :usage.searches>=usage.effectiveLimit*0.8?html`<p className="notice">At least 80% of this month’s allowance has been used.</p>`:null}
      <p className="sub">Home batches ${calls.home||0} · Hotel searches and imports ${calls.search||0} · Room checks ${calls.rooms||0} · Cache hits ${usage.cacheHits} · Blocked ${usage.blocked}</p>
      <p className="sub">Prebooks ${calls.prebook||0} · Final checks ${calls.verify||0} · Bookings ${calls.book||0} (${usage.confirmed} confirmed) · Retrieves ${calls.retrieve||0} · Cancellations ${calls.cancel||0} · Failures ${usage.failures}</p>
      <p>${usage.estimatedMicros==null?"USD budget off. The search limit still applies.":"Estimated search spend "+usd(usage.estimatedMicros/1e6)+" of "+usd(usage.budgetCents/100)+"."}</p>
      ${data.canEdit?html`<div><div className="formgrid two">
        <${Field} full label="Monthly searches across all hotels" type="number" min=${0} max=${1000000} step=${1} value=${limit} onChange=${setLimit} disabled=${busy} help="Zero stops new searches. Changes take effect immediately and keep this month’s count."/>
        <${Field} label="Estimated USD per search" type="number" min=${0.000001} max=${100} step=${0.000001} value=${unit} onChange=${setUnit} disabled=${busy}/>
        <${Field} label="Monthly search budget (USD)" type="number" min=${0} max=${1000000} step=${0.01} value=${budget} onChange=${setBudget} disabled=${busy}/>
      </div><p className="sub">Use your agreed upper cost per search or leave both USD fields empty. Estimates cover requests from this integration and can differ from your supplier invoice.</p>
      <button className="btn small primary" type="button" disabled=${busy} onClick=${()=>read(true)}>Save ${usage.mode} limits</button></div>`:null}
    </div>`:null}
    ${message?html`<p className="notice" role="status">${message}</p>`:null}
  </section>`;
}

function HotelSupplierAvailability({saved}){
  const record=saved?.record||{};
  const channels=(Array.isArray(record.details?.channels)?record.details.channels:[]).filter(c=>c&&c.active!==false&&((c.provider==="NUITEE"&&/^lp[a-z0-9]{1,64}$/.test(c.propId||""))||(c.provider==="DUFFEL"&&/^acc_[A-Za-z0-9_]+$/.test(c.propId||""))));
  const [channelId,setChannelId]=useState(channels[0]?.id||"");
  const [checkInDate,setCheckIn]=useState("");
  const [checkOutDate,setCheckOut]=useState("");
  const [adults,setAdults]=useState(2);
  const [ages,setAges]=useState("");
  const [nationality,setNationality]=useState("US");
  const [result,setResult]=useState(null);
  const [rateId,setRateId]=useState("");
  const [quote,setQuote]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  function clear(){setResult(null);setRateId("");setQuote(null);setError("")}
  function criteria(){
    const childAges=ages.trim()?ages.split(",").map(s=>s.trim()):[];
    if(childAges.some(s=>!/^\d{1,2}$/.test(s)||Number(s)>17))throw Error("Enter child ages from 0 to 17, separated by commas.");
    return {id:record.id,bundleRevision:saved.bundleRevision,channelId,checkInDate,checkOutDate,guestNationality:nationality,adults:Number(adults),childAges:childAges.map(Number)};
  }
  async function search(){
    if(pending.current)return;
    pending.current=true;setBusy(true);clear();
    try{
      const response=await request("INVENTORY_V9_HOTEL_SUPPLIER_RATES",criteria());
      if(response?.ok!==true||!Array.isArray(response.rates))throw Error("Supplier availability could not be confirmed.");
      setResult(response);
    }catch(e){setError(employeeErrorMessage(e.message))}finally{pending.current=false;setBusy(false)}
  }
  async function verify(){
    if(pending.current||!result?.searchResultId||!rateId)return;
    pending.current=true;setBusy(true);setQuote(null);setError("");
    try{
      const response=await request("INVENTORY_V9_HOTEL_SUPPLIER_QUOTE",{...criteria(),searchResultId:result.searchResultId,rateId,nuiteeToken:result.rates.find(r=>r.rateId===rateId)?.nuiteeToken});
      if(response?.ok!==true||response.state!=="QUOTE_RETURNED"||!response.quote)throw Error("Supplier quote could not be confirmed.");
      setQuote(response);
    }catch(e){setError(employeeErrorMessage(e.message))}finally{pending.current=false;setBusy(false)}
  }
  if(!record.id||!saved.bundleRevision)return null;
  const rateLabel=r=>[r.roomName,r.boardType,r.rateCode,r.totalAmount==null?"Price not confirmed":r.totalCurrency+" "+r.totalAmount].filter(Boolean).join(" · ");
  return html`<section className="smartgroup full"><div className="paneltitle">Supplier availability & quote review</div>
    <p className="sub">Uses the saved property channel and one room for the selected guest ages and dates. Supplier rates are not proof of local room mappings or sales authorization. No booking or payment is created.</p>
    ${!channels.length?html`<p className="notice">Save an active supported supplier channel before checking rates.</p>`:html`
      <div className="formgrid two">
        ${channels.find(c=>c.id===channelId)?.provider==="NUITEE"?html`<${Field} label="Lead guest nationality (two-letter country code)" value=${nationality} disabled=${busy} onChange=${v=>{setNationality(v.toUpperCase().slice(0,2));clear()}}/>`:null}
        <${Field} label="Saved property channel" type="select" options=${channels.map(c=>({value:c.id,label:channelDisplayLabel(c.provider,{})+" · "+c.propId}))} value=${channelId} disabled=${busy} onChange=${v=>{setChannelId(v);clear()}}/>
        <${Field} label="Adults" type="number" min=${1} max=${18} step=${1} value=${adults} disabled=${busy} onChange=${v=>{setAdults(v);clear()}}/>
        <${Field} label="Check-in" type="date" value=${checkInDate} disabled=${busy} onChange=${v=>{setCheckIn(v);clear()}}/>
        <${Field} label="Check-out" type="date" value=${checkOutDate} disabled=${busy} onChange=${v=>{setCheckOut(v);clear()}}/>
        <${Field} label="Child ages (including infants, comma separated)" value=${ages} disabled=${busy} onChange=${v=>{setAges(v);clear()}} full=${true}/>
      </div>
      <button type="button" className="btn small" disabled=${busy||!channelId||!checkInDate||!checkOutDate} onClick=${search}>Check supplier availability</button>
    `}
    ${busy?html`<p role="status">Checking supplier…</p>`:null}
    ${error?html`<p role="alert" className="notice warn">${error}</p>`:null}
    ${result?html`<p className="sub">Checked: ${result.checkedAt} · ${result.rates.length} returned rates${result.truncated?" (first 100)":""}</p>`:null}
    ${result?.rates?.length?html`
      <${Field} label="Select returned supplier rate" type="select" options=${[{value:"",label:"Choose a rate"},...result.rates.map(r=>({value:r.rateId,label:rateLabel(r)}))]} value=${rateId} disabled=${busy} onChange=${v=>{setRateId(v);setQuote(null);setError("")}}/>
      <button type="button" className="btn small" disabled=${busy||!rateId} onClick=${verify}>Request current quote</button>
    `:result?html`<p className="notice">No rates were returned for these dates and guests.</p>`:null}
    ${quote?html`<div className="smartobject"><b>Supplier quote returned</b><p>${quote.quote.roomName} · ${quote.quote.totalCurrency} ${quote.quote.totalAmount}</p>
      <p>Board: ${quote.quote.boardType||"Not supplied"} · Rate code: ${quote.quote.rateCode||"Not supplied"}</p>
      <p>Expires: ${quote.quote.expiresAt||"Not supplied"} · Checked: ${quote.checkedAt}</p>
      <p>Due at property: ${quote.quote.dueAtAccommodationAmount==null?"Not supplied":(quote.quote.dueAtAccommodationCurrency||"")+" "+quote.quote.dueAtAccommodationAmount}</p>
      <details><summary>Supplier cancellation timeline</summary><p>${supplierReviewValue(quote.quote.cancellationTimeline)}</p></details>
      <small>Mapping and release remain unverified. This result does not modify the record or guarantee future availability.</small></div>`:null}
  </section>`;
}
function nextHotelRateCode(plans,sellingRoom){
  const base=text(sellingRoom.code||sellingRoom.name).toUpperCase().replace(/[^A-Z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,64)||"ROOM";
  const used=new Set(plans.map(plan=>text(plan.code).toUpperCase()));
  let sequence=1;
  while(used.has(`${base}-R${sequence}`))sequence+=1;
  return `${base}-R${sequence}`;
}
function HotelRatePriceEditor({record,plan,update,change}){
 const rules=record.commercial?.ruleDraft||{},prices=Array.isArray(rules.prices)?rules.prices:[];
 const price=prices.find(row=>row.code===plan.priceRuleCode);
 function add(){let code=(plan.code||"ROOM-RATE").slice(0,65)+"-P",n=2;while(prices.some(row=>row.code===code))code=(plan.code||"ROOM-RATE").slice(0,60)+"-P"+n++;update("commercial.ruleDraft.prices",[...prices,{code,market:"ALL",passenger:"ALL",basis:"PER_NIGHT",currency:record.commercial?.currency||record.details?.currency||"",supplierCost:null,sellingPrice:null,validFrom:plan.validFrom||"",validTo:plan.validTo||""}]);change({priceRuleCode:code});}
 const write=(key,value)=>update("commercial.ruleDraft.prices",prices.map(row=>row===price?{...row,[key]:value}:row));
 const valid=typeof price?.sellingPrice==="number"&&Number.isFinite(price.sellingPrice)&&typeof price?.supplierCost==="number"&&Number.isFinite(price.supplierCost);
 const profit=valid?price.sellingPrice-price.supplierCost:null;
 return html`<div className="smartgroup full"><div className="paneltitle"><span>Local room price proposal</span>${!price?html`<button type="button" className="btn small" onClick=${add}>Create linked price proposal</button>`:null}</div><small>Edits the shared commercial proposal, not a live quote. Changes apply to every rate using this proposal.</small>${price?html`<div className="formgrid three"><${Field} label="Currency" type="select" options=${ENUM.currency} value=${price.currency||""} onChange=${v=>write("currency",v)}/><${Field} label="Price basis" type="select" options=${optionList(["PER_NIGHT","PER_ROOM"],price.basis)} value=${price.basis||""} onChange=${v=>write("basis",v)}/><${Field} label="Market" type="select" options=${optionList(["ALL",...INVENTORY_MARKETS.map(m=>m.code)],price.market)} value=${price.market||""} onChange=${v=>write("market",v)}/><${Field} label="Price valid from" type="date" value=${price.validFrom||""} onChange=${v=>write("validFrom",v)}/><${Field} label="Price valid to" type="date" value=${price.validTo||""} onChange=${v=>write("validTo",v)}/><${Field} label="Supplier cost" type="number" min=${0} value=${price.supplierCost??""} onChange=${v=>write("supplierCost",v)}/><${Field} label="Selling price" type="number" min=${0} value=${price.sellingPrice??""} onChange=${v=>write("sellingPrice",v)}/><${Field} label="Gross profit before adjustments" value=${profit===null?"Not recorded":profit.toFixed(2)+" "+(price.currency||"")} disabled=${true}/><${Field} label="Markup / margin" value=${profit===null?"Not recorded":(price.supplierCost>0?(profit/price.supplierCost*100).toFixed(1)+"%":"—")+" / "+(price.sellingPrice>0?(profit/price.sellingPrice*100).toFixed(1)+"%":"—")} disabled=${true}/></div>`:null}</div>`;
}
function HotelRatePlansEditor({record,update,sellingRoom}){
  const details=record.details||{};
  const plans=Array.isArray(record.commercial?.hotelRatePlans)?record.commercial.hotelRatePlans:[];
  const sells=Array.isArray(details.sellingRooms)?details.sellingRooms:[];
  const channels=Array.isArray(details.channels)?details.channels:[];
  const mappings=Array.isArray(details.mappings)?details.mappings:[];
  const prices=Array.isArray(record.commercial?.ruleDraft?.prices)?record.commercial.ruleDraft.prices:[];
  const roomId=sellingRoom&&sellingRoomKey(sellingRoom);
  const entries=plans.map((plan,index)=>({plan,index})).filter(({plan})=>sellingRoom
    ?plan.sellingRoomId===roomId:!sells.some(room=>sellingRoomKey(room)===plan.sellingRoomId));
  const save=rows=>update("commercial.hotelRatePlans",rows);
  const change=(index,patch)=>save(plans.map((plan,i)=>i===index?{...plan,...patch}:plan));
  const add=()=>save([...plans,{code:nextHotelRateCode(plans,sellingRoom),name:"",sellingRoomId:roomId,channelId:"",
    board:"UNKNOWN",flexibility:"UNKNOWN",validFrom:"",validTo:"",minStay:null,maxStay:null,priceRuleCode:"",rateAuthority:"LOCAL_CONTRACT",active:false}]);
  if(!sellingRoom&&!entries.length)return null;
  const boards=Array.isArray(details.boardOptions)?details.boardOptions:[];
  const offered=BOARD_OPTIONS.filter(([code])=>boards.includes(code));
  const boardOptions=[...(offered.length?offered:BOARD_OPTIONS).map(([value,label])=>({value,label})),{value:"UNKNOWN",label:"Unknown"},{value:"OTHER",label:"Other"}];
  return html`<div className="smartgroup full ic-record-relationships">
    <div className="paneltitle"><span>${sellingRoom?"Rate plans":"Rate plans needing a selling configuration"}</span>
      ${roomId?html`<button type="button" className="btn small" onClick=${add}>Add rate plan</button>`:null}</div>
    ${entries.map(({plan,index})=>{
      const rateAuthority=plan.rateAuthority||(plan.channelId?"PROVIDER":"LOCAL_CONTRACT");
      const channelOptions=channels.filter(channel=>channel.id&&channel.active!==false&&mappings.some(row=>
        row.roomId===plan.sellingRoomId&&row.channelId===channel.id&&text(row.roomCode).trim()&&text(row.rateCode).trim()))
        .map(channel=>({value:channel.id,label:channelDisplayLabel(channel.provider)}));
      return html`<details key=${index} className="ic-record-expand" open=${entries.length===1||!plan.name}>
        <summary>${plan.name||plan.code||"New rate plan"}</summary>
        <div className="formgrid two">
          ${!sellingRoom?html`<${Field} label="Selling configuration" type="select" options=${roomLinkOptions(sells,plan.sellingRoomId)}
            value=${plan.sellingRoomId||""} onChange=${value=>change(index,{sellingRoomId:value,channelId:""})}/>`:null}
          <${Field} label="Rate plan name" value=${plan.name||""} onChange=${value=>change(index,{name:value})}/>
          <${Field} label="Rate code" value=${plan.code||""} disabled=${!!plan.code} onChange=${value=>change(index,{code:value.toUpperCase()})} help="Generated identifier; preserve it when editing the rate."/><${Field} label="Rate authority" type="select" options=${[{value:"LOCAL_CONTRACT",label:"Contracted local rate proposal"},{value:"PROVIDER",label:"Provider-managed rate"}]} value=${rateAuthority} onChange=${value=>change(index,{rateAuthority:value,...(value==="LOCAL_CONTRACT"?{channelId:""}:{})})}/>
          <${Field} label="Board" type="select" options=${optionList(boardOptions,plan.board)} value=${plan.board||"UNKNOWN"} onChange=${value=>change(index,{board:value})}/>
          <${Field} label="Rate flexibility" type="select" options=${optionList(["REFUNDABLE","NON_REFUNDABLE","CONDITIONAL","SUPPLIER_TERMS","UNKNOWN"],plan.flexibility)}
            value=${plan.flexibility||"UNKNOWN"} onChange=${value=>change(index,{flexibility:value})}/>
          ${rateAuthority==="PROVIDER"?html`<${Field} label="Distribution channel" type="select" options=${optionList([{value:"",label:"Select mapped channel"},...channelOptions],plan.channelId)}
            value=${plan.channelId||""} onChange=${value=>change(index,{channelId:value})}
            help=${channelOptions.length?undefined:"Add room and rate codes to a channel mapping to connect this rate."}/>`:null}
          <${Field} label="Linked price proposal" type="select" options=${optionList([{value:"",label:"No local price proposal"},...prices.filter(row=>row.code&&(rateAuthority!=="LOCAL_CONTRACT"||["PER_ROOM","PER_NIGHT"].includes(row.basis)))
            .map(row=>({value:row.code,label:[row.code,row.currency,row.sellingPrice].filter(value=>value!==undefined&&value!=="").join(" · ")}))],plan.priceRuleCode)}
            value=${plan.priceRuleCode||""} onChange=${value=>change(index,{priceRuleCode:value})}/>
          <${Field} label="Valid from" type="date" value=${plan.validFrom||""} onChange=${value=>change(index,{validFrom:value})}/>
          <${Field} label="Valid to" type="date" value=${plan.validTo||""} onChange=${value=>change(index,{validTo:value})}/>
          <${Field} label="Minimum nights" type="number" min=${1} step=${1} value=${plan.minStay??""} onChange=${value=>change(index,{minStay:value})}/>
          <${Field} label="Maximum nights" type="number" min=${1} step=${1} value=${plan.maxStay??""} onChange=${value=>change(index,{maxStay:value})}/>
          <${Toggle} label="Active rate plan" value=${plan.active===true} onChange=${value=>change(index,{active:value})}/>
        </div>
        ${rateAuthority==="LOCAL_CONTRACT"?html`<${HotelRatePriceEditor} record=${record} plan=${plan} update=${update} change=${patch=>change(index,patch)}/>`:html`<small>Supplier quotes own the actual price, availability and binding terms. The local proposal is optional planning metadata.</small>`}
        <button type="button" className="btn small danger" onClick=${()=>save(plans.filter((row,i)=>i!==index))}>Remove rate plan</button>
      </details>`;
    })}
    ${!entries.length?html`<p className="sub">No rate plans for this selling configuration.</p>`:null}
  </div>`;
}
function RoomOccupancyEditor({room,onChange,onLimitChange}){
  const rows=Array.isArray(room.occupancyCombinations)?room.occupancyCombinations:[];
  return html`<div className="smartgroup full"><div className="paneltitle"><span>Permitted occupancy combinations</span><button type="button" className="btn small" onClick=${()=>onChange([...rows,{adults:1,children:0,infants:0,extraBeds:0,cots:0}])}>+ Add combination</button></div><small>Optional verified physical-room constraints. Extra beds and cots do not increase guest capacity.</small>
  <div className="formgrid two">${[["extraBeds","Maximum extra beds"],["cots","Maximum cots"]].map(([key,label])=>html`<${Field} key=${key} label=${label} type="number" min=${0} step=${1} value=${room[key]??""} onChange=${v=>onLimitChange(key,v)}/>`)}</div>
  ${rows.map((row,index)=>html`<div key=${index} className="formgrid four">${["adults","children","infants","extraBeds","cots"].map(key=>html`<${Field} key=${key} label=${prettyKey(key)} type="number" min=${key==="adults"?1:0} step=${1} value=${row[key]??""} onChange=${v=>onChange(rows.map((old,i)=>i===index?{...old,[key]:v}:old))}/>`)}<button type="button" className="btn small danger" onClick=${()=>onChange(rows.filter((_,i)=>i!==index))}>Remove</button></div>`)}
  </div>`;
}
function physicalRoomFor(rooms,reference){
  if(!reference)return null;
  const matches=rooms.filter(room=>[room.id,room.code].includes(reference));
  return matches.length===1?matches[0]:null;
}
function hotelProviderPropertyId(details,provider){
  if(provider==="NUITEE"&&/^lp[a-z0-9]{1,64}$/.test(text(details.providerAccommodationId)))return details.providerAccommodationId;
  if(provider==="AMADEUS"&&text(details.amadeusHotelId).trim())return text(details.amadeusHotelId).trim();
  if(text(details.providerAccommodationProvider).toUpperCase()===provider)return text(details.providerAccommodationId).trim();
  return "";
}
function HotelRoomMappings({record,sellingRoom,catalog,update}){
  const details=record.details||{};
  const roomId=sellingRoomKey(sellingRoom);
  const channels=Array.isArray(details.channels)?details.channels:[];
  const rows=Array.isArray(details.mappings)?details.mappings:[];
  const plans=Array.isArray(record.commercial?.hotelRatePlans)?record.commercial.hotelRatePlans:[];
  const mapped=rows.map((row,index)=>({row,index})).filter(({row})=>row.roomId===roomId);
  const choices=channels.filter(channel=>channel.id&&channel.active!==false&&!mapped.some(({row})=>row.channelId===channel.id));
  const write=next=>update("details.mappings",next);
  const change=(index,field,value)=>write(rows.map((row,i)=>i===index?{...row,[field]:value}:row));
  return html`<div className="smartgroup full">
    <div className="paneltitle"><span>Channel mappings</span></div>
    ${choices.length?html`<${Field} label="Add channel mapping" type="select" value="" options=${choices.map(channel=>({value:channel.id,label:channelDisplayLabel(channel.provider,catalog)}))}
      onChange=${channelId=>{if(channelId)write([...rows,{roomId,channelId,roomCode:"",rateCode:""}])}}/>`:null}
    ${mapped.length?mapped.map(({row,index})=>{
      const channel=channels.find(item=>item.id===row.channelId);
      const linked=plans.some(plan=>plan.sellingRoomId===roomId&&plan.channelId===row.channelId);
      return html`<div key=${index} className="smartobject">
        <div className="paneltitle"><strong>${channel?channelDisplayLabel(channel.provider,catalog):"Missing channel"}</strong>
          <button type="button" className="btn small danger" disabled=${linked} onClick=${()=>write(rows.filter((entry,i)=>i!==index))}>Remove mapping</button></div>
        <div className="formgrid two">
          ${!channel?html`<${Field} label="Relink channel" type="select" value="" options=${choices.map(item=>({value:item.id,label:channelDisplayLabel(item.provider,catalog)}))}
            onChange=${value=>{if(value)change(index,"channelId",value)}}/>`:null}
          <${Field} label="Supplier room code" value=${row.roomCode||""} onChange=${value=>change(index,"roomCode",value)}/>
          <${Field} label="Supplier rate code" value=${row.rateCode||""} onChange=${value=>change(index,"rateCode",value)}/>
        </div>
        ${linked?html`<small>Move the linked rate plan before removing this mapping.</small>`:null}
      </div>`;
    }):html`<p className="sub">${channels.length?"No channels mapped to this selling configuration.":"Add a property channel in Distribution to map this room."}</p>`}
  </div>`;
}
// A photo is a placement on the current hotel. The original stays in the Asset Library.
function roomMediaLink(row){
  return text(row.payload?.roomLink||row.payload?.room_link||row.roomLink||row.room_link).trim();
}
function roomPhotoCandidate(row){
  return row?.active!==false&&row?.mediaType==="IMAGE"&&!!row.url&&(!row.visibility||row.visibility==="PUBLIC")&&
    row.customerVisible!==false&&row.customer_visible!==false;
}
function roomMediaMatches(row,room,sells){
  const link=roomMediaLink(row);
  if(!link||!room||!roomPhotoCandidate(row))return false;
  if(row.payload?.physicalRoom===true)return Boolean(room.id)&&link===room.id;
  const key=v=>text(v).normalize("NFKC").trim().toLowerCase().replace(/[\s_-]+/g,"");
  const ids=[room.id,room.code].map(key).filter(Boolean);
  const aliases=sells.filter(s=>ids.includes(key(s.physId))).flatMap(s=>[s.id,s.code,s.name,s.key]);
  return [...ids,room.name,...aliases].some(v=>key(v)===key(link));
}
function roomMediaRows(rows,room,sells){
  const primary=row=>Number(row.isPrimary===true||row.is_primary===true||row.role==="PRIMARY");
  return rows.map((row,index)=>({row,index})).filter(({row})=>roomMediaMatches(row,room,sells))
    .sort(({row:a},{row:b})=>primary(b)-primary(a)||a.sortOrder-b.sortOrder);
}
function renameRoomWithPhotos(draft,index,code,makeId){
  const before=draft.record.details;
  const current=before.rooms[index];
  const details=renamePhysicalRoom(before,index,code,makeId);
  let media=draft.media;
  if(current.code&&current.code!==code&&Array.isArray(media)){
    const stable=details.rooms[index].id||makeId();
    media=media.map(item=>{
      const row=normalizeMedia(item);
      if(row.payload?.physicalRoom||roomMediaLink(row)!==current.code||!roomPhotoCandidate(row)||isReferenceMediaDefault(row))return item;
      if(before.rooms.some((other,n)=>n!==index&&(other.id===current.code||other.code===current.code)))return item;
      details.rooms[index].id=stable;
      const updated=withRoomLink(row,stable);
      updated.payload.physicalRoom=true;
      return updated;
    });
  }
  return {...draft,record:{...draft.record,details},media};
}
function roomOrderLocked(photos){
  return photos.some(({row})=>isReferenceMediaDefault(row)||row.isPrimary===true||row.is_primary===true||row.role==="PRIMARY");
}
// Use the existing order field consumed by both preview and the published hotel.
function applyPhotoSequence(media,indices){
  const positions=indices.map(n=>Number(media[n].sortOrder)||0).sort((a,b)=>a-b);
  let last=-1;
  indices.forEach((n,i)=>{
    last=Math.max(last+1,positions[i]);
    media[n]={...media[n],sortOrder:last};
  });
}
function updateRoomPhotos(draft,index,change,makeId){
  const details=draft.record.details,room=details.rooms[index];
  if(!room||draft.record.entityType!=="HOTEL")return draft;
  const sells=Array.isArray(details.sellingRooms)?details.sellingRooms:[];
  const media=(draft.media||[]).map(normalizeMedia);
  const current=roomMediaRows(media,room,sells);
  const order=current.map(item=>item.index);
  const id=room.id||makeId();
  if(details.rooms.some((other,i)=>i!==index&&other.id===id))return draft;
  const bind=row=>{const linked=withRoomLink(row,id);linked.payload.physicalRoom=true;return linked};
  const duplicate=row=>order.some(n=>media[n].url===row.url||row.assetId&&media[n].assetId===row.assetId);
  if(change.assets||change.existing){
    const start=order.length;
    for(const n of change.existing||[]){
      const row=media[n];
      if(!roomPhotoCandidate(row)||!["ROOM","GALLERY"].includes(row.role)||roomMediaLink(row)||isReferenceMediaDefault(row)||duplicate(row))continue;
      media[n]=bind(row);
      order.push(n);
    }
    for(const asset of change.assets||[]){
      if(!asset?.id||asset.assetType!=="IMAGE"||asset.visibility!=="PUBLIC"||!asset.publicUrl)continue;
      if(duplicate({url:asset.publicUrl,assetId:asset.id}))continue;
      const last=media.reduce((max,row)=>Math.max(max,Number(row.sortOrder)||0),0);
      const row=mediaWithLibraryAsset({sortOrder:last+10},"ROOM",asset);
      order.push(media.length);
      media.push(bind(row));
    }
    if(order.length===start)return draft;
  }else{
    const n=change.index,from=order.indexOf(n);
    if(from<0||isReferenceMediaDefault(media[n]))return draft;
    if(change.field==="altText"||change.field==="caption"){
      media[n]={...media[n],[change.field]:change.value};
      return {...draft,media};
    }
    if(change.detach){
      media[n]=withRoomLink(media[n],"");
      order.splice(from,1);
    }else if(Number.isInteger(change.to)&&change.to>=0&&change.to<order.length){
      if(roomOrderLocked(current))return draft;
      order.splice(change.to,0,order.splice(from,1)[0]);
      applyPhotoSequence(media,order);
    }else return draft;
  }
  const rooms=details.rooms.map((r,i)=>i===index&&!room.id&&order.some(n=>media[n].payload.physicalRoom===true)?{...r,id}:r);
  return {...draft,record:{...draft.record,details:{...details,rooms}},media};
}
function RoomGallery({record,media,room,index,sells,setDraft,makeId,setBusy,setToast}){
  const [library,setLibrary]=useState(false),[busy,setUploading]=useState(false);
  const [selected,setSelected]=useState([]),[report,setReport]=useState([]);
  const [missing,setMissing]=useState([]);
  function thumbnail(row){
    return missing.includes(row.url)?html`<span className="ic-image-unavailable">Preview unavailable</span>`:
      html`<img src=${row.url} alt=${row.altText||""} loading="lazy" onError=${()=>setMissing(old=>old.includes(row.url)?old:[...old,row.url])}/>`;
  }
  const photos=roomMediaRows(media,room,sells);
  const fixedOrder=roomOrderLocked(photos);
  const available=media.map((row,n)=>({row,n})).filter(({row})=>roomPhotoCandidate(row)&&
    !isReferenceMediaDefault(row)&&!roomMediaLink(row)&&["ROOM","GALLERY"].includes(row.role));
  const edit=change=>setDraft(old=>{
    const target=old.record.details.rooms[index];
    if(!target||target.id!==room.id||!room.id&&target.code!==room.code)return old;
    return updateRoomPhotos(old,index,change,makeId);
  });
  function attach(items){
    const seen=new Set(photos.flatMap(({row})=>[row.assetId,row.url]).filter(Boolean));
    const assets=items.filter(asset=>{
      if(!asset?.id||asset.assetType!=="IMAGE"||asset.visibility!=="PUBLIC"||!asset.publicUrl||
        seen.has(asset.id)||seen.has(asset.publicUrl))return false;
      seen.add(asset.id);seen.add(asset.publicUrl);return true;
    });
    if(assets.length)edit({assets});
    if(assets.length<items.length)setToast("Skipped duplicate or unavailable photos. Choose public images only.",true);
    setLibrary(false);
  }
  async function upload(files){
    if(!files.length||busy)return;
    if(files.length>50)return setToast("Select up to 50 images at a time.",true);
    const uploaded=[],failed=[];
    setUploading(true);setReport([]);
    try{
      for(const [n,file] of files.entries()){
        setBusy("Uploading room photo "+(n+1)+" of "+files.length+"…");
        try{uploaded.push(await uploadEntryAsset(record,file,"ROOM"))}
        catch(error){failed.push(file.name+" · "+error.message)}
      }
      attach(uploaded);setReport(failed);
    }finally{setBusy("");setUploading(false)}
  }
  return html`<section className="ic-room-gallery" aria-label="Room gallery">
    <div className="paneltitle"><span>Room gallery · ${photos.length}</span>
      <div className="toolbar"><button type="button" className="btn small primary" disabled=${busy} onClick=${()=>setLibrary(true)}>Choose photos</button>
        <label className="btn small ic-file">Upload photos<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled=${busy}
          onChange=${e=>{const files=Array.from(e.target.files);e.target.value="";upload(files)}}/></label></div>
    </div>
    <p className="sub">${photos.length?"The first image is the room cover.":"Choose one or more photos for this room."} Photos shared with the hotel gallery use the same order. Save the property to keep changes. Detaching keeps the asset in the library.</p>
    ${report.length?html`<div role="alert" className="notice bad">${report.map((msg,n)=>html`<p key=${n}>${msg}</p>`)}</div>`:null}
    ${available.length?html`<details className="ic-room-pick"><summary>Use existing hotel photos · ${available.length}</summary>
      <div className="ic-choice-grid">${available.map(({row,n})=>html`<label key=${n}>
        <input type="checkbox" checked=${selected.includes(n)} onChange=${e=>setSelected(e.target.checked?[...selected,n]:selected.filter(k=>k!==n))}/>
        ${thumbnail(row)}${row.altText||row.caption||"Photo "+(n+1)}</label>`)}</div>
      <button type="button" className="btn small" disabled=${!selected.length||busy} onClick=${()=>{edit({existing:selected});setSelected([])}}>Link selected (${selected.length})</button>
    </details>`:null}
    ${fixedOrder?html`<p className="notice">A primary hotel photo or supplier photo controls this order. Review its link in Content & media before changing the cover.</p>`:null}
    <div className="ic-photo-grid">${photos.map(({row,index:n},position)=>{
      const locked=isReferenceMediaDefault(row);
      return html`<article key=${row.id||n}>
        <div className="ic-photo">${thumbnail(row)}<b>${position?position+1:"Cover"}</b></div>
        ${locked?html`<small>Managed by supplier</small>`:html`<div className="toolbar">
          <button type="button" className="btn small" disabled=${fixedOrder||position===0} onClick=${()=>edit({index:n,to:0})}>Set cover</button>
          <button type="button" className="btn small" aria-label=${"Move photo "+(position+1)+" earlier"} disabled=${fixedOrder||!position} onClick=${()=>edit({index:n,to:position-1})}>←</button>
          <button type="button" className="btn small" aria-label=${"Move photo "+(position+1)+" later"} disabled=${fixedOrder||position===photos.length-1} onClick=${()=>edit({index:n,to:position+1})}>→</button>
        </div>
        <${Field} label="Alternative text" value=${row.altText} onChange=${value=>edit({index:n,field:"altText",value})}/>
        <${Field} label="Caption" value=${row.caption} onChange=${value=>edit({index:n,field:"caption",value})}/>
        <button type="button" className="btn small" onClick=${()=>edit({index:n,detach:true})}>Detach from room</button>`}
      </article>`;
    })}</div>
    ${library?html`<${AssetLibraryModal} context=${{...assetContextForRecord(record,"ROOM"),assetType:"IMAGE"}}
      onClose=${()=>setLibrary(false)} onMany=${attach} onSelect=${asset=>attach([asset])} setBusy=${setBusy} setToast=${setToast}/>`:null}
  </section>`;
}
function HotelRoomWorkspace({record,catalog,media=[],selected,setSelected,setDraft,setBusy,setToast,update,editDetailRow,editPhysicalRoomCode,appendDetailRow,dropDetailRow,makeId}){
  const details=record.details||{};
  const rooms=Array.isArray(details.rooms)?details.rooms:[];
  const sells=Array.isArray(details.sellingRooms)?details.sellingRooms:[];
  const mappings=Array.isArray(details.mappings)?details.mappings:[];
  const plans=Array.isArray(record.commercial?.hotelRatePlans)?record.commercial.hotelRatePlans:[];
  const [newConfiguration,setNewConfiguration]=useState("");
  const index=Math.min(selected,Math.max(0,rooms.length-1));
  const room=rooms[index];
  const configurations=sells.map((row,i)=>({row,i})).filter(({row})=>room&&physicalRoomFor(rooms,row.physId)===room);
  const unresolved=sells.map((row,i)=>({row,i})).filter(({row})=>!physicalRoomFor(rooms,row.physId));
  const orphanMappings=mappings.map((mapping,i)=>({mapping,i})).filter(({mapping})=>!sells.some(item=>sellingRoomKey(item)===mapping.roomId));
  const edit=(key,value)=>editDetailRow("rooms",index,key,value);
  const addRoom=(copy={})=>{
    const base=text(copy.code||"ROOM")+"-COPY";
    const codes=new Set(rooms.map(item=>text(item.code).toUpperCase()));
    let code=base,sequence=2;
    while(codes.has(code.toUpperCase()))code=base+"-"+sequence++;
    const initial={code:"",name:"",roomType:"",bedType:"",adults:null,children:null,infants:null,maxGuests:null,sizeSqm:null,window:null};
    setSelected(rooms.length);
    const {image,photo,gallery,nuiteeRoomId,nuiteeHotelId,...facts}=copy;
    appendDetailRow("rooms",{...initial,...facts,id:makeId(),code:Object.keys(copy).length?code:""});
  };
  const addConfiguration=()=>{
    const key=room.id||room.code||makeId();
    const id=makeId();
    if(!room.id&&!room.code)edit("id",key);
    setNewConfiguration(id);
    appendDetailRow("sellingRooms",{id,physId:key,name:room.name||"",priority:100,active:true});
  };
  const hasPhotos=Boolean(room&&roomMediaRows(media,room,sells).length);
  const roomInUse=hasPhotos||Boolean(room&&sells.some(item=>item.physId&&[room.id,room.code].includes(item.physId)));
  const renderSelling=({row,i},showLink=false)=>{
    const key=sellingRoomKey(row);
    const used=mappings.some(item=>item.roomId===key)||plans.some(item=>item.sellingRoomId===key)||media.some(item=>key&&roomMediaLink(item)===key);
    const change=(field,value)=>editDetailRow("sellingRooms",i,field,value);
    return html`<details className="ic-record-expand" key=${key||i} open=${showLink||configurations.length===1||key===newConfiguration}>
      <summary>${row.name||"Selling configuration"}</summary>
      <div className="formgrid two">
        <${Field} label="Display name" value=${row.name||""} onChange=${value=>change("name",value)}/>
        <${Field} label="Display order" type="number" min=${0} value=${row.priority??100} onChange=${value=>change("priority",value)}/>
        <${Toggle} label="Active configuration" value=${row.active!==false} onChange=${value=>change("active",value)}/>
        ${showLink?html`<${Field} label="Physical room" type="select" options=${physicalRoomOptions(rooms,row.physId)} value=${row.physId||""} onChange=${value=>change("physId",value)}/>`:null}
      </div>
      ${!showLink?html`<details className="ic-record-expand">
        <summary>Move to another room</summary>
        <${Field} label="Physical room" type="select" options=${physicalRoomOptions(rooms,row.physId)} value=${row.physId||""} onChange=${value=>change("physId",value)}/>
      </details>`:null}
      ${used?html`<small>Move linked photos, rates and mappings before removing this configuration.</small>`:null}
      <button type="button" className="btn small danger" disabled=${used} onClick=${()=>dropDetailRow("sellingRooms",i)}>Remove configuration</button>
      ${key?html`<${React.Fragment}><${HotelRoomMappings} record=${record} sellingRoom=${row} catalog=${catalog} update=${update}/>
        <${HotelRatePlansEditor} record=${record} sellingRoom=${row} update=${update}/><//>`:null}
    </details>`;
  };
  return html`<div className="card panel ic-record-workspace">
    <div className="paneltitle"><span>Rooms & rates</span><button type="button" className="btn small primary" onClick=${()=>addRoom()}>Add room</button></div>
    ${room?html`<div className="ic-record-workspace">
      <${HotelRoomFinder} rooms=${rooms} sells=${sells} index=${index} select=${setSelected} media=${media}/>
      <div className="hd-room-title">Editing · ${room.name||room.code||"New room"}${room.nuiteeRoomId?" · Nuitée "+room.nuiteeRoomId:""}</div>
      <div className="smartobject">
        <div className="formgrid two">
          <${Field} label="Room name" value=${room.name||""} onChange=${value=>edit("name",value)}/>
          <${Field} label="Room code" value=${room.code||""} onChange=${value=>editPhysicalRoomCode(index,value)}/>
          <${Field} label="Room type" type="select" options=${optionList(["STANDARD","SUPERIOR","DELUXE","STUDIO","JUNIOR_SUITE","SUITE","APARTMENT","VILLA","FAMILY","DORMITORY","OTHER"],room.roomType)}
            value=${room.roomType||""} onChange=${value=>edit("roomType",value)}/>
          <${Field} label="Bed setup" type="select" options=${optionList([{value:"",label:"Not recorded"},"Single","Twin","Double","Queen","King","Two double beds","Two queen beds","Bunk beds","Sofa bed","Mixed bedding","Other"],room.bedType)} value=${room.bedType||""} onChange=${value=>edit("bedType",value)}/>${room.bedType&&!["Single","Twin","Double","Queen","King","Two double beds","Two queen beds","Bunk beds","Sofa bed","Mixed bedding"].includes(room.bedType)?html`<${Field} label="Other bedding description" value=${room.bedType} onChange=${value=>edit("bedType",value)} help="Saved custom bedding is retained as a legacy choice."/>`:null}
          ${[["adults","Maximum adults",0,1],["children","Maximum children",0,1],["infants","Maximum infants",0,1],
            ["maxGuests","Maximum total guests",1,1],["sizeSqm","Room size m²",0,0.1]].map(([field,label,min,step])=>
              html`<${Field} key=${field} label=${label} type="number" min=${min} step=${step} value=${room[field]??""} onChange=${value=>edit(field,value)}/>`)}
          <${Field} label="Window" type="select" options=${[{value:"",label:"Not recorded"},{value:"YES",label:"Yes"},{value:"NO",label:"No"}]}
            value=${roomWindow(room)===null?"":roomWindow(room)?"YES":"NO"} onChange=${value=>edit("window",value===""?null:value==="YES")}/>
          <${Field} label="Room description" type="textarea" full=${true} value=${room.description||""} onChange=${value=>edit("description",value)}/>
          ${room.nuiteeRoomId?html`<${Field} label="Room features (one per line)" type="textarea" full=${true} value=${Array.isArray(room.features)?room.features.join("\n"):text(room.features)} onChange=${value=>edit("features",value.split("\n"))}/>`:null}
        </div>
        ${roomWindow(room)===false?html`<small>Confirm that the room description identifies the room as windowless.</small>`:null}
        <details className="ic-record-expand"><summary>Occupancy combinations and equipment</summary>
          <${RoomOccupancyEditor} room=${room} onChange=${value=>edit("occupancyCombinations",value)} onLimitChange=${edit}/>
        </details>
        <div className="toolbar">
          <button type="button" className="btn small" onClick=${()=>addRoom(room)}>Duplicate room</button>
          <button type="button" className="btn small danger" disabled=${roomInUse} onClick=${()=>dropDetailRow("rooms",index)}>Remove room</button>
        </div>
        ${roomInUse?html`<small>Move or detach linked photos and selling configurations before removing this room.</small>`:null}
      </div>
      <${RoomGallery} key=${index} record=${record} media=${media} index=${index} room=${room} sells=${sells}
        setDraft=${setDraft} makeId=${makeId} setBusy=${setBusy} setToast=${setToast}/>
      <div className="paneltitle"><span>Selling configurations</span><button className="btn small" type="button" onClick=${addConfiguration}>Add selling configuration</button></div>
      ${configurations.length?configurations.map(item=>renderSelling(item)):html`<p className="sub">No selling configurations for this room.</p>`}
      <details className="ic-record-expand"><summary>Test an occupancy combination</summary><${HotelOccupancySimulator} rooms=${[room]}/></details></div>
    `:html`<p className="sub">Add a physical room to configure how it is sold.</p>`}
    ${unresolved.length?html`<section><h3>Selling configurations needing a room</h3>${unresolved.map(item=>renderSelling(item,true))}</section>`:null}
    ${orphanMappings.length?html`<section><h3>Unlinked supplier mappings</h3>${orphanMappings.map(({mapping,i})=>html`<${Field} key=${i}
      label=${[mapping.roomCode,mapping.rateCode].filter(Boolean).join(" · ")||"Selling configuration"} type="select"
      options=${roomLinkOptions(sells,mapping.roomId)} value=${mapping.roomId||""} onChange=${roomId=>{
        if(roomId)update("details.mappings",mappings.map((entry,j)=>i===j?{...entry,roomId}:entry));
      }}/>`)}</section>`:null}
    <${HotelRatePlansEditor} record=${record} update=${update}/>
  </div>`;
}

// A supplier preview is ephemeral. Only ordinary, editable property fields and
// registered Asset Library placements are carried into the regular save flow.
function nuiteePropertyLink(details={},hotelId=""){
  const channels=(details.channels||[]).filter(ch=>ch.provider==="NUITEE");
  const active=channels.filter(ch=>ch.active!==false);
  const current=active[0]?.propId||(/^lp[a-z0-9]{1,64}$/.test(details.providerAccommodationId)?details.providerAccommodationId:"");
  const id=hotelId||current;
  if(active.length>1||active.some(ch=>ch.propId&&ch.propId!==id)||current&&current!==id||
    !active.length&&channels.some(ch=>ch.propId===id&&id))
    throw new Error("Check active Nuitée IDs under Distribution before importing. Keep one matching active channel.");
  return {id,channel:active[0]};
}
function nuiteeParent(rec,details,places){
  if(rec.id||rec.parentEntityId||rec.details?.cityId||rec.details?.areaId||!details.city||!details.countryName)return null;
  const norm=v=>text(v).normalize("NFKC").trim().toLowerCase();
  const matches=places.filter(p=>["CITY","DESTINATION"].includes(p.entityType)&&norm(p.name)===norm(details.city))
    .filter(p=>{
      const chain=geographyAncestors(p.id,places);
      return chain.every(row=>row.active!==false&&row.status!=="ARCHIVED")&&chain.some(row=>
        row.entityType==="COUNTRY"&&norm(row.name)===norm(details.countryName));
    });
  return matches.length===1?matches[0]:null;
}
function nuiteeChanges(draft,preview){
  const rec=draft.record,d=rec.details||{},english=(draft.localizedContent||[]).map(normalizeLocalized).find(r=>r.language==="EN")||{};
  const changes=[],missing=v=>v==null||typeof v==="string"&&!v.trim()||Array.isArray(v)&&!v.length;
  const add=(path,label,old,value)=>{
    if(missing(value)||JSON.stringify(old)===JSON.stringify(value)||typeof old==="string"&&old===String(value))return;
    changes.push({path,label,old,value,empty:missing(old)});
  };
  if(!rec.code&&!rec.id)add("code","System code",rec.code,"NT-"+preview.hotelId.toUpperCase());
  add("name","Hotel name",rec.name,preview.name);
  if(preview.parent)add("localParent","SKANDI geographic parent",null,preview.parent.name+" · "+preview.parent.code);
  const info=preview.details,labels={address:"Address",city:"City",countryName:"Country",postalCode:"Postal code",
    officialStarRating:"Star rating",reviewCount:"Review count",checkinTime:"Check-in",checkoutTime:"Check-out",minimumCheckinAge:"Minimum age"};
  for(const [key,label] of Object.entries(labels)){
    if(key==="address"&&d.address&&typeof d.address==="object"){
      const a=d.address;
      add("details.address.line1",label,a.line1||a.lineOne||a.addressLine1||a.street,info.address);
    }else add("details."+key,label,d[key],info[key]);
  }
  if(info.latitude!=null&&info.longitude!=null){
    const existing=[d.latitude,d.longitude];
    add("coordinates","Coordinates",existing.every(missing)?null:existing,[info.latitude,info.longitude]);
  }
  if(info.guestRating!=null)add("rating","Guest rating",missing(d.guestRating)?null:[d.guestRating,d.guestRatingScale||"?"],[info.guestRating,10]);
  const facilities=Array.isArray(d.facilities)?d.facilities:[];
  const extra=info.facilities.filter(f=>!facilities.some(x=>text(x).trim().toLowerCase()===f.toLowerCase()));
  if(extra.length)add("facilities","Additional facilities",null,extra);
  for(const [key,label] of Object.entries({title:"English title",shortDescription:"Short description",fullDescription:"Full description",importantInformation:"Important information"})){
    add("en."+key,label,english[key],preview.content[key]);
  }
  return changes;
}
function nuiteeRooms(details,preview){
  const rooms=details.rooms||[],norm=s=>text(s).trim().toLowerCase().replace(/\s+/g," ");
  const targets=new Set();
  return preview.rooms.map(({id,fields})=>{
    const found=rooms.filter(r=>r.nuiteeHotelId===preview.hotelId&&r.nuiteeRoomId===id);
    const named=rooms.filter(r=>norm(r.name)===norm(fields.name));
    const unique=preview.rooms.filter(r=>norm(r.fields.name)===norm(fields.name)).length===1;
    const matches=found.length?found:named;
    const target=matches[0];
    const blocked=matches.length>1||Boolean(target&&(targets.has(target)||!found.length&&(!unique||target.nuiteeRoomId||target.nuiteeHotelId)));
    if(target&&!blocked)targets.add(target);
    return {id,fields,blocked,index:rooms.indexOf(target),suggest:!blocked&&(!target||found.length===1)};
  });
}
function nuiteeDraft(draft,preview,selected,makeId){
  const next=clone(draft),rec=next.record,d=rec.details||(rec.details={});
  const {channel}=nuiteePropertyLink(d,preview.hotelId);
  if(channel)channel.propId=preview.hotelId;
  else d.channels=[...(d.channels||[]),{provider:"NUITEE",id:makeId(),propId:preview.hotelId,active:true}];
  if(!rec.id&&!d.hotelInventoryMode)d.hotelInventoryMode="PROVIDER";
  const changes=nuiteeChanges(draft,preview).filter(change=>selected.has(change.path));
  for(const {path,value} of changes){
    if(path==="localParent")continue;
    if(path.startsWith("en.")){
      const localized=next.localizedContent||(next.localizedContent=[]);
      let row=localized.find(r=>text(r.language).toUpperCase()==="EN");
      if(!row){row=normalizeLocalized({language:"EN"});localized.push(row);}
      row[path.slice(3)]=value;
    }else if(path==="coordinates")[d.latitude,d.longitude]=value;
    else if(path==="rating")[d.guestRating,d.guestRatingScale]=value;
    else if(path==="facilities")d.facilities=[...(d.facilities||[]),...value];
    else setPath(rec,path,value);
  }
  const links=new Map();
  for(const room of nuiteeRooms(d,preview)){
    if(room.blocked||!selected.has("room:"+room.id))continue;
    const rooms=d.rooms||(d.rooms=[]);
    let target=rooms[room.index];
    if(!target){
      let n=rooms.length+1;
      const used=new Set(rooms.flatMap(r=>[r.code,r.id].map(k=>text(k).toUpperCase())));
      while(used.has("NT-"+n))n++;
      target={id:makeId(),code:"NT-"+n};
      rooms.push(target);
    }
    // Local room IDs and existing selling configurations always stay in place.
    if(!target.id)target.id=makeId();
    target.nuiteeHotelId=preview.hotelId;
    target.nuiteeRoomId=room.id;
    const keepLimits=target.occupancyCombinations?.length||["maxGuests","adults","children","infants"].some(key=>target[key]!=null&&target[key]!=="");
    for(const key of ["name","description","sizeSqm","adults","children","maxGuests","bedType","features"]){
      const value=room.fields[key];
      if(value==null||value===""||Array.isArray(value)&&!value.length||target[key]!=null&&target[key]!=="")continue;
      if(keepLimits&&["adults","children","maxGuests"].includes(key))continue;
      target[key]=value;
    }
    links.set(room.id,target.id);
  }
  return {next,links,changes};
}
function addNuiteePhoto(next,photo,links,asset){
  const media=next.media||(next.media=[]),link=links.get(photo.room)||"";
  if(photo.room&&!link)return false;
  if(media.some(row=>row.active!==false&&roomMediaLink(row)===link&&
     ((row.assetId||row.payload?.assetId)===asset.id||row.url===asset.publicUrl)))return false;
  const role=link?"ROOM":(["HERO","CARD"].find(role=>!media.some(m=>m.active!==false&&m.role===role))||"GALLERY");
  const payload={nuiteePhotoKey:photo.key,...(link?{roomLink:link,physicalRoom:true}:{})};
  media.push(mediaWithLibraryAsset({payload,sortOrder:(media.length+1)*10,caption:photo.caption,credit:"Nuitée",
    altText:photo.caption||asset.altText||next.record.name},role,asset));
  return true;
}


function NuiteePhotoPreview({photo,alt}){
  const [failed,setFailed]=useState(false);
  if(failed)return html`<span className="nt-no-photo">Preview unavailable</span>`;
  return html`<img loading="lazy" referrerPolicy="no-referrer" src=${photo.url} alt=${photo.caption||alt} onError=${()=>setFailed(true)}/>`;
}
function hotelPhotoSelection(photos,selected,limit,mode){
  const next=new Set([...selected].filter(path=>!path.startsWith("photo:")));
  const groups=new Set();
  let count=0;
  for(const p of photos){
    if(count>=limit||mode==="none")break;
    if(p.room&&!selected.has("room:"+p.room))continue;
    if(mode==="covers"&&groups.has(p.room||""))continue;
    groups.add(p.room||"");
    next.add(p.path);count++;
  }
  return next;
}
function hotelPhotoRetry(draft,report){
  // Re-resolve room IDs from the current editor. Never reapply scalar values or a stale room list.
  const d=draft.record.details||{},links=new Map();
  if(nuiteePropertyLink(d).id!==report.hotelId)throw new Error("The supplier link changed. Check the hotel before retrying.");
  if(!report.expires||Date.now()>=report.expires)throw new Error("Photo links expired. Refresh the hotel first.");
  const photos=[];
  for(const photo of report.pending){
    if(photo.room){
      const matches=(d.rooms||[]).filter(r=>r.nuiteeHotelId===report.hotelId&&r.nuiteeRoomId===photo.room);
      if(matches.length!==1||!matches[0].id||matches[0].id!==report.links.get(photo.room))
        throw new Error("A linked room changed. Refresh the hotel to review the new room links.");
      links.set(photo.room,matches[0].id);
    }
    if(!(draft.media||[]).some(m=>m.payload?.nuiteePhotoKey===photo.key&&roomMediaLink(m)===(links.get(photo.room)||"")))photos.push(photo);
  }
  if(photos.length+(draft.media||[]).length>80)throw new Error("There is no longer enough space for this batch. Review the gallery first.");
  return {photos,links};
}
async function copyHotelPhotos(next,links,photos,stop,progress){
  const assets=new Map(),failed=[],pending=[];
  let added=0,done=0;
  for(let i=0;i<photos.length&&!stop.current;i+=2){
    const pair=photos.slice(i,i+2);
    progress("Copying photos · "+done+" of "+photos.length);
    const reads=pair.map(p=>{
      if(!assets.has(p.key))assets.set(p.key,request("INVENTORY_V9_NUITEE_PHOTO",{ticket:p.ticket})
        .then(r=>{if(r?.key!==p.key||!r.asset?.publicUrl)throw new Error("Image could not be verified.");return r.asset;}));
      return assets.get(p.key);
    });
    const results=await Promise.allSettled(reads);
    results.forEach((r,j)=>{
      const p=pair[j];done++;
      if(r.status==="rejected"){
        pending.push(p);failed.push((p.caption||"Photo "+done)+" · "+(r.reason?.message||"Copy failed."));return;
      }
      if(addNuiteePhoto(next,p,links,r.value))added++;
    });
  }
  if(done<photos.length){pending.push(...photos.slice(done));failed.push((photos.length-done)+" photos skipped after stopping.");}
  return {added,failed,pending};
}


function NuiteePropertyImport({draft,makeId,apply,geography,directory,startImport,importHint}){
  const [report,setReport]=useState(null),dialog=useRef(null),lock=useRef(false),stop=useRef(false);
  const [retryOnly,setRetryOnly]=useState(false),[scope,setScope]=useState("all");
  const launched=useRef(false);
  useEffect(()=>{
    if(startImport&&!launched.current){launched.current=true;show()}
  },[startImport]);
  useEffect(()=>{
    if(!report?.pending?.length)return;
    const timer=setTimeout(()=>setReport(old=>old===report?{...old,pending:[],links:new Map(),expires:0}:old),Math.max(0,report.expires-Date.now()));
    return ()=>clearTimeout(timer);
  },[report]);
  const [open,setOpen]=useState(false),[id,setId]=useState(""),[preview,setPreview]=useState(null);
  const [selected,setSelected]=useState(new Set()),[busy,setBusy]=useState(""),[message,setMessage]=useState("");
  const rec=draft.record,d=rec.details||{};
  const fields=preview?nuiteeChanges(draft,preview):[];
  const rooms=preview?nuiteeRooms(d,preview):[];
  const existing=preview?new Map(rooms.map(r=>[r.id,d.rooms?.[r.index]?.id])):new Map();
  const photos=(preview?.photos||[]).map((p,i)=>({...p,path:"photo:"+i})).filter(p=>
    !(draft.media||[]).some(m=>m.payload?.nuiteePhotoKey===p.key&&roomMediaLink(m)===(p.room?existing.get(p.room):"")));
  const available=photos.filter(p=>!p.room||selected.has("room:"+p.room));
  const chosen=available.filter(p=>selected.has(p.path));
  const toggle=(path,checked)=>setSelected(old=>{const next=new Set(old);if(checked)next.add(path);else next.delete(path);return next;});
  const photoLimit=Math.max(0,Math.min(50,80-(draft.media||[]).length));
  const pickPhotos=mode=>setSelected(old=>hotelPhotoSelection(available,old,photoLimit,mode));
  const photoCount=chosen.length;
  const display=(value,path)=>Array.isArray(value)?value.join(path==="rating"?" / ":", "):text(value);
  function show(){
    try{setId(nuiteePropertyLink(d).id||importHint);setMessage("");}catch(error){setMessage(error.message);setId("");}
    setPreview(null);setRetryOnly(false);setScope("all");setOpen(true);dialog.current.showModal();
  }
  function close(){
    if(lock.current)return;
    dialog.current.close();setOpen(false);setPreview(null);setMessage("");
  }
  async function load(){
    if(lock.current)return;
    lock.current=true;setBusy("Checking hotel…");setMessage("");
    try{
      const hotelId=id.trim();
      if(!/^lp[a-z0-9]{1,64}$/.test(hotelId))throw new Error("Enter a Nuitée hotel ID beginning with lowercase lp.");
      nuiteePropertyLink(d,hotelId);
      const result=await request("INVENTORY_V9_NUITEE_PROPERTY",{hotelId,id:rec.id,bundleRevision:draft.bundleRevision});
      if(!result?.ok||result.hotelId!==hotelId)throw new Error("Could not verify the returned property.");
      result.expires=Date.now()+29*60*1000;
      result.parent=nuiteeParent(rec,result.details,geography);
      const changes=nuiteeChanges(draft,result),candidates=nuiteeRooms(d,result);
      const next=new Set(changes.filter(r=>r.empty).map(r=>r.path));
      for(const r of candidates)if(r.suggest)next.add("room:"+r.id);
      let count=0;
      for(const [i,p] of result.photos.entries()){
        if(count>=photoLimit||p.room&&!next.has("room:"+p.room))continue;
        const link=p.room?d.rooms?.[candidates.find(r=>r.id===p.room)?.index]?.id:"";
        if((draft.media||[]).some(m=>m.payload?.nuiteePhotoKey===p.key&&roomMediaLink(m)===link))continue;
        next.add("photo:"+i);count++;
      }
      setPreview(result);setScope("all");setSelected(next);
    }catch(error){setMessage(error.message||"Hotel lookup failed.");}
    finally{lock.current=false;setBusy("");}
  }
  async function run(retry=false){
    if(lock.current||!retry&&(!preview||photoCount>photoLimit))return;
    lock.current=true;stop.current=false;setBusy("Preparing hotel…");setMessage("");
    try{
      if(retry){
        const {photos,links}=hotelPhotoRetry(draft,report);
        const next=clone(draft);
        const batch=await copyHotelPhotos(next,links,photos,stop,setBusy);
        if(batch.added)apply(next,[]);
        setReport({...report,...batch,added:report.added+batch.added});
      }else{
        const {next,links,changes}=nuiteeDraft(draft,preview,selected,makeId);
        const batch=await copyHotelPhotos(next,links,chosen,stop,setBusy);
        const matched=preview.parent&&selected.has("localParent");
        const result=matched?withCanonicalParent(next,preview.parent.id,geography):next;
        apply(result,changes);
        setReport({changes:changes.length,rooms:links.size,...batch,hotelId:preview.hotelId,links,
          expires:preview.expires,revision:draft.bundleRevision});
      }
      lock.current=false;close();
    }catch(error){setMessage(error.message||"Unable to prepare this property.");}
    finally{lock.current=false;setBusy("");}
  }
  const idHint=(d.channels||[]).find(ch=>ch.provider==="NUITEE"&&ch.active!==false)?.propId;
  const similar=preview?directory.filter(row=>row.record.id!==rec.id&&row.nameKey===hotelSearchKey(preview.name)):[];
  const view=scope==="hotel"||available.some(p=>p.room&&"room:"+p.room===scope)?scope:"all";
  const visiblePhotos=available.filter(photo=>view==="all"||(view==="hotel"?!photo.room:"room:"+photo.room===view));
  const replacementCount=fields.filter(f=>!f.empty&&selected.has(f.path)).length;
  function retryPhotos(){
    setMessage("");setRetryOnly(true);setOpen(true);dialog.current.showModal();
  }
  return html`<section className="nt-import">
    <div className="paneltitle"><span>${idHint?"Nuitée · "+idHint:rec.id?"Link this hotel":"Start with a supplier ID"}</span>
      <button type="button" className="btn small primary" disabled=${rec.status==="ARCHIVED"} onClick=${show}>${idHint?"Refresh from Nuitée":"Import from Nuitée"}</button></div>
    ${report?html`<div role="status" className=${report.failed.length?"notice warn":"notice"}>
      ${report.revision===draft.bundleRevision?"Draft updated":"Last import"} · ${report.changes} fields · ${report.rooms} ${report.rooms===1?"room":"rooms"} linked · ${report.added} ${report.added===1?"photo":"photos"} added
      ${report.failed.length?html`<details open><summary>Photos needing review</summary>
        ${report.failed.map((s,i)=>html`<p key=${i}>${s}</p>`)}
        ${Date.now()<report.expires?html`<button type="button" className="btn" onClick=${retryPhotos}>Retry missing photos</button>`:html`<p>Photo links expired. Refresh the hotel to select any missing images.</p>`}
      </details>`:null}
      <button className="btn small" type="button" onClick=${()=>setReport(null)}>Dismiss</button>
    </div>`:null}

    <dialog ref=${dialog} className="nt-modal" aria-labelledby="nt-title" onCancel=${e=>{e.preventDefault();close();}}>
      ${open?html`<div className="nt-layout">
        <div className="nt-head"><h2 id="nt-title">Import from Nuitée</h2>
          <button type="button" className="btn small" disabled=${!!busy} onClick=${close}>Close</button></div>
        <div className="nt-scroll">
        ${retryOnly?html`<div>
          <p>Retry ${report.pending.length} missing ${report.pending.length===1?"photo":"photos"} for ${report.hotelId} using the current links. This skips the hotel search and keeps your edits.</p>
          <p>Retry copies approved photos into the public Asset Library.</p>
          <button type="button" className="btn primary" disabled=${!!busy||Date.now()>=report.expires} onClick=${()=>run(true)}>Copy missing photos</button>
          ${Date.now()>=report.expires?html`<p role="alert">Links expired. Refresh the property to select photos again.</p>`:null}
          ${busy?html`<button className="btn" onClick=${()=>{stop.current=true}}>Stop after current photos</button>`:null}
        </div>`:!preview?html`<form onSubmit=${event=>{event.preventDefault();load();}}>
          <label>Nuitée hotel ID<input className="input" autoFocus required autoCapitalize="none" autoCorrect="off" spellCheck=${false} value=${id} disabled=${!!busy} placeholder="lp…" onChange=${e=>setId(e.target.value)}/></label>
          <p>Use the exact hotel ID from Nuitée. Checking details uses one search from your monthly allowance.</p>
          <button type="submit" className="btn primary" disabled=${!!busy||!id.trim()}>Load hotel</button>
        </form>`:html`<div>
          <div className="nt-property">
            ${preview.photos[0]?html`<${NuiteePhotoPreview} photo=${preview.photos[0]} alt=${preview.name}/>`:null}
            <div><strong>${preview.name}</strong>${preview.hotelId} · ${preview.mode}
              <p>${[preview.details.address,preview.details.postalCode,preview.details.city,preview.details.countryName].filter(Boolean).join(", ")}</p>
              <small>Rooms · ${rooms.length}  /  Photos · ${preview.photos.length}</small></div>
          </div>
          ${rec.name?html`<p>Linking to <b>${rec.name}</b> ${rec.code}. Confirm the same property and street address before continuing.</p>`:null}
          ${similar.length?html`<p className="notice warn">Same name in SKANDI · ${similar.slice(0,4).map(row=>[row.record.code,row.location].filter(Boolean).join(", ")).join(" / ")}. Check the location before creating another hotel.</p>`:null}
          <p>Empty fields are selected. Select an existing value to replace it. Your collection, translations and sales rules stay unchanged.</p>
          ${replacementCount?html`<p className="notice warn">Replacing ${replacementCount} existing values. <button type="button" className="btn small" disabled=${!!busy} onClick=${()=>setSelected(old=>{
            const next=new Set(old);for(const f of fields)if(!f.empty)next.delete(f.path);return next;
          })}>Keep my values</button></p>`:null}
          <details><summary>Hotel details · ${fields.filter(f=>selected.has(f.path)).length} selected</summary>
            ${fields.length?fields.map(f=>html`<label className="nt-choice" key=${f.path}>
              <input type="checkbox" checked=${selected.has(f.path)} disabled=${!!busy} onChange=${e=>toggle(f.path,e.target.checked)}/>
              <span><b>${f.label}</b>${!f.empty?html`<small>Current · ${display(f.old,f.path)}</small>`:null}
                <span>${display(f.value,f.path)}</span></span></label>`):html`<p>Hotel fields match.</p>`}
          </details>
          <details><summary>Rooms · ${rooms.filter(r=>selected.has("room:"+r.id)).length} of ${rooms.length}</summary>
            <p>Existing room values stay in place. Check a matching local room to link it. No rates or selling configurations are created.</p>
            ${rooms.map(r=>html`<label className="nt-choice" key=${r.id}>
              <input type="checkbox" checked=${selected.has("room:"+r.id)} disabled=${r.blocked||!!busy} onChange=${e=>toggle("room:"+r.id,e.target.checked)}/>
              <span><b>${r.fields.name}</b> · ${r.blocked?"Ambiguous match, review manually":r.index<0?"New room":"Existing room"}
              <small>${[r.fields.bedType,r.fields.maxGuests?"Up to "+r.fields.maxGuests+" guests":"",r.fields.description].filter(Boolean).join(" · ")}</small></span></label>`)}
          </details>
          <details open><summary>Photos · ${photoCount} of ${available.length} new</summary>
            <p>Selected images are copied to the public Asset Library immediately on import. Only use images approved for SKANDI. Batch limit · ${photoLimit} photos.</p>
            <label>View photos<select className="select" value=${view} onChange=${e=>setScope(e.target.value)}>
              <option value="all">All photos</option><option value="hotel">Hotel only</option>
              ${rooms.filter(r=>available.some(p=>p.room===r.id)).map(r=>html`<option key=${r.id} value=${"room:"+r.id}>${r.fields.name}</option>`)}
            </select></label>
            ${view!=="all"?html`<p role="status">Showing ${visiblePhotos.length} of ${available.length}. Photo presets and import apply to all selected rooms and the hotel.</p>`:null}
            <div className="toolbar"><button type="button" className="btn small" onClick=${()=>pickPhotos("covers")} disabled=${!!busy}>One per hotel and room</button>
            <button type="button" className="btn small" onClick=${()=>pickPhotos("all")} disabled=${!!busy}>Select up to ${photoLimit}</button>
            <button type="button" className="btn small" onClick=${()=>pickPhotos("none")} disabled=${!!busy}>Clear photos</button></div>
            <div className="nt-gallery">${visiblePhotos.map(p=>html`<label key=${p.path}><${NuiteePhotoPreview} photo=${p} alt=${preview.name}/>
              <input type="checkbox" checked=${selected.has(p.path)} disabled=${!!busy} onChange=${e=>toggle(p.path,e.target.checked)}/>
              ${p.room?rooms.find(r=>r.id===p.room)?.fields.name:p.caption||"Hotel"}</label>`)}</div>
          </details>
          ${preview.skippedPhotos||preview.skippedRooms?html`<p className="notice warn">Outside supported fields, hosts or size limits · ${preview.skippedRooms} rooms and ${preview.skippedPhotos} photos omitted.</p>`:null}
        </div>`}
        </div>
        <div className="nt-footer">
          ${message?html`<p role="alert" className="notice bad">${message}</p>`:null}
          ${preview&&!busy?html`<p className="nt-count">Fields · ${fields.filter(f=>selected.has(f.path)).length} / Rooms · ${rooms.filter(r=>selected.has("room:"+r.id)).length} / Public photos · ${photoCount}</p>`:null}
          ${busy?html`<span role="status">${busy}</span>`:null}
          ${preview?html`<div className="toolbar">
            ${busy?html`<button className="btn" type="button" onClick=${()=>{stop.current=true}}>Stop after current photos</button>`:
              html`<button className="btn" type="button" onClick=${()=>{setPreview(null);setMessage("")}}>Change ID</button>
                <button type="button" className="btn primary" disabled=${photoCount>photoLimit} onClick=${()=>run(false)}>${photoCount>photoLimit?"Select fewer photos":"Import into editor"}</button>`}
          </div>`:null}
        </div>
      </div>`:null}
    </dialog>
  </section>`;
}


// Keep action targets compatible with the sections returned by the staff review queues.
const hotelSections=[
  ["MASTER","Stay & location"],["GUEST","Guest experience"],["ROOMS","Rooms & rates"],
  ["CHANNELS","Distribution"],["CMS","Content"],["MEDIA","Photos"],["PREVIEW","Preview"],["AUDIT","Review"]
];
function hotelSection(section,path=""){
  if(path==="media"||path.startsWith("media.")||section==="media")return "MEDIA";
  if(["commercial.hotelRatePlans","details.mappings","details.rooms","details.sellingRooms"].includes(path))return "ROOMS";
  if(["details.facilities","details.guestRating","details.guestRatingScale","details.officialStarRating","details.boardOptions","details.facts"].includes(path))return "GUEST";
  if(["details.channels","details.hotelInventoryMode","commercial.hotelAllotmentContractReference"].includes(path))return "CHANNELS";
  if(path==="publication.owner")return "AUDIT";
  if(path.startsWith("catalog.")||["name","code","parentEntityId","details.address","details.checkinTime","details.checkoutTime"].includes(path))return "MASTER";
  return hotelSections.some(([id])=>id===section)?section:"MASTER";
}
function hotelFieldGaps(record,requirements){
  return requirements.filter(group=>!group.some(path=>{
    let value=getPath(record,path);
    if(path==="details.address"&&value&&typeof value==="object")value=[value.line1,value.lineOne,value.addressLine1,value.street].find(v=>typeof v==="string"&&v.trim());
    return typeof value==="string"?!!value.trim():Number.isFinite(value);
  })).map(group=>group[0]);
}
function hotelChecks({draft,requirements,directory,geography,review}){
  const r=draft.record,d=r.details||{},rows=draft.localizedContent||[],cat=draft.catalog||{};
  const labels={name:"Hotel name",code:"System code",parentEntityId:"Choose a destination or area","details.address":"Street address","details.checkinTime":"Check-in time","details.checkoutTime":"Check-out time"};
  const checks=hotelFieldGaps(r,requirements).map(path=>({section:"MASTER",path,label:labels[path]||prettyKey(path),kind:"Required"}));
  const add=(section,path,label,kind="Review",language="")=>checks.push({section,path,label,kind,language});
  const other=directory.filter(item=>item.record.id!==r.id);
  if(r.code&&other.some(item=>text(item.record.code).trim().toUpperCase()===text(r.code).trim().toUpperCase()))
    add("MASTER","code","Another record uses this code");
  if(r.parentEntityId){
    const parent=geography.find(row=>row.id===r.parentEntityId);
    if(!parent||parent.active===false||parent.status==="ARCHIVED")add("MASTER","parentEntityId","Review the saved destination");
    const match=other.find(item=>r.name&&item.nameKey===hotelSearchKey(r.name)&&item.record.parentEntityId===r.parentEntityId);
    if(match)add("MASTER","name","Same name and destination as "+match.record.code+". Check for a duplicate.");
  }
  if(cat.catalogType==="SKANDI_COLLECTION"){
    if(!["SELECT","SIGNATURE","EXCELSIOR"].includes(cat.partnerTier))add("MASTER","catalog.partnerTier","Choose a collection tier");
    if(cat.validFrom&&cat.validTo&&cat.validFrom>cat.validTo)add("MASTER","catalog.validTo","Check the collection dates","Before saving");
  }
  for(const language of Object.keys(review).filter(code=>review[code]))add("CMS","localized","Confirm the "+language+" translation","Before saving",language);
  const english=rows.find(row=>text(row.language).toUpperCase()==="EN");
  if(!english||!text(normalizeLocalized(english).fullDescription).trim())add("CMS","localized","Write the English description","Content","EN");
  const photos=(draft.media||[]).map(normalizeMedia).filter(m=>roomPhotoCandidate(m)&&!roomMediaLink(m));
  for(const [role,label] of [["HERO","hero image"],["CARD","hotel card image"]]){
    if(!photos.some(m=>m.role===role))add("MEDIA","media","Choose a "+label,"Photos");
  }
  if(!d.rooms?.length)add("ROOMS","details.rooms","Add or import rooms","Rooms");
  else{
    const missing=d.rooms.filter(room=>!Number.isSafeInteger(Number(room.maxGuests))||Number(room.maxGuests)<1).length;
    if(missing)add("ROOMS","details.rooms","Confirm maximum guests for "+missing+(missing===1?" room":" rooms"),"Rooms");
  }
  if(!d.hotelInventoryMode)add("CHANNELS","details.hotelInventoryMode","Choose who controls availability","Distribution");
  if(d.hotelInventoryMode==="PROVIDER"&&!d.channels?.some(c=>c.active!==false&&text(c.propId).trim()))
    add("CHANNELS","details.channels","Link a supplier property","Distribution");
  return checks;
}
function HotelChecklist({checks,onLocate,requirements}){
  const [expanded,setExpanded]=useState(false);
  const missing=checks.filter(c=>c.kind==="Required").length;
  const primary=checks.find(c=>c.kind==="Before saving")||checks[0];
  return html`<div className="hd-checks">
    <div className="hd-progress">
      <button type="button" className="hd-summary" aria-expanded=${expanded} onClick=${()=>setExpanded(v=>!v)}>
        ${requirements.length?html`<progress max=${requirements.length} value=${requirements.length-missing} aria-label="Required fields filled"></progress>`:null}
        ${requirements.length?(requirements.length-missing)+" / "+requirements.length+" required":"Setup"} · ${checks.length} to review ${expanded?"▴":"▾"}
      </button>
      ${primary?html`<button className="hd-next" type="button" onClick=${()=>{setExpanded(false);onLocate(primary)}}>Next · ${primary.label} →</button>`:html`<small>Run Validate to check publication.</small>`}
    </div>
    ${expanded?html`<div className="hd-tasks">
      <p>Required fields come from Inventory Control. Content and room suggestions are optional. Run Validate before publishing.</p>
      ${checks.map(c=>html`<button type="button" key=${c.label} onClick=${()=>{setExpanded(false);onLocate(c)}}><span>${c.kind}</span>${c.label} →</button>`)}
    </div>`:null}
  </div>`;
}

function hotelRoomIndex(rooms,sells,media){
  return rooms.map((room,index)=>{
    const photos=roomMediaRows(media,room,sells);
    const configurations=sells.filter(s=>physicalRoomFor(rooms,s.physId)===room);
    const occupancy=Number.isSafeInteger(Number(room.maxGuests))&&Number(room.maxGuests)>0;
    return {index,room,photos:photos.length,configurations:configurations.length,occupancy,
      search:hotelSearchKey([room.name,room.code,room.nuiteeRoomId,room.bedType,...configurations.map(c=>c.name)].join(" "))};
  });
}
function HotelRoomFinder({rooms,sells,media,index,select}){
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("");
  const rows=useMemo(()=>hotelRoomIndex(rooms,sells,media),[rooms,sells,media]);
  const term=hotelSearchKey(query);
  const visible=rows.filter(r=>r.search.includes(term)&&(!filter||(filter==="occupancy"?!r.occupancy:!r[filter])));
  return html`<div className="hd-room">
    <div className="hd-room-tools">
      <input className="input" type="search" aria-label="Find a room" placeholder="Room, code, bed or Nuitée room ID" value=${query} onInput=${e=>setQuery(e.target.value)}/>
      <select className="select" aria-label="Room review" value=${filter} onChange=${e=>setFilter(e.target.value)}>
        <option value="">All rooms</option><option value="occupancy">Capacity missing</option><option value="photos">Missing photos</option><option value="configurations">No selling configuration</option>
      </select>
    </div>
    <div className="hd-room-list">
      ${visible.map(r=>html`<button type="button" key=${r.index} aria-pressed=${r.index===index} onClick=${()=>select(r.index)}>
        <b>${r.room.name||"New room"}</b><span>${r.room.code||"No code"}</span><span>${r.occupancy?"Max "+r.room.maxGuests:"Check capacity"}</span>
        <span>${r.photos} ${r.photos===1?"photo":"photos"}</span><span>${r.configurations} ${r.configurations===1?"selling option":"selling options"}</span>
      </button>`)}
    </div>
    ${!visible.length?html`<p>No matches. The room being edited stays selected.</p>`:null}
  </div>`;
}

// Swap placement roles only. Keep room links, storage identity and editorial metadata on their original assets.
function hotelDisplayPhoto(row){
  return roomPhotoCandidate(row)&&!roomMediaLink(row)&&!row.language&&isManualMedia(row)&&["GALLERY","CARD","HERO"].includes(row.role);
}
function hotelPhotoSwap(rows,index,role){
  const formatted=rows.map(normalizeMedia),source=formatted[index];
  if(!source||!hotelDisplayPhoto(source)||!["HERO","CARD"].includes(role)||role===source.role)return rows;
  const matches=formatted.filter(m=>!m.language&&m.active!==false&&m.role===role);
  if(matches.length>1||matches.some(row=>!hotelDisplayPhoto(row)))return rows;
  const occupant=matches[0];
  const target=occupant?source.role:"GALLERY";
  if(occupant&&formatted.some((item,i)=>i!==index&&item.active!==false&&item.role===target&&
    (target!=="GALLERY"||item.url===occupant.url||item.assetId&&item.assetId===occupant.assetId)))return rows;
  return rows.map((row,i)=>{
    const next=i===index?role:formatted[i]===occupant?target:"";
    return next?{...row,role:next,...(row.payload?.role?{payload:{...row.payload,role:next}}:{})}:row;
  });
}
function HotelPhotoBoard({media,setDraft,setToast}){
  const items=media.map((row,index)=>({row,index})).filter(({row})=>hotelDisplayPhoto(row));
  if(!items.length)return null;
  function place(index,role){
    const rows=hotelPhotoSwap(media,index,role);
    if(rows===media){setToast("Review conflicting placements in the media editor before moving this photo.",true);return}
    setDraft(old=>({...old,media:old.media.map((row,i)=>rows[i]===media[i]?row:rows[i])}));
  }
  return html`<section className="hd-photos">
    <h2>Hotel photography</h2>
    <p>Choose a hero for the hotel page and a card for search results. The previous image moves into the selected photo’s place. Manage room images under Rooms & rates.</p>
    <div className="hd-photo-grid">${items.map(({row,index})=>html`<figure key=${index}>
      <${NuiteePhotoPreview} key=${row.url} photo=${row} alt=${row.altText||"Hotel photo"}/>
      <figcaption>${prettyKey(row.role)} · ${row.caption||row.altText||"Image "+(index+1)}</figcaption>
      <div>${["HERO","CARD"].map(role=>html`<button type="button" key=${role} className="btn small"
        disabled=${row.role===role} onClick=${()=>place(index,role)}>${row.role===role?"Current":"Set"} ${role.toLowerCase()}</button>`)}</div>
    </figure>`)}</div>
  </section>`;
}


// The asset service identifies a use by its asset, record, role and field.
async function registerHotelMedia(saved){
  const unique=new Map();
  for(const row of saved.media||[]){
    const assetId=row.payload?.assetId||row.assetId,usageRole=row.role||"MEDIA";
    if(assetId)unique.set(JSON.stringify([assetId,usageRole]),{assetId,usageRole});
  }
  const uses=Array.from(unique.values());
  let failed=0;
  for(let i=0;i<uses.length;i+=2){
    const pair=uses.slice(i,i+2);
    const results=await Promise.allSettled(pair.map(async use=>request("INVENTORY_ASSET_REGISTER_USAGE",{
      ...use,system:"Inventory Control",recordType:"HOTEL",recordId:saved.record.id,fieldName:"inventory_media_assets"
    })));
    failed+=results.filter(r=>r.status==="rejected"||r.value?.ok===false).length;
  }
  return failed;
}

function PDPropertyWorkspace({bundle,boot,directory=[],startImport=false,importHint="",leaveGuard,onClose,onSaved,setBusy,setToast,initialSection,initialField,openRelated,draftStore}){
  const [draft,setDraft]=useState(()=>{
    const next=hydrateHierarchy(bundle,boot.records);
    if(Array.isArray(next.record.details?.sellingRooms)){
      next.record.details.sellingRooms=next.record.details.sellingRooms.map(room=>sellingRoomKey(room)?room:{...room,id:newId()});
    }
    return next;
  });
  const savedMedia=useRef(JSON.stringify(draft.media));
  const savedRecord=useRef(clone(draft.record));
  const savedDraft=useRef(clone(draft));
  const [validation,setValidation]=useState(null);
  const [fieldFocus,setFieldFocus]=useState(initialField||"");
  const [jump,setJump]=useState(0);
  const [selectedRoom,setSelectedRoom]=useState(0);
  const [tab,changeTab]=useState(()=>hotelSection(initialSection,initialField||""));
  const workspace=useRef(null),body=useRef(null);
  const point=path=>({"data-hotel-field":path});
  function setTab(id){setFieldFocus("");changeTab(id)}
  function locate(issue){
    const path=issue.path||issue.fieldPath||"";
    if(issue.language)setLang(issue.language);
    changeTab(hotelSection(issue.section,path));setFieldFocus(path);setJump(n=>n+1);
  }
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      const root=body.current;
      if(!root)return;
      root.scrollTop=0;
      const main=workspace.current?.closest(".main");
      if(main)main.scrollTop=Math.max(0,main.scrollTop+workspace.current.getBoundingClientRect().top-main.getBoundingClientRect().top-10);
      if(!fieldFocus)return;
      const block=Array.from(root.querySelectorAll("[data-hotel-field]")).find(el=>el.dataset.hotelField===fieldFocus);
      if(!block)return;
      const target=fieldFocus==="parentEntityId"?[...block.querySelectorAll("select:not(:disabled)")].at(-1):
        block.querySelector("input:not(:disabled),textarea:not(:disabled),select:not(:disabled)");
      block.classList.add("hd-jump");
      target?.focus({preventScroll:true});
      (target||block).scrollIntoView({block:"center",inline:"nearest"});
    });
    return ()=>{cancelAnimationFrame(frame);body.current?.querySelector(".hd-jump")?.classList.remove("hd-jump")};
  },[tab,fieldFocus,jump]);
  useEffect(()=>{setValidation(null)},[draft]);

  const [lang,setLang]=useState("EN");
  const [translationBusy,setTranslationBusy]=useState(false);
  const [translationReview,setTranslationReview]=useState({});
  const recovery=useInventoryDraftRecovery(draftStore,draft,savedDraft,setDraft,translationReview,setTranslationReview,()=>{setValidation(null)});

  const [auditRows,setAuditRows]=useState([]);
  const [auditError,setAuditError]=useState("");
  const [auditLoading,setAuditLoading]=useState(false);
  const rec=draft.record;
  const d=rec.details||{};
  const catalog=draft.catalog||{};
  const channels=Array.isArray(d.channels)?d.channels:[];
  const mappings=Array.isArray(d.mappings)?d.mappings:[];
  const facilities=Array.isArray(d.facilities)?d.facilities:[];
  const facts=Array.isArray(d.facts)?d.facts:[];
  const media=(draft.media||[]).map(normalizeMedia);
  const languages=[...new Set(["EN",...(boot.languages||[]),"SV","NO","DA","FI"].map(x=>String(x).toUpperCase()))];
  const localized=(draft.localizedContent||[]).map(normalizeLocalized);
  const en=localized.find(x=>x.language==="EN")||normalizeLocalized({language:"EN"});
  const current=localized.find(x=>x.language===lang)||normalizeLocalized({language:lang});
  const geography=(boot.records||[]).filter(x=>GEOGRAPHY.includes(x.entityType));
  const airports=(boot.records||[]).filter(x=>x.entityType==="AIRPORT");

  const byPlace=new Map(geography.map(item=>[item.id,item]));
  const ancestors=[];
  for(let place=byPlace.get(rec.parentEntityId);place&&!ancestors.includes(place)&&ancestors.length<6;place=byPlace.get(place.parentEntityId))ancestors.push(place);
  const city=ancestors.find(item=>item.entityType==="CITY"||item.entityType==="DESTINATION");
  const country=ancestors.find(item=>item.entityType==="COUNTRY");
  const brandId=(draft.relations||[]).map(normalizeRelation).find(row=>row.relationType==="BRAND"&&row.active!==false)?.targetEntityId||d.brandId;
  const brand=(boot.records||[]).find(row=>row.id===brandId&&row.entityType==="BRAND");
  function setGeoParent(id){
    setDraft(old=>{
      return withCanonicalParent(old,id,geography);
    });
  }
  const airportOptions=[{value:"",label:"Choose..."},...airports.map(x=>({value:x.id,label:`${x.code||""} ${x.name}`}))];
  function update(path,value){setDraft(old=>{const next=clone(old);setPath(next.record,path,value);return next})}
  function setDetails(name,val){update(`details.${name}`,val)}
  function setCatalog(name,val){setDraft(old=>({...old,catalog:{...(old.catalog||{}),...(name==="partnerTier"?{catalogType:val?"SKANDI_COLLECTION":"NONE",clearLegacyTier:!val}:{}),[name]:val}}))}
  function setLangValue(name,val){setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);if(i<0){next.localizedContent.push(normalizeLocalized({language:lang}));i=next.localizedContent.length-1;}next.localizedContent[i]={...next.localizedContent[i],[name]:val};if(lang==="EN"&&(name==="seoTitle"||name==="seoDescription"))next.record.seo={...(next.record.seo||{}),[name==="seoTitle"?"title":"description"]:val};return next});if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])))}
  function setLangArray(name,position,value,action="set"){
    setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];
      let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);
      if(i<0){next.localizedContent.push(normalizeLocalized({language:lang}));i=next.localizedContent.length-1;}
      const row=normalizeLocalized(next.localizedContent[i]);const items=[...(Array.isArray(row[name])?row[name]:[])];
      if(action==="add")items.push("");else if(action==="drop")items.splice(position,1);else items[position]=value;
      row[name]=items;next.localizedContent[i]=row;return next});
    if(lang==="EN")setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));
  }
  const englishEditable=lang==="EN";
  function generateEnglishDraft(){
    const hotelName=text(rec.name).trim();
    if(!hotelName){setToast("Enter the property name before preparing English content.",true);return}
    const location=[text(d.city).trim(),text(d.countryName||d.country).trim()].filter(Boolean).join(", ");
    const featureList=Array.isArray(d.facilities)?d.facilities.filter(x=>typeof x==="string"&&x.trim()).slice(0,5):[];
    const base=location?`${hotelName} is located in ${location}.`:`${hotelName} is a hotel.`;
    const amenities=featureList.length?` Facilities include ${featureList.join(", ")}.`:"";
    const shortDescription=base+amenities;
    const operations=[d.checkinTime?`Check-in: ${d.checkinTime}.`:"",d.checkoutTime?`Check-out: ${d.checkoutTime}.`:""].filter(Boolean).join(" ");
    const title=hotelName;
    const seoTitle=`${hotelName.slice(0,44)} | SKANDI Travels`;
    const seoDescription=`${hotelName}${location?` in ${location}`:""}. ${featureList.length?`Facilities: ${featureList.join(", ")}.`:"View property details with SKANDI TRAVELS."}`.slice(0,160);
    const suggested={title,shortDescription,fullDescription:[shortDescription,operations].filter(Boolean).join("\n\n"),seoTitle:seoTitle.slice(0,60),seoDescription};
    const englishFields=Object.keys(suggested);
    setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let i=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()==="EN");if(i<0){next.localizedContent.push(normalizeLocalized({language:"EN"}));i=next.localizedContent.length-1}
      const row=normalizeLocalized(next.localizedContent[i]);for(const key of englishFields){if(!text(row[key]).trim())row[key]=suggested[key]}next.localizedContent[i]=row;return next});
    setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));
    setToast("English draft prepared from recorded property information. Review the content before translating.");
  }
  async function translateFromEN(fillMissing){
    if(lang==="EN")return;
    const source=normalizeLocalized((draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()==="EN")||{});
    const existing=normalizeLocalized((draft.localizedContent||[]).find(x=>String(x.language).toUpperCase()===lang)||{language:lang});
    const input=inventoryTranslationInput(source,existing,fillMissing);
    if(!TRANSLATABLE_FIELDS.some(field=>hasLocalizedText(source[field]))){setToast("Enter or generate English property content first.",true);return}
    if(!Object.keys(input).length){setToast(`All eligible ${lang} fields already contain text.`);return}
    if(fillMissing!==true&&Object.keys(input).some(field=>hasLocalizedText(existing[field]))){
      if(!confirm(`Replace the current ${lang} text with a new translation from English? Manual edits in that language will be overwritten.`))return;
    }
    try{
      setTranslationBusy(true);
      setBusy(`Generating ${lang} content…`);
      const result=await request("INVENTORY_V9_TRANSLATE_HOTEL_CONTENT",{entityType:"HOTEL",targetLanguage:lang,source:input});
      if(result?.ok!==true||result.targetLanguage!==lang||!result.translated||result.reviewRequired!==true)throw new Error("Language generation did not return complete content.");
      const translated=result.translated;
      if(!Object.keys(input).every(key=>Object.prototype.hasOwnProperty.call(translated,key)))throw new Error("Some property content was not translated.");
      setDraft(old=>{const next=clone(old);if(!Array.isArray(next.localizedContent))next.localizedContent=[];let index=next.localizedContent.findIndex(x=>String(x.language).toUpperCase()===lang);
        const updated=mergeInventoryTranslation(normalizeLocalized(index>=0?next.localizedContent[index]:{language:lang}),input,translated,fillMissing);
        if(index<0)next.localizedContent.push(updated);else next.localizedContent[index]=updated;return next});
      setTranslationReview(old=>({...old,[lang]:true}));
      setToast(`${lang} content generated. Review names, facts and wording, then save the property.`);
    }catch(error){setToast(error?.message||"Language generation could not be completed.",true)}
    finally{setBusy("");setTranslationBusy(false)}
  }
  function editDetailRow(key,index,name,value){setDraft(old=>{const next=clone(old);const rows=Array.isArray(next.record.details?.[key])?next.record.details[key]:[];next.record.details[key]=rows.map((v,i)=>i===index?{...v,[name]:value}:v);return next})}
  function editPhysicalRoomCode(index,code){
    setDraft(old=>renameRoomWithPhotos(old,index,code,newId));
  }
  function appendDetailRow(key,row){setDetails(key,[...(Array.isArray(d[key])?d[key]:[]),row])}
  function dropDetailRow(key,index){setDetails(key,(Array.isArray(d[key])?d[key]:[]).filter((_,i)=>i!==index))}
  function newId(){return (typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():`PD-${Date.now()}-${Math.random().toString(36).slice(2,12)}`}
  const dirty=JSON.stringify(draft)!==JSON.stringify(savedDraft.current)||Object.values(translationReview).some(Boolean);
  async function archiveProperty(){
    if(!rec.id||rec.status==="ARCHIVED")return;
    if(dirty){setToast("Save or discard the current edits before archiving.",true);return}
    try{
      setBusy("Checking archive impact…");if(!(await confirmInventoryImpact(savedRecord.current,"Archive")))return;
      setBusy("Archiving property…");
      const result=await request("INVENTORY_V9_ARCHIVE_RECORD",{id:rec.id,entityType:"HOTEL",bundleRevision:draft.bundleRevision});
      if(result?.ok!==true)throw new Error("The property could not be archived.");
      setToast("Property archived.");
      await onSaved?.({id:rec.id,entityType:"HOTEL",status:"ARCHIVED"});
      onClose();
    }catch(error){setToast(error.message||"Property archive failed.",true)}
    finally{setBusy("")}
  }
  async function save(mode="save"){
    if(mode==="unpublish"&&dirty){setToast("Save or discard current edits before unpublishing.",true);return}
    const pendingLanguage=Object.keys(translationReview).find(language=>translationReview[language]);
    if(pendingLanguage){locate({section:"CMS",path:"localized",language:pendingLanguage});setToast("Review and confirm generated translations before saving the property.",true);return;}
    try{
      if(mode!=="unpublish")validateEditorChanges(draft,savedDraft.current);
      setBusy(mode==="validate"||mode==="publish"?"Validating property…":"Saving property…");
      const payload=clone(draft);
      if(rec.id&&JSON.stringify(draft.media)===savedMedia.current)delete payload.media;
      const english=(payload.localizedContent||[]).map(normalizeLocalized).find(row=>row.language==="EN");
      if(english){payload.record.seo={...(payload.record.seo||{}),...(english.seoTitle?{title:english.seoTitle}:{}),...(english.seoDescription?{description:english.seoDescription}:{})};}
      payload.record.details={...(payload.record.details||{})};
      for(const key of ["logoLockupUrl","logoSymbolUrl","logoUrl","logoIconUrl","heroImageUrl","imageUrl","mediaAssets","media_assets"])delete payload.record.details[key];
      if(!payload.catalog)payload.catalog={catalogType:"NONE",partnerTier:"",searchable:false,featured:false,homepageFeatured:false,searchPriority:100,searchKeywords:[],marketCodes:["ALL"],salesChannels:["WEB"],active:true};
      if((mode==="save"||mode==="validate")&&payload.record.status==="PUBLISHED"&&savedRecord.current.status!=="PUBLISHED")payload.record.status="REVIEW";
      if(mode==="unpublish"){payload.record.status="HIDDEN";payload.record.customerVisible=false;}
      if(mode==="publish"){payload.record.status="PUBLISHED";payload.record.customerVisible=true;}
      if(mode==="validate"||mode==="publish"){
        const check=await request("INVENTORY_V9_VALIDATE_BUNDLE",{bundle:payload});
        setValidation(check);
        locate({section:check?.valid===true?tab:"AUDIT"});
        if(check?.valid!==true)return;
        if(mode==="validate"||!confirm("Publication validation passed. Publish this property? Booking availability and catalog search remain separate."))return;
      }
      if(mode==="unpublish"&&!await confirmInventoryImpact(savedRecord.current,"Unpublish"))return;
      if(inventoryImpactNeeded(savedRecord.current,payload.record)&&mode!=="unpublish"&&!(await confirmInventoryImpact(savedRecord.current,"Save identity or location changes for")))return;
      const response=await request("INVENTORY_V9_SAVE_BUNDLE",{bundle:payload});
      if(response?.ok!==true||!response?.bundle?.record?.id)throw new Error("The property could not be saved.");
      const saved=response.bundle;
      recovery.saved();savedDraft.current=clone(saved);savedMedia.current=JSON.stringify(saved.media);
      savedRecord.current=clone(saved.record);
      const assetUsageFailed=await registerHotelMedia(saved);
      setDraft(clone(saved));
      setValidation(null);
      const warnings=[...(response.warnings||[]),...(assetUsageFailed?["Asset usage registration failed."]:[])];setToast(warnings.length?"Property saved. "+warnings.join(" "):"Property saved.",warnings.length>0);
      await onSaved?.(saved.record);
    }catch(err){setToast(err.message||"Property save failed.",true)}finally{setBusy("")}
  }
  async function getAudit(){if(!rec.id){setAuditRows([]);return;}setAuditLoading(true);setAuditError("");try{const r=await request("INVENTORY_V9_GET_AUDIT",{entityId:rec.id,limit:300});const events=Array.isArray(r.audit)?r.audit:[];setAuditRows(events.filter(a=>String(a.entityId||a.recordId||"")===String(rec.id)))}catch(err){setAuditError(err.message)}finally{setAuditLoading(false)}}
  useEffect(()=>{if(tab==="AUDIT")getAudit()},[tab,rec.id]);
  const addressIsObject=!!(d.address&&typeof d.address==="object"&&!Array.isArray(d.address));
  const addressText=addressIsObject?(d.address.line1||d.address.lineOne||d.address.addressLine1||d.address.street||""):d.address||"";
  const setAddress=v=>addressIsObject?update("details.address.line1",v):setDetails("address",v);
  const distKm=d.distanceToAirport??"";
  const miles=distKm===""?"":Number.isFinite(Number(distKm))?(Number(distKm)*0.621371).toFixed(2):"";
  const status=rec.status||"DRAFT";
  const facilityGroups=[{name:"Wellness",items:["Pool","Spa","Gym","Sauna"]},{name:"Business",items:["Meeting Rooms","Co-working Space"]},{name:"Logistics",items:["EV Charging","Parking","Free Wi-Fi","Restaurant","Pet Friendly"]}];
  const facilityKey=value=>{const key=text(value).toLowerCase().replace(/[^a-z0-9]/g,"");return key==="freewifi"?"wifi":key};
  const hasFacility=name=>facilities.some(value=>facilityKey(value)===facilityKey(name));
  const knownFacility=value=>facilityGroups.some(group=>group.items.some(name=>facilityKey(name)===facilityKey(value)));
  const published=rec.status==="PUBLISHED";
  const locName=(id)=>((boot.records||[]).find(x=>x.id===id)?.name)||"";
  const renderNuitee=()=>boot.nuiteePropertyImport===true?html`<${NuiteePropertyImport} startImport=${startImport} importHint=${importHint} directory=${directory} draft=${draft} makeId=${newId} geography=${geography}
    apply=${(next,changes)=>{
      setDraft(next);setValidation(null);
      if(changes.some(c=>c.path.startsWith("en.")))setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));
    }}/>`:null;
  const renderMaster=()=>html`<div className="card panel">
    <${PDSection} title="Property details" first=${true}>
      <div className="formgrid three">
        <div ...${point("code")}><${PDField} label="System Code" value=${rec.code} onChange=${v=>update("code",v)} help="Unique property code"/></div>
        <div ...${point("name")}><${PDField} label="Hotel name" value=${rec.name} onChange=${v=>update("name",v)}/></div>
        <${PDField} label="Brand" value=${brand?.name||d.brand||""} disabled=${true} help="Select the hotel chain under Related inventory."/>
        <${PDField} label="Property Type" type="select" options=${ENUM.propertyType} value=${d.propertyType||""} onChange=${v=>setDetails("propertyType",v)}/>
        <div ...${point("catalog.partnerTier")}><${PDField} label="Catalog collection tier" help="Optional SKANDI Collection placement." type="select" options=${[{value:"",label:"None"},...["SELECT","SIGNATURE","EXCELSIOR"].map(value=>({value,label:value[0]+value.slice(1).toLowerCase()})),...(!["","SELECT","SIGNATURE","EXCELSIOR"].includes(hotelTierForDisplay("",catalog.partnerTier))?[{value:hotelTierForDisplay("",catalog.partnerTier),label:`Previous value: ${hotelTierForDisplay("",catalog.partnerTier)} — review`,disabled:true}]:[])]} value=${catalog.catalogType==="SKANDI_COLLECTION"?hotelTierForDisplay("",catalog.partnerTier):""} onChange=${v=>setCatalog("partnerTier",v)}/></div>
        <${PDField} label="Settlement Currency" type="select" options=${[{value:"",label:"Not recorded"},...ENUM.currency]} value=${rec.commercial?.currency||""} onChange=${v=>update("commercial.currency",v)}/>
        <${PDField} label="URL Slug" value=${rec.slug||""} onChange=${v=>update("slug",v)} help="Blank = generated from the hotel name"/>
        <${PDField} label="Public ID" value=${rec.publicId||""} disabled=${true} help="Assigned by SKANDI TRAVELS"/>
        <${PDField} label="Status" type="select" options=${[...new Set(["DRAFT","REVIEW",status])]} value=${status} disabled=${!["DRAFT","REVIEW"].includes(savedRecord.current.status)} onChange=${v=>update("status",v)}/>
      </div>
    </${PDSection}>
    ${hotelTierForDisplay(d.skandiTier,"")&&(!catalog.partnerTier||catalog.catalogType!=="SKANDI_COLLECTION"||hotelTierForDisplay(d.skandiTier,"")!==catalog.partnerTier)?html`<div className="notice warn">Earlier property tier: ${prettyKey(hotelTierForDisplay(d.skandiTier,""))}. Confirm the catalog placement. <button className="btn small" onClick=${()=>setCatalog("partnerTier",hotelTierForDisplay(d.skandiTier,""))}>Use earlier tier</button><button className="btn small" onClick=${()=>setCatalog("partnerTier",catalog.catalogType==="SKANDI_COLLECTION"?catalog.partnerTier||"":"")}>Keep current placement</button></div>`:null}
    ${catalog.catalogType==="SKANDI_COLLECTION"?html`<${PDSection} title="Catalog placement"><div className="formgrid three"><${MarketSelector} value=${catalog.marketCodes} onChange=${v=>setCatalog("marketCodes",v)}/><${Field} label="Catalog valid from" type="date" value=${catalog.validFrom||""} onChange=${v=>setCatalog("validFrom",v)}/><div ...${point("catalog.validTo")}><${Field} label="Catalog valid to" type="date" value=${catalog.validTo||""} onChange=${v=>setCatalog("validTo",v)}/></div><${Toggle} label="Searchable" value=${catalog.searchable===true} onChange=${v=>setCatalog("searchable",v)}/><${Toggle} label="Featured" value=${catalog.featured===true} onChange=${v=>setCatalog("featured",v)}/><${Toggle} label="Homepage Featured" value=${catalog.homepageFeatured===true} onChange=${v=>setCatalog("homepageFeatured",v)}/><small className="full">Search priority is calculated by the existing catalog ranking engine.</small></div></${PDSection}>`:null}
    <${PDSection} title="Arrival & departure">
      <div className="formgrid three"><div ...${point("details.checkinTime")}><${PDField} label="Check-in Time" type="time" value=${d.checkinTime||""} onChange=${v=>setDetails("checkinTime",v)}/></div><div ...${point("details.checkoutTime")}><${PDField} label="Check-out Time" type="time" value=${d.checkoutTime||""} onChange=${v=>setDetails("checkoutTime",v)}/></div><${PDField} label="Minimum check-in age" type="number" value=${d.minimumCheckinAge??""} onChange=${v=>setDetails("minimumCheckinAge",v)}/></div>
    </${PDSection}>
    <${PDSection} title="Location">
      <div ...${point("parentEntityId")}><${GeographicParentPicker} record=${rec} records=${geography} legalParents=${GEOGRAPHY} onChange=${setGeoParent} help="Choose the closest area, city, region, state or country for this property."/></div>
      <div className="formgrid">
        <div>

          <div className="formgrid" style=${{marginTop:"12px"}}><div ...${point("details.address")}><${PDField} label="Address" value=${addressText} onChange=${setAddress}/></div><${PDField} label="City" value=${city?.name||d.city||""} disabled=${Boolean(city)} onChange=${v=>setDetails("city",v)}/></div>
          <div className="formgrid" style=${{marginTop:"12px"}}><${PDField} label="Postal Code" value=${d.postalCode||""} onChange=${v=>setDetails("postalCode",v)}/><${PDField} label="Country" value=${country?.name||d.countryName||d.country||""} disabled=${Boolean(country)} onChange=${v=>setDetails("countryName",v)}/></div>
          <div className="formgrid" style=${{marginTop:"12px"}}><${PDField} label="Nearest Airport" type="select" value=${d.nearestAirportId||""} options=${airportOptions} onChange=${v=>setDetails("nearestAirportId",v)}/><${PDField} label="Transfer Time (Min)" type="number" value=${d.transferTimeMinutes??""} onChange=${v=>setDetails("transferTimeMinutes",v)}/></div>
          <div className="pd-field-row" style=${{marginTop:"12px"}}><${PDField} label="Distance to Airport (km)" type="number" value=${distKm} onChange=${v=>setDetails("distanceToAirport",v)}/><span style=${{fontSize:"10px",flex:"0 0 auto"}}>⇄</span><${PDField} label="Distance (mi)" type="number" value=${miles} onChange=${v=>setDetails("distanceToAirport",v===""?null:Number(v)/0.621371)}/></div>
          ${Number(distKm)>25&&!d.transferTimeMinutes?html`<div className="notice warn" style=${{marginTop:"8px"}}>Distance exceeds 25 km. Confirm transfer information.</div>`:null}
        </div>
        <div><div className="pd-field-row"><${PDField} label="Latitude" type="number" value=${d.latitude??""} onChange=${v=>setDetails("latitude",v)}/><${PDField} label="Longitude" type="number" value=${d.longitude??""} onChange=${v=>setDetails("longitude",v)}/></div><${PDPropertyMap} latitude=${d.latitude} longitude=${d.longitude} onCoordinates=${(latitude,longitude)=>setDraft(old=>{const next=clone(old);next.record.details={...(next.record.details||{}),latitude,longitude};return next})}/></div>
      </div>
    </${PDSection}>

    <${PDSection} title="Related inventory">
      <${RelationPanel} draft=${draft} setDraft=${setDraft} records=${boot.records||[]} openRelated=${openRelated?row=>{if(confirm("Open related record? Existing-property edits may be recovered in this staff session if the saved bundle is unchanged. New properties are not retained."))openRelated({id:row.id,type:row.entityType})}:undefined}/></${PDSection}>
  </div>`;
  const renderGuest=()=>html`<div className="card panel">
    <${PDSection} title="Facilities & ratings" first=${true}>
      <div className="formgrid four"><div ...${point("details.officialStarRating")}><${PDField} label="Star Rating" type="number" value=${d.officialStarRating??""} onChange=${v=>setDetails("officialStarRating",v)}/></div><${PDField} label="Editorial Rating" type="number" value=${d.skandiRating??""} onChange=${v=>setDetails("skandiRating",v)}/><div ...${point("details.guestRating")}><${PDField} label="Guest Rating" type="number" max=${Number(d.guestRatingScale)===5?5:10} value=${d.guestRating??""} onChange=${v=>setDetails("guestRating",v)}/>
        <${PDField} label="Guest rating scale" type="select" options=${[{value:"",label:"Unknown"},{value:"5",label:"Out of 5"},{value:"10",label:"Out of 10"}]} value=${text(d.guestRatingScale)} onChange=${v=>setDetails("guestRatingScale",numOrNull(v))}/></div><${PDField} label="Review Count" type="number" value=${d.reviewCount??""} onChange=${v=>setDetails("reviewCount",v)}/></div>
      <div className="notice" style=${{marginTop:"12px"}}>Enable facilities. Assign one HERO facility for primary display.</div>
      <div className="formgrid three">${facilityGroups.map(group=>html`<div><div className="sectiontitle">${group.name}</div>${group.items.map(name=>html`<label className="pd-check-row"><input type="checkbox" checked=${hasFacility(name)} onChange=${()=>{const active=hasFacility(name);setDetails("facilities",active?facilities.filter(x=>facilityKey(x)!==facilityKey(name)):[...facilities,name]);if(active&&facilityKey(d.heroFacility)===facilityKey(name))setDetails("heroFacility","")}}/><span>${name}</span>${hasFacility(name)?html`<button className=${`btn small ${facilityKey(d.heroFacility)===facilityKey(name)?"cyan":""}`} type="button" onClick=${e=>{e.preventDefault();setDetails("heroFacility",name)}}>HERO</button>`:null}</label>`)}</div>`)}</div>
      <div><${PDField} label="Official website" type="url" value=${d.website||""} onChange=${v=>setDetails("website",v)}/></div>
      <${ListField} label="Other Facilities — one per line" value=${facilities.filter(x=>!knownFacility(x))} onChange=${v=>setDetails("facilities",[...facilities.filter(knownFacility),...v])}/>
    </${PDSection}>
    <${PDSection} title="Policies & Operational Facts">
      <div className="formgrid three"><div><${BoardPlanSelector} value=${d.boardOptions} onChange=${v=>setDetails("boardOptions",v)}/></div><${PDField} label="Pets Allowed" type="select" options=${[{value:"",label:"Not specified"},{value:"true",label:"Yes"},{value:"false",label:"No"}]} value=${typeof d.petsAllowed==="boolean"?String(d.petsAllowed):""} onChange=${v=>setDetails("petsAllowed",v===""?null:v==="true")}/><${PDField} label="Smoking Policy" type="select" options=${ENUM.smokingPolicy} value=${d.smokingPolicy||""} onChange=${v=>setDetails("smokingPolicy",v)}/></div>
      <div className="smartgroup" style=${{marginTop:"12px"}}><div className="smarttitle"><span>Hotel Facts</span><button className="btn small" onClick=${()=>appendDetailRow("facts",{label:"",value:""})}>+ APPEND FACT</button></div>
        ${facts.length?html`<div className="smartlist">${facts.map((f,i)=>html`<div className="smartrow"><div className="formgrid"><${PDField} label="Label" value=${f.label||""} onChange=${v=>editDetailRow("facts",i,"label",v)}/><${PDField} label="Value" value=${f.value||""} onChange=${v=>editDetailRow("facts",i,"value",v)}/></div><button className="btn small danger" onClick=${()=>dropDetailRow("facts",i)}>DROP</button></div>`)}</div>`:html`<div className="empty">No operational facts assigned.</div>`}
      </div>
    </${PDSection}>
    <${PDSection} title="SKANDI Transfer"><${TransferCoverageInspector} record=${rec} records=${boot.records||[]} openRelated=${openRelated}/></${PDSection}>
  </div>`;
  const renderVisibility=()=>html`
    <${PDSection} first=${true} title="Publishing & visibility">
      <div className="formgrid three"><${Toggle} label="Active" value=${rec.active!==false} onChange=${v=>update("active",v)}/><${Field} label="Customer visibility" value=${rec.status==="PUBLISHED"&&rec.customerVisible===true?"Published":"Hidden"} disabled=${true}/><${Toggle} label="ALTEA Visible" value=${rec.alteaVisible!==false} onChange=${v=>update("alteaVisible",v)}/></div>
    </${PDSection}>
  `;
  const renderRooms=()=>html`<div ...${point("details.rooms")}><${HotelRoomWorkspace} selected=${selectedRoom} setSelected=${setSelectedRoom} record=${rec} media=${media} setDraft=${setDraft} setBusy=${setBusy} setToast=${setToast} catalog=${catalog} update=${update} editDetailRow=${editDetailRow}
    editPhysicalRoomCode=${editPhysicalRoomCode} appendDetailRow=${appendDetailRow} dropDetailRow=${dropDetailRow} makeId=${newId}/></div>`;
  const renderChannels=()=>html`<div className="card panel ic-record-workspace">
    <${PDSection} title="Inventory ownership" first=${true}><div ...${point("details.hotelInventoryMode")}><div className="formgrid two"><${Field} label="Availability authority" type="select" options=${optionList([{value:"",label:"Not configured"},{value:"PROVIDER",label:"Provider-managed live availability"},{value:"CONTRACTED_ALLOTMENT",label:"Contracted room allotment (planning)"},{value:"REQUEST_ONLY",label:"Request only"}],d.hotelInventoryMode)} value=${d.hotelInventoryMode||""} onChange=${v=>setDetails("hotelInventoryMode",v)}/>${d.hotelInventoryMode==="CONTRACTED_ALLOTMENT"||rec.commercial?.hotelAllotmentContractReference?html`<${Field} label="Approved allotment contract reference" value=${rec.commercial?.hotelAllotmentContractReference||""} onChange=${v=>update("commercial.hotelAllotmentContractReference",v)} help="Link the approved supplier in Related inventory. Local stock is not supplier live availability."/>`:null}</div><small>Saving ownership settings does not release rooms for sale.</small></div></${PDSection}>
    <${HotelDistributionInspector} record=${rec}/>
    ${rec.id&&openRelated?html`<button type="button" className="btn small" disabled=${dirty} onClick=${()=>openRelated({id:rec.id,type:"HOTEL",section:"dated"})}>Open dated room allotments</button>${dirty?html`<small>Save changes before opening dated allotments.</small>`:null}`:null}
    <${NuiteeUsage}/>
    ${boot.hotelSupplierAvailabilityReview===true?html`<${HotelSupplierAvailability} key=${savedDraft.current.bundleRevision||"new"} saved=${savedDraft.current}/>`:null}
    <div className="paneltitle" ...${point("details.channels")}><span>Property channels</span>
      <button className="btn primary small" type="button" onClick=${()=>appendDetailRow("channels",{id:newId(),provider:"AMADEUS",propId:hotelProviderPropertyId(d,"AMADEUS"),active:true})}>Add channel</button></div>
    ${channels.length?channels.map((channel,index)=>{
      const used=mappings.some(mapping=>mapping.channelId===channel.id)||(rec.commercial?.hotelRatePlans||[]).some(plan=>plan.channelId===channel.id);
      const change=(field,value)=>editDetailRow("channels",index,field,value);
      const imported=hotelProviderPropertyId(d,channel.provider);
      return html`<div key=${channel.id||index} className="smartobject">
        <div className="formgrid two">
          <${Field} label="Channel" type="select" disabled=${used} value=${channel.provider||""} options=${optionList(
            ["NUITEE","AMADEUS","DUFFEL","HOTELBEDS"].map(provider=>({value:provider,label:channelDisplayLabel(provider,catalog)})),channel.provider)}
            onChange=${provider=>{setDetails("channels",channels.map((row,i)=>i===index?{...row,provider,propId:hotelProviderPropertyId(d,provider)}:row))}}/>
          <${Field} label=${channel.provider==="NUITEE"?"Nuitée hotel ID (lp…)":"Supplier property ID"} value=${channel.propId||""} onChange=${value=>change("propId",value)}/>
          <${Toggle} label="Active channel" value=${channel.active!==false} onChange=${value=>change("active",value)}/>
        </div>
        <div className="toolbar">
          ${imported&&imported!==channel.propId?html`<button type="button" className="btn small" onClick=${()=>change("propId",imported)}>Use saved supplier ID</button>`:null}
          <button type="button" className="btn small danger" disabled=${used} onClick=${()=>dropDetailRow("channels",index)}>Remove channel</button>
          ${used?html`<small>Move its rates and mappings before changing the channel.</small>`:null}
        </div>
      </div>`;
    }):html`<p className="sub">No channels configured.</p>`}
    <button type="button" className="btn small" onClick=${()=>setTab("ROOMS")}>Open room mappings and rates</button>
    <details className="ic-record-expand"><summary>Commercial price proposals</summary>
      <${CommercialRuleDraftEditor} record=${rec} update=${update} records=${boot.records||[]}/>
    </details>
  </div>`;
  const renderCms=()=>html`<div className="card panel" ...${point("localized")}>
    <div className="paneltitle">Multilingual Content</div><${TranslationCoverage} rows=${draft.localizedContent} languages=${languages} lang=${lang} onSelect=${setLang} onReview=${()=>{if(!confirm("Confirm that the populated translated fields were reviewed against the current English text?"))return;setDraft(old=>({...old,localizedContent:recordTranslationReview(old.localizedContent,lang)}));setTranslationReview(old=>({...old,[lang]:false}))}}/>
    <div className="pd-flex" style=${{justifyContent:"space-between",alignItems:"flex-end",marginBottom:"12px",gap:"10px",flexWrap:"wrap"}}>
      <div className="field w240"><label>Content Language</label><select className="select" value=${lang} onChange=${e=>setLang(e.target.value)}><option value="EN">EN · English source</option>${languages.filter(x=>x!=="EN").map(x=>html`<option value=${x}>${({SV:"Swedish",NO:"Norwegian",DA:"Danish",FI:"Finnish",DE:"German",FR:"French",ES:"Spanish",IT:"Italian",NL:"Dutch",PT:"Portuguese",EL:"Greek"})[x]||x} (${x})</option>`)}</select></div>
      <div className="toolbar"><button className="btn" onClick=${generateEnglishDraft}>Prepare English Draft</button>
        ${!englishEditable?html`<${InventoryTranslationActions} lang=${lang} busy=${translationBusy} generate=${translateFromEN}/>`:null}</div>
    </div>
    <div className=${englishEditable?"hd-english":"split-screen"}>
      ${!englishEditable?html`<div style=${{background:"#F9FAFB",padding:"12px",border:"1px solid var(--line2)"}}>
        <div className="sectiontitle" style=${{marginTop:0}}>English Source</div>
        <div className="pd-muted" style=${{marginBottom:"8px"}}>Select English above to edit this source.</div>
        <${PDField} label="Content Title" value=${en.title||""} disabled=${true}/>
        <${PDField} label="Short Description" type="textarea" value=${en.shortDescription||""} disabled=${true}/>
        <${PDField} label="Full Description" type="textarea" value=${en.fullDescription||""} disabled=${true}/>
        <${PDField} label="SEO Title" value=${en.seoTitle||""} disabled=${true}/>
        <${PDField} label="SEO Description" type="textarea" value=${en.seoDescription||""} disabled=${true}/>
      </div>`:null}
      <div>
        <div className="sectiontitle" style=${{marginTop:0}}>${englishEditable?"Edit English Source":`Translation (${lang})`}</div>
        ${translationReview[lang]?html`<div className="notice warn"><div>Review the generated content, property names, and local details before saving.</div><button className="btn small" style=${{marginTop:"6px"}} onClick=${()=>{if(!confirm("Confirm that the populated translated fields were reviewed against the current English text?"))return;setDraft(old=>({...old,localizedContent:recordTranslationReview(old.localizedContent,lang)}));setTranslationReview(old=>({...old,[lang]:false}))}}>CONFIRM ${lang} CONTENT REVIEWED</button></div>`:null}
        <${PDField} label="Content Title" value=${current.title||""} onChange=${v=>setLangValue("title",v)}/>
        <${PDField} label="Short Description" type="textarea" value=${current.shortDescription||""} onChange=${v=>setLangValue("shortDescription",v)}/>
        <${PDField} label="Full Description" type="textarea" value=${current.fullDescription||""} onChange=${v=>setLangValue("fullDescription",v)}/>
        <${PDField} label="Section Heading" value=${current.eyebrow||""} onChange=${v=>setLangValue("eyebrow",v)}/>
        ${["highlights","included","notIncluded"].map((name)=>html`<div className="smartgroup"><div className="smarttitle"><span>${({highlights:"Highlights",included:"Included",notIncluded:"Not Included"})[name]}</span><button className="btn small" onClick=${()=>setLangArray(name,0,"","add")}>+ ADD</button></div>${(current[name]||[]).map((item,index)=>html`<div className="pd-flex" style=${{alignItems:"flex-start",marginBottom:"6px"}}><${PDField} label=${`${name} item ${index+1}`} value=${item} onChange=${v=>setLangArray(name,index,v)}/><button className="btn small danger" onClick=${()=>setLangArray(name,index,"","drop")}>REMOVE</button></div>`)}</div>`)}
        <${PDField} label="Important Information" type="textarea" value=${current.importantInformation||""} onChange=${v=>setLangValue("importantInformation",v)}/>
        <div className="sectiontitle">Website Search Details</div>
        <${PDField} label="SEO Title" value=${current.seoTitle||""} onChange=${v=>setLangValue("seoTitle",v)}/>
        <div className=${`char-count ${(current.seoTitle||"").length>60?"over":""}`}>${(current.seoTitle||"").length} / 60</div>
        <${PDField} label="SEO Description" type="textarea" value=${current.seoDescription||""} onChange=${v=>setLangValue("seoDescription",v)}/>
        <div className=${`char-count ${(current.seoDescription||"").length>160?"over":""}`}>${(current.seoDescription||"").length} / 160</div>
        <div className="seo-preview" style=${{marginTop:"12px"}}><div className="seo-url">${rec.seo?.canonicalUrl||"The property URL appears after saving."}</div><div className="seo-title">${current.seoTitle||"Page Title"}</div><div className="seo-desc">${current.seoDescription||"Page description will appear here in search results."}</div></div>
      </div>
    </div>
  </div>`;
  const renderMedia=()=>html`<div className="card panel" ...${point("media")}>
    <${HotelPhotoBoard} media=${media} setDraft=${setDraft} setToast=${setToast}/>
    <${MediaPlacementInspector} record=${rec} media=${media}/><${RecordAssets} record=${rec} media=${media} setDraft=${setDraft} setBusy=${setBusy} setToast=${setToast}/>

  </div>`;
  const renderAudit=()=>html`<div className="card panel"><${InventoryRecordHistory} recordId=${rec.id} onRestore=${change=>{setDraft(old=>restoreInventoryEditorialField(old,change));setTranslationReview(old=>Object.fromEntries(Object.keys(old).map(code=>[code,true])));setValidation(null);setToast("Previous value copied to draft. Review and save normally.")}}/>
    <div className="paneltitle pd-module-title"><span>Transaction Ledger</span><button className="btn small" disabled=${auditLoading} onClick=${getAudit}>REFRESH</button></div>
    ${auditError?html`<div className="notice bad">${employeeErrorMessage(auditError)}</div>`:null}
    <div className="tablewrap"><table className="table"><thead><tr><th>Timestamp</th><th>Source / SK-ID</th><th>Action</th><th>Message</th></tr></thead><tbody>${auditRows.length?auditRows.map(x=>html`<tr><td>${String(x.timestamp||"").replace("T"," ").slice(0,19)}</td><td>${inventoryInputLabel(x)}</td><td>${employeeAuditAction(x.eventType)}</td><td>${employeeAuditMessage(x.message)}</td></tr>`):html`<tr><td colSpan="4"><div className="empty">${auditLoading?"Retrieving property history…":"No matching property audit events."}</div></td></tr>`}</tbody></table></div>
  </div>`;
  const required=boot.publicationRequirements?.HOTEL||[];
  const checks=useMemo(()=>hotelChecks({draft,requirements:required,directory,geography,review:translationReview}),
    [draft,boot.publicationRequirements,directory,boot.records,translationReview]);
  const hero=mediaInSlot(media.filter(m=>!roomMediaLink(m)&&roomPhotoCandidate(m)),["CARD","HERO","PRIMARY"]);
  const where=[city?.name||d.city,country?.name||d.countryName].filter(Boolean).join(", ");
  const canLeave=()=>!dirty||confirm(rec.id?"Leave with unsaved changes? Your current edits have not been saved to inventory.":"Discard this unsaved hotel? Photos already copied to the Asset Library will remain there.");
  useEffect(()=>{
    const warn=e=>{e.preventDefault();e.returnValue=""};
    if(leaveGuard)leaveGuard.current=canLeave;
    if(dirty)window.addEventListener("beforeunload",warn);
    return ()=>{if(leaveGuard)leaveGuard.current=null;window.removeEventListener("beforeunload",warn)};
  },[dirty,rec.id,leaveGuard]);
  return html`<div className="property-workspace hd-workspace" ref=${workspace}>
    <div className="top">
      <div className="hd-identity">
        <button type="button" className="btn small hd-back" onClick=${()=>{if(canLeave())onClose()}} aria-label="Back to hotels">‹ Hotels</button>
        ${hero?html`<img key=${hero.url} src=${hero.url} alt="" onError=${e=>{e.currentTarget.hidden=true}}/>`:null}
        <div><h1>${rec.name||"New hotel"}</h1><small>${[rec.code,where,prettyKey(status),catalog.catalogType==="SKANDI_COLLECTION"&&prettyKey(catalog.partnerTier)].filter(Boolean).join(" · ")}</small></div>
      </div>
      <${InventoryRecordActions} record=${savedRecord.current} revision=${draft.bundleRevision} dirty=${dirty} canReviewSales=${boot.inventorySalesReview===true}
        onSave=${()=>save("save")} onValidate=${()=>save("validate")} onPublish=${()=>save("publish")} onUnpublish=${()=>save("unpublish")}
        onArchive=${archiveProperty} onLocate=${locate} setBusy=${setBusy} setToast=${setToast} onSalesSaved=${()=>{onSaved?.();onClose()}}/>
      <div className="ic-phone-section"><label>Property section<select className="select" value=${tab} onChange=${e=>setTab(e.target.value)}>${hotelSections.map(([id,label])=>html`<option key=${id} value=${id}>${label}</option>`)}</select></label></div>
      <div className="tabs ic-property-tabs">${hotelSections.map(([id,label])=>html`<button type="button" key=${id} className=${`tab ${tab===id?"active":""}`} aria-current=${tab===id?"page":undefined} onClick=${()=>setTab(id)}>${label}</button>`)}</div>
    </div>
    <div className="property-body" ref=${body}>
      <${InventoryDraftRecoveryNotice} recovery=${recovery}/>
      ${validation?html`<div role="status" className=${"notice "+(validation.valid?"":"bad")}>
        ${validation.valid?"Validation passed for this draft.":(validation.errors||[]).join(" ")||"Validation failed. Review this property."}
        <button className="btn small" onClick=${()=>setValidation(null)}>Dismiss</button></div>`:null}
      <${HotelChecklist} checks=${checks} requirements=${required} onLocate=${locate}/>
      <div hidden=${tab!=="MASTER"&&tab!=="CHANNELS"}>${renderNuitee()}</div>
      <div hidden=${tab!=="AUDIT"}>
        <${InventoryAssignment} record=${rec} records=${boot.records||[]} profile=${boot.session?.profile||{}} update=${update} focus=${initialField==="publication.owner"}/>
        <${InventoryStoredDraft} enabled=${boot.staffDraftRecovery===true} draft=${draft} baseline=${savedDraft.current} dirty=${dirty} translationReview=${translationReview} onRestore=${(restored,review)=>{setDraft(restored);setTranslationReview(review);setValidation(null)}}/>
      </div>
      ${tab==="AUDIT"?html`<div className="hd-review">
        <${RecordReviewStrip} draft=${draft} baseline=${savedDraft.current} languages=${languages} hotel=${boot.hotelRendererPreview===true} travel=${boot.travelInfoRendererPreview===true}/>
        <${InventoryReadiness} record=${rec} requirements=${required} catalog=${catalog} onCatalog=${()=>locate({path:"catalog.partnerTier"})}/>
        <div className="card panel">${renderVisibility()}</div>
        ${renderAudit()}
      </div>`:tab==="MASTER"?renderMaster():tab==="GUEST"?renderGuest():tab==="ROOMS"?renderRooms():tab==="CHANNELS"?renderChannels():
        tab==="CMS"?renderCms():tab==="MEDIA"?renderMedia():html`<${InventoryDraftPreview} draft=${draft} languages=${languages} hotelRenderer=${boot.hotelRendererPreview===true} travelInfoRenderer=${boot.travelInfoRendererPreview===true}/>`}
    </div>
  </div>`;
}

// The bootstrap contains identity, catalog and parent references, not full hotel bundles.
function hotelSearchKey(value){
  return text(value).normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
function hotelDirectoryIndex(records,catalog){
  const places=new Map(records.filter(r=>GEOGRAPHY.includes(r.entityType)).map(r=>[r.id,r]));
  const listings=new Map();
  for(const row of catalog){
    const id=row.targetEntityId||(row.targetRecordType==="HOTEL"&&row.targetRecordId);
    if(id&&(!listings.has(id)||listings.get(id).active===false))listings.set(id,row);
  }
  return records.filter(r=>r.entityType==="HOTEL").map(record=>{
    const chain=[],seen=new Set();
    let id=record.parentEntityId;
    while(id&&!seen.has(id)&&places.has(id)){
      seen.add(id);
      const item=places.get(id);
      chain.push(item);id=item.parentEntityId;
    }
    const needsLocation=!chain.length||!!id||chain.some(item=>item.active===false||item.status==="ARCHIVED");
    const country=chain.find(r=>r.entityType==="COUNTRY");
    const town=chain.find(r=>["CITY","DESTINATION"].includes(r.entityType));
    const location=[...new Set([chain[0]?.name,town?.name,country?.name].filter(Boolean))].join(" · ");
    const listing=listings.get(record.id);
    const collection=listing?listing.active!==false&&listing.catalogType==="SKANDI_COLLECTION":record.collectionType==="SKANDI_COLLECTION";
    const tier=collection?hotelTierForDisplay("",listing?listing.partnerTier:record.partnerTier)||"UNASSIGNED":"";
    const search=hotelSearchKey([record.code,record.name,record.publicId,record.slug,record.sourceReference,record.contentOwner,
      ...chain.flatMap(p=>[p.name,p.code]),...(record.searchKeywords||[])].join(" "));
    return {record,location,needsLocation,tier,search,country:country?.id||"",nameKey:hotelSearchKey(record.name)};
  });
}
function filterHotelDirectory(rows,{query="",status="",tier="",country="",work="",order=""}){
  const term=hotelSearchKey(query),words=term.split(" ");
  const filtered=rows.filter(row=>{
    const r=row.record;
    return (!status||r.status===status)&&(!tier||(tier==="NONE"?!row.tier:row.tier===tier))&&
      (!country||row.country===country)&&(!work||(work==="LOCATION"?row.needsLocation:
        work==="OWNER"?!text(r.contentOwner).trim():work==="DRAFT"?["DRAFT","REVIEW"].includes(r.status):
        work==="HIDDEN"?r.status==="PUBLISHED"&&(!r.customerVisible||r.active===false):false))&&
      words.every(word=>row.search.includes(word));
  });
  const rank=row=>term&&(hotelSearchKey(row.record.code)===term||row.nameKey===term)?0:1;
  return filtered.sort((a,b)=>rank(a)-rank(b)||
    (order==="RECENT"?text(b.record.updatedAt).localeCompare(text(a.record.updatedAt)):
      order==="PLACE"?a.location.localeCompare(b.location):0)||
    text(a.record.name).localeCompare(text(b.record.name))||text(a.record.code).localeCompare(text(b.record.code)));
}
function PropertyDirector({boot,setBusy,setToast,onSaved,target,openRelated,draftStore,leaveGuard}){
  const [filters,setFilters]=useState({});
  const [active,setActive]=useState(target?.bundle||null);
  const [startImport,setStartImport]=useState(false);
  const [page,setPage]=useState(1);
  const rows=useMemo(()=>hotelDirectoryIndex(boot.records||[],boot.catalog||[]),[boot.records,boot.catalog]);
  const countries=useMemo(()=>{
    const ids=new Set(rows.map(row=>row.country));
    return (boot.records||[]).filter(r=>r.entityType==="COUNTRY"&&ids.has(r.id)).sort((a,b)=>a.name.localeCompare(b.name));
  },[rows,boot.records]);
  const hotels=useMemo(()=>filterHotelDirectory(rows,filters),[rows,filters]);
  const pageSize=40;
  const totalPages=Math.max(1,Math.ceil(hotels.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const visible=hotels.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const filter=(key,value)=>{setFilters(old=>({...old,[key]:value}));setPage(1)};
  const reset=()=>{setPage(1);setFilters({})};
  async function openHotel(h){
    try{
      setBusy("Loading property…");
      const result=await request("INVENTORY_V9_GET_RECORD",{id:h.id,entityType:"HOTEL"});
      if(!result?.record?.id||result.record.id!==h.id||result.record.entityType!=="HOTEL")throw new Error("Inventory did not return this hotel.");
      setStartImport(false);setActive(result);
    }catch(err){setToast(err.message,true)}finally{setBusy("")}
  }
  function createHotel(fromSupplier){setStartImport(fromSupplier);setActive(recordBundle("HOTEL"))}
  if(active)return html`<${PDPropertyWorkspace} key=${active.record.id||"new"} directory=${rows} leaveGuard=${leaveGuard} startImport=${startImport}
    importHint=${/^lp[a-z0-9]{1,64}$/.test(filters.query?.trim())?filters.query.trim():""}
    draftStore=${draftStore} openRelated=${openRelated} bundle=${active} boot=${boot} initialSection=${active===target?.bundle?target.section:undefined}
    initialField=${active===target?.bundle?target.fieldPath:undefined} onClose=${()=>setActive(null)} onSaved=${onSaved} setBusy=${setBusy} setToast=${setToast}/>`;
  const workOptions=[["","All"],["DRAFT","Drafts & review"],["LOCATION","Check location"],["OWNER","No owner"],["HIDDEN","Published but hidden"]];
  const choices=(key,label,options)=>html`<label>${label}<select className="select" value=${filters[key]||""} onChange=${e=>filter(key,e.target.value)}>
    ${options.map(([value,title])=>html`<option key=${value} value=${value}>${title}</option>`)}
  </select></label>`;
  return html`<section className="hd-directory">
    <header className="hd-heading"><h2>Hotels</h2>
      <div className="toolbar"><button type="button" className="btn" onClick=${()=>createHotel(false)}>Add hotel</button>
        ${boot.nuiteePropertyImport===true?html`<button type="button" className="btn primary" onClick=${()=>createHotel(true)}>Import from Nuitée</button>`:null}</div></header>
    <div className="hd-filters">
      <label>Find a hotel<input type="search" className="input" value=${filters.query||""} onInput=${e=>filter("query",e.target.value)} placeholder="Name, code, destination or owner"/></label>
      ${choices("country","Country",[["","All countries"],...countries.map(r=>[r.id,r.name])])}
      ${choices("tier","Collection",[["","All hotels"],["SELECT","Select"],["SIGNATURE","Signature"],["EXCELSIOR","Excelsior"],["UNASSIGNED","Tier missing"],["NONE","Outside collection"]])}
      ${choices("status","Status",[["","All statuses"],...STATUS.map(s=>[s,prettyKey(s)])])}
      ${choices("order","Sort by",[["","Hotel name"],["RECENT","Last updated"],["PLACE","Destination"]])}
    </div>
    <div className="hd-facets">
      ${choices("work","Work queue",workOptions)}
      ${workOptions.map(([key,label])=>
        html`<button key=${key} type="button" aria-pressed=${(filters.work||"")===key} onClick=${()=>filter("work",key)}>${label}</button>`)}
      <button type="button" className="hd-clear" onClick=${reset}>Reset filters</button>
    </div>
    <div className="hd-results" aria-live="polite">${hotels.length} of ${rows.length} hotels</div>
    <div className="hd-list">
      <div className="hd-row hd-titles" aria-hidden="true"><span>Hotel / code</span><span>Destination</span><span>Collection</span><span>Status</span><span>Last updated</span><span></span></div>
      ${visible.map(({record:h,location,tier,needsLocation})=>html`<button type="button" className="hd-row" key=${h.id} onClick=${()=>openHotel(h)}>
        <span className="hd-name">${h.name||"Untitled hotel"}<small>${h.code||"No code"}${h.contentOwner?" · "+h.contentOwner:""}</small></span>
        <span className="hd-place">${location||"No location"}${needsLocation?html`<small>Review parent</small>`:null}</span>
        <span className="hd-tier">${tier==="UNASSIGNED"?"Tier missing":tier?prettyKey(tier):"No collection"}</span>
        <span className="hd-status">${statusPill(h.status,prettyKey(h.status))}</span>
        <span className="hd-date">${h.updatedAt?.slice(0,10)||"—"}</span><span className="hd-arrow" aria-hidden="true">›</span>
      </button>`)}
      ${!visible.length?html`<div className="empty">No hotels match these filters. <button type="button" className="btn" onClick=${reset}>Show all hotels</button></div>`:null}
    </div>
    <${Pagination} page=${currentPage} totalPages=${totalPages} total=${hotels.length} pageSize=${pageSize} onPage=${setPage}/>
  </section>`;
}


function findInventoryRecords(boot,query){
  const key=value=>text(value).trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const term=key(query);
  if(term.length<2)return [];
  const records=(boot.records||[]).map(row=>({
    id:row.id,type:row.entityType,name:row.name,code:row.code,status:row.status,
    references:[row.id,row.publicId,row.sourceReference],searchText:row.slug
  }));
  const aircraft=(boot.aircraft||[]).map(row=>({
    id:row.id,type:"AIRCRAFT",name:row.aircraftName,code:row.aircraftCode,status:row.status,
    references:[row.id],searchText:[row.airlineCode,row.manufacturer,row.family,row.variant].filter(Boolean).join(" ")
  }));
  return [...records,...aircraft].flatMap(row=>{
    if(!row.id)return [];
    const identifiers=[row.code,...row.references].map(key);
    const name=key(row.name);
    const score=identifiers.includes(term)?0:name===term?1:
      identifiers.some(value=>value.startsWith(term))||name.startsWith(term)?2:
      [name,key(row.searchText),...identifiers].some(value=>value.includes(term))?3:-1;
    return score<0?[]:[{row,score}];
  }).sort((a,b)=>a.score-b.score||text(a.row.name).localeCompare(text(b.row.name))).slice(0,12).map(result=>result.row);
}

function InventoryFinder({boot,query,setQuery,openRecord}){
  const hits=useMemo(()=>findInventoryRecords(boot,query),[boot,query]);
  return html`<section className="card panel">
    <div className="paneltitle">Find inventory</div>
    <${Field} label="Find by name, code or supplier reference" type="search" value=${query} onChange=${setQuery}/>
    ${hits.length?html`<ul className="ic-worklist">${hits.map(row=>html`<li key=${`${row.type}:${row.id}`}>
      <button type="button" className="ic-worklist-button" onClick=${()=>openRecord(row)}>
        <span><strong>${row.name||row.code||"Inventory record"}</strong><small>${LABEL[row.type]||prettyKey(row.type)}${row.code?` · ${row.code}`:""}</small></span>
        ${row.status?statusPill(row.status):null}
      </button>
    </li>`)}</ul>`:query.trim().length>=2?html`<p className="sub" role="status">No matching records.</p>`:null}
  </section>`;
}

const CONTROL_CENTER_FILTERS=[
  ["publicationBlockers","Publication blockers"],
  ["supplierDiscrepancies","Supplier discrepancies"],["supplierContractReview","Supplier contracts & compliance"],["commercialReadiness","Commercial release review"],["datedIntegrity","Dated capacity integrity"],["missingTransferDepartures","Transfer dated readiness"],["publicRecordsWithoutMedia","Missing media"]
];

function InventoryAttention({report,loading,error,run,openQuality,openRecord}){
  const [filter,setFilter]=useState("");
  const [page,setPage]=useState(1);
  const groups=report?inventoryIssueGroups(report.issues):[];
  const selected=CONTROL_CENTER_FILTERS.find(([key])=>filter===key);
  const sections=selected?[{title:selected[1],rows:report?.issues?.[filter]||[]}]:groups;
  const issues=sections.flatMap(group=>group.rows.map(row=>({group,row})));
  const checked=report?.generatedAt?new Date(report.generatedAt):null;
  const size=12,pages=Math.max(1,Math.ceil(issues.length/size)),current=Math.min(page,pages);
  return html`<section className="card panel">
    <div className="paneltitle"><span>Needs attention</span><div className="toolbar">
      <button className="btn small" type="button" disabled=${loading} onClick=${run}>Run checks</button>
      <button className="btn small" type="button" onClick=${openQuality}>Open Publishing & QA</button>
    </div></div>
    ${loading?html`<p role="status">Checking inventory…</p>`:null}
    ${error?html`<div role="alert" className="notice bad">${error}</div>`:null}
    ${report?html`<div className="toolbar ic-attention-controls">
      <${Field} label="Show findings" type="select" value=${filter} options=${[{value:"",label:"All findings"},...CONTROL_CENTER_FILTERS
        .filter(([key])=>Array.isArray(report.issues?.[key])).map(([value,label])=>({value,label}))]}
        onChange=${value=>{setFilter(value);setPage(1)}}/>
      ${checked&&!Number.isNaN(checked.getTime())?html`<small>Checked ${checked.toLocaleString()}</small>`:null}
    </div>`:null}
    ${issues.length?html`<ul className="ic-worklist">${issues.slice((current-1)*size,current*size).map(({group,row})=>html`<li key=${[group.title,row.id,row.fieldPath,row.terminalCode,row.issue].join(":")}>
      <button type="button" className="ic-worklist-button" onClick=${()=>openInventoryIssue(group,row,openRecord)}>
        <span><strong>${row.name||row.code||row.aircraftCode||"Inventory record"}</strong><small>${row.issue||group.title}</small></span><span>Review</span>
      </button>
    </li>`)}</ul><${Pagination} page=${current} totalPages=${pages} total=${issues.length} pageSize=${size} onPage=${setPage}/>`:report?html`<p className="sub">No findings in this view.</p>`:null}
  </section>`;
}

function inventoryDeskRows(boot,report){
  const profile=boot.session?.profile||{};
  const me=[profile.id,profile.displayName,profile.fullName,profile.preferredName,profile.skId].filter(Boolean).map(s=>text(s).trim().toLowerCase());
  const issues=new Map();
  for(const [group,title] of CONTROL_CENTER_FILTERS)for(const issue of report?.issues?.[group]||[]){
    const key=issue.type+":"+issue.id;
    if(!issues.has(key))issues.set(key,[]);
    issues.get(key).push({...issue,group,title});
  }
  const records=new Map((boot.records||[]).map(r=>[r.id,r]));
  return (boot.records||[]).map(record=>{
    const owner=text(record.publication?.owner??record.contentOwner).trim();
    const findings=issues.get(record.entityType+":"+record.id)||[];
    const blocker=findings.some(row=>row.group==="publicationBlockers");
    const rank=blocker?0:findings.length?1:record.status==="REVIEW"?2:record.status==="DRAFT"?3:4;
    const lineage=[],visited=new Set([record.id]);
    let parent=records.get(record.parentEntityId);
    while(parent&&!visited.has(parent.id)&&lineage.length<10){visited.add(parent.id);lineage.unshift(parent.name);parent=records.get(parent.parentEntityId)}
    return {record,owner,mine:!!owner&&me.includes(owner.toLowerCase()),findings,blocker,rank,lineage};
  }).sort((a,b)=>a.rank-b.rank||text(b.record.updatedAt).localeCompare(text(a.record.updatedAt)));
}
function InventoryDesk({boot,workflow}){
  const [scope,setScope]=useState("All records"),[type,setType]=useState(""),[search,setSearch]=useState(""),[selected,setSelected]=useState(null),[page,setPage]=useState(1);
  const rows=useMemo(()=>inventoryDeskRows(boot,workflow.report),[boot,workflow.report]);
  const scopes={"All records":()=>true,"Assigned to me":r=>r.mine,"Needs review":r=>r.findings.length||r.record.status==="REVIEW","Publication blockers":r=>r.blocker,
    "Drafts":r=>r.record.status==="DRAFT","Unassigned":r=>!r.owner,"Published":r=>r.record.status==="PUBLISHED"};
  const results=rows.filter(r=>scopes[scope](r)&&(!type||r.record.entityType===type)&&
    [r.record.name,r.record.code,r.owner,r.record.source,...r.lineage].join(" ").toLowerCase().includes(search.toLowerCase()));
  const total=Math.max(1,Math.ceil(results.length/12)),current=Math.min(page,total);
  const subset=results.slice((current-1)*12,current*12),active=subset.find(r=>r.record.id===selected)||subset[0],rec=active?.record;
  function open(section){workflow.openRecord({id:rec.id,type:rec.entityType,section})}
  function download(){
    const csv=value=>'"'+text(value).replace(/^[\s]*[=+@-]/,s=>"'"+s).replace(/"/g,'""')+'"';
    const lines=[["Type","Code","Name","Status","Visible","Searchable","Updated","Findings"],...results.map(({record:r,findings})=>
      [r.entityType,r.code,r.name,r.status,String(r.customerVisible),String(r.searchable),r.updatedAt,workflow.report?String(findings.length):"Unchecked"])];
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([lines.map(row=>row.map(csv).join(",")).join("\r\n")],{type:"text/csv"}));
    link.download="inventory-review.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return html`<section className="card panel ic-desk">
    <div className="paneltitle">Inventory workspace
      <div className="toolbar"><button type="button" className="btn small" onClick=${download}>Export filtered CSV</button>
        <button type="button" className="btn primary" disabled=${workflow.loading} onClick=${workflow.run}>${workflow.loading?"Checking…":"Check quality"}</button></div>
    </div>
    <div className="ic-desk-layout"><nav aria-label="Inventory queues">
      ${Object.keys(scopes).map(label=>html`<button key=${label} aria-pressed=${label===scope} onClick=${()=>{setScope(label);setPage(1)}}>${label} <b>${!workflow.report&&["Needs review","Publication blockers"].includes(label)?"—":rows.filter(scopes[label]).length}</b></button>`)}
    </nav>
    <div>
      <div className="toolbar"><input className="input" type="search" aria-label="Filter inventory workspace" placeholder="Name, owner, place or source" value=${search} onInput=${e=>{setSearch(e.target.value);setPage(1)}}/>
        <select className="select" aria-label="Record type" value=${type} onChange=${e=>{setType(e.target.value);setPage(1)}}><option value="">All types</option>
          ${[...new Set(rows.map(r=>r.record.entityType))].sort().map(key=>html`<option value=${key}>${LABEL[key]||prettyKey(key)}</option>`)}
        </select></div>
      ${!workflow.report?html`<p className="sub">Run a quality check to include findings and prioritize blockers.</p>`:null}
      ${subset.map(r=>html`<button type="button" className="ic-desk-line" key=${r.record.id} aria-pressed=${active===r} onClick=${()=>setSelected(r.record.id)}>
        <span><b>${r.record.name||r.record.code}</b><small>${r.lineage.join(" / ")||LABEL[r.record.entityType]} · ${r.owner||"Unassigned"}</small></span>
        <span>${r.blocker?"Blocked":r.record.status}</span></button>`)}
      ${!subset.length?html`<p>No matching records.</p>`:null}
      <${Pagination} page=${current} totalPages=${total} pageSize=${12} total=${results.length} onPage=${setPage}/>
    </div>
    ${rec?html`<aside><div className="eyebrow">${rec.code} · ${rec.status}</div>
      <h3>${rec.name}</h3><p>${rec.customerVisible?"Customer visibility on":"Customer visibility off"} · ${rec.searchable?"Search on":"Search off"}</p>
      <p>${rec.source||"Source unrecorded"} · ${rec.updatedAt?.slice(0,10)||"Date unavailable"}</p>
      <button className="btn primary" type="button" onClick=${()=>open()}>Open record</button>
      ${active.findings.map(f=>html`<button className="ic-desk-line" onClick=${()=>openInventoryIssue({title:f.title},f,workflow.openRecord)}>${f.issue||f.title} →</button>`)}
    </aside>`:null}</div>
  </section>`;
}
function RecordReviewStrip({draft,baseline,languages,hotel=false,travel=false}){
  const record=draft.record;
  const [compare,setCompare]=useState(false);
  const summary=useMemo(()=>{
    const delta=inventoryDraftDelta(draft,baseline,{});
    return [...Object.keys(delta.record),...Object.keys(delta).filter(k=>!["record","translationReview"].includes(k))];
  },[draft,baseline]);

  return html`<div className="ic-review-strip">
    <div className="toolbar"><strong>${record.status}</strong>
      ${record.updatedAt?html`<span>Updated ${record.updatedAt.slice(0,10)}</span>`:null}<span>${record.customerVisible?"Visibility on":"Visibility off"}</span>
      <span>${record.searchable?"Search on":"Search off"}</span>
      ${SELLABLE.has(record.entityType)?html`<span>${record.operations?.requestOnly?"Request only":record.operations?.bookingAvailable===true?"Sales enabled · verify availability":"Sales not confirmed"}</span>`:null}
      <button type="button" className="btn small" aria-expanded=${compare} onClick=${()=>setCompare(!compare)}>Compare changes · ${summary.length}</button></div>
    ${compare?html`<div className="ic-compare"><p>${summary.length?"Changed · "+summary.map(prettyKey).join(", "):"No editorial changes."}</p>
      ${Workbench?html`<${Workbench.Changes} before=${baseline} after=${draft}/>`:null}
      ${[baseline,draft].map((value,n)=>html`<section key=${n}><h3>${n?"Current draft":baseline.record.status==="PUBLISHED"?"Published record":"Saved record"}</h3>
        <${InventoryDraftPreview} draft=${value} languages=${languages} hotelRenderer=${hotel} travelInfoRenderer=${travel}/>
      </section>`)}
    </div>`:null}
  </div>`;
}

const Workbench=window.SkandiInventoryWorkspace?.create({React,html,request,inventoryDeskRows,SELLABLE,
  recordCapabilities,InventoryDraftPreview,SupplierComparisonTable,openInventoryIssue,multipleInventoryRelations,PackagePlanningFields,inventoryIssueGroups,employeeErrorMessage,supplierReviewValue});

function Overview({boot,workflow}){
  return html`<div className="grid">
    <${InventoryDesk} boot=${boot} workflow=${workflow}/>
    <${InventoryFinder} boot=${boot} query=${workflow.query} setQuery=${workflow.setQuery} openRecord=${workflow.openRecord}/>
    <${InventoryAttention} report=${workflow.report} loading=${workflow.loading} error=${workflow.error}
      run=${workflow.run} openQuality=${workflow.openQuality} openRecord=${workflow.openRecord}/>
  </div>`;
}

function App(){
  const [boot,setBoot]=useState(null);
  const staffId=boot?.session?.profile?.id||"";
  const draftStore=useMemo(()=>staffId?new Map():null,[staffId]);
  const [view,setView]=useState("overview");
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const [compactNav,setCompactNav]=useState(false);
  const deskMemory=useMemo(()=>({current:null}),[staffId]);
  const mainScrollRef=useRef(null);
  const [masterFilter,setMasterFilter]=useState("");
  const [fidsQuery,setFidsQuery]=useState("");
  const [aircraftAirline,setAircraftAirline]=useState("");
  const [busy,setBusy]=useState("Connecting Inventory Control…");
  const [toast,setToastState]=useState(null);
  const [masterConfig,setMasterConfig]=useState(null);
  const [connectionError,setConnectionError]=useState("");
  const [workflowQuery,setWorkflowQuery]=useState("");
  const [target,setTarget]=useState(null);
  const [quality,setQuality]=useState({report:null,loading:false,error:""});
  const qualityRequest=useRef(null);
  const recordOpening=useRef(false);
  const hotelGuard=useRef(null);
  function switchInventoryView(next){
    if(view==="property"&&hotelGuard.current&&!hotelGuard.current())return;
    if(next==="aircraft")setAircraftAirline("");
    if(next==="master"&&masterFilter==="HOTEL")setMasterFilter("");
    setTarget(null);
    setView(next);
    setMobileMenuOpen(false);
  }
  function openAircraft(airlineId){
    setTarget(null);
    setAircraftAirline(airlineId);
    setView("aircraft");
  }
  async function openWorkflowRecord(row){
    if(!row.id||!row.type||recordOpening.current)return;
    if(row.section==="dated"&&SELLABLE.has(row.type)){
      if(!boot?.records?.some(record=>record.id===row.id&&record.entityType===row.type)){setToast("Refresh Inventory Control before opening this product.",true);return;}
      setTarget({from:view,workspace:"dated",entityId:row.id,datedId:row.datedId||"",staffId});setView("dated");return;
    }
    const workspace=row.type==="AIRCRAFT"?"aircraft":row.type==="HOTEL"?"property":Object.keys(INVENTORY_DIRECTORS).find(key=>INVENTORY_DIRECTORS[key].types.includes(row.type))||"master";
    recordOpening.current=true;
    try{
      setBusy("Opening inventory record…");
      const bundle=workspace==="aircraft"
        ?await request("INVENTORY_V9_GET_AIRCRAFT",{aircraftId:row.id})
        :await request("INVENTORY_V9_GET_RECORD",{id:row.id,entityType:row.type});
      const found=workspace==="aircraft"?bundle?.aircraft:bundle?.record;
      if(!found?.id||found.id!==row.id)throw new Error("Inventory did not return the selected record.");
      if(workspace==="master"&&masterFilter==="HOTEL")setMasterFilter("");
      if(workspace==="aircraft")setAircraftAirline("");
      setTarget({from:view,workspace,section:row.section,fieldPath:row.fieldPath,terminalCode:row.terminalCode,bundle,staffId});
      setView(workspace);
    }catch(error){setToast(error.message,true)}
    finally{recordOpening.current=false;setBusy("")}
  }
  function runQuality(){
    if(qualityRequest.current)return qualityRequest.current;
    setQuality(old=>({...old,loading:true,error:""}));
    qualityRequest.current=request("INVENTORY_V9_QUALITY",{}).then(report=>{
      if(report.ok!==true)throw new Error("Quality checks could not be completed.");
      setQuality({report,loading:false,error:""});
    }).catch(error=>{
      setQuality(old=>({...old,loading:false,error:employeeErrorMessage(error.message,"Quality checks could not be completed.")}));
    }).finally(()=>{qualityRequest.current=null});
    return qualityRequest.current;
  }
  useEffect(()=>{
    if(view==="quality"&&boot&&!quality.report)runQuality();
  },[view,Boolean(boot)]);
  useEffect(()=>{
    if(mainScrollRef.current)mainScrollRef.current.scrollTop=0;
  },[view]);
  useEffect(()=>{
    if(!mobileMenuOpen)return;
    const closeOnEscape=event=>{if(event.key==="Escape")setMobileMenuOpen(false)};
    window.addEventListener("keydown",closeOnEscape);
    return()=>window.removeEventListener("keydown",closeOnEscape);
  },[mobileMenuOpen]);
  function setToast(message,error=false){
    const display=error?employeeErrorMessage(message):text(message);
    if(error&&!requests.size&&INTERNAL_ISSUE_PATTERN.test(text(message)))logInventoryIssue("ui-error",{kind:"technical-response"});
    setToastState({message:display,error});setTimeout(()=>setToastState(null),4200);
  }
  async function refresh(){
    try{setBusy("Refreshing Inventory Control…");setConnectionError("");const r=await request("INVENTORY_V9_REFRESH",{});setBoot(r)}catch(e){if(!boot)setConnectionError(employeeErrorMessage(e.message,"Unable to load Inventory Control. Select Refresh to try again."));setToast(e.message,true)}finally{setBusy("")}
  }
  useEffect(()=>{
    let bootstrapSettled=false;
    let readyInterval=null;
    let bridgeWatchdog=null;
    function clearReadyTimers(){
      if(readyInterval!==null){clearInterval(readyInterval);readyInterval=null;}
      if(bridgeWatchdog!==null){clearTimeout(bridgeWatchdog);bridgeWatchdog=null;}
    }
    function message(e){
      if(e.source!==window.parent)return;
      const m=e.data||{};
      if(m.source===MASTER_PARENT && m.type==="SKANDI_MASTER_CONFIG"){setMasterConfig(m.payload||{});return}
      if(m.source!==PARENT)return;
      if(m.type==="INVENTORY_V9_HOST_READY"){if(!bootstrapSettled)sendReady();return}
      if(m.type==="INVENTORY_V9_BOOTSTRAP"){
        bootstrapSettled=true;clearReadyTimers();setBoot(m.payload);setConnectionError("");setBusy("");
      }
      if(m.type==="INVENTORY_ERROR"){
        const code=String(m.payload?.code||"");
        const raw=String(m.payload?.message||"Inventory request failed.");
        const p=requests.get(m.requestId);
        logInventoryIssue("backend-response",{action:p?.type||"connection",requestId:String(m.requestId||""),code});
        if(p){clearTimeout(p.timer);requests.delete(m.requestId);const error=new Error(raw);error.code=code;p.reject(error)}
        else if(String(m.requestId||"").startsWith("READY-")){
          bootstrapSettled=true;clearReadyTimers();setBusy("");setConnectionError("Unable to load Inventory Control. Select Refresh to try again.");
        }
        else setToast(raw,true);
        return;
      }
      if(m.type==="INVENTORY_V9_PROGRESS")return;
      const p=requests.get(m.requestId);
      if(p){clearTimeout(p.timer);requests.delete(m.requestId);p.resolve(m.payload||{});}
    }
    window.addEventListener("message",message);
    // The Wix component may mount after the first ready notification. Retry
    // only this read-only handshake; never automatically replay mutations.
    readyInterval=setInterval(()=>{if(!bootstrapSettled)sendReady()},1500);
    bridgeWatchdog=setTimeout(()=>{
      bootstrapSettled=true;clearReadyTimers();setBusy("");
      logInventoryIssue("connection-timeout",{action:"INVENTORY_V9_READY"});
      setConnectionError("Unable to load Inventory Control. Select Refresh to try again.");
    },REQUEST_TIMEOUT_MS);
    sendReady();
    window.parent.postMessage({source:SOURCE,type:"SKANDI_MASTER_CONFIG_REQUEST",payload:{}}, "*");
    return()=>{window.removeEventListener("message",message);clearReadyTimers()}
  },[]);


  const groups=[
    ["",[["overview","Inventory Control Center"]]],
    ["Records & content",[["master","Travel Inventory"],["property","Property Director"],["aircraft","Aircraft & Cabin Studio"],...Object.entries(INVENTORY_DIRECTORS).map(([key,director])=>[key,director.title]),["assets","Asset Library"]]],
    ["Suppliers & availability",[["provider","Supplier & Distribution"],["fidsAirlines","FIDS Airline Directory"],["dated","Revenue Control"],["air","Air Availability & Revenue"]]],
    ["Review",[["quality","Publishing & QA"],["audit","Audit"]]]
  ];
  const nav=groups.flatMap(([,items])=>items);
  const activeTarget=target?.workspace===view&&target.staffId===staffId?target:null;
  const workflow={...quality,query:workflowQuery,setQuery:setWorkflowQuery,run:runQuality,
    openQuality:()=>switchInventoryView("quality"),openRecord:openWorkflowRecord,
    handoff(record,review){
      if(!staffId||!["translation","supplier"].includes(review.action)||!boot.records.includes(record))return;
      const workspace=review.action==="supplier"?"provider":"quality";
      setTarget({from:"overview",workspace,staffId,review:{...review,record}});
      setView(workspace);setMobileMenuOpen(false);
    }};
  return html`<div className="shell" data-compact=${compactNav?"yes":"no"}>
    <header className="global-header">
      <div className="global-brand"><strong>ALTEA</strong><span className="system-label">SKANDI TRAVELS · INVENTORY CONTROL</span></div>
      <button type="button" className="iw-nav" aria-controls="inventory-sections" aria-expanded=${!compactNav} onClick=${()=>setCompactNav(v=>!v)}>${compactNav?"Show sections":"Hide sections"}</button>
      <button type="button" className="inventory-menu-button" aria-label="Inventory sections" aria-controls="inventory-sections" aria-expanded=${mobileMenuOpen} onClick=${()=>setMobileMenuOpen(value=>!value)}><span aria-hidden="true">☰</span> Sections</button>
    </header>
    <div className="shell-body">${mobileMenuOpen?html`<button type="button" className="inventory-menu-scrim" aria-label="Close sections menu" onClick=${()=>setMobileMenuOpen(false)}></button>`:null}<aside id="inventory-sections" aria-label="Inventory sections" className=${`sidebar ${mobileMenuOpen?"mobile-open":""}`}><div className="inventory-menu-heading"><span>Inventory sections</span><button type="button" aria-label="Close sections menu" onClick=${()=>setMobileMenuOpen(false)}>×</button></div>${groups.map(([label,items])=>html`<div key=${label||"dashboard"} className="ic-navigation-group">
      ${label?html`<h2 className="group">${label}</h2>`:null}
      ${items.map(([key,name])=>html`<button key=${key} type="button" className=${`navbtn ${view===key?"active":""}`} aria-current=${view===key?"page":undefined} onClick=${()=>switchInventoryView(key)}>${name}</button>`)}
    </div>`)}</aside>
    <main className="main" ref=${mainScrollRef}><div className="top"><div><div className="eyebrow">SKANDI TRAVELS · ALTEA · RIAINTRA</div><h1>${nav.find(x=>x[0]===view)?.[1]||"Inventory Control"}</h1></div><div className="toolbar">
      ${boot&&view!=="overview"?html`<button className="btn" type="button" onClick=${()=>switchInventoryView(activeTarget?.from||"overview")}>
        ${activeTarget?.from==="quality"?"Back to Publishing & QA":"Back to dashboard"}
      </button>`:null}<button className="btn" onClick=${refresh}>Refresh</button></div></div>
      ${!boot?html`<div className="card panel"><div className=${`notice ${connectionError?"bad":""}`}><b>${connectionError?"Inventory Control is unavailable":"Connecting to Inventory Control…"}</b>${connectionError?html`<div style=${{marginTop:"8px"}}>${connectionError}</div>`:null}</div></div>`:
        view==="overview"&&Workbench?html`<${Workbench.Desk} key=${staffId} boot=${boot} workflow=${workflow} memory=${deskMemory}>
          <${Overview} boot=${boot} workflow=${workflow}/>
        </${Workbench.Desk}>`:
        view==="overview"?html`<${Overview} boot=${boot} workflow=${workflow}/>`:
        view==="provider"?html`<${ProviderWorkspace} key=${staffId} initialReview=${activeTarget?.review} draftStore=${draftStore} openAircraft=${openAircraft} boot=${boot} setBoot=${setBoot} setBusy=${setBusy} setToast=${setToast} initialResource=${masterFilter} setView=${setView} openFidsDirectory=${name=>{setFidsQuery(name);switchInventoryView("fidsAirlines")}}/>`:
        view==="fidsAirlines"?html`<${FidsAirlineDirectory} key=${staffId} initialQuery=${fidsQuery} setBusy=${setBusy} setToast=${setToast}/>`:
        (view==="master"||INVENTORY_DIRECTORS[view])?html`<${MasterRecords} director=${INVENTORY_DIRECTORS[view]} draftStore=${draftStore} key=${staffId+":"+view+":"+(activeTarget?.bundle?.record?.id||"master")} openRelated=${openWorkflowRecord} openAircraft=${openAircraft} boot=${boot} setBoot=${setBoot} setBusy=${setBusy} setToast=${setToast} masterFilter=${masterFilter} setMasterFilter=${setMasterFilter} setView=${setView} target=${activeTarget}/>`:
        view==="property"?html`<${PropertyDirector} leaveGuard=${hotelGuard} draftStore=${draftStore} key=${staffId+":"+(activeTarget?.bundle?.record?.id||"property")} openRelated=${openWorkflowRecord} boot=${boot} setBusy=${setBusy} setToast=${setToast} onSaved=${refresh} target=${activeTarget}/>`:
        view==="assets"?html`<${AssetLibraryPanel} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="dated"?html`<${DatedInventory} key=${activeTarget?.datedId||activeTarget?.entityId||"dated"} initialEntityId=${activeTarget?.entityId||""} initialDatedId=${activeTarget?.datedId||""} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="air"?html`<${AirInventory} boot=${boot} setBusy=${setBusy} setToast=${setToast}/>`:
        view==="aircraft"?html`<${AircraftStudio} key=${activeTarget?.bundle?.aircraft?.id||"aircraft"} initialAirline=${aircraftAirline} boot=${boot} setBoot=${setBoot} setBusy=${setBusy} setToast=${setToast} target=${activeTarget}/>`:
        view==="quality"?html`<${Quality} key=${staffId} initialReview=${activeTarget?.review} boot=${boot} report=${quality.report} loading=${quality.loading} error=${quality.error} run=${runQuality} openRecord=${openWorkflowRecord}/>`:
        html`<${Audit} setBusy=${setBusy} setToast=${setToast}/>`}
    </main></div>
    ${busy?html`<div className="loading"><div className="loaderbox">${busy}</div></div>`:null}
    ${toast?html`<div className=${`toast ${toast.error?"error":""}`}>${toast.message}</div>`:null}
  </div>`
}
createRoot(document.getElementById("root")).render(html`<${React.StrictMode}><${App}/></${React.StrictMode}>`);
