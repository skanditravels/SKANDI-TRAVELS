// Shared public image workspace. The two hosts supply their existing correlated bridges.
(()=>{
  "use strict";
  const image=a=>a?.visibility==="PUBLIC"&&a.assetType==="IMAGE"&&/^https:\/\//i.test(a.publicUrl)&&a.id;
  const name=a=>a.displayName||a.originalName||a.assetCode||"Untitled";
  const fold=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const terms=s=>fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  const searchable=a=>fold([name(a),a.originalName,a.brand,a.assetCode,a.category,a.libraryRoot,a.libraryFolder,a.librarySubfolder,
    a.altText,a.caption,a.credit,a.orientation,a.studio?.kind,a.studio?.sourceLabel,a.studio?.scope,a.studio?.rights,
    ...a.tags||[],...a.collections||[],...(a.relatedInventory||[]).flatMap(r=>[r.name,r.code])].join(" "));
  function fingerprint(pixels){
    const lum=n=>pixels[n*4]*3+pixels[n*4+1]*6+pixels[n*4+2];
    let key="";
    for(let y=0;y<8;y++)for(let x=0;x<8;x+=4){
      let digit=0;
      for(let k=0;k<4;k++){const n=y*9+x+k;digit=digit*2+Number(lum(n)>lum(n+1))}
      key+=digit.toString(16);
    }
    return key;
  }
  function similar(a,b){
    if(a.id===b.id)return false;
    if(a.sha256&&a.sha256===b.sha256)return true;
    const x=a.studio?.visual,y=b.studio?.visual;
    if(!x||!y||x.length!==16||y.length!==16)return false;
    let distance=0;
    for(let i=0;i<16;i++){
      distance+=Number.parseInt("0112122312232334"[parseInt(x[i],16)^parseInt(y[i],16)]);
      if(distance>6)return false;
    }
    return true;
  }
  function suggest(file,assets){
    const words=terms(file.webkitRelativePath||file.name.replace(/\.[^.]+$/,"")).filter(word=>word.length>1&&!/^\d+x\d+$/.test(word));
    const tags=[...new Set(words)].slice(0,12);
    const subjects=new Map();
    for(const a of assets){
      const label=a.libraryFolder;
      if(!label||subjects.has(label))continue;
      const matches=terms(label).filter(t=>t.length>1&&tags.includes(t)).length;
      if(matches)subjects.set(label,matches);
    }
    return {tags,category:tags.find(t=>["cabin","seat","logo","hero","room","meal","exterior","map","gallery","pool","lobby"].includes(t))?.toUpperCase()||"GALLERY",
      folder:[...subjects].sort((a,b)=>b[1]-a[1])[0]?.[0]||"",label:tags.join(" ")};
  }
  // Read every directory batch. Browsers expose drag entries only during drop.
  async function droppedImages(transfer,limit){
    const plain=Array.from(transfer.files||[]);
    const entries=Array.from(transfer.items||[],item=>item.webkitGetAsEntry?.()).filter(Boolean);
    if(!entries.some(e=>e.isDirectory))return plain;
    const found=[];
    let visited=0;
    async function collect(entry,depth){
      if(found.length>=limit)return;
      if(++visited>2000||depth>20)throw Error("Select a smaller image folder.");
      if(entry.isFile){
        const file=await new Promise((ok,fail)=>entry.file(ok,fail));
        if(/^image\/(jpeg|png|webp|avif)$/.test(file.type))found.push(file);
      }else if(entry.isDirectory){
        const reader=entry.createReader();
        while(found.length<limit){
          const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail));
          if(!batch.length)break;
          for(const item of batch){await collect(item,depth+1);if(found.length>=limit)break}
        }
      }
    }
    for(const entry of entries)await collect(entry,0);
    if(!found.length)throw Error("No supported images in this folder.");
    return found;
  }
  async function inspect(file,web){
    if(!/^image\/(jpeg|webp|png|avif)$/.test(file.type)||!file.size||file.size>100*1024*1024)throw Error("Choose JPEG, WebP, PNG or AVIF up to 100 MB.");
    const digest=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    const bitmap=await createImageBitmap(file);
    try{
      const width=bitmap.width,height=bitmap.height,c=document.createElement("canvas");
      c.width=9;c.height=8;
      const ctx=c.getContext("2d");
      ctx.drawImage(bitmap,0,0,9,8);
      const visual=fingerprint(ctx.getImageData(0,0,9,8).data);
      const variants=[];
      if(web)for(const edge of [400,1600]){
        const scale=edge/Math.max(width,height);
        if(scale>=1)continue;
        c.width=Math.max(1,Math.round(width*scale));c.height=Math.max(1,Math.round(height*scale));
        ctx.drawImage(bitmap,0,0,c.width,c.height);
        const blob=await new Promise(resolve=>c.toBlob(resolve,"image/webp",.86));
        if(blob?.type!=="image/webp")throw Error("WebP conversion is unavailable in this browser.");
        variants.push(new File([blob],file.name.replace(/\.[^.]+$/,"")+"-"+edge+".webp",{type:blob.type}));
      }
      return {width,height,visual,hash,variants};
    }finally{bitmap.close()}
  }
  function review(a,today=new Date()){
    const expiry=a.studio?.expiry;
    const now=today.toISOString().slice(0,10);
    if(expiry&&expiry<now)return "Expired";
    if(a.studio?.rights!=="Cleared")return a.studio?.rights||"Unverified";
    return expiry&&Date.parse(expiry)-Date.parse(now)<=30*86400000?"Expires soon":"Cleared";
  }
  // Portable plans carry pending editorial metadata only. Re-scan files and recheck rights on every import.
  function readPlan(plan){
    if(plan?.format!=="image-plan-v1"||!Array.isArray(plan.items)||!plan.items.length||plan.items.length>100)throw Error("Choose a saved image plan with 1–100 items.");
    const byHash=new Map();
    for(const item of plan.items){
      if(typeof item?.hash!=="string"||!/^[a-f0-9]{64}$/.test(item.hash)||byHash.has(item.hash))throw Error("The plan contains an invalid or repeated image. Keep one entry per file.");
      if(typeof item.category!=="string"||typeof item.tags!=="string"||item.category.length>120||item.tags.length>2000||/[\x00-\x1F]/.test(item.tags+item.category))throw Error("Check the plan’s categories and tags.");
      byHash.set(item.hash,{category:item.category,tags:item.tags});
    }
    return byHash;
  }
  function writePlan(queue){
    const items=queue.filter(q=>!q.done).map(q=>({hash:q.hash,category:q.category.value.trim(),tags:q.tags.value.trim()}));
    if(!items.length||items.some(item=>!item.hash))throw Error("Scan all pending images before saving the plan.");
    const plan={format:"image-plan-v1",items};
    readPlan(plan);
    return plan;
  }
  function tagList(existing,extra){
    const tags=new Map();
    for(const value of (existing+","+extra).split(",")){
      const v=value.trim();
      if(v&&!tags.has(v.toLowerCase()))tags.set(v.toLowerCase(),v);
    }
    return [...tags.values()].join(", ");
  }
  function el(tag,attrs={},...children){
    const n=document.createElement(tag);
    for(const [key,value] of Object.entries(attrs)){
      if(key.startsWith("on"))n.addEventListener(key.slice(2),value);
      else if(key==="class")n.className=value;
      else n.setAttribute(key,String(value));
    }
    n.append(...children.filter(v=>v!==null&&v!==undefined));
    return n;
  }
  const button=(label,click,cls="")=>el("button",{type:"button",onclick:click,class:cls},label);
  const row=(...children)=>el("div",{class:"as-row"},...children);
  const field=(title,node)=>el("label",{},title,node);
  const input=(value="",type="text")=>el("input",{type,value});
  const select=(choices,current)=>{const node=el("select",{},...choices.map(c=>el("option",{},c)));if(choices.includes(current))node.value=current;return node};
  const photo=a=>el("img",{src:a.publicUrl,alt:a.altText||name(a),loading:"lazy",referrerpolicy:"no-referrer"});
  const kinds=["Unverified","Photograph","Supplier artwork","Illustration","AI-generated","Render","Diagram"];
  const rights=["Unverified","In review","Cleared","Restricted"];
  // Page memory only. A reload or logout clears selections and saved searches.
  const pagePreferences={favorites:[],searches:[]};
  function open({assets,canWrite,call,refresh,pick,multiple,context={},suggestCopy,replace}){
    const all=new Map(assets.filter(image).map(a=>[a.id,a]));
    const dialog=el("dialog",{class:"as-dialog","aria-label":"Public image library"});
    document.body.append(dialog);
    const status=el("div",{class:"as-status",role:"status"}),grid=el("section",{class:"as-grid"}),panel=el("aside"),tray=el("footer");
    const search=input("","search"),size=input("155","range"),pageLabel=el("span"),filters=["All images","Favorites","Selected","Untagged","Missing dimensions","Rights review","Expires soon","No known uses","Versions","Similar to selected","Landscape","Portrait","Square"];
    size.min="110";size.max="270";search.placeholder="Search images, places and tags";
    const scope=select(filters),sort=select(["Newest","Recently updated","Name","Largest"]),saved=select(["Saved searches"]);
    search.setAttribute("aria-label","Search images, places and tags");
    scope.setAttribute("aria-label","Image filter");
    sort.setAttribute("aria-label","Sort images");
    const selected=new Set(),known=new Map(),index=new Map();
    let prefs=pagePreferences,focus=null,page=0,dirty=false,busy=false,stop=false,closed=false,detail=0;
    const notice=s=>status.textContent=s;
    const close=()=>{
      if(busy){stop=true;notice("Finishing the current file. Close again when it finishes.");return}
      if(queue.some(q=>!q.done)&&!confirm("Close and discard pending local files?"))return;
      closed=true;dialog.close();dialog.remove();if(dirty)refresh?.();
    };
    dialog.oncancel=e=>{e.preventDefault();close()};
    dialog.addEventListener("keydown",e=>{if(e.key==="Escape")e.stopPropagation()});
    const task=fn=>async()=>{
      if(busy||closed)return;
      busy=true;stop=false;dialog.setAttribute("aria-busy","true");
      try{await fn()}catch(e){notice(e?.message||"Action failed. Refresh and try again.")}
      finally{busy=false;dialog.removeAttribute("aria-busy")}
    };
    async function savePreferences(next){
      if(next.favorites.length>500||next.searches.length>30)throw Error("Limit reached. Remove an item first.");
      Object.assign(pagePreferences,next);
      renderSaved();render();notice("Saved until this page reloads.");
    }
    function renderSaved(){
      saved.replaceChildren(el("option",{},"Saved searches"),...prefs.searches.map(item=>el("option",{},item.name)));
    }
    saved.onchange=()=>{const item=prefs?.searches[saved.selectedIndex-1];if(item){search.value=item.query;scope.value=filters.includes(item.filter)?item.filter:filters[0];reset()}};
    const saveFilter=task(async()=>{
      if(!prefs)throw Error("Profile sync is unavailable.");
      if(["Selected","Similar to selected","No known uses"].includes(scope.value))throw Error("Choose a filter independent of the current selection or scan.");
      const name=prompt("Name this smart collection")?.trim();
      if(!name)return;
      await savePreferences({...prefs,searches:[{name,query:search.value,filter:scope.value},...prefs.searches.filter(x=>x.name!==name)]});
    });
    const removeFilter=task(async()=>{
      const i=saved.selectedIndex-1;
      if(i>=0&&prefs)await savePreferences({...prefs,searches:prefs.searches.filter((_,j)=>j!==i)});
    });
    const update=a=>{all.set(a.id,a);index.delete(a.id);dirty=true};
    async function patch(a,metadata){
      const res=await call("organize",{assets:[{assetId:a.id,expectedUpdatedAt:a.updatedAt,metadata}]});
      const next=res.assets?.find(x=>x.id===a.id);
      if(!next)throw Error("Metadata was not saved. Check the revision, rights evidence and studio configuration.");
      update({...a,...next});return all.get(a.id);
    }
    const list=()=>[...selected].map(id=>all.get(id)).filter(Boolean);
    function eligible(a){
      const rule=scope.value;
      if(rule==="Favorites")return prefs?.favorites.includes(a.id);
      if(rule==="Selected")return selected.has(a.id);
      if(rule==="Untagged")return !a.tags?.length;
      if(rule==="Missing dimensions")return !a.widthPx||!a.heightPx;
      if(rule==="Rights review")return review(a)!=="Cleared";
      if(rule==="Expires soon")return review(a)==="Expires soon";
      if(rule==="No known uses")return known.get(a.id)===false;
      if(rule==="Versions")return !!a.studio?.previous;
      if(rule==="Similar to selected")return focus&&similar(a,focus);
      return rule==="All images"||rule===a.orientation;
    }
    function render(){
      const words=fold(search.value.trim()).split(/\s+/);
      const results=[...all.values()].filter(a=>{
        if(!eligible(a))return false;
        if(!index.has(a.id))index.set(a.id,searchable(a));
        return words.every(w=>index.get(a.id).includes(w));
      }).sort((a,b)=>sort.selectedIndex===2?name(a).localeCompare(name(b)):sort.selectedIndex===3?b.sizeBytes-a.sizeBytes:
        String(b[sort.selectedIndex?"updatedAt":"createdAt"]).localeCompare(String(a[sort.selectedIndex?"updatedAt":"createdAt"])));
      const pages=Math.max(1,Math.ceil(results.length/48));
      page=Math.max(0,Math.min(page,pages-1));
      pageLabel.textContent=results.length+" images  ·  "+(page+1)+" / "+pages;
      grid.replaceChildren(...results.slice(page*48,page*48+48).map(a=>{
        const chosen=selected.has(a.id);
        const check=button(chosen?"✓ Selected":"Select",()=>{if(chosen)selected.delete(a.id);else selected.add(a.id);render()});
        check.setAttribute("aria-pressed",chosen);
        return el("article",{class:chosen?"as-chosen":""},button(photo(a),()=>inspectAsset(a),"as-photo"),el("strong",{title:name(a)},name(a)),
          el("small",{},(a.widthPx?a.widthPx+" × "+a.heightPx:"Size unknown")+" · "+review(a)),row(check,button("Details",()=>inspectAsset(a))));
      }));
      if(!results.length)grid.append(el("p",{},scope.value==="No known uses"?"Run a usage scan first. Only verified results are shown.":"No matching images."));
      tray.replaceChildren(el("strong",{},selected.size+" selected"),...list().slice(0,6).map(a=>button(photo(a),()=>inspectAsset(a),"as-chip")),
        button("View tray",()=>{scope.value="Selected";search.value="";reset()}),button("Clear",()=>{selected.clear();render()}),
        button("Compare",()=>{if(selected.size!==2)return notice("Select two images to compare.");detail++;panel.replaceChildren(...list().map(a=>el("figure",{},photo(a),el("figcaption",{},name(a)+" · "+review(a)))))}));
      if(multiple)tray.append(button("Add selection",()=>choose(list()),"as-primary"));
      if(replace)tray.append(button("Review replacements",()=>{if(busy)return;if(selected.size!==2)return notice("Select the current image first, then the replacement.");replace(...list())}));
    }
    function choose(items){
      if(!items.length||busy)return;
      if(items.some(a=>["Expired","Restricted"].includes(review(a))))return notice("Review restricted or expired rights before assignment.");
      if(items.some(a=>review(a)!=="Cleared")&&!confirm("Some images still need rights review. Add to the draft for review?"))return;
      if(queue.some(q=>!q.done))return notice("Finish or clear the pending upload queue first.");
      if((multiple?multiple(items):pick(items[0]))!==false)close();
    }
    function reset(){page=0;render();grid.scrollTop=0}
    const scan=task(async()=>{
      const ids=[...all.keys()];known.clear();
      for(let i=0;i<ids.length&&!stop;i+=80){
        notice("Checking registered uses · "+i+" of "+ids.length);
        const res=await call("studio",{operation:"usage",ids:ids.slice(i,i+80)});
        const used=new Set(res.used);
        for(const id of res.checked)known.set(id,used.has(id));
      }
      scope.value="No known uses";search.value="";reset();
      notice(known.size+" of "+ids.length+" checked. Older URL references may exist. No files were removed.");
    });
    function inspectAsset(a){
      if(busy)return;
      focus=a;
      const serial=++detail,meta=a.studio||{},usage=el("p",{},"Checking registered uses…");
      const kind=select(kinds,meta.kind),access=select(rights,meta.rights),expiry=input(meta.expiry,"date"),source=input(meta.sourceLabel),scopeText=input(meta.scope),
        alt=input(a.altText),tags=input((a.tags||[]).join(", ")),credit=input(a.credit);
      const prior=all.get(meta.previous),versions=[...all.values()].filter(v=>v.studio?.previous===a.id);
      const favorite=prefs?.favorites.includes(a.id);
      const mark=task(async()=>{
        if(!prefs)throw Error("Staff profile sync is unavailable.");
        await savePreferences({...prefs,favorites:prefs.favorites.includes(a.id)?prefs.favorites.filter(id=>id!==a.id):[...prefs.favorites,a.id]});
        star.textContent=prefs.favorites.includes(a.id)?"★ Favorite":"☆ Favorite";
      });
      const star=button(favorite?"★ Favorite":"☆ Favorite",mark);
      const tools=row(star,button("Find similar",()=>{scope.value="Similar to selected";search.value="";reset();notice("Comparing indexed images and exact file matches.")}));
      if(pick||multiple)tools.prepend(button("Use image",()=>choose([a]),"as-primary"));
      panel.replaceChildren(photo(a),el("h3",{},name(a)),el("small",{},[a.libraryRoot,a.libraryFolder,a.category,a.orientation].filter(Boolean).join(" / ")),tools,usage);
      if(prior)panel.append(button("Previous · "+name(prior),()=>inspectAsset(prior)));
      for(const v of versions)panel.append(button((v.studio.variant||"Next version")+" · "+name(v),()=>inspectAsset(v)));
      if(window.innerWidth<=760)panel.scrollIntoView({block:"start"});
      if(!canWrite){usage.textContent="Usage details require editor access.";panel.append(el("p",{},[meta.kind,review(a),meta.expiry,meta.scope].filter(Boolean).join(" · ")));return}
      const api=el("div");
      if(suggestCopy)api.append(button("Suggest alt text",task(async()=>{
        if(!confirm("Send this public image’s title, caption and tags to the configured writing service?"))return;
        const res=await suggestCopy({title:name(a),text:[name(a),a.caption,tags.value].filter(Boolean).join(" · "),instruction:"Suggest concise image alt text from only the supplied metadata. Do not infer visual details."});
        if(!res?.suggestion)throw Error("Writing suggestion unavailable.");
        api.replaceChildren(el("p",{},res.suggestion),button("Use suggestion",()=>{alt.value=res.suggestion;api.replaceChildren()}));
      })));
      const save=task(async()=>{
        if(access.value==="Cleared"&&(!source.value.trim()||!scopeText.value.trim()))throw Error("Enter the source and permitted use first.");
        const data={...meta,kind:kind.value,rights:access.value,expiry:expiry.value,sourceLabel:source.value,scope:scopeText.value};
        const next=await patch(a,{studio:data,tags:tags.value.split(",").map(t=>t.trim()).filter(Boolean),altText:alt.value,credit:credit.value});
        busy=false;inspectAsset(next);render();notice("Metadata saved.");
      });
      panel.append(field("Alt text",alt),api,field("Tags · use collection:Name for collections",tags),field("Credit",credit),field("Image type",kind),
        field("Usage rights",access),field("Source or evidence reference",source),field("Permitted uses and markets",scopeText),field("Valid through (UTC)",expiry),button("Save metadata",save,"as-primary"));
      if(!meta.previous)panel.append(button("Link as new version of selected image",task(async()=>{
        const [prev]=list();
        if(selected.size!==1||prev.id===a.id)throw Error("Select one earlier image in the tray.");
        if(!confirm("Link "+name(a)+" to "+name(prev)+"? Existing placements stay unchanged."))return;
        const next=await patch(a,{studio:{...meta,previous:prev.id}});
        busy=false;inspectAsset(next);render();notice("Version linked.");
      })));
      function finishUses(res){
        if(detail!==serial)return;
        usage.textContent=res.usageVisible?[...res.usages.map(x=>[x.system,x.record_type,x.usage_role,x.field_name].filter(Boolean).join(" / ")),res.usageTruncated?"More uses exist.":""].filter(Boolean).join(" · ")||"No registered uses. Legacy links may exist.":"Usage details are unavailable.";
      }
      call("details",{assetId:a.id}).then(finishUses).catch(()=>usage.textContent="Usage check unavailable.");
    }
    const queue=[];
    const upload=el("section",{class:"as-upload"}),report=el("div",{class:"as-report"});
    const root=input(context.libraryRoot||"SKANDI"),folder=input(context.libraryFolder||""),web=input("yes","checkbox");
    const files=el("input",{type:"file",multiple:true,accept:"image/jpeg,image/webp,image/png,image/avif"});
    const directory=el("input",{type:"file",multiple:true,webkitdirectory:true});
    const pause=button("Pause after current file",()=>{stop=true;notice("Pausing after this file…")});
    async function store(q,file,info,previous="",variant=""){
      const key=variant||"source";
      let asset=q.receipts[key];
      if(!asset){
        const setup=await call("prepare",{
          file:{name:file.name,type:file.type,size:file.size},sha256:info.hash,visibility:"PUBLIC",system:context.system||"MEDIA_CONTROL",
          libraryRoot:root.value,libraryFolder:folder.value.trim(),librarySubfolder:context.librarySubfolder||"",
          category:q.category.value.trim()||"GALLERY",displayName:file.name,tags:q.tags.value.split(",").map(v=>v.trim()).filter(Boolean),
          allowPossibleDuplicate:q.review.checked
        });
        if(setup.needsReview)throw Error("Possible legacy match. Review before retrying.");
        if(setup.duplicate){
          asset=setup.exactDuplicates?.find(image);
          if(!asset)throw Error("An existing image could not be confirmed.");
          q.reused=true;
          update({...all.get(asset.id),...asset});return asset;
        }
        if(!setup.requestId||!/^https:\/\//i.test(setup.upload?.signedUrl))throw Error("Upload authorization unavailable.");
        const res=await fetch(setup.upload.signedUrl,{method:"PUT",body:file,headers:{"content-type":file.type,"x-upsert":"false"},signal:AbortSignal.timeout(300000)});
        if(!res.ok)throw Error("Upload failed. Retry this file.");
        const registered=await call("finalize",{requestId:setup.requestId});
        asset=registered.asset;
        if(!image(asset))throw Error("Registration unconfirmed. Retry to check for a matching file.");
        update(asset);
        if(registered.duplicate){q.reused=true;return asset}
        q.receipts[key]=asset;
      }
      if(!q.indexed[key]){
        asset=await patch(asset,{widthPx:info.width,heightPx:info.height,studio:{visual:info.visual,previous,variant}});
        q.indexed[key]=true;
      }
      return asset;
    }
    function stage(items){
      if(busy)return;
      upload.hidden=false;
      for(const file of items){
        if(queue.length>=100)return notice("The queue holds 100 files. Additional files were skipped.");
        const guess=suggest(file,all.values());
        const q={file,category:input(guess.category),tags:input(guess.tags.join(", ")),review:input("yes","checkbox"),
          check:input("yes","checkbox"),message:el("small",{},"Awaiting scan"),receipts:{},indexed:{},done:false};
        const item=el("article",{},field(file.webkitRelativePath||file.name,q.check),field("Category",q.category),field("Tags",q.tags),
          field("Allow possible duplicate",q.review),q.message);
        if(guess.folder)item.append(button("Use folder · "+guess.folder,()=>{folder.value=guess.folder}));
        report.append(item);queue.push(q);
      }
      notice(queue.length+" queued. Review suggested tags and scan for matches.");
    }
    files.onchange=directory.onchange=e=>{stage(e.target.files);e.target.value=""};
    function run(send){
      return task(async()=>{
        if(send&&(!folder.value.trim()||!queue.some(q=>!q.done&&q.check.checked)))throw Error("Enter a folder and check the images to upload.");
        if(send&&!confirm("Upload checked originals"+(web.checked?" and eligible WebP copies":"")+" to the PUBLIC library? Only upload cleared material."))return;
        const batch=queue.filter(q=>!q.done&&(!send||q.check.checked));
        const seen=new Set();
        for(const [n,q] of batch.entries()){
          if(stop)break;
          notice((send?"Uploading":"Scanning")+" · "+(n+1)+" / "+batch.length);
          try{
            const info=await inspect(q.file,send&&web.checked&&!/logo|map|diagram|walkaround/i.test(q.category.value+" "+q.file.name));
            q.hash=info.hash;
            const sample={id:"local",sha256:info.hash,studio:{visual:info.visual}};
            const match=[...all.values()].find(a=>a.sha256===info.hash)||[...all.values()].find(a=>similar(a,sample));
            const duplicate=match?.sha256===info.hash;
            const warn=!duplicate&&(match||seen.has(info.hash));
            seen.add(info.hash);
            q.message.textContent=info.width+" × "+info.height+(match?(duplicate?" · Existing · ":" · Similar · ")+name(match):warn?" · Repeated file":" · Ready");
            if(!send)continue;
            if(warn&&!q.review.checked){q.message.textContent+=" · Review duplicate before retrying.";continue}
            const original=await store(q,q.file,info);
            for(const file of info.variants){
              const meta=await inspect(file,false);
              await store(q,file,meta,original.id,Math.max(meta.width,meta.height)+" px WebP");
            }
            q.message.textContent=(q.reused?"Matched existing file":"Registered")+" · "+info.variants.length+" renditions";
            q.done=true;q.check.disabled=true;selected.add(original.id);
          }catch(e){q.message.textContent=e.message||"Failed. Retry this file."}
        }
        render();notice((stop?"Paused. ":"")+queue.filter(q=>q.done).length+" of "+queue.length+" registered. Only unfinished checked files will retry.");
      });
    }
    const zone=el("div",{class:"as-drop"},field("Drop images or folders",files),field("Choose a folder",directory));
    zone.ondragover=e=>e.preventDefault();
    zone.ondrop=async e=>{
      e.preventDefault();
      if(busy)return;
      try{
        const items=await droppedImages(e.dataTransfer,101-queue.length);
        if(!closed&&!busy)stage(items);
      }catch(e){notice(e.message||"Unable to read the folder. Use Choose a folder.")}
    };
    const bulkTags=input(),restoreFile=el("input",{type:"file",accept:"application/json,.json"});
    const bulk=button("Add tags to checked",()=>{
      if(busy)return;
      const rows=queue.filter(q=>q.check.checked&&!q.done&&!q.receipts.source);
      if(!rows.length||!bulkTags.value.trim())return notice("Enter tags and check pending images.");
      for(const q of rows)q.tags.value=tagList(q.tags.value,bulkTags.value);
      notice("Updated local tags on "+rows.length+" images. Review before upload.");
    });
    const savePlan=button("Save pending plan",task(async()=>{
      const plan=writePlan(queue);
      const href=URL.createObjectURL(new Blob([JSON.stringify(plan)],{type:"application/json"}));
      el("a",{href,download:"image-plan.json"}).click();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
      notice("Plan prepared. Select the same images and scan locally before importing.");
    }));
    const restorePlan=button("Restore matching tags",task(async()=>{
      const file=restoreFile.files?.[0];
      if(!file||file.size>1024*1024)throw Error("Choose an image plan up to 1 MB.");
      let data;
      try{data=JSON.parse(await file.text())}catch{throw Error("Invalid image plan file.")}
      const plan=readPlan(data),matches=[];
      for(const q of queue){
        if(q.done||q.receipts.source||!plan.has(q.hash))continue;
        matches.push([q,plan.get(q.hash)]);plan.delete(q.hash);
      }
      if(!matches.length)throw Error("No pending matches. Select the same files and scan locally first.");
      if(!confirm("Replace local categories and tags on "+matches.length+" matching images?"))return;
      for(const [q,meta] of matches){
        q.tags.value=meta.tags;q.category.value=meta.category;
        q.check.checked=false;q.review.checked=false;
        q.message.textContent="Metadata restored · check before uploading";
      }
      notice(matches.length+" restored · "+plan.size+" unmatched. Confirm the folder and review each image.");
    }));
    upload.hidden=true;
    upload.append(zone,row(field("Library root",root),field("Public folder",folder),field("WebP · 400 and 1600 px",web)),
      el("small",{},"Originals are preserved. Leave WebP off for artwork and interactive images. Check each row before upload."),
      row(field("Additional tags",bulkTags),bulk),
      el("details",{},el("summary",{},"Resume on another visit"),el("p",{},"Scan locally, then save a plan with file fingerprints, categories and tags. Keep it private. To resume, reselect and scan the images, then restore the plan. Upload approvals are never restored."),
        row(savePlan,field("Saved plan",restoreFile),restorePlan)),report,
      row(button("Scan locally",run(false)),button("Upload / resume",run(true),"as-primary"),pause,
        button("Clear queue",()=>{if(!busy&&confirm("Remove local queue entries? Uploaded files remain in the library.")){queue.length=0;report.replaceChildren()}})));
    const indexSelection=task(async()=>{
      if(!selected.size)throw Error("Select public images to index.");
      if(!confirm("Calculate image dimensions and similarity data for "+selected.size+" public files?"))return;
      let good=0;
      for(const a of list()){
        if(stop)break;
        try{
          const response=await fetch(a.publicUrl,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
          if(!response.ok||Number(response.headers.get("content-length"))>104857600)continue;
          const info=await inspect(await response.blob(),false);
          await patch(a,{widthPx:info.width,heightPx:info.height,studio:{...a.studio,visual:info.visual}});good++;
        }catch{/* Unsupported images stay unindexed. */}
        notice(good+" indexed");
      }
      render();notice(good+" of "+selected.size+" indexed. Review any skipped files.");
    });
    search.oninput=scope.onchange=sort.onchange=reset;
    size.oninput=()=>grid.style.setProperty("--tile",size.value+"px");
    const header=row(el("h2",{},"Image studio"),search,scope,sort,button("Close",close));
    const actions=row(saved,button("Save search",saveFilter),button("Remove search",removeFilter),
      button("List / grid",()=>grid.classList.toggle("as-list")),field("Tile size",size),button("‹",()=>{page--;render();grid.scrollTop=0}),pageLabel,button("›",()=>{page++;render();grid.scrollTop=0}));
    if(canWrite)actions.append(button("Scan uses",scan),button("Index selected",indexSelection),button("Upload images",()=>upload.hidden=!upload.hidden,"as-primary"));
    panel.append(el("h3",{},"Image details"),el("p",{},"Open a photograph to inspect its metadata, versions and uses. Select two to compare."));
    const extra=el("details",{class:"as-filters"},el("summary",{},"Tools and uploads"),actions);
    extra.open=window.innerWidth>760;
    dialog.append(header,extra,status,upload,el("div",{class:"as-body"},grid,panel),tray);
    render();dialog.showModal();search.focus();
    renderSaved();
    notice("Favorites and searches last until this page reloads.");
  }
  window.SkandiAssetStudio=Object.freeze({open,readPlan,writePlan,tagList,inspect,suggest,review,similar,searchable,fingerprint,image,droppedImages});
})();
