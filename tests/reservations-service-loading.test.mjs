import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";

// Run the actual Wix controller, guard and read modules. Make any dependency
// on the full action facade or rendering stack a hard failure during import.
const src=new URL("../src/",import.meta.url);
const core="backend/SKANDI_CORE/";
const id="00000000-0000-4000-8000-000000000003";
const responses=[],calls=[],redirects=[];
let onMessage,staff,failTable="",failOrders=false;
const tables={
  inventory_master_entities:[{id:"room",entity_type:"HOTEL",name:"Test Hotel",status:"PUBLISHED",altea_visible:true,active:true}],
  inventory_catalog_entries:[],inventory_dated_inventory:[],
  travel_requirements:[{id:"guide",title:"Test guidance"}],
  altea_bookings:[{id,booking_reference:"DEMO123",status:"draft"}],
  altea_booking_components:[{id:"transfer",booking_id:id,component_type:"TRANSFER",status:"CONFIRMED",supplier:"LOCAL",payload:{}}],
  altea_segments:[],altea_passengers:[],altea_documents:[],altea_pnr_history:[],
  altea_booking_documents:[],altea_external_experience_offers:[]
};
const fakes={
  "@wix/web-methods":`export const Permissions={SiteMember:"staff-member"};
    export const webMethod=(permission,method)=>{
      if(permission!==Permissions.SiteMember)throw Error("wrong permissions");
      return method;
    }`,
  "wix-location-frontend":"export default {to:url=>globalThis.deskFixture.redirect(url)}",
  "wix-fetch":"export const fetch=()=>{throw Error('unexpected network')}",
  "wix-secrets-backend.v2":"export const secrets={getSecretValue:()=>{throw Error('unexpected secret')}}",
  "wix-auth":"export const elevate=fn=>fn",
  [core+"staffAuth"]:"export const getStaffPortalSessionCore=()=>globalThis.deskFixture.staff()",
  [core+"supabaseServer"]:`export const restRequest=input=>globalThis.deskFixture.read(input);
    export const rpcRequest=()=>{throw Error("unexpected mutation")};
    export const storageCreateSignedUploadUrl=rpcRequest,storageGetObjectInfo=rpcRequest,storageCreateSignedReadUrl=rpcRequest,
      storageGetPublicUrl=rpcRequest,storageUploadBase64Object=rpcRequest;`,
  [core+"duffelClient"]:`export class ProviderError extends Error {}
    export const getDuffelEnvironment=async()=>"test";
    export const duffelRequest=(path,options)=>globalThis.deskFixture.orders(path,options);`,
  [core+"reservations.web"]:`export const handleReservationsAction=()=>{throw Object.assign(new Error("unavailable"),{code:"MODULE_LOAD_ERROR"})};`
};

async function send(type,payload={}){
  const start=responses.length;
  await onMessage({data:{source:"SKANDI_DUFFEL_RESERVATIONS",type,payload,requestId:"desk_test"}});
  const reply=responses.slice(start).at(-1);
  assert.equal(reply?.source,"SKANDI_WIX_PARENT");
  assert.equal(reply.requestId,"desk_test");
  return reply;
}

