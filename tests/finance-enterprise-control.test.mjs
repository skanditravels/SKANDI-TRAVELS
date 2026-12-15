import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildFinanceEnterprise, ENTERPRISE_SOURCES } from '../src/backend/SKANDI_CORE/financeEnterprise.js';
const good = (...keys) => Object.fromEntries(keys.map(k=>[k,{ok:true,truncated:false,source:k}]));
test('finance separates currencies and exposure classes, never promotes quotes or component totals into accounting',()=>{
  const r=buildFinanceEnterprise({
    invoices:[{id:'draft',invoice_id:'draft',status:'DRAFT',total:1000,balance_due:1000,currency:'USD'},{id:'a',invoice_id:'a',status:'POSTED',total:100,paid_total:0,balance_due:100,currency:'USD'},{id:'b',invoice_id:'b',status:'OPEN',total:500,balance_due:500,currency:'SEK',payload:{invoiceType:'SUPPLIER'}}],
    bookings:[{id:'b1',status:'CONFIRMED',total_amount:250,currency:'USD'},{id:'b2',status:'DRAFT',total_amount:999,currency:'USD'}],
    bookingComponents:[{id:'c',booking_id:'b1',status:'CONFIRMED',total_amount:250,currency:'USD'}],
    carts:[{id:'cart',status:'OfferAccepted',total:200,currency:'EUR'}],
    datedInventory:[{id:'inventory',public_price:123,currency:'SEK'}],
    payrollRuns:[{id:'run',status:'FINALIZED',gross_total:100,currency:'EUR'}]
  },good('invoices','invoicePayments','ledger','bookings','paymentEvents'),'2026-12-10');
  assert.deepEqual(r.balances,[{group:'Confirmed booking value',currency:'USD',amount:250},{group:'Customer receivable',currency:'USD',amount:100},{group:'Finalized payroll gross',currency:'EUR',amount:100},{group:'Supplier payable',currency:'SEK',amount:500}]);
  assert.ok(r.observations.some(x=>x.source==='ALTEA_COMPONENT'));
  assert.ok(r.observations.some(x=>x.source==='CHECKOUT'));
  assert.equal(r.observations.filter(x=>x.source==='DATED_INVENTORY').length,1);
  assert.equal(r.observations.find(x=>x.source==='DATED_INVENTORY').amount,123);
  assert.ok(!r.observations.some(x=>['TOUR_INVENTORY','TRANSFER_INVENTORY'].includes(x.source)));
});
test('finance raises exact evidence exceptions only with sufficient source coverage',()=>{
  const sources={ledger:[{id:'1',entry_id:'j1',status:'POSTED',currency:'USD',debit:20,credit:0},{id:'2',entry_id:'j1',status:'POSTED',currency:'EUR',debit:0,credit:20}],invoices:[{id:'1',invoice_id:'inv',status:'ISSUED',total:100,paid_total:30,balance_due:70,currency:'USD',due_date:'2026-01-01'}],invoicePayments:[{id:'p',invoice_id:'inv',status:'PAID',amount:20,currency:'USD'}],carts:[{id:'c',cart_id:'x',status:'ReconciliationRequired'}],documentInstances:[{id:'a',document_code:'SUPPLIER_AGREEMENT',requires_signature:true,status:'DRAFT'}],policies:[{policy_id:'p',title:'Policy',active:true,status:'Published',review_date:'2026-01-01'}]};
  const status=good('ledger','invoices','invoicePayments','documentSignatures');
  const r=buildFinanceEnterprise(sources,status,'2026-12-10');
  for(const code of ['UNBALANCED_JOURNAL','INVOICE_PAYMENT_DIFFERENCE','OVERDUE_INVOICE','CHECKOUT_RECONCILIATION','AGREEMENT_SIGNATURE_REVIEW','POLICY_REVIEW_DUE']) assert.ok(r.exceptions.some(x=>x.code===code),code);
  const partial=buildFinanceEnterprise(sources,{...status,ledger:{ok:true,truncated:true,source:'ledger'},documentSignatures:{ok:false,source:'signatures'}},'2026-12-10');
  assert.equal(partial.complete,false);
  assert.ok(partial.exceptions.some(x=>x.code==='SOURCE_LIMIT'));
  assert.ok(!partial.exceptions.some(x=>['UNBALANCED_JOURNAL','AGREEMENT_SIGNATURE_REVIEW'].includes(x.code)));
});
test('finance source projections omit personal data and signed document bodies',()=>{
  for(const [key,table,order,select] of ENTERPRISE_SOURCES){
    assert.ok(select&&!select.includes('*'),key);
    for(const forbidden of ['signature_data','live_payload','issued_payload','csv_content','member_id','email','guest_access_hash'])assert.ok(!select.split(',').includes(forbidden),key+':'+forbidden);
  }
});
test('finance bootstrap is staff-gated and draft invoices cannot bypass posting',async()=>{
  const source=readFileSync(new URL('../src/backend/SKANDI_CORE/financeControl.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  let session={apps:[]},writes=0;
  const ctx=vm.createContext({ENTERPRISE_SOURCES,buildFinanceEnterprise,requireStaffPortalSessionCore:async()=>session,SkandiError:class extends Error{constructor(code,message){super(message||code);this.code=code;}},restRequest:async x=>{if(x.method)writes++;return [];}});
  vm.runInContext(source,ctx);
  await assert.rejects(ctx.getFinanceControlBootstrapCore(),/Finance access/);
  session={apps:[{id:'finance-control'}]};
  const data=await ctx.getFinanceControlBootstrapCore();
  assert.ok(data.data.FinanceEnterprise.complete);assert.equal(Object.keys(data.sourceStatus).length,31);assert.equal(data.sourceStatus.documentApprovals.source,"document_approvals");
  await assert.rejects(ctx.saveFinanceInvoiceCore({header:{postingStatus:'POSTED',netAmount:100,taxAmount:0,grossAmount:100}}),/balanced-journal/);
  await assert.rejects(ctx.saveFinanceRecordCore({collection:'FinanceCorporateSettings',item:{settingKey:'arbitrary'}}),/no verified canonical storage contract/);
  assert.equal(writes,0);
});
