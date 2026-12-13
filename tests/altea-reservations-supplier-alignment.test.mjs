import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('src/backend/SKANDI_CORE/reservations.js');
const ui=read('altea-embeds/altea-reservations/skandi-altea-reservations.part-06.js');
const generic=read('altea-embeds/altea-reservations/skandi-altea-reservations.js');
const sql=read('supabase/migrations/20261213033000_reservations_supplier_sale_guard.sql');
const helpers=core.slice(core.indexOf('function reservationAffiliateTicket('),core.indexOf('export async function searchReservationInventoryCore('));
const identity='b7d1899b-2ffa-4884-90e0-ad77ae49ae12';
const row={id:identity,entity_type:'PARTNER_TICKET',source:'TIQETS',source_reference:'975245',code:'TIQ-975245',status:'PUBLISHED',active:true,customer_visible:true,altea_visible:true,details:{distributionMode:'AFFILIATE_REDIRECT'},operations:{bookingAvailable:false}};
const clean=(v,n=200)=>String(v??'').trim().slice(0,n);
const upper=(v,n)=>clean(v,n).toUpperCase();
const arr=v=>Array.isArray(v)?v:[];
function offerHarness({available=true,verified=true,attribution=true,variants=true,saleStatus='available',throws=false}={}){
  let calls=0;
  const product=async(id,opts)=>{calls++;assert.equal(id,'975245');assert.equal(opts.currency,'USD');if(throws)throw Error('network');return {saleStatus,currency:'USD',displayPrice:140,variants:variants?[{id:'182970',label:'Two visits',description:'Dining',addon:false},{id:'2',addon:true}]:null}};
  const availability=async(id,start,end)=>{assert.equal(id,'975245');assert.equal(start,'2027-01-04');assert.equal(end,start);return {availabilityVerified:verified,salesEnabled:available,dates:available?[{date:start,availability:2,timeslots:[]}]:[],checkedAt:'2026-12-12T00:00:00Z'}};
  const run=new Function('upper','clean','arr','now','getTiqetsProductDetails','inspectTiqetsAvailability','verifiedTiqetsAffiliateUrl',helpers+';return {reservationAffiliateTicket,reservationTiqetsOffer};')(upper,clean,arr,()=> '2026-12-12T00:00:00Z',product,availability,async()=>attribution?'https://www.tiqets.com/en/park-p975245/?partner=example':'');
  return {...run,calls:()=>calls};
}
test('affiliate identity is fail-closed for supplier and legacy markers',()=>{
 const h=offerHarness();
 assert.equal(h.reservationAffiliateTicket(row),true);
 assert.equal(h.reservationAffiliateTicket({source:'SKANDI',code:'TIQ-975245'}),true);
 assert.equal(h.reservationAffiliateTicket({source:'SKANDI',details:{distributionMode:'AFFILIATE_REDIRECT'}}),true);
 assert.equal(h.reservationAffiliateTicket({source:'SKANDI',code:'TOUR-1'}),false);
});
test('staff supplier lookup returns verified affiliate link and variants only for published record',async()=>{
 const h=offerHarness();const input={serviceDate:'2027-01-04',currency:'USD'};
 for(const bad of [{status:'REVIEW'},{customer_visible:false},{altea_visible:false},{source:'SKANDI'}])assert.equal((await h.reservationTiqetsOffer({...row,...bad},input)).status,'NOT_PUBLISHED');
 assert.equal(h.calls(),0);
 const result=await h.reservationTiqetsOffer(row,input);
 assert.equal(result.status,'READY');assert.equal(result.price,140);assert.equal(result.currency,'USD');assert.equal(result.variants.length,1);assert.equal(result.variants[0].id,'182970');assert.match(result.affiliateUrl,/partner=/);
 assert.equal((await h.reservationTiqetsOffer(row,{...input,serviceDate:'2027-02-30'})).status,'INVALID_SERVICE_DATE');
});
test('provider failures, off-sale, missing variants or attribution never produce a checkout link',async()=>{
 for(const [opts,status] of [[{verified:false},'AVAILABILITY_UNVERIFIED'],[{available:false},'OFF_SALE'],[{saleStatus:'closed'},'OFF_SALE'],[{variants:false},'VARIANTS_UNVERIFIED'],[{attribution:false},'ATTRIBUTION_UNVERIFIED'],[{throws:true},'SUPPLIER_UNAVAILABLE']]){
  const result=await offerHarness(opts).reservationTiqetsOffer(row,{serviceDate:'2027-01-04',currency:'USD'});
  assert.equal(result.status,status);assert.equal(result.affiliateUrl,'');
 }
});
test('affiliate and unquoted package/ancillary additions are blocked before any booking RPC',async()=>{
 const body=core.slice(core.indexOf('export async function addReservationInventoryComponentCore('),core.indexOf('export async function releaseReservationInventoryComponentCore(')).replace(/^export /gm,'');
 let entity=row,calls=0;
 const run=new Function('upper','clean','arr','isUuid','requireReservationsAccessCore','select','qeq','rpcRequest',helpers+'\n'+body+';return addReservationInventoryComponentCore;')(upper,clean,arr,()=>true,async()=>({}),async()=>[entity],v=>'eq.'+v,async()=>{calls++;return{}});
 await assert.rejects(()=>run({bookingId:identity,entityId:identity}),/TIQETS_EXTERNAL_CHECKOUT_REQUIRED/);
 for(const type of ['PACKAGE','ANCILLARY']){entity={entity_type:type,source:'SKANDI'};await assert.rejects(()=>run({bookingId:identity,entityId:identity}),/INVENTORY_COMPONENT_QUOTE_REQUIRED/);}
 assert.equal(calls,0);
});
test('supplier check is scoped to partner ticket and no native reservation action appears',()=>{
 assert.match(core,/supplierEntityId&&\(!isUuid\(supplierEntityId\)\|\|type!=="PARTNER_TICKET"\)/);
 assert.match(core,/dated:affiliate\?\[\]/);
 assert.match(ui,/Continue to Tiqets/);assert.match(ui,/No SKANDI capacity is allocated and no PNR component is created/);
 const markup=ui.slice(ui.indexOf('function renderAffiliateExperience('),ui.indexOf('function renderExperiences('));
 assert.doesNotMatch(markup,/data-experience-entity/);
 assert.match(generic,/inventoryComponentIsExternal\(item\)/);
 assert.match(sql,/TIQETS_EXTERNAL_CHECKOUT_REQUIRED/);assert.match(sql,/INVENTORY_COMPONENT_QUOTE_REQUIRED/);assert.match(sql,/before insert or update on public.altea_booking_components/);assert.match(sql,/for share/);
});
