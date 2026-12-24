// Server-owned column names and data paths. No source path, template HTML,
// SQL, passenger identifier or example value comes from a saved design.
function labels(en,sv,no,da,fi){return {en,sv,no,da,fi};}
export const bookingTables={
  passengers:{
    title:labels("Passengers","Resenärer","Reisende","Rejsende","Matkustajat"),
    defaults:["given","family"],
    columns:{
      given:labels("First name","Förnamn","Fornavn","Fornavn","Etunimi"),
      family:labels("Last name","Efternamn","Etternavn","Efternavn","Sukunimi")
    }
  },
  flights:{
    title:labels("Flight itinerary","Flygresor","Flyreiser","Flyrejser","Lennot"),
    defaults:["flight","origin","destination","departure","arrival"],
    columns:{
      flight:labels("Flight","Flyg","Fly","Fly","Lento"),
      origin:labels("From","Från","Fra","Fra","Mistä"),
      destination:labels("To","Till","Til","Til","Minne"),
      departure:labels("Departure","Avgång","Avgang","Afgang","Lähtö"),
      arrival:labels("Arrival","Ankomst","Ankomst","Ankomst","Saapuminen"),
      fromTerminal:labels("Departure terminal","Avgångsterminal","Avgangsterminal","Afgangsterminal","Lähtöterminaali"),
      toTerminal:labels("Arrival terminal","Ankomstterminal","Ankomstterminal","Ankomstterminal","Saapumisterminaali")
    }
  },
  hotels:{
    title:labels("Hotel stays","Hotellvistelser","Hotellopphold","Hotelophold","Hotellimajoitukset"),
    defaults:["hotel","checkIn","checkOut","rooms"],
    columns:{
      hotel:labels("Hotel","Hotell","Hotell","Hotel","Hotelli"),
      checkIn:labels("Check-in","Incheckning","Innsjekk","Indtjekning","Sisäänkirjautuminen"),
      checkOut:labels("Check-out","Utcheckning","Utsjekk","Udtjekning","Uloskirjautuminen"),
      rooms:labels("Rooms","Rum","Rom","Værelser","Huoneet"),
      board:labels("Board","Måltider","Måltider","Forplejning","Ateriat"),
      reference:labels("Hotel reference","Hotellreferens","Hotellreferanse","Hotelreference","Hotelliviite")
    }
  },
  items:{
    title:labels("Booking items","Bokningsposter","Bestillingslinjer","Bookinglinjer","Varauksen osat"),
    defaults:["title","quantity"],
    columns:{
      title:labels("Service","Tjänst","Tjeneste","Ydelse","Palvelu"),
      quantity:labels("Quantity","Antal","Antall","Antal","Määrä")
    }
  }
};
const fail=code=>{throw Error(code);};
const invalid=()=>fail("CREATOR_BOOKING_TABLE");
export function tableConfig(value){
  if(!value||typeof value.source!=="string"||!Object.hasOwn(bookingTables,value.source)||
     !Array.isArray(value.columns)||!value.columns.length||value.columns.length>6||
     new Set(value.columns).size!==value.columns.length||
     value.columns.some(k=>typeof k!=="string"||!Object.hasOwn(bookingTables[value.source].columns,k))||
     Object.keys(value).some(k=>!["source","columns","required"].includes(k))||
     value.required!==undefined&&typeof value.required!=="boolean")invalid();
  return {source:value.source,columns:[...value.columns],required:value.required===true};
}
const limit=149; // The rich PDF renderer allows 150 rows including the header.
const overflow=()=>fail("DOCUMENT_BOOKING_ROWS_LIMIT");
const clean=v=>{
  if(typeof v==="number"&&Number.isFinite(v))return String(v);
  if(v==null)return "";
  if(typeof v!=="string"||v.length>500||/[\x00-\x1f]/.test(v))fail("DOCUMENT_BOOKING_ROW_INVALID");
  return v.trim();
};
const esc=v=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const array=v=>Array.isArray(v)?v:[];
// Keep the supplier's local clock and any explicit offset. Let the PDF wrap
// the date and time separately, without converting between time zones.
function cell(key,value){
  const v=clean(value);
  if(!["departure","arrival","checkIn","checkOut"].includes(key))return v;
  return v.replace(/^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/,
    (_,date,time,seconds,zone)=>date+" "+time+(seconds&&!/^:00(?:\.0+)?$/.test(seconds)?seconds:"")+(zone?" "+zone:""));
}
function requested(layout){
  const groups=new Map();
  for(const s of layout.sections||[]){
    if(!s.repeat)continue;
    const {source,columns}=tableConfig(s.repeat);
    if(!groups.has(source))groups.set(source,new Set());
    for(const key of columns)groups.get(source).add(key);
  }
  return groups;
}
export function testTableRows(layout,input={}){
  const sources=requested(layout);
  if(!input||typeof input!=="object"||Array.isArray(input))invalid();
  const out={};
  for(const [key,rows] of Object.entries(input)){
    if(!sources.has(key)||!Array.isArray(rows)||rows.length>12)invalid();
    out[key]=rows.map(row=>{
      if(!row||typeof row!=="object"||Array.isArray(row)||Object.entries(row).some(([k,v])=>
        !sources.get(key).has(k)||typeof v!=="string"||v.length>120||/[\x00-\x1f]/.test(v)))invalid();
      return row;
    });
  }
  return out;
}
// Expand after language and conditions have been resolved. Only escaped,
// selected cells and authored titles enter the member copy or pinned schema.
export function expandBookingTables(layout,rows={},outline=false){
  if(!layout.sections?.some(s=>s.repeat))return layout;
  const sections=[];
  let cells=0,characters=0;
  for(const section of layout.sections){
    if(!section.repeat){sections.push(section);continue;}
    const {source,columns,required}=tableConfig(section.repeat);
    const data=array(rows[source]);
    if(data.length>limit)overflow();
    const values=outline?[columns.map(()=>"—")]:data.map(row=>columns.map(k=>cell(k,row?.[k]))).filter(row=>row.some(Boolean));
    if(!values.length){
      if(required)fail("DOCUMENT_BOOKING_ROWS_MISSING");
      continue;
    }
    if(!outline&&required&&values.length!==data.length)fail("DOCUMENT_BOOKING_ROWS_MISSING");
    const titles=columns.map(key=>bookingTables[source].columns[key][layout.language||"en"]);
    if(titles.some(v=>typeof v!=="string"))fail("DOCUMENT_LANGUAGE_UNAVAILABLE");
    cells+=values.length*columns.length;
    if(cells>1800)overflow();
    const header=titles.map(title=>"<th>"+esc(title)+"</th>").join("");
    const body=values.map(row=>"<tr>"+row.map(v=>"<td>"+esc(v||"—")+"</td>").join("")+"</tr>").join("");
    const bodyHtml="<table><thead><tr>"+header+"</tr></thead><tbody>"+body+"</tbody></table>";
    characters+=bodyHtml.length;
    if(characters>160000)overflow();
    sections.push({format:"heading",title:section.title,bodyHtml,body:""});
  }
  return {...layout,sections};
}

