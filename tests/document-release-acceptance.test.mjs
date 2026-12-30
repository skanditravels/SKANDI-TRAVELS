import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {inventory} from "../scripts/lib/inventory.mjs";
import {compilePage} from "../scripts/lib/compile.mjs";
import {text} from "../src/backend/SKANDI_CORE/platformValidation.js";

// Use the actual backend request builders and resource checks. Only Wix, identity
// and the provider response are simulated. No account or network is required.
function core(name, dependencies, exports) {
  const source=readFileSync(new URL("../src/backend/SKANDI_CORE/"+name+".js",import.meta.url),"utf8")
    .replace(/^import\b[\s\S]*?;/gm,"").replace(/^export /gm,"");
  return Function(...Object.keys(dependencies),source+"\nreturn {"+exports+"};")(...Object.values(dependencies));
}
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const component={id:id(1),booking_id:id(2),component_type:"TRANSFER",status:"CONFIRMED",supplier:"SKANDI",payload:{datedInventoryId:id(3)}};
const passenger={id:id(4),booking_id:component.booking_id};
const allocation={component_id:component.id,service_id:id(5),passenger_ids:[passenger.id]};
const assignment={type:"ALLOCATE_TRANSPORT_DEMAND",payload:{
  serviceId:allocation.service_id,componentId:component.id,expectedUpdatedAt:"2026-12-15T10:30:00Z",
  passengerIds:[passenger.id],actor:"ignored"
}};
const checkoff={componentId:component.id,passengerId:passenger.id,agentId:"ignored",patch:{voucherVerified:true}};

function fixture({groups=["occ"],preset="standard",unavailable=false,receipt={componentId:component.id,serviceId:allocation.service_id,released:false,allocatedCount:1}}={}) {
  const calls=[];
  const staff=async()=>({loggedIn:true,authorized:true,permissionGroups:groups,permissionKeys:["dcs"],permissionPreset:preset,profile:{id:id(6),skId:"AB1234"}});
  const transport=core("supabaseServer",{
    text,elevate:fn=>fn,secrets:{getSecretValue:async key=>key==="SUPABASE_URL"?"https://fixture.supabase.co":"fixture"},
    SkandiError:class extends Error{},
    fetch:async(url,options)=>{
      const {pathname,searchParams}=new URL(url);
      const key=pathname.slice("/rest/v1/".length);
      const body=options.body&&JSON.parse(options.body);
      calls.push({key,method:options.method,query:searchParams,body});
      if(unavailable&&key.startsWith("ops_transfer"))throw Error("offline");
      const responses={
        ops_transfer_allocations:[allocation],altea_booking_components:[component],altea_passengers:[passenger],
        "rpc/ops_transport_allocate_transfer":receipt,
        "rpc/ops_transfer_checkoff":{ok:true,componentId:component.id,passengerId:passenger.id}
      };
      return Response.json(responses[key]??[]);
    }
  },"restRequest,rpcRequest");
  const ops=core("opsControl",{...transport,requireStaffPortalSessionCore:staff,ROSTER_ASSIGNMENT_SOURCES:{}},"handleOpsControlActionCore");
  const {requireReservationsAccessCore:authorizeReservations}=core("reservationAccess",{getStaffPortalSessionCore:staff},"requireReservationsAccessCore");
  const reservations=core("reservations",{...transport,authorizeReservations},"loadOpsTransferAllocationProjection,updateTransferDcsPassengerCore");
  return {calls,...transport,...ops,...reservations};
}

