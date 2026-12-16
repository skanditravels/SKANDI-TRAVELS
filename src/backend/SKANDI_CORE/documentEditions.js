// Shared by the creator, issuing services and booking dispatch. No network calls
// here. Only the caller may load an authorized source, booking or definition.
const locales=["en","sv","no","da","fi"];
export function documentLanguage(value){
  const code=String(value||"").trim().toLowerCase().split(/[-_]/)[0];
  return ["nb","nn"].includes(code)?"no":code==="dk"?"da":code==="se"?"sv":code;
}
export function bookingLanguage(row){
  const p=row?.payload||{};
  return documentLanguage(p.documentLanguage||p.customerLanguage||p.language||p.locale||
    p.search?.language||p.cart?.language||p.search?.locale||row?.language);
}
export function chooseEdition(source,requested,strict=false){
  const base=source.language||"en",language=documentLanguage(requested)||base;
  if(language===base)return base;
  if(locales.includes(language)&&Object.hasOwn(source.translations||{},language))return language;
  if(strict)throw new Error("DOCUMENT_LANGUAGE_UNAVAILABLE");
  return base;
}
export function letterhead(data={},strict=false){
  const clean=(v,n)=>{
    if(v!=null&&(typeof v!=="string"||v.length>n||/[\x00-\x1f]/.test(v)))throw new Error("DOCUMENT_ISSUER_INVALID");
    return (v||"").trim();
  };

  const region=data.region||"INT";
  const issuer=clean(data.issuer,100),office=clean(data.office,120),contact=clean(data.contact,90),registration=clean(data.registration,16);
  if(!["US","SE","INT"].includes(region)||strict&&(
    region!=="INT"&&(!issuer||!office)||region==="US"&&!contact||
    region==="SE"&&!/^\d{6}-?\d{4}$/.test(registration)))throw new Error("DOCUMENT_ISSUER_INVALID");
  return {region,issuer,office,contact,registration:region==="SE"?registration:""};
}
// Translation content can never change permissions, source bindings, field keys,
// order, mandatory answers, jurisdiction or workflow.
export function translateDesign(d,requested){
  const language=chooseEdition(d,requested,true);
  const {translations,...base}=d;
  const t=translations?.[language];
  if(!t)return {...base,language};
  return {...base,language,title:t.title,sections:t.sections,...t.header,
    fields:d.fields.map(f=>({...f,...t.fields[f.key]}))};
}
export function localizedSchema(schema,requested){
  const {translations,...layout}=schema.layout;
  const language=chooseEdition(schema.layout,requested,true);
  const t=translations?.[language];
  if(!t)return {...schema,layout:{...layout,language}};
  const grid={},properties={};
  for(const key of schema.order){
    const copy=t.fields[key],field=schema.properties[key];
    if(!copy?.label)throw new Error("DOCUMENT_TRANSLATION_INCOMPLETE");
    properties[key]={...field,label:copy.label,...(field.enum?{enum:copy.options}:{})};
    grid[key]={...layout.grid[key],group:copy.group};
  }
  return {...schema,properties,layout:{...layout,language,title:t.title,sections:t.sections,grid,
    ...(layout.header?{header:{...layout.header,...t.header}}:{})}};
}
// Only customer-visible, server-owned booking facts may enter an automatic
// confirmation. Issued or approval-bound copies take a separate path.
export function bookingEdition(def,booking,{preview=false}={}){
  if(!def?.field_schema?.layout?.creator)return null;
  const schema=def.field_schema, layout=schema.layout;
  if(!def.active||!["C01","C02"].includes(def.code)||!layout.booking||
    layout.kind!==(def.code==="C01"?"CONFIRMATION":"INVOICE")||
    def.customer_instance_access!=="SECURE_MEMBER_OR_ACCESS_CODE")throw new Error("DOCUMENT_FORM_LOCKED");
  const local=localizedSchema(schema,bookingLanguage(booking));
  if(!preview&&(def.settings?.requires_signature||def.settings?.requires_approval))throw new Error("DOCUMENT_APPROVAL_REQUIRED");
  const facts={reference:booking.booking_reference||booking.pnr||booking.cart_id||booking.booking_id,
    status:booking.status,date:booking.created_at?.slice(0,10),currency:booking.currency,total:booking.total??booking.total_amount};
  const fields=[];
  for(const key of local.order){
    const f=local.properties[key];
    if(!f.bookingSource||!f.customerVisible||!f.readOnly||!Object.hasOwn(facts,f.bookingSource)){
      if(!preview&&local.required.includes(key))throw new Error("DOCUMENT_REQUIRED_FIELDS_MISSING");
      continue;
    }
    const value=facts[f.bookingSource];
    if(value==null||value===""){
      if(local.required.includes(key))throw new Error("DOCUMENT_REQUIRED_FIELDS_MISSING");
      continue;
    }
    fields.push({key,label:f.label,text:String(value)});
  }
  if(!fields.some(f=>local.properties[f.key].bookingSource==="reference"))throw new Error("DOCUMENT_BOOKING_REQUIRED");
  return {code:def.code,version:def.template_version,layout:local.layout,fields};
}
// legal_policies.sections is already revisioned JSON. One namespaced envelope
// on the first section travels with the existing content hash and audit history.
// Strip it before sending a reader the selected language or building a PDF.
export function policyEdition(row,requested){
  const root=row.sections?.[0]?.editions;
  const sections=(row.sections||[]).map(({editions,...s})=>s);
  const language=chooseEdition(root||{},requested);
  const t=root?.translations?.[language];
  return {...row,sections,language,letterhead:root?.letterhead,
    languages:[root?.language||"en",...Object.keys(root?.translations||{})],
    ...(t?{title:t.title,summary:t.summary,introduction_html:t.introductionHtml,sections:t.sections,
      toc:[],body_html:"",body_plain_text:""}:{})};
}
export function policyLabel(row,language){
  const index=row.edition_index;
  const v=index?.[documentLanguage(language)];
  return v?.title?{...row,title:v.title,summary:v.summary}:row;
}

export function editionHtml({code,version,layout,fields},includeTitle=false){
  const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const h=layout.letterhead||{};
  return `<section lang="${esc(layout.language)}" style="font:14px/1.4 Arial;color:#022e64;background:white;padding:20px;border-bottom:1px solid #bdc9d6">
    ${includeTitle?`<h1>${esc(layout.title)}</h1>`:""}<small>${esc(code)} · v${esc(version)} · ${esc(layout.language.toUpperCase())}</small>
    ${layout.sections.map((s,i)=>`<div style="${s.format==="break"?"break-before:page":""}">${s.format==="paragraph"?"":`<h3>${s.format==="heading"||layout.style==="letter"?"":(i+1)+". "}${esc(s.title)}</h3>`}<p style="white-space:pre-line">${esc(s.body)}</p></div>`).join("")}
    <div style="display:grid;grid-template-columns:repeat(12,1fr)">${fields.map(f=>`<div style="grid-column:span ${Number(layout.grid?.[f.key]?.width)||12};border:1px solid #bdc9d6;padding:7px"><small>${esc(f.label)}</small><br>${esc(f.text)}</div>`).join("")}</div>
    <small>${esc([h.issuer,h.office,h.registration,h.contact].filter(Boolean).join(" · "))}</small></section>`;
}
