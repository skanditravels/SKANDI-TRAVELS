// Inventory Control companions. All data comes from the mounted editor or the existing host bridge.
(() => {
  "use strict";
  const keyOf = r => r.entityType + ":" + r.id;
  const label = s => String(s || "").replaceAll("_"," ").toLowerCase().replace(/\b\w/g, c=>c.toUpperCase());
  const fold = s => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const unique = values => [...new Set(values.filter(Boolean))];
  const matches = (item,terms) => terms.every(t=>item.search.includes(t));
  const keyList = rows => new Map(rows.map(item=>[keyOf(item.record),item]));
  const queues = {
    All:()=>true, Pinned:(item,pins)=>pins.includes(keyOf(item.record)),
    Mine:item=>item.mine, Unassigned:item=>!item.owner,
    Drafts:({record:r})=>r.status==="DRAFT", Review:({record:r})=>r.status==="REVIEW",
    Published:({record:r})=>r.status==="PUBLISHED", Blockers:item=>item.blocker,
    Findings:item=>item.findings.length>0, "Supplier linked":({record:r})=>!!r.supplierEntityId
  };
  function indexRows(rows,aircraft=[],groups=[]){
    const indexed=keyList(rows);
    for(const a of aircraft){
      const record={...a,entityType:"AIRCRAFT",code:a.aircraftCode,name:a.aircraftName||a.variant||a.aircraftCode};
      if(record.id&&!indexed.has(keyOf(record)))indexed.set(keyOf(record),{record,findings:[],lineage:[a.airlineCode],owner:a.contentOwner||"",rank:4});
    }
    const extra=new Map();
    for(const group of groups)for(const row of group.rows){
      const key=(group.type||row.type)+":"+row.id;
      if(!extra.has(key))extra.set(key,[]);
      extra.get(key).push({...row,type:group.type||row.type,section:row.section||group.section,title:group.title});
    }
    return [...indexed.values()].map(item=>{
      const r=item.record;
      const findings=[...item.findings];
      for(const row of extra.get(keyOf(r))||[]){
        if(!findings.some(f=>f.issue===row.issue&&f.fieldPath===row.fieldPath&&f.datedId===row.datedId&&(row.issue||f.title===row.title)))findings.push(row);
      }
      const search=fold([r.entityType,label(r.entityType),r.name,r.code,r.id,r.publicId,r.source,r.sourceReference,
        r.status,item.owner,...item.lineage,...(r.searchKeywords||[]),...findings.map(f=>f.issue||f.title)].join(" "));
      return {...item,search,findings,rank:findings.length?Math.min(1,item.rank):item.rank};
    }).sort((a,b)=>a.rank-b.rank);
  }
  function queryRows(rows,{q="",type="",owner="",queue="All",pins=[],sort="Priority"}){
    const terms=fold(q).trim().split(/\s+/);
    const result=rows.filter(item=>(!type||item.record.entityType===type)&&(!owner||item.owner===owner)&&queues[queue](item,pins)&&matches(item,terms));
    if(sort==="Name")result.sort((a,b)=>String(a.record.name||"").localeCompare(b.record.name||""));
    if(sort==="Updated")result.sort((a,b)=>String(b.record.updatedAt||"").localeCompare(a.record.updatedAt||""));
    return result;
  }
  function groupKey({record,owner},dimension){
    return (dimension==="owner"?owner:dimension==="source"?record.source:record.entityType)||"";
  }
  function reportRows(rows,dimension){
    const groups=new Map();
    for(const item of rows){
      const key=groupKey(item,dimension);
      if(!groups.has(key))groups.set(key,{key,count:0,published:0,review:0,blockers:0,unassigned:0});
      const totals=groups.get(key);
      totals.count++;totals.published+=Number(queues.Published(item));totals.review+=Number(queues.Review(item));
      totals.blockers+=Number(!!item.blocker);totals.unassigned+=Number(!item.owner);
    }
    return [...groups.values()].sort((a,b)=>b.blockers-a.blockers||b.count-a.count||a.key.localeCompare(b.key));
  }
  function sessionTab(old,key,close=false){
    const tabs=close?old.tabs.filter(k=>k!==key):unique([...old.tabs,key]);
    const recent=close?old.recent:unique([key,...old.recent]).slice(0,10);
    return {...old,tabs,recent,active:close?(old.active===key?tabs.at(-1)||"":old.active):key,report:false};
  }
  // Only show values for editorial fields. Never stringify provider payloads or private notes.
  function changeList(before,after){
    const rows=[], allowed=["name","code","status","active","searchable","customerVisible","staffVisible","alteaVisible"];
    const show=v=>v===undefined||v===null||v===""?"—":String(v);
    for(const k of allowed)if(before.record?.[k]!==after.record?.[k])rows.push([label(k),show(before.record?.[k]),show(after.record?.[k])]);
    for(const k of ["media","relations","localizedContent"]){
      const a=before[k]||[],b=after[k]||[];
      if(JSON.stringify(a)!==JSON.stringify(b))rows.push([label(k),a.length,b.length+(a.length===b.length?" · revised":"")]);
    }
    return rows;
  }

  const isDate = s => typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const shiftDate = (s,count) => new Date(Date.parse(s)+count*86400000).toISOString().slice(0,10);
  function monthGrid(month){
    const first=month+"-01";
    if(!isDate(first))return [];
    const start=shiftDate(first,-((new Date(first).getUTCDay()+6)%7));
    return Array.from({length:42},(_,n)=>shiftDate(start,n));
  }
  function availability(r){
    if(r.payload?.hotelAllotmentPlanning)return "Planning";
    if(r.blackout||r.stopSale||["STOP_SALE","BLACKOUT"].includes(r.status))return "Stopped";
    if(!["OPEN","AVAILABLE"].includes(r.status))return "Closed";
    if(![r.available,r.capacityTotal,r.sold,r.held].every(v=>Number.isSafeInteger(v)&&v>=0))return "Check stock";
    if(r.capacityTotal<r.sold+r.held)return "Check allocations";
    return r.available>0?"Open":"Full";
  }
  function simulate(row,master,percent,delta){
    if(!master?.id||row.entityId!==master.id)return {reason:"Wrong product"};
    if(master.active===false||master.status==="ARCHIVED")return {reason:"Inactive product"};
    if(!["SKANDI","MANUAL","INVENTORY_CONTROL","ALTEA"].includes(master.source)||["CAR_RENTAL","FLIGHT","HOTEL"].includes(master.entityType)||row.supplierReference)return {reason:"Review with supplier or specialist"};
    if(availability(row)!=="Open")return {reason:availability(row)};
    if(!row.id||!row.updatedAt)return {reason:"Refresh required"};
    if(!Number.isFinite(percent)||percent<=-100||percent>1000||!Number.isSafeInteger(delta))return {reason:"Check adjustment"};
    const capacity=row.capacityTotal+delta;
    if(!Number.isSafeInteger(capacity)||capacity<row.held+row.sold)return {reason:"Below held and sold or outside range"};
    const priced=Number.isFinite(row.publicPrice)&&row.publicPrice>0&&/^[A-Z]{3}$/.test(row.currency||"")&&!!row.priceBasis;
    if(!priced&&percent!==0)return {reason:"No comparable public price"};
    const digits=priced?new Intl.NumberFormat("en-US",{style:"currency",currency:row.currency}).resolvedOptions().maximumFractionDigits:0;
    const price=!priced?null:percent===0?row.publicPrice:Number((row.publicPrice*(1+percent/100)).toFixed(digits));
    if(priced&&(!Number.isFinite(price)||price<=0))return {reason:"Check price"};
    const margin=price&&Number.isFinite(row.supplierCost)&&row.supplierCost>0?100*(price-row.supplierCost)/price:null;
    return {capacity,price,margin};
  }
  function itinerary(rows,records,details,multiple){
    const targets=new Map(records.map(r=>[keyOf(r),r]));
    return rows.flatMap((r,index)=>{
      if(r.active===false||!multiple("PACKAGE",r.relationType))return [];
      const plan=r.payload?.packagePlanning||{},day=plan.serviceDay;
      const target=targets.get(r.relationType+":"+(r.targetEntityId||r.targetRecordId));
      const date=isDate(details.startDate)&&Number.isInteger(day)&&day>0&&day<=3650?shiftDate(details.startDate,day-1):"";
      const issues=[];
      if(!target)issues.push("Check link");
      else if(target.active===false||target.status!=="PUBLISHED")issues.push("Review product status");
      if(!["INCLUDED","OPTIONAL"].includes(plan.role))issues.push("Choose role");
      if(!date)issues.push("Set start date and service day");
      if(date&&isDate(details.endDate)&&date>details.endDate)issues.push("Outside package dates");
      if(!Number.isSafeInteger(plan.quantity)||plan.quantity<1||plan.quantity>100000)issues.push("Check quantity");
      return [{index,target,plan,date,issues,order:r.sequenceNo??100}];
    }).sort((a,b)=>a.order-b.order||a.index-b.index);
  }
  function reorder(rows,indices,from,to){
    if(from===to||![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<indices.length))return rows;
    const order=indices.slice(),[moved]=order.splice(from,1);
    order.splice(to,0,moved);
    const next=rows.slice();
    order.forEach((index,n)=>{next[index]={...rows[index],sequenceNo:(n+1)*10}});
    return next;
  }


  function validReview(action,data,revision){
    if(data?.ok!==true||!revision||data.revision!==revision)return false;
    if(action==="sales")return Array.isArray(data.issues);
    if(action!=="translation"||!Array.isArray(data.fields))return false;
    return data.fields.every(f=>{
      const value=data.proposed?.[f.field];
      return typeof f.source==="string"?typeof value==="string"&&!!value.trim():
        Array.isArray(f.source)&&Array.isArray(value)&&value.length===f.source.length;
    });
  }

  function create({React,html,request,inventoryDeskRows,SELLABLE,recordCapabilities,
    InventoryDraftPreview,SupplierComparisonTable,openInventoryIssue,multipleInventoryRelations,PackagePlanningFields,inventoryIssueGroups,employeeErrorMessage,supplierReviewValue}){
    const {useEffect,useMemo,useState,useRef}=React;
    const button=(title,action,props={})=>html`<button type="button" className="btn small" onClick=${action} ...${props}>${title}</button>`;
    function Changes({before,after}){
      const list=changeList(before,after);
      return list.length?html`<div className="iw-diff">${list.map(([field,was,now])=>html`<div key=${field}><strong>${field}</strong> <del>${was}</del> → <ins>${now}</ins></div>`)}</div>`:null;
    }
    function Reports({items,dimension,onDimension,go,checked}){
      const groups=reportRows(items,dimension);
      function download(){
        const lines=[["Group","Records","Published","Review","Unassigned","With blockers"],...groups.map(g=>[g.key||"Unknown",g.count,g.published,g.review,g.unassigned,checked?g.blockers:"Unchecked"])];
        const cell=v=>'"'+String(v).replace(/^\s*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"';
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([lines.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
        a.download="inventory-summary.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      }
      return html`<section className="iw-panel">
        <div className="iw-row"><h3>Inventory report</h3>
          <select className="select" value=${dimension} aria-label="Group by" onChange=${e=>onDimension(e.target.value)}>
            <option value="type">Product type</option><option value="owner">Content owner</option><option value="source">Source</option>
          </select>${button("Export summary",download,{disabled:!groups.length})}
        </div>
        <p className="sub">Current results · select a group to review its records. Blockers count distinct records from the latest QA check.</p>
        <div className="tablewrap"><table className="table"><thead><tr><th>Group</th><th>Records</th><th>Published</th><th>Review</th><th>Unassigned</th><th>With blockers</th></tr></thead>
        <tbody>${groups.map(g=>html`<tr key=${g.key}><td>${button(g.key||"Unknown",()=>go(g.key))}</td><td>${g.count}</td><td>${g.published}</td><td>${g.review}</td><td>${g.unassigned}</td><td>${checked?g.blockers:"Unchecked"}</td></tr>`)}</tbody></table></div>
        ${!groups.length?html`<p>No matching records.</p>`:null}
      </section>`;
    }

    function Review({item,workflow,boot,pinned,pin}){
      const r=item.record,type=r.entityType,id=r.id,air=type==="AIRCRAFT",hotel=type==="HOTEL";
      const [result,setResult]=useState(null),[loading,setLoading]=useState(""),[error,setError]=useState("");
      const [language,setLanguage]=useState("");
      const pending=useRef(false);
      const open=section=>workflow.openRecord({id,type,section});
      const caps=recordCapabilities(r,boot.categoryCapabilities);
      const languages=(boot.languages||[]).filter(l=>["SV","NO","DA","FI"].includes(l));
      const available=type!=="AIRCRAFT"&&r.active!==false&&r.status!=="ARCHIVED";
      const supplier=available&&r.source==="DUFFEL"&&r.sourceReference&&["HOTEL","AIRLINE","AIRPORT","CITY","DESTINATION"].includes(type);
      async function inspect(action){
        if(pending.current)return;
        pending.current=true;setLoading(action);setError("");setResult(null);
        const input={id,entityType:type};
        try{
          const fail=()=>{throw Error("Review could not be verified. Refresh the record and try again.")};
          if(action==="supplier"){
            const data=await request("INVENTORY_PROVIDER_PREVIEW_REFRESH",input);
            if(data?.ok!==true||!/^[a-f0-9]{64}$/.test(data.revision)||!Array.isArray(data.changes))return fail();
            setResult({action,data});
          }else{
            const bundle=await request("INVENTORY_V9_GET_RECORD",input);
            if(bundle?.record?.id!==id||bundle.record.entityType!==type||!bundle.bundleRevision)return fail();
            if(action==="preview")setResult({action,bundle});
            else{
              const data=action==="sales"?await request("INVENTORY_V9_REVIEW_SALES",{...input,bundleRevision:bundle.bundleRevision}):
                await request("INVENTORY_V9_TRANSLATE_BATCH_PREVIEW",{...input,language});
              if(!validReview(action,data,bundle.bundleRevision))return fail();
              setResult({action,data,language});
            }
          }
        }catch(e){setError(employeeErrorMessage(e.message,"Review failed. Refresh and try again."))}
        finally{pending.current=false;setLoading("")}
      }
      const data=result?.data, review=(name,action)=>button(name,()=>inspect(action),{disabled:!!loading,"aria-pressed":result?.action===action});
      const specialist={
        HOTEL:[["ROOMS","Rooms & rates"],["CHANNELS","Distribution"],["CMS","Content & media"],["AUDIT","Publishing"]],
        AIRLINE:[["fids","FIDS"],["relations","Fleet & links"]],AIRPORT:[["details","Airport details"],["relations","Airlines & links"]],
        PACKAGE:[["relations","Build itinerary"]],ANCILLARY:[["relations","Product eligibility"]],
        TRANSFER:[["details","Service & pickups"],["relations","Vehicles & links"]],
        GUIDED_TOUR:[["details","Tour details"]],ACTIVITY:[["details","Activity details"]],PARTNER_TICKET:[["details","Ticket details"]],
        SUPPLIER:[["details","Supplier details"]],CAR_RENTAL:[["details","Rental details"]]
      };
      const actions=air?[["cabins","Cabins"],["walkaround","Walkthrough"]]:hotel?specialist.HOTEL:[...(specialist[type]||[["details","Details"],["relations","Linked records"]]),
        ...(caps.content?[["content","Content"]]:[]),["media","Media"],["publishing","Publishing"]];
      return html`<section className="iw-panel iw-review">
        <div className="iw-row"><span className="iw-overline">${label(type)} · ${r.code||r.publicId||"Record"}</span>
          ${button(pinned?"Unpin":"Pin",pin,{"aria-pressed":pinned})}</div>
        <h2>${r.name||r.code}</h2><p className="sub">${item.lineage.filter(Boolean).join(" / ")}${item.lineage.length?" · ":""}${item.owner||"Unassigned"} · ${r.source||"Source unknown"}</p>
        <dl className="iw-facts">
          <div><dt>Record</dt><dd>${r.status||"Unknown"}</dd></div>
          <div><dt>Customer visibility</dt><dd>${r.customerVisible==null?"Unknown":r.customerVisible?"Enabled":"Off"}</dd></div>
          <div><dt>Search</dt><dd>${r.searchable==null?"Unknown":r.searchable?"Enabled":"Off"}</dd></div>
          <div><dt>Quality</dt><dd>${!workflow.report?"Unchecked":item.blocker?"Blocked":item.findings.length+" findings"}</dd></div>
        </dl>
        <div className="iw-row">${button(air?"Aircraft & cabin studio":"Open editor",()=>open(),{className:"btn primary"})}
          ${!air?button(item.owner?"Reassign":"Assign owner",()=>workflow.openRecord({id,type,fieldPath:"publication.owner"})):null}
          ${actions.map(([section,title])=>button(title,()=>open(section),{key:section}))}
          ${SELLABLE.has(type)?button("Dates & capacity",()=>open("dated")):null}
        </div>
        ${item.findings.map((f,n)=>html`<button type="button" className="iw-issue" key=${n}
          onClick=${()=>openInventoryIssue({title:f.title},f,workflow.openRecord)}>${f.issue||f.title} →</button>`)}
        ${air?html`<p>${r.totalSeats??"Unknown"} seats · ${r.seatmapImageUrl?"Seat map attached":"Review seat map"}</p>`:null}
        <div className="iw-row">
          ${!air&&caps.content?review("Distribution preview","preview"):null}
          ${available&&caps.salesReview&&boot.inventorySalesReview&&SELLABLE.has(type)?review("Check sales readiness","sales"):null}
          ${supplier?review("Compare supplier","supplier"):null}
        </div>
        ${available&&caps.content&&boot.bulkTranslationReview&&languages.length?html`<div className="iw-row">
          <select aria-label="Translation language" className="select" value=${language} disabled=${!!loading} onChange=${e=>{setLanguage(e.target.value);setResult(null);setError("")}}>
            <option value="">Target language</option>${languages.map(l=>html`<option key=${l}>${l}</option>`)}
          </select>${button("Suggest translation",()=>inspect("translation"),{disabled:!!loading||!language})}</div>`:null}
        ${loading?html`<p role="status">Preparing review…</p>`:null}
        ${error?html`<p className="notice bad" role="alert">${error}</p>`:null}
        ${result?html`<div className="iw-result"><div className="iw-row"><b>Saved record · review only</b>${button("Close review",()=>setResult(null))}</div>
          ${result.action==="preview"?html`<${InventoryDraftPreview} draft=${result.bundle} languages=${boot.languages}
             hotelRenderer=${hotel&&boot.hotelRendererPreview===true} travelInfoRenderer=${boot.travelInfoRendererPreview===true}/>`:null}
          ${result.action==="sales"?html`<p>${!data.managed?"Specialist review required":data.released?"Sales released":"Sales not released"} · ${data.ready?"Ready for review":"Readiness not confirmed"}</p>
          <p>${data.openDepartures??"Unknown"} open departures. Availability requires a fresh check.</p>
          ${data.issues.map((f,i)=>html`<div key=${i} className="notice warn">${f.issue}</div>`)}`:null}
          ${result.action==="supplier"?html`<p>${data.changes.length} snapshot changes · ${(data.filledFields||[]).length} proposed additions</p>
          ${data.changes.map((f,i)=>html`<div key=${i}><strong>${f.field}</strong> ${supplierReviewValue(f.before)} → ${supplierReviewValue(f.after)}</div>`)}
          <${SupplierComparisonTable} rows=${data.comparison}/><p className="sub">Review and apply approved updates in Supplier & Distribution.</p>
          ${boot.session?.profile?.id?button("Review in Supplier & Distribution",()=>workflow.handoff(r,result)):null}`:null}
          ${result.action==="translation"?html`<p>AI suggestions for ${result.language} · ${data.fields.length} eligible fields. Review before saving in Publishing & QA.</p>
          ${data.fields.map(f=>html`<section key=${f.field}><b>${label(f.field)}</b><p>${supplierReviewValue(f.source)}</p><p>${supplierReviewValue(f.before)} → ${supplierReviewValue(data.proposed[f.field])}</p></section>`)}
          ${data.fields.length&&boot.session?.profile?.id?button("Review in Publishing & QA",()=>workflow.handoff(r,result)):button("Publishing & QA",workflow.openQuality)}`:null}
        </div>`:null}
      </section>`;
    }


    function Desk({boot,workflow,memory,children}){
      const [state,setState]=useState(()=>memory.current||{q:"",type:"",queue:"All",sort:"Priority",tabs:[],recent:[],active:"",pins:[],dimension:"type",limit:35});
      const {q,type,owner="",queue,sort,pins,dimension,tabs,recent,active,limit,report,group}=state;
      const search=useRef(null),reviewRef=useRef(null);
      const autoRun=useRef(!!memory.current?.autoCheck);
      useEffect(()=>{
        if(autoRun.current){autoRun.current=false;workflow.run()}
      },[]);
      useEffect(()=>{memory.current=state},[memory,state]);
      const update=patch=>setState(s=>({...s,...patch}));
      const filter=patch=>update({limit:35,group:null,...patch});
      const check=!!workflow.report;
      const rows=useMemo(()=>indexRows(inventoryDeskRows(boot,workflow.report),boot.aircraft,inventoryIssueGroups(workflow.report?.issues)),[boot,workflow.report]);
      const all=useMemo(()=>keyList(rows),[rows]);
      const visible=useMemo(()=>{
        const subset=queryRows(rows,{q,type,owner,queue,pins,sort});
        if(!group)return subset;
        return subset.filter(item=>groupKey(item,group.dimension)===group.key);
      },[rows,q,type,owner,queue,pins,sort,group]);
      const types=useMemo(()=>unique(rows.map(r=>r.record.entityType)).sort(),[rows]);
      const owners=useMemo(()=>unique([...rows.map(r=>r.owner),owner].filter(Boolean)).sort(),[rows,owner]);
      const item=all.get(active);
      const currentIndex=visible.indexOf(item);
      const nextFinding=visible.find((r,n)=>n>currentIndex&&r.findings.length)||
        visible.find(r=>r!==item&&r.findings.length);
      function select(key){
        setState(s=>sessionTab(s,key));
        if(window.innerWidth<1050)requestAnimationFrame(()=>reviewRef.current?.scrollIntoView({block:"start"}));
      }
      useEffect(()=>{
        const shortcut=e=>{
          if(e.defaultPrevented||document.querySelector("dialog[open]"))return;
          if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
            e.preventDefault();
            const focus=()=>{search.current?.focus();search.current?.select()};
            if(search.current)focus();
            else{update({classic:false,report:false});requestAnimationFrame(focus)}
          }
        };
        window.addEventListener("keydown",shortcut);return()=>window.removeEventListener("keydown",shortcut);
      },[]);
      return html`<div className="iw">
        <div className="iw-row iw-modes">
          ${button("Explorer",()=>update({classic:false,report:false}),{"aria-pressed":!state.classic&&!report})}
          ${button("Reports",()=>update({classic:false,report:true}),{"aria-pressed":!state.classic&&!!report})}
          ${button("Directory & checks",()=>update({classic:true}),{"aria-pressed":!!state.classic})}
          <span className="iw-space"></span>
          <label className="iw-check"><input type="checkbox" checked=${!!state.autoCheck} onChange=${e=>update({autoCheck:e.target.checked})}/> Recheck QA on return</label>
          ${button(workflow.loading?"Checking…":check?"Recheck quality":"Run quality checks",workflow.run,{disabled:workflow.loading})}
          ${button("Publishing & QA",workflow.openQuality)}
        </div>
        ${workflow.error?html`<div role="alert" className="notice bad">${workflow.error} ${check?"Showing the previous results.":""}</div>`:null}
        ${state.classic?children:html`<section className="iw-panel iw-tools">
          <div className="iw-filters">
            <input type="search" ref=${search} className="input" placeholder="Search records, aircraft, codes, owners…   ⌘ / Ctrl K" aria-label="Search all inventory"
              value=${q} onChange=${e=>filter({q:e.target.value})}
              onKeyDown=${e=>{if(e.key==="Enter"&&visible.length)select(keyOf(visible[0].record))}}/>
            <select className="select" value=${type} aria-label="Product type" onChange=${e=>filter({type:e.target.value})}>
              <option value="">All types</option>${types.map(t=>html`<option value=${t} key=${t}>${label(t)}</option>`)}
            </select>
            <select className="select" value=${owner} aria-label="Record owner" onChange=${e=>filter({owner:e.target.value,queue:["Mine","Unassigned"].includes(queue)?"All":queue})}>
              <option value="">All owners</option>${owners.map(name=>html`<option key=${name} value=${name}>${name}</option>`)}
            </select>
            <select className="select" value=${sort} aria-label="Sort results" onChange=${e=>update({sort:e.target.value})}>
              ${["Priority","Name","Updated"].map(s=>html`<option key=${s}>${s}</option>`)}
            </select>
            ${button("Reset",()=>filter({q:"",queue:"All",type:"",owner:"",sort:"Priority"}))}
          </div>
          <div className="iw-row iw-queues">${Object.keys(queues).map(k=>button(k,()=>filter({queue:k,owner:["Mine","Unassigned"].includes(k)?"":owner}),
            {key:k,"aria-pressed":k===queue,disabled:!check&&["Findings","Blockers"].includes(k)}))}
            ${group?button((group.key||"Unknown")+" ×",()=>filter({})):null}
          </div>
        </section>
        ${report?html`<${Reports} items=${visible} dimension=${dimension} checked=${check} onDimension=${dimension=>update({dimension})}
          go=${key=>update({report:false,group:{dimension,key},limit:35})}/>`:html`
        <div className="iw-tabs" aria-label="Open records">
          ${tabs.map(k=>html`<div key=${k}>${button(all.get(k)?.record.name||"Unavailable",()=>select(k),{"aria-pressed":k===active})}
            ${button("×",()=>setState(s=>sessionTab(s,k,true)),{"aria-label":"Close "+(all.get(k)?.record.name||"record")})}</div>`)}
        </div>
        <div className="iw-layout">
          <section className="iw-panel iw-directory">
            <div className="iw-row"><b aria-live="polite">${visible.length} records</b>
              ${recent.length?html`<select className="select" aria-label="Recently opened" value="" onChange=${e=>{if(e.target.value)select(e.target.value)}}>
                <option value="">Recent</option>${recent.filter(k=>all.has(k)).map(k=>html`<option key=${k} value=${k}>${all.get(k).record.name}</option>`)}
              </select>`:null}
            </div>
            ${nextFinding?button("Next with findings →",()=>select(keyOf(nextFinding.record)),{disabled:workflow.loading}):null}
            <div className="iw-list">${visible.slice(0,limit).map(({record:r,blocker,findings,owner:assignee})=>{
              const k=keyOf(r);
              return html`<button type="button" key=${k} className="iw-entry" aria-pressed=${active===k} onClick=${()=>select(k)}>
                <strong>${pins.includes(k)?"★ ":""}${r.name||r.code||label(r.entityType)}</strong>
                <span>${[label(r.entityType),r.code,r.status,assignee||"Unassigned"].filter(Boolean).join(" · ")}</span>
                ${findings.length?html`<small>${blocker?"Blocked · ":""}${findings.length} ${findings.length===1?"finding":"findings"}</small>`:null}
              </button>`;
            })}${visible.length>limit?button("Load more",()=>update({limit:limit+35})):null}
            ${!visible.length?html`<p>No matches. Reset filters or refresh inventory.</p>`:null}</div>
          </section>
          <div ref=${reviewRef} className="iw-review-slot">
            ${item?html`<${Review} key=${active+":"+item.record.updatedAt} item=${item} workflow=${workflow} boot=${boot}
                pinned=${pins.includes(active)} pin=${()=>update({pins:pins.includes(active)?pins.filter(k=>k!==active):[...pins,active]})}/>`:
            html`<section className="iw-panel"><span className="iw-overline">Work queue</span><h2>${active?"Record no longer available":"Inventory at a glance"}</h2>
              <p>Select a result to review it here. Your tabs and pins stay in this session.</p>
              <div className="iw-stats">${["Drafts","Review","Unassigned","Blockers"].map(k=>html`<button type="button" key=${k}
                disabled=${k==="Blockers"&&!check} onClick=${()=>filter({q:"",type:"",queue:k})}>
                <strong>${k==="Blockers"&&!check?"—":rows.filter(queues[k]).length}</strong>${k}</button>`)}</div>
              <p className="sub">Totals cover all loaded inventory. Run quality checks to identify blockers.</p>
            </section>`}
          </div>
        </div>`}`}
      </div>`;
    }


    function Calendar({master,rows,synced,onEdit}){
      const dated=useMemo(()=>rows.filter(r=>r.entityId===master.id&&isDate(r.serviceDate)),[master.id,rows]);
      const [selected,setSelected]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState("");
      const [pct,setPct]=useState("0"),[delta,setDelta]=useState("0"),[variant,setVariant]=useState("");
      const today=new Date().toISOString().slice(0,10);
      const month=selected||(dated.find(r=>r.serviceDate>=today)?.serviceDate||dated.at(-1)?.serviceDate||today).slice(0,7);
      const byDay=new Map();
      const filtered=dated.filter(r=>!variant||variant===r.variantCode);
      for(const r of filtered){
        const group=byDay.get(r.serviceDate)||[];
        group.push(r);byDay.set(r.serviceDate,group);
      }
      function move(step){
        const dt=new Date(month+"-01");dt.setUTCMonth(dt.getUTCMonth()+step);setSelected(dt.toISOString().slice(0,7));
      }
      const range=filtered.filter(r=>r.serviceDate>=start&&r.serviceDate<=end&&start&&end);
      function pick(day){
        if(!start||start!==end||start>day){setStart(day);setEnd(day)}
        else setEnd(day);
      }
      return html`<details className="iw iw-panel iw-calendar" open>
        <summary>Availability calendar · ${master.name}</summary>
        <p className="sub">All loaded dates for this product. Select a day, then an end date. Counts show open departures over total rows, across variants.</p>
        <div className="iw-row">
          ${button("‹",()=>move(-1),{"aria-label":"Previous month"})}
          <strong>${new Date(month+"-01").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})}</strong>
          ${button("›",()=>move(1),{"aria-label":"Next month"})}
          ${button("Today",()=>{setSelected(today.slice(0,7));setStart(today);setEnd(today)})}
          <select className="select" aria-label="Calendar variant" value=${variant} onChange=${e=>setVariant(e.target.value)}>
          <option value="">All variants</option>${unique(dated.map(r=>r.variantCode)).map(v=>html`<option key=${v}>${v}</option>`)}</select>
        </div>
        <div className="iw-month">${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=>html`<b key=${d}>${d}</b>`)}
        ${monthGrid(month).map(d=>{
          const rows=byDay.get(d)||[],open=rows.filter(r=>availability(r)==="Open").length;
          return html`<button type="button" key=${d} aria-label=${d+" · "+open+" open of "+rows.length}
            aria-pressed=${d>=start&&d<=end} className=${!d.startsWith(month)?"iw-out":rows.length?open?"iw-open":"iw-closed":""}
            onClick=${()=>pick(d)}>${Number(d.slice(-2))}<small>${rows.length?open+"/"+rows.length:"—"}</small></button>`;
        })}</div>
        <div className="iw-row">
          <label>First day<input className="input" type="date" value=${start} onChange=${e=>setStart(e.target.value)}/></label>
          <label>Last day<input className="input" type="date" value=${end} onChange=${e=>setEnd(e.target.value)}/></label>
          <label>Public price ± %<input className="input" type="number" step="0.01" value=${pct} onChange=${e=>setPct(e.target.value)}/></label>
          <label>Capacity ± units<input className="input" type="number" step="1" value=${delta} onChange=${e=>setDelta(e.target.value)}/></label>
        </div>
        <p role="status">${!synced?"Waiting for a verified refresh.":start&&end&&start>end?"Check date order.":range.length+" rows selected."} Preview only. Open one proposal to review before saving. Margins use recorded supplier cost and exclude fees.</p>
        ${range.length?html`<div className="tablewrap iw-ranges"><table className="table"><thead><tr><th>Service</th><th>Held / sold</th><th>Capacity</th><th>Public price</th><th>Margin</th><th>Review</th></tr></thead>
          <tbody>${range.map(r=>{
            const s=simulate(r,master,pct.trim()?Number(pct):NaN,delta.trim()?Number(delta):NaN);
            return html`<tr key=${r.id}><td>${[r.serviceDate,r.startTime,r.variantName||r.variantCode].filter(Boolean).join(" · ")}</td>
            <td>${r.held} / ${r.sold}</td><td>${r.capacityTotal}${s.capacity!=null?" → "+s.capacity:""}</td>
            <td>${s.price==null?"—":r.publicPrice+" → "+s.price+" "+r.currency+" · "+r.priceBasis}</td>
            <td>${s.margin==null?"—":s.margin.toFixed(1)+"%"}</td>
            <td>${s.reason||(r.serviceDate<today?"Past date":button("Review proposal",()=>onEdit({...r,capacityTotal:s.capacity,publicPrice:s.price??r.publicPrice}),{disabled:!synced}))}</td></tr>`;
          })}</tbody></table></div>`:null}
      </details>`;
    }

    function PackageBoard({rows,records,details,change,move}){
      const plan=itinerary(rows,records,details,multipleInventoryRelations);
      const [review,setReview]=useState(null),[running,setRunning]=useState(false);
      const drag=useRef(null),lock=useRef(false),mounted=useRef(true);
      useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
      const signature=JSON.stringify(plan.map(p=>[p.target?.id,p.date,p.plan,p.issues,p.order]));
      async function verify(){
        if(lock.current)return;
        lock.current=true;setRunning(true);setReview(null);
        const results=new Map();
        try{
          for(const p of plan){
            if(!mounted.current)break;
            if(p.issues.length||results.has(p.target.id))continue;
            const t=p.target;
            if(["FLIGHT","HOTEL","CAR_RENTAL"].includes(t.entityType)||["TIQETS","DUFFEL"].includes(t.source)){
              results.set(t.id,"Supplier or specialist quote required");continue;
            }
            try{
              const res=await request("INVENTORY_V9_GET_DATED",{entityId:t.id});
              if(res?.ok!==true||!Array.isArray(res.inventory)||res.inventory.length>=1200||res.inventory.some(r=>r.entityId!==t.id))throw Error();
              results.set(t.id,res.inventory);
            }catch{results.set(t.id,"Check failed · retry")}
          }
          if(mounted.current)setReview({signature,results,at:new Date().toLocaleTimeString()});
        }finally{lock.current=false;if(mounted.current)setRunning(false)}
      }
      function status(p){
        if(p.issues.length)return p.issues.join(" · ");
        if(!review||review.signature!==signature)return "Dates not checked";
        const rows=review.results.get(p.target.id);
        if(!Array.isArray(rows))return rows||"Check required";
        const same=rows.filter(r=>r.serviceDate===p.date);
        if(!same.length)return "No dated inventory · verify separately";
        return same.some(r=>availability(r)==="Open"&&r.available>=p.plan.quantity)?"Candidate departure · verify variant and price":"No single open departure covers quantity";
      }
      if(!plan.length)return html`<div className="notice">Add a component link below to start building the itinerary.</div>`;
      return html`<section className="iw iw-panel">
        <div className="iw-row"><h3>Package itinerary</h3>${button(running?"Checking…":"Check component dates",verify,{disabled:running||plan.every(p=>p.issues.length)})}
          ${review?.signature===signature?html`<small>Checked at ${review.at}</small>`:null}</div>
        <p>Drag to change sequence or use the arrows. Service days stay fixed. Date checks use saved inventory and do not reserve or price a package.</p>
        ${plan.map((p,n)=>html`<div key=${p.index} className="iw-leg" draggable=${!running}
          onDragStart=${e=>{drag.current=n;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(n))}}
          onDragEnd=${()=>{drag.current=null}} onDragOver=${e=>e.preventDefault()}
          onDrop=${e=>{e.preventDefault();if(drag.current!=null&&!running)move(plan,drag.current,n);drag.current=null}}>
          <div className="iw-row"><b>${n+1}. ${p.target?.name||label(rows[p.index].relationType)}</b><span>${p.date||"Unscheduled"}</span>
            ${button("↑",()=>move(plan,n,n-1),{disabled:running||n===0,"aria-label":"Move component "+(n+1)+" up"})}
            ${button("↓",()=>move(plan,n,n+1),{disabled:running||n===plan.length-1,"aria-label":"Move component "+(n+1)+" down"})}
          </div>
          <${PackagePlanningFields} type="PACKAGE" row=${rows[p.index]} change=${patch=>change(p.index,patch)}/>
          <div className="sub" role="status">${status(p)}</div>
        </div>`)}
      </section>`;
    }
    return {Desk,Changes,Calendar,PackageBoard};
  }
  window.SkandiInventoryWorkspace=Object.freeze({create,queryRows,indexRows,reportRows,sessionTab,changeList,
    monthGrid,availability,simulate,itinerary,reorder,validReview});
})();
