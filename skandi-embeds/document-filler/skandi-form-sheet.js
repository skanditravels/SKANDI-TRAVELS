// Presentation only. Staff and member controllers create and validate their own inputs.
// Callers must pass the fields visible to this viewer, in their pinned order.
(()=>{
"use strict";
const names={BLANK:"Printable form",REPORT:"Incident report",FORM:"Form",AGREEMENT:"Agreement"};
const applies=layout=>!!layout&&Object.hasOwn(names,layout.kind);
function part(tag,style,value){
  const el=document.createElement(tag);
  el.className="sf-"+style;
  if(value)el.textContent=value;
  return el;
}
let logo="";
function applyLogo(box){
  if(!logo||box.querySelector("img"))return;
  const img=document.createElement("img");
  img.alt="SKANDI Travels";
  img.onload=()=>{box.replaceChildren(img);};
  img.src=logo;
}
window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.data?.source!=="SKANDI_WIX_PARENT")return;
  const {type,payload}=e.data;
  const assets=type==="SKANDI_MASTER_CONFIG"?payload?.brand?.assets:type==="SKANDI_MASTER_ASSETS"?payload:null;
  const src=assets?.logos?.skandiNavySide||assets?.logos?.customerHeader;
  if(typeof src!=="string"||!src.startsWith("https://"))return;
  logo=src;
  document.querySelectorAll(".sf-brand").forEach(applyLogo);
});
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
  const sheet=part("article","sheet");
  if(answer===preview)sheet.classList.add("sf-preview");
  const top=part("div","top"),brand=part("div","brand","SKANDI TRAVELS"),id=part("div","ref");
  applyLogo(brand);
  const ref=[number,version&&"Version "+version].filter(Boolean).join("   /   ");
  id.append(part("b","number",ref||names[layout.kind]));
  if(h.confidential)id.append(part("span","privacy","Confidential"));
  top.append(brand,id);
  const header=part("div","summary");
  const who=part("div","party"),purpose=part("div","purpose"),destination=part("div","route");
  who.append(part("b","cap","To be completed by"),part("span","value",h.completedBy||(layout.booking?"Booking member":layout.kind==="BLANK"?"Form recipient":"Staff")));
  purpose.append(part("div","title",title||names[layout.kind]));
  if(h.instructions)purpose.append(part("p","instructions",h.instructions));
  if(fields.some(f=>f.required))purpose.append(part("b","required","* Required fields"));
  destination.append(part("b","cap","Return to"),part("span","value",h.returnTo||(layout.booking?"Travel documents":layout.kind==="BLANK"?"Issuing department":"Document Control")));
  header.append(who,purpose,destination);
  sheet.append(top,header);
  const prose=()=>{
    for(const [i,s] of sections.entries()){
      const block=part("div","prose");
      block.append(part("strong","heading",(i+1)+". "+s.title),part("p","instructions",s.body));
      sheet.append(block);
    }
  };
  if(layout.kind!=="AGREEMENT")prose();
  for(const [i,g] of groupRows(fields,layout).entries()){
    const section=part("section","group");
    const label=String(i+1).padStart(2,"0");
    section.setAttribute("aria-label",label+" "+g.title);
    const track=part("div","track");
    track.append(part("div","group-title",g.title));
    for(const row of g.rows){
      const line=part("div","line");
      for(const {field,cell,width} of row.cells){
        const box=part("div","cell");
        box.style.flexGrow=String(width);
        if(cell.box==="long"||cell.box==="signature")box.classList.add("sf-"+cell.box);
        box.append(answer(field,cell));line.append(box);
      }
      track.append(line);
    }
    section.append(part("div","index",label),track);sheet.append(section);
  }
  if(layout.kind==="AGREEMENT")prose();
  const footer=part("div","foot");
  footer.append(part("span","code",ref),part("span","copy",mode));
  sheet.append(footer);host.replaceChildren(sheet);
}
window.SkandiForm=Object.freeze({applies,mount});
})();
