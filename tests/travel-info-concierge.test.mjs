import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const {parse}=createRequire(new URL('../scripts/package.json',import.meta.url))('acorn');
const source=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const helpers={
  arr:v=>Array.isArray(v)?v:[],
  clean:(v,n)=>String(v??'').trim().slice(0,n),
  lower:(v,n)=>String(v??'').toLowerCase().slice(0,n),
  upper:(v,n)=>String(v??'').toUpperCase().slice(0,n),
  travelDate:v=>v||null,travelTimestamp:v=>v||null
};
function extract(code,name){
  const node=parse(code,{ecmaVersion:'latest',sourceType:'module'}).body
    .map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n)
    .find(n=>n?.type==='FunctionDeclaration'&&n.id.name===name);
  assert.ok(node,name);
  return code.slice(node.start,node.end);
}
const plain=v=>JSON.parse(JSON.stringify(v));
test('Trip flight projection preserves confirmed zero and does not disclose passenger identity or provider references',async()=>{
  const code=await source('src/backend/SKANDI_CORE/customerProfile.js');
  const ctx=vm.createContext(helpers);
  vm.runInContext(['travelInfoBookedFlight','travelInfoBookedStay','travelInfoTripSummary'].map(n=>extract(code,n)).join('\n'),ctx);
  const order={id:'ord_private',status:'confirmed',bookingReference:'SECRET',slices:[{segments:[{origin:{iataCode:'ARN'},destination:{iataCode:'JFK'},passengers:[{id:'private',givenName:'private',baggages:[{type:'checked',quantity:0},{type:'carry_on',quantity:1,weight:8,weightUnit:'kg'},{type:'unknown'}]},{baggages:[]}]}]}]};
  const flight=plain(ctx.travelInfoBookedFlight(order));
  assert.equal(flight.segments[0].travelers[0].baggage[0].quantity,0);
  assert.equal(flight.segments[0].travelers[0].baggage.length,2);
  assert.deepEqual(flight.segments[0].travelers[1].baggage,[]);
  assert.doesNotMatch(JSON.stringify(flight),/private|SECRET/);
  assert.deepEqual(plain(ctx.travelInfoBookedFlight({...order,status:'held'})).segments,[]);
  assert.equal(ctx.travelInfoBookedStay({id:'bok_x',status:'cancelled'}).status,'cancelled');
  assert.equal(ctx.travelInfoBookedStay({id:'bok_x',status:'pending'}).status,'unconfirmed');
  assert.equal(ctx.travelInfoTripSummary({id:'x',bookingReference:'SECRET'}).bookingReference,undefined);
});
test('Trip detail requires owned booking before calling provider and does not auto-link profiles',async()=>{
  const code=await source('src/backend/SKANDI_CORE/customerProfile.js');
  const uuid='00000000-0000-4000-8000-000000000001';
  let providerCalls=0;
  let ownershipChecked=false;
  const ctx=vm.createContext({...helpers,requireContext:c=>{if(!c.memberId)throw Error('LOGIN_REQUIRED')},
    isUuid:v=>v===uuid,fail:code=>Error(code),
    bookingBundle:async(c,input,options)=>{assert.equal(input.bookingId,uuid);assert.equal(options.linkProfile,false);ownershipChecked=true;throw Error('BOOKING_NOT_FOUND')},
    getDuffelOrderCore:async()=>{providerCalls++},getDuffelStayBookingCore:async()=>{providerCalls++}
  });
  vm.runInContext(extract(code,'getCustomerTravelInfoCore'),ctx);
  await assert.rejects(()=>ctx.getCustomerTravelInfoCore({}, {bookingId:uuid}),/LOGIN_REQUIRED/);
  await assert.rejects(()=>ctx.getCustomerTravelInfoCore({memberId:'member'}, {bookingId:uuid}),/BOOKING_NOT_FOUND/);
  assert.ok(ownershipChecked);assert.equal(providerCalls,0);
  const facade=await source('src/backend/SKANDI_CORE/customerProfile.web.js');
  assert.match(facade,/getCustomerTravelInfo\s*=\s*webMethod\(Permissions\.SiteMember/);
});
test('Trip guide retains airport transfer and excludes duplicate flight component',async()=>{
  const code=await source('skandi-embeds/travel-info/skandi-travel-info.js');
  const wrapper=parse(code,{ecmaVersion:'latest'}).body[0].expression.callee.body.body;
  const node=wrapper.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='tripDetailHtml');
  assert.ok(node);
  const ctx=vm.createContext({arr:helpers.arr,text:String,esc:String,t:String,guideCard:(title,body)=>body,factsHtml:()=>'',tripFlightHtml:()=>''});
  vm.runInContext(code.slice(node.start,node.end),ctx);
  const result=ctx.tripDetailHtml({trip:{title:'Trip'},components:[{type:'AIRPORT_TRANSFER',title:'Transfer retained'},{type:'AIR',title:'Flight duplicate'}]});
  assert.match(result,/Transfer retained/);
  assert.doesNotMatch(result,/Flight duplicate/);
});
