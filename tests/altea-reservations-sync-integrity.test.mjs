import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const core=read("src/backend/SKANDI_CORE/reservations.js");
const facade=read("src/backend/SKANDI_CORE/reservations.web.js");
const embed=read("altea-embeds/altea-reservations/skandi-altea-reservations.js");
const migration=read("supabase/migrations/20261209233000_reservations_sync_integrity.sql");
const extract=(source,start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+1);
  assert.ok(a>=0&&b>a);
  return source.slice(a,b);
};

test("changed reservations modules parse",()=>{
  for(const source of [core,facade,embed,read("src/backend/SKANDI_CORE/supabaseServer.js")]){
    const result=spawnSync(process.execPath,["--input-type=module","--check"],{input:source,encoding:"utf8"});
    assert.equal(result.status,0,result.stderr);
  }
});

test("unknown supplier state and unpaid hold cannot become confirmed",()=>{
  const source=extract(core,"function supplierStatus(","// Fail before starting a new supplier mutation");
  const status=new Function("lower",source+";return supplierStatus")(v=>String(v??"").toLowerCase());
  assert.equal(status({status:"held"}),"payment_pending");
  assert.equal(status({status:"unconfirmed"}),"warning");
  assert.equal(status({status:"confirmed"}),"confirmed");
  assert.equal(status({status:"cancelled"}),"cancelled");
  assert.equal(status({}),"warning");
});

test("provider result is retained if local synchronization fails",async()=>{
  const source=extract(facade,"async function withOrderSync(","async function recordSyncIssue(");
  const receipts=[];
  const wrap=new Function("syncSupplierOrder","recordSyncIssue","errorCode","console",source+";return withOrderSync")(
    async()=>{throw new Error("SYNC_FAILED")},async(...args)=>{receipts.push(args);return true;},e=>e.message,{error(){}});
  const order={id:"ord_test"};
  const result=await wrap({order},order,"DUFFEL_ORDER_CREATED");
  assert.equal(result.order,order);
  assert.equal(result.alteaWorkspace,null);
  assert.equal(result.reconciliationRequired,true);
  assert.equal(result.syncStatus,"failed");
  assert.deepEqual(receipts,[["ord_test","DUFFEL_ORDER_CREATED","failed","SYNC_FAILED"]]);
  const pending=await wrap({reconciliationRequired:true},null,"DUFFEL_ORDER_CREATED");
  assert.equal(pending.reconciliationRequired,true);
  assert.equal(receipts[1][2],"pending");
});

test("authoritative order lookup and staff PNR writes use guarded transaction",()=>{
  const source=extract(core,"export async function syncDuffelOrderToAlteaCore","function groundBookingType(");
  assert.match(source,/supplier_order_id:qeq\(supplierId\)/);
  assert.match(source,/product_type:existing\?\.product_type\|\|"FLIGHT_ONLY"/);
  assert.match(source,/payment_status:existing\?\.payment_status\|\|"unpaid"/);
  assert.match(source,/p_expected_updated_at:existing\?\.updated_at/);
  assert.match(source,/functionName:"altea_sync_duffel_order_v1"/);
  assert.doesNotMatch(source,/await (insert|patch)\("altea_(bookings|passengers)"/);
  assert.match(facade,/ALTEA_SYNC_DUFFEL_ORDER:\["ALTEA_DUFFEL_SYNC_RESULT",retrieveExplicitOrderSync\]/);
  assert.match(facade,/getDuffelOrderCore\(\{orderIdOrReference:id\}\)/);
  assert.match(embed,/Reservation synchronization requires review/);
  assert.match(embed,/state\.alteaWorkspace=null;/);
});

test("staff instant purchase guard precedes provider creation; customer checkout is untouched",()=>{
  const source=extract(facade,"async function createAndSyncOrder(","async function retrieveAndSyncOrder(");
  assert.ok(source.indexOf("prepareStaffOrderPayment()")<source.indexOf("createDuffelOrderCore(i)"));
  assert.ok(source.indexOf("requireReservationSyncReadyCore()")<source.indexOf("createDuffelOrderCore(i)"));
  assert.match(facade,/DUFFEL_PREPARE_PAYMENT:\["DUFFEL_PAYMENT_RESULT",prepareStaffOrderPayment\]/);
  assert.match(facade,/ALTEA_STAFF_PAYMENT_REVIEW_REQUIRED/);
});

test("staged SQL binds cart identity, payment evidence, provider segment identity and service-only RPC",()=>{
  assert.match(migration,/ux_altea_bookings_cart_identity/);
  assert.match(migration,/payment->>'status'='succeeded'/);
  assert.match(migration,/payment->>'capturedAt'/);
  assert.match(migration,/payment->>'paymentIntentId'=p->>'paymentIntentId'/);
  assert.match(migration,/ux_altea_segments_duffel_projection/);
  assert.match(migration,/ux_altea_passengers_supplier_identity/);
  assert.match(migration,/existing\.updated_at is distinct from p_expected_updated_at/);
  assert.match(migration,/insert into public\.altea_sync_events/);
  assert.match(migration,/revoke execute on function public\.altea_sync_duffel_order_v1\(uuid,timestamptz,jsonb,jsonb,uuid,text\) from public,anon,authenticated/);
  assert.match(migration,/grant execute on function public\.altea_sync_duffel_order_v1\(uuid,timestamptz,jsonb,jsonb,uuid,text\) to service_role/);
  assert.match(migration,/security invoker set search_path=''/);
});
