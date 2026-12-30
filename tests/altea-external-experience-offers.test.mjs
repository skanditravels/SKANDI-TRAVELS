import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=read('src/backend/SKANDI_CORE/reservations.js');
const email=read('src/backend/SKANDI_CORE/experiencePaymentEmail.js');
const ui=read('altea-embeds/altea-reservations/skandi-altea-reservations.part-06.js');
const facade=read('src/backend/SKANDI_CORE/reservations.web.js');
const sql=read('supabase/staging/altea_external_experience_offers.sql');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const booking={id:id(1),status:'draft',customer_email:'customer@example.test',customer_name:'Example Customer',currency:'USD',booking_reference:'SKTEST',departure_date:'2027-01-01',return_date:'2027-01-10',payload:{language:'SV'}};
const entity={id:id(2),name:'Example attraction',entity_type:'PARTNER_TICKET',source:'TIQETS',source_reference:'975245'};
const pax={id:id(3),date_of_birth:'1990-05-01'};
const offer={status:'READY',variants:[{id:'42',label:'Adult',ageFrom:18,ageTo:null}],dates:[{date:'2027-01-04',availability:10}],affiliateUrl:'https://www.tiqets.com/en/example-p975245/?partner=approved',price:140,currency:'USD',checkedAt:'2026-12-13T00:00:00Z'};
const input={bookingId:booking.id,entityId:entity.id,serviceDate:'2027-01-04',variantId:'42',passengerIds:[pax.id],language:'SV',affiliateUrl:'https://untrusted.example/',price:1,customerEmail:'wrong@example.test'};
function harness({b={...booking},p=[pax],supplier={...offer},ready=true,triggerFails=false}={}){
  let row=null,emails=[],rpcCalls=[],patchCalls=[],historyCalls=[];
  const dependencies={
    clean:(v,n=12000)=>String(v??'').trim().slice(0,n),
    upper:(v,n=12000)=>String(v??'').trim().slice(0,n).toUpperCase(),
    lower:(v,n=12000)=>String(v??'').trim().slice(0,n).toLowerCase(),
    arr:v=>Array.isArray(v)?v:[],obj:v=>v&&typeof v==='object'?v:{},
    isUuid:v=>/^[0-9a-f-]{36}$/.test(String(v)),qeq:v=>'eq.'+v,now:()=>'2026-12-13T00:00:00Z',
    createHash,requireReservationsAccessCore:async i=>{assert.equal(i.write,true);return {profile:{id:id(4)}};},
    actor:s=>s.profile.id,bookingRow:async k=>k===b.id?b:null,
    select:async(table,q)=>table==='inventory_master_entities'?[entity]:table==='altea_passengers'?p:table==='altea_external_experience_offers'&&row&&q.booking_id==='eq.'+b.id&&q.id==='eq.'+row.id?[row]:[],
    reservationTiqetsOffer:async(e,i)=>{assert.equal(e.id,entity.id);assert.equal(i.serviceDate,input.serviceDate);return supplier;},
    rpcRequest:async({functionName,body})=>{rpcCalls.push({functionName,body});if(functionName==='altea_create_external_experience_offer'){if(!row)row={...body.p_offer,id:id(5),product_name:entity.name,supplier:'TIQETS',delivery_status:'OFFER_CREATED',supplier_status:'AWAITING_SUPPLIER'};return {...row};}if(row.delivery_status!=='OFFER_CREATED')throw Error('claimed');row={...row,delivery_status:'DISPATCHING'};return {...row};},
    experiencePaymentTriggerCore:async()=>{if(!ready)throw Error('not configured');return id(8);},
    dispatchExperiencePaymentEmailCore:async(triggerId,payload)=>{emails.push({triggerId,payload});if(triggerFails)throw Error('ambiguous');},
    patch:async(table,query,body)=>{patchCalls.push({table,query,body});assert.equal(table,'altea_external_experience_offers');assert.equal(query.delivery_status,'eq.DISPATCHING');row={...row,...body};return [{...row}];},
    history:async(...args)=>{historyCalls.push(args);}
  };
  const code=core.slice(core.indexOf('const EXPERIENCE_OFFER_TABLE='),core.indexOf('function reservationManagedDepartureQuote(')).replace(/^export /gm,'');
  const api=new Function(...Object.keys(dependencies),code+';return {createExternalExperienceOfferCore,requestExternalExperiencePaymentCore};')(...Object.values(dependencies));
  return {...api,requestExternalExperiencePaymentCore:input=>api.requestExternalExperiencePaymentCore(input,dependencies),
    emails,rpcCalls,patchCalls,historyCalls,getRow:()=>row};
}
test('offer derives recipient, supplier link, price and agent from authoritative records',async()=>{
 const h=harness(),r=await h.createExternalExperienceOfferCore(input),p=h.rpcCalls[0].body.p_offer;
 assert.equal(r.offer.deliveryStatus,'OFFER_CREATED');assert.equal(p.affiliate_url,offer.affiliateUrl);assert.equal(p.reference_price,140);assert.equal(p.customer_email,booking.customer_email);assert.equal(p.created_by_agent_user_id,id(4));assert.equal(h.emails.length,0);assert.equal(p.quantity,1);assert.equal(p.language,'SV');
 assert.equal((await h.createExternalExperienceOfferCore(input)).offer.id,r.offer.id);
});
test('invalid booking traveler, variant, date or supplier availability never creates offer',async()=>{
 for(const bad of [{passengerIds:[id(99)]},{passengerIds:[pax.id,pax.id]},{variantId:'99'},{serviceDate:'2027-02-30'},{serviceDate:'2027-02-01'}]){const h=harness();await assert.rejects(()=>h.createExternalExperienceOfferCore({...input,...bad}));assert.equal(h.rpcCalls.length,0);}
 const h=harness({p:[{...pax,date_of_birth:'2020-01-01'}]});await assert.rejects(()=>h.createExternalExperienceOfferCore(input),/EXPERIENCE_AGE_REVIEW_REQUIRED/);
 const unavailable=harness({supplier:{...offer,status:'OFF_SALE'}});await assert.rejects(()=>unavailable.createExternalExperienceOfferCore(input));assert.equal(unavailable.rpcCalls.length,0);
});
test('Wix email is claimed once and records requested rather than sent, paid or booked',async()=>{
 const h=harness(),r=await h.createExternalExperienceOfferCore(input);
 const sent=await h.requestExternalExperiencePaymentCore({bookingId:booking.id,offerId:r.offer.id});
 assert.equal(sent.offer.deliveryStatus,'LINK_REQUESTED');assert.equal(sent.offer.supplierStatus,'AWAITING_SUPPLIER');
 assert.equal(h.emails[0].payload.customerEmail,booking.customer_email);assert.equal(h.emails[0].payload.paymentUrl,offer.affiliateUrl);assert.equal(h.emails[0].payload.paymentStatus,'EXTERNAL_UNVERIFIED');assert.equal(h.emails[0].payload.language,'SV');assert.equal(h.rpcCalls[1].functionName,'altea_claim_external_experience_email');assert.equal(h.emails[0].payload.quantity,1);assert.equal(h.emails[0].payload.referencePrice,'USD 140');
 await h.requestExternalExperiencePaymentCore({bookingId:booking.id,offerId:r.offer.id});assert.equal(h.emails.length,1);
});
test('missing automation config retains saved offer; uncertain delivery is not retried',async()=>{
 const disabled=harness({ready:false}),r=await disabled.createExternalExperienceOfferCore(input);
 await assert.rejects(()=>disabled.requestExternalExperiencePaymentCore({bookingId:booking.id,offerId:r.offer.id}));assert.equal(disabled.getRow().delivery_status,'OFFER_CREATED');assert.equal(disabled.emails.length,0);
 const h=harness({triggerFails:true}),s=await h.createExternalExperienceOfferCore(input);
 assert.equal((await h.requestExternalExperiencePaymentCore({bookingId:booking.id,offerId:s.offer.id})).offer.deliveryStatus,'DELIVERY_UNKNOWN');
 await h.requestExternalExperiencePaymentCore({bookingId:booking.id,offerId:s.offer.id});assert.equal(h.emails.length,1);
});
test('recipient change blocks dispatch; no cross-booking access',async()=>{
 const b={...booking},h=harness({b}),r=await h.createExternalExperienceOfferCore(input);
 b.customer_email='changed@example.test';await assert.rejects(()=>h.requestExternalExperiencePaymentCore({bookingId:b.id,offerId:r.offer.id}),/EXPERIENCE_RECIPIENT_CHANGED/);
 await assert.rejects(()=>h.requestExternalExperiencePaymentCore({bookingId:id(99),offerId:r.offer.id}));assert.equal(h.emails.length,0);
});
test('schema, facade and UI separate external offers from native inventory and settlement',()=>{
 assert.match(sql,/enable row level security/i);assert.match(sql,/revoke all on public.altea_external_experience_offers from public,anon,authenticated/i);assert.match(sql,/on delete restrict/);assert.match(sql,/selection_key text not null unique/);assert.match(sql,/security invoker/);assert.match(sql,/for update/);assert.match(sql,/supplier_status in \('AWAITING_SUPPLIER'\)/);assert.doesNotMatch(sql,/insert into public.altea_booking_components|update public.altea_bookings set/i);
 assert.match(facade,/ALTEA_CREATE_EXTERNAL_EXPERIENCE_OFFER/);assert.match(facade,/ALTEA_REQUEST_EXTERNAL_EXPERIENCE_PAYMENT/);assert.match(ui,/Save & request email/);assert.match(ui,/excluded from SKANDI balance/);assert.match(email,/SKANDI_EXPERIENCE_PAYMENT_READY/);assert.match(email,/customTrigger.runTrigger/);
});
