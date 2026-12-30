// Internal only. No provider, PDF, printer or supplier facade dependencies.
import { requireReservationsAccessCore } from "backend/SKANDI_CORE/reservationAccess";
import { restRequest, rpcRequest } from "backend/SKANDI_CORE/supabaseServer";

const str=(v,n=100)=>String(v??"").trim().slice(0,n);
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
function fail(code,publicMessage){throw Object.assign(new Error(code),{code,publicMessage});}
const read=(table,query)=>restRequest({table,query,method:"GET",prefer:""});

export async function reservationWorkCore(input={}){
  const command=str(input.command,20).toUpperCase();
  if(!["QUEUE","SWEEP","PRESENCE","ADD","TASK","LINK","COPY","SPLIT","FINANCE"].includes(command))
    fail("INVALID_WORK","Unknown reservation action.");
  const staff=await requireReservationsAccessCore({write:!["QUEUE","FINANCE"].includes(command)});
  const id=staff?.profile?.id;
  if(!uuid(id))fail("STAFF_REQUIRED","Sign in with an active employee profile.");
  if((input.bookingId||!["QUEUE","SWEEP"].includes(command))&&!uuid(input.bookingId))fail("BOOKING_REQUIRED","Retrieve a booking first.");
  if(command==="FINANCE"){
    if(!staff.apps?.some(a=>a.id==="finance-control"))fail("FINANCE_ACCESS_DENIED","Finance Control access required.");
    return finance(input.bookingId);
  }
  const data={bookingId:input.bookingId||null,queue:str(input.queue,8),offset:Math.max(0,Math.min(100000,Math.trunc(Number(input.offset)||0))),
    closed:input.closed===true,mine:input.mine===true,reference:str(input.reference,100),assignee:str(input.assignee,40),
    decision:str(input.decision,20),taskId:str(input.taskId),key:str(input.key),note:str(input.note,600),
    segmentId:str(input.segmentId)||null,passengerId:str(input.passengerId)||null,service:str(input.service,16),
    supplierStatus:str(input.supplierStatus,16),due:str(input.due,40)||null,version:str(input.version,50),
    passengers:Array.isArray(input.passengers)?input.passengers.slice(0,500):[],
    supervisor:staff.canManage===true||staff.permissionPreset==="all"||staff.permissionKeys?.includes("system-admin")===true};
  if(data.queue&&!/^Q(0[1-9]|1[0-2])$/.test(data.queue))fail("BAD_QUEUE","Choose Q01 to Q12.");
  if(command==="SPLIT"&&(!data.passengers.length||data.passengers.some(p=>!uuid(p))))fail("INVALID_PARTY","Select passengers from this draft.");
  if(command==="ADD"&&(!data.queue||!data.note||!Number.isFinite(Date.parse(data.due))))fail("INCOMPLETE_TASK","Provide a queue, note and deadline.");
  if(command==="ADD"&&data.queue!=="Q08"){data.service="";data.segmentId=null;data.passengerId=null;}
  if(command==="TASK"&&!uuid(data.taskId))fail("INVALID_TASK","Refresh the queue.");
  let result;
  try{
    result=await rpcRequest({functionName:"altea_agent_work_v1",body:{p_actor:id,p_command:command,p_data:data}});
  }catch(_){
    fail("WORK_UNVERIFIED",["QUEUE","PRESENCE"].includes(command)?
      "Shared workspace unavailable. Check the Reservations database setup.":
      "Change unverified. Refresh the file and queue before retrying. Check ownership, draft eligibility and the current revision.");
  }
  if(!result || (command==="QUEUE" && !Array.isArray(result.items))) fail("WORK_UNVERIFIED","Refresh the workspace to verify this action.");
  return result;
}

async function finance(id){
  const [b]=await read("altea_bookings",{id:"eq."+id,select:"id,cart_id,currency,total_amount,payment_status,booking_reference",limit:"1"});
  if(!b)fail("BOOKING_NOT_FOUND","Retrieve a current booking.");
  // No customer-name or email matching. Do not let a cart key alter a REST filter.
  const ids=[id];if(/^[A-Za-z0-9_-]{1,120}$/.test(b.cart_id||""))ids.push(b.cart_id);
  const filter="in.("+ids.join(",")+")";
  const [events,invoices,ledger]=await Promise.all([
    read("payment_events",{booking_id:filter,select:"provider,status,amount,currency,created_at",order:"created_at.desc",limit:"251"}),
    read("invoices",{"payload->>bookingId":"eq."+id,select:"invoice_number,issue_date,due_date,total,paid_total,balance_due,currency,status",limit:"251"}),
    read("finance_ledger_entries",{reference_type:"in.(BOOKING,ALTEA_BOOKING,booking,altea_booking)",reference_id:"eq."+id,
      select:"transaction_date,account_code,account_name,debit,credit,currency,status",limit:"251"})
  ]);
  if([events,invoices,ledger].some(a=>!Array.isArray(a)||a.length>250))fail("FINANCE_LIMIT","Use Finance Control to review the complete statement.");
  // Only categorized, posted entries contribute. Absence is unknown, never an inferred zero.
  const balances={};
  for(const row of ledger){
    const code=str(row.account_code).toUpperCase();
    if(!["SUPPLIER_COST","COMMISSION","REFUND_DUE","AMENDMENT_FEE","DEPOSIT","CREDIT_NOTE","SALE"].includes(code)||
      !["posted","settled"].includes(str(row.status).toLowerCase())||!/^[A-Z]{3}$/.test(row.currency))continue;
    const delta=Number(row.debit??0)-Number(row.credit??0);
    if(!Number.isFinite(delta))continue;
    const total=balances[row.currency] || (balances[row.currency]={});
    total[code]=(total[code]||0)+(["SUPPLIER_COST","CREDIT_NOTE"].includes(code)?delta:-delta);
  }
  return {events,invoices,ledger,balances,bookingId:id,recorded:b.total_amount,currency:b.currency,payment:b.payment_status};
}
