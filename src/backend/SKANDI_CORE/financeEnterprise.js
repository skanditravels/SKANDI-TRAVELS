// Finance oversight is a read model, never a second ledger or an operational writer.
export const ENTERPRISE_SOURCES = Object.freeze([
  ["carts","booking_carts","updated_at.desc,id.asc","id,cart_id,status,currency,subtotal,taxes,total,expires_at,updated_at,source"],
  ["suppliers","inventory_master_entities","updated_at.desc,id.asc","id,code,name,status,active,updated_at",{entity_type:"eq.SUPPLIER"}],
  ["datedInventory","inventory_dated_inventory","updated_at.desc,id.asc","id,entity_id,inventory_type,service_date,capacity_total,held,sold,supplier_cost,public_price,currency,price_basis,status,updated_at"],
  ["jurisdictions","hr_country_rules","country_code.asc","country_code,country_name,currency_code,employment_enabled,source_checked_at,active"],
  ["departments","org_departments","code.asc,id.asc","id,code,name,division,active"],
  ["bases","org_bases","code.asc","code,name,country_code,active"],
  ["policies","legal_policies","updated_at.desc,policy_id.asc","policy_id,document_id,title,scope,brand,status,category,effective_date,review_mode,review_date,owner,version,pdf_status,active,deleted_at,updated_at"],
  ["documentInstances","document_instances","updated_at.desc,id.asc","id,document_number,document_code,booking_id,supplier_id,contract_id,status,version,requires_signature,requires_approval,issued_at,acknowledged_at,updated_at,live_signed:live_payload->execution->signed->>id,live_approved:live_payload->execution->approved->>id,issued_signed:issued_payload->execution->signed->>id,issued_approved:issued_payload->execution->approved->>id"],
  ["documentApprovals","document_approvals","decided_at.desc,id.asc","id,document_id,decision,decided_at"],
  ["documentSignatures","document_signatures","signed_at.desc,id.asc","id,document_id,signed_at"],
  ["controlledDocuments","docunet_documents","updated_at.desc,id.asc","id,document_code,title,owner,document_type,category_text,publish_status,current_revision_id,deleted_at,updated_at"],
  ["uniformOrders","uniform_orders","updated_at.desc,id.asc","id,order_number,status,cash_total,cash_deduction,cash_deduction_required,payroll_deduction_status,points_total,total_points,updated_at"],
  ["loyalty","skandi_points_ledger","created_at.desc,id.asc","id,transaction_id,booking_reference,type,amount,status,transaction_date"],
  ["payrollExports","staff_payroll_provider_exports","updated_at.desc,id.asc","id,payroll_run_id,provider,status,provider_reference,updated_at"],
  ["payrollAdjustments","staff_payroll_adjustments","updated_at.desc,id.asc","id,payroll_run_id,adjustment_type,amount,taxable,status,updated_at"],
  ["vehicles","ops_transport_vehicles","updated_at.desc,id.asc","id,display_name,country_code,base_code,supplier_entity_id,status,inspection_due,insurance_due,updated_at"]
]);
const text=v=>String(v??"").trim();
const upper=v=>text(v).toUpperCase();
const validAmount=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
const amount=v=>validAmount(v)?Number(v):null;
const currency=v=>/^[A-Z]{3}$/.test(upper(v))?upper(v):"";
const list=v=>Array.isArray(v)?v:[];
const terminal=new Set(["CANCELLED","CANCELED","VOID","VOIDED","REVERSED","DELETED","ARCHIVED","REJECTED","REFUNDED","SUPERSEDED"]);
const posted=new Set(["POSTED"]);
const releasedInvoice=new Set(["POSTED","ISSUED","OPEN","PARTIAL","PARTIALLY_PAID","PAID","OVERDUE","CLEARED"]);
const settledPayment=new Set(["PAID","CAPTURED","SUCCEEDED","SETTLED","COMPLETED"]);
const confirmedBooking=new Set(["CONFIRMED","TICKETED","COMPLETED","FULFILLED"]);
const contractPattern=/(?:CONTRACT|AGREEMENT|ADDENDUM|AMENDMENT|INSURANCE|LEASE)/i;
const moneyKey=(group,c)=>group+"|"+c;
export function buildFinanceEnterprise(sources={},sourceStatus={},date=new Date().toISOString().slice(0,10)){
  const exceptions=[],observations=[],obligations=new Map(),balance=new Map();
  const rows=k=>list(sources[k]);
  const complete=k=>sourceStatus[k]?.ok===true&&sourceStatus[k]?.truncated!==true;
  const warn=(code,source,id,description,severity="REVIEW",view="integrations")=>exceptions.push({id:source+":"+text(id)+":"+code,code,source,recordId:text(id),description,severity,view});
  const observation=(source,id,type,status,value,c,reference,at)=>observations.push({id:source+":"+text(id),source,recordId:text(id),type,status:text(status),amount:amount(value),currency:currency(c),reference:text(reference),date:text(at)});
  const add=(group,c,value)=>{c=currency(c);if(!c||!validAmount(value))return;const key=moneyKey(group,c);balance.set(key,{group,currency:c,amount:(balance.get(key)?.amount||0)+Number(value)});};
  const ledgerRefs=new Set();
  for(const r of rows("ledger")){
    if(!posted.has(upper(r.status)))continue;
    for(const ref of [r.source_id,r.reference_id])if(text(ref))ledgerRefs.add(text(ref));
    const c=currency(r.currency);
    if(!c||!validAmount(r.debit)||!validAmount(r.credit)){warn("JOURNAL_AMOUNT_OR_CURRENCY","ledger",r.id,"Posted entry has no valid debit, credit or currency.","BLOCKER","journal");continue;}
    const doc=text(r.entry_id);
    if(!doc){warn("JOURNAL_DOCUMENT_MISSING","ledger",r.id,"Posted entry has no journal document identity.","BLOCKER","journal");continue;}
    const key=doc+"|"+c, group=obligations.get(key)||{document:doc,currency:c,debit:0,credit:0};
    group.debit+=Number(r.debit);group.credit+=Number(r.credit);obligations.set(key,group);
  }
  if(complete("ledger"))for(const g of obligations.values())if(Math.abs(g.debit-g.credit)>0.005)warn("UNBALANCED_JOURNAL","ledger",g.document,"Posted journal debits and credits do not balance in "+g.currency+".","BLOCKER","journal");
  const invoiceIds=new Set(rows("invoices").flatMap(r=>[text(r.id),text(r.invoice_id)]).filter(Boolean));
  const paidByInvoice=new Map();
  for(const r of rows("invoicePayments")){
    observation("INVOICE_PAYMENT",r.id,"Invoice payment",r.status,r.amount,r.currency,r.invoice_id,r.payment_date);
    if(complete("invoices")&&!invoiceIds.has(text(r.invoice_id)))warn("INVOICE_LINK_MISSING","invoicePayments",r.id,"Payment has no matching invoice in the loaded register.","BLOCKER","payments");
    if(settledPayment.has(upper(r.status))&&currency(r.currency)&&validAmount(r.amount)){
      const k=text(r.invoice_id)+"|"+currency(r.currency);paidByInvoice.set(k,(paidByInvoice.get(k)||0)+Number(r.amount));
    }
  }
  for(const r of rows("invoices")){
    const status=upper(r.status), id=text(r.invoice_id||r.id), c=currency(r.currency), p=r.payload||{};
    if(!releasedInvoice.has(status))continue;
    const supplier=upper(p.invoiceType||p.invoice_type||p.type)==="SUPPLIER";
    if(!c||!validAmount(r.total)||!validAmount(r.balance_due)){warn("INVOICE_AMOUNT_OR_CURRENCY","invoices",id,"Released invoice is missing a valid amount or currency.","BLOCKER","invoices");continue;}
    add(supplier?"Supplier payable":"Customer receivable",c,r.balance_due);
    if(Number(r.balance_due)>0&&text(r.due_date)&&r.due_date<date)warn("OVERDUE_INVOICE","invoices",id,"Released invoice is past due.","REVIEW","invoices");
    if(complete("invoicePayments")&&validAmount(r.paid_total)){
      const paid=paidByInvoice.get(id+"|"+c)||0;
      if(Math.abs(Number(r.paid_total)-paid)>0.005)warn("INVOICE_PAYMENT_DIFFERENCE","invoices",id,"Invoice paid total differs from recorded settled invoice payments in "+c+".","BLOCKER","payments");
    }
    if(complete("ledger")&&!ledgerRefs.has(id)&&!ledgerRefs.has(text(r.id)))warn("INVOICE_POSTING_REVIEW","invoices",id,"No exact source-reference match in posted journal; verify posting.","REVIEW","journal");
  }
  const paymentRefs=new Set(rows("paymentEvents").filter(r=>settledPayment.has(upper(r.status))).map(r=>text(r.booking_id)).filter(Boolean));
  for(const r of rows("bookings")){
    const id=text(r.booking_reference||r.id);
    observation("ALTEA",r.id,"Booking",r.status,r.total_amount,r.currency,id,r.updated_at);
    if(!confirmedBooking.has(upper(r.status)))continue;
    add("Confirmed booking value",r.currency,r.total_amount);
    if(complete("paymentEvents")&&settledPayment.has(upper(r.payment_status))&&![r.id,r.cart_id,r.booking_reference,r.payment_reference].some(v=>text(v)&&paymentRefs.has(text(v))))warn("BOOKING_PAYMENT_REVIEW","bookings",id,"Booking marked paid; no exact settled payment-event link found. Verify processor evidence.","REVIEW","payments");
  }
  for(const r of rows("bookingComponents"))observation("ALTEA_COMPONENT",r.id,r.component_type,r.status,r.total_amount,r.currency,r.booking_id,r.updated_at);
  // One dated-inventory owner, never a journal posting or earned revenue.
  for(const r of rows("datedInventory"))observation("DATED_INVENTORY",r.id,`${text(r.inventory_type)||"Inventory"} unit price (not revenue)`,r.status,r.public_price,r.currency,r.entity_id,r.service_date);
  for(const r of rows("carts")){
    observation("CHECKOUT",r.id,"Booking cart",r.status,r.total,r.currency,r.cart_id,r.updated_at);
    if(upper(r.status)==="RECONCILIATIONREQUIRED")warn("CHECKOUT_RECONCILIATION","carts",r.cart_id,"Checkout requires provider/payment reconciliation.","BLOCKER","payments");
    if(upper(r.status)==="COMMITTING"&&text(r.expires_at)&&r.expires_at.slice(0,10)<date)warn("CHECKOUT_COMMIT_REVIEW","carts",r.cart_id,"Expired checkout remains in committing status.","REVIEW","payments");
  }
  for(const r of rows("paymentEvents"))observation("PAYMENT_EVENT",r.id,r.provider,r.status,r.amount,r.currency,r.event_id,r.updated_at||r.created_at);
  for(const r of rows("storeOrders")){
    const p=r.payload||{},total=p.priceSummary?.total?.amount??p.total?.amount??p.totalAmount;
    observation("STORE",r.id,"Store order",r.status,total,p.currency||p.priceSummary?.currency,r.order_id,r.updated_at);
  }
  for(const r of rows("payrollRuns")){
    observation("PAYROLL",r.id,"Payroll run",r.status,r.gross_total,r.currency,r.run_code,r.updated_at);
    if(["FINALIZED","APPROVED","POSTED","PAID"].includes(upper(r.status)))add("Finalized payroll gross",r.currency,r.gross_total);
  }
  for(const r of rows("uniformOrders")){
    if(r.cash_deduction_required===true&&!["PAID","POSTED","PROCESSED","COMPLETED"].includes(upper(r.payroll_deduction_status))&&!terminal.has(upper(r.status)))warn("UNIFORM_PAYROLL_HANDOFF","uniformOrders",r.order_number||r.id,"Cash deduction requires payroll handoff; currency and posting must be verified.","REVIEW","payrollsettings");
    observation("UNIFORM",r.id,"Uniform cash deduction",r.payroll_deduction_status,r.cash_deduction,"",r.order_number,r.updated_at);
  }
  for(const r of rows("loyalty"))observation("LOYALTY",r.id,"SKANDI Club points (not money)",r.status,null,"",r.transaction_id,r.transaction_date);
  for(const r of rows("payrollExports"))observation("PAYROLL_EXPORT",r.id,r.provider,r.status,null,"",r.provider_reference||r.payroll_run_id,r.updated_at);
  for(const r of rows("payrollAdjustments"))observation("PAYROLL_ADJUSTMENT",r.id,r.adjustment_type,r.status,r.amount,"",r.payroll_run_id,r.updated_at);
  const definitions=new Map(rows("financeDocuments").map(r=>[text(r.code),r]));
  // Only the owner-selected evidence ID for this revision counts. Historical
  // signatures and decisions can remain in the ledgers after a return to draft.
  const signatures=new Map(rows("documentSignatures").filter(r=>r.signed_at).map(r=>[r.id,r.document_id]));
  const approvals=new Map(rows("documentApprovals").filter(r=>r.decided_at&&r.decision==="APPROVED").map(r=>[r.id,r.document_id]));
  function evidence(r,key,source,ledger,required) {
    const id=r[(r.issued_at?"issued_":"live_")+key];
    if (!required && !id) return "No current link";
    if (!complete(source)) return "Unknown";
    if (required) return "Pending";
    return r.id && ledger.get(id)===r.id ? "Recorded" : "Check link";
  }
  const agreements=rows("documentInstances").filter(r=>text(r.contract_id)||contractPattern.test(r.document_code)||contractPattern.test(definitions.get(text(r.document_code))?.document_type||"")||contractPattern.test(definitions.get(text(r.document_code))?.name||"")).map(r=>{
    const d=definitions.get(text(r.document_code));
    const signatureEvidence=evidence(r,"signed","documentSignatures",signatures,r.requires_signature);
    const approvalEvidence=evidence(r,"approved","documentApprovals",approvals,r.requires_approval);
    if (!terminal.has(upper(r.status))) {
      for(const [name,state] of [["Signature",signatureEvidence],["Approval",approvalEvidence]]) {
        if (state==="Pending" || state==="Check link") warn("AGREEMENT_"+upper(name)+"_REVIEW","documentInstances",r.document_number||r.id,
          name+(state==="Pending"?" is pending.":" evidence could not be matched.")+" Review the current revision in Document Control.","REVIEW","agreements");
      }
    }
    return {id:r.id,number:r.document_number,code:r.document_code,title:d?.name||r.document_code,supplierId:r.supplier_id,contractId:r.contract_id,status:r.status,
      version:r.version,requiresSignature:r.requires_signature,signatureEvidence,requiresApproval:r.requires_approval,approvalEvidence,issuedAt:r.issued_at};
  });
  const policies=rows("policies").filter(r=>r.active!==false&&!r.deleted_at&&!terminal.has(upper(r.status)));
  for(const r of policies)if(r.review_date&&r.review_date<date)warn("POLICY_REVIEW_DUE","policies",r.policy_id,"Policy review date has passed: "+text(r.title),"REVIEW","agreements");
  for(const r of rows("vehicles"))if(!terminal.has(upper(r.status))&&r.insurance_due&&r.insurance_due<date)warn("VEHICLE_INSURANCE_REVIEW","vehicles",r.id,"Insurance review date has passed: "+text(r.display_name),"REVIEW","agreements");
  for(const r of rows("jurisdictions"))if(r.active===true&&r.employment_enabled===true&&(!r.source_checked_at||r.source_checked_at<new Date(Date.parse(date+"T00:00:00Z")-365*86400000).toISOString().slice(0,10)))warn("JURISDICTION_SOURCE_REVIEW","jurisdictions",r.country_code,"Employment jurisdiction source needs review; not a tax rate determination.","REVIEW","taxcurrency");
  for(const [key,s] of Object.entries(sourceStatus))if(!s.ok||s.truncated)warn(!s.ok?"SOURCE_UNAVAILABLE":"SOURCE_LIMIT",key,s.source,!s.ok?"Source could not be read; no completeness claim.":"Source exceeds review window; reconciliation is incomplete.","BLOCKER","integrations");
  return {generatedAt:new Date().toISOString(),complete:Object.values(sourceStatus).every(s=>s.ok&&!s.truncated),exceptions:exceptions.sort((a,b)=>Number(b.severity==="BLOCKER")-Number(a.severity==="BLOCKER")||a.id.localeCompare(b.id)),balances:[...balance.values()].sort((a,b)=>a.group.localeCompare(b.group)||a.currency.localeCompare(b.currency)),observations:observations.sort((a,b)=>b.date.localeCompare(a.date)),agreements,policies,departments:rows("departments"),bases:rows("bases"),jurisdictions:rows("jurisdictions"),suppliers:rows("suppliers"),controlledDocuments:rows("controlledDocuments").filter(r=>!r.deleted_at),payrollExports:rows("payrollExports"),payrollAdjustments:rows("payrollAdjustments"),inventory:rows("datedInventory"),sourceStatus};
}
