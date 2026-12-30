import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const backend=name=>read("src/backend/SKANDI_CORE/"+name+".js");
function compile(code,env,entry){
  const body=code.replace(/^import .*$/gm,"").replace(/^export /gm,"");
  return new Function(...Object.keys(env),body+"\nreturn "+entry)(...Object.values(env));
}
function boundary(){
  let staff={},rows=[],reads=[],messages=[],redirects=[],webCalls=0,listener;
  const requireReservationsAccessCore=compile(backend("reservationAccess"),{
    getStaffPortalSessionCore:async()=>staff
  },"requireReservationsAccessCore");
  const readReservationLedgerCore=compile(backend("reservationLedger"),{
    requireReservationsAccessCore,restRequest:async input=>{
      reads.push(input);
      if(rows instanceof Error)throw rows;
      return rows;
    }
  },"readReservationLedgerCore");
  const handleReservationSearch=compile(backend("reservationDesk.web"),{
    readReservationLedgerCore,Permissions:{SiteMember:"members"},
    webMethod:(permission,method)=>{assert.equal(permission,"members");return method;}
  },"handleReservationSearch");
  const $w=id=>{
    assert.equal(id,"#alteaReservationsEmbed");
    return {
      onMessage:fn=>{listener=fn;},
      postMessage:message=>{assert.ok(listener);messages.push(message);}
    };
  };
  $w.onReady=fn=>fn();
  compile(read("src/pages/Reservations.ly2n8.js"),{
    $w,handleReservationSearch,wixLocation:{to:url=>redirects.push(url)},
    handleReservationsAction:async()=>{webCalls++;throw new Error("MODULE_LOAD_ERROR");}
  },"undefined");
  const send=async(payload={},type="ALTEA_SEARCH_BOOKINGS",source="SKANDI_DUFFEL_RESERVATIONS")=>{
    const start=messages.length;
    await listener({data:{type,source,payload,requestId:"desk_ledger_test"}});
    return messages.slice(start);
  };
  return {send,staff,reads,messages,redirects,setRows:value=>{rows=value;},facadeCalls:()=>webCalls};
}
const agent={loggedIn:true,authorized:true,profile:{id:"test-agent",unneeded:"omit"},permissionPreset:"read-only",permissionKeys:["altea"]};
test("The Wix controller ignores foreign sources and routes status only to masterPage",async()=>{
  const b=boundary();
  assert.equal(b.messages[0].type,"DUFFEL_PARENT_READY");
  assert.equal(b.messages[0].payload.independentLedger,true);
  assert.deepEqual(await b.send({},"ALTEA_SEARCH_BOOKINGS","wrong"),[]);
  assert.deepEqual(await b.send({connected:true},"ALTEA_SYSTEM_CONTEXT"),[]);
  assert.equal(b.facadeCalls(),0);
  assert.equal(b.reads.length,0);
});
test("The independent ledger enforces active staff access, preserves the login redirect and never trusts a supplied role",async()=>{
  const b=boundary();
  const anonymous=await b.send({permissionPreset:"all",profile:{id:"spoof"}});
  assert.equal(anonymous.at(-1).payload.code,"AUTH_REQUIRED");
  assert.deepEqual(b.redirects,["/riaintra"]);
  Object.assign(b.staff,agent,{permissionKeys:[]});
  assert.equal((await b.send({permissionKeys:["altea"]})).at(-1).payload.code,"ALTEA_ACCESS_DENIED");
  assert.equal(b.reads.length,0);
  assert.equal(b.facadeCalls(),0);
});
test("A read-only staff session can search the actual ledger when provider modules cannot load",async()=>{
  const b=boundary();
  Object.assign(b.staff,agent);
  b.setRows([
    {id:"a",booking_reference:"DEMO123",customer_name:"Fixture",total_amount:42,status:"draft",payload:{secret:"omit"},payment_reference:"omit"},
    {id:"b",booking_reference:"DEMO234",customer_name:"Fixture",status:"confirmed"}
  ]);
  const [progress,result]=await b.send({query:"fIxTuRE",status:"Draft",profile:{id:"other"}});
  assert.equal(progress.type,"ALTEA_LEDGER_PROGRESS");
  assert.equal(result.type,"ALTEA_BOOKINGS_RESULT");
  assert.equal(result.requestId,"desk_ledger_test");
  assert.equal(result.source,"SKANDI_WIX_PARENT");
  assert.equal(result.payload.ok,true);
  assert.deepEqual(result.payload.bookings.map(row=>row.bookingReference),["DEMO123"]);
  assert.deepEqual(result.payload.session,{profile:{id:"test-agent"},permissionPreset:"read-only"});
  assert.doesNotMatch(JSON.stringify(result),/omit/);
  const [request]=b.reads;
  assert.equal(request.method,"GET");
  assert.equal(request.table,"altea_bookings");
  assert.doesNotMatch(request.query.select,/[*]|payload|payment_reference/);
  assert.equal(request.query.order,"updated_at.desc,id.asc");
  assert.equal((await b.send({query:"x,or=(id.neq.null)"})).at(-1).payload.bookings.length,0);
  assert.doesNotMatch(JSON.stringify(b.reads),/id\.neq/);
  assert.equal(b.facadeCalls(),0);
  b.setRows([]);
  assert.deepEqual((await b.send({limit:999})).at(-1).payload.bookings,[]);
  assert.equal(b.reads.at(-1).query.limit,"250");
});
test("Malformed ledger data and transport failures never look like a successful empty search",async()=>{
  const b=boundary();
  Object.assign(b.staff,agent);
  for(const value of [null,{},[{}],new Error("private provider diagnostics")]){
    b.setRows(value);
    const response=(await b.send()).at(-1);
    assert.equal(response.type,"ALTEA_ERROR");
    assert.equal(response.payload.code,"LEDGER_READ_FAILED");
    assert.doesNotMatch(JSON.stringify(response),/private provider diagnostics/);
  }
});
test("Combined bootstrap preserves available services and propagates session failures",async()=>{
  const src=backend("reservations");
  const body=src.slice(src.indexOf("async function unifiedBootstrap"),src.indexOf("export async function createAlteaLocalBookingCore"));
  let base=async()=>({bookings:[{id:"a"}],requirements:[]});
  const start=compile(body,{
    RESERVATIONS_FACADE_VERSION:"v",RESERVATIONS_ACTION_CONTRACT_VERSION:"v",getAlteaUnifiedBootstrapCore:input=>base(input),
    searchReservationInventoryCore:async()=>{throw Error("offline");},
    getTransferDcsBootstrapCore:async()=>({departures:[],persistenceAvailable:true})
  },"unifiedBootstrap");
  const legacy=await start();
  assert.equal(legacy.bookings[0].id,"a");
  assert.deepEqual(legacy.unavailable,["inventory"]);
  assert.equal(legacy.capabilities.inventoryControl,false);
  assert.equal(legacy.transferDcsPersistence,true);
  base=async()=>{throw new Error("guidance offline");};
  assert.deepEqual((await start({servicesOnly:true})).unavailable,["requirements","inventory"]);
  await assert.rejects(start(),/guidance offline/);
  base=async()=>{throw Object.assign(new Error("expired"),{code:"AUTH_REQUIRED"});};
  await assert.rejects(start({servicesOnly:true}),/expired/);
});
test("Supplier order failures remain identifiable and services-only reads never issue a second booking search",async()=>{
  const air=backend("duffelAir"),core=backend("reservations");
  const supplier=compile(air.slice(air.indexOf("export async function getDuffelWorkspaceBootstrapCore"),air.indexOf("export async function searchDuffelOffersCore")),{
    getDuffelEnvironment:async()=>"test",listDuffelOrdersCore:async()=>{throw new Error("unreachable");}
  },"getDuffelWorkspaceBootstrapCore");
  await assert.rejects(supplier(),/unreachable/);
  const bootstrap=compile(core.slice(core.indexOf("export async function getAlteaUnifiedBootstrapCore"),core.indexOf("export const RESERVATIONS_FACADE_VERSION")),{
    requireReservationsAccessCore:async()=>agent,RESERVATIONS_CORE_VERSION:"v",
    searchAlteaBookingsCore:()=>assert.fail("duplicate ledger read"),
    select:async table=>{assert.equal(table,"travel_requirements");return [];}
  },"getAlteaUnifiedBootstrapCore");
  const services=await bootstrap({servicesOnly:true});
  assert.equal("bookings" in services,false);
  assert.deepEqual(services.requirements,[]);
});
