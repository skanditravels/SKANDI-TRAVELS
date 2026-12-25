// Local Zebra export for an existing, issued ATB ticket. The regular
// document preview is responsible for authorization and storage checks.
// No reservation data is fetched or changed by this extension.
(function(){
  "use strict";

  // ATB stock enters short edge first. Work in the Zebra printhead's
  // native dots/mm, not CSS pixels or rounded marketing DPI.
  function atbZebraProfile(setting){
    const density=Number(setting);
    if(![8,12].includes(density))throw Error("ZPL_RESOLUTION");
    return {density,width:Math.round(82.55*density),height:Math.round(203.2*density)};
  }

  // ASCII graphic fields contain only pixels. Neither passenger text nor
  // barcode bytes can become ZPL instructions. Each band is well below
  // ^GF's 99,999-byte limit, including at 12 dots/mm.
  function atbGraphicZpl(rgba,{width,height}){
    if(rgba.length!==width*height*4)throw Error("ZPL_BITMAP");
    const stride=Math.ceil(width/8);
    const hex=Array.from({length:256},(_,i)=>i.toString(16).toUpperCase().padStart(2,"0"));
    const job=["^XA","^PON^FWN^LH0,0","^PW"+width,"^LL"+height];
    let marks=0;
    for(let y=0;y<height;y+=128){
      const rows=Math.min(128,height-y),bytes=rows*stride;
      const field=new Uint8Array(bytes);
      for(let row=0;row<rows;row++){
        let i=(row+y)*width*4;
        for(let x=0;x<width;x++,i+=4){
          // A single threshold keeps thermal barcode edges free of dithering.
          if(rgba[i]*299+rgba[i+1]*587+rgba[i+2]*114<152000){
            field[row*stride+(x>>3)]|=128>>(x&7);
            marks++;
          }
        }
      }
      job.push("^FO0,"+y+"^GFA,"+bytes+","+bytes+","+stride+","+Array.from(field,b=>hex[b]).join("")+"^FS");
    }
    if(marks<width*height*.07||marks>width*height*.65)throw Error("ZPL_BLANK");
    job.push("^PQ1","^XZ");
    return job.join("\r\n")+"\r\n";
  }

  async function atbZebraJob(frame,setting){
    const doc=frame?.contentDocument;
    if(!doc?.querySelector('meta[name="skandi-atb"][content="3"]'))throw Error("ZPL_PREVIEW");
    const svg=doc.querySelector("svg")?.cloneNode(true);
    const symbol=svg?.querySelector('g[data-atb-symbol="PDF417"]');
    if(!symbol?.querySelector("path")||!svg.querySelector("image"))throw Error("ZPL_ARTWORK");
    const profile=atbZebraProfile(setting),{width,height,density}=profile;

    // Align the existing PDF417 paths to full printer dots before thresholding.
    // bwip-js encoded this exact issued symbol at two source units per module.
    const sw=Number(symbol.getAttribute("data-width")),sh=Number(symbol.getAttribute("data-height"));
    if(!(sw>0&&sh>0))throw Error("ZPL_SYMBOL");
    const moduleDots=Math.floor(Math.min(20.5*density*2/sw,59*density*2/sh));
    if(moduleDots<2)throw Error("ZPL_DENSITY");
    const scale=moduleDots/2;
    const left=Math.round(191.5*density-sw*scale/2),top=Math.round(46*density-sh*scale/2);
    svg.setAttribute("width",String(height));
    svg.setAttribute("height",String(width));
    svg.setAttribute("preserveAspectRatio","none");
    const sx=203.2/height,sy=82.55/width;
    symbol.setAttribute("transform","translate("+left*sx+" "+top*sy+") scale("+scale*sx+" "+scale*sy+")");
    symbol.setAttribute("shape-rendering","crispEdges");

    // Render the stored ticket locally, rotated 90 degrees clockwise. Never
    // submit this job or its artwork to an external conversion service.
    const image=new Image();
    const source=new XMLSerializer().serializeToString(svg);
    const url=URL.createObjectURL(new Blob([source],{type:"image/svg+xml;charset=utf-8"}));
    try{
      image.src=url;
      await image.decode();
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d",{alpha:false});
      ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
      ctx.translate(width,0);ctx.rotate(Math.PI/2);
      ctx.drawImage(image,0,0,height,width);
      // Some WebViews block nested image resources. Refuse an incomplete
      // bitmap even if its solid header would pass a blank-page check.
      const pixels=ctx.getImageData(0,0,width,height).data;
      function hasInk(x,y,w,h){
        let count=0;
        for(let cross=y;cross<y+h;cross++){
          for(let feed=x;feed<x+w;feed++){
            if(pixels[4*(feed*width+cross)]<100&&++count>100)return true;
          }
        }
        return false;
      }
      if(!hasInk(Math.round(12*density),width-22*density,38*density,8*density)||
        !hasInk(left,width-top-Math.ceil(sh*scale),Math.floor(sw*scale),Math.floor(sh*scale)))
        throw Error("ZPL_ARTWORK");
      return atbGraphicZpl(pixels,profile);
    }finally{URL.revokeObjectURL(url);}
  }

  async function downloadAtbZpl(){
    const frame=$("#atbTicketFrame"),select=$("#atbZebraDpi");
    if(!frame||!select||select.disabled||sessionUiSuspended)return;
    select.disabled=true;
    try{
      const zpl=await atbZebraJob(frame,select.value);
      if(sessionUiSuspended||frame!==$("#atbTicketFrame")||select!==$("#atbZebraDpi"))return;
      const url=URL.createObjectURL(new Blob([zpl],{type:"application/octet-stream"}));
      const link=document.createElement("a");
      link.href=url;link.download="SKANDI-ATB-"+select.value+"dpmm.zpl";
      document.body.appendChild(link);
      try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
    }catch(error){
      toast("Zebra file unavailable",error.message==="ZPL_DENSITY"?
        "This barcode needs a higher-resolution printer. Use the matching 300 dpi printer or print the PDF.":
        "Check the ticket preview and selected printhead, then retry.","warning");
    }finally{select.disabled=false;}
  }

  // Only the current ticket's sandboxed srcdoc is eligible. Capturing its
  // load also handles reopening an issued ticket from document history.
  const root=document.getElementById("modalRoot");
  root?.addEventListener("load",event=>{
    const frame=event.target;
    if(frame.id!=="atbTicketFrame"||frame.tagName!=="IFRAME"||!frame.hasAttribute("srcdoc")||
      frame!==root.querySelector("#atbTicketFrame")||sessionUiSuspended)return;
    const modal=frame.closest(".modal"),footer=modal?.querySelector(".modal-foot");
    if(!footer||modal.querySelector("#atbZebraDpi")||
      !frame.contentDocument?.querySelector('meta[name="skandi-atb"][content="3"]')||
      !frame.contentDocument.querySelector('g[data-atb-symbol="PDF417"] path'))return;
    modal.classList.add("lg");
    frame.insertAdjacentHTML("afterend",`<div class="field" style="margin-top:16px">
        <label for="atbZebraDpi">Zebra printhead</label>
        <select id="atbZebraDpi"><option value="8">203 dpi · 8 dots/mm</option><option value="12">300 dpi · 12 dots/mm</option></select>
        <p class="muted">3.25 × 8 in stock · 3.25 in edge first. Send the downloaded file as raw ZPL to the matching printer. Contains passenger data.</p>
      </div>`);
    const button=document.createElement("button");
    button.type="button";
    button.className="secondary";
    button.textContent="Download Zebra ZPL";
    button.addEventListener("click",downloadAtbZpl);
    footer.style.flexWrap="wrap";
    footer.insertBefore(button,footer.querySelector(".primary"));
  },true);
})();
