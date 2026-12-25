// One language workspace for creator drafts and the existing controlled policy editor.
// All edits stay in this view until the author applies them or explicitly saves.
(()=>{
"use strict";
const host=document.getElementById("translationCenter");
if(!host)return;
const names={en:"English",sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"};
const states={source:"Original",absent:"Missing",missing:"Missing text",review:"Awaiting review",
  outdated:"Outdated",approved:"Approved",published:"Published",queued:"Approve on save",incomplete:"Incomplete"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const copy=value=>structuredClone(value);
const safeHtml=html=>window.SkandiForm.richHtml(String(html||""));
const asHtml=text=>esc(text).replace(/\r?\n/g,"<br>");
const readHtml=html=>{
  const template=document.createElement("template");
  template.innerHTML=String(html||"").replace(/<br\s*\/?>|<\/(p|li|tr|div)>/gi,"\n");
  return (template.content.textContent||"").replace(/\u00a0/g," ").trim();
};
const clean=text=>String(text??"").trim();
const original=d=>d.language||"en";
const policy=d=>d.kind==="POLICY";
const flatten=items=>(items||[]).flatMap(s=>[s,...flatten(s.children)]);
const button=(action,label,attrs="")=>`<button type="button" data-tc="${action}" ${attrs}>${esc(label)}</button>`;
const chip=state=>`<span class="tc-state tc-${state}">${esc(states[state])}</span>`;

const protectedNames=["SKANDI Travels","SKANDI Group","SKANDI Club","RIAINTRA","ALTEA","DocuNet","The Store","VOY"];
function visibleText(value){
  return String(value??"").replace(/<[^>]+>/g," ").replace(/&nbsp;|\u00a0/g," ").replace(/\s+/g," ").trim();
}
function missingTerms(source,target){
  const from=visibleText(source),to=visibleText(target);
  return protectedNames.filter(term=>{
    const word=new RegExp("\\b"+term+"\\b","g");
    return (from.match(word)||[]).length>(to.match(word)||[]).length;
  });
}
function sentences(value){
  return (visibleText(value).match(/[^.!?]+(?:[.!?]+|$)/g)||[]).map(s=>s.trim()).filter(Boolean);
}
// Match occurrences, so inserting a sentence does not highlight the rest.
function sentenceDelta(before,after){
  const left=new Map(),added=[];
  for(const s of before)left.set(s,(left.get(s)||0)+1);
  after.forEach((s,i)=>{
    if(left.get(s))left.set(s,left.get(s)-1);
    else added.push(i);
  });
  return {added,removed:before.length-after.length+added.length};
}

// The shared starter vocabulary supplies exact matches in either direction.
// Brand names stay unchanged. No document or customer data leaves this page.
const vocabulary=[
  ...protectedNames.map(name=>Array(5).fill(name)),
  ["Booking confirmation","Bokningsbekräftelse","Bestillingsbekreftelse","Bookingbekræftelse","Varausvahvistus"],
  ["Booking reference","Bokningsnummer","Bestillingsnummer","Bookingnummer","Varausnumero"],
  ["Booking","Bokning","Bestilling","Booking","Varaus"],
  ["Booking status","Bokningsstatus","Bestillingsstatus","Bookingstatus","Varauksen tila"],
  ["Booking created","Bokningsdatum","Bestillingsdato","Bookingdato","Varauspäivä"],
  ["Booking total","Totalbelopp","Totalbeløp","Samlet beløb","Kokonaissumma"],
  ["Currency","Valuta","Valuta","Valuta","Valuutta"],
  ["Payment status","Betalningsstatus","Betalingsstatus","Betalingsstatus","Maksun tila"],
  ["Hotel name","Hotellets namn","Hotellets navn","Hotellets navn","Hotellin nimi"],
  ["Accommodation","Boende","Overnatting","Indkvartering","Majoitus"],
  ["Flight","Flyg","Fly","Fly","Lento"],
  ["Transfer","Transfer","Transport","Transfer","Kuljetus"],
  ["Car rental","Hyrbil","Leiebil","Biludlejning","Autonvuokraus"],
  ["Arrival","Ankomst","Ankomst","Ankomst","Saapuminen"],
  ["Departure","Avresa","Avreise","Afrejse","Lähtö"],
  ["Details","Uppgifter","Opplysninger","Oplysninger","Tiedot"],
  ["Date","Datum","Dato","Dato","Päivämäärä"],
  ["Date of travel","Resedatum","Reisedato","Rejsedato","Matkapäivä"],
  ["Contact telephone","Telefonnummer","Telefonnummer","Telefonnummer","Puhelinnumero"],
  ["Name","Namn","Navn","Navn","Nimi"],
  ["Signature","Underskrift","Underskrift","Underskrift","Allekirjoitus"],
  ["Signatures","Underskrifter","Underskrifter","Underskrifter","Allekirjoitukset"],
  ["Purpose","Syfte","Formål","Formål","Tarkoitus"],
  ["Scope","Omfattning","Omfang","Omfang","Soveltamisala"],
  ["Responsibilities","Ansvar","Ansvar","Ansvar","Vastuut"],
  ["Location","Plats","Sted","Sted","Paikka"],
  ["Incident report","Incidentrapport","Hendelsesrapport","Hændelsesrapport","Poikkeamaraportti"]
];

function align(d){
  d.translations??={};
  for(const t of Object.values(d.translations)){
    if(policy(d)){
      const byID=new Map(flatten(t.sections).map(s=>[s.id,s]));
      const walk=items=>(items||[]).map(s=>{
        const old=byID.get(s.id);
        return {id:s.id,title:old?.title||"",bodyHtml:old?.bodyHtml||"",children:walk(s.children)};
      });
      t.sections=walk(d.sections);
    }else{
      t.header??={};
      t.sections=d.sections.map((s,i)=>({...t.sections?.[i],format:s.format,depth:s.depth}));
      t.fields=Object.fromEntries(d.fields.map(f=>[f.key,t.fields?.[f.key]||{}]));
    }
  }
}

// Keep each source and target tied to a stable heading, field or policy ID.
// Choices share one review unit because their order determines the answer.
function units(d,code){
  const t=d.translations?.[code],list=[];
  if(!t)return list;
  function add(key,label,source,obj,prop,kind="short",max=200,context=null){
    const rich=kind==="rich",options=kind==="options";
    const value=()=>options?(obj[prop]||[]).join("\n"):rich?obj.bodyHtml??asHtml(obj.body):obj[prop]||"";
    const set=text=>{
      if(rich){
        obj.bodyHtml=safeHtml(text);
        if(!policy(d))obj.body=readHtml(obj.bodyHtml);
      }else obj[prop]=options?text.split(/\r?\n/):text;
    };
    list.push({key,label,kind,rich,max,context,source:String(source??""),value,set});
  }
  add("title","Document title",d.title,t,"title","short",policy(d)?300:200);
  if(policy(d)){
    if(d.summary)add("summary","Summary",d.summary,t,"summary","long",8000);
    if(readHtml(d.introductionHtml)||/<img\b/i.test(d.introductionHtml)){
      const intro={get bodyHtml(){return t.introductionHtml||"";},set bodyHtml(v){t.introductionHtml=v;}};
      add("intro","Introduction",d.introductionHtml,intro,"bodyHtml","rich");
    }
  }else{
    for(const [k,label,max] of [["completedBy","Completed by",100],["instructions","Instructions",600],["returnTo","Return to",160]])
      if(d[k])add("header/"+k,label,d[k],t.header,k,k==="instructions"?"long":"short",max);
  }
  function visit(base,other,prefix=""){
    base.forEach((section,i)=>{
      const item=other[i],key="section/"+(section.id||section.reviewId||i)+"/",number=prefix+(i+1);
      if(section.repeat&&!policy(d)){
        add(key+"title","Section "+number+" · Table heading",section.title,item,"title","short",200,[section.repeat,section.when||null]);
        return;
      }
      if(section.format!=="paragraph")add(key+"title","Section "+number+" · Heading",section.title,item,"title","short",policy(d)?300:200);
      const body=section.bodyHtml??asHtml(section.body);
      if(!policy(d)||readHtml(body)||/<img\b/i.test(body))
        add(key+"body","Section "+number+" · Text",body,item,"bodyHtml","rich",60000,section.when||null);
      if(section.children?.length)visit(section.children,item.children,number+".");
    });
  }
  visit(d.sections,t.sections);
  if(!policy(d))d.fields.forEach((f,i)=>{
    const key="field/"+f.key+"/",name="Field "+(i+1)+" · ",field=t.fields[f.key];
    add(key+"label",name+"Label",f.label,field,"label","short",120,[f.type,f.source,f.audience,f.required]);
    if(f.group)add(key+"group",name+"Group",f.group,field,"group","short",100);
    if(f.type==="choice")add(key+"options",name+"Choices in order",f.options.join("\n"),field,"options","options",4040);
  });
  return list;
}

const filled=(u,value)=>u.rich?!!readHtml(value)||/<img\b/i.test(value):u.kind==="options"?
  value.split("\n").length===u.source.split("\n").length&&value.split("\n").every(v=>!!clean(v)&&v.length<=100):!!clean(value);
const sameSource=(a,b)=>a.source===b.source&&JSON.stringify(a.context)===JSON.stringify(b.context);
function inspect(d,code,saved,report){
  const prior=new Map(units(saved,code).map(u=>[u.key,u]));
  const items=units(d,code),stamp=report?.[code];
  let changed=0;
  for(const item of items){
    const before=prior.get(item.key);
    const sourceChanged=before&&(!sameSource(before,item)||original(d)!==original(saved));
    const flag=stamp?.flags?.[item.key];
    const outdated=sourceChanged||flag==="outdated";
    const hasSource=filled(item,item.source);
    const approved=flag==="approved"?before?.value():undefined;
    item.check=()=>{
      const value=item.value();
      item.terms=missingTerms(item.source,value);
      item.state=!hasSource||!filled(item,value)?"missing":outdated?"outdated":value===approved?"approved":"review";
    };
    item.check();
    if(outdated)changed++;
    if(sourceChanged&&item.rich){
      item.delta=sentenceDelta(sentences(before.source),sentences(item.source));
      const old=readHtml(before.source).split(/\n+/);
      item.lines=readHtml(item.source).split(/\n+/).flatMap((v,i)=>old[i]!==v?[i]:[]);
    }else if(flag==="outdated"){
      item.lines=stamp?.paragraphChanges?.[item.key];
      item.delta=stamp?.sentenceChanges?.[item.key];
    }
  }
  return progressFor(items,changed,stamp);
}
function progressFor(items,changed,stamp){
  const complete=items.filter(item=>item.state!=="missing").length;
  const remaining=items.filter(item=>item.state!=="approved").length;
  const state=!items.length?"absent":complete<items.length?"incomplete":changed?"outdated":remaining?"review":"approved";
  return {state,complete,remaining,changed,total:items.length,items,stamp};
}
function snapshot(d,code){
  const data=copy(d);align(data);
  return JSON.stringify([original(data),code,units(data,code).map(u=>[u.key,u.source,u.context,u.value()])]);
}
function blockers(d,saved,report){
  const prior=copy(saved||d);align(prior);
  const data=copy(d);align(data);
  return Object.keys(data.translations).filter(code=>!data.translations[code].hold&&inspect(data,code,prior,report).state!=="approved");
}
function summary(d,saved,report,pending){
  const prior=copy(saved||d);align(prior);
  const data=copy(d);align(data);
  return Object.keys(data.translations).map(code=>{
    const info=inspect(data,code,prior,report);
    if(pending?.[code]===snapshot(data,code))info.state='queued';
    return `<div class="tc-line"><span>${names[code]}${data.translations[code].hold?" · Held":""}</span>${chip(info.state)}</div>`;
  }).join("");
}


let session=null;
const find=selector=>host.querySelector(selector);
function note(message,bad=false){
  const out=find("#tcNotice");
  if(!out)return;
  out.hidden=!message;out.textContent=message;out.classList.toggle("tc-error",bad);
}
function info(code){
  const s=session;
  const result=inspect(s.d,code,s.saved,s.report);
  if(s.locked&&s.d.translations[code]&&!s.d.translations[code].hold&&s.published)result.state="published";
  if(s.pending[code]&&s.pending[code]===snapshot(s.d,code))result.state="queued";
  return result;
}
function memoryFor(s){
  const phrases=new Map(),lang=s.code,base=original(s.d);
  const sourceIndex=Object.keys(names).indexOf(base),targetIndex=Object.keys(names).indexOf(lang);
  const normalize=text=>clean(text).replace(/\s+/g," ").toLowerCase();
  const remember=(source,target,origin)=>{
    if(!clean(source)||!clean(target)||source.length>600||target.length>600)return;
    const k=normalize(source);
    const old=phrases.get(k);
    if(old?.origin==="SKANDI terminology")return;
    if(phrases.has(k)&&old?.target!==target){phrases.set(k,null);return;}
    phrases.set(k,{source,target,origin});
  };
  for(const values of vocabulary)remember(values[sourceIndex],values[targetIndex],"SKANDI terminology");
  const origin=s.sharedItem?.copies?.[base],translation=s.sharedItem?.copies?.[lang];
  if(origin&&translation){
    remember(origin.title,translation.title,"Approved shared content");
    if(!/<(?:img|table|a|ul|ol)\b/i.test(origin.bodyHtml+translation.bodyHtml))
      remember(readHtml(origin.bodyHtml),readHtml(translation.bodyHtml),"Approved shared content");
  }
  for(const doc of [s.saved,...s.memory]){
    if(original(doc)!==base||!doc.translations?.[lang]||doc.translations[lang].hold)continue;
    for(const u of units(doc,lang)){
      if(doc===s.saved&&s.report?.[lang]?.flags?.[u.key]!=="approved")continue;
      if(u.kind==="options"||u.rich&&/<(img|table|a|ul|ol)\b/i.test(u.source+u.value()))continue;
      remember(u.rich?readHtml(u.source):u.source,u.rich?readHtml(u.value()):u.value(),"Translation memory");
    }
  }
  const suggest=u=>{
    if(u.kind==="options"||u.rich&&/<(?:img|table|a|ul|ol|strong|b|em|i|u|s|h[1-6])\b/i.test(u.source))return;
    const match=phrases.get(normalize(u.rich?readHtml(u.source):u.source));
    if(match&&match.target.length<=u.max&&match.target!==clean(u.rich?readHtml(u.value()):u.value()))return match;
  };
  return {phrases:[...phrases.values()].filter(Boolean),suggest};
}
function cards(only){
  const s=session;
  return Object.entries(names).map(([code,label])=>{
    if(only&&only!==code)return "";
    const primary=original(s.d)===code;
    if(primary)return `<div class="tc-original"><b>${label}</b>${chip("source")}</div>`;
    const {total,complete,state}=s.code===code?s.info:info(code);
    return `<button type="button" data-tc="language" data-code="${code}" aria-pressed="${s.code===code}">
      <b>${label}</b>${chip(state)}<small>${total?complete+" / "+total+" complete":"No edition"}${s.d.translations[code]?.hold?" · Held":""}</small></button>`;
  }).join("");
}
function updateCard(){
  const {code}=session;
  find('.tc-languages [aria-pressed="true"]').outerHTML=cards(code);
  revealLanguage();
}
function revealLanguage(){
  const nav=find(".tc-languages"),active=nav?.querySelector('[aria-pressed="true"]');
  if(!active||nav.scrollWidth<=nav.clientWidth)return;
  const bounds=nav.getBoundingClientRect(),selected=active.getBoundingClientRect();
  if(selected.left<bounds.left||selected.right>bounds.right)
    nav.scrollLeft+=selected.left-bounds.left-16;
}
function termHint(item){
  return `<div class="tc-term-check" role="status" ${item.terms.length?"":"hidden"}>Keep the original spelling of ${esc(item.terms.join(", "))}.</div>`;
}
function sentenceHint(item){
  const delta=item.delta;
  if(!delta||!delta.added.length&&!delta.removed)return "";
  const parts=sentences(item.source);
  const changes=delta.added.map(i=>`<mark>${esc(parts[i])}</mark>`).join(" ");
  return `<div class="tc-changes"><strong>${changes?"New or revised sentences":"Source text removed"}</strong>
    ${changes}${delta.removed?`<small>${delta.removed} previous ${delta.removed===1?"sentence was":"sentences were"} replaced or removed.</small>`:""}</div>`;
}
function rowHtml(item,i,suggestion){
  const s=session,readonly=s.locked?"readonly":"";
  const field=`data-unit="${i}" lang="${s.code}" aria-label="${esc(item.label+" in "+names[s.code])}"`;
  const value=item.value();
  const target=item.rich?`${s.locked?"":window.SkandiRich.toolbar()}<div class="tc-text document-rich-content" data-dc-rich ${field} role="textbox" aria-multiline="true" contenteditable="${!s.locked}">${safeHtml(value)}</div>`:
    item.kind==="short"?`<input ${field} value="${esc(value)}" maxlength="${item.max}" ${readonly}>`:
    `<textarea ${field} rows="4" maxlength="${item.max}" ${readonly}>${esc(value)}</textarea>`;
  const originalText=item.rich?safeHtml(item.source):esc(item.source);
  const hint=suggestion&&!s.locked&&item.state!=="approved"?`<div class="tc-suggestion"><span><small>${esc(suggestion.origin)}</small>${esc(suggestion.target)}</span>
     ${button("use","Use suggestion",`data-index="${i}"`)}</div>`:"";
  return `<section class="tc-unit" data-row="${i}" data-state="${item.state}">
    <header><strong>${esc(item.label)}</strong>${chip(item.state)}</header>
    <div class="tc-columns"><div class="tc-source" lang="${original(s.d)}"><small>${names[original(s.d)]}</small>
      <div class="document-rich-content">${originalText}</div>${sentenceHint(item)}
      ${item.lines?.length?`<small class="tc-warning">Changed paragraphs · ${item.lines.map(i=>i+1).join(", ")}</small>`:""}</div>
      <div class="tc-target"><small>${names[s.code]}${item.kind==="options"?" · One choice per line":""}</small>${target}${termHint(item)}${hint}</div></div>
  </section>`;
}
function progress(summary){
  const s=session,{total,complete,remaining,stamp}=summary;
  const pct=total?Math.round(complete*100/total):0;
  const reviewed=stamp?.at?"Last approved by "+stamp.by+" · "+stamp.at.slice(0,10):"";
  return `<div class="tc-progress"><strong>${pct}% complete</strong><progress value="${complete}" max="${total}"></progress>
    <span>${remaining?remaining+" to review":"All text reviewed"}</span>${reviewed?`<small>${esc(reviewed)}</small>`:""}</div>`;
}
function showRows(){
  const s=session,search=s.search.toLowerCase().trim();
  let visible=0;
  for(const el of host.querySelectorAll("[data-row]")){
    const item=s.info.items[+el.dataset.row];
    const text=[item.label, item.rich?readHtml(item.source):item.source, item.rich?readHtml(item.value()):item.value()].join(" ").toLowerCase();
    el.hidden=!text.includes(search)||!(s.filter==="all"||s.filter===item.state||s.filter==="todo"&&item.state!=="approved");
    if(!el.hidden)visible++;
  }
  if(find("#tcEmpty"))find("#tcEmpty").hidden=visible>0;
}
function emptyMatches(s){
  return s.suggestions.filter((v,i)=>v&&s.info.items[i].state==="missing"&&!clean(s.info.items[i].value())).length;
}
function render(){
  const s=session,{d,code,locked}=s,t=d.translations[code],isPolicy=policy(d);
  const {phrases,suggest}=memoryFor(s);
  const data=s.info=info(code);
  s.suggestions=data.items.map(suggest);
  const listed=emptyMatches(s);
  const label=locked?"Back to document":isPolicy?"Apply to policy":"Apply to draft";
  const sources=(s.sources||[]).filter(row=>row.status==="PUBLISHED"&&row.kind===d.kind&&row.language===original(d));
  const tools=`<details class="tc-vocabulary"><summary>Terminology and translation memory</summary>
    <p>Exact matches come from SKANDI terms and reviewed text. Check each suggestion in context. No text is sent to an external translation service.</p>
    ${sources.length&&!locked?`<label>Use wording from one of your published documents<select id="tcMemory">
       <option value="">Choose a document</option>${sources.map(row=>`<option value="${esc(row.id)}">${esc(row.title)}</option>`).join("")}</select></label>`:""}
    ${!locked&&window.SKANDICreator?.hasLibrary?.()?`<div>
      ${s.sharedChoices?`<label>Approved shared content<select id="tcShared"><option value="">Choose approved wording</option>
        ${s.sharedChoices.filter(item=>item.languages.includes(original(d))&&item.languages.includes(code)).map(item=>`<option value="${esc(item.id)}" ${item.id===s.sharedItem?.id?"selected":""}>${esc(item.title)} · v${item.revision}</option>`).join("")}</select></label>`:""}
      ${!s.sharedChoices||s.sharedMore?button("shared",s.sharedChoices?"Load more shared text":"Find shared translations"):""}</div>`:""}
    <input type="search" aria-label="Search terminology" id="tcTerm" placeholder="Find a term">
    <div class="tc-pairs">${phrases.map(p=>`<div><span>${esc(p.source)}</span><strong>${esc(p.target)}</strong><small>${esc(p.origin)}</small></div>`).join("")}</div>
    </details>`;
  host.innerHTML=`<div class="tc-work">
    <div class="tc-head"><div><small>DOCUMENT CREATOR &nbsp; / &nbsp; ${esc(d.documentId||d.code||"DRAFT")}</small>
      <h1>Translation Center</h1><p>${esc(d.title||"Untitled document")}</p></div>
      <div class="tc-actions">${locked?"":button("cancel","Cancel")}${button("apply",label,'class="tc-primary"')}</div>
    </div>
    <div id="tcNotice" role="status" hidden></div>
    <nav class="tc-languages" aria-label="Document languages">${cards()}</nav>
    ${!t?`<div class="tc-blank"><h2>${names[code]}</h2><p>This language is missing from the document.</p>
       ${locked?"":button("add","Add "+names[code],'class="tc-primary"')}</div>`:
    `<div class="tc-bar">
      <div><h2>${names[original(d)]} → ${names[code]}</h2><div id="tcProgress">${progress(data)}</div></div>
      <div class="tc-actions">
        ${s.preview&&!(locked&&t.hold)?button("preview","Preview PDF"):""}
        ${locked?"":button("approve",isPolicy?(data.state==="queued"?"Undo pending approval":"Approve on policy save"):"Approve & save draft",'class="tc-primary"')}
      </div>
    </div>
    ${locked?"":`<div class="tc-settings">
      ${isPolicy?"<span>Approvals apply when you save the policy. Saving a published policy can update the live copy.</span>":
        `<label><input type="checkbox" id="tcHold" ${t.hold?"checked":""}> Hold this language out of publication</label>`}
      ${button("remove","Remove "+names[code],'class="tc-remove"')}
    </div>`}
    <div class="tc-controls">
      <input id="tcFind" type="search" aria-label="Search this edition" placeholder="Find source or translated text" value="${esc(s.search)}">
      <select id="tcFilter" aria-label="Review status">${Object.entries({all:"All text",todo:"Needs review",missing:"Missing text",outdated:"Outdated",review:"Awaiting review",approved:"Approved"}).map(([value,label])=>`<option value="${value}" ${s.filter===value?"selected":""}>${label}</option>`).join("")}</select>
      ${listed&&!locked?button("suggest","Fill "+listed+" empty "+(listed===1?"match":"matches")):""}
    </div>
    ${tools}
    <div class="tc-list">${data.items.map((item,i)=>rowHtml(item,i,s.suggestions[i])).join("")}
      <p id="tcEmpty" hidden>No text matches this view.</p></div>`}
    </div>`;
  revealLanguage();
  showRows();
  for(const [i,u] of data.items.entries())if(u.lines?.length){
    const rows=find('[data-row="'+i+'"] .tc-source').querySelectorAll("p,li,tr");
    for(const index of u.lines)rows[index]?.classList.add("tc-change");
  }
}


function modified(){
  return session&&session.initial!==JSON.stringify([session.d.translations,session.pending]);
}
function updateRow(index,el){
  const s=session,item=s.info.items[index];
  item.set(item.rich?el.innerHTML:el.value);
  delete s.pending[s.code];
  // Only the edited value can have changed. Avoid re-parsing every rich
  // paragraph in all language editions on every keystroke.
  item.check();
  s.info=progressFor(s.info.items,s.info.changed,s.info.stamp);
  const active=item,section=el.closest(".tc-unit");
  section.dataset.state=active.state;
  section.querySelector("header .tc-state").outerHTML=chip(active.state);
  section.querySelector(".tc-suggestion")?.remove();
  section.querySelector(".tc-term-check").outerHTML=termHint(item);
  find("#tcProgress").innerHTML=progress(s.info);
  const fill=find('[data-tc="suggest"]');
  if(fill){
    const count=emptyMatches(s);
    fill.hidden=!count;
    fill.textContent="Fill "+count+" empty "+(count===1?"match":"matches");
  }
  updateCard();
  if(policy(s.d))find('[data-tc="approve"]').textContent="Approve on policy save";
}
function close(apply){
  const s=session;
  if(!apply&&modified()&&!window.confirm("Discard the edits you made in the Translation Center?"))return;
  host.hidden=true;host.replaceChildren();session=null;s.root.hidden=false;
  if(apply&&!s.locked)s.apply(s.d,s.code,s.pending);
  s.done?.();
  if(s.scroll)s.scroll.scrollTop=s.top;
  const shell=host.closest("#skandi-shell-root");
  if(shell)shell.scrollLeft=0;
}
async function run(task){
  const s=session;
  if(!s||s.busy)return;
  s.busy=true;
  host.setAttribute("aria-busy","true");find(".tc-work").inert=true;
  try{await task();}
  catch(err){
    if(session===s)note(s.error?.(err.message)||"The action could not be confirmed. Your text is still here.",true);
  }finally{
    host.removeAttribute("aria-busy");
    if(session===s){s.busy=false;find(".tc-work").inert=false;}
  }
}
host.addEventListener("input",event=>{
  const el=event.target,s=session;
  if(!s||s.busy)return;
  if(el.id==="tcFind"){s.search=el.value;showRows();return;}
  if(el.id==="tcFilter"){s.filter=el.value;showRows();return;}
  if(el.id==="tcTerm"){
    for(const row of host.querySelectorAll(".tc-pairs>div"))row.hidden=!row.textContent.toLowerCase().includes(el.value.trim().toLowerCase());
    return;
  }
  if(s.locked)return;
  if(el.id==="tcHold"){
    const t=s.d.translations[s.code];
    if(el.checked)t.hold=true;else delete t.hold;
    updateCard();
    note(el.checked?"This edition stays in the authoring draft. A booking requesting this language cannot receive this release.":"This edition must be approved before publication.");
  }
  if(el.dataset.unit!==undefined)updateRow(Number(el.dataset.unit),el);
});
host.addEventListener("change",event=>{
  const el=event.target,s=session;
  if(!s||s.locked||s.busy)return;
  if(el.id==="tcShared")return run(async()=>{
    s.sharedItem=el.value?(await window.SKANDICreator.libraryApi("GET",{id:el.value})).item:null;
    render();find(".tc-vocabulary").open=true;
    note("Matching translations are available as suggestions. Check the text before using it.");
  });
  if(el.id!=="tcMemory"||!el.value)return;
  run(async()=>{
    const row=await s.load(el.value),doc=row.design;
    if(row.status!=="PUBLISHED"||doc.kind!==s.d.kind||!!doc.booking!==!!s.d.booking||
      original(doc)!==original(s.d)||!doc.translations?.[s.code]||doc.translations[s.code].hold){
      note("Use a published edition with the same document type, audience and language pair.",true);return;
    }
    align(doc);s.memory=[doc];render();find(".tc-vocabulary").open=true;
    note("Loaded matching wording from "+doc.title+". No fields were replaced.");
  });
});
host.addEventListener("click",event=>{
  const s=session,btn=event.target.closest("[data-tc]");
  if(!s||s.busy)return;
  if(event.target.closest("a"))event.preventDefault();
  if(!btn)return;
  const action=btn.dataset.tc,{d,code}=s;
  if(action==="cancel"||action==="apply")return close(action==="apply");
  if(action==="language"){
    s.code=btn.dataset.code;s.search="";s.filter="all";render();return;
  }
  if(action==="preview")return run(async()=>{
    note("Preparing the selected PDF…");
    await s.preview(d,code);note("Preview only. No document was issued.");
  });
  if(s.locked)return;
  if(action==="shared")return run(async()=>{
    const response=await window.SKANDICreator.libraryApi("LIST",{offset:s.sharedChoices?.length||0});
    s.sharedChoices=[...(s.sharedChoices||[]),...response.items];s.sharedMore=response.more;
    render();find(".tc-vocabulary").open=true;
    if(!find("#tcShared").options[1])note("No shared wording for this language pair in the loaded results.");
  });
  if(action==="add"){
    d.translations[code]={title:"",sections:[],...(policy(d)?{summary:"",introductionHtml:""}:{fields:{},header:{}})};
    align(d);render();return;
  }
  if(action==="remove"&&window.confirm("Remove "+names[code]+" from this draft?")){
    delete d.translations[code];delete s.pending[code];render();return;
  }
  if(action==="suggest"||action==="use"){
    let count=0;
    for(const [i,item] of s.info.items.entries()){
      const match=s.suggestions[i];
      if(!match||item.state==="approved"||item.state==="queued")continue;
      if(action==="use"){
        if(+btn.dataset.index!==i)continue;
        if(clean(item.value())&&!window.confirm("Replace this translation with the suggested wording?"))return;
      }else if(clean(item.value())||item.state!=="missing")continue;
      item.set(item.rich?asHtml(match.target):match.target);count++;
    }
    if(count)delete s.pending[code];
    render();note("Filled "+count+" matching fields. Review the wording before approval.");return;
  }
  if(action==="approve"){
    if(s.info.state==="queued"){delete s.pending[code];render();return;}
    const issue=s.info.items.findIndex(u=>u.terms.length&&filled(u,u.value()));
    if(issue>=0){
      s.filter="all";s.search="";render();
      note("Restore the protected names before approval. Check "+s.info.items[issue].label+".",true);
      find('[data-unit="'+issue+'"]')?.focus();return;
    }
    if(s.info.total!==s.info.complete){
      s.filter="missing";s.search="";render();
      note("Complete the missing source and translated text before approval. Edit the original in the document editor.",true);return;
    }
    if(policy(d)){
      s.pending[code]=snapshot(d,code);
      render();note("Apply to policy and save the policy to record this approval. Further changes require review.");return;
    }
    if(!window.confirm("Approve the "+names[code]+" text and save all changes to the private draft? This does not publish or send anything."))return;
    return run(async()=>{
      note("Saving the reviewed edition…");
      const row=await s.save(copy(d),code);
      if(row?.translationReview?.[code]?.state!=="approved")throw Error("CREATOR_UNCONFIRMED");
      s.d=copy(row.design);align(s.d);s.saved=copy(s.d);s.report=row.translationReview;
      s.initial=JSON.stringify([s.d.translations,s.pending]);s.search="";s.filter="all";
      render();note(names[code]+" approved. All changes saved to your private draft.");
    });
  }
});
window.addEventListener("beforeunload",e=>{
  if(modified()||session?.busy){e.preventDefault();e.returnValue="";}
});
window.SkandiTranslations=Object.freeze({align,blockers,summary,snapshot,
  get active(){return !!session;},
  get referenceSource(){return session?.d;},
  open(config){
    if(session)return;
    const d=copy(config.design),saved=copy(config.saved||d);
    align(d);align(saved);
    const available=Object.keys(names).filter(code=>code!==original(d));
    const code=available.includes(config.language)?config.language:Object.keys(d.translations)[0]||available[0];
    const scroll=host.closest("#skandi-app-root")||document.scrollingElement;
    session={...config,d,saved,code,scroll,top:scroll?.scrollTop,filter:"all",search:"",pending:{...config.pending},memory:[],busy:false};
    session.initial=JSON.stringify([d.translations,session.pending]);
    render();
    config.root.hidden=true;host.hidden=false;
    const shell=host.closest("#skandi-shell-root");
    if(shell)shell.scrollLeft=0;
    revealLanguage();
    if(scroll)scroll.scrollTop=0;
    find("h1").setAttribute("tabindex","-1");find("h1").focus({preventScroll:true});
  }
});
})();
