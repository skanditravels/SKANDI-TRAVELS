// Service-only metering. Reserve before sending. A failed or timed-out HTTP
// request still consumes its reservation, since the supplier may have seen it.
import { createHash } from "crypto";
import { rpcRequest } from "backend/SKANDI_CORE/supabaseServer";

const flights = new Map();
const mutation = op => op==="book" || op==="cancel";
const failure = (code,message,status=503,outcomeUnknown=false) =>
  Object.assign(new Error(message),{code,publicMessage:message,status,provider:"Nuitee",outcomeUnknown});
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));

async function meter(mode,action,args={}) {
  let timer;
  try {
    const request=rpcRequest({functionName:"nuitee_request_v1",
      body:{p_mode:mode,p_action:action,p_args:args}});
    const result=await Promise.race([request,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("NUITEE_METER_TIMEOUT")),5000);
    })]);
    return Array.isArray(result)?result[0]:result;
  } finally { clearTimeout(timer); }
}
export function nuiteeUsageStatus(live) {
  return meter(live?"live":"sandbox","status");
}
export function configureNuiteeUsage(live,settings) {
  return meter(live?"live":"sandbox","configure",settings);
}

async function run(mode,operation,key,execute) {
  const home=operation==="home";
  let claim;
  try {
    claim=await meter(mode,"begin",{key,operation});
    // A second Wix worker may be populating the same public card batch.
    // Wait only for an already reserved price read, never replay a mutation.
    for(let i=0;home && claim?.state==="pending" && i<8;i++) {
      await wait(Math.min(3000,400*2**i));
      claim=await meter(mode,"begin",{key,operation});
    }
  } catch (_) {
    // Retrieval of a reservation remains available during a counter outage.
    if(operation==="retrieve")return execute();
    throw failure("NUITEE_METER_UNAVAILABLE","The hotel connection is temporarily unavailable. Please try again later.");
  }
  if(home && claim?.state==="cached" && Array.isArray(claim.prices))return claim;
  if(claim?.state==="limit")
    throw failure("NUITEE_RATE_LIMIT","Hotel search is temporarily unavailable. Contact SKANDI for assistance.",429);
  if(claim?.state==="pending" || claim?.state==="held"){
    if(mutation(operation))throw failure("NUITEE_OUTCOME_UNKNOWN","Check the previous supplier request before trying again.",409,true);
    throw failure("NUITEE_REQUEST_BUSY","This hotel lookup is still being checked. Please try again shortly.",409);
  }
  if(claim?.state!=="allowed" || !claim.ticket)
    throw failure("NUITEE_METER_UNAVAILABLE","The hotel connection is temporarily unavailable.");

  let result="failed", data, receipt;
  try {
    data=await execute();
    result=operation==="book" && data?.data?.status==="CONFIRMED" && data.data.bookingId?"confirmed":"ok";
  } catch(error) {
    if(error?.outcomeUnknown)result="unknown";
    throw error;
  } finally {
    // Never turn a confirmed external purchase into a retryable failure.
    try {
      receipt=await meter(mode,"finish",{ticket:claim.ticket,key,result,...(home&&result==="ok"?{prices:data}:{})});
    } catch (_) { console.warn("[Nuitée] Usage finalization unavailable",{operation,mode}); }
  }
  if(home) {
    if(receipt?.state!=="cached")throw failure("NUITEE_CACHE_UNAVAILABLE","Home prices could not be verified.");
    return receipt;
  }
  return data;
}

export function meteredNuitee(live,operation,identity,execute) {
  const mode=live?"live":"sandbox";
  const key=createHash("sha256").update(JSON.stringify([mode,operation,identity])).digest("hex");
  if(mutation(operation))return run(mode,operation,key,execute);
  // Only identical reads or the same sealed selection may share a pending promise.
  if(flights.has(key))return flights.get(key);
  if(flights.size>=500)throw failure("NUITEE_REQUEST_BUSY","The hotel service is busy. Please try again shortly.");
  const flight=run(mode,operation,key,execute).finally(()=>flights.delete(key));
  flights.set(key,flight);
  return flight;
}
