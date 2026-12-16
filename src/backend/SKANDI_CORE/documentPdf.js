// PDFKit and html-to-text are existing site dependencies. No external rendering service receives answers.
import PDFDocument from "pdfkit";
import { convert } from "html-to-text";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import * as https from "https";
import { storageCreateSignedReadUrl, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";

const bucket="docunet-controlled";
const prefix="supabase://"+bucket+"/policies/";
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const safeId=value=>String(value || "").toLowerCase().replace(/[^a-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,120);
function printable(value) {
  const text=String(value??"").normalize("NFC").replace(/\r\n?/g,"\n").replace(/\t/g,"    ");
  // Built-in Helvetica uses WinAnsi. Refuse to issue text with silently substituted characters.
  if (/[^\n\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u.test(text)) {
    throw new Error("DOCUMENT_PDF_FONT_UNSUPPORTED");
  }
  return text;
}

export async function renderDocumentPdf({title,number,version,date,classification,sections=[],layout,metadata=[]}) {
  if (!title || !number || (!sections.length && !layout?.sections?.length) || JSON.stringify([layout,sections]).length>500000) throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  const cleanTitle=printable(title);
  const heading=printable(classification);
  const meta=printable([number,version && "Version "+version,date && String(date).slice(0,10)].filter(Boolean).join("   /   "));
  const blocks=sections.map(s=>({key:s.key,label:printable(s.label),text:printable(s.text),entry:s.entry}));
  const branded=!!layout || metadata.length>0;
  const formSheet=["AGREEMENT","FORM","REPORT","BLANK"].includes(layout?.kind);
  const doc=new PDFDocument({size:"A4",bufferPages:true,autoFirstPage:false,
    margins:{left:48,right:48,top:84,bottom:68},info:{Title:cleanTitle,Author:"SKANDI Travels"}});
  const chunks=[];
  const finished=new Promise((resolve,reject)=>{
    doc.on("data",chunk=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
  });
  doc.addPage();
  if (formSheet) {
    renderFormBody(doc,cleanTitle,meta,layout,blocks);
  } else if (branded) {
    renderBrandedBody(doc,cleanTitle,metadata,meta,layout,blocks);
  } else {
    doc.fillColor("#1D2244").font("Helvetica-Bold").fontSize(23).text(cleanTitle,{lineGap:2});
    doc.moveDown(0.45).font("Helvetica").fontSize(10).fillColor("#355c78").text(meta).moveDown(1);
    for (const block of blocks) {
      if (doc.y>doc.page.height-140) doc.addPage();
      if (block.label) doc.font("Helvetica-Bold").fontSize(12).fillColor("#124d61").text(block.label,{lineGap:2}).moveDown(0.25);
      if (block.text) doc.font("Helvetica").fontSize(11).fillColor("#222e42").text(block.text,{lineGap:3,paragraphGap:4});
      doc.moveDown(0.8);
    }
  }
  const {count}=doc.bufferedPageRange();
  if (!count || count>200) throw new Error("DOCUMENT_PDF_TOO_LARGE");
  for (let i=0;i<count;i++) {
    doc.switchToPage(i);
    const page=doc.page, w=page.width-96, y=page.height-51;
    page.margins.bottom=0;
    if(branded) {
      doc.rect(0,0,page.width,39).fill("#022e64");
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff")
        .text("SKANDI TRAVELS  |  "+heading.toUpperCase(),48,16,{width:w,ellipsis:true,height:12});
      doc.font("Helvetica").fontSize(8).fillColor("#516a86");
      doc.text(printable(number),48,y+12,{width:w-90,height:13,ellipsis:true});
      doc.text("Page "+(i+1)+" / "+count,48,y+12,{width:w,align:"right",lineBreak:false});
      continue;
    }
    doc.rect(48,60,w,1.5).fill("#157981");
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#1D2244").text("SKANDI Travels",48,34,{lineBreak:false});
    doc.font("Helvetica").fontSize(9).fillColor("#355c78").text(heading,48,37,{width:w,align:"right",lineBreak:false});
    doc.rect(48,y,w,0.6).fill("#a7bdc9");
    doc.fillColor("#355c78").fontSize(9).text(printable(number),48,y+12,{width:w-90,ellipsis:true,height:14});
    doc.text((i+1)+" / "+count,48,y+12,{width:w,align:"right",lineBreak:false});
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
function renderFormBody(doc,title,meta,layout,blocks){
  const navy="#022e64",ink="#111820",pale="#edf2f8",line="#34445a",left=34;
  const w=doc.page.width-2*left,rail=37,inside=w-rail;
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
  const who=printable(header.completedBy||(layout.booking?"Booking member":layout.kind==="BLANK"?"Form recipient":"Staff"));
  const where=printable(header.returnTo||(layout.booking?"Travel documents":layout.kind==="BLANK"?"Issuing department":"Document Control"));
  const instructions=printable(header.instructions);
  const family={BLANK:"Printable form",AGREEMENT:"Agreement",FORM:"Form",REPORT:"Incident report"}[layout.kind];
  const required=blocks.some(item=>item.label.endsWith(" *"));
  const widget=b=>b.entry && !b.entry.source && b.box!=="signature";
  const fillable=blocks.some(item=>widget({...item,box:layout.grid?.[item.key]?.box}));
  if(fillable)font(10).initForm();
  let y=54;
  const mastHeight=Math.max(34,measure(meta,w*.54-10,9,true)+17);
  doc.rect(left,y,w,mastHeight).fill("#e0ecfc");
  write(family.toUpperCase()+(header.confidential?"   /   CONFIDENTIAL":""),left+9,y+12,w*.44,8,true,navy);
  font(9,true).fillColor(navy).text(meta,left+w*.46,y+11,{width:w*.54-10,align:"right",lineGap:1});
  y+=mastHeight+9;
  const first=100,last=119,middle=w-first-last;
  const titleH=measure(title,middle-19,17,true);
  const h=Math.max(66,measure(who,first-16,9)+33,measure(where,last-16,9)+33,
    23+titleH+(instructions?measure(instructions,middle-19,9)+5:0)+(required?16:0));
  box(left,y,first,h,"#ffffff");box(left+first,y,middle,h,"#ffffff");box(left+first+middle,y,last,h,"#ffffff");
  write("COMPLETED BY",left+8,y+10,first-16,7.3,true,navy);
  write(who,left+8,y+24,first-16,9);
  const tx=left+first+9;
  write(title,tx,y+9,middle-19,17,true);
  if(instructions)write(instructions,tx,y+14+titleH,middle-19,9);
  if(required)write("* Required fields",tx,y+h-17,middle-19,8,true,navy);
  write("RETURN TO",left+w-last+8,y+10,last-16,7.3,true,navy);
  write(where,left+w-last+8,y+24,last-16,9);
  y+=h;
  const room=height=>{
    if(y+height>doc.page.height-61){doc.addPage();y=doc.page.margins.top;return true;}
    return false;
  };
  function paragraph(label,body){
    room(measure(label,w,11,true)+42);
    write(label,left,y+10,w,11,true,navy);
    if(body)write(body,left,doc.y+4,w,10);
    y=doc.y+11;
  }
  function narrative(){
    for(const [i,s] of (layout.sections||[]).entries())paragraph((i+1)+". "+printable(s.title),printable(s.body));
  }
  const termsLast=layout.kind==="AGREEMENT";
  if(!termsLast)narrative();
  let group="",part=0,used=0,row=[],newGroup=false;
  function completeRow(){
    if(!row.length)return;
    const headH=measure(group,inside-14,8.6,true)+10;
    const cells=row.map(item=>{
      // Expand partial rows to the available width, as on screen.
      const width=inside*item.width/used;
      const labelHeight=measure(item.label,width-12,7.35,true);
      const body=item.text?measure(item.text,width-12,10)+6:
        item.box==="long"?54:item.box==="signature"?42:22;
      return {...item,width,labelHeight,height:labelHeight+body+10};
    });
    const height=Math.max(...cells.map(cell=>cell.height));
    if(height+headH>doc.page.height-doc.page.margins.top-62){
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
        write(cell.label,x+6,y+5,cell.width-12,7.35,true,navy);
        const top=y+8+cell.labelHeight;
        if(cell.text)write(cell.text,x+6,top,cell.width-12,10);
        else if(widget(cell)){
          const {type,required,options,maxLength}=cell.entry;
          font(10);
          const opts={TU:new String(cell.label),required:!!required};
          const args=[cell.key,x+5,top,cell.width-10,y+height-top-3];
          if(type==="choice"||type==="boolean"){
            doc.formCombo(...args,{...opts,select:["",...(type==="boolean"?["Yes","No"]:options.map(printable))]});
          }else{
            doc.formText(...args,{...opts,multiline:cell.box==="long",
              ...(type==="string"&&Number.isSafeInteger(maxLength)?{MaxLen:maxLength}:{})});
          }
        }else if(cell.box==="signature"){
          doc.rect(x+7,y+height-11,cell.width-14,.55).fill("#7a8b9d");
        }
        x+=cell.width;
      }
      y+=height;
    }
    row=[];used=0;
  }
  for(const block of blocks){
    const cell=block.key&&layout.grid?.[block.key];
    if(!cell){completeRow();paragraph(block.label,block.text);continue;}
    const name=printable(cell.group||"Details");
    if(name!==group||used+cell.width>12)completeRow();
    if(name!==group){group=name;part++;newGroup=true;}
    const suffix=block.entry?.type==="date"?"  (YYYY-MM-DD)":block.entry?.type==="boolean"?"  (YES / NO)":"";
    row.push({...block,label:block.label.toUpperCase()+suffix,width:cell.width,box:cell.box});
    used+=cell.width;
  }
  completeRow();
  if(termsLast)narrative();
}

function renderBrandedBody(doc,title,metadata,meta,layout,blocks) {
  const navy="#022e64",ink="#27384c",line="#b9c8d8",left=48,w=doc.page.width-96;
  const room=height=>{ if(doc.y+height>doc.page.height-70)doc.addPage(); };
  const type=(size,bold=false)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
  const height=(v,width)=>doc.heightOfString(v,{width,lineGap:1});
  const box=(x,y,width,h)=>{
    doc.rect(x,y,width,0.6).fill(line).rect(x,y+h,width,0.6).fill(line);
    doc.rect(x,y,0.6,h).fill(line).rect(x+width,y,0.6,h).fill(line);
  };
  type(22,true).fillColor(navy).text(title,left,78,{align:"center",width:w,lineGap:2}).moveDown(0.55);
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
  }else type(9).fillColor("#526985").text(meta,left,doc.y,{width:w,align:"center"}).moveDown(1);
  function paragraph(label,body){
    if(label){
      type(12,true);
      room(height(label,w)+42);
      doc.fillColor(navy).text(label,left,doc.y,{width:w,lineGap:1}).moveDown(0.35);
    }
    if(body)type(10).fillColor(ink).text(body,left,doc.y,{width:w,lineGap:2,paragraphGap:3});
    doc.y+=10;
  }
  function narrative(){
    (layout?.sections||[]).forEach((s,i)=>paragraph((i+1)+". "+printable(s.title),printable(s.body)));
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
    if(h+headerHeight>doc.page.height-160){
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
        type(8,true).fillColor(navy).text(c.label,x+6,y+6,{width:c.width-12,lineGap:1});
        if(c.text)type(10).fillColor(ink).text(c.text,x+6,y+10+c.labelH,{width:c.width-12,lineGap:1});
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
    type(8,true);const labelH=height(item.label,width-12);
    type(10);
    row.push({...item,width,labelH,height:labelH+height(item.text,width-12)+18});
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

function policyBlocks(row) {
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
  if (!blocks.some(s=>s.text?.trim()) || (!row.sections?.length&&!row.body_html&&!row.body_plain_text&&!row.introduction_html)) {
    throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  }
  return blocks;
}

function verifyBytes(url,file) {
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

export async function generatePolicyFile(row) {
  const key=safeId(row.document_id);
  if (!key || !row.version) throw new Error("DOCUMENT_PDF_CONTENT_INVALID");
  const file=await renderDocumentPdf({title:row.title,number:row.document_id,version:row.version,
    date:row.effective_date,classification:row.scope==="internal"?"Policy · Internal":"Policy · External",
    metadata:[["Version",row.version],["Document ID",row.document_id],["Effective date",row.effective_date||"—"],
      ["Applies to",row.scope==="internal"?"Internal staff":"External readers"]],
    sections:policyBlocks(row)});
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