// These paths describe normalized orders saved by the air and stays adapters.
// An offer, an unconfirmed search or a traveler input object is never a source.
const names={given:"givenName",family:"familyName"};
const legs={carrier:"marketingCarrier.iataCode",flight:"marketingFlightNumber",alternate:"flightNumber",
  origin:"origin.iataCode",destination:"destination.iataCode",departure:"departingAt",arrival:"arrivingAt",
  fromTerminal:"originTerminal",toTerminal:"destinationTerminal"};
const stays={hotel:"accommodation.name",checkIn:"checkInDate",checkOut:"checkOutDate",rooms:"rooms",
  board:"boardType",reference:"reference"};
function pathsFor(paths,columns){
  return Object.entries(paths).filter(([key])=>columns.has(key)||columns.has("flight")&&["carrier","alternate"].includes(key));
}
function flight(row){
  const carrier=clean(row.carrier),number=clean(row.flight)||clean(row.alternate);
  const code=number&&carrier&&!number.toUpperCase().startsWith(carrier.toUpperCase())?carrier+number:number;
  return {...row,flight:code};
}
function roomCount(value){
  if(Array.isArray(value))return value.length||"";
  return Number.isInteger(Number(value))&&Number(value)>0?String(value):"";
}
function fromObject(v,paths,columns){
  return Object.fromEntries(pathsFor(paths,columns).map(([key,path])=>
    [key,path.split(".").reduce((p,k)=>p?.[k],v)]));
}
function confirmedRows(payload,source,columns){
  const air=active(payload?.airOrder)?payload.airOrder:null;
  const stay=active(payload?.stayBooking)?payload.stayBooking:null;
  if(source==="passengers"){
    const passengers=array(air?.passengers);
    return (passengers.length?passengers:array(stay?.guests)).map(p=>fromObject(p,names,columns));
  }
  if(source==="flights")return array(air?.slices).flatMap(s=>array(s?.segments).map(seg=>flight(fromObject(seg,legs,columns))));
  if(source==="hotels"&&stay){
    const row=fromObject(stay,stays,columns);
    return [{...row,rooms:roomCount(row.rooms)}];
  }
  return [];
}
const active=r=>!!r&&!r.cancelledAt&&!r.payload?.cancelledAt&&
  !["CANCELLED","CANCELED","REMOVED","VOID","VOIDED","UN","UC","HX","XX"].includes(String(r.status||"").trim().toUpperCase());
