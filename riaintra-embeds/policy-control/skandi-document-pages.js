// One editable text flow. Native column fragmentation keeps selections, lists,
// images and undo intact. Browsers without wrapped columns page horizontally.
(()=>{
"use strict";
let dispose=()=>{},zoomLevel=0;
function clear(){dispose();dispose=()=>{};}
function mount(host,layout){
  clear();
  const sheet=host?.firstElementChild;
  if(!sheet||!window.ResizeObserver||!window.CSS?.supports("column-fill","auto"))return;
  const wrapped=CSS.supports("column-height","300px")&&CSS.supports("column-wrap","wrap");
  const letter=layout.issuerDetails?.region==="US";
  const width=letter?816:794,height=letter?1056:1123,gap=24,step=(wrapped?height:width)+gap;
  const band=sheet.firstElementChild,foot=sheet.lastElementChild;
  // Repeat the issuer block only. Recipient, language controls, editable
  // content and document control stay in the single live text flow.
  const mast=sheet.querySelector(".sf-letterhead");
  mast?.remove();
  const form=sheet.classList.contains("sf-sheet");
  const flow=form?document.createElement("div"):sheet.querySelector("article");
  const record=foot.querySelector(".sf-control");
  if(form){
    for(const node of [...sheet.children])if(node!==band&&node!==foot)flow.append(node);
  }
  if(record)flow.append(record);
  const papers=document.createElement("div");
  papers.className="dc-papers";
  const sleeve=document.createElement("div"),viewport=document.createElement("div");
  sleeve.className="dc-sleeve";viewport.className="dc-viewport";
  sheet.classList.add("dc-print");
  sheet.style.width=width+"px";
  sheet.style.setProperty("--paper-height",height+"px");
  flow.classList.add("dc-flow");
  if(wrapped)flow.classList.add("dc-stack");
  // The host raises form inputs to 16px. Only the print surface uses points.
  // These styles stay on the editor wrappers, outside the saved section HTML.
  for(const node of flow.querySelectorAll("[data-live],.sf-label,.sf-heading,.dc-prose>h3,.sf-rich-content,.document-rich-content")){
    const key=node.dataset.live;
    const size=node.matches(".sf-heading")?"max(11pt,calc(var(--sf-body,10pt) + 1pt))":
      node.matches(".dc-prose>h3")?"var(--heading,14pt)":key==="title"?(form?"17pt":sheet.classList.contains("sf-certificate")?"24pt":"18pt"):
      key==="label"||node.matches(".sf-label")?"calc(var(--sf-body,10pt) * .75)":"var(--sf-body,10.5pt)";
    node.style.setProperty("font-size",size,"important");
  }
  sheet.replaceChildren(papers,flow);
  const bar=document.createElement("div");
  bar.className="dc-page-bar";
  bar.innerHTML='<span>'+(letter?"Letter":"A4")+'</span><button type="button" aria-label="Previous sheet">‹</button><output aria-label="Page number"></output><button type="button" aria-label="Next sheet">›</button><select aria-label="Go to page" class="dc-go"></select><select aria-label="Page zoom" class="dc-zoom"><option value="0">Fit</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.25">125%</option><option value="1.5">150%</option></select>';
  host.replaceChildren(bar,viewport);viewport.append(sleeve);sleeve.append(sheet);
  const [prev,next]=bar.querySelectorAll("button"),counter=bar.querySelector("output");
  const [jump,zoom]=bar.querySelectorAll("select");
  const preview=host.closest(".dc-preview");
  let count=0,current=0,scale=1,frame=0;
  zoom.value=String(zoomLevel);
  function position(){
    const top=Math.max(0,Math.max(0,preview.getBoundingClientRect().top)+bar.offsetHeight-viewport.getBoundingClientRect().top);
    const page=Math.round((wrapped?top:viewport.scrollLeft)/scale/step);
    current=Math.min(count-1,Math.max(0,page));
    const label=(current+1)+" / "+count;
    if(counter.textContent!==label)counter.textContent=label;
    if(jump.selectedIndex!==current)jump.selectedIndex=current;
    prev.disabled=current===0;next.disabled=current>=count-1;
  }
  function measure(){
    frame=0;
    if(!host.isConnected||!viewport.clientWidth)return;
    scale=zoomLevel||Math.min(1,viewport.clientWidth/width);
    sheet.style.transform="scale("+scale+")";
    const headerHeight=mast?.offsetHeight||84;
    const footerHeight=foot.offsetHeight||90;
    sheet.style.setProperty("--dc-top",Math.max(146,headerHeight+64)+"px");
    sheet.style.setProperty("--dc-bottom",Math.max(136,footerHeight+42)+"px");
    const extent=wrapped?flow.offsetHeight:flow.scrollWidth;
    const n=Math.max(1,Math.ceil((extent+(wrapped?0:168)-1)/step));
    sleeve.style.width=Math.floor((width+(wrapped?0:(n-1)*step))*scale)+"px";
    sleeve.style.height=Math.ceil((height+(wrapped?(n-1)*step:0))*scale)+"px";
    if(n!==count){
      count=n;
      jump.hidden=count===1;
      jump.replaceChildren(...Array.from({length:count},(_,i)=>new Option("Page "+(i+1),String(i))));
      while(papers.childElementCount>count)papers.lastElementChild.remove();
      for(let i=papers.childElementCount;i<count;i++){
        const paper=document.createElement("div");
        paper.className="dc-paper";
        paper.style[wrapped?"top":"left"]=i*step+"px";
        const head=band.cloneNode(false),footer=i===0?foot:foot.cloneNode(true);
        head.className="dc-band";
        if(i)footer.removeAttribute("id");
        footer.classList.add("dc-folio");
        paper.append(head);
        if(mast){
          const logoRow=i===0?mast:mast.cloneNode(true);
          if(i)logoRow.setAttribute("aria-hidden","true");
          paper.append(logoRow);
        }
        paper.append(footer);papers.append(paper);
        window.SkandiForm.refreshLogos?.(paper);
      }
      [...papers.children].forEach((paper,i)=>{
        const copy=paper.querySelector(".sf-copy,.dc-folio span:last-child");
        if(copy){
          copy.dataset.mode??=copy.textContent;
          copy.textContent=[copy.dataset.mode,(i+1)+" / "+count].filter(Boolean).join("  ·  ");
        }
      });
    }
    position();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(measure);}
  function go(i){
    if(!wrapped)viewport.scrollLeft=i*step*scale;
    else papers.children[i]?.scrollIntoView({block:"start",inline:"nearest",behavior:"instant"});
    position();
  }
  prev.onclick=()=>go(current-1);next.onclick=()=>go(current+1);
  jump.onchange=()=>go(Number(jump.value));
  zoom.onchange=()=>{const i=current;zoomLevel=Number(zoom.value);measure();go(i);};
  const sizes=new ResizeObserver(schedule),edits=new MutationObserver(schedule);
  sizes.observe(viewport);sizes.observe(flow);sizes.observe(foot);
  if(mast)sizes.observe(mast);
  edits.observe(flow,{subtree:true,childList:true,characterData:true,attributes:true});
  flow.addEventListener("load",schedule,true);
  viewport.addEventListener("scroll",position);
  window.addEventListener("scroll",position,true);
  document.fonts?.ready.then(()=>{if(sheet.isConnected)schedule();});
  measure();
  dispose=()=>{
    sizes.disconnect();edits.disconnect();cancelAnimationFrame(frame);
    flow.removeEventListener("load",schedule,true);
    window.removeEventListener("scroll",position,true);
    viewport.removeEventListener("scroll",position);
  };
}
window.SkandiPages=Object.freeze({mount,clear});
})();
