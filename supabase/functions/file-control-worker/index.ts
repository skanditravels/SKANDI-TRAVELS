// Scheduled server-only pilot. Never expose worker token or service key.
import { classify } from "./classify.mjs";
const MAX=16777216;
const token=Deno.env.get("FILE_CONTROL_WORKER_TOKEN")||"";
const base=(Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"");
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const headers={apikey:key,Authorization:"Bearer "+key};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
function equal(a:string,b:string){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
async function rpc(name:string,body:object){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("RPC_FAILED");
 return r.json();
}
async function bounded(r:Response){
 if(!r.body)throw Error("OBJECT_EMPTY");
 const reader=r.body.getReader();const chunks:Uint8Array[]=[];let length=0;
 try{while(true){const v=await reader.read();if(v.done)break;length+=v.value.length;if(length>MAX)throw Error("OBJECT_TOO_LARGE");chunks.push(v.value)}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(length);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length}return bytes;
}
function extract(name:string,bytes:Uint8Array){
 if(!/\.(?:txt|csv|tsv|md|markdown|html?|js|mjs|cjs|jsx|ts|tsx|java|css|scss|json|xml|yaml|yml|toml|ini|sql|py|sh|swift|go|rb|php|rs|lock|config|log)$/i.test(name))return "";
 const sample=bytes.subarray(0,262144);if(sample.includes(0))return "";
 try{return new TextDecoder("utf-8",{fatal:true}).decode(sample)}catch(_){return ""}
}
Deno.serve(async request=>{
 if(request.method!=="POST")return json({ok:false},405);
 if(token.length<32||!base.startsWith("https://")||!key)return json({ok:false,error:"WORKER_NOT_CONFIGURED"},503);
 if(!equal(request.headers.get("x-file-control-worker-token")||"",token))return json({ok:false},403);
 try{
   const jobs=await rpc("file_control_claim",{});const job=jobs?.[0];if(!job)return json({ok:true,processed:0});
   if(job.object_path!==job.owner_agent_user_id+"/"+job.id)throw Error("INVALID_OBJECT_PATH");
   const p=job.object_path.split("/").map(encodeURIComponent).join("/");
   const r=await fetch(base+"/storage/v1/object/authenticated/skandi-file-control-intake/"+p,{headers,signal:AbortSignal.timeout(30000)});
   if(!r.ok)throw Error("OBJECT_FETCH_FAILED");
   const bytes=await bounded(r);
   const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
   const hash=Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("");
   const classification=classify(job.original_name,extract(job.original_name,bytes),hash);
   const accepted=await rpc("file_control_finish",{p_id:job.id,p_lease:job.lease_token,p_hash:hash,p_bytes:bytes.length,p_classification:classification,p_error:null});
   return json({ok:accepted===true,processed:accepted===true?1:0},accepted===true?200:409);
 }catch(_){
   // An expired job lease is retried; SQL records ERROR at retry limit.
   return json({ok:false,error:"PROCESSING_FAILED"},503);
 }
});