function reservationRows(context,source,bookingId,columns){
  // ALTEA context has already passed the reservation grant. Preserve its own
  // manifest and segment order. An explicit cancellation cannot revive a cart row.
  const scoped=rows=>{
    if(rows.some(r=>!bookingId||r?.booking_id!==bookingId))fail("DOCUMENT_BOOKING_REQUIRED");
    return rows.filter(active);
  };
  if(source==="passengers"){
    const rows=array(context.passengers);
    if(rows.length)return scoped(rows).map(p=>({given:p.first_name,family:p.last_name}));
  }
  if(source==="flights"){
    const rows=array(context.segments).filter(s=>/^(?:FLIGHT|AIR|AIR_FLIGHT)$/i.test(s.segment_type||""));
    if(rows.length)return scoped(rows).map(s=>{
      const p=s.payload||{},carrier=p.marketingCarrier?.iataCode||p.marketingCarrierCode||p.carrierCode;
      return flight({carrier,flight:s.flight_number||p.flightNumber||p.marketingFlightNumber,
        origin:p.origin?.iataCode||s.origin?.iataCode||s.origin||p.origin,
        destination:p.destination?.iataCode||s.destination?.iataCode||s.destination||p.destination,
        departure:s.departing_at||p.departingAt||p.departureDateTime||[s.start_date||s.departure_date,s.start_time||s.departure_time].filter(Boolean).join("T"),
        arrival:s.arriving_at||p.arrivingAt||p.arrivalDateTime||[p.arrivalDate||s.end_date||s.return_date,s.end_time||s.arrival_time].filter(Boolean).join("T"),
        fromTerminal:s.origin_terminal||p.originTerminal||p.departureTerminal,
        toTerminal:s.destination_terminal||p.destinationTerminal||p.arrivalTerminal});
    });
  }
  // A synced air order can precede the ALTEA segments. Never fall back
  // to it if the reservation already supplied (possibly cancelled) rows.
  if((source==="flights"||source==="passengers")&&context.airOrder){
    const data=confirmedRows({airOrder:context.airOrder},source,columns);
    if(data.length||!active(context.airOrder))return data;
  }
  if(source==="hotels"){
    let rows=array(context.segments).filter(s=>/HOTEL|ACCOM/i.test(s.segment_type||""));
    if(!rows.length)rows=array(context.components).filter(c=>/HOTEL|ACCOM/i.test(c.component_type||""));
    if(rows.length)return scoped(rows).map(s=>{
      const p=s.payload||{};
      return {hotel:s.hotel_name||p.hotelName||p.accommodationName||p.accommodation?.name||s.title,
        checkIn:s.departure_date||p.checkInDate||p.checkIn||s.start_date||s.service_date,
        checkOut:s.return_date||p.checkOutDate||p.checkOut||s.end_date,
        rooms:roomCount(p.roomCount??p.rooms??(s.segment_type?s.quantity:null)),board:s.board_basis||p.boardBasis||p.boardType,
        reference:p.reference||p.bookingReference||s.hotel_reference};
    });
  }
  if(source==="items"&&array(context.components).length)
    return scoped(context.components).map(c=>({title:c.title||c.payload?.title,quantity:c.quantity}));
  return null;
}

