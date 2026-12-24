import { travelsMark } from "backend/SKANDI_CORE/documentArtwork";
// PDFKit and html-to-text are existing site dependencies. No external rendering service receives answers.
import PDFDocument from "pdfkit";
import { checkSectionReferences, renderRichSection } from "backend/SKANDI_CORE/documentRich";
import SVGtoPDF from "svg-to-pdfkit";
import { convert } from "html-to-text";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import * as https from "https";
import { storageCreateSignedReadUrl, storageUploadBase64Object, storageGetPublicUrl } from "backend/SKANDI_CORE/supabaseServer";

const bucket="docunet-controlled";
const prefix="supabase://"+bucket+"/policies/";
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const safeId=value=>String(value || "").toLowerCase().replace(/[^a-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,120);
function printable(value) {
  const text=String(value??"").normalize("NFC").replace(/\u02bc/g,"’").replace(/\r\n?/g,"\n").replace(/\t/g,"    ");
  // Built-in Helvetica uses WinAnsi. Refuse to issue text with silently substituted characters.
  if (/[^\n\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u.test(text)) {
    throw new Error("DOCUMENT_PDF_FONT_UNSUPPORTED");
  }
  return text;
}

// Approved logo paths match the master-page brand asset catalogue. No caller-supplied URL.
const letterheadBrands=Object.freeze({
  travels:["SKANDI Travels","SKANDI_TRAVELS-NAVY-SIDE-WAVE.svg"],
  group:["SKANDI Group","SKANDI_GROUP-NAVY.svg"],
  altea:["ALTEA","ALTEA_LOGO-NAVY.svg"],
  riaintra:["RIA INTRA","RIAINTRA-NAVY.svg"],
  eos:["EOS ALTEA","ALTEAEOS_LOGO-NAVY.svg"],
  collection:["SKANDI Collection","SKANDI_COLLECTION-NAV-WAVE.svg"],
  club:["SKANDI Club","SKANDI-CLUB__club-premium-travel-logo__2172x724.png"],
  store:["The Store","THE_STORE_NAVY.svg"],
  voy:["VOY","VOY-NAVY-BY_SKANDI.svg"]
});
async function approvedLogo(key){
  const entry=letterheadBrands[key];
  if(!Object.hasOwn(letterheadBrands,key)||!entry)throw new Error("CREATOR_LETTERHEAD");
  const {publicUrl}=await storageGetPublicUrl({bucket:"skandi-public-assets",path:"logos/"+entry[1]});
  const bytes=await new Promise((resolve,reject)=>{
    const request=https.get(publicUrl,res=>{
      if(res.statusCode!==200){res.resume();reject(new Error("DOCUMENT_BRAND_ASSET_UNAVAILABLE"));return;}
      const chunks=[];let total=0;
      res.on("data",chunk=>{total+=chunk.length;if(total>2000000){res.destroy(new Error("DOCUMENT_BRAND_ASSET_TOO_LARGE"));return;}chunks.push(chunk);});
      res.on("end",()=>resolve(Buffer.concat(chunks)));
      res.on("error",reject);res.on("aborted",()=>reject(new Error("DOCUMENT_BRAND_ASSET_UNAVAILABLE")));
    });
    request.on("error",reject);request.setTimeout(10000,()=>request.destroy(new Error("DOCUMENT_BRAND_ASSET_UNAVAILABLE")));
  });
  if(entry[1].endsWith(".png")){
    if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
    return {label:entry[0],png:bytes};
  }
  const svg=bytes.toString("utf8");
  // Existing brand SVGs may contain embedded PNG/JPEG artwork. Allow only local
  // fragment references and bounded, self-contained raster data; never read files
  // or resolve a URL supplied by the SVG or a document author.
  if(!/<svg[\s>]/i.test(svg)||/<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|@import/i.test(svg))
    throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
  for(const match of svg.matchAll(/(?:href|src)\s*=\s*(["'])([\s\S]*?)\1/gi)){
    const value=match[2].replace(/\s+/g,"");
    if(!/^#[A-Za-z0-9_.:-]+$/.test(value)&&!rasterData(value))throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
  }
  const withoutLocal=svg.replace(/url\(\s*(["']?)#[A-Za-z0-9_.:-]+\1\s*\)/gi,"");
  if(/url\(/i.test(withoutLocal))throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
  return {label:entry[0],svg};
}
function rasterData(value){
  return typeof value==="string"&&value.length<=2000000&&/^data:image\/(?:png|jpe?g);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value);
}
const logoImages=new WeakMap();
function drawLogo(doc,asset,x,y,width,height){
  let cache=logoImages.get(doc);
  if(!cache){cache=new Map();logoImages.set(doc,cache);}
  const openImage=doc.openImage;
  const cached=(key,source)=>{
    if(!cache.has(key))cache.set(key,openImage.call(doc,source));
    return cache.get(key);
  };
  doc.save();
  try{
    if(asset.png)doc.image(cached(asset,asset.png),x,y,{fit:[width,height],align:"left",valign:"center"});
    else {
      // SVG-to-PDFKit calls openImage for every embedded image. Reuse the
      // decoded PDF image object and prevent any local-path resolution.
      doc.openImage=function(source){
        if(!rasterData(source))throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
        return cached(source,source);
      };
      SVGtoPDF(doc,asset.svg,x,y,{width,height,preserveAspectRatio:"xMinYMid meet",
        imageCallback:link=>{
          const source=String(link).replace(/\s+/g,"");
          if(!rasterData(source))throw new Error("DOCUMENT_BRAND_ASSET_INVALID");
          return source;
        },
        documentCallback:()=>{throw new Error("DOCUMENT_BRAND_ASSET_INVALID");},
        warningCallback:message=>{if(/failed to open image|does not look like a valid SVG|can't be rendered/i.test(message))
          throw new Error("DOCUMENT_BRAND_ASSET_INVALID");}
      });
    }
  }finally{doc.openImage=openImage;doc.restore();}
}
function sectionNumbers(sections){
  const counters=[];
  return sections.map((s,i)=>{
    const depth=Math.min(11,Math.max(0,Number(s.depth)||0),counters.length);
    // Free-standing inserts do not consume the next clause number. Keep
    // existing paragraph numbering and any parent with nested subsections.
    if(s.standalone&&s.format==="paragraph"&&!(sections[i+1]?.depth>depth))return {...s,depth,number:""};
    counters[depth]=(counters[depth]||0)+1;counters.length=depth+1;
    return {...s,depth,number:counters.join(".")};
  });
}
const controlLabels={
  en:["Document control","Owner","Classification","Reference","Recipient","Expires"],
  sv:["Dokumentstyrning","Ansvarig","Klassificering","Referens","Mottagare","Giltigt till"],
  no:["Dokumentstyring","Ansvarlig","Klassifisering","Referanse","Mottaker","Gyldig til"],
  da:["Dokumentstyring","Ansvarlig","Klassifikation","Reference","Modtager","Udløber"],
  fi:["Asiakirjan hallinta","Omistaja","Luokitus","Viite","Vastaanottaja","Voimassa asti"]
};
function letterheadGeometry(doc,head){
  const w=doc.page.width-108,side=w-184;
  const contact=printable(head.contact||head.issuer||head.owner||letterheadBrands[head.brand][0]);
  const summary=printable([head.number,head.version&&"v"+head.version,head.date].filter(Boolean).join("   /   "));
  const contactH=doc.font("Helvetica").fontSize(8.5).heightOfString(contact,{width:side,lineGap:1});
  const summaryH=doc.font("Helvetica-Bold").fontSize(8.5).heightOfString(summary,{width:side,lineGap:1});
  const rule=Math.max(100,51+contactH+summaryH);
  if(rule>168)throw new Error("DOCUMENT_LETTERHEAD_CONTACT_TOO_LONG");
  const footer=printable(head.footerText||(head.footerStyle==="minimal"?"":letterheadBrands[head.brand][0]+(head.owner?" · "+head.owner:"")));
  doc.font("Helvetica").fontSize(7.6);
  if(doc.heightOfString(footer,{width:head.footerStyle==="group"?w-128:w,lineGap:1})>48)throw new Error("DOCUMENT_LETTERHEAD_FOOTER_TOO_LONG");
  const recipient=printable(head.recipient).trim();
  const extra=recipient?20+doc.fontSize(9).heightOfString(recipient,{width:w,lineGap:1}):0;
  if(extra>270)throw new Error("DOCUMENT_LETTERHEAD_ROUTING_TOO_LONG");
  return {w,side,contact,summary,summaryH,rule,recipient,start:rule+16+extra};
}
// Keep the closing record together. Only populated values take up space.
function controlLayout(doc,head,c){
  const labels=controlLabels[head.language]||controlLabels.en;
  const items=[[c[8],head.number],[c[7],head.version],[c[9],head.date],[labels[5],head.expiresOn],
    [labels[1],head.owner],[labels[2],head.confidential?c[4]:head.classification],[labels[3],head.reference]]
    .filter(([,v])=>String(v??"").trim());
  if(!items.length)return null;
  const width=doc.page.width-108,column=(width-16)/2,rows=[];
  const type=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  for(let i=0;i<items.length;i+=2){
    const cells=items.slice(i,i+2).map(([k,v])=>[k,printable(v)]);
    const h=Math.max(...cells.map(([,v])=>type(8.5).heightOfString(v,{width:column-97,lineGap:1})))+7;
    rows.push({cells,h});
  }
  const height=rows.reduce((n,r)=>n+r.h,27);
  return {labels,rows,width,column,height};
}
function drawControl(doc,control){
  if(!control)return;
  const {labels,rows,width,column,height}=control,navy="#022e64";
  const type=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  if(doc.y+14+height>doc.page.height-doc.page.margins.bottom)doc.addPage();
  else doc.y+=14;
  let y=doc.y;
  doc.rect(54,y,width,.8).fill(navy);
  type(9,true).fillColor(navy).text(labels[0].toUpperCase(),54,y+7,{width});
  y+=23;
  for(const {cells,h} of rows){
    cells.forEach(([k,v],index)=>{
      const x=54+index*(column+16);
      type(7.5,true).fillColor("#516a86").text(k,x,y,{width:92});
      type(8.5).fillColor(navy).text(v,x+97,y,{width:column-97,lineGap:1});
    });
    y+=h;
  }
  doc.y=y;
}
function drawLetterhead(doc,head,asset,member,geo,index,count,classification,first){
  const navy="#022e64",muted="#516a86",left=54,w=geo.w,y=doc.page.height-89;
  const font=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  const c=captions[head.language]||captions.en;
  const page=c[0]+" "+(index+1)+" / "+count;
  doc.rect(0,0,doc.page.width,first?26:17).fill(navy);
  const tag=[asset.label,head.confidential?c[4]:"",classification,head.language].filter(Boolean).join("   /   ");
  if(first){
    font(8,true).fillColor("#ffffff").text(printable(tag).toUpperCase(),left,10,{width:w,height:12,ellipsis:true});
    drawLogo(doc,asset,left,37,154,40);
    if(head.brand!=="group")font(6.7,true).fillColor(navy).text("A SKANDI GROUP MEMBER",left,85,{width:168});
    font(8.5,true).fillColor(navy).text(geo.summary,left+184,37,{width:geo.side,align:"right",lineGap:1});
    font(8.5).fillColor(muted).text(geo.contact,left+184,42+geo.summaryH,{width:geo.side,align:"right",lineGap:1});
  }else{
    font(8,true).fillColor(navy).text(printable(head.issuer||asset.label),left,35,{width:w*.44,height:31,ellipsis:true});
    font(8.5).fillColor(muted).text(printable(head.title)+"  /  "+head.language.toUpperCase(),left+w*.45,35,{width:w*.55,height:31,align:"right",ellipsis:true});
  }
  doc.rect(left,first?geo.rule:71,w,.65).fill("#b1c1cf");
  if(first&&geo.recipient){
    const labels=controlLabels[head.language]||controlLabels.en;
    font(7.5,true).fillColor(muted).text(labels[4].toUpperCase(),left,geo.rule+9,{width:w});
    font(9).fillColor(navy).text(geo.recipient,left,geo.rule+22,{width:w,lineGap:1});
  }
  doc.rect(left,y,w,.65).fill("#b1c1cf");
  const footer=printable(head.footerText||(head.footerStyle==="minimal"?"":asset.label+(head.owner?" · "+head.owner:"")));
  const fw=member?w-128:w;
  font(7.6).fillColor(muted).text(footer,left,y+8,{width:fw,lineGap:1});
  if(member){
    font(7,true).fillColor(muted).text(head.brand==="group"?"GROUP IDENTIFICATION":"MEMBER OF",left+w-118,y+8,{width:118,align:"center"});
    drawLogo(doc,member,left+w-118,y+20,118,26);
  }
  font(8).fillColor(navy).text(printable([head.number,head.version&&"v"+head.version].filter(Boolean).join("  /  ")),left,doc.page.height-25,{width:w-100,ellipsis:true,height:12});
  font(8,true).fillColor(navy).text(page,left,doc.page.height-25,{width:w,align:"right",lineBreak:false});
}
function bodySize(layout,fallback=10.5){
  const size=layout.letterhead?.fontSize;
  return Number.isInteger(size)&&size>=9&&size<=16?size:fallback;
}
function sectionDestination(doc,layout,item,left,y){
  if(item?.anchor)doc.addNamedDestination((layout.language||"en")+"-"+item.anchor,"XYZ",left,y,null);
}
function richBody(doc,html,left,w,layout,section){
  const closing=section&&section===layout.sections?.at(-1)?layout.closingSpace:0;
  renderRichSection(doc,html,left,w,printable,bodySize(layout),layout.language||"en",closing);
}
function certificateTitle(doc,title,layout,left,width,y){
  if(layout.profile!=="certificate"||layout.style!=="letter")return false;
  doc.font("Helvetica-Bold").fontSize(24).fillColor("#022e64").text(title,left,y,{align:"center",width,lineGap:2});
  doc.rect(left+width*.32,doc.y+9,width*.36,1.2).fill("#af8a48");
  doc.y+=30;
  return true;
}
function renderManualBody(doc,title,layout,startY){
  const left=54,w=doc.page.width-108,navy="#022e64",ink="#27384c";
  const sections=sectionNumbers(layout.sections||[]);
  if(!certificateTitle(doc,title,layout,left,w,startY))
    doc.font("Helvetica-Bold").fontSize(18).fillColor(navy).text(title,left,startY,{width:w,lineGap:2}).moveDown(.65);
  if(layout.summary)doc.font("Helvetica").fontSize(bodySize(layout,11)).fillColor(ink).text(printable(layout.summary),left,doc.y,{width:w,lineGap:1.5,paragraphGap:6}).moveDown(.6);
  const toc=[];
  if(layout.toc&&sections.some(s=>s.format!=="paragraph")){
    doc.font("Helvetica-Bold").fontSize(15).fillColor(navy).text(({sv:"Innehåll",no:"Innhold",da:"Indhold",fi:"Sisällys"})[layout.language]||"Table of Contents",left,doc.y,{width:w}).moveDown(.5);
    for(const [idx,item] of sections.entries()){
      if(item.format==="paragraph")continue;
      const indent=Math.min(item.depth*9,75),label=printable(item.number+"  "+item.title);
      doc.font("Helvetica").fontSize(10);
      const h=Math.max(15,doc.heightOfString(label,{width:w-indent-50,lineGap:2})+6);
      if(doc.y+h>doc.page.height-doc.page.margins.bottom)doc.addPage();
      toc.push({idx,page:doc.bufferedPageRange().count-1,y:doc.y,indent,label,h});
      doc.y+=h;
    }
    doc.addPage();
  }
  if(layout.introductionHtml)richBody(doc,layout.introductionHtml,left,w,layout);
  else if(layout.introduction)doc.font("Helvetica").fontSize(bodySize(layout)).fillColor(ink).text(printable(layout.introduction),left,doc.y,{width:w,lineGap:1.5,paragraphGap:6}).moveDown(.7);
  const pageNumbers=[];
  for(const [i,item] of sections.entries()){
    const size=Math.max(bodySize(layout)+1,15-item.depth),label=sectionHeading(item,item.number,layout);
    if(item.format==="break"&&i)doc.addPage();
    doc.font("Helvetica-Bold").fontSize(size);
    if(doc.y+doc.heightOfString(label,{width:w,lineGap:2})+36>doc.page.height-doc.page.margins.bottom)doc.addPage();
    sectionDestination(doc,layout,item,left,doc.y);
    pageNumbers.push(doc.bufferedPageRange().count);
    doc.addNamedDestination((layout.language||"en")+"-section-"+i,"XYZ",left,doc.y,null);
    if(label)doc.fillColor(navy).text(label,left,doc.y,{width:w,lineGap:2}).moveDown(.3);
    if(item.bodyHtml)richBody(doc,item.bodyHtml,left,w,layout,layout.sections[i]);
    else if(item.body)doc.font("Helvetica").fontSize(bodySize(layout)).fillColor(ink).text(printable(item.body),left,doc.y,{width:w,lineGap:1.5,paragraphGap:6});
    doc.moveDown(.7);
  }
  const endY=doc.y;
  for(const [i,row] of toc.entries()){
    doc.switchToPage(row.page);
    doc.font("Helvetica").fontSize(10).fillColor(navy).text(row.label,left+row.indent,row.y,{width:w-row.indent-50,lineGap:2});
    doc.font("Helvetica-Bold").fontSize(10).text(String(pageNumbers[row.idx]),left+w-42,row.y,{width:42,align:"right",lineBreak:false});
    doc.goTo(left+row.indent,row.y,w-row.indent,row.h,(layout.language||"en")+"-section-"+row.idx);
  }
  if(toc.length)doc.switchToPage(doc.bufferedPageRange().count-1);
  doc.y=endY;
}
const captions={
  en:["Page","Completed by","Return to","Required fields","Confidential","Yes","No","Version","Document ID","Effective date","Applies to","Form","Agreement","Incident report","Printable form","Details","Internal staff","External readers"],
  sv:["Sida","Fylls i av","Skickas till","Obligatoriska fält","Konfidentiellt","Ja","Nej","Version","Dokument-ID","Gäller från","Gäller för","Blankett","Avtal","Incidentrapport","Blankett","Uppgifter","Personal","Externa läsare"],
  no:["Side","Fylles ut av","Sendes til","Obligatoriske felt","Konfidensielt","Ja","Nei","Versjon","Dokument-ID","Gyldig fra","Gjelder for","Skjema","Avtale","Hendelsesrapport","Skjema","Opplysninger","Ansatte","Eksterne lesere"],
  da:["Side","Udfyldes af","Sendes til","Obligatoriske felter","Fortroligt","Ja","Nej","Version","Dokument-ID","Gældende fra","Gælder for","Formular","Aftale","Hændelsesrapport","Formular","Oplysninger","Medarbejdere","Eksterne læsere"],
  fi:["Sivu","Täyttäjä","Palautus","Pakolliset kentät","Luottamuksellinen","Kyllä","Ei","Versio","Asiakirjan tunnus","Voimassa alkaen","Kohderyhmä","Lomake","Sopimus","Poikkeamaraportti","Lomake","Tiedot","Henkilöstö","Ulkoiset lukijat"]
};
async function pdfLogo(brand){
  try{return await approvedLogo(brand);}
  catch(error){
    // The approved Travels textmark is also packaged for offline operation.
    // Never substitute the identity of a different branch.
    if(brand!=="travels")throw error;
    return {label:letterheadBrands.travels[0],png:Buffer.from(travelsMark,"base64")};
  }
}
function sectionHeading(s,n,layout){
  if(s.format==="paragraph")return "";
  return (s.format==="heading"||layout.style==="letter"?"":n+". ")+printable(s.title);
}
export async function renderDocumentPdf(input){
  const {title,number,version}=input,parts=[input,...(input.editions||[])];
  if(parts.length>5||parts.some(({title,number,sections=[],layout})=>!title||!number||
    (!sections.length&&!layout?.sections?.length&&!layout?.introduction&&!layout?.introductionHtml)||
    JSON.stringify([layout,sections]).length>500000))throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  const base=input.layout?.letterhead||{},brand=base.brand||"travels";
  const asset=await pdfLogo(brand);
  const member=base.footerStyle==="group"?(brand==="group"?asset:await pdfLogo("group")):null;
  const doc=new PDFDocument({size:base.region==="US"?"LETTER":"A4",bufferPages:true,autoFirstPage:false,
    margins:{left:54,right:54,top:90,bottom:102},info:{Title:printable(title),Author:printable(base.issuer||asset.label)}});
  const chunks=[],pages=[];
  const finished=new Promise((resolve,reject)=>{
    doc.on("data",chunk=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
  });
  for(const part of parts){
    const {title,date,classification,sections=[],layout={},metadata=[]}=part;
    const language=layout.language||"en",c=captions[language]||captions.en;
    const meta=printable([number,version&&c[7]+" "+version,date&&String(date).slice(0,10)].filter(Boolean).join("   /   "));
    const blocks=sections.map(s=>({key:s.key,label:printable(s.label),text:printable(s.boolean===true?c[5]:s.boolean===false?c[6]:s.text),entry:s.entry}));
    const form=layout.style?layout.style==="form":["AGREEMENT","FORM","REPORT","BLANK"].includes(layout.kind);
    const manual=["POLICY","MANUAL","HANDBOOK","SOP"].includes(layout.kind);
    checkSectionReferences(layout.sections,layout.introductionHtml);
    const brandHead=layout.letterhead||base;
    const head={...brandHead,number,version,brand,date:String(date||"").slice(0,10),language,title,
      footerText:[brandHead.issuer,brandHead.region!=="INT"&&brandHead.region,brandHead.office,brandHead.registration&&"Org.nr "+brandHead.registration,
        brandHead.registeredContact,brandHead.footerText].filter(Boolean).join("  ·  "),
      expiresOn:layout.release?.expiresOn||brandHead.expiresOn};
    doc.addPage();
    const geometry=letterheadGeometry(doc,head);
    const startY=geometry.start,control=controlLayout(doc,head,c);
    // Keep a final signature with its closing control, including localized labels.
    const tail=layout.sections?.at(-1);
    const hasTrailingFields=blocks.some(({key})=>{
      if(!form)return layout.kind!=="AGREEMENT";
      const anchor=layout.grid?.[key]?.afterSection;
      return anchor?anchor==="end"||anchor===tail?.anchor:layout.kind!=="AGREEMENT";
    });
    const content=control&&!hasTrailingFields&&tail?.bodyHtml?.includes('data-block="signature"')
      ?{...layout,closingSpace:control.height+30}:layout;
    if(form)renderFormBody(doc,printable(title),meta,content,blocks,startY,c);
    else if(manual)renderManualBody(doc,printable(title),content,startY);
    else renderBrandedBody(doc,printable(title),metadata,meta,content,blocks,startY,c);
    drawControl(doc,control);
    const count=doc.bufferedPageRange().count;
    if(!count||count>200)throw new Error("DOCUMENT_PDF_TOO_LARGE");
    const start=pages.length;
    while(pages.length<count)pages.push({head,geometry,first:pages.length===start,heading:printable(classification)});
    doc.switchToPage(count-1);
  }
  const count=pages.length;
  for(let i=0;i<count;i++){
    doc.switchToPage(i);
    doc.page.margins.bottom=0;
    const {head,geometry,first,heading}=pages[i];
    drawLetterhead(doc,head,asset,member,geometry,i,count,heading,first);
  }
  doc.end();
  const bytes=await finished;
  if (bytes.length>5*1024*1024 || !bytes.subarray(0,5).equals(Buffer.from("%PDF-")) ||
      !bytes.subarray(-24).toString().includes("%%EOF")) throw new Error("DOCUMENT_PDF_INVALID");
  return {base64:bytes.toString("base64"),sha256:sha(bytes),size:bytes.length,pages:count,
    fileName:(safeId(number)||"document")+"-v"+(safeId(version)||"1")+".pdf"};
}

// One sheet for paper completion, member and staff answers, and frozen copies.
// Only blank authoring fields can create widgets. Never put editable controls
// or document actions in an issued record.
function canFill(b){return !!b.entry&&!b.entry.source&&!b.text&&b.box!=="signature";}
function writeWidget(doc,layout,cell,x,top,bottom,c){
  const {type,required,options,maxLength}=cell.entry;
  doc.font("Helvetica").fontSize(bodySize(layout,10));
  const opts={TU:new String(cell.label),required:!!required};
  const args=[(layout.language||"en")+"_"+cell.key,x+5,top,cell.width-10,bottom-top-3];
  if(type==="choice"||type==="boolean"){
    doc.formCombo(...args,{...opts,select:["",...(type==="boolean"?[c[5],c[6]]:options.map(printable))]});
  }else{
    doc.formText(...args,{...opts,multiline:cell.box==="long",
      ...(type==="string"&&Number.isSafeInteger(maxLength)?{MaxLen:maxLength}:{})});
  }
}
function renderFormBody(doc,title,meta,layout,blocks,startY,c){
  const navy="#022e64",ink="#111820",pale="#edf2f8",line="#34445a",left=54;
  const w=doc.page.width-2*left,rail=37,inside=w-rail;
  const labelSize=layout.letterhead?.fontSize?bodySize(layout)*.75:7.35;
  const font=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  const measure=(value,width,size,bold=false)=>font(size,bold).heightOfString(value,{width,lineGap:1});
  const write=(value,x,y,width,size,bold=false,color=ink)=>{
    font(size,bold).fillColor(color).text(value,x,y,{width,lineGap:1});
  };
  const box=(x,y,width,height,bg)=>{
    doc.rect(x,y,width,height).fill(bg);
    doc.lineWidth(.58).rect(x,y,width,height).stroke(line);
  };
  const header=layout.header||{};
  const defaults=({sv:["Resenär","Mottagare","Personal","Resedokument","Utfärdande avdelning"],da:["Rejsende","Modtager","Personale","Rejsedokumenter","Udstedende afdeling"],no:["Reisende","Mottaker","Ansatte","Reisedokumenter","Utstedende avdeling"],fi:["Matkustaja","Vastaanottaja","Henkilöstö","Matkustusasiakirjat","Myöntävä osasto"]})[layout.language];
  const who=printable(header.completedBy||defaults?.[layout.booking?0:layout.kind==="BLANK"?1:2]||(layout.booking?"Booking member":layout.kind==="BLANK"?"Form recipient":"Staff"));
  const where=printable(header.returnTo||defaults?.[layout.booking?3:layout.kind==="BLANK"?4:5]||(layout.booking?"Travel documents":layout.kind==="BLANK"?"Issuing department":"Document Control"));
  const instructions=printable(header.instructions);
  const family=c[({BLANK:14,AGREEMENT:12,FORM:11,REPORT:13})[layout.kind]||11];
  const required=blocks.some(item=>item.label.endsWith(" *"));
  const fillable=blocks.some(item=>canFill({...item,box:layout.grid?.[item.key]?.box}));
  if(fillable&&!doc._root.data.AcroForm)font(10).initForm();
  let y=startY??54;
  const mastHeight=Math.max(34,measure(meta,w*.54-10,9,true)+17);
  if(startY===undefined){
  doc.rect(left,y,w,mastHeight).fill("#e0ecfc");
  write(family.toUpperCase()+(header.confidential?"   /   "+c[4].toUpperCase():""),left+9,y+12,w*.44,8,true,navy);
  font(9,true).fillColor(navy).text(meta,left+w*.46,y+11,{width:w*.54-10,align:"right",lineGap:1});
  y+=mastHeight+9;
  }
  const first=100,last=119,middle=w-first-last;
  const titleH=measure(title,middle-19,17,true);
  const h=Math.max(66,measure(who,first-16,9)+33,measure(where,last-16,9)+33,
    23+titleH+(instructions?measure(instructions,middle-19,bodySize(layout,9))+5:0)+(required?16:0));
  if(startY!==undefined&&y+h>doc.page.height-doc.page.margins.bottom){
    doc.addPage();y=doc.page.margins.top;
    if(y+h>doc.page.height-doc.page.margins.bottom)throw new Error("DOCUMENT_LETTERHEAD_FORM_HEADING_TOO_LONG");
  }
  box(left,y,first,h,"#ffffff");box(left+first,y,middle,h,"#ffffff");box(left+first+middle,y,last,h,"#ffffff");
  write(c[1].toUpperCase(),left+8,y+10,first-16,7.3,true,navy);
  write(who,left+8,y+24,first-16,9);
  const tx=left+first+9;
  write(title,tx,y+9,middle-19,17,true);
  if(instructions)write(instructions,tx,y+14+titleH,middle-19,bodySize(layout,9));
  if(required)write("* "+c[3],tx,y+h-17,middle-19,8,true,navy);
  write(c[2].toUpperCase(),left+w-last+8,y+10,last-16,7.3,true,navy);
  write(where,left+w-last+8,y+24,last-16,9);
  y+=h;
  const room=height=>{
    if(y+height>doc.page.height-(startY===undefined?61:doc.page.margins.bottom)){doc.addPage();y=doc.page.margins.top;return true;}
    return false;
  };
  function paragraph(label,body,bodyHtml,section){
    const heading=Math.max(11,bodySize(layout)+1);
    room(measure(label,w,heading,true)+46);
    sectionDestination(doc,layout,section,left,y+10);
    if(label)write(label,left,y+10,w,heading,true,navy);
    else doc.y=y+6;
    if(bodyHtml){doc.y+=4;richBody(doc,bodyHtml,left,w,layout,section);}
    else if(body)write(body,left,doc.y+4,w,bodySize(layout,10));
    y=doc.y+11;
  }
  let group="",part=0,used=0,row=[],newGroup=false;
  function completeRow(){
    if(!row.length)return;
    const headH=measure(group,inside-14,8.6,true)+10;
    const cells=row.map(item=>{
      // Expand partial rows to the available width, as on screen.
      const width=inside*item.width/used;
      const labelHeight=measure(item.label,width-12,labelSize,true);
      const body=item.text?measure(item.text,width-12,bodySize(layout,10))+6:
        item.box==="long"?54:item.box==="signature"?42:22;
      return {...item,width,labelHeight,height:labelHeight+body+10};
    });
    const height=Math.max(...cells.map(cell=>cell.height));
    if(height+headH>doc.page.height-doc.page.margins.top-(startY===undefined?62:doc.page.margins.bottom)){
      // An unusually long issued answer flows across pages without clipping.
      paragraph(String(part).padStart(2,"0")+"  "+group,"");
      for(const cell of cells)paragraph(cell.label,cell.text);
      newGroup=true;
    }else{
      const continued=room(height+(newGroup?headH:0));
      if(newGroup||continued){
        box(left,y,rail,headH,"#dce8f7");
        write(String(part).padStart(2,"0"),left+12,y+5,rail-14,8.6,true,navy);
        box(left+rail,y,inside,headH,navy);
        write(group,left+rail+7,y+5,inside-14,8.6,true,"#ffffff");
        y+=headH;newGroup=false;
      }
      box(left,y,rail,height,pale);
      let x=left+rail;
      for(const cell of cells){
        box(x,y,cell.width,height,cell.text?"#ffffff":pale);
        write(cell.label,x+6,y+5,cell.width-12,labelSize,true,navy);
        const top=y+8+cell.labelHeight;
        if(cell.text)write(cell.text,x+6,top,cell.width-12,bodySize(layout,10));
        else if(canFill(cell)){
          writeWidget(doc,layout,cell,x,top,y+height,c);
        }else if(cell.box==="signature"){
          doc.rect(x+7,y+height-11,cell.width-14,.55).fill("#7a8b9d");
        }
        x+=cell.width;
      }
      y+=height;
    }
    row=[];used=0;
  }
  const slots=new Map(),fallback=layout.kind==="AGREEMENT"?"start":"end";
  const targets=new Set((layout.sections||[]).map(s=>s.anchor).filter(Boolean));
  for(const block of blocks){
    const slot=layout.grid?.[block.key]?.afterSection;
    const key=targets.has(slot)||slot==="start"||slot==="end"?slot:fallback;
    if(!slots.has(key))slots.set(key,[]);
    slots.get(key).push(block);
  }
  function fieldsAt(slot){
    group="";
    for(const block of slots.get(slot)||[]){
      const cell=block.key&&layout.grid?.[block.key];
      if(!cell){completeRow();paragraph(block.label,block.text);continue;}
      const name=printable(cell.group||c[15]);
      if(name!==group||used+cell.width>12)completeRow();
      if(name!==group){group=name;part++;newGroup=true;}
      const suffix=block.entry?.type==="date"?"  (YYYY-MM-DD)":block.entry?.type==="boolean"?"  ("+c[5]+" / "+c[6]+")":"";
      row.push({...block,label:block.label.toUpperCase()+suffix,width:cell.width,box:cell.box});
      used+=cell.width;
    }
    completeRow();
  }
  fieldsAt("start");
  const numbered=sectionNumbers(layout.sections||[]);
  for(const [i,s] of (layout.sections||[]).entries()){
    if(s.format==="break"&&i){doc.addPage();y=doc.page.margins.top;}
    paragraph(sectionHeading(s,numbered[i].number,layout),s.bodyHtml?"":printable(s.body),s.bodyHtml,s);
    if(s.anchor)fieldsAt(s.anchor);
  }
  fieldsAt("end");
  doc.y=y;
}

function renderBrandedBody(doc,title,metadata,meta,layout,blocks,startY,captions) {
  if(blocks.some(item=>canFill({...item,box:layout.grid?.[item.key]?.box}))&&!doc._root.data.AcroForm)
    doc.font("Helvetica").fontSize(10).initForm();
  const navy="#022e64",ink="#27384c",line="#b9c8d8",left=54,w=doc.page.width-108;
  const labelSize=layout.letterhead?.fontSize?bodySize(layout)*.8:8;
  const room=height=>{ if(doc.y+height>doc.page.height-doc.page.margins.bottom)doc.addPage(); };
  const type=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  const height=(v,width)=>doc.heightOfString(v,{width,lineGap:1});
  const box=(x,y,width,h)=>{
    doc.rect(x,y,width,0.6).fill(line).rect(x,y+h,width,0.6).fill(line);
    doc.rect(x,y,0.6,h).fill(line).rect(x+width,y,0.6,h).fill(line);
  };
  if(!certificateTitle(doc,title,layout,left,w,startY))
    type(18,true).fillColor(navy).text(title,left,startY,{align:layout.style==="letter"?"left":"center",width:w,lineGap:2}).moveDown(0.55);
  if(metadata.length){
    for(const [k,v] of metadata){
      const label=printable(k),value=printable(v||"—");
      type(9);
      const h=Math.max(22,height(value,w-132)+12);
      room(h);
      const y=doc.y;
      doc.rect(left,y,118,h).fill("#f1f4f8");
      box(left,y,118,h);box(left+118,y,w-118,h);
      type(9,true).fillColor(navy).text(label,left+7,y+6,{width:104});
      type(9).fillColor(ink).text(value,left+125,y+6,{width:w-132,lineGap:1});
      doc.y=y+h;
    }
    doc.y+=16;
  }
  function paragraph(label,body,bodyHtml,section){
    type(Math.max(12,bodySize(layout)+1),true);
    room((label?height(label,w):0)+42);
    sectionDestination(doc,layout,section,left,doc.y);
    if(label){
      doc.fillColor(navy).text(label,left,doc.y,{width:w,lineGap:1}).moveDown(0.35);
    }
    if(bodyHtml)richBody(doc,bodyHtml,left,w,layout,section);
    else if(body)type(bodySize(layout,10)).fillColor(ink).text(body,left,doc.y,{width:w,lineGap:2,paragraphGap:3});
    doc.y+=10;
  }
  function narrative(){
    const numbered=sectionNumbers(layout.sections||[]);
    (layout?.sections||[]).forEach((s,i)=>{
      if(s.format==="break"&&i)doc.addPage();
      paragraph(sectionHeading(s,numbered[i].number,layout),s.bodyHtml?"":printable(s.body),s.bodyHtml,s);
    });
  }
  const form=!!layout?.grid,termsLast=layout?.kind==="AGREEMENT";
  if(!termsLast)narrative();
  let row=[],used=0,group="",printedGroup="";
  function flush(){
    if(!row.length)return;
    const h=Math.max(layout.kind==="BLANK"?39:44,...row.map(c=>c.height));
    const heading=group!==printedGroup&&group?group:"";
    type(10,true);
    const headerHeight=heading?height(heading,w)+13:0;
    if(h+headerHeight>doc.page.height-200){
      if(heading)paragraph(heading,"");
      for(const c of row)paragraph(c.label,c.text);
    }else{
      room(h+headerHeight+2);
      if(heading){
        doc.fillColor(navy).text(heading,left,doc.y+7,{width:w,lineGap:1});
        doc.y+=5;
      }
      const y=doc.y;
      let x=left;
      for(const c of row){
        box(x,y,c.width,h);
        type(labelSize,true).fillColor(navy).text(c.label,x+6,y+6,{width:c.width-12,lineGap:1});
        if(c.text)type(bodySize(layout,10)).fillColor(ink).text(c.text,x+6,y+10+c.labelH,{width:c.width-12,lineGap:1});
        else if(canFill(c))writeWidget(doc,layout,c,x,y+10+c.labelH,y+h,captions);
        else if(c.box==="signature")doc.rect(x+7,y+h-11,c.width-14,.55).fill(line);
        x+=c.width;
      }
      doc.y=y+h;
    }
    printedGroup=group;row=[];used=0;
  }
  for(const item of blocks){
    const cell=form&&item.key&&layout.grid[item.key];
    if(!cell){flush();paragraph(item.label,item.text);continue;}
    const next=printable(cell.group).toUpperCase();
    if(next!==group||used+cell.width>12)flush();
    group=next;
    const width=w*cell.width/12;
    type(labelSize,true);const labelH=height(item.label,width-12);
    type(bodySize(layout,10));
    row.push({...item,width,labelH,box:cell.box,height:labelH+Math.max(item.entry?(cell.box==="long"?58:18):0,height(item.text,width-12))+18});
    used+=cell.width;
  }
  flush();
  if(termsLast){doc.y+=14;narrative();}
}

function htmlText(html) {
  if (!html) return "";
  if (String(html).length>500000) throw new Error("DOCUMENT_PDF_TOO_LARGE");
  return convert(String(html),{wordwrap:false,preserveNewlines:false,
    selectors:[{selector:"img",format:"skip"},{selector:"a",options:{hideLinkHrefIfSameAsText:true}}],
    limits:{maxInputLength:500001}}).trim();
}

export function policyBlocks(row) {
  const blocks=[];
  if (row.summary) blocks.push({text:row.summary});
  if (row.introduction_html) blocks.push({text:htmlText(row.introduction_html)});
  function visit(items,path=[]) {
    for (const [i,item] of items.entries()) {
      const n=[...path,i+1];
      blocks.push({label:n.join(".")+"  "+item.title,text:htmlText(item.bodyHtml || item.body_html)});
      if (item.children?.length) visit(item.children,n);
    }
  }
  if (row.sections?.length) visit(row.sections);
  else if (row.body_html || row.body_plain_text) {
    blocks.length=0;
    blocks.push({text:htmlText(row.body_html) || row.body_plain_text});
  }
  if (!blocks.some(s=>s.text?.trim())&&!/data:image\/(?:png|jpeg);base64,/.test(JSON.stringify([row.sections,row.introduction_html,row.body_html])) || (!row.sections?.length&&!row.body_html&&!row.body_plain_text&&!row.introduction_html)) {
    throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  }
  return blocks;
}

// The legal register remains the owner of policy metadata and scope. Its brand
// is not a separate document-brand preference or a new publication channel.
function policyLayout(row){
  const blocks=policyBlocks(row);
  const items=[];
  function visit(sections,depth=0){
    for(const item of sections||[]){
      const html=item.bodyHtml||item.body_html||"";
      items.push({...(/^[a-zA-Z0-9_-]{1,80}$/.test(item.id||"")?{anchor:"ref-"+item.id}:{}),title:item.title,body:htmlText(html),...( /<[a-z]/i.test(html)?{bodyHtml:html}:{}),depth});
      visit(item.children,depth+1);
    }
  }
  visit(row.sections);
  const internal=row.scope==="internal";
  return {kind:"POLICY",language:row.language||"en",toc:items.length>0,sections:items,
    summary:items.length?row.summary||"":"",
    introduction:items.length?htmlText(row.introduction_html):blocks.map(x=>x.text).filter(Boolean).join("\n\n"),
    ...(/<[a-z]/i.test(items.length?row.introduction_html||"":row.body_html||row.introduction_html||"")?{introductionHtml:items.length?row.introduction_html:row.body_html||row.introduction_html}:{}),
    letterhead:{...row.letterhead,registeredContact:row.letterhead?.contact,brand:String(row.brand||"").toUpperCase()==="ALTEA"?"altea":"travels",
      footerStyle:"standard",owner:row.owner||"Legal / Compliance",
      classification:internal?"Internal Use Only":"External Publication",
      reference:row.category||"",footerText:""}
  };
}
export function verifyBytes(url,file) {
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(new Error("POLICY_PDF_VERIFICATION_FAILED"));
    const request=https.get(url,response=>{
      if (response.statusCode!==200 || !/^application\/pdf\b/i.test(response.headers["content-type"]||"")) {
        response.resume();fail();return;
      }
      const hash=createHash("sha256");
      let size=0;
      response.on("error",fail);
      response.on("aborted",fail);
      response.on("data",chunk=>{
        size+=chunk.length;
        if (size>file.size) { response.destroy();fail();return; }
        hash.update(chunk);
      });
      response.on("end",()=>size===file.size && hash.digest("hex")===file.sha256 ? resolve() : fail());
    });
    request.on("error",fail);
    request.setTimeout(15000,()=>{request.destroy();fail();});
  });
}

export async function renderPolicyPdf(row,preview=false){
  if(!safeId(row.document_id)||!row.version)throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  return renderDocumentPdf({title:row.title,number:row.document_id,version:row.version,
    date:row.effective_date,classification:(preview?"Preview · ":"")+(row.scope==="internal"?"Policy · Internal":"Policy · External"),
    layout:policyLayout(row)});
}
export async function generatePolicyFile(row) {
  const key=safeId(row.document_id);
  const file=await renderPolicyPdf(row);
  const path="policies/"+key+"/"+Date.now()+"-"+file.sha256+".pdf";
  const upload=await storageUploadBase64Object({bucket,path,dataBase64:file.base64,mimeType:"application/pdf",upsert:false});
  if (!upload.ok || upload.sizeBytes!==file.size || upload.path!==path) throw new Error("POLICY_PDF_VERIFICATION_FAILED");
  const {signedUrl}=await storageCreateSignedReadUrl({bucket,path,expiresIn:120});
  await verifyBytes(signedUrl,file);
  return {url:"supabase://"+bucket+"/"+path,fileName:file.fileName,sha256:file.sha256,pages:file.pages};
}

// Call only after the owning policy service has checked scope and availability.
export async function policyFileUrl(row) {
  if (row.pdf_status!=="ready" || row.deleted_at) return "";
  const url=String(row.pdf_file_url||"");
  if (/^https:\/\//i.test(url)) return url;
  const key=safeId(row.document_id);
  if (!key || !url.startsWith(prefix+key+"/") || !/^[a-z0-9_-]+\.pdf$/i.test(url.slice((prefix+key+"/").length))) return "";
  const path=url.slice(("supabase://"+bucket+"/").length);
  try {
    const signed=await storageCreateSignedReadUrl({bucket,path,expiresIn:300});
    return signed.signedUrl;
  } catch {
    // A missing storage object must not hide the canonical web policy.
    return "";
  }
}
