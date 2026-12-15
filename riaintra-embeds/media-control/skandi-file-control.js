// The existing Media Control host owns navigation. Intake data lives in this panel only.
(()=>{
 "use strict";
 const origins=new Set(["https://www.skanditravels.com","https://skanditravels.com","https://skanditravels-my-site-2.editor.wix.com"]);
 const states={UPLOADING:"Upload incomplete",QUEUED:"Queued",PROCESSING:"Checking file",AWAITING_SCAN:"Awaiting scan",REVIEW:"Needs review",FILED:"Reviewed",DUPLICATE:"Duplicate",RESTRICTED:"Restricted",ERROR:"Failed",ARCHIVED:"Archived",ROUTING:"Checking handoff",LINKED:"Linked",RELEASED:"Intake copy removed"};
 const errors={
  FILE_CONTROL_ACCESS_DENIED:"Your account cannot use File Control.",
  FILE_CONTROL_NOT_CONFIGURED:"File Control is not configured. Uploads are paused.",
  FILE_CONTROL_REQUEST_FAILED:"File Control is unavailable. Refresh to check the current status.",
  INVALID_UPLOAD:"Choose a supported file within the size limit.",INVALID_FOLDER:"Choose a folder and check the subfolder path.",
  INVALID_NAME:"Check the filename. Hidden files and paths are blocked.",UPLOAD_SIZE_MISMATCH:"The stored file has a different size.",
  TECHNICAL_FILENAME_PROTECTED:"Keep the original file extension.",FILE_CHANGED_RELOAD:"The record changed. Reload the queue before continuing.",
  FILE_NOT_AVAILABLE:"This file has not cleared all checks.",FILE_CHANGED_OR_RESTRICTED:"This action is unavailable. Reload the queue.",
  TARGET_NOT_VERIFIED:"The destination could not be verified. Check access, record IDs and matching file content.",
  CHECK_MEDIA_DUPLICATE:"Review the possible duplicate in Asset Library, then link the matching asset by ID.",
  PREPARATION_FAILED:"Check destination permissions, file type and required fields. Reload before retrying.",
  CHECK_DESTINATION:"The handoff could not be confirmed. Check the destination before linking an existing record.",
  RELEASE_NOT_READY:"The intake copy can be removed 24 hours after upload.",RELEASE_NOT_CONFIRMED:"Removal could not be confirmed. Contact an administrator.",
  TIMEOUT:"The request timed out. Reload to check its status.",UPLOAD_FAILED:"Upload failed. Check the queue before trying again."
 };
 const pending=new Map();
 let origin="",seq=0,panel,active=false,epoch=0,busy=false,ready=false,timer,items=[],roots=[],offset=0,next=null,current=null;
 const $=s=>panel.querySelector(s);
 const reveal=el=>el.scrollIntoView?.({block:"nearest"});
 const esc=v=>String(v??"").replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&#39;"}[c]));
 const button=(id,label,primary=false)=>'<button type="button" data-fc="'+id+'" class="'+(primary?"fc-primary":"")+'">'+esc(label)+'</button>';
 const option=(v,label=v)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>';
 const field=(label,name,value="",max=120,required=true)=>'<label>'+esc(label)+'<input name="'+name+'" maxlength="'+max+'" value="'+esc(value)+'" '+(required?'required':'')+'></label>';
 const size=n=>n>=1048576?(n/1048576).toFixed(1)+" MB":Math.ceil(n/1024)+" KB";
 const date=v=>new Date(v).toLocaleString();
 function status(message="",error=false){
  const el=$("#fc-status");el.textContent=message;el.classList.toggle("fc-error",error);
 }
 function request(action,input={}){
  return new Promise((resolve,reject)=>{
   if(!origin||!active)return reject(Error("FILE_CONTROL_ACCESS_DENIED"));
   const requestId=++seq;
   const wait=setTimeout(()=>{pending.delete(requestId);reject(Error("TIMEOUT"));},60000);
   pending.set(requestId,{resolve,reject,wait});
   parent.postMessage({source:"SKANDI_FILE_CONTROL",type:"FILE_CONTROL_ACTION",payload:{requestId,action,input}},origin);
  });
 }
 window.addEventListener("message",e=>{
  const m=e.data||{},p=m.payload||{};
  if(!origin||e.source!==parent||e.origin!==origin||m.source!=="SKANDI_WIX_PARENT"||m.type!=="FILE_CONTROL_RESULT")return;
  const entry=pending.get(p.requestId);
  if(!entry)return;
  pending.delete(p.requestId);clearTimeout(entry.wait);
  if(p.result?.ok===true)entry.resolve(p.result);
  else entry.reject(Error(p.result?.error||"FILE_CONTROL_REQUEST_FAILED"));
 });
 function reset(){
  epoch++;active=false;busy=false;ready=false;items=[];roots=[];offset=0;next=null;current=null;
  clearTimeout(timer);
  for(const entry of pending.values()){clearTimeout(entry.wait);entry.reject(Error("FILE_CONTROL_ACCESS_DENIED"));}
  pending.clear();
  if(panel)panel.replaceChildren();
 }
 function lock(on){
  busy=on;panel.setAttribute("aria-busy",String(on));
  panel.querySelectorAll("button,input,select").forEach(el=>{el.disabled=on;});
  $("#fc-add").disabled=on||!ready;
 }
 async function run(fn){
  if(busy||!active)return;
  const generation=epoch;
  clearTimeout(timer);lock(true);status("Working…");
  try{
   const msg=await fn(generation);
   if(generation===epoch)status(msg||"");
  }catch(error){
   if(generation===epoch){
    if(error.message==="FILE_CONTROL_ACCESS_DENIED"){reset();panel.textContent=errors.FILE_CONTROL_ACCESS_DENIED;return;}
    status(errors[error.message]||errors.FILE_CONTROL_REQUEST_FAILED,true);
    reveal($("#fc-status"));
   }
  }finally{
   if(generation===epoch){
    lock(false);
    if(!current&&ready&&items.some(i=>["QUEUED","PROCESSING","AWAITING_SCAN"].includes(i.state))){
     timer=setTimeout(()=>{if(!document.hidden)run(()=>list(offset));},15000);
    }
   }
  }
 }
 function mount(show){
  if(!show||!origin){if(active)reset();return;}
  if(active)return;
  panel=document.getElementById("panel-filecontrol");if(!panel)return;
  active=true;
  panel.innerHTML='<div class="fc-wrap"><div class="fc-top"><div><strong>Private intake</strong><p>Only your files appear here. Review each file before sending it to another workspace.</p></div>'+
   '<button type="button" class="fc-primary" id="fc-add" data-fc="add" disabled>Add files</button><input hidden type="file" multiple id="fc-input" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.tsv"></div>'+
   '<p>PDF, PNG, JPEG or WebP up to 16 MB. UTF-8 text, CSV or TSV up to 256 KB. Exclude staff and customer records, credentials and source code.</p>'+
   '<form id="fc-find" class="fc-line"><input aria-label="Search intake" placeholder="Search files, folders or brands" maxlength="120" type="search" name="query">'+
   '<select name="state" aria-label="Status">'+option("","All statuses")+Object.entries(states).map(([v,l])=>option(v,l)).join("")+'</select>'+
   '<button type="submit">Search</button>'+button("refresh","Refresh")+'</form>'+
   '<div id="fc-status" role="status" aria-live="polite"></div><div id="fc-report"></div><div id="fc-result"></div></div>';
  const root=$(".fc-wrap");
  root.addEventListener("click",click);
  root.addEventListener("submit",submit);
  root.addEventListener("change",e=>{
   if(e.target.id==="fc-input"){
    const files=Array.from(e.target.files);e.target.value="";
    if(files.length)run(g=>upload(files,g));
   }else if(e.target.name==="state")run(()=>list(0));
   else if(e.target.name==="route")run(routeFields);
  });
  run(()=>list(0));
 }
 async function list(start){
  const form=$("#fc-find").elements;
  const result=await request("LIST",{query:form.query.value,state:form.state.value,offset:start});
  ready=true;items=result.items;roots=result.roots;offset=start;next=result.nextOffset;
  queue();
 }
 function queue(){
  current=null;$("#fc-find").hidden=false;$("#fc-add").hidden=false;
  $("#fc-result").innerHTML=(items.length?'<div class="fc-list">'+items.map((i,n)=>
   '<button type="button" data-fc="item" data-n="'+n+'"><span><b>'+esc(i.display_name)+'</b><small>'+esc(i.classification?.brand||i.classification?.category||"Unclassified")+' · '+size(i.bytes)+' · '+esc(date(i.created_at))+'</small></span>'+
   '<span class="fc-tag" data-state="'+esc(i.state)+'">'+esc(states[i.state])+'</span></button>').join("")+'</div>':
   '<p class="fc-note">No files match this view.</p>')+
   '<div class="fc-line">'+(offset?button("prev","Previous"):"")+(next!=null?button("next","Next"):"")+'</div>';
 }
 async function upload(files,generation){
  const report=$("#fc-report");report.replaceChildren();
  for(const [n,f] of files.entries()){
   if(generation!==epoch)return;
   status("Checking "+(n+1)+" of "+files.length+" · "+f.name);
   const line=document.createElement("div");report.append(line);
   try{
    if(!f.size||f.size>16777216||!/\.(pdf|jpe?g|png|webp|txt|csv|tsv)$/i.test(f.name)||(/\.(txt|csv|tsv)$/i.test(f.name)&&f.size>262144))throw Error("INVALID_UPLOAD");
    const digest=await crypto.subtle.digest("SHA-256",await f.arrayBuffer());
    if(generation!==epoch)return;
    const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    const r=await request("PREPARE",{name:f.name,bytes:f.size,sha256});
    if(r.duplicate){line.textContent=f.name+" · Already in intake history as "+r.item.display_name+" ("+states[r.item.state]+")";continue;}
    const u=new URL(r.signedUrl);
    if(u.protocol!=="https:"||!/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname)||!u.pathname.startsWith("/storage/v1/object/upload/sign/skandi-file-control-intake/")||!u.pathname.endsWith("/"+r.id))throw Error("UPLOAD_FAILED");
    const result=await fetch(u,{method:"PUT",headers:{"Content-Type":"application/octet-stream","x-upsert":"false"},body:f,credentials:"omit",redirect:"error",signal:AbortSignal.timeout(90000)});
    if(generation!==epoch)return;
    if(!result.ok)throw Error("UPLOAD_FAILED");
    await request("FINALIZE",{id:r.id,revision:r.revision});
    line.textContent=f.name+" · Queued for checks";
   }catch(error){
    if(generation!==epoch)return;
    line.className="fc-error";line.textContent=f.name+" · "+(errors[error.message]||errors.UPLOAD_FAILED);
    if(error.message==="FILE_CONTROL_ACCESS_DENIED")throw error;
   }
  }
  $("#fc-find").reset();await list(0);
 }
 function show(i){
  current=i;$("#fc-find").hidden=true;$("#fc-add").hidden=true;$("#fc-report").replaceChildren();
  const c=i.classification||{},review=["REVIEW","FILED"].includes(i.state),readable=review||["DUPLICATE","ARCHIVED"].includes(i.state);
  const path=(i.state==="FILED"?i.folder_path:c.proposedFolder)||i.folder_path;
  const [root,...sub]=path.split("/");
  let body=button("back","‹ Back to intake")+'<div class="fc-card"><div class="fc-top"><strong>'+esc(i.display_name)+'</strong><span class="fc-tag">'+esc(states[i.state])+'</span></div>'+
   '<p>'+esc(i.original_name)+' · '+size(i.bytes)+' · '+esc(date(i.created_at))+'</p><p>'+esc(i.folder_path)+'</p>';
  if(i.duplicate_of)body+='<p>Matches intake record '+esc(i.duplicate_of)+'</p>';
  if(i.error_code)body+='<p class="fc-error">'+esc(i.error_code.replaceAll("_"," "))+'</p>';
  if(i.state==="RESTRICTED")body+='<p>Blocked by the format, sensitivity or malware checks. Contact an administrator.</p>';
  if(["QUEUED","PROCESSING","AWAITING_SCAN"].includes(i.state))body+='<p>Access stays locked until all checks finish. Return to the queue for updates.</p>';
  if(review)body+='<form id="fc-review"><p>Check the suggested name and location. Classification confidence is '+esc((c.confidence||"low").toLowerCase())+'. Verify usage rights separately.</p>'+
   field("Display name","fileName",i.state==="FILED"?i.display_name:c.proposedName||i.original_name,240)+
   '<label>Folder<select name="root">'+roots.map(v=>option(v,v.replace(/_/g," "))).join("")+'</select></label>'+
   field("Subfolders, separated by /","sub",sub.join("/"),500,false)+'<div class="fc-pair">'+field("Brand","brand",c.brand,120,false)+field("Category","category",c.category)+'</div>'+
   '<button class="fc-primary" type="submit">Save review</button></form>';
  if(["FILED","ROUTING"].includes(i.state)){
   const recover=i.state==="ROUTING";
   const modes=[["MEDIA-EXISTING","Link an existing media asset"],["INVENTORY-EXISTING","Link assigned Inventory media"]];
   if(!recover&&c.mimeType!=="text/tab-separated-values")modes.unshift(["MEDIA-CREATE","Save as private media"]);
   if(c.mimeType==="application/pdf"){
    modes.push(["DOCUNET-EXISTING","Link a DocuNet revision"]);
    if(!recover)modes.push(["DOCUNET-CREATE","Create a DocuNet draft"]);
   }
   body+='<form id="fc-handoff"><strong>Handoff</strong><p>'+(recover?"Check the destination first. After five minutes you can verify an existing record.":"Only saved changes are used. Existing records must contain the same file.")+'</p>'+
    '<label>Destination<select name="route" required>'+option("","Choose destination")+modes.filter(([v])=>!recover||v.startsWith(i.destination+"-")).map(([v,l])=>option(v,l)).join("")+'</select></label>'+
    '<div id="fc-fields"></div></form>';
  }
  if(i.target_id)body+='<p>'+esc(i.destination)+' · '+esc(i.target_id)+'</p><p>'+esc(i.target_revision_id||i.canonical_asset_id||"")+'</p>';
  body+='<div class="fc-line">'+(i.state==="UPLOADING"?button("FINALIZE","Check uploaded file"):"")+(readable?button("DOWNLOAD","Download"):"")+
   (i.state==="FILED"||i.state==="ARCHIVED"?button("RETURN","Return to review"):"")+
   (readable&&i.state!=="ARCHIVED"?button("ARCHIVE","Archive"):"")+button("HISTORY","History")+'</div>';
  if(i.state==="LINKED")body+='<p>After 24 hours you can remove the intake copy. The destination will be verified again.</p>'+
   (Date.parse(i.created_at)<Date.now()-86400000?'<form id="fc-release">'+confirmation("Permanently remove only the private intake copy.")+'<button type="submit">Remove intake copy</button></form>':"");
  $("#fc-result").innerHTML=body+'<div id="fc-history"></div></div>';
  if(review)$("#fc-review").elements.root.value=roots.includes(root)?root:"99_INBOX_AND_TRIAGE";
  panel.scrollTop=0;reveal($("#fc-result").firstElementChild);
 }
 const confirmation=label=>'<label class="fc-confirm"><input type="checkbox" required name="confirm">'+esc(label)+'</label>';
 async function routeFields(){
  const route=$("#fc-handoff").elements.route.value;
  const box=$("#fc-fields");box.replaceChildren();
  if(!route)return;
  let body="";
  if(route==="DOCUNET-CREATE"){
   const {categories}=await request("CATEGORIES");
   body=field("Document code","documentCode","",40)+field("Revision","documentRevision","",40)+field("Title","title","",240)+field("Owner","owner")+
    '<label>Category<select required name="category">'+option("","Choose category")+categories.map(v=>option(v)).join("")+'</select></label>';
  }else if(route==="DOCUNET-EXISTING")body=field("Document ID","targetId")+field("Revision ID","revisionId");
  else if(route==="INVENTORY-EXISTING")body=field("Inventory record ID","targetId")+field("Assigned media asset ID","assetId");
  else if(route==="MEDIA-EXISTING")body=field("Media asset ID","assetId");
  box.innerHTML=body+confirmation("I verified the content, usage rights and destination.")+'<button class="fc-primary" type="submit">Confirm handoff</button>';
 }
 async function change(action,input={}){
  const {item}=await request(action,{...input,id:current.id,revision:current.revision});
  items=items.map(i=>i.id===item.id?item:i);show(item);
  reveal($("#fc-status"));return "Saved · "+states[item.state];
 }
 function submit(e){
  e.preventDefault();
  const form=e.target,data=Object.fromEntries(new FormData(form));
  if(form.id==="fc-find")run(()=>list(0));
  if(form.id==="fc-review")run(()=>change("CORRECT",{name:data.fileName,folder:data.root+(data.sub?"/"+data.sub:""),category:data.category,brand:data.brand}));
  if(form.id==="fc-handoff"&&data.confirm){
   const [destination,mode]=data.route.split("-");
   run(()=>change("HANDOFF",{...data,destination,mode,confirmed:true}));
  }
  if(form.id==="fc-release"&&data.confirm)run(()=>change("RELEASE",{confirmed:true}));
 }
 function click(e){
  const btn=e.target.closest("[data-fc]");if(!btn||busy)return;
  const action=btn.dataset.fc;
  if(action==="add")return $("#fc-input").click();
  run(async()=>{
   if(action==="item")return show(items[Number(btn.dataset.n)]);
   if(action==="prev")return list(Math.max(0,offset-100));
   if(action==="next")return list(next);
   if(["back","refresh"].includes(action)){await list(offset);reveal($("#fc-find"));return;}
   if(action==="HISTORY"){
    const {events}=await request(action,{id:current.id});
    $("#fc-history").innerHTML='<strong>Recent history</strong>'+events.map(r=>'<p>'+esc(date(r.created_at))+" · "+esc(r.event)+"<br>"+esc(r.name)+" · "+esc(r.folder)+'</p>').join("");
    return;
   }
   if(action==="DOWNLOAD"){
    const {url}=await request(action,{id:current.id,revision:current.revision});
    const u=new URL(url);
    if(u.protocol!=="https:"||!/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname)||!u.pathname.startsWith("/storage/v1/object/sign/skandi-file-control-intake/"))throw Error("FILE_NOT_AVAILABLE");
    const a=document.createElement("a");a.href=url;a.rel="noreferrer";a.download=current.display_name;a.click();return;
   }
   if(["FINALIZE","RETURN","ARCHIVE"].includes(action))return change(action);
  });
 }
 window.SKANDIFileControl={mount,access(value,enabled){
  if(!origins.has(value))return false;
  if(!enabled||value!==origin)reset();
  origin=enabled?value:"";return enabled;
 }};
})();