test("Reservations reads load without the document, mail or general action module",async t=>{
  const hooks=registerHooks({
    resolve(specifier,context,next){
      if(Object.hasOwn(fakes,specifier))return {url:"data:text/javascript,"+encodeURIComponent(fakes[specifier]),shortCircuit:true};
      if(/(?:pdfkit|bwip-js|atbTicket|bookingDocuments|experiencePaymentEmail|@wix\/automations|reservations\.web)/.test(specifier))
        throw Error("MODULE_LOAD_ERROR "+specifier);
      if(specifier.startsWith(core))return {url:new URL(specifier+".js",src).href,shortCircuit:true};
      return next(specifier,context);
    },
    load(url,context,next){
      if(url.startsWith(src.href))return {format:"module",source:readFileSync(new URL(url),"utf8"),shortCircuit:true};
      return next(url,context);
    }
  });
  globalThis.deskFixture={
    staff:async()=>staff,redirect:url=>redirects.push(url),
    read:async({method,table})=>{
      assert.equal(method,"GET");
      calls.push(table);
      if(failTable===table)throw Error("simulated private diagnostics");
      assert.ok(Object.hasOwn(tables,table),table);
      return structuredClone(tables[table]);
    },
    orders:async(path,options)=>{
      assert.equal(path,"/air/orders");
      assert.equal(options.method||"GET","GET");
      calls.push(path);
      if(failOrders)throw Error("simulated private diagnostics");
      return {data:[{id:"ord_demo",slices:[],passengers:[],total_currency:"USD",total_amount:"123.00"}]};
    }
  };
  globalThis.$w=Object.assign(selector=>{
    assert.equal(selector,"#alteaReservationsEmbed");
    return {onMessage:fn=>{onMessage=fn;},postMessage:m=>responses.push(m)};
  },{onReady:fn=>fn()});
  t.after(()=>{hooks.deregister();delete globalThis.$w;delete globalThis.deskFixture;});
  await import(new URL("pages/Reservations.ly2n8.js",src));
  assert.equal(responses[0].payload.independentServiceReads,true);

  await t.test("Both service boundaries check membership and staff permissions before reading",async()=>{
    for(const type of ["ALTEA_UNIFIED_BOOTSTRAP","DUFFEL_APP_READY"]){
      staff={};
      assert.equal((await send(type)).payload.code,"AUTH_REQUIRED");
      staff={loggedIn:true,authorized:true,profile:{id},permissionKeys:[]};
      assert.equal((await send(type,{permissionPreset:"all"})).payload.code,"ALTEA_ACCESS_DENIED");
    }
    assert.deepEqual(redirects,["/riaintra","/riaintra"]);
    assert.deepEqual(calls,[]);
  });
  staff={loggedIn:true,authorized:true,profile:{id},permissionKeys:["altea"],permissionPreset:"read-only"};
  await t.test("A read-only agent can load all four data sources and open an existing file",async()=>{
    const data=await send("ALTEA_UNIFIED_BOOTSTRAP",{servicesOnly:true});
    assert.equal(data.type,"ALTEA_UNIFIED_BOOTSTRAP_RESULT");
    assert.equal(data.payload.inventory[0].name,"Test Hotel");
    assert.equal(data.payload.requirements[0].title,"Test guidance");
    assert.equal(data.payload.transferDepartures.length,1);
    assert.deepEqual(data.payload.unavailable,[]);
    assert.equal(data.payload.bookings,undefined);
    assert.equal((await send("DUFFEL_APP_READY")).payload.orders[0].id,"ord_demo");
    assert.equal((await send("DUFFEL_LIST_ORDERS")).type,"DUFFEL_ORDERS_RESULT");
    assert.equal((await send("ALTEA_GET_BOOKING",{bookingId:id})).payload.workspace.booking.bookingReference,"DEMO123");
    assert.equal((await send("ALTEA_TRANSFER_DCS_BOOTSTRAP")).payload.departures.length,1);
    assert.equal((await send("INVENTORY_SEARCH_SELLABLE",{query:"hotel"})).payload.items.length,1);
  });
  await t.test("Inventory or supplier failure does not discard unrelated reads or leak diagnostics",async()=>{
    failTable="inventory_master_entities";
    const data=(await send("ALTEA_UNIFIED_BOOTSTRAP",{servicesOnly:true})).payload;
    assert.deepEqual(data.unavailable,["inventory"]);
    assert.equal(data.inventory,undefined);
    assert.equal(data.transferDepartures.length,1);
    assert.equal(data.requirements.length,1);
    assert.equal((await send("DUFFEL_APP_READY")).type,"DUFFEL_BOOTSTRAP_RESULT");
    failTable="";failOrders=true;
    const failed=await send("DUFFEL_APP_READY");
    assert.equal(failed.type,"DUFFEL_ERROR");
    assert.equal(failed.payload.code,"SUPPLIER_ORDERS_UNAVAILABLE");
    assert.doesNotMatch(JSON.stringify(failed),/private diagnostics/);
    assert.equal((await send("ALTEA_UNIFIED_BOOTSTRAP",{servicesOnly:true})).payload.inventory.length,1);
  });
  await t.test("Read methods reject requests for unrestricted actions",async()=>{
    const {readReservationServices}=await import(core+"reservationServices.web");
    const {readReservationOrders}=await import(core+"reservationOrders.web");
    const before=calls.length;
    for(const type of ["DUFFEL_CREATE_ORDER","ALTEA_UPDATE_BOOKING","ALTEA_AGENT_WORK","constructor"]){
      assert.equal((await readReservationOrders({type})).responseType,"DUFFEL_ERROR");
      assert.equal((await readReservationServices({type})).responseType,"ALTEA_ERROR");
    }
    assert.equal(calls.length,before);
  });
});
