// Run only on a trusted server with current ClamAV definitions. One job per call.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { bounded,intakePath } from "../functions/file-control-worker/inspect.mjs";

export function clamScan(bytes){
 return new Promise((resolve,reject)=>{
  const child=spawn("clamscan",["--no-summary","--fail-if-cvd-older-than=2","--alert-exceeds-max=yes","--alert-encrypted=yes","-"],
   {stdio:["pipe","ignore","pipe"],timeout:60000,env:{PATH:process.env.PATH}});
  let warning=false;
  child.stderr.on("data",()=>{warning=true;});
  child.stdin.on("error",()=>{warning=true;});
  child.on("error",reject);
  child.on("close",code=>{
   if(code===1)resolve(false);
   else if(code===0&&!warning&&child.stdin.writableFinished)resolve(true);
   else reject(Error("SCAN_UNAVAILABLE"));
  });
  child.stdin.end(bytes);
 });
}

export async function scanOne({env=process.env,request=fetch,scan=clamScan}={}){
 const base=(env.SUPABASE_URL||"").replace(/\/$/,""),key=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!key)throw Error("INVALID_CONFIG");
 const send=async(path,body,method=body?"POST":"GET")=>{
  const res=await request(base+path,{method,headers:{apikey:key,Authorization:"Bearer "+key,...body&&{"Content-Type":"application/json"}},
   body:body?JSON.stringify(body):undefined,redirect:"error",signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error("SERVICE_UNAVAILABLE");
  return res;
 };
 const rows=await (await send("/rest/v1/file_control_items?state=eq.AWAITING_SCAN&select=id,owner_agent_user_id,object_path,bytes,sha256,revision,duplicate_of&order=updated_at.asc,id.asc&limit=1")).json();
 if(!Array.isArray(rows))throw Error("BAD_QUEUE");
 const job=rows[0];
 if(!job)return "EMPTY";
 const path=intakePath(job);
 if(!Number.isSafeInteger(job.revision)||!/^[a-f0-9]{64}$/.test(job.sha256))throw Error("BAD_QUEUE");
 let clean,hash;
 try{
  const bytes=await bounded(await send(path));
  hash=createHash("sha256").update(bytes).digest("hex");
  if(!bytes.length||bytes.length!==Number(job.bytes)||hash!==job.sha256)throw Error("CONTENT_CHANGED");
  clean=await scan(bytes);
  if(typeof clean!=="boolean")throw Error("SCAN_UNAVAILABLE");
  const accepted=await (await send("/rest/v1/rpc/file_control_scan_result",{
   p_id:job.id,p_revision:job.revision,p_hash:hash,p_clean:clean,p_engine:"ClamAV"
  })).json();
  if(accepted!==true)throw Error("SCAN_CONFLICT");
 }catch(error){
  // An unreadable job must not starve the rest of the queue. A retry updates
  // the queue timestamp/revision only. Integrity failures stay inaccessible.
  const change=error.message==="CONTENT_CHANGED"?{state:"ERROR",error_code:"SCAN_INTEGRITY"}:{error_code:"SCAN_RETRY"};
  await send("/rest/v1/file_control_items?id=eq."+job.id+"&revision=eq."+job.revision+"&state=eq.AWAITING_SCAN",change,"PATCH");
  throw error;
 }
 if(!clean)return "BLOCKED";
 if(job.duplicate_of===null)return "CLEARED";
 // The RPC confirms receipt. A duplicate can still inherit a blocked original.
 // Read only this committed revision. Never retry a verdict after acceptance.
 const revision=job.revision+1;
 const saved=await (await send("/rest/v1/file_control_items?id=eq."+job.id+"&revision=eq."+revision+"&select=id,revision,sha256,state")).json();
 const item=Array.isArray(saved)&&saved.length===1?saved[0]:null;
 if(item?.id!==job.id||item.revision!==revision||item.sha256!==hash)throw Error("SCAN_UNVERIFIED");
 if(item.state==="RESTRICTED")return "BLOCKED";
 if(item.state==="DUPLICATE")return "CLEARED";
 throw Error("SCAN_UNVERIFIED");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 scanOne().then(console.log).catch(()=>{console.error("Intake scan failed. Inspect the queue and scanner health.");process.exitCode=1;});
}
