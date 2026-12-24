// Shared authoring controls. Source images stay in the document, never in a
// public media bucket. The exact preview is the server-generated PDF, not CSS.
(()=>{
"use strict";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ranges=new WeakMap();
const editorFor=el=>el?.closest("[data-dc-rich], [data-rich-id]");
function remember(){
  const selection=window.getSelection();
  if(!selection?.rangeCount)return;
  const node=selection.anchorNode;
  const editor=editorFor(node?.nodeType===1?node:node?.parentElement);
  if(editor&&editor.contains(selection.focusNode))ranges.set(editor,selection.getRangeAt(0).cloneRange());
}
document.addEventListener("selectionchange",remember);
function restore(editor){
  editor.focus();
  const selection=window.getSelection(),range=ranges.get(editor);
  if(range&&editor.contains(range.commonAncestorContainer)){
    selection.removeAllRanges();selection.addRange(range);
  }else{
    const next=document.createRange();next.selectNodeContents(editor);next.collapse(false);selection.removeAllRanges();selection.addRange(next);
  }
}
function changed(editor){editor.dispatchEvent(new Event("input",{bubbles:true}));remember();}
function insert(editor,html){
  if(!editor.isConnected||editor.getAttribute("contenteditable")!=="true")return;
  restore(editor);document.execCommand("insertHTML",false,html);changed(editor);
}
function command(editor,cmd,value){
  restore(editor);document.execCommand("styleWithCSS",false,false);
  document.execCommand(cmd,false,value||null);changed(editor);
}
const button=(action,label,title=label)=>'<button type="button" data-rich-action="'+esc(action)+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+label+'</button>';
function fontSizes(value){
  return [null,9,10,11,12,13,14,15,16].map(size=>`<option value="${size||""}" ${value===size?"selected":""}>${size?size+" pt":"Standard"}</option>`).join("");
}
function references(editor){
  const context=window.SKANDICreator.referenceContext();
  if(!context)return;
  const dialog=document.createElement("dialog");
  dialog.className="dc-references";
  dialog.setAttribute("aria-label","Insert reference");
  dialog.innerHTML=`<form method="dialog"><header><strong>Insert reference</strong><button>Close</button></header></form>
    <div class="dc-ref-choices"><button type="button" aria-pressed="true">This document</button>
      <button type="button" aria-pressed="false">Published documents</button></div>
    <label>Link text<input maxlength="240" placeholder="Use the title of the destination"></label>
    <input type="search" aria-label="Find a destination" placeholder="Search by title or code">
    <p role="status"></p><div class="dc-ref-results"></div>`;
  const [local,external]=dialog.querySelectorAll(".dc-ref-choices button");
  const [label,filter]=dialog.querySelectorAll("input"),list=dialog.lastElementChild,note=dialog.querySelector("p");
  const selected=ranges.get(editor)?.toString().trim()||"";
  label.value=selected.slice(0,240);
  let docs=null,other=false,loading=false,unavailable=false,error="";
  function render(){
    const query=filter.value.trim().toLowerCase();
    local.setAttribute("aria-pressed",String(!other));external.setAttribute("aria-pressed",String(other));
    list.replaceChildren();
    const entries=other?docs||[]:context.sections;
    for(const item of entries){
      const title=item.text||item.title||item.code;
      const meta=other?[item.source,item.code].filter(Boolean).join(" · "):"";
      if(!title||!(title+" "+meta).toLowerCase().includes(query))continue;
      const choice=document.createElement("button");choice.type="button";choice.textContent=title;
      if(meta){const line=document.createElement("small");line.textContent=meta;choice.append(line);}
      choice.onclick=()=>{
        const href=other?item.href:"#"+(item.anchor||item.assign());
        if(!/^(?:#ref-[a-zA-Z0-9_-]{1,80}|https:\/\/[^\s\\]+)$/.test(href)){
          note.textContent="This destination is unavailable.";return;
        }
        dialog.close();
        insert(editor,`<a href="${esc(href)}" rel="noopener noreferrer">${esc(label.value.trim()||item.label||title)}</a>`);
      };
      list.append(choice);
    }
    note.textContent=other&&loading?"Loading published documents…":other&&error?error:
      other&&unavailable?"DocuNet could not be loaded. Only policies are available.":
      !list.childElementCount?(other?"No matching published documents.":"No matching sections. Conditional sections cannot be targets."):
      other?(context.staff?"Readers need their own permission to open staff documents.":"Only public documents are shown."):"Choose a section to jump to.";
  }
  external.onclick=async()=>{
    other=true;filter.value="";
    if(docs||loading)return render();
    loading=true;error="";render();
    try{
      const result=await context.list();
      if(!Array.isArray(result.documents))throw Error();
      docs=result.documents;unavailable=!!result.libraryUnavailable;
    }catch{error="Could not load the document list. Select Published documents to retry.";}
    finally{loading=false;render();}
  };
  local.onclick=()=>{other=false;filter.value="";render();};filter.oninput=render;
  dialog.onclose=()=>dialog.remove();
  (document.getElementById("creator")?.parentElement||document.body).append(dialog);render();dialog.showModal();filter.focus();
}
// These are printed content. Interactive answers and signature requests have
// separate validation and permissions in the Fields and Details panels.
const blocks={
  note:["Information","Note text","Use a short instruction or explanation."],
  important:["Important","Important text","Highlight a deadline or action."],
  checklist:["Checklist","Items, one per line","Printed checkboxes. For submitted answers, add a Yes / No field."],
  columns:["Two columns","Left column","Compare two short passages side by side.","Right column"],
  facts:["Label and value","Labels, one per line","Enter the same number of labels and values.","Values, one per line"],
  signature:["Signature line","Signature label","For signing on paper. This does not request an electronic signature."],
  caption:["Caption","Caption text","Place a caption after a picture or a table."]
};
function blockMarkup(kind,a,b){
  const lines=text=>text.split(/\r?\n/).map(v=>v.trim()).filter(Boolean).map(esc);
  const text=v=>esc(v).replace(/\r?\n/g,"<br>");
  if(!a||blocks[kind][3]&&!b)return "";
  switch(kind){
    case "checklist":return `<ul data-block="checklist">${lines(a).map(v=>`<li>${v}</li>`).join("")}</ul>`;
    case "facts":{
      const labels=lines(a),values=lines(b);
      if(labels.length!==values.length||labels.length>150)return "";
      return `<table data-block="facts"><tbody>${labels.map((v,i)=>`<tr><th>${v}</th><td>${values[i]}</td></tr>`).join("")}</tbody></table>`;
    }
    case "columns":return `<table data-block="columns"><tbody><tr><td>${text(a)}</td><td>${text(b)}</td></tr></tbody></table>`;
    case "signature":case "caption":return `<p data-block="${kind}">${text(a)}</p>`;
    default:return `<blockquote data-block="${kind}">${text(a)}</blockquote>`;
  }
}
function openBlocks(accept){
  if(!window.SKANDICreator?.supportsBlocks?.())return;
  const dialog=document.createElement("dialog");
  dialog.className="dc-references dc-block-dialog";
  dialog.setAttribute("aria-label","Add block");
  dialog.innerHTML=`<form>
    <header><strong>Add block</strong><button type="button" data-close>Cancel</button></header>
    <div class="dc-block-kinds">${Object.entries(blocks).map(([id,[label]])=>`<button type="button" data-kind="${id}">${label}</button>`).join("")}</div>
    <p id="dcBlockHint"></p>
    <div class="dc-block-values">${["first","second"].map(key=>`<label><span></span><textarea name="${key}" rows="3" maxlength="6000" aria-describedby="dcBlockHint"></textarea></label>`).join("")}</div>
    <div class="dc-block-preview document-rich-content"></div>
    <footer><span role="status"></span><button type="submit">Insert block</button></footer></form>`;
  const form=dialog.querySelector("form"),[first,second]=form.querySelectorAll("textarea");
  const status=form.querySelector("[role=status]"),preview=form.querySelector(".dc-block-preview");
  let kind;
  const value=()=>blockMarkup(kind,first.value.trim(),second.value.trim());
  function display(){
    const html=value();
    preview.hidden=!html;preview.innerHTML=html;
    status.textContent=!html&&kind==="facts"&&first.value.trim()&&second.value.trim()?"Match labels to values, up to 150 rows.":"";
    form.querySelector("[type=submit]").disabled=!html;
  }
  const choices=form.querySelectorAll("[data-kind]");
  function choose(key){
    kind=key;
    for(const item of choices)item.setAttribute("aria-pressed",String(item.dataset.kind===key));
    const [,label,hint,other]=blocks[key];
    first.previousElementSibling.textContent=label;
    second.previousElementSibling.textContent=other||"";
    second.parentNode.hidden=!other;
    form.querySelector("#dcBlockHint").textContent=hint;
    display();
  }
  choices.forEach(item=>item.onclick=()=>choose(item.dataset.kind));
  form.querySelector("[data-close]").onclick=()=>dialog.close();
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  form.oninput=display;
  form.onsubmit=e=>{
    e.preventDefault();
    const html=value();if(!html)return;
    dialog.close();accept(html);
  };
  (document.getElementById("creator")?.parentElement||document.body).append(dialog);
  choose("note");dialog.showModal();first.focus();
}
// Insert beside a table/list rather than nesting invalid blocks in a cell.
// A paragraph can be split at the caret without dropping either half.
function placeBlock(editor,html){
  if(!editor.isConnected||editor.getAttribute("contenteditable")!=="true")return;
  restore(editor);
  const selection=window.getSelection(),range=selection.getRangeAt(0);
  range.collapse(false);
  let node=range.startContainer;
  if(node!==editor){
    while(node.parentNode&&node.parentNode!==editor)node=node.parentNode;
    if(node.parentNode!==editor)return;
    if(node.nodeName==="P"&&!node.dataset.block){
      const tail=range.cloneRange();tail.setEnd(node,node.childNodes.length);
      const rest=document.createElement("p");rest.append(tail.extractContents());
      if(rest.hasChildNodes())node.after(rest);
    }
    if(node.nodeType===1)range.setStartAfter(node);
  }
  const fragment=range.createContextualFragment(html),last=fragment.lastChild;
  range.insertNode(fragment);
  const next=last.nextSibling;
  if(next)range.setStartBefore(next);
  else{
    const line=document.createElement("p");line.append(document.createElement("br"));last.after(line);range.setStart(line,0);
  }
  range.collapse(true);selection.removeAllRanges();selection.addRange(range);changed(editor);
}
function extraToolbar(){return (window.SKANDICreator?.supportsBlocks?.()?button("blocks","Block","Add a document block"):"")+(window.SKANDICreator?.supportsLayout?.()?button("reference","Reference","Link to a section or published document")+button("unlink","Unlink","Remove link"):"")+button("table","Table","Insert editable table")+button("row","Add row")+button("column","Add column")+button("image","Image","Import a local image")+button("resize-image","Image size","Change selected image width");}
function toolbar(){return '<div class="doc-rich-toolbar">'+button("bold","<b>B</b>","Bold")+button("italic","<i>I</i>","Italic")+button("underline","<u>U</u>","Underline")+button("strikeThrough","<s>S</s>","Strikethrough")+button("heading","Heading")+button("paragraph","Paragraph")+button("insertUnorderedList","• List","Bulleted list")+button("insertOrderedList","1. List","Numbered list")+button("link","Link")+extraToolbar()+button("undo","Undo")+button("redo","Redo")+button("removeFormat","Clear formatting")+'</div>';}
function table(editor){
  const rows=Number(window.prompt("Number of rows (including header, 2–30)","4"));
  if(!Number.isInteger(rows)||rows<2||rows>30)return;
  const cols=Number(window.prompt("Number of columns (1–8)","3"));
  if(!Number.isInteger(cols)||cols<1||cols>8)return;
  const header="<thead><tr>"+Array.from({length:cols},(_,i)=>"<th>Column "+(i+1)+"</th>").join("")+"</tr></thead>";
  const body="<tbody>"+Array.from({length:rows-1},()=>"<tr>"+Array.from({length:cols},()=>"<td><br></td>").join("")+"</tr>").join("")+"</tbody>";
  insert(editor,"<table>"+header+body+"</table><p><br></p>");
}
function selectedElement(editor,selector){
  const node=ranges.get(editor)?.startContainer;
  const el=node?.nodeType===1?node:node?.parentElement;
  const match=el?.closest(selector);
  return match&&editor.contains(match)?match:null;
}
function expandTable(editor,kind){
  const cell=selectedElement(editor,"td,th"),row=cell?.parentElement,table=row?.closest("table");
  if(!table){window.alert("Place the cursor inside a table cell first.");return;}
  if([...table.querySelectorAll("td,th")].some(c=>c.colSpan!==1||c.rowSpan!==1)){window.alert("Merged-cell tables cannot be resized here.");return;}
  if(kind==="row"){
    if(table.rows.length>=150){window.alert("The table has reached its row limit.");return;}
    const target=table.tBodies[0]||table.createTBody(),newRow=target.insertRow();
    for(let i=0;i<row.cells.length;i++)newRow.insertCell().append(document.createElement("br"));
  }else{
    if([...table.rows].some(r=>r.cells.length>=12)){window.alert("The table has reached its column limit.");return;}
    for(const r of table.rows){const newCell=document.createElement(r.parentElement.tagName==="THEAD"?"th":"td");newCell.append(document.createElement("br"));r.append(newCell);}
  }
  changed(editor);
}
function widthChoice(fallback="100"){
  const raw=window.prompt("Image width as a percentage of the text area (25, 50, 75 or 100)",fallback);
  if(raw===null)return null;
  if(!["25","50","75","100"].includes(raw)){window.alert("Choose 25, 50, 75 or 100.");return null;}
  return raw;
}
async function compressedImage(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024)throw Error("Choose a JPG, PNG or WebP image up to 12 MB.");
  const url=URL.createObjectURL(file),img=new Image();
  try{
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("This image could not be opened."));img.src=url;});
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw Error("Choose a smaller image.");
    let scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight)),quality=.85;
    for(let i=0;i<12;i++){
      const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext("2d");ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encoded=canvas.toDataURL("image/jpeg",quality);
      if(window.SkandiForm.richImage(encoded))return encoded;
      if(quality>.58)quality-=.12;else{scale*=.8;quality=.8;}
    }
    throw Error("The image could not fit the document image limit. Use a smaller image.");
  }finally{URL.revokeObjectURL(url);}
}
function importImage(editor){
  const picker=document.createElement("input");picker.type="file";picker.accept="image/jpeg,image/png,image/webp";
  picker.addEventListener("change",async()=>{
    const file=picker.files?.[0];if(!file)return;
    const width=widthChoice();if(!width)return;
    const alt=window.prompt("Image description (alternative text)",file.name.replace(/\.[^.]+$/,""));
    if(alt===null)return;
    try{const src=await compressedImage(file);if(editor.isConnected)insert(editor,'<p><img src="'+esc(src)+'" alt="'+esc(alt.slice(0,160))+'" data-width="'+width+'"></p><p><br></p>');}
    catch(e){window.alert(e.message||"Image import failed.");}
  },{once:true});picker.click();
}
document.addEventListener("mousedown",e=>{if(e.target.closest("[data-rich-action]")){remember();e.preventDefault();}});
document.addEventListener("click",e=>{
  const action=e.target.closest("[data-rich-action]");
  if(!action)return;
  const toolbar=action.closest(".doc-rich-toolbar,.rich-toolbar");
  const editor=toolbar?.closest(".dc-canvas-tools")?document.querySelector("#dcPage [data-live=body].dc-selected"):toolbar?.nextElementSibling;
  if(!editor||editor.getAttribute("contenteditable")!=="true")return;
  const kind=action.dataset.richAction;
  if(kind==="blocks")return openBlocks(html=>placeBlock(editor,html));
  if(kind==="reference")return references(editor);
  if(kind==="unlink")return command(editor,"unlink");
  if(kind==="table")return table(editor);
  if(kind==="row"||kind==="column")return expandTable(editor,kind);
  if(kind==="image")return importImage(editor);
  if(kind==="resize-image"){
    const range=ranges.get(editor),node=range?.startContainer,index=range?.startOffset;
    const image=selectedElement(editor,"img")||(node?.nodeType===1?node.childNodes[index]:null);
    if(image?.tagName!=="IMG"||!editor.contains(image)){window.alert("Select an image in this section first.");return;}
    const width=widthChoice(image.dataset.width||"100");if(width){image.dataset.width=width;changed(editor);}return;
  }
  if(kind==="heading"||kind==="paragraph")return command(editor,"formatBlock",kind==="heading"?"h3":"p");
  if(kind==="link"){
    const url=window.prompt("HTTPS link");if(url&&/^https:\/\/[^\s\\]+$/i.test(url))command(editor,"createLink",url);return;
  }
  if(["bold","italic","underline","strikeThrough","insertUnorderedList","insertOrderedList","undo","redo","removeFormat"].includes(kind))command(editor,kind);
});
document.addEventListener("paste",e=>{
  const editor=editorFor(e.target);if(!editor)return;
  const html=e.clipboardData?.getData("text/html"),text=e.clipboardData?.getData("text/plain");
  if(!html&&!text)return;
  e.preventDefault();remember();
  insert(editor,html?window.SkandiForm.richHtml(html):esc(text).replace(/\r?\n/g,"<br>"));
});
let activePreview=null;
async function showPdf(file){
  if(!file?.base64?.startsWith("JVBER"))throw Error("CREATOR_UNCONFIRMED");
  activePreview?.close();
  const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
  const overlay=document.createElement("div");overlay.className="doc-pdf-overlay";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Actual PDF preview");
  overlay.innerHTML='<section class="doc-pdf-dialog"><header class="doc-pdf-toolbar"><strong>Actual PDF preview</strong><button type="button" data-pdf="prev" aria-label="Previous page">Previous</button><span data-pdf="count">Loading…</span><button type="button" data-pdf="next">Next</button><label>Zoom <select data-pdf="zoom"><option value="fit">Fit page</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option></select></label><a data-pdf="download">Download PDF</a><button type="button" data-pdf="close">Close</button></header><p class="doc-pdf-status" role="status">Rendering the actual generated PDF…</p><div class="doc-pdf-viewport"><div class="doc-pdf-paper"><canvas aria-label="Rendered PDF page"></canvas><div class="doc-pdf-links"></div></div></div></section>';
  const get=k=>overlay.querySelector('[data-pdf="'+k+'"]'),canvas=overlay.querySelector("canvas"),viewport=overlay.querySelector(".doc-pdf-viewport"),status=overlay.querySelector(".doc-pdf-status");
  let pdf=null,task=null,index=1,serial=0,closed=false,resizeObserver;
  const close=()=>{
    if(closed)return;closed=true;serial++;task?.cancel();resizeObserver?.disconnect();pdf?.destroy();URL.revokeObjectURL(url);
    overlay.remove();document.removeEventListener("keydown",key);if(activePreview?.close===close)activePreview=null;
  };
  const key=e=>{if(e.key==="Escape")close();};
  activePreview={close};document.addEventListener("keydown",key);(document.getElementById("creator")?.parentElement||document.body).append(overlay);
  get("download").href=url;get("download").download="preview-"+(file.fileName||"document.pdf");get("close").onclick=close;get("close").focus();
  const layer=overlay.querySelector(".doc-pdf-links");
  async function jump(dest,version){
    try{
      const target=typeof dest==="string"?await pdf.getDestination(dest):dest;
      const pageNumber=(Number.isInteger(target[0])?target[0]:await pdf.getPageIndex(target[0]))+1;
      if(closed||version!==serial||pageNumber<1||pageNumber>pdf.numPages)return;
      index=pageNumber;
      await draw();
      const page=await pdf.getPage(index);
      if(closed||serial!==version+1)return;
      const view=page.getViewport({scale:canvas.clientWidth/page.view[2]});
      viewport.scrollTop=target[1]?.name==="XYZ"&&Number.isFinite(target[3])?
        Math.max(0,view.convertToViewportPoint(0,target[3])[1]-16):0;
    }catch{if(!closed)status.textContent="This reference could not be opened.";}
  }
  async function linkLayer(page,view,version){
    const annotations=await page.getAnnotations();
    if(closed||version!==serial)return;
    for(const a of annotations){
      if(a.subtype!=="Link"||!a.rect||!a.dest&&!/^https?:\/\//i.test(a.url||""))continue;
      const link=document.createElement("a");
      const [x,y,x2,y2]=view.convertToViewportRectangle(a.rect);
      Object.assign(link.style,{left:Math.min(x,x2)+"px",top:Math.min(y,y2)+"px",width:Math.abs(x2-x)+"px",height:Math.abs(y2-y)+"px"});
      if(a.dest){
        link.href="#";link.title="Go to referenced section";
        link.onclick=e=>{e.preventDefault();void jump(a.dest,version);};
      }else{
        link.href=a.url;link.title=a.url;link.target="_blank";link.rel="noopener noreferrer";
      }
      link.setAttribute("aria-label",link.title);layer.append(link);
    }
  }
  async function draw(){
    if(!pdf||closed)return;
    const version=++serial;layer.replaceChildren();
    if(task){task.cancel();try{await task.promise;}catch{}}
    if(closed||version!==serial)return;
    const page=await pdf.getPage(index);if(closed||version!==serial)return;
    const natural=page.getViewport({scale:96/72}),zoom=get("zoom").value;
    const fit=Math.min(1,Math.max(.15,(viewport.clientWidth-28)/natural.width),Math.max(.15,(viewport.clientHeight-28)/natural.height));
    const cssScale=zoom==="fit"?fit:Number(zoom),dpr=Math.min(2,window.devicePixelRatio||1);
    const v=page.getViewport({scale:96/72*cssScale*dpr});
    canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);canvas.style.width=(natural.width*cssScale)+"px";canvas.style.height=(natural.height*cssScale)+"px";
    get("count").textContent=index+" / "+pdf.numPages;get("prev").disabled=index===1;get("next").disabled=index===pdf.numPages;
    const mm=(n=>Math.round(n*25.4/72));status.textContent=mm(page.view[2]-page.view[0])+" × "+mm(page.view[3]-page.view[1])+" mm · "+(zoom==="fit"?"Fit page":Math.round(cssScale*100)+"% CSS print scale")+" · Draft preview, not published";
    task=page.render({canvasContext:canvas.getContext("2d"),viewport:v});
    try{await task.promise;}catch(e){if(e.name!=="RenderingCancelledException"&&!closed)status.textContent="Preview rendering failed. Download the PDF to inspect it.";return;}
    try{await linkLayer(page,page.getViewport({scale:96/72*cssScale}),version);}
    catch{if(!closed&&version===serial)status.textContent+=" · Open the downloaded PDF to follow links.";}
  }
  get("prev").onclick=()=>{if(index>1){index--;void draw();}};
  get("next").onclick=()=>{if(pdf&&index<pdf.numPages){index++;void draw();}};
  get("zoom").onchange=()=>void draw();
  try{
    const pdfjs=await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
    if(closed)return;
    pdf=await pdfjs.getDocument({data:bytes,useSystemFonts:true}).promise;
    if(closed){pdf.destroy();return;}
    await draw();
    if("ResizeObserver" in window){resizeObserver=new ResizeObserver(()=>{if(get("zoom").value==="fit")void draw();});resizeObserver.observe(viewport);}
  }catch(e){if(!closed)status.textContent="The PDF viewer is unavailable. Download the generated PDF to inspect exact pagination.";}
}
window.SkandiRich=Object.freeze({fontSizes,toolbar,extraToolbar,showPdf,openBlocks});
})();
