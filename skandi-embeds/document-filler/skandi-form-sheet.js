// Presentation only. Staff and member controllers create and validate their own inputs.
// Callers must pass the fields visible to this viewer, in their pinned order.
(()=>{
"use strict";
const names={BLANK:"Printable form",REPORT:"Incident report",FORM:"Form",AGREEMENT:"Agreement"};
const applies=layout=>!!layout&&(layout.style?layout.style==="form":Object.hasOwn(names,layout.kind));
function part(tag,style,value){
  const el=document.createElement(tag);
  el.className="sf-"+style;
  if(value)el.textContent=value;
  return el;
}
const brandKeys={travels:["SKANDI Travels","skandiNavySide"],group:["SKANDI Group","groupNavy"],altea:["ALTEA","alteaNavy"],riaintra:["RIA INTRA","riaNavy"],eos:["EOS ALTEA","eosNavy"],collection:["SKANDI Collection","collectionWaveNavy"],club:["SKANDI Club","clubPremium"],store:["The Store","storeNavy"],voy:["VOY","voyBySkNavy"]};
let logos={};
function applyLogo(box){
  const [label,key]=brandKeys[box.dataset.brand]||brandKeys.travels;
  const src=logos[key]||(key==="skandiNavySide"?logos.customerHeader:"");
  if(typeof src!=="string"||!src.startsWith("https://")||box.querySelector("img")?.src===src)return;
  const img=document.createElement("img");img.alt=label;
  img.onload=()=>{if(box.dataset.brand===undefined||brandKeys[box.dataset.brand]?.[1]===key)box.replaceChildren(img);};
  img.src=src;
}
window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.data?.source!=="SKANDI_WIX_PARENT")return;
  const {type,payload}=e.data;
  const assets=type==="SKANDI_MASTER_CONFIG"?payload?.brand?.assets:type==="SKANDI_MASTER_ASSETS"?payload:null;
  if(!assets?.logos)return;
  logos={...logos,...assets.logos};
  document.querySelectorAll(".sf-brand").forEach(applyLogo);
});
function letterhead(layout){
  return layout.letterhead||(layout.brand?layout:null);
}
function decorate(headHost,footHost,{layout,number,version,date,mode=""}){
  const h=letterhead(layout);
  if(!h||!headHost||!footHost)return;
  const label=(brandKeys[h.brand]||brandKeys.travels)[0],brand=part("div","brand",label);
  brand.dataset.brand=h.brand||"travels";applyLogo(brand);
  const top=part("div","letterhead");
  const legal=layout.issuerDetails||h;
  const labels=({
    sv:["Dokumentstyrning","Dokument-ID","Version","Gäller från","Ansvarig","Klassificering","Referens","Mottagare","Giltigt till","Godkänd av","Uppdaterad"],
    no:["Dokumentstyring","Dokument-ID","Versjon","Gyldig fra","Ansvarlig","Klassifisering","Referanse","Mottaker","Gyldig til","Godkjent av","Oppdatert"],
    da:["Dokumentstyring","Dokument-ID","Version","Gældende fra","Ansvarlig","Klassifikation","Reference","Modtager","Udløber","Godkendt af","Opdateret"],
    fi:["Asiakirjan hallinta","Asiakirjan tunnus","Versio","Voimassa alkaen","Omistaja","Luokitus","Viite","Vastaanottaja","Voimassa asti","Hyväksyjä","Päivitetty"]
  })[layout.language]||["Document control","Document ID","Version","Effective date","Owner","Classification","Reference","Recipient","Expires","Approved by","Last updated"];
  const office=part("div","office");
  const identityLine=[number,version&&"v"+version,date].filter(Boolean).join("  /  ");
  if(identityLine)office.append(part("b","identity",identityLine));
  const contact=h.contact||legal.contact||legal.issuer||h.owner;
  if(contact)office.append(part("div","contact",contact));
  top.append(brand,office);
  headHost.classList.add("sf-letter-wrap");headHost.replaceChildren(top);
  if(h.recipient?.trim()){
    const recipient=part("div","recipient");
    recipient.append(part("b","cap",labels[7]),part("div","routing-value",h.recipient.trim()));
    headHost.append(recipient);
  }
  const record=part("section","control");
  record.append(part("strong","control-title",labels[0]));
  const values=[number,version,date,h.owner,h.confidential||layout.style==="record"?"Confidential":h.classification,
    h.reference,null,layout.expiresOn||layout.release?.expiresOn,h.approvedBy,h.updatedAt?.slice(0,10)];
  values.forEach((v,i)=>{
    if(!String(v??"").trim())return;
    const row=part("div","routing-row");
    row.append(part("span","routing-key",labels[i+1]),part("span","routing-value",String(v)));
    record.append(row);
  });
  const host=headHost.closest(".sf-sheet,.dc-sheet,.controlled-policy-sheet,.sf-record");
  if(host){
    host.classList.toggle("sf-certificate",layout.profile==="certificate"&&layout.style==="letter");
    const size=Number(legal.fontSize);
    if(size>=9&&size<=16)host.style.setProperty("--sf-body",size+"pt");
    else host.style.removeProperty("--sf-body");
  }
  const footer=part("div","letter-footer");
  const identity=[legal.issuer,legal.region!=="INT"&&legal.region,legal.office,legal.registration,legal.registeredContact||legal.contact,h.footerText].filter(Boolean).join(" · ");
  const copy=part("div","footer-copy",identity||(h.footerStyle==="minimal"?"":label+(h.owner?" · "+h.owner:"")));
  footer.append(copy);
  if(h.footerStyle==="group"){
    const member=part("div","member");member.append(part("b","cap",h.brand==="group"?"Group identification":"Member of"));
    const mark=part("div","brand","SKANDI Group");mark.dataset.brand="group";applyLogo(mark);member.append(mark);footer.append(member);
  }
  const line=part("div","letter-page");line.append(part("span","code",number),part("span","copy",mode));
  footHost.classList.add("sf-letter-foot");footHost.replaceChildren(footer,line);
  if(record.childElementCount>1)footHost.prepend(record);
}
function decorateRecord(host,options){
  if(!options.layout?.letterhead)return;
  const top=part("div","letter-wrap"),foot=part("div","letter-foot");
  host.classList.add("sf-record");host.prepend(top);host.append(foot);
  decorate(top,foot,{...options,date:options.layout.release?.effectiveDate});
}
function groupRows(fields,layout){
  const groups=[];
  let group,row;
  for(const field of fields){
    const cell=layout.grid?.[field.key]||field;
    const title=cell.group||"Details";
    if(!group||title!==group.title){
      group={title,rows:[]};groups.push(group);row=null;
    }
    const width=[2,3,4,6,8,9,12].includes(cell.width)?cell.width:12;
    if(!row||row.used+width>12){row={used:0,cells:[]};group.rows.push(row);}
    row.cells.push({field,cell,width});row.used+=width;
  }
  return groups;
}
function preview(field,cell){
  const el=part("div","sample");
  el.append(part("b","label",(field.label||"Field")+(field.required?" *":"")));
  const hint=field.type==="choice"?field.options.join("   /   "):field.type==="boolean"?"Yes   /   No":
    field.type==="date"?"YYYY-MM-DD":field.source?"From booking":cell.box==="signature"?"Signature and date":"";
  el.append(part("span","hint",hint));
  return el;
}
function mount(host,{layout,title,number,version,fields,sections=[],mode="",answer=preview}){
  const h=layout.header||layout;
  const selected=letterhead(layout);
  const sheet=part("article","sheet");
  if(answer===preview)sheet.classList.add("sf-preview");
  const top=part("div","top"),brand=part("div","brand","SKANDI TRAVELS"),id=part("div","ref");
  const copy=({sv:["Fylls i av","Skickas till","Obligatoriska fält","Konfidentiellt"],no:["Fylles ut av","Sendes til","Obligatoriske felt","Konfidensielt"],da:["Udfyldes af","Sendes til","Obligatoriske felter","Fortroligt"],fi:["Täyttäjä","Palautus","Pakolliset kentät","Luottamuksellinen"]})[layout.language]||["To be completed by","Return to","Required fields","Confidential"];
  brand.dataset.brand=selected?.brand||"travels";
  applyLogo(brand);
  const ref=[number,version&&"Version "+version].filter(Boolean).join("   /   ");
  id.append(part("b","number",ref||names[layout.kind]));
  if(h.confidential)id.append(part("span","privacy",copy[3]));
  top.append(brand,id);
  const header=part("div","summary");
  const who=part("div","party"),purpose=part("div","purpose"),destination=part("div","route");
  who.append(part("b","cap",copy[0]),part("span","value",h.completedBy||(layout.booking?"Booking member":layout.kind==="BLANK"?"Form recipient":"Staff")));
  purpose.append(part("div","title",title||names[layout.kind]));
  if(h.instructions)purpose.append(part("p","instructions",h.instructions));
  if(fields.some(f=>f.required))purpose.append(part("b","required","* "+copy[2]));
  destination.append(part("b","cap",copy[1]),part("span","value",h.returnTo||(layout.booking?"Travel documents":layout.kind==="BLANK"?"Issuing department":"Document Control")));
  header.append(who,purpose,destination);
  let headHost,footHost;
  if(selected){
    sheet.classList.add("sf-letter-sheet");
    const band=part("div","letter-band",(brandKeys[selected.brand]||brandKeys.travels)[0].toUpperCase()+"  |  "+(names[layout.kind]||layout.kind||"Document").toUpperCase());
    headHost=part("div","letter-wrap");footHost=part("div","letter-foot");
    sheet.append(band,headHost,header);
  }else sheet.append(top,header);
  // Use the stable section anchor, never a translated heading or a row index.
  const slots=new Map(),fallback=layout.kind==="AGREEMENT"?"start":"end";
  const targets=new Set(sections.map(s=>s.anchor).filter(Boolean));
  for(const field of fields){
    const slot=(layout.grid?.[field.key]||field).afterSection;
    const key=targets.has(slot)||slot==="start"||slot==="end"?slot:fallback;
    if(!slots.has(key))slots.set(key,[]);
    slots.get(key).push(field);
  }
  let groupIndex=0;
  function addFields(slot){
    for(const g of groupRows(slots.get(slot)||[],layout)){
      const section=part("section","group");
      const label=String(++groupIndex).padStart(2,"0");
      section.setAttribute("aria-label",label+" "+g.title);
      const track=part("div","track");
      track.append(part("div","group-title",g.title));
      for(const row of g.rows){
        const line=part("div","line");
        for(const {field,cell,width} of row.cells){
          const box=part("div","cell");
          box.dataset.fieldKey=field.key;
          box.style.flexGrow=String(width);
          if(cell.box==="long"||cell.box==="signature")box.classList.add("sf-"+cell.box);
          box.append(answer(field,cell));line.append(box);
        }
        track.append(line);
      }
      section.append(part("div","index",label),track);sheet.append(section);
    }
  }
  addFields("start");
  let sectionNumber=0;
  for(const [i,s] of sections.entries()){
    if(!s.standalone||s.format!=="paragraph")sectionNumber++;
    const block=part("div","prose");
    if(s.anchor)block.dataset.reference=s.anchor;
    if(i&&s.format==="break")block.classList.add("sf-break");
    if(s.format!=="paragraph")block.append(part("strong","heading",(s.format==="heading"?"":sectionNumber+". ")+(s.title||"")));
    if(s.bodyHtml){const content=part("div","rich-content");content.innerHTML=richHtml(s.bodyHtml);block.append(content);}
    else block.append(part("p","instructions",s.body));
    sheet.append(block);
    if(s.anchor)addFields(s.anchor);
  }
  addFields("end");
  const footer=part("div","foot");
  footer.append(part("span","code",ref),part("span","copy",mode));
  if(selected){sheet.append(footHost);decorate(headHost,footHost,{layout,number,version,date:layout.effectiveDate,mode});}
  else sheet.append(footer);
  host.replaceChildren(sheet);
}
// Policies use their canonical brand, owner, category and audience. Never include
// staff identities, example company registration values or private routing notes.
function decoratePolicy(headHost,footHost,policy){
  const internal=policy.scope==="internal",brand=String(policy.brand||"").toUpperCase()==="ALTEA"?"altea":"travels";
  const layout={kind:"POLICY",language:policy.language||policy.editions?.language,letterhead:{...policy.letterhead,...policy.editions?.letterhead,brand,footerStyle:"standard",owner:policy.owner||"Legal / Compliance",
    approvedBy:[internal&&policy.approvedBySkId,policy.approvedByName].filter(Boolean).join(" · "),updatedAt:policy.updatedAt,
    classification:internal?"Internal Use Only":"External Publication",reference:policy.category||""}};
  decorate(headHost,footHost,{layout,number:policy.documentId,version:policy.version,date:policy.effectiveDate,
    mode:internal?"Internal Use Only":"External Publication"});
  const band=part("div","letter-band",(brandKeys[brand]||brandKeys.travels)[0].toUpperCase()+"  |  "+(internal?"INTERNAL POLICY":"PUBLIC POLICY"));
  headHost.prepend(band);
  const languages={en:"English",sv:"Svenska",no:"Norsk",da:"Dansk",fi:"Suomi"};
  if(policy.languages?.length>1){
    const input=part("select","read-language");
    input.id="readEdition";input.setAttribute("aria-label","Document language");
    for(const code of policy.languages){
      if(Object.hasOwn(languages,code))input.add(new Option(languages[code],code,false,policy.language===code));
    }
    headHost.append(input);
  }
  if(policy.downloadError)headHost.append(part("p","instructions","PDF unavailable. The published text is below."));
}
// Inert, allowlisted document markup. Keep imported images self-contained;
// allow existing HTTPS policy images only in the explicitly selected read view.
const blockTypes={blockquote:["note","important"],ul:["checklist"],table:["columns","facts"],p:["caption","signature"]};
const richTags=new Set("p div span br b strong i em u s del sub sup a blockquote pre code ul ol li hr h1 h2 h3 h4 h5 h6 table thead tbody tfoot tr th td caption img".split(" "));
const richBlocked=new Set("script style iframe object embed form input button textarea select meta link base svg math template video audio source picture".split(" "));
const richImage=s=>typeof s==="string"&&s.length<=100000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
function richHtml(value,allowExternal=false){
  const template=document.createElement("template");template.innerHTML=String(value||"");
  for(const el of [...template.content.querySelectorAll("*")]){
    const tag=el.localName;
    if(el.namespaceURI!=="http://www.w3.org/1999/xhtml"||richBlocked.has(tag)){el.remove();continue;}
    if(!richTags.has(tag)){el.replaceWith(...el.childNodes);continue;}
    const a=Object.fromEntries([...el.attributes].map(x=>[x.name,x.value]));
    for(const attr of [...el.attributes])el.removeAttribute(attr.name);
    if(blockTypes[tag]?.includes(a["data-block"]))el.dataset.block=a["data-block"];
    if(tag==="a"&&a.href&&!/[\x00-\x20\\]/.test(a.href)&&(/^(?:https?:\/\/|mailto:|tel:|#)/i.test(a.href)||/^\/(?!\/)/.test(a.href))){
      el.setAttribute("href",a.href);if(/^https?:/i.test(a.href))el.setAttribute("target","_blank");el.setAttribute("rel","noopener noreferrer");
    }
    if(["td","th"].includes(tag))for(const key of ["colspan","rowspan"])if(/^[1-9]\d?$/.test(a[key]||""))el.setAttribute(key,a[key]);
    if(tag==="img"){
      if(!richImage(a.src)&&!(allowExternal&&/^https:\/\/[^\x00-\x20\\]+$/i.test(a.src||"")&&(a.src||"").length<=2000)){el.replaceWith(document.createTextNode(a.alt||""));continue;}
      el.setAttribute("src",a.src);el.setAttribute("alt",(a.alt||"").slice(0,160));
      el.setAttribute("data-width",["25","50","75","100"].includes(a["data-width"])?a["data-width"]:"100");
    }
  }
  return template.innerHTML;
}
// Keep local jumps inside the current sheet, including when hosted in a Wix iframe.
document.addEventListener("click",e=>{
  const link=e.target.closest?.('a[href^="#ref-"]');
  const sheet=link?.closest(".sf-sheet,.dc-sheet,.controlled-policy-sheet,.sf-record");
  if(!sheet)return;
  e.preventDefault();
  const anchor=link.getAttribute("href").slice(1);
  const target=[...sheet.querySelectorAll("[data-reference]")].find(n=>n.dataset.reference===anchor);
  if(target){
    target.scrollIntoView({block:"start",inline:"nearest"});
    target.setAttribute("tabindex","-1");target.focus({preventScroll:true});
  }
});
window.SkandiForm=Object.freeze({refreshLogos:host=>host.querySelectorAll(".sf-brand").forEach(applyLogo),applies,mount,decorate,decorateRecord,decoratePolicy,richHtml,richImage});
})();
