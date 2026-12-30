// Session-only proposals. The source roster and bus services change only on an acknowledged publish.
STATE.planner = (() => {
  const DAY=86400000, HOUR=3600000, text=escapeHtml;
  const one=id=>document.getElementById(id), dialog=one('opsPlanDialog');
  const days=(value,n=0)=>new Date(Date.parse(value)+n*DAY).toISOString().slice(0,10);
  const today=()=>new Date().toISOString().slice(0,10);
  const at=t=>new Date(t).toISOString().slice(11,16);
  const weekDate=t=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const interval=r=>[Date.parse(r.startAt),Date.parse(r.endAt)];
  const intersects=(row,a,b)=>Date.parse(row.startAt)<b && Date.parse(row.endAt)>a;
  const conflict=(a,b)=>intersects(a,...interval(b));
  const times=r=>at(r.startAt)+'–'+at(r.endAt)+(days(r.startAt)!==days(r.endAt)?' +'+Math.round((Date.parse(days(r.endAt))-Date.parse(days(r.startAt)))/DAY):'');
  const short=t=>weekDate(t)+' · '+at(t);
  const key=d=>[d.source,d.id,d.employeeId].join('/');
  const hours=(rows,a,b)=>Math.round(rows.reduce((h,r)=>h+(r.type==='rest'||r.type==='vacation'?0:Math.max(0,Math.min(Date.parse(r.endAt),b)-Math.max(Date.parse(r.startAt),a))),0)/HOUR*10)/10;
  const same=(a,b)=>String(a||'').toUpperCase()===String(b||'').toUpperCase();
  const options=(list,value,empty='')=>(empty?`<option value="">${text(empty)}</option>`:'')+list.map(item=>{
    const [id,label]=Array.isArray(item)?item:[item,item];
    return `<option value="${text(id)}"${id===value?' selected':''}>${text(label)}</option>`;
  }).join('');
  const button=(action,label,disabled=false,primary=false,id='')=>`<button type="button" class="btn${primary?' primary':''}" data-plan="${action}" data-id="${text(id)}"${disabled?' disabled':''}>${text(label)}</button>`;
  const unique=items=>[...new Set(items.filter(x=>x && x!=='—'))].sort();
  const roster={date:today(),span:7,base:'',role:'',search:'',draft:new Map(),message:''};
  const tail={date:today(),base:'',selected:'',draft:new Map(),message:''};
  let requestedShift='', snapshot=null, active='', pending=null, offline=false, refreshNeeded=false, review=null;
  const staff=()=>asArray(snapshot?.staff);
  const person=id=>staff().find(s=>s.agentId===id);
  const name=id=>id?(person(id)?.name || id):'Open time';
  const transport=()=>STATE.transport;
  const fleet=()=>asArray(transport().vehicles);
  const vehicle=id=>fleet().find(v=>v.id===id);
  const calls=()=>asArray(transport().assignments);
  const current=()=>active==='rostering'?roster:tail;
  const shift=d=>d.source==='roster_shifts';
  const duties=()=>[...asArray(snapshot?.duties).filter(d=>!shift(d)||!roster.draft.has(d.id)),...roster.draft.values()];
  const runs=()=>calls().map(s=>tail.draft.has(s.id)?{...s,vehicleId:tail.draft.get(s.id).vehicleId}:s);
  const range=()=>[Date.parse(roster.date),Date.parse(roster.date)+roster.span*DAY];
  function available(p){
    if(offline || refreshNeeded || pending || !snapshot) return false;
    if(p===roster)return snapshot.canEdit===true && snapshot.complete===true && days(snapshot.start)===roster.date;
    return transport().available===true && transport().canEdit===true && transport().assignmentCoverageComplete===true;
  }
  function editable(d){
    return d.editable && shift(d) && Date.parse(d.startAt)>Date.now() && ['sby','duty','rest','training'].includes(d.type);
  }
  function rosterProblem(d,all){
    if(!snapshot)return 'Refresh the roster.';
    if(!d.label.trim() || !Number.isFinite(Date.parse(d.startAt)) || !Number.isFinite(Date.parse(d.endAt)) ||
       Date.parse(d.startAt)>=Date.parse(d.endAt))return 'Enter a duty and a valid time range.';
    if(Date.parse(d.startAt)<=Date.now())return 'Only future duties can change.';
    if(Date.parse(d.startAt)<Date.parse(snapshot.start) || Date.parse(d.endAt)>Date.parse(snapshot.end))return 'Choose a time inside the 28-day planning window.';
    if(!d.employeeId)return '';
    const employee=person(d.employeeId);
    if(!employee)return 'Staff member unavailable.';
    if(d.role&&!same(d.role,employee.role))return 'Role does not match.';
    if(d.base&&!same(d.base,employee.base))return 'Base does not match.';
    if(asArray(snapshot.absences).some(r=>r.employeeId===d.employeeId&&conflict(d,r)))return 'Approved leave.';
    const other=all.find(r=>r.employeeId===d.employeeId && !(shift(r)&&r.id===d.id) && conflict(d,r));
    return other?'Overlaps '+other.label+' · '+short(other.startAt):'';
  }
  function rankedCrew(d,all){
    const [from,to]=range();
    return staff().map(s=>{
      const busy=all.filter(r=>r.employeeId===s.agentId && !(shift(r)&&r.id===d.id));
      return {...s,hours:hours(busy,from,to),issue:rosterProblem({...d,employeeId:s.agentId},busy)};
    }).sort((a,b)=>Number(!!a.issue)-Number(!!b.issue)||a.hours-b.hours||a.name.localeCompare(b.name));
  }
  function serviceDate(s){
    try {
      if(!s.timeZone)return '';
      const parts=new Intl.DateTimeFormat('en-CA',{timeZone:s.timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(Date.parse(s.endAt));
      return ['year','month','day'].map(k=>parts.find(x=>x.type===k).value).join('-');
    } catch(_){return '';}
  }
  function tailProblem(s,v,all){
    const currentVehicle=vehicle(calls().find(r=>r.id===s.id)?.vehicleId);
    if(!v || !currentVehicle || !v.updatedAt || !s.updatedAt)return 'Check the registered vehicle.';
    if(s.version!==2 || s.operatorType!=='OWN' || !['DRAFT','SCHEDULED','CONFIRMED'].includes(s.status))return 'Managed by the service editor.';
    const [start,end]=interval(s);
    if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||start<=Date.now())return 'Only future services can change.';
    if(s.noHostApproved)return 'Review the no-Host approval in Logistics.';
    if(!v.baseCode || !same(v.baseCode,s.baseCode||currentVehicle.baseCode))return 'Different base.';
    if(!v.serviceClass||v.serviceClass!==currentVehicle.serviceClass)return 'Different vehicle class.';
    const date=serviceDate(s);
    if(!date)return 'Verify the service time zone.';
    if(!Number.isInteger(s.passengerCount)||s.passengerCount<0||s.passengerCount>v.capacity)return 'Insufficient or unknown seats.';
    const evidence=fleetAvailability(v,date,[]);
    if(evidence.issues.length)return evidence.issues.map(i=>i.message).join(' · ');
    const busy=all.find(r=>r.id!==s.id&&r.vehicleId===v.id&&['DRAFT','SCHEDULED','CONFIRMED'].includes(r.status)&&conflict(r,s));
    return busy?'Overlaps '+busy.label+' · '+short(busy.startAt):'';
  }
  function rankedFleet(s,all){
    return fleet().map(v=>({v,issue:tailProblem(s,v,all)})).sort((a,b)=>
      Number(!!a.issue)-Number(!!b.issue)||a.v.capacity-b.v.capacity||
      Number(b.v.id===s.vehicleId)-Number(a.v.id===s.vehicleId)||a.v.registration.localeCompare(b.v.registration));
  }
  // A two-service exchange may be feasible even when neither individual move is.
  function exchange(s,v,all){
    if(!v || !s || v.id===s.vehicleId)return null;
    const displaced=all.filter(r=>r.id!==s.id&&r.vehicleId===v.id&&['DRAFT','SCHEDULED','CONFIRMED'].includes(r.status)&&conflict(r,s));
    if(displaced.length!==1)return null;
    const other=displaced[0], source=vehicle(s.vehicleId);
    const rest=all.filter(r=>r.id!==s.id&&r.id!==other.id);
    if(tailProblem(s,v,rest)||tailProblem(other,source,rest))return null;
    return {other,source};
  }
  function stageTail(s,v){
    const source=calls().find(r=>r.id===s.id);
    if(source.vehicleId===v.id)tail.draft.delete(s.id);
    else tail.draft.set(s.id,{id:s.id,revision:source.updatedAt,vehicleId:v.id,vehicleRevision:v.updatedAt});
  }
  function findProblems(p){
    const problems=new Map(), all=p===roster?duties():runs();
    for(const [id,change] of p.draft){
      const original=p===roster?asArray(snapshot?.duties).find(r=>shift(r)&&r.id===id):calls().find(r=>r.id===id);
      if((original?.updatedAt||'')!==change.revision || (p===tail && vehicle(change.vehicleId)?.updatedAt!==change.vehicleRevision))
        problems.set(id,'Source changed. Remove and replan.');
      else {
        const issue=p===roster?rosterProblem(change,all):tailProblem(original,vehicle(change.vehicleId),all);
        if(issue)problems.set(id,issue);
      }
    }
    return problems;
  }
  function toolbar(p){
    const isCrew=p===roster, disabled=!available(p);
    const bases=unique(isCrew?staff().map(s=>s.base):fleet().map(v=>v.baseCode));
    const title=isCrew?'Crew Rostering':'Tail Assignment';
    const info=isCrew?'Staff & open duties':'Buses & transfer vehicles';
    return `<div class="plan-head"><div><h1>${title}</h1><span>${info} · UTC</span></div>
      <div class="plan-actions">${isCrew?
        button('suggest','Fill open duties',disabled)+button('new','+ New duty',disabled,true):
        button('vehicle','+ Vehicle',disabled)+button('service','+ Bus service',disabled)+button('suggest','Suggest assignments',disabled,true)}
      </div></div>
      <div class="plan-filters">
        <div class="plan-date">${button('prev','‹')}<input aria-label="Planning date in UTC" type="date" data-filter="date" value="${text(p.date)}">${button('next','›')}</div>
        ${button('today','Today')}
        ${isCrew?`<select aria-label="Roster horizon" data-filter="span">${options([[7,'7 days'],[14,'14 days'],[28,'28 days']],roster.span)}</select>`:''}
        <select aria-label="Planning base" data-filter="base">${options(bases,p.base,'All bases')}</select>
        ${isCrew?`<select aria-label="Roster role" data-filter="role">${options(unique(staff().map(s=>s.role)),roster.role,'All roles')}</select>
        <input type="search" aria-label="Find staff" placeholder="Find staff or ID" data-filter="search" value="${text(roster.search)}">`:button('logistics','Fleet & dispatch ↗')}
        ${button('reload','Refresh',!!pending)}
      </div>`;
  }
  function footer(p){
    const n=p.draft.size, issues=n?findProblems(p).size:0;
    const note=p===roster?'Check qualifications, hours and rest rules before release.':'Check turnaround and route feasibility before release.';
    return `<div class="plan-footer"><div><b>${n? n+' proposed change'+(n===1?'':'s'):'No changes staged'}${issues?' · '+issues+' need review':''}</b>
       <small>${n?'Preview only · cleared on page reload. ':''}${note}</small></div>
       <div class="plan-actions">${button('discard','Discard',!n||!!pending)}${button('review',pending?.p===p?'Publishing…':'Review ('+n+')',!n||!!pending,true)}</div></div>`;
  }
  function filteredStaff(){
    return staff().filter(s=>(!roster.base||s.base===roster.base)&&(!roster.role||s.role===roster.role)&&
      (s.name+' '+s.agentId).toLowerCase().includes(roster.search.trim().toLowerCase()));
  }
  function calendar(){
    const [from,to]=range(), list=duties().filter(r=>intersects(r,from,to)).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt));
    const team=filteredStaff(), dates=Array.from({length:roster.span},(_,i)=>days(roster.date,i));
    const lanes=[{agentId:'',name:'Open time'},...team];
    const column=day=>`<div class="cal-day${day===today()?' is-today':''}">${weekDate(day)}</div>`;
    const missing=list.filter(r=>r.employeeId&&!person(r.employeeId));
    const groups=new Map();
    for(const row of list){
      if(!groups.has(row.employeeId))groups.set(row.employeeId,[]);
      groups.get(row.employeeId).push(row);
    }
    const rows=lanes.map(s=>{
      const items=groups.get(s.agentId)||[], leave=asArray(snapshot.absences).filter(x=>x.employeeId===s.agentId);
      const cells=dates.map(day=>{
        const a=Date.parse(day),b=a+DAY;
        const booked=items.filter(r=>intersects(r,a,b)), away=leave.some(r=>intersects(r,a,b));
        const blocks=booked.map(r=>{
          const draft=shift(r)&&roster.draft.has(r.id);
          const clash=s.agentId && (away||items.some(o=>o!==r&&conflict(o,r)));
          return `<button class="plan-block ${draft?'proposed':''} ${clash?'collision':''} kind-${text(r.type)}" data-plan="duty" data-id="${text(key(r))}" title="${text(r.label+' · '+times(r))}">
            <b>${clash?'! ':draft?'◆ ':''}${text(r.label)}</b><span>${Date.parse(r.startAt)<a?'↳ ':''}${times(r)}</span></button>`;
        }).join('');
        return `<div class="cal-cell${away?' away':''}">${away?'<small>Leave</small>':''}${blocks}${!blocks&&!away&&available(roster)?
          `<button type="button" class="cal-add" aria-label="Add duty for ${text(s.name)} on ${day}" data-plan="new" data-date="${day}" data-id="${text(s.agentId)}">+</button>`:''}</div>`;
      }).join('');
      return `<div class="cal-person"><b>${text(s.name)}</b><small>${text(s.agentId?[s.role,s.base,hours(items,from,to)+' h'].join(' · '):items.length+' unassigned')}</small></div>${cells}`;
    }).join('');
    return `<div class="plan-meta"><span>${team.length} staff · ${weekDate(from)} – ${weekDate(to-DAY)}</span><span>◆ Proposed &nbsp; ! Conflict &nbsp; ↳ Continues</span></div>
      ${missing.length?`<p class="plan-note">${missing.length} duties have an unresolved owner. Review staff records.</p>`:''}
      <div class="plan-scroll" tabindex="0" aria-label="Staff duty calendar"><div class="plan-calendar" style="--columns:${roster.span}">
        <div class="cal-day cal-person">Staff · hours</div>${dates.map(column).join('')}${rows}</div>
        ${!team.length?'<p class="plan-empty">No staff match this view. Check the filters and active staff profiles.</p>':''}
      </div>`;
  }
  function dayServices(all){
    const win=fleetWindow(tail.date);
    return fleetServiceIntervals(all,win).filter(s=>!tail.base || (s.baseCode||vehicle(s.vehicleId)?.baseCode)===tail.base)
      .sort((a,b)=>a.start-b.start||a.label.localeCompare(b.label));
  }
  function fleetBoard(){
    const all=runs(), daily=dayServices(all), win=fleetWindow(tail.date);
    const vehicles=fleet().filter(v=>!tail.base||tail.base===v.baseCode);
    const lanes=new Map(vehicles.map(v=>[fleetLaneKey({vehicleId:v.id}),{name:v.registration,sub:v.baseCode+' · '+v.capacity+' seats · '+v.status,items:[]}]));
    for(const s of daily){
      const lane=fleetLaneKey(s);
      if(!lanes.has(lane))lanes.set(lane,{name:s.registration||s.vehicleName||'Unassigned',sub:s.operatorType==='THIRD_PARTY'?'Supplier service':'Check register',items:[]});
      lanes.get(lane).items.push(s);
    }
    const selected=daily.find(s=>s.id===tail.selected)||daily[0];
    tail.selected=selected?.id||'';
    const axis=Array.from({length:12},(_,n)=>`<span>${String(n*2).padStart(2,'0')}:00</span>`).join('');
    const rows=[...lanes.values()].map(lane=>{
      const layout=fleetLayout(lane.items,win);
      return `<div class="cal-person"><b>${text(lane.name)}</b><small>${text(lane.sub)}</small></div>
      <div class="tail-lane" style="min-height:${Math.max(51,layout.height)}px">${layout.blocks.map(s=>{
        const issue=fleetConflicts(s,all).length>0;
        return `<button class="tail-block ${tail.draft.has(s.id)?'proposed':''} ${issue?'collision':''}" data-plan="run"
          data-id="${text(s.id)}" aria-pressed="${s.id===tail.selected}" title="${text(s.label+' · '+times(s))}"
          style="top:${s.row*30+5}px;left:${s.left}%;width:${s.width}%">${issue?'! ':''}${text(s.label)}</button>`;
      }).join('')}</div>`;
    }).join('');
    const list=daily.map(s=>{
      const v=vehicle(s.vehicleId);
      return `<button class="run-row" data-plan="run" data-id="${text(s.id)}" aria-pressed="${s.id===tail.selected}">
      <span>${times(s)}</span><b>${tail.draft.has(s.id)?'◆ ':''}${text(s.label)}</b><span>${text(v?.registration||s.registration||'Supplier')}</span><span>${text(s.passengerCount??'–')} / ${text(v?.capacity??'–')}</span>
      <small>${text(s.status)}</small></button>`;
    }).join('');
    return `<div class="plan-meta"><span>${vehicles.length} registered · ${daily.length} services · ${weekDate(tail.date)}</span><span>◆ Proposed &nbsp; ! Conflict</span></div>
      <div class="plan-scroll tail-grid"><div class="tail-main">
      <div class="tail-scroll" tabindex="0" aria-label="Vehicle timeline"><div class="tail-chart">
        <div class="cal-person cal-day">Registration</div><div class="tail-axis">${axis}</div>${rows}</div></div>
      <div class="run-list"><h2>Services <small>UTC · registration · seats used</small></h2>
        ${list||`<p class="plan-empty">${fleet().length?'No active services for this day and base. Use + Bus service to schedule one.':'Register a vehicle to start planning.'}</p>`}</div>
      </div><aside class="tail-inspector">${selected?inspectRun(selected,all):'<h2>Vehicle selection</h2><p>Choose a service to check seats, base, class and availability.</p>'}</aside></div>`;
  }
  function inspectRun(s,all){
    const v=vehicle(s.vehicleId), original=calls().find(x=>x.id===s.id);
    const issues=fleetConflicts(s,all);
    const canEdit=available(tail), third=s.operatorType==='THIRD_PARTY';
    return `<div class="run-info"><small>${text(s.status)} · ${times(s)} UTC</small><h2>${text(s.label)}</h2>
      <p>${text(asArray(s.stops).join(' → ')||s.routeId||'No stops recorded')}</p>
      <p>${text([s.baseCode,v?.serviceClass,(s.passengerCount??'Unknown')+' passengers'].filter(Boolean).join(' · '))}</p>
      <p>${text(asArray(s.staff).map(m=>m.role+' '+name(m.employeeId)).join(' · ')||'No staff assigned')}</p>
      ${button('edit-service','Service & staffing',!canEdit,false,s.id)}</div>
      ${issues.length?`<p class="plan-note">Time or crew conflict with ${text(issues.map(r=>r.label).join(', '))}.</p>`:''}
      ${third?'<p>Supplier vehicles stay with the contracted operator.</p>':`<h3>Vehicle options</h3><p>Smallest suitable vehicle first. Drafts reserve space in this preview.</p>
      ${rankedFleet(s,all).map(({v:c,issue})=>`<div class="tail-option">
        <div><b>${text(c.registration)} · ${text(c.capacity)} seats</b>
        <small>${text(c.name)} · ${text(c.baseCode)} · ${text(c.serviceClass)}</small>
        <small class="${issue?'plan-warning':''}">${text(issue||((c.capacity-s.passengerCount)+' spare seats'))}</small></div>
        ${issue&&exchange(s,c,all)?button('swap','Swap',!canEdit,false,c.id):button('assign',c.id===v?.id?'Selected':c.id===original.vehicleId?'Restore':'Use',!canEdit||!!issue||c.id===v?.id,false,c.id)}</div>`).join('')}`}
      ${tail.draft.has(s.id)?button('undo','Undo vehicle change',!!pending,false,s.id):''}`;
  }
  function render(){
    if(!['rostering','tail'].includes(active))return;
    const el=one('view-'+active), p=current();
    const previous=el.querySelector('.plan-scroll'), timeline=el.querySelector('.tail-scroll');
    const offset={left:previous?.scrollLeft,top:previous?.scrollTop,time:timeline?.scrollLeft};
    const focused=el.contains(document.activeElement)?document.activeElement:null;
    const isRoster=p===roster;
    let warning='', ready=true;
    if(!snapshot){warning=STATE.initialized?'The OPS planning backend is unavailable. Refresh after the matching Wix update.':'Waiting for OPS data…';ready=false;}
    else if(isRoster && days(snapshot.start)!==roster.date){warning='Waiting for the requested roster period. Refresh if it does not load.';ready=false;}
    else if(!isRoster && transport().available!==true){warning='Vehicle records unavailable. Refresh OPS.';ready=false;}
    else if(isRoster?!snapshot.complete:!transport().assignmentCoverageComplete)warning='Coverage incomplete. Editing is disabled until all assignment sources are available.';
    else if(isRoster?!snapshot.canEdit:!transport().canEdit)warning='View only · OPS management access required to publish.';
    if(offline||refreshNeeded)warning='Data needs a refresh. Check the latest records before making changes.';
    el.innerHTML=toolbar(p)+`<div role="status" class="plan-status">${warning?`<p class="plan-note">${text(warning)}</p>`:''}
       ${p.message?`<p class="plan-result">${text(p.message)}</p>`:''}</div>`+
       (ready?(isRoster?calendar():fleetBoard()):'<div class="plan-scroll"></div>')+footer(p);
    const board=el.querySelector('.plan-scroll');
    if(board&&previous){board.scrollLeft=offset.left;board.scrollTop=offset.top;}
    const time=el.querySelector('.tail-scroll');
    if(time)time.scrollLeft=offset.time||0;
    if(focused?.dataset.filter){
      const next=el.querySelector('[data-filter="'+focused.dataset.filter+'"]');
      next?.focus({preventScroll:true});
      if(next?.type==='search')next.setSelectionRange(focused.selectionStart,focused.selectionEnd);
    }
  }
  function popup(title,body){
    dialog.innerHTML=`<div class="plan-dialog-head"><h2 id="opsPlanDialogTitle">${text(title)}</h2>${button('close','Close')}</div>${body}`;
    if(!dialog.open)dialog.showModal();
  }
  function editDuty(d,day,employeeId){
    if(d&&(!editable(d)||!available(roster))){
      popup(d.label,`<div class="plan-form"><p>${text(name(d.employeeId))} · ${text(d.status)}</p><p>${short(d.startAt)} – ${short(d.endAt)} UTC</p>
        <p>${text(d.source.replaceAll('_',' '))} · View only. Edit assignments in their owning workspace.</p>
        ${d.source==='vehicle_assignments'?button('to-tail','Open Tail Assignment',false,false,d.id):''}</div>`);
      return;
    }
    if(!available(roster))return;
    const date=day||roster.date;
    const nextHour=(Math.floor(Date.now()/HOUR)+1)*HOUR;
    const start=date===today()?Math.max(Date.parse(date+'T09:00:00Z'),nextHour):Date.parse(date+'T09:00:00Z');
    const item=d||{employeeId:employeeId||'',startAt:new Date(start).toISOString(),endAt:new Date(start+8*HOUR).toISOString(),
      base:roster.base,role:roster.role,type:'duty',label:''};
    const staffOptions=staff().map(s=>[s.agentId,s.name+' · '+s.role+' · '+s.base]);
    popup(d?'Edit duty':'New duty',`<form class="plan-form" id="dutyEditor">
      <div class="plan-pair"><label>Duty name<input name="label" required maxlength="80" placeholder="Airport arrivals" value="${text(item.label)}"></label>
      <label>Activity<select name="type">${options([['duty','Duty'],['sby','Standby'],['training','Training'],['rest','Rest']],item.type)}</select></label></div>
      <div class="plan-pair"><label>Start · UTC<input type="datetime-local" step="1" required name="startAt" value="${text(item.startAt.slice(0,19))}"></label>
      <label>End · UTC<input type="datetime-local" step="1" required name="endAt" value="${text(item.endAt.slice(0,19))}"></label></div>
      <div class="plan-pair"><label>Required base<select name="base">${options(unique([item.base,...staff().map(s=>s.base)]),item.base,'Any base')}</select></label>
      <label>Required role<select name="role">${options(unique([item.role,...staff().map(s=>s.role)]),item.role,'Any role')}</select></label></div>
      <label>Assign to<select name="employeeId">${options(staffOptions,item.employeeId,'Open time · unassigned')}</select></label>
      ${d?'':'<div class="plan-pair"><label>Repeat<select name="repeat"><option value="1">Daily</option><option value="7">Weekly</option></select></label><label>Occurrences<input name="occurrences" type="number" min="1" max="28" required value="1"></label></div>'}
      <div id="crewOptions"></div><p role="alert" class="plan-warning" id="dutyIssue"></p>
      <div class="plan-actions">${d&&roster.draft.has(d.id)?button('undo','Undo proposal',false,false,d.id):''}
        <button class="btn primary" type="submit">Stage duty</button></div></form>`);
    const form=one('dutyEditor');
    const record=()=>{
      const value=Object.fromEntries(new FormData(form));
      return {...value,startAt:value.startAt+'Z',endAt:value.endAt+'Z',label:value.label.trim(),
        id:d?.id||'',source:'roster_shifts',editable:true,revision:d?.revision??d?.updatedAt??'',status:'PROPOSED'};
    };
    function suggest(){
      const row=record();
      const ranked=rankedCrew({...row,label:row.label||'Duty'},duties());
      one('crewOptions').innerHTML='<h3>Availability · fewest planned hours first</h3>'+ranked.map(s=>
        `<div class="tail-option"><div><b>${text(s.name)} · ${s.hours} h</b><small>${text(s.issue||s.role+' · '+s.base)}</small></div>
         ${button('choose-staff','Select',!!s.issue,false,s.agentId)}</div>`).join('');
      one('dutyIssue').textContent=rosterProblem({...row,label:row.label||'Duty'},duties());
    }
    form.onchange=suggest;
    form.onsubmit=e=>{
      e.preventDefault();
      const row=record(), error=rosterProblem(row,duties());
      if(!available(roster)||error){one('dutyIssue').textContent=error||'Refresh the latest data.';return;}
      const staged=[], all=duties(), count=Number(row.occurrences||1);
      if(count+roster.draft.size-Number(roster.draft.has(row.id))>100){
        one('dutyIssue').textContent='Review the first 100 changes before adding more.';return;
      }
      for(let i=0;i<count;i++){
        const offset=i*Number(row.repeat||1)*DAY;
        const proposed={...row,id:row.id||crypto.randomUUID(),
          startAt:new Date(Date.parse(row.startAt)+offset).toISOString(),endAt:new Date(Date.parse(row.endAt)+offset).toISOString()};
        const problem=rosterProblem(proposed,[...all,...staged]);
        if(problem){one('dutyIssue').textContent=weekDate(proposed.startAt)+' · '+problem;return;}
        staged.push(proposed);
      }
      for(const shift of staged)roster.draft.set(shift.id,shift);
      roster.message='';dialog.close();render();
    };
    suggest();
  }
  function suggestRoster(){
    const team=new Set(filteredStaff().map(s=>s.agentId));
    const tasks=duties().filter(d=>editable(d)&&!d.employeeId&&intersects(d,...range())&&d.type!=='rest')
      .sort((a,b)=>Number(!a.role)-Number(!b.role)||Date.parse(a.startAt)-Date.parse(b.startAt));
    let count=0;
    for(const d of tasks){
      const s=rankedCrew(d,duties()).find(r=>team.has(r.agentId)&&!r.issue);
      if(!s||roster.draft.size>=100)continue;
      roster.draft.set(d.id,{...d,employeeId:s.agentId,revision:d.revision??d.updatedAt});count++;
    }
    roster.message=`${count} of ${tasks.length} open shifts matched using the current staff filters, availability and planned hours.`;
  }
  function suggestTail(){
    const all=runs(), candidates=dayServices(all).filter(s=>!tail.draft.has(s.id)&&s.operatorType==='OWN'&&s.version===2&&
      (s.status==='DRAFT'||tailProblem(s,vehicle(s.vehicleId),all))).sort((a,b)=>b.passengerCount-a.passengerCount||a.start-b.start);
    let count=0;
    for(const s of candidates){
      const chosen=rankedFleet(s,runs()).find(c=>!c.issue);
      if(!chosen||chosen.v.id===s.vehicleId||tail.draft.size>=100)continue;
      stageTail(s,chosen.v);count++;
    }
    tail.message=`${count} vehicle changes proposed. Largest parties considered first. Valid scheduled assignments kept.`;
  }
  function reviewChanges(p){
    const issues=findProblems(p);
    review={p,signature:JSON.stringify([...p.draft.values()])};
    const rows=[...p.draft.values()].map(d=>{
      const old=p===roster?asArray(snapshot?.duties).find(r=>shift(r)&&r.id===d.id):calls().find(r=>r.id===d.id);
      const before=p===roster?(old?name(old.employeeId)+' · '+short(old.startAt)+' – '+short(old.endAt):'New duty'):old?.registration||'Check source';
      const after=p===roster?name(d.employeeId)+' · '+short(d.startAt)+' – '+short(d.endAt):
        (vehicle(d.vehicleId)?.registration||'Unavailable')+' · '+(old?.passengerCount??'–')+' passengers';
      return `<div class="tail-option"><div><b>${text(d.label||old?.label||'Service')}</b>
        <small>${text(before)} → ${text(after)}</small><small class="plan-warning">${text(issues.get(d.id))}</small></div>
        ${button('undo','Remove',false,false,d.id)}</div>`;
    }).join('');
    popup(p===roster?'Review roster':'Review vehicle assignments',`<div class="plan-form">
      <p>${p===roster?'Publishing updates the staff roster. Unassigned duties stay in Open time.':'Only registrations and vehicle details change. Services keep their status, staffing and times.'} Times are UTC.</p>
      <div>${rows}</div>${p.draft.size>100?'<p>Publish up to 100 changes at once.</p>':''}
      ${button('publish','Publish '+p.draft.size+(p.draft.size===1?' change':' changes'),!available(p)||!!issues.size||p.draft.size>100,true)}</div>`);
  }
  function publish(p){
    if(!available(p)||!p.draft.size||review?.p!==p||review.signature!==JSON.stringify([...p.draft.values()])||findProblems(p).size){
      dialog.close();p.message='The plan changed. Review the latest records.';render();return;
    }
    const mode=p===roster?'ROSTER':'TAIL';
    const id=dispatchAction('PUBLISH_OPS_PLAN',{mode,changes:[...p.draft.values()]});
    pending={id,p,mode,count:p.draft.size};
    p.message='Waiting for publication confirmation…';dialog.close();render();
  }
  function finish(id,response){
    if(!pending || pending.id!==id)return;
    const {p,mode,count}=pending;
    pending=null;
    if(response?.ok===true&&response.published?.mode===mode&&response.published?.count===count){
      p.draft.clear();
      p.message=`Published ${count} ${count===1?'change':'changes'}.`;
      if(response.bootstrap)applyBootstrap(response.bootstrap);
      else{refreshNeeded=true;requestBootstrap('PLAN_RECONCILE');}
    } else {
      p.message=response?.message||'Publication unverified. Check refreshed data before retrying.';
      refreshNeeded=true;requestBootstrap('PLAN_RECONCILE');
    }
    render();
  }
  function setDate(p,value){
    if(!fleetWindow(value)||value===p.date)return;
    if(p===roster&&p.draft.size){
      p.message='Review or discard the roster preview before switching periods.';render();return;
    }
    p.date=value;p.message='';
    if(p===roster)requestBootstrap('PLANNING_PERIOD');
    render();
  }
  function view(id){
    active=id.replace(/^view-/,'');
    document.querySelectorAll('[data-system]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.system===active)));
    render();
  }
  function openShift(item){
    if(!snapshot || !item?.startAt)return false;
    switchView('view-rostering');
    const row=duties().find(d=>shift(d)&&d.id===item.id);
    if(row){editDuty(row);return true;}
    if(roster.draft.size){
      roster.message='Review the current proposals before opening another period.';render();return true;
    }
    requestedShift=item.id;
    roster.date=days(item.startAt);
    requestBootstrap('OPEN_DUTY');render();return true;
  }
  function sync(data){
    snapshot=data&&Array.isArray(data.duties)&&Number.isFinite(Date.parse(data.start))?data:null;
    offline=false;refreshNeeded=false;
    if(requestedShift && active==='rostering' && snapshot && days(snapshot.start)===roster.date){
      const row=duties().find(d=>shift(d)&&d.id===requestedShift);
      if(row&&!dialog.open)editDuty(row);
      else roster.message='Open duty changed. Check the refreshed calendar.';
    }
    requestedShift='';
    render();
  }
  document.querySelectorAll('[data-system]').forEach(el=>el.addEventListener('click',()=>switchView('view-'+el.dataset.system)));
  one('syncState').addEventListener('click',()=>{if(!pending)requestBootstrap('MANUAL');});
  function filter(e){
    const field=e.target.dataset.filter,p=current();
    if(!field)return;
    if(field==='date')return setDate(p,e.target.value);
    if(field==='span')p.span=Number(e.target.value);
    else if(['search','base','role'].includes(field))p[field]=e.target.value;
    render();
  }
  document.querySelectorAll('.ops-plan').forEach(el=>{
    el.addEventListener('change',filter);
    el.addEventListener('input',e=>{if(e.target.dataset.filter==='search')filter(e);});
  });
  function action(e){
    const el=e.target.closest('[data-plan]');
    if(!el||el.disabled)return;
    const {plan:what,id,date}=el.dataset,p=current();
    if(what==='close'){dialog.close();return;}
    if(what==='reload'){requestBootstrap('MANUAL');return;}
    if(what==='today'||what==='next'||what==='prev')return setDate(p,what==='today'?today():days(p.date,(what==='prev'?-1:1)*(p.span||1)));
    if(what==='logistics'){
      fleetPlan.date=tail.date;fleetPlan.base=tail.base;fleetPlan.selectedId=tail.selected;
      switchView('view-logistics');renderFleetPlanner();return;
    }
    if(what==='to-tail'){
      const s=calls().find(x=>x.id===id);
      if(s){tail.date=days(s.startAt);tail.base='';tail.selected=s.id;}
      dialog.close();switchView('view-tail');return;
    }
    if(what==='review')return reviewChanges(p);
    if(what==='duty'){
      const row=duties().find(r=>key(r)===id);
      if(row)editDuty(row);
      return;
    }
    if(what==='run'){
      tail.selected=id;render();
      if(window.innerWidth<=820)one('view-tail').querySelector('.tail-inspector')?.scrollIntoView?.({block:'start',behavior:'instant'});
      return;
    }
    if(pending)return;
    if(what==='undo'){p.draft.delete(id);p.message='';if(dialog.open)dialog.close();render();return;}
    if(what==='discard')return popup('Discard this preview?',`<div class="plan-form"><p>Published records will stay as they are.</p>${button('clear','Discard proposals')}</div>`);
    if(what==='clear'){p.draft.clear();p.message='';dialog.close();render();return;}
    if(!available(p))return;
    if(what==='publish')return publish(p);
    if(what==='service'||what==='edit-service'){
      openTransportService(id);
      if(what==='service'){
        const fields=one('transportServiceModal').elements;
        const localDay=new Date(tail.date+'T12:00:00Z');
        fields.startAt.value=localInput(localDay);fields.endAt.value=localInput(new Date(+localDay+HOUR));
      }
      return;
    }
    if(what==='vehicle')return openTransportVehicle();
    if(what==='new')return editDuty(null,date,id);
    if(what==='choose-staff'){
      const form=one('dutyEditor');form.elements.employeeId.value=id;form.onchange();return;
    }
    if(what==='suggest')p===roster?suggestRoster():suggestTail();
    if(what==='swap'){
      const all=runs(),s=all.find(r=>r.id===tail.selected),v=vehicle(id);
      const swap=exchange(s,v,all);
      if(swap){
        stageTail(s,v);stageTail(swap.other,swap.source);
        tail.message='Exchange staged. Review both services before publishing.';
      }
    }
    if(what==='assign'){
      const s=calls().find(r=>r.id===tail.selected),v=vehicle(id);
      if(s&&v&&!tailProblem(s,v,runs())){stageTail(s,v);tail.message='';}
    }
    render();
  }
  for(const target of [dialog,one('view-rostering'),one('view-tail')])target.addEventListener('click',action);
  return {start:()=>roster.date,openShift,view,sync,finish,offline(){offline=true;render();}};
})();