test("the allocation, projection and check-off reach the shared transport with the signed-in actors",async()=>{
  const api=fixture();
  assert.equal((await api.handleOpsControlActionCore(assignment)).ok,true);
  const write=api.calls[0];
  assert.equal(write.key,"rpc/ops_transport_allocate_transfer");
  assert.equal(write.method,"POST");
  assert.deepEqual(write.body.p_data,{...assignment.payload,actor:"AB1234",release:false});
  const projection=await api.loadOpsTransferAllocationProjection([component]);
  assert.equal(projection.available,true);
  assert.deepEqual(projection.allocations.get(component.id),allocation);
  const read=api.calls.findLast(c=>c.key==="ops_transfer_allocations");
  assert.equal(read.method,"GET");
  assert.equal(read.query.get("component_id"),"in.("+component.id+")");
  assert.equal((await api.updateTransferDcsPassengerCore(checkoff)).opsManaged,true);
  const checked=api.calls.at(-1);
  assert.equal(checked.key,"rpc/ops_transfer_checkoff");
  assert.equal(checked.method,"POST");
  assert.deepEqual(checked.body.p_data,{...checkoff,bookingId:component.booking_id,agentId:id(6)});
});

test("read-only staff, unrelated targets and unregistered resources cannot write through the transport",async()=>{
  const api=fixture({groups:["operations"],preset:"read-only"});
  await assert.rejects(api.handleOpsControlActionCore(assignment),/WRITE_DENIED/);
  await assert.rejects(api.updateTransferDcsPassengerCore(checkoff),/WRITE_ACCESS_DENIED/);
  await assert.rejects(api.restRequest({table:"ops_transfer_unknown"}),/OBJECT_NOT_ALLOWED/);
  await assert.rejects(api.rpcRequest({functionName:"ops_transfer_unknown"}),/RPC_NOT_ALLOWED/);
  assert.equal(api.calls.length,0);
  const operator=fixture();
  await assert.rejects(operator.updateTransferDcsPassengerCore({...checkoff,bookingId:id(8)}),/MISMATCH/);
  assert(operator.calls.every(c=>c.method==="GET"));
});

test("an unavailable allocation ledger stays unavailable and never substitutes a whole booking",async()=>{
  const api=fixture({unavailable:true});
  const view=await api.loadOpsTransferAllocationProjection([component]);
  assert.equal(view.available,false);
  assert.equal(view.allocations.size,0);
  assert.deepEqual(api.calls.map(c=>c.key),["ops_transfer_allocations"]);
});

test("OPS accepts matching writes and retries, never an empty or unrelated allocation receipt",async()=>{
  const ids={componentId:component.id,serviceId:allocation.service_id};
  const release={...assignment,payload:{...assignment.payload,release:true}};
  const retry={...ids,alreadyAllocated:true};
  const released={...ids,allocatedCount:0,released:true};
  for(const [action,receipt] of [[assignment,retry],[release,released]]){
    assert.equal((await fixture({receipt}).handleOpsControlActionCore(action)).ok,true);
  }
  for(const [action,receipt] of [[assignment,null],[assignment,{ok:true}],[assignment,released],[release,retry],
    [assignment,{...retry,componentId:id(7)}],[release,{...released,serviceId:id(7)}]]){
    await assert.rejects(fixture({receipt}).handleOpsControlActionCore(action),/ALLOCATION_UNVERIFIED/);
  }
});

test("compiled customer document pages keep their own light canvas inside a dark Wix host",async()=>{
  const root=fileURLToPath(new URL("..",import.meta.url));
  const {JSDOM}=createRequire(new URL("../scripts/package.json",import.meta.url))("jsdom");
  const {rows}=await inventory(root);
  for(const key of ["customerDocumentCenter","documentFiller"]){
    const page=rows.find(row=>row.key===key);
    const markup=await compilePage(root,page);
    const {window}=new JSDOM(markup);
    try{
      const doc=window.document;
      doc.body.style.backgroundColor="#121212";
      const canvas=doc.getElementById("skandi-app-root");
      assert.equal(window.getComputedStyle(canvas).backgroundColor,"rgb(255, 255, 255)");
      assert.equal(window.getComputedStyle(canvas.querySelector("main")).color,"rgb(18, 47, 82)");
      assert.equal(window.getComputedStyle(doc.body).backgroundColor,"rgb(18, 18, 18)");
    }finally{window.close();}
  }
});
