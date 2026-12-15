// Scheduled server-only worker. Never expose worker token or service key.
import { bounded, inspect, intakePath } from "./inspect.mjs";
const token=Deno.env.get("FILE_CONTROL_WORKER_TOKEN")||"";
const base=(Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"");
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const headers={apikey:key,Authorization:"Bearer "+key};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
function equal(a:string,b:string){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
async function rpc(name:string,body:object){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",redirect:"error",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("RPC_FAILED");
 return r.json();
}
Deno.serve(async request=>{
 if(request.method!=="POST")return json({ok:false},405);
 if(token.length<32||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)||!key)return json({ok:false,error:"WORKER_NOT_CONFIGURED"},503);
 if(!equal(request.headers.get("x-file-control-worker-token")||"",token))return json({ok:false},403);
 try{
   const jobs=await rpc("file_control_claim",{});const job=jobs?.[0];if(!job)return json({ok:true,processed:0});
   const r=await fetch(base+intakePath(job),{headers,redirect:"error",signal:AbortSignal.timeout(30000)});
   const bytes=await bounded(r);
   const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
   const hash=Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("");
   const classification=inspect(job.original_name,bytes,hash);
   const accepted=await rpc("file_control_finish",{p_id:job.id,p_lease:job.lease_token,p_hash:hash,p_bytes:bytes.length,p_classification:classification,p_error:null});
   return json({ok:accepted===true,processed:accepted===true?1:0},accepted===true?200:409);
 }catch(_){
   // An expired job lease is retried; SQL records ERROR at retry limit.
   return json({ok:false,error:"PROCESSING_FAILED"},503);
 }
});
