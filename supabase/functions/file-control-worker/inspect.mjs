import { classify } from "./classify.mjs";

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export function intakePath(job){
 if(!uuid.test(job.owner_agent_user_id)||!uuid.test(job.id)||job.object_path!==job.owner_agent_user_id+"/"+job.id)throw Error("INVALID_OBJECT_PATH");
 return "/storage/v1/object/authenticated/skandi-file-control-intake/"+job.object_path;
}
export async function bounded(response){
 if(!response.ok||!response.body)throw Error("OBJECT_UNAVAILABLE");
 const reader=response.body.getReader(),chunks=[];
 let size=0;
 try{
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>16777216)throw Error("OBJECT_TOO_LARGE");
   chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);
 let offset=0;
 for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
 return bytes;
}

// Format checks are an additional quarantine gate. Every accepted file still needs a scan.
export function inspect(name,bytes,hash){
 const ext=name.split(".").pop().toLowerCase();
 const ascii=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
 const matches=(offset,values)=>values.every((v,i)=>bytes[offset+i]===v);
 let mimeType="",text="";
 if(/^(txt|csv|tsv)$/.test(ext)&&bytes.length<=262144){
  try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{ /* deny */ }
  if(text.trim()&&!/[\x00-\x08\x0b\x0e-\x1f\x7f]|<\s*(?:!doctype|html|svg|script)\b|^%PDF-/i.test(text)){
   mimeType={txt:"text/plain",csv:"text/csv",tsv:"text/tab-separated-values"}[ext];
  }
 }else if(ext==="pdf"&&/^%PDF-(?:1\.[0-7]|2\.0)/.test(ascii(0,8))&&/%%EOF\s*$/.test(ascii(-80))){
  mimeType="application/pdf";
 }else if(ext==="png"&&matches(0,[137,80,78,71,13,10,26,10])&&ascii(12,16)==="IHDR"&&matches(bytes.length-8,[73,69,78,68,174,66,96,130])){
  mimeType="image/png";
 }else if(/^(jpeg|jpg)$/.test(ext)&&matches(0,[255,216,255])&&matches(bytes.length-2,[255,217])){
  mimeType="image/jpeg";
 }else if(ext==="webp"&&ascii(0,4)==="RIFF"&&/^WEBPVP8[ LX]$/.test(ascii(8,16))&&new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(4,true)===bytes.length-8){
  mimeType="image/webp";
 }
 const suggestion=classify(name,text,hash);
 const signal=(name+" "+text).normalize("NFKC").replace(/[_-]/g," ");
 if(!mimeType||suggestion.restricted||/\b(?:password|api\s*key|client\s*secret|access\s*token|service\s*role\s*key|private\s*key|passports?|employee\s*(?:data|list|id)|(?:client|customer|guest|passenger)\s*(?:data|list|manifest)|payroll|ssn)\b/i.test(signal)
    ||/(?:^\.|\.(?:env|key|js|exe|sh|pem|zip|html|svg|ps1|bat)\.)|[\u202a-\u202e\u2066-\u2069]/i.test(name)){
  return {restricted:true,category:"Restricted",reason:mimeType?"SENSITIVE":"INVALID_FORMAT"};
 }
 return {...suggestion,mimeType};
}
