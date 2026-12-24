import { EMAIL_PLATFORM } from "backend/SKANDI_CORE/automationEmailConfig";
// Controlled rich-text grammar for document sections. No browser HTML, scripts,
// external requests or author-supplied styles are passed into the PDF engine.
import { parseDocument } from "htmlparser2";
import { Buffer } from "buffer";
const tags=new Set("p div span br b strong i em u s del sub sup a blockquote pre code ul ol li hr h1 h2 h3 h4 h5 h6 table thead tbody tfoot tr th td caption img".split(" "));
const blockTypes={blockquote:["note","important"],ul:["checklist"],table:["columns","facts"],p:["caption","signature"]};
const voids=new Set(["br","hr","img"]);
const blocked=new Set("script style iframe object embed form input button textarea select meta link base svg math template video audio source picture".split(" "));
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const href=s=>typeof s==="string"&&!/[\x00-\x20\\]/.test(s)&&(/^(?:https?:\/\/|mailto:|tel:|#)/i.test(s)||/^\/(?!\/)/.test(s))?s:"";
export const embeddedDocumentImage=s=>typeof s==="string"&&s.length<=100000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
function nodes(html,allowExternal=false){
  if(typeof html!=="string"||html.length>200000)throw Error("DOCUMENT_RICH_CONTENT_TOO_LARGE");
  let count=0;
  function walk(list,depth=0){
    if(depth>60)throw Error("DOCUMENT_RICH_CONTENT_INVALID");
    return (list||[]).flatMap(n=>{
      if(++count>20000)throw Error("DOCUMENT_RICH_CONTENT_TOO_LARGE");
      if(n.type==="text")return [{text:n.data||""}];
      const tag=n.name;
      if(!tag||blocked.has(tag))return [];
      if(!tags.has(tag))return walk(n.children,depth+1);
      const source=n.attribs||{},attrs={};
      if(blockTypes[tag]?.includes(source["data-block"]))attrs["data-block"]=source["data-block"];
      if(tag==="a"&&href(source.href))attrs.href=href(source.href);
      if(["td","th"].includes(tag))for(const key of ["colspan","rowspan"])
        if(/^[1-9]\d?$/.test(source[key]||""))attrs[key]=source[key];
      if(tag==="img"){
        const src=source.src||"";
        if(!embeddedDocumentImage(src)&&!(allowExternal&&/^https:\/\/[^\x00-\x20\\]+$/i.test(src)&&src.length<=2000)){
          if(src.startsWith("data:"))throw Error("DOCUMENT_RICH_IMAGE_INVALID");
          return source.alt?[{text:source.alt.slice(0,160)}]:[];
        }
        attrs.src=src;attrs.alt=String(source.alt||"").slice(0,160);
        attrs["data-width"]=["25","50","75","100"].includes(source["data-width"])?source["data-width"]:"100";
      }
      return [{tag,attrs,children:voids.has(tag)?[]:walk(n.children,depth+1)}];
    });
  }
  return walk(parseDocument(html).children);
}
function serialize(n){
  if(n.text!==undefined)return escape(n.text);
  const attrs=Object.entries(n.attrs).map(([k,v])=>" "+k+'="'+escape(v)+'"').join("");
  return "<"+n.tag+attrs+">"+(voids.has(n.tag)?"":n.children.map(serialize).join("")+"</"+n.tag+">");
}
export function normalizeRichHtml(html,allowExternal=false){return nodes(html,allowExternal).map(serialize).join("");}
// The creator writes stable #ref- targets. Other fragment syntax belongs to
// existing content. Validate each language independently after sanitization.
export function checkSectionReferences(sections=[],intro=""){
  const targets=new Set(),ambiguous=new Set();
  for(const {anchor,when} of sections){
    if(!anchor||when)continue;
    if(!/^ref-[a-zA-Z0-9_-]{1,80}$/.test(anchor)||targets.has(anchor))ambiguous.add(anchor);
    targets.add(anchor);
  }
  for(const html of [intro,...sections.map(s=>s.bodyHtml)]){
    for(const [,key] of String(html||"").matchAll(/href=["']#(ref-[^"']*)["']/g))
      if(!targets.has(key)||ambiguous.has(key))throw Error("CREATOR_REFERENCE");
  }
}
export function richPlainText(html){
  function extract(n){
    if(n.text!==undefined)return n.text;
    if(n.tag==="img")return n.attrs.alt||"[Image]";
    if(n.tag==="br")return "\n";
    const text=n.children.map(extract).join("");
    return text+(["p","div","li","tr","blockquote","pre","h1","h2","h3","h4","h5","h6"].includes(n.tag)?"\n":["td","th"].includes(n.tag)?"  ":"");
  }
  return nodes(html,true).map(extract).join("").trim();
}
const inlineTags=new Set("span b strong i em u s del sub sup a code br".split(" "));
const font=s=>s.bold?(s.italic?"Helvetica-BoldOblique":"Helvetica-Bold"):(s.italic?"Helvetica-Oblique":"Helvetica");
function inlineRuns(items,style={}){
  return items.flatMap(n=>{
    if(n.text!==undefined)return [{text:n.text.replace(/\s+/g," "),style}];
    if(n.tag==="br")return [{text:"\n",style}];
    const next={...style};
    if(["b","strong","th"].includes(n.tag))next.bold=true;
    if(["i","em"].includes(n.tag))next.italic=true;
    if(n.tag==="u")next.underline=true;
    if(["s","del"].includes(n.tag))next.strike=true;
    if(n.tag==="a"&&n.attrs.href){
      const href=n.attrs.href;
      next.underline=true;
      if(/^#ref-[a-zA-Z0-9_-]{1,80}$/.test(href))next.goTo=style.language+"-"+href.slice(1);
      else if(/^https?:\/\//i.test(href))next.link=href;
      else if(/^\/(?!\/)/.test(href))next.link=new URL(href,EMAIL_PLATFORM.siteUrl).href;
    }
    return inlineRuns(n.children,next);
  });
}
// Draw from measured runs, not browser pixels. Each wrapped line uses a known
// baseline and is checked against the real PDF page bounds.
function wrap(doc,runs,width,size,printable){
  const lines=[[]];let used=0;
  const push=(text,style)=>{
    doc.font(font(style)).fontSize(size);
    const w=doc.widthOfString(text);
    lines.at(-1).push({text,style,width:w});used+=w;
  };
  const newline=()=>{lines.push([]);used=0;};
  for(const run of runs){
    for(const token of printable(run.text).match(/\n|[^\S\n]+|[^\s]+/g)||[]){
      if(token==="\n"){newline();continue;}
      const space=/^\s+$/.test(token);
      if(space&&!used)continue;
      doc.font(font(run.style)).fontSize(size);
      if(doc.widthOfString(token)+used>width&&used){newline();if(space)continue;}
      if(doc.widthOfString(token)>width){
        for(const ch of token){doc.font(font(run.style)).fontSize(size);if(doc.widthOfString(ch)+used>width&&used)newline();push(ch,run.style);}
      }else push(token,run.style);
    }
  }
  return lines;
}
function drawLine(doc,line,x,y,size,color){
  let pos=x;
  for(const item of line){
    // These runs are already wrapped. PDFKit does not compute the width or
    // word count with lineBreak:false. Links, underlines and strikes need both.
    doc.font(font(item.style)).fontSize(size).fillColor(item.style.link||item.style.goTo?"#145b8b":color)
      .text(item.text,pos,y,{lineBreak:false,textWidth:item.width,wordCount:1,underline:!!item.style.underline,strike:!!item.style.strike,
        ...(item.style.goTo?{goTo:item.style.goTo}:item.style.link?{link:item.style.link}:{})});
    pos+=item.width;
  }
}
export function renderRichSection(doc,html,left,width,printable,bodySize=10.5,language="en",closingSpace=0){
  const root=nodes(html,true),ink="#27384c",navy="#022e64";
  const room=h=>{if(doc.y+h>doc.page.height-doc.page.margins.bottom)doc.addPage();};
  function paragraph(items,x=left,w=width,size=bodySize,style={},color=ink){
    const lines=wrap(doc,inlineRuns(items,{...style,language}),w,size,printable),height=size*1.45;
    for(const line of lines){room(height);const y=doc.y;drawLine(doc,line,x,y,size,color);doc.y=y+height;}
    doc.y+=5;
  }
  // Backgrounds and rails are painted per page fragment. Long notices may
  // wrap across pages without sending an oversized rectangle into the footer.
  function notice(n,x,w,style){
    const important=n.attrs["data-block"]==="important";
    const lines=wrap(doc,inlineRuns(n.children,{...style,language}),w-24,bodySize,printable);
    const lh=bodySize*1.45;
    for(let i=0;i<lines.length;){
      room(16+lh*Math.min(2,lines.length-i));
      const count=Math.min(lines.length-i,Math.floor((doc.page.height-doc.page.margins.bottom-doc.y-16)/lh));
      if(count<1)throw Error("DOCUMENT_RICH_CONTENT_INVALID");
      const y=doc.y,h=count*lh+16;
      doc.rect(x,y,w,h).fill(important?"#fff6e7":"#edf4fa");
      doc.rect(x,y,3,h).fill(important?"#af7622":navy);
      for(let j=0;j<count;j++)drawLine(doc,lines[i+j],x+12,y+8+j*lh,bodySize,ink);
      i+=count;doc.y=y+h;
    }
    doc.y+=8;
  }
  function image(n,x,w){
    const src=n.attrs.src;
    if(!embeddedDocumentImage(src))throw Error("DOCUMENT_RICH_IMAGE_REIMPORT");
    const bytes=Buffer.from(src.slice(src.indexOf(",")+1),"base64");
    const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    if((src.startsWith("data:image/png")&&!png)||(src.startsWith("data:image/jpeg")&&!jpeg))throw Error("DOCUMENT_RICH_IMAGE_INVALID");
    let asset;
    try{asset=doc.openImage(bytes);}catch{throw Error("DOCUMENT_RICH_IMAGE_INVALID");}
    if(!asset.width||!asset.height||asset.width*asset.height>16000000)throw Error("DOCUMENT_RICH_IMAGE_INVALID");
    const maxH=doc.page.height-doc.page.margins.top-doc.page.margins.bottom-22;
    const target=Math.min(w*Number(n.attrs["data-width"])/100,maxH*asset.width/asset.height);
    const h=target*asset.height/asset.width;
    room(h+8);const y=doc.y;
    doc.image(asset,x+(w-target)/2,y,{width:target,height:h});doc.y=y+h+8;
  }
  function table(n,x,w){
    const rows=[];
    function scan(items){for(const c of items)if(c.tag==="tr")rows.push(c.children.filter(v=>["th","td"].includes(v.tag)));else if(["thead","tbody","tfoot"].includes(c.tag))scan(c.children);}
    scan(n.children);
    if(!rows.length)return;
    const span=c=>Number(c.attrs.colspan||1);
    const cols=Math.max(...rows.map(row=>row.reduce((sum,c)=>sum+span(c),0)));
    if(cols>12||rows.length>150||rows.some(row=>row.some(c=>Number(c.attrs.rowspan||1)>1)))throw Error("DOCUMENT_RICH_TABLE_COMPLEX");
    const columns=n.attrs["data-block"]==="columns"&&cols===2;
    const size=columns?bodySize:Math.max(9,bodySize-1.5),lineHeight=size*1.45,pad=columns?9:5;
    const prepared=rows.map(row=>{
      let at=0;
      const cells=row.map(c=>{
        const cw=w*span(c)/cols;
        if(c.children.some(v=>["table","img"].includes(v.tag)))throw Error("DOCUMENT_RICH_TABLE_COMPLEX");
        const item={x:x+at,width:cw,head:c.tag==="th",lines:wrap(doc,inlineRuns(c.children,{language,bold:c.tag==="th"}),cw-2*pad,size,printable)};
        at+=cw;return item;
      });
      return {cells,lines:Math.max(1,...cells.map(c=>c.lines.length)),header:cells.length>0&&cells.every(c=>c.head)};
    });
    function paint(row,offset,count){
      const y=doc.y,h=count*lineHeight+2*pad;
      for(const c of row.cells){
        doc.rect(c.x,y,c.width,h).fill(c.head?"#e8eff7":"#ffffff");
        if(!columns)doc.lineWidth(.5).rect(c.x,y,c.width,h).stroke("#b7c7da");
        else if(c.x>x)doc.rect(c.x,y,.7,h).fill("#b7c7da");
        c.lines.slice(offset,offset+count).forEach((line,i)=>drawLine(doc,line,c.x+pad,y+pad+i*lineHeight,size,ink));
      }
      doc.y=y+h;
    }
    const header=prepared[0]?.header&&prepared[0].lines<=8?prepared[0]:null;
    for(const [index,row] of prepared.entries()){
      let at=0;
      while(at<row.lines){
        const remaining=()=>Math.floor((doc.page.height-doc.page.margins.bottom-doc.y-2*pad)/lineHeight);
        if(remaining()<1||(at===0&&row.lines<=Math.floor((doc.page.height-doc.page.margins.top-doc.page.margins.bottom-2*pad)/lineHeight)&&remaining()<row.lines)){
          doc.addPage();if(header&&index>0&&remaining()>header.lines+2)paint(header,0,header.lines);
        }
        const count=Math.min(row.lines-at,remaining());
        if(count<1)throw Error("DOCUMENT_RICH_TABLE_COMPLEX");
        paint(row,at,count);at+=count;
      }
    }
    doc.y+=8;
  }
  function flow(items,x=left,w=width,level=0,style={}){
    if(w<30||level>30)throw Error("DOCUMENT_RICH_CONTENT_INVALID");
    let inline=[];
    const flush=()=>{if(inline.length&&inline.some(n=>n.tag==="br"||n.text?.trim()||n.children?.length))paragraph(inline,x,w,bodySize,style);inline=[];};
    for(const n of items){
      if(n.text!==undefined||inlineTags.has(n.tag)){inline.push(n);continue;}
      flush();
      const block=n.attrs["data-block"];
      if(block&&["p","blockquote"].includes(n.tag)&&!n.children.some(c=>c.tag&&!inlineTags.has(c.tag))){
        if(n.tag==="blockquote")notice(n,x,w,style);
        else {
          if(block==="signature"){
            const size=Math.max(9,bodySize-1);
            const count=wrap(doc,inlineRuns(n.children,{...style,language}),w,size,printable).length;
            const h=35+count*size*1.45+(n===root.at(-1)?closingSpace:0);
            room(h<=doc.page.height-doc.page.margins.top-doc.page.margins.bottom?h:36+bodySize*1.45);
            doc.rect(x,doc.y+24,w*.66,.7).fill("#70869b");doc.y+=30;
          }
          paragraph(n.children,x,w,Math.max(9,bodySize-1),{...style,italic:block==="caption"},"#47617a");
        }
        continue;
      }
      if(n.tag==="img"){image(n,x,w);continue;}
      if(n.tag==="table"){table(n,x,w);continue;}
      if(n.tag==="hr"){room(12);doc.rect(x,doc.y+4,w,.6).fill("#b7c7da");doc.y+=12;continue;}
      if(/^h[1-6]$/.test(n.tag)){room(38);paragraph(n.children,x,w,Math.max(bodySize+1,16-Number(n.tag[1])),{...style,bold:true},navy);continue;}
      if(["ul","ol"].includes(n.tag)){
        let index=0;
        for(const li of n.children.filter(c=>c.tag==="li")){
          index++;
          const check=block==="checklist",indent=Math.min(Math.max(18,bodySize+5),w/3);
          const prefix=check?"":n.tag==="ol"?index+". ":"• ";
          if(check){
            room(bodySize*1.45);
            doc.lineWidth(.8).rect(x+1,doc.y+1,bodySize*.8,bodySize*.8).stroke(navy);
          }
          const own=li.children.filter(c=>!["ul","ol"].includes(c.tag));
          paragraph([{text:prefix},...own],x+indent,w-indent,bodySize,style);
          flow(li.children.filter(c=>["ul","ol"].includes(c.tag)),x+indent,w-indent,level+1,style);
        }
        continue;
      }
      if(n.tag==="blockquote"){flow(n.children,x+12,w-12,level+1,{...style,italic:true});continue;}
      if(n.tag==="p"||n.tag==="div"||n.tag==="pre"||n.tag==="li"){
        if(n.children.some(c=>c.tag&&!inlineTags.has(c.tag)))flow(n.children,x,w,level+1,style);
        else paragraph(n.children,x,w,bodySize,style);
        continue;
      }
      flow(n.children,x,w,level+1,style);
    }
    flush();
  }
  flow(root);
}
