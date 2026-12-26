// Import only the named, tabular worksheets. Never evaluate Excel formulas,
// load drawings, or resolve external workbook relationships.
(()=>{
  "use strict";
  const invalid=message=>{throw Error(message)};
  const MAX=4*1024*1024;
  async function archive(file){
    if(!file.size||file.size>40*1024*1024)invalid("Choose an .xlsx workbook up to 40 MB.");
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
    const u16=n=>view.getUint16(n,true),u32=n=>view.getUint32(n,true);
    let end=bytes.length-22;
    while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
    if(end<0||u32(end)!==0x06054b50||u16(end+10)>3000)invalid("Unsupported workbook archive.");
    const files=new Map(),decoder=new TextDecoder("utf-8",{fatal:true});
    let pos=u32(end+16),budget=12*1024*1024;
    for(let i=0;i<u16(end+10);i++){
      if(u32(pos)!==0x02014b50)invalid("Incomplete workbook.");
      const path=decoder.decode(bytes.subarray(pos+46,pos+46+u16(pos+28)));
      if(files.has(path))invalid("Duplicate workbook component.");
      files.set(path,{offset:u32(pos+42),method:u16(pos+10),size:u32(pos+24),compressed:u32(pos+20)});
      pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
    }
    async function xml(path){
      const entry=files.get(path);
      if(!entry||entry.size>MAX||(budget-=entry.size)<0)invalid("Missing or oversized worksheet.");
      const {offset,method,size,compressed}=entry;
      if(u32(offset)!==0x04034b50||![0,8].includes(method))invalid("Unsupported worksheet compression.");
      const start=offset+30+u16(offset+26)+u16(offset+28);
      const stream=new Blob([bytes.subarray(start,start+compressed)]).stream();
      const reader=(method===8?stream.pipeThrough(new DecompressionStream("deflate-raw")):stream).getReader();
      const output=new Uint8Array(size);
      let n=0;
      for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        if(n+chunk.value.length>size){await reader.cancel();invalid("Invalid worksheet length.")}
        output.set(chunk.value,n);n+=chunk.value.length;
      }
      const text=decoder.decode(output);
      if(n!==size||/<!DOCTYPE|<!ENTITY/i.test(text))invalid("Invalid workbook XML.");
      const doc=new DOMParser().parseFromString(text,"application/xml");
      if(doc.querySelector("parsererror"))invalid("Invalid workbook XML.");
      return doc;
    }
    return {xml,files};
  }
  const nodes=(doc,key)=>Array.from(doc.getElementsByTagNameNS("*",key));
  const readText=node=>nodes(node,"t").map(x=>x.textContent).join("");
  async function read(file){
    const {xml,files}=await archive(file);
    const workbook=await xml("xl/workbook.xml");
    if(["true","1"].includes(nodes(workbook,"workbookPr")[0]?.getAttribute("date1904")))invalid("Use the 1900 date system.");
    const paths=new Map(nodes(await xml("xl/_rels/workbook.xml.rels"),"Relationship")
      .filter(r=>r.getAttribute("TargetMode")!=="External").map(r=>[r.getAttribute("Id"),r.getAttribute("Target")]));
    const strings=files.has("xl/sharedStrings.xml")?nodes(await xml("xl/sharedStrings.xml"),"si").map(readText):[];
    const out={};
    for(const title of ["Aircraft","Scenes","Cabin views","Points","Measurements"]){
      const sheet=nodes(workbook,"sheet").find(s=>s.getAttribute("name")===title);
      const path=paths.get(sheet?.getAttribute("r:id"))||"";
      if(!/^(?:\/xl\/)?worksheets\/sheet\d+\.xml$/.test(path))invalid("Missing sheet · "+title);
      const rows=nodes(await xml(path.startsWith("/")?path.slice(1):"xl/"+path),"row");
      if(rows.length>1500)invalid("Too many rows in "+title);
      const data=rows.filter(r=>Number(r.getAttribute("r"))>=5).map(r=>{
        const values=[];
        for(const cell of nodes(r,"c")){
          const ref=cell.getAttribute("r");
          if(!/^[A-Z]\d+$/.test(ref))continue;
          const value=nodes(cell,"v")[0]?.textContent,type=cell.getAttribute("t");
          values[ref.charCodeAt(0)-65]=type==="inlineStr"?readText(cell):type==="s"?strings[Number(value)]:value;
        }
        return values;
      });
      if(data[0]?.[0]!==({Aircraft:"Section",Scenes:"Ref","Cabin views":"Ref",Points:"Point ref",Measurements:"Guide"})[title])invalid("Unexpected headers · "+title);
      out[title]=data.slice(1).filter(r=>r[0]);
    }
    return out;
  }
  const transitions={"Walk forward":"walk","Turn left":"turnLeft","Turn right":"turnRight","Compare views":"compare","Dissolve":"fade","Stand up":"stand","Sit down":"sit","Return to aisle":"return"};
  function date(value){
    return /^\d{5}$/.test(value)?new Date((Number(value)-25569)*86400000).toISOString().slice(0,10):value;
  }
  function plan(data,assets,cabins){
    const rows=[],refs=new Map(),issues=[],numbers=new Set(),guides=new Map();
    const lower=s=>String(s||"").trim().toLowerCase();
    const num=(v,min=0,max=100)=>{
      if(!String(v??"").trim()||!Number.isFinite(Number(v))||Number(v)<min||Number(v)>max)invalid("Missing or invalid number · "+(v??"blank"));
      return Number(v);
    };
    const active=(r,i)=>{if(!["Yes","No"].includes(r[i]))invalid("Check the Active value or recalculate in Excel · "+r[0]);return r[i]==="Yes"};
    const index=new Map();
    for(const a of assets.filter(window.SkandiAssetStudio.image)){
      for(const key of new Set([lower(a.originalName),lower(a.displayName)])){
        if(!key)continue;
        if(!index.has(key))index.set(key,new Map());
        index.get(key).set(a.id,a);
      }
    }
    for(const scene of [true,false])for(const r of data[scene?"Scenes":"Cabin views"]){
      if(!active(r,scene?8:7))continue;
      const ref=r[0];
      if(!/^[A-Z0-9_-]{1,60}$/.test(ref)||refs.has(ref)||!r[3]||!r[11])invalid("Check title, reference and image · "+ref);
      const cabin=!scene&&r[5]?cabins.find(c=>c.cabinCode===r[5]):null;
      const matches=[...index.get(lower(r[11]))?.values()||[]];
      const asset=matches.length===1?matches[0]:null;
      if(!scene&&r[5]&&!cabin)issues.push("Missing cabin · "+r[5]);
      const record={id:ref,sort_order:num(r[1],0,100000),image_url:asset?.publicUrl||"",active:true};
      if(scene)Object.assign(record,{scene_code:ref,short_title:r[3],title:r[4]||r[3],summary:r[5],forward_scene_code:r[6],back_scene_code:r[7]});
      else Object.assign(record,{view_code:ref,label:r[3],cabin_id:cabin?.id||null,view_type:({"Overview":"OVERVIEW","Photo":"CABIN","Seat map":"SEATMAP"})[r[4]]||invalid("Unknown view type · "+ref),is_default:r[6]==="Yes",alt_text:r[8],caption:r[9],credit:r[14]});
      const row={record,ref,kind:scene?"scene":"view",file:r[11],asset,count:matches.length,points:[],image:r[2]};
      refs.set(ref,row);rows.push(row);
    }
    if(!rows.some(s=>s.kind==="scene")||rows.length>80)invalid("Include at least one scene and up to 80 stops.");
    for(const s of rows)for(const target of [s.record.forward_scene_code,s.record.back_scene_code]){
      if(target&&(target===s.ref||refs.get(target)?.kind!=="scene"))issues.push(s.ref+" · broken link to "+target);
    }
    for(const r of data.Measurements){
      if(!r[1]&&!/^M[0-9]+$/.test(r[0]))continue; // explanatory notes below the table
      if(!active(r,2))continue;
      if(guides.has(r[0]))invalid("Duplicate measurement · "+r[0]);
      guides.set(r[0],r);
    }
    for(const r of data.Points){
      if(!active(r,3))continue;
      const parent=refs.get(r[1]),mode=r[18];
      if(!parent||parent.image!==r[2]||numbers.has(r[0])||!r[6])invalid("Check the point reference, image and label · "+r[0]);
      numbers.add(r[0]);
      const point={id:r[0],hotspot_code:r[0],label:r[6],title:r[6],x:num(r[7]),y:num(r[8]),description:r[15],sort_order:num(r[4],0,100000),action:"DETAIL",active:true};
      const s={version:1,mode};
      if(mode==="move"||mode==="inspect"){
        Object.assign(s,{focusX:num(r[11]),focusY:num(r[12]),zoom:num(r[13],1,3),duration:num(r[14],0,1800)});
        if(mode==="move"){
          const target=refs.get(r[9]);s.transition=transitions[r[10]];
          if(!target||target===parent||!s.transition)invalid("Invalid movement · "+r[0]);
          point.action="MOVE:"+target.kind.toUpperCase()+":"+target.ref;
        }else point.action="SEAT_ROW";
      }else if(mode==="measure"){
        const m=guides.get(r[17]);
        if(!m||m[1]!==r[0]||m[3]!=="Screen diagonal"||m[5]!=="Inches")invalid("Check the active screen measurement · "+r[0]);
        Object.assign(s,{dimension:"screen",unit:"in",value:num(m[4],.01,1000),ax:num(m[7]),ay:num(m[8]),bx:num(m[9]),by:num(m[10]),offset:num(m[11],-35,35),
          zoom:num(m[14],1,3),duration:num(m[15],0,1800),source:m[19],verifiedOn:date(m[20])});
      }else if(!["note","service","trip"].includes(mode))invalid("Unsupported point mode · "+r[0]);
      if(mode!=="note")point.walkaround_settings=s;
      parent.points.push(point);
    }
    if(numbers.size>500)invalid("Import at most 500 active points.");
    const value=field=>data.Aircraft.find(r=>r[1]===field)?.[2]||"";
    return {rows,issues:[...new Set(issues)],aircraft:value("Aircraft / equipment code"),operator:value("Operating airline"),name:value("Aircraft name")};
  }
  function reorder(rows,from,to){
    if(from===to||!rows[from]||!rows[to]||rows[from].kind!==rows[to].kind)return rows;
    const copy=rows.slice(),[removed]=copy.splice(from,1);
    copy.splice(to,0,removed);
    const chain=copy.filter(r=>r.kind==="scene");
    return copy.map((row,index)=>{
      const n=chain.indexOf(row);
      return {...row,record:{...row.record,sort_order:(index+1)*10,...(n>=0&&removed.kind==="scene"?{
        forward_scene_code:chain[n+1]?.ref||null,back_scene_code:chain[n-1]?.ref||null}:{})}};
    });
  }
  window.SkandiWalkBook=Object.freeze({read,plan,reorder});
})();