// The manager and linked-cart routes never select a passenger or order object.
// Check the revision on every narrow read so a changed cart cannot mix versions.
async function readLeaves(request,cart,paths){
  if(!cart.updated_at)fail("DOCUMENT_CHANGED_RELOAD");
  const select=["cart_id","updated_at",...paths.map(([key,path])=>key+":payload->"+path.split(".").join("->"))].join(",");
  const rows=await request({table:"booking_carts",query:{cart_id:"eq."+cart.cart_id,select,limit:2}});
  if(rows?.length!==1||rows[0].cart_id!==cart.cart_id||rows[0].updated_at!==cart.updated_at)fail("DOCUMENT_CHANGED_RELOAD");
  return rows[0];
}
const stateFields=key=>[["h_status",key+".status"],["h_cancelled",key+".cancelledAt"]];
const available=row=>active({status:row.h_status,cancelledAt:row.h_cancelled});
async function indexed(request,cart,prefix,columns,marker,maximum){
  const result=[];
  const batch=Math.min(10,Math.floor(32/(columns.length+1)));
  // Fetch a marker as well as selected leaves. An empty optional cell must not
  // end the iteration before later passengers or connecting flights.
  for(let i=0;i<=maximum;i+=batch){
    const paths=i?[]:stateFields(prefix.split(".")[0]);
    for(let j=0;j<batch;j++){
      for(const [key,path] of [["seen",marker],...columns])
        paths.push(["r"+j+"_"+key.toLowerCase(),prefix+"."+(i+j)+"."+path]);
    }
    const values=await readLeaves(request,cart,paths);
    if(!i&&!available(values))return [];
    for(let j=0;j<batch;j++){
      const read=k=>values["r"+j+"_"+k.toLowerCase()];
      if(read("seen")==null&&columns.every(([key])=>read(key)==null))return result;
      if(result.length>=maximum)overflow();
      result.push(Object.fromEntries(columns.map(([key])=>[key,read(key)])));
    }
  }
  return result;
}
async function cartRows(request,cart,source,columns){
  if(source==="passengers"){
    const fields=pathsFor(names,columns);
    const passengers=await indexed(request,cart,"airOrder.passengers",fields,"id",limit);
    return passengers.length?passengers:indexed(request,cart,"stayBooking.guests",fields,"type",limit);
  }
  if(source==="hotels"){
    const fields=pathsFor(stays,columns);
    const paths=fields.map(([key,path])=>["h_"+key.toLowerCase(),"stayBooking."+path]);
    const row=await readLeaves(request,cart,[...stateFields("stayBooking"),...paths]);
    if(!available(row))return [];
    const hotel=Object.fromEntries(fields.map(([key])=>[key,row["h_"+key.toLowerCase()]]));
    return [{...hotel,rooms:roomCount(hotel.rooms)}];
  }
  const result=[];
  for(let i=0;i<=limit;i++){
    const part=await indexed(request,cart,"airOrder.slices."+i+".segments",pathsFor(legs,columns),"id",limit-result.length);
    if(!part.length)break;
    result.push(...part.map(flight));
  }
  return result;
}
export async function loadBookingRows(layout,request,{cart,owned=false,context,bookingId}){
  const out={};
  for(const [source,columns] of requested(layout)){
    const local=context?reservationRows(context,source,bookingId,columns):null;
    if(local){out[source]=local;continue;}
    if(!cart?.cart_id)continue;
    if(source==="items"){
      const select=["cart_id",...columns].join(",");
      const items=await request({table:"booking_cart_items",query:{cart_id:"eq."+cart.cart_id,select,order:"created_at.asc,id.asc",limit:limit+1}});
      if(!Array.isArray(items)||items.some(r=>r.cart_id!==cart.cart_id))fail("DOCUMENT_BOOKING_REQUIRED");
      if(items.length>limit)overflow();
      out.items=items.map(r=>({title:r.title,quantity:r.quantity}));
    }else out[source]=owned?confirmedRows(cart.payload,source,columns):await cartRows(request,cart,source,columns);
  }
  return out;
}
