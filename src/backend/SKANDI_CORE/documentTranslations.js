// Private review evidence for authored language editions. Derive from normalized
// saved content only. Never trust a client label, reviewer ID, timestamp or hash.
import { createHash } from "crypto";

const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const plain=value=>String(value??"").replace(/<[^>]+>/g," ").replace(/&nbsp;|\u00a0/g," ").trim();
const paragraphs=html=>String(html||"").split(/<\/(?:p|li|tr|div)>|<br\s*\/?>|\r?\n/gi).map(plain).filter(Boolean);
const allowed=["en","sv","no","da","fi"];

const protectedNames=["SKANDI Travels","SKANDI Group","SKANDI Club","RIAINTRA","ALTEA","DocuNet","The Store","VOY"];
function visibleText(value){
  return String(value??"").replace(/<[^>]+>/g," ").replace(/&nbsp;|\u00a0/g," ").replace(/\s+/g," ").trim();
}
export function missingTerms(source,target){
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

function evidence(d,language){
  const translation=d.translations[language],items={};
  function pair(key,original,localized,context=null,html=false){
    const valid=value=>html?!!plain(value)||/<img\b/i.test(value):!!String(value??"").trim();
    const missing=Array.isArray(original)?
      !Array.isArray(localized)||original.length!==localized.length||localized.some(v=>!valid(v))||original.some(v=>!valid(v)):
      !valid(original)||!valid(localized);
    const entry={source:digest([d.language||"en",language,original,context]),target:digest(localized??""),missing};
    const terms=missingTerms(original,localized);
    if(terms.length)entry.terms=terms;
    if(html){
      const list=sentences(original);
      if(list.length>0&&list.length<=150)entry.sentences=list.map(digest);
      const parts=paragraphs(original);
      if(parts.length>1&&parts.length<=120)entry.paragraphs=parts.map(digest);
    }
    items[key]=entry;
  }
  pair("title",d.title,translation.title);
  if(d.kind==="POLICY"){
    if(d.summary)pair("summary",d.summary,translation.summary);
    if(plain(d.introductionHtml)||/<img\b/i.test(d.introductionHtml))pair("intro",d.introductionHtml,translation.introductionHtml,null,true);
  }else{
    for(const name of ["instructions","completedBy","returnTo"])if(d[name])
      pair("header/"+name,d[name],translation.header?.[name]);
    for(const field of d.fields){
      const key="field/"+field.key+"/",copy=translation.fields?.[field.key];
      pair(key+"label",field.label,copy?.label,[field.type,field.source,field.audience,field.required]);
      if(field.group)pair(key+"group",field.group,copy?.group);
      if(field.type==="choice")pair(key+"options",field.options,copy?.options);
    }
  }
  function visit(source,target){
    for(const [i,s] of source.entries()){
      const t=target?.[i],key="section/"+(s.id||s.reviewId||i)+"/";
      if(s.repeat&&d.kind!=="POLICY"){
        pair(key+"title",s.title,t?.title,[s.repeat,s.when||null]);
        continue;
      }
      if(s.format!=="paragraph")pair(key+"title",s.title,t?.title);
      const body=s.bodyHtml??s.body;
      if(d.kind!=="POLICY"||plain(body)||/<img\b/i.test(body))
        pair(key+"body",body,t?.bodyHtml??t?.body,s.when||null,true);
      if(s.children?.length)visit(s.children,t?.children);
    }
  }
  visit(d.sections,translation.sections);
  return items;
}

// Work on one exact edition without requiring other languages to be ready.
export function reviewEditions(design,previous={},approve=[],actor="",inherited=false){
  const languages=Object.keys(design.translations||{});
  if(!Array.isArray(approve)||approve.some(key=>!allowed.includes(key)||!languages.includes(key))||
    (approve.length&&!actor&&!inherited))throw Error("DOCUMENT_TRANSLATION_REVIEW");
  const reviews={},report={};
  for(const code of languages){
    const items=evidence(design,code),prior=previous?.[code],keys=Object.keys(items);
    const incomplete=keys.some(key=>items[key].missing);
    // Incomplete legacy text is visible for repair, never grandfathered as approved.
    if(approve.includes(code)&&!(inherited&&incomplete)){
      if(incomplete)throw Error("DOCUMENT_TRANSLATION_INCOMPLETE");
      if(!inherited&&keys.some(key=>items[key].terms))throw Error("DOCUMENT_PROTECTED_TERMS");
      reviews[code]={by:actor,at:inherited?"":new Date().toISOString(),items};
    }else if(prior)reviews[code]=prior;
    const stamp=reviews[code],flags={},paragraphChanges={},sentenceChanges={};
    let approved=0,filled=0,changed=0;
    for(const key of keys){
      const item=items[key],old=stamp?.items?.[key];
      if(!item.missing)filled++;
      const outdated=old&&old.source!==item.source;
      if(outdated)changed++;
      if(outdated&&old.sentences&&item.sentences)sentenceChanges[key]=sentenceDelta(old.sentences,item.sentences);
      if(outdated&&old.paragraphs&&item.paragraphs){
        paragraphChanges[key]=item.paragraphs.flatMap((hash,i)=>old.paragraphs[i]===hash?[]:[i]);
      }
      const flag=item.missing?"missing":outdated?"outdated":!old||old.target!==item.target?"review":"approved";
      flags[key]=flag;
      if(flag==="approved")approved++;
    }
    const state=incomplete?"incomplete":changed?"outdated":approved===keys.length?"approved":"review";
    report[code]={state,total:keys.length,filled,approved,changed,flags,paragraphChanges,sentenceChanges,
      by:stamp?.by||"",at:stamp?.at||""};
  }
  return {reviews,report};
}

export function requireReviewedEditions(design,reviews){
  const {report}=reviewEditions(design,reviews);
  for(const entry of Object.values(report)){
    if(entry.state==="incomplete")throw Error("DOCUMENT_TRANSLATION_INCOMPLETE");
    if(entry.state!=="approved")throw Error("DOCUMENT_TRANSLATION_REVIEW");
  }
}
