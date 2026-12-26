import React, {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import htm from "htm";

const html=htm.bind(React.createElement);
const roots=new WeakMap();
const list=value=>Array.isArray(value)?value:[];
const text=value=>String(value??"").trim();
const key=value=>text(value).toUpperCase();
const number=(value,fallback)=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))?Number(value):fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const read=(record,...fields)=>fields.map(field=>record?.[field]).find(value=>value!==null&&value!==undefined&&value!=="");
const order=(a,b)=>number(read(a,"sort_order","sortOrder"),100)-number(read(b,"sort_order","sortOrder"),100);
const initialCamera={zoom:1,x:.5,y:.5,yaw:0,pitch:0};
const radians=deg=>deg*Math.PI/180;

function mediaUrl(value){
  try{const url=new URL(text(value));return url.protocol==="https:"?url.href:""}catch(_){return ""}
}

function stopRecord(record,kind){
  const code=key(read(record,"scene_code","sceneCode","view_code","viewCode"));
  const id=key(record.id||code);
  const scene=kind==="SCENE";
  const title=text(scene?read(record,"short_title","shortTitle","title"):read(record,"label","title","view_code"));
  const image=mediaUrl(read(record,"image_url","imageUrl","image"));
  const mobile=mediaUrl(read(record,"mobile_image_url","mobileImageUrl"));
  return {
    id,code,kind,ref:`${kind}:${id}`,title:title||"Cabin",
    image,mobile,alt:text(read(record,"alt_text","altText")),caption:text(read(record,"summary","caption")),credit:text(record.credit),
    forward:key(read(record,"forward_scene_code","forwardSceneCode")),
    backward:key(read(record,"back_scene_code","backSceneCode")),
    cabinId:key(read(record,"cabin_id","cabinId")),viewType:key(read(record,"view_type","viewType")),
    isDefault:read(record,"is_default","isDefault")===true,
    panorama:/^(360|PANO|PANORAMA|EQUIRECTANGULAR|SPHERICAL)$/i.test(text(read(record,"view_type","viewType","projection"))) ||
      /(?:^|[\/_.-])(?:360|equirectangular|panorama)(?:[\/_.-]|$)/i.test((image||mobile).split("?")[0])
  };
}

const travelModes=["walk","turnLeft","turnRight","return","fade","compare","dayNight","open","close","sit","stand"];
function pointSettings(record){
  const s=record.walkaround_settings;
  if(s?.version!==1)return null;
  if(s.mode==="video" && /^https:\/\/[^/?#@\\\s]+\/[^?#\\\s]+\.(mp4|webm)$/i.test(s.url) && mediaUrl(s.url))
    return {mode:"video",url:mediaUrl(s.url)};
  if(["trip","service"].includes(s.mode))return {mode:s.mode};
  const valid=(k,min,max)=>Number.isFinite(s[k])&&s[k]>=min&&s[k]<=max;
  if(!valid("zoom",1,3)||!valid("duration",0,1800))return null;
  if(s.mode==="measure"){
    if(!["screen","pitch","width","bed","legrest","recline","length"].includes(s.dimension)||
      !["ax","ay","bx","by"].every(k=>valid(k,0,100))||Math.hypot(s.ax-s.bx,s.ay-s.by)<1)return null;
    if(s.dimension==="recline"?s.unit!=="deg"||!valid("value",.01,180):
      !["in","cm"].includes(s.unit)||!valid("offset",-35,35)||!valid("value",.01,1000))return null;
  }else if(!["move","inspect"].includes(s.mode)||!valid("focusX",0,100)||!valid("focusY",0,100)||
      (s.mode==="move"&&!travelModes.includes(s.transition)))return null;
  return s;
}
function measurementLabel(s){
  const rounded=n=>Number(n.toFixed(1));
  if(s.unit==="deg")return s.value+"°";
  return s.unit==="cm"?s.value+" cm / "+rounded(s.value/2.54)+"″":s.value+"″ / "+rounded(s.value*2.54)+" cm";
}
// Only the explicit forward chain defines the route. Stop at cycles, omissions and archived records.
function guidedStops(stops,start){
  const path=[],seen=new Set();
  let node=stops.find(s=>s.ref===start);
  while(node&&!seen.has(node.ref)){
    path.push(node);
    seen.add(node.ref);
    node=node.forward&&stops.find(s=>s.kind==="SCENE"&&s.code===node.forward);
  }
  return path.length>1?path:[];
}
// Follow only authored back links when nesting side views under route stops.
function routeGroups(stops,route){
  const groups=new Map(route.map(step=>[step,[]]));
  const scenes=new Map(stops.filter(s=>s.kind==="SCENE"&&s.code).map(s=>[s.code,s]));
  for(const stop of scenes.values()){
    if(groups.has(stop))continue;
    const seen=new Set([stop]);
    let node=scenes.get(stop.backward);
    while(node&&!seen.has(node)&&!groups.has(node)){
      seen.add(node);
      node=scenes.get(node.backward);
    }
    if(groups.has(node))groups.get(node).push(stop);
  }
  return groups;
}
// Work in display pixels after fitting the original photograph. Angles are illustrative.
function measureGeometry(s,w,h){
  const a=[w*s.ax/100,h*s.ay/100],b=[w*s.bx/100,h*s.by/100];
  if(s.dimension==="recline"){
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const sweep=s.clockwise===false?-1:1;
    const end=angle+sweep*radians(s.value);
    const radius=Math.min(Math.hypot(b[0]-a[0],b[1]-a[1]),a[0],a[1],w-a[0],h-a[1]);
    const onArc=t=>[a[0]+Math.cos(t)*radius,a[1]+Math.sin(t)*radius];
    const from=onArc(angle),to=onArc(end);
    return {a,b,from,to,center:a,arc:`M${from} A${radius} ${radius} 0 0 ${sweep>0?1:0} ${to}`};
  }
  const delta=clamp(s.offset*h/100,-Math.min(a[1],b[1]),h-Math.max(a[1],b[1]));
  const from=[a[0],a[1]+delta],to=[b[0],b[1]+delta];
  return {a,b,from,to,center:[(a[0]+b[0])/2,(a[1]+b[1])/2+delta/2]};
}
function measurementCamera(s,image,size){
  if(!image||!size.width||!size.height)return initialCamera;
  const w=image.width,h=image.height,fit=Math.min(size.width/w,size.height/h);
  const {a,b,from,to,center}=measureGeometry(s,w,h);
  const points=[a,b,from,to];
  const span=axis=>Math.max(1,...points.map(pt=>2*Math.abs(pt[axis]-center[axis])));
  const zoom=clamp(Math.min(s.zoom,.89*size.width/(fit*span(0)),.86*size.height/(fit*span(1))),1,3);
  return {...initialCamera,x:center[0]/w,y:center[1]/h,zoom};
}

function stopPoint(record,index,stop,stops,cabins){
  const action=key(record.action);
  const settings=pointSettings(record);
  const move=action.match(/^MOVE:((?:SCENE|VIEW):[A-Z0-9_-]+)$/);
  const cabinCode=key(read(record,"target_cabin_code","targetCabinCode"));
  const cabin=cabins.find(c=>key(read(c,"cabin_code","cabinCode"))===cabinCode);
  const target=move ? stops.find(s=>s.ref===move[1]) : action==="CABIN"&&cabin ? stops.find(s=>s.cabinId===key(cabin.id)&&s.ref!==stop.ref) : null;
  const inspect=action==="SEAT_ROW"||action==="ZOOM"||action==="FOCUS"||key(record.hotspot_type)==="SEAT_ROW";
  const title=target?.title||text(read(record,"title","label"))||text(read(cabin,"cabin_name","cabinName"))||(inspect?"seat row":"Cabin information");
  const description=text(read(record,"description","summary"))||text(read(cabin,"summary","description"));
  const thumbnail=mediaUrl(read(record,"thumbnail_url","thumbnailUrl"));
  if((action.startsWith("MOVE:")&&!target)||target?.ref===stop.ref)return null;
  if(!target&&!inspect&&!description&&!thumbnail&&!read(record,"label","title"))return null;
  return {
    id:text(read(record,"id","hotspot_code","hotspotCode"))||String(index), title, description, thumbnail,
    target:target?.ref, settings, kind:target?"move":inspect?"inspect":settings?.mode==="measure"?"measure":settings?.mode==="video"?"video":"note",
    x:clamp(number(record.x,50),0,100)/100,y:clamp(number(record.y,50),0,100)/100,
    focusX:clamp(number(read(record,"focus_x","focusX"),number(record.x,50)),0,100)/100,
    focusY:clamp(number(read(record,"focus_y","focusY"),number(record.y,50)),0,100)/100,
    focusZoom:clamp(number(read(record,"focus_zoom","focusZoom"),2),1,3)
  };
}

function makeWalkaround(bundle,aircraft,airline){
  const belongs=record=>record.active!==false&&key(read(record,"aircraft_id","aircraftId"))===key(aircraft.id);
  const cabins=list(bundle.cabins).filter(belongs).slice().sort(order);
  const scenes=list(bundle.walkScenes||bundle.scenes).filter(belongs).slice().sort(order).map(record=>stopRecord(record,"SCENE")).filter(s=>s.id&&(s.image||s.mobile));
  const views=list(bundle.views).filter(belongs).slice().sort(order).map(record=>stopRecord(record,"VIEW")).filter(s=>s.id&&(s.image||s.mobile));
  const legacy=airline?.sections?.inflightExperience||airline?.inflightExperience;
  const legacyViews=!scenes.length&&!views.length&&legacy&&(list(bundle.aircraft).length===1)
    ? list((legacy.data||legacy).classes).flatMap((c,i)=>list(c.views).map((view,j)=>{
      const stop=stopRecord({...view,id:`LEGACY_${i}_${j}`},"VIEW");
      return {...stop,legacyPoints:list(view.hotspots)};
    })).filter(s=>s.image||s.mobile) : [];
  const exterior=mediaUrl(read(aircraft,"exterior_image_url","exteriorImageUrl","hero_image_url","heroImageUrl"));
  const seatmap=mediaUrl(read(aircraft,"seatmap_image_url","seatmapImageUrl"));
  const stops=[...scenes,...views,...legacyViews];
  for(const [id,label,image_url] of [["EXTERIOR","Aircraft exterior",exterior],["SEATMAP","Seat map",seatmap]]){
    if(image_url&&!stops.some(s=>s.image===image_url))stops.push(stopRecord({id,label,image_url},"AIRCRAFT"));
  }
  const sameTitle=new Map();
  for(const stop of stops){
    const titleKey=key(stop.title);
    if(!sameTitle.has(titleKey))sameTitle.set(titleKey,[]);
    sameTitle.get(titleKey).push(stop);
  }
  for(const group of sameTitle.values()){
    if(group.length>1)group.forEach((stop,index)=>{stop.title=`${stop.title} · View ${index+1}`});
  }
  const findScene=code=>code?scenes.find(s=>s.code===code):null;
  const defaultScene=findScene(key(read(aircraft,"walkthrough_start_scene_code","walkthroughStartSceneCode")));
  // An unlinked neighboring record is a separate viewpoint. Only saved links move the camera.
  const routes=scenes.filter(s=>findScene(s.forward)&&s.forward!==s.code);
  const firstConnected=routes.find(s=>!routes.some(other=>other.forward===s.code));
  const defaultCabin=cabins.find(c=>key(read(c,"cabin_code","cabinCode"))===key(read(aircraft,"default_cabin_code","defaultCabinCode")));
  const defaultView=views.find(s=>s.isDefault&&s.cabinId===key(defaultCabin?.id))||views.find(s=>s.isDefault)||
    views.find(s=>s.viewType===key(read(aircraft,"default_view_type","defaultViewType"))&&s.cabinId===key(defaultCabin?.id));
  const start=defaultScene||firstConnected||scenes[0]||defaultView||stops[0];
  const resolved=stops.map(stop=>{
    const source=stop.legacyPoints||(stop.kind==="SCENE"?bundle.sceneHotspots:bundle.hotspots);
    const points=list(source).filter(p=>p.active!==false&&(stop.legacyPoints||key(read(p,stop.kind==="SCENE"?"scene_id":"view_id",stop.kind==="SCENE"?"sceneId":"viewId"))===stop.id))
      .slice().sort(order).map((p,i)=>stopPoint(p,i,stop,stops,cabins)).filter(Boolean);
    const moves=[["back",findScene(stop.backward)],["forward",findScene(stop.forward)]]
      .filter(([,target])=>target&&target.ref!==stop.ref).map(([direction,target])=>({
        direction,target:target.ref,title:target.title
      })).filter(move=>!points.some(p=>p.target===move.target));
    return {...stop,points,moves};
  });
  return {stops:resolved,start:start?.ref,cabins,seatmap:seatmap||null,guide:guidedStops(resolved,start?.ref)};
}

// Project saved image coordinates into the sphere used by the panorama shader.
function projectPanorama(x,y,camera,aspect){
  const longitude=(x-.5)*2*Math.PI,latitude=(.5-y)*Math.PI;
  const yaw=radians(camera.yaw),pitch=radians(camera.pitch);
  const tx=Math.cos(latitude)*Math.sin(longitude-yaw),ty=Math.sin(latitude),tz=Math.cos(latitude)*Math.cos(longitude-yaw);
  const yCamera=ty*Math.cos(pitch)-tz*Math.sin(pitch),zCamera=ty*Math.sin(pitch)+tz*Math.cos(pitch);
  if(zCamera<=0)return null;
  const scale=zCamera*Math.tan(radians(75/camera.zoom)/2);
  return {x:.5+tx/(2*scale*aspect),y:.5-yCamera/(2*scale)};
}

function cabinStops(stops,cabins){
  return cabins.map(c=>{
    const title=text(read(c,"cabin_name","cabinName","cabin_code","cabinCode"));
    const views=stops.filter(s=>s.cabinId&&s.cabinId===key(c.id));
    const named=stops.filter(s=>!s.cabinId&&key(s.title)===key(title));
    const entry=views.find(s=>s.isDefault)||views.find(s=>s.viewType==="OVERVIEW")||views[0]||(named.length===1?named[0]:null);
    return {c,title,entry};
  });
}
// Lay out in viewport pixels after projection. Keep the authored anchor even when
// a large touch target must move. The map also lists off-screen and crowded points.
function placePins(anchors,width,height,captionHeight=0){
  const bottom=Math.max(86,height-Math.max(100,captionHeight+22));
  const result=[];
  const occupied=(x,y,w,h)=>result.some(p=>Math.abs(x-p.x)<w&&Math.abs(y-p.y)<h);
  for(const a of anchors){
    if(!a||a.x<0||a.y<0||a.x>width||a.y>height)continue;
    const x=clamp(a.x,26,width-26),y=clamp(a.y,84,bottom);
    const offsets=[[0,0],[0,-52],[0,52],[52,0],[-52,0],[52,-52],[-52,-52],[52,52],[-52,52],[0,-104],[0,104]];
    const position=offsets.map(([dx,dy])=>[x+dx,y+dy]).find(([u,v])=>
      u>=25&&u<=width-25&&v>=82&&v<=bottom&&!occupied(u,v,49,49));
    if(position)result.push({...a,ax:a.x,ay:a.y,x:position[0],y:position[1]});
  }
  const labels=[];
  for(const pin of [...result].sort((a,b)=>Number(b.point.kind==="move")-Number(a.point.kind==="move"))){
    const w=Math.min(width-16,300,34+pin.point.title.length*8.6);
    const cx=clamp(pin.x,w/2+4,width-w/2-4);
    for(const dy of [48,-48,-82,82,-116,116,-150]){
      const cy=pin.y+dy;
      if(cy<82||cy>bottom+6||occupied(cx,cy,w/2+29,42)||
        labels.some(l=>Math.abs(l.cx-cx)<(l.w+w)/2+4&&Math.abs(l.cy-cy)<32))continue;
      pin.label={top:dy,left:cx-pin.x,width:w};
      labels.push({cx,cy,w});break;
    }
  }
  return result;
}
function canonicalSize(s){return s.unit==="in"?s.value*2.54:s.value}
function comparablePoints(model,stop,point){
  const d=point.settings.dimension;
  if(d==="length")return [];
  return model.stops.flatMap(other=>other.ref===stop.ref?[]:other.points
    .filter(p=>p.kind==="measure"&&p.settings.dimension===d).map(p=>({other,p})));
}

function PanoramaCanvas({image,yaw,pitch,zoom,onFailure}){
  const canvasRef=React.useRef(null),rendererRef=React.useRef(null),cameraRef=React.useRef({yaw,pitch,zoom});
  cameraRef.current={yaw,pitch,zoom};
  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas||!image)return;
    let disposed=false,observer=null,texture=null,program=null,buffer=null;
    const gl=canvas.getContext("webgl",{alpha:false,antialias:false,preserveDrawingBuffer:false});
    if(!gl){onFailure();return}
    const vert=`attribute vec2 aPosition;void main(){gl_Position=vec4(aPosition,0.0,1.0);}`;
    const frag=`precision highp float;
    uniform sampler2D uImage;uniform vec2 uResolution;uniform float uYaw;uniform float uPitch;uniform float uFov;
    const float PI=3.141592653589793;
    void main(){
      vec2 p=(gl_FragCoord.xy/uResolution)*2.0-1.0;
      p.x*=uResolution.x/uResolution.y;
      vec3 ray=normalize(vec3(p*tan(uFov*0.5),1.0));
      float cp=cos(uPitch),sp=sin(uPitch),cy=cos(uYaw),sy=sin(uYaw);
      vec3 t=vec3(ray.x,ray.y*cp+ray.z*sp,-ray.y*sp+ray.z*cp);
      vec3 d=normalize(vec3(t.x*cy+t.z*sy,t.y,-t.x*sy+t.z*cy));
      vec2 uv=vec2(fract(0.5+atan(d.x,d.z)/(2.0*PI)),0.5+asin(clamp(d.y,-1.0,1.0))/PI);
      gl_FragColor=texture2D(uImage,uv);
    }`;
    const shader=(type,source)=>{const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){gl.deleteShader(sh);throw Error("WEBGL_SHADER_UNSUPPORTED")}return sh};
    try{
      const v=shader(gl.VERTEX_SHADER,vert),f=shader(gl.FRAGMENT_SHADER,frag);program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("WEBGL_LINK_UNSUPPORTED");
      buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      gl.useProgram(program);const pos=gl.getAttribLocation(program,"aPosition");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      gl.uniform1i(gl.getUniformLocation(program,"uImage"),0);
    }catch(_){if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);onFailure();return}
    let ready=false;
    const imageEl=new Image();imageEl.crossOrigin="anonymous";imageEl.decoding="async";
    const draw=(y,p,z)=>{
      if(!ready||disposed||gl.isContextLost())return;
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),d=Math.min(window.devicePixelRatio||1,2);
      const pw=Math.max(1,Math.floor(w*d)),ph=Math.max(1,Math.floor(h*d));
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
      gl.viewport(0,0,pw,ph);gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniform2f(gl.getUniformLocation(program,"uResolution"),pw,ph);
      gl.uniform1f(gl.getUniformLocation(program,"uYaw"),y*Math.PI/180);
      gl.uniform1f(gl.getUniformLocation(program,"uPitch"),p*Math.PI/180);
      gl.uniform1f(gl.getUniformLocation(program,"uFov"),(75/z)*Math.PI/180);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
    imageEl.onload=()=>{
      if(disposed)return;
      try{
        texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,imageEl);
        ready=true;rendererRef.current=draw;
        draw(cameraRef.current.yaw,cameraRef.current.pitch,cameraRef.current.zoom);
        if(typeof ResizeObserver!=="undefined"){observer=new ResizeObserver(()=>draw(cameraRef.current.yaw,cameraRef.current.pitch,cameraRef.current.zoom));observer.observe(canvas)}
      }catch(_){if(!disposed)onFailure?.()}
    };
    const lost=event=>{event.preventDefault();onFailure()};
    canvas.addEventListener("webglcontextlost",lost);
    imageEl.onerror=()=>{if(!disposed)onFailure()};imageEl.src=image;
    return()=>{disposed=true;rendererRef.current=null;canvas.removeEventListener("webglcontextlost",lost);observer?.disconnect();imageEl.onload=null;imageEl.onerror=null;if(texture)gl.deleteTexture(texture);if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program)};
  },[image]);
  useEffect(()=>{rendererRef.current?.(yaw,pitch,zoom)},[yaw,pitch,zoom]);
  return html`<canvas ref=${canvasRef} className="ti-walkaround-panorama" aria-hidden="true"/>`;
}

function useMobile(){
  const query="(max-width:620px)";
  const [mobile,setMobile]=useState(()=>matchMedia(query).matches);
  useEffect(()=>{
    const media=matchMedia(query);
    const change=()=>setMobile(media.matches);
    media.addEventListener("change",change);
    return()=>media.removeEventListener("change",change);
  },[]);
  return mobile;
}

function DimensionOverlay({settings:s,width,height,left,top,motion}){
  const {a,b,from,to,center,arc}=measureGeometry(s,width,height);
  const duration=motion?s.duration:0;
  const line=(p,q,cls)=>html`<line x1=${p[0]} y1=${p[1]} x2=${q[0]} y2=${q[1]} className=${cls}/>`;
  const mid=arc?center:[(from[0]+to[0])/2,(from[1]+to[1])/2];
  function arrow(p){
    const dx=p[0]-mid[0],dy=p[1]-mid[1],length=Math.hypot(dx,dy);
    const tip=Math.min(11,length*.3);
    return html`<g transform=${`translate(${mid}) rotate(${Math.atan2(dy,dx)*180/Math.PI})`}>
      <g className="ti-dimension-ray" style=${{animationDuration:duration+"ms"}}>
        <path d=${`M0 0H${length-tip/2}`} strokeWidth="3"/>
        <path d=${`M${length} 0l${-tip} ${tip/2}v${-tip}Z`} fill="currentColor" stroke="none"/>
      </g>
    </g>`;
  }
  return html`<div className="ti-dimension" aria-hidden="true">
    <svg style=${{width,height,left,top}}>
      ${arc||s.offset?line(a,from,"guide"):null}
      ${arc||s.offset?line(arc?a:b,to,"guide"):null}
      ${arc?html`<path className="ti-angle-arc" pathLength="1" d=${arc} fill="none" style=${{animationDuration:duration+"ms"}}/>`:null}
      ${!arc?arrow(from):null}
      ${!arc?arrow(to):null}
      ${[a,b].map((p,i)=>html`<circle key=${i} cx=${p[0]} cy=${p[1]} r="3.5" fill="currentColor"/>`)}
    </svg>
    <strong style=${{left:`clamp(92px, ${left+mid[0]}px, calc(100% - 92px))`,top:`clamp(22px, ${top+Math.min(from[1],to[1])-28}px, calc(100% - 22px))`}}>${measurementLabel(s)}</strong>
  </div>`;
}

// Keep the old still until the new photo loads. No additional camera or synthesized panorama.
function Approach({arrival,image,failed,motion}){
  const ghost=useRef(null);
  const [done,finish]=useState(!motion);
  const source=arrival?.source;
  useEffect(()=>{if(!motion)finish(true)},[motion]);
  useLayoutEffect(()=>{
    const node=ghost.current;
    if(!node||!image||!motion||failed)return;
    const {transition,duration=680}=arrival;
    const lift={sit:-18,stand:18}[transition]||0;
    const drift={turnLeft:15,turnRight:-15,open:-6,close:6}[transition]||0;
    const scale=transition==="walk"?1.35:transition==="return"?0.94:lift?1.24:drift?1.38:1.13;
    if(!node.animate||!duration){finish(true);return}
    const animation=node.animate([
      {transform:"none",opacity:1},
      {transform:`translate(${drift*.38}%,${lift*.38}%) scale(${1+(scale-1)*.32})`,opacity:.94,offset:.38},
      {transform:`translate(${drift}%,${lift}%) scale(${scale})`,opacity:0}
    ],{duration,easing:"cubic-bezier(.35,.05,.26,1)",fill:"both"});
    animation.onfinish=()=>finish(true);
    return ()=>{animation.onfinish=null;animation.cancel()};
  },[image,motion,failed,arrival]);
  if(!source||done||!motion||failed||!arrival.duration)return null;
  return html`<div className="ti-approach" ref=${ghost} aria-hidden="true" style=${{transformOrigin:arrival.origin}}>
    <img src=${source} alt="" draggable="false" referrerPolicy="no-referrer" style=${arrival.rect}/>
  </div>`;
}
function departure(viewport,settings,point){
  const photo=viewport?.querySelector(".ti-walkaround-photo");
  if(!photo?.naturalWidth||photo.style.visibility==="hidden"||!viewport.clientWidth||!settings)return null;
  const x=viewport.clientWidth,y=viewport.clientHeight;
  const pos=(key,dim)=>parseFloat(photo.style[key])*100/dim;
  const left=pos("left",x),top=pos("top",y),width=pos("width",x),height=pos("height",y);
  const origin=point?`${clamp(left+width*point.x,0,100)}% ${clamp(top+height*point.y,0,100)}%`:"50% 42%";
  return {...settings,source:photo.src,origin,rect:{left:left+"%",top:top+"%",width:width+"%",height:height+"%"}};
}

function ClipPlayer({point,t}){
  const video=useRef(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const node=video.current;
    if(!node)return;
    const pause=()=>{if(document.hidden)node.pause()};
    const observer=new IntersectionObserver(entries=>{if(!entries[0]?.isIntersecting)node.pause()});
    observer.observe(node);
    document.addEventListener("visibilitychange",pause);
    return ()=>{observer.disconnect();document.removeEventListener("visibilitychange",pause);node.pause()};
  },[error]);
  return error?html`<p role="status">${t("Video unavailable")}</p>`:html`<video controls playsInline preload="none" ref=${video}
    aria-label=${point.title} src=${point.settings.url} onError=${()=>setError(true)}/>`;
}

// Relative tilt is optional. No listener before opt-in or when a panel obscures the view.
function useTilt(enabled,camera,save){
  const [tilt,setTilt]=useState("off");
  const current=useRef(camera);
  current.current=camera;
  const available=!!(enabled&&window.isSecureContext&&window.DeviceOrientationEvent);
  useEffect(()=>{
    if(!available||tilt!=="on")return;
    let base,frame=0;
    const update=e=>{
      if(!Number.isFinite(e.gamma)||!Number.isFinite(e.beta)||document.hidden)return;
      const angle=radians(window.screen.orientation?.angle||0);
      const x=e.gamma*Math.cos(angle)+e.beta*Math.sin(angle);
      const y=e.beta*Math.cos(angle)-e.gamma*Math.sin(angle);
      if(!base)base={...current.current,originX:x,originY:y};
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>save({...current.current,yaw:base.yaw+x-base.originX,pitch:clamp(base.pitch+base.originY-y,-82,82)}));
    };
    const reset=()=>{base=null};
    window.addEventListener("deviceorientation",update);
    document.addEventListener("visibilitychange",reset);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("deviceorientation",update);document.removeEventListener("visibilitychange",reset)};
  },[available,tilt]);
  async function toggle(){
    if(tilt==="on"){setTilt("off");return}
    try{
      const api=window.DeviceOrientationEvent;
      setTilt(!api.requestPermission||await api.requestPermission()==="granted"?"on":"denied");
    }catch(_){setTilt("denied")}
  }
  return {tilt,toggle};
}

const tourIcons={
 plane:'M22 12v1l-8 1-4 7H8l1-7H5l-2 2H2l1-4-1-4h1l2 2h4L8 3h2l4 7 8 1v1Z',
 enter:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
 exit:'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
 down:'m6 9 6 6 6-6',back:'M20 12H4m7-7-7 7 7 7',
 plus:'M12 5v14M5 12h14',
 go:'m4 16 8-6 8 6M6 10l6-5 6 5',ruler:'M2 16 16 2l6 6L8 22l-6-6ZM6 12l3 3m1-7 2 2m2-6 3 3',
 moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
 info:'M12 11v6M12 7h.01M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0Z',
 play:'M7 4l12 8-12 8Z',
 inspect:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6M6 10h8M10 6v8',
};
function tourIcon(kind,size=20){
  return html`<svg aria-hidden="true" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"><path d=${tourIcons[kind]}/></svg>`;
}
function pointSymbol(p){
  if(p.kind==="move"){
    const action=p.settings?.transition;
    if(action==="dayNight")return tourIcon("moon");
    if(action==="return")return tourIcon("back");
    return action==="walk"||p.floor?tourIcon("go",24):tourIcon("plus");
  }
  return tourIcon(({measure:"ruler",inspect:"inspect",video:"play"})[p.kind]||"info");
}
function WalkaroundCamera({nav,stop,camera:savedCamera,setCamera:saveCamera,onVisit,arrival,motion,model,t=value=>value}){
  const mapRef=useRef(null),dragged=useRef(false);
  const [clean,setClean]=useState(false);
  const [mapOpen,setMapOpen]=useState(false);
  const compareRef=useRef(null);
  const [captionHeight,setCaptionHeight]=useState(0);
  const caption=useRef(null);
  const [temporary,setTemporary]=useState(null);
  const [replay,setReplay]=useState(0);
  const [showMeasure,setShowMeasure]=useState(true);
  const viewport=useRef(null),gestures=useRef(null),returnFocus=useRef(null),detailClose=useRef(null);

  const [size,setSize]=useState({width:0,height:0});
  const [imageSize,setImageSize]=useState(null),[failed,setFailed]=useState(""),[panoFailed,setPanoFailed]=useState(false);
  const [detail,setDetail]=useState(null);
  const mobile=useMobile();
  // Points are placed against the uncropped primary image in Inventory Control.
  const source=(mobile&&!stop.points.length&&!stop.panorama&&failed!==stop.mobile&&stop.mobile)||stop.image||stop.mobile;
  const image=imageSize?.source===source?imageSize:null;
  const pano=!panoFailed&&stop.panorama&&image&&Math.abs(image.width/image.height-2)<.06;
  useLayoutEffect(()=>{
    const node=viewport.current;
    const resize=()=>{
      const width=node.clientWidth,height=node.clientHeight;
      setSize(old=>width===old.width&&height===old.height?old:{width,height});
    };
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(node);
    return()=>observer.disconnect();
  },[]);
  useEffect(()=>{if(detail)detailClose.current?.focus({preventScroll:true})},[detail]);

  const measured=detail?.kind==="measure"&&!pano&&image;
  const camera=temporary||(measured?measurementCamera(detail.settings,image,size):savedCamera);
  const setCamera=detail?setTemporary:saveCamera;
  const zoom=camera.zoom;
  const tilt=useTilt(pano&&motion&&!detail&&!mapOpen,camera,saveCamera);
  const contain=image?Math.min(size.width/image.width,size.height/image.height):0;
  // Only crop when the useful part of the shot still fits. Keep diagrams and dimensions intact.
  const spread=Math.max(.2,...stop.points.map(p=>2*Math.abs(p.x-.5)));
  const fit=image&&!measured&&stop.viewType!=="SEATMAP"&&stop.image!==model.seatmap?
    Math.max(contain,Math.min(size.height/image.height,(size.width-50)/spread/image.width)):contain;
  const width=(image?.width||0)*fit*zoom,height=(image?.height||0)*fit*zoom;
  function offset(center,dim,frame){
    return dim<=frame?(frame-dim)/2:clamp(frame/2-center*dim,frame-dim,0);
  }
  const left=offset(camera.x,width,size.width);
  // Center uncropped views in the space between the toolbar and the caption.
  const shift=model.session&&!detail&&!pano&&zoom===1&&height<size.height?
    clamp((74-captionHeight)/2,(height-size.height)/2,0):0;
  const top=offset(camera.y,height,size.height)+shift;
  const zoomBy=delta=>setCamera({...camera,zoom:clamp(zoom+delta,1,3)});
  function usePoint(point,returnTo){
    setMapOpen(false);
    if(point.target){
      const movement=point.settings||{transition:"fade",duration:320};
      onVisit(point.target,true,movement,departure(viewport.current,movement,point));return;
    }
    returnFocus.current=returnTo;
    setTemporary(null);
    setShowMeasure(true);
    if(point.kind==="inspect"){
      const s=point.settings;
      const x=s?s.focusX/100:point.focusX,y=s?s.focusY/100:point.focusY;
      setTemporary({...savedCamera,x,y,yaw:(x-.5)*360,pitch:clamp((.5-y)*180,-82,82),zoom:s?.zoom??point.focusZoom});
    }
    setDetail(point);
  }
  function closeDetail(){
    setTemporary(null);
    setDetail(null);
    const target=returnFocus.current;
    requestAnimationFrame(()=>(target?.isConnected&&target.offsetParent?target:viewport.current)?.focus({preventScroll:true}));
  }
  function onKey(event){
    if(event.key==="Escape"&&detail&&!compareRef.current?.open){event.preventDefault();event.stopPropagation();closeDetail();return}
    if(event.target!==viewport.current||!image)return;
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(event.key==="+"||event.key==="="){event.preventDefault();zoomBy(.25);return}
    if(event.key==="-"){event.preventDefault();zoomBy(-.25);return}
    if(event.key==="0"){event.preventDefault();setCamera(initialCamera);return}
    const direction=directions[event.key];
    if(!direction||!pano&&zoom<=1)return;
    event.preventDefault();
    const [x,y]=direction;
    setCamera(pano?{...camera,yaw:(camera.yaw+x*12)%360,pitch:clamp(camera.pitch-y*10,-82,82)}
      :{...camera,x:clamp(camera.x+x*.09,0,1),y:clamp(camera.y+y*.09,0,1)});
  }
  function pointerDown(event){
    dragged.current=false;
    if(event.button!==0||!image||!pano&&zoom<=1||event.target.closest("button,.ti-walkaround-detail"))return;
    viewport.current.setPointerCapture(event.pointerId);
    gestures.current={id:event.pointerId,x:event.clientX,y:event.clientY,camera};
  }
  function pointerMove(event){
    const gesture=gestures.current;
    if(gesture?.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,start=gesture.camera;
    if(Math.hypot(dx,dy)>4)dragged.current=true;
    if(pano)setCamera({...start,yaw:(start.yaw-dx*100/Math.max(size.width,1))%360,pitch:clamp(start.pitch+dy*68/Math.max(size.height,1),-82,82)});
    else setCamera({...start,x:clamp(start.x-dx/Math.max(width,1),0,1),y:clamp(start.y-dy/Math.max(height,1),0,1)});
  }
  const pointLabel=p=>[t(({move:"Explore",measure:"Measure",video:"Play video",inspect:"Inspect"})[p.kind]||""),p.title].filter(Boolean).join(" · ");
  const showError=failed===source;
  useEffect(()=>{
    if(image||showError){model.session?.ready();return}
    const timeout=setTimeout(()=>setFailed(source),15000);
    return ()=>clearTimeout(timeout);
  },[image,showError,source,model.session]);
  const alternatives=measured?comparablePoints(model,stop,detail):[];
  const comparison=alternatives.length?[{other:stop,p:detail},...alternatives]:[];
  const largest=Math.max(0,...comparison.map(({p})=>canonicalSize(p.settings)));
  const scales=comparison.map(({other,p})=>html`<button type="button" key=${other.ref+p.id} disabled=${p===detail} onClick=${()=>{
    compareRef.current?.close();
    onVisit(other.ref,true,null,null,p.id);
  }}>
    ${other.title} · ${measurementLabel(p.settings)}<i style=${{width:canonicalSize(p.settings)*100/largest+"%"}}/></button>`);
  const panel=detail?html`<section className="ti-walkaround-detail" data-kind=${detail.kind} aria-label=${detail.title}>
    <div><h3>${detail.title}${detail.kind==="measure"?" · "+measurementLabel(detail.settings):""}</h3>
    ${detail.kind==="video"?html`<${ClipPlayer} point=${detail} t=${t}/>`:null}
    ${detail.description?html`<p>${detail.description}</p>`:null}
    ${detail.thumbnail&&detail.kind!=="video"?html`<img src=${detail.thumbnail} alt=${detail.title} referrerPolicy="no-referrer"/>`:null}
    ${detail.settings?.mode==="trip"&&!model.preview&&window.SKANDITravelInfo?.openMyTrips?html`<button className="ti-trip-link" type="button" onClick=${()=>window.SKANDITravelInfo.openMyTrips()}>${t("Check options in My Trips")}</button>`:null}
    ${measured?html`<div className="ti-measure-options">
      <button type="button" onClick=${()=>setShowMeasure(v=>!v)}>${t(showMeasure?"Hide guides":"Show guides")}</button>
      ${motion&&showMeasure&&detail.settings.duration>0?html`<button type="button" onClick=${()=>setReplay(n=>n+1)}>${t("Replay arrows")}</button>`:null}
    </div>`:null}
    ${comparison.length?(model.session?html`<div>
      <button type="button" className="ti-compare-open" onClick=${()=>compareRef.current.showModal()}>${t("Compare cabins")}</button>
      <dialog ref=${compareRef} className="ti-scale" aria-label=${t("Compare cabins")}
        onClick=${e=>{if(e.target===e.currentTarget)compareRef.current.close()}}>
        <header><strong>${t("Compare cabins")}</strong><button type="button" aria-label=${t("Close")} onClick=${()=>compareRef.current.close()}>×</button></header>
        ${scales}
      </dialog></div>`:html`<details className="ti-scale"><summary>${t("Compare cabins")}</summary>${scales}</details>`):null}
    </div>
    <button ref=${detailClose} type="button" aria-label=${t("Close")} onClick=${closeDetail}>×</button>
  </section>`:null;
  useEffect(()=>{
    const point=stop.points.find(p=>p.kind==="measure"&&p.id===arrival?.pointId);
    if(point)usePoint(point,null);
  },[arrival]);
  useLayoutEffect(()=>{
    if(!motion||!detail||detail.kind!=="inspect"||!detail.settings?.duration||pano)return;
    const photo=viewport.current?.querySelector(".ti-walkaround-photo");
    if(!photo?.animate)return;
    const ratio=savedCamera.zoom/zoom;
    const x=offset(savedCamera.x,width*ratio,size.width)-left,y=offset(savedCamera.y,height*ratio,size.height)-top;
    const anim=photo.animate([{transformOrigin:"0 0",transform:`translate(${x}px,${y}px) scale(${ratio})`},{transformOrigin:"0 0",transform:"none"}],{duration:detail.settings.duration,easing:"ease-out"});
    return ()=>anim.cancel();
  },[detail,motion]);

  const {heading,progress,expanded,expandButton,expand,back,accuracy,toggleMotion,choose,aircraft,aircrafts,name}=nav;
  const mapLabel=t(model.guideItem?"Explore views":"Cabin map");
  const mapButton=useRef(null);
  function dismissMap(){
    setMapOpen(false);
    requestAnimationFrame(()=>mapButton.current?.focus({preventScroll:true}));
  }
  useLayoutEffect(()=>{if(mapOpen)mapRef.current?.focus({preventScroll:true})},[mapOpen]);
  function shortcuts(event){
    if(compareRef.current?.open||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
    if(event.key!=="Escape"&&event.target.closest("select,input,textarea,video,[contenteditable]"))return;
    if(clean){
      setClean(false);
      if(event.key==="Escape"||event.key==="Tab"){
        event.preventDefault();requestAnimationFrame(()=>mapButton.current?.focus({preventScroll:true}));return;
      }
    }
    if(!mapOpen&&!detail){
      if(event.key.toLowerCase()==="m"){event.preventDefault();setMapOpen(true);return}
      if(event.key==="ArrowUp"&&!pano&&zoom===1){
        const next=points.find(p=>p.target&&(p.settings?.transition==="walk"||p.direction==="forward"));
        if(next){event.preventDefault();usePoint(next,null);return}
      }
      if(back&&(event.key==="Backspace"||event.key==="Escape"&&model.session&&!expanded)){
        event.preventDefault();back();return;
      }
    }
    if(!clean&&!detail&&!mapOpen&&event.target===viewport.current&&!pano&&zoom===1&&["ArrowLeft","ArrowRight"].includes(event.key)){
      const forward=event.key==="ArrowRight";
      const target=forward?stop.forward:stop.backward;
      const linked=model.stops.find(s=>s.kind==="SCENE"&&s.code===target&&target);
      const pin=points.find(p=>p.target===linked?.ref&&linked);
      if(!forward&&back){event.preventDefault();back()}
      else if(pin){event.preventDefault();usePoint(pin,null)}
    }
    if(event.key!=="Escape"||!detail&&!mapOpen&&!clean)return;
    event.preventDefault();event.stopPropagation();
    if(mapOpen)dismissMap();
    else if(detail)closeDetail();
  }
  function jump(ref){
    setMapOpen(false);
    if(ref===stop.ref)dismissMap();
    else onVisit(ref);
  }
  const points=[...stop.points,...stop.moves.filter(m=>m.direction!=="back"||m.target!==nav.previous).map(m=>({
    ...m,id:"route-"+m.direction,kind:"move",floor:true,x:m.direction==="forward"?.5:.2,y:.69,
    settings:{transition:m.direction==="forward"?"walk":"return",duration:760}
  }))];
  useLayoutEffect(()=>{
    const node=caption.current;
    if(!node)return;
    const measure=()=>setCaptionHeight(node.offsetHeight+size.height*.04+6);
    const observer=new ResizeObserver(measure);
    measure();observer.observe(node);return ()=>observer.disconnect();
  },[clean,detail,size.height]);
  const pins=image&&!showError&&!detail&&!clean?placePins(points.map(point=>{
    const p=point.floor?point:pano?projectPanorama(point.x,point.y,camera,size.width/size.height):
      {x:(left+point.x*width)/size.width,y:(top+point.y*height)/size.height};
    return p&&{point,x:p.x*size.width,y:p.y*size.height};
  }),size.width,size.height,captionHeight):[];
  const index=model.guide.findIndex(s=>s.ref===progress);
  const chapters=cabinStops(model.stops,model.cabins);
  const route=model.guide;
  const groups=nav.groups;
  const entries=new Set([...route,...Array.from(groups.values()).flat(),...chapters.map(c=>c.entry)]);
  const remaining=model.stops.filter(s=>!entries.has(s));
  const card=(s,title,subtitle)=>html`<button key=${s.ref} type="button" data-ref=${s.ref} aria-current=${stop.ref===s.ref?"step":undefined}
    onClick=${()=>jump(s.ref)}><img alt="" loading="lazy" src=${s.image||s.mobile} referrerPolicy="no-referrer"/>
    <span>${title||s.title}${subtitle?html`<small>${subtitle}</small>`:null}</span></button>`;
  const dimensions=model.stops.flatMap(s=>s===stop?[]:s.points.filter(p=>p.kind==="measure").map(p=>({s,p})));
  const drawMap=mapOpen?html`<div className="ti-map-shade" onClick=${e=>{if(e.target===e.currentTarget)dismissMap()}}>
    <section role="region" className="ti-map-sheet" aria-label=${mapLabel}>
      <header><b>${mapLabel}</b><button ref=${mapRef} type="button" aria-label=${t("Close")} onClick=${dismissMap}>×</button></header>
      ${aircrafts.length>1?html`<label>${t("Aircraft")}<select value=${aircraft.id} onChange=${e=>choose(e.target.value)}>
        ${aircrafts.map(a=>html`<option key=${a.id} value=${a.id}>${name(a)} ${text(a.variant)}</option>`)}</select></label>`:null}
      ${model.fleet?.length?html`<details><summary>${t("Fleet list")}</summary>
        ${model.fleet.map((a,i)=>html`<p key=${i}>${a.name}${a.count!==null?" · "+a.count:""}</p>`)}
      </details>`:null}
      ${model.booked?html`<p>${t("Your cabin")} · ${model.booked}</p>`:null}
      ${accuracy?html`<p>${accuracy}</p>`:null}
      ${route.length?html`<nav aria-label=${mapLabel}>${route.map(s=>{
        const views=groups.get(s);
        if(!views.length)return card(s);
        return html`<details key=${s.ref} open=${s===stop||views.includes(stop)}>
          <summary><img alt="" loading="lazy" src=${s.image||s.mobile} referrerPolicy="no-referrer"/>${s.title}${tourIcon("down",17)}</summary>
          ${[s,...views].map(view=>card(view))}
        </details>`;
      })}</nav>`:null}
      ${chapters.length?html`<details open=${!route.length}><summary>${t(chapters.length>1?"Compare cabins":"Explore")}</summary>
        ${chapters.map(({title,entry,c})=>{
          const count=number(read(c,"seat_count","seatCount"),0);
          const info=[count>0?count+" "+t("Seats"):"",text(read(c,"summary","description"))].filter(Boolean).join(" · ");
          return entry&&!route.includes(entry)?card(entry,title,info):html`<p key=${c.id}><b>${title}</b> ${info}</p>`;
        })}
      </details>`:null}
      ${remaining.length?html`<details open=${!route.length}><summary>${t("Explore views")} · ${remaining.length}</summary>${remaining.map(s=>card(s))}</details>`:null}
      ${points.length?html`<details open><summary>${t("Points in this scene")}</summary>
        ${points.map(p=>html`<button type="button" key=${p.id} onClick=${()=>usePoint(p,mapButton.current)}>${pointLabel(p)}${p.kind==="measure"?" · "+measurementLabel(p.settings):""}</button>`)}
      </details>`:null}
      ${dimensions.length?html`<details><summary>${t("Measurements")}</summary>
        ${dimensions.map(({s,p})=>html`<button type="button" key=${s.ref+p.id} onClick=${()=>{setMapOpen(false);onVisit(s.ref,true,null,null,p.id)}}>
          ${s.title} · ${p.title} · ${measurementLabel(p.settings)}</button>`)}
      </details>`:null}
      <div className="ti-lens">
        <button type="button" aria-pressed=${motion} onClick=${toggleMotion}>${t(motion?"Motion on":"Motion off")}</button>
        ${image&&!showError?html`<button type="button" key="out" disabled=${zoom<=1} aria-label=${t("Zoom out")} onClick=${()=>zoomBy(-.25)}>−</button>
        <button type="button" key="in" disabled=${zoom>=3} aria-label=${t("Zoom in")} onClick=${()=>zoomBy(.25)}>+</button>
        <button type="button" key="reset" aria-label=${t("Reset camera")} onClick=${()=>setCamera(initialCamera)}>↺</button>`:null}
        ${pano&&motion&&window.isSecureContext&&window.DeviceOrientationEvent?html`<button type="button" aria-pressed=${tilt.tilt==="on"} onClick=${tilt.toggle}>${t("Tilt to look around")}</button>
        ${tilt.tilt==="denied"?html`<p role="status">${t("Drag to look around")}</p>`:null}`:null}
      </div>
      <p>${t("Tap the image to hide or show controls.")}</p>
      ${stop.caption?html`<p>${stop.caption}</p>`:null}
      ${stop.credit?html`<p>${stop.credit}</p>`:null}
    </section></div>`:null;
  return html`<div className="ti-walkaround-camera" data-stop=${stop.ref} data-motion=${motion} onKeyDown=${shortcuts}>
    ${drawMap}
    <div className="ti-walkaround-frame" ref=${viewport} role="region" aria-label=${stop.title} tabIndex="0" inert=${mapOpen||undefined}
      data-clean=${!!(clean||detail)} data-draggable=${Boolean(image&&(pano||zoom>1))} onKeyDown=${onKey} onPointerDown=${pointerDown} onPointerMove=${pointerMove}
      onClick=${e=>{if(!dragged.current&&!detail&&!e.target.closest("button,select,video,.ti-walkaround-detail"))setClean(v=>!v)}}
      onPointerUp=${()=>{gestures.current=null}} onLostPointerCapture=${()=>{gestures.current=null}}>
      ${image&&!showError&&!pano&&(height<size.height-1||width<size.width-1)?html`<img className="ti-ambient" alt="" src=${source} draggable="false" referrerPolicy="no-referrer"/>`:null}
      ${!showError?html`<img key=${source} src=${source} alt=${stop.alt||stop.title} draggable="false" referrerPolicy="no-referrer"
        className="ti-walkaround-photo" style=${{width,height,left,top,visibility:pano?"hidden":undefined}}
        onLoad=${event=>{const {naturalWidth,naturalHeight}=event.currentTarget;setImageSize({source,width:naturalWidth,height:naturalHeight})}}
        onError=${()=>setFailed(source)}/>`:html`<p role="status" className="ti-walkaround-message">${t(model.guideItem?"Image unavailable":"This cabin image is unavailable.")}
          <button type="button" onClick=${()=>setFailed("")}>${t("Try again")}</button></p>`}
      ${!image&&!showError?html`<p role="status" className="ti-walkaround-message">${t(model.guideItem?"Loading image…":"Loading cabin image…")}</p>`:null}
      ${pano&&!showError?html`<${PanoramaCanvas} image=${source} yaw=${camera.yaw} pitch=${camera.pitch} zoom=${zoom} onFailure=${()=>setPanoFailed(true)}/>`:null}
      <${Approach} arrival=${arrival} image=${image} failed=${showError} motion=${motion}/>
      ${measured&&showMeasure&&!showError?html`<${DimensionOverlay} key=${replay} settings=${detail.settings} width=${width} height=${height} left=${left} top=${top} motion=${motion}/>`:null}
      ${!clean&&!detail?html`<div className="ti-flight-hud" key="hud">
        ${back?html`<button type="button" aria-label=${t("Previous view")} onClick=${back}>${tourIcon("back")}</button>`:null}
        <button ref=${mapButton} type="button" className="ti-hud-map" aria-expanded=${mapOpen} onClick=${()=>setMapOpen(true)}>
          <span aria-hidden="true">${model.guideItem?"▤":tourIcon("plane",22)}</span>${mapLabel}${!model.guideItem?html`<small>${name(aircraft)}</small>`:null}${tourIcon("down",15)}</button>
        ${expand?html`<button type="button" ref=${expandButton} aria-label=${t(expanded?"Close full screen":"Full screen")} onClick=${expand}>${tourIcon(expanded?"exit":"enter")}</button>`:null}
      </div>
      ${pins.map(({point,x,y,ax,ay,label})=>html`<button key=${point.id} className="ti-walkaround-pin" type="button" data-kind=${point.kind}
        data-floor=${point.floor||point.settings?.transition==="walk"} data-action-type=${point.settings?.transition||point.settings?.mode} title=${pointLabel(point)} aria-label=${pointLabel(point)}
        style=${{left:x,top:y}} onClick=${event=>usePoint(point,event.currentTarget)}>
        ${Math.hypot(ax-x,ay-y)>23?html`<i style=${{width:Math.hypot(ax-x,ay-y),transform:"rotate("+Math.atan2(ay-y,ax-x)+"rad)"}}/>`:null}
        <span aria-hidden="true">${pointSymbol(point)}</span>
        ${label?html`<small aria-hidden="true" style=${{maxWidth:label.width,top:22+label.top,left:22+label.left}}>${point.title}</small>`:null}
      </button>`)}
      <div className="ti-scene-title" ref=${caption} key="title">
        <div>${!model.guideItem?html`<${RouteProgress} guide=${route} progress=${progress}/>`:null}
        ${name(aircraft)} ${index>=0?" · "+(index+1)+" / "+route.length:""}</div>
        <h3 ref=${heading} tabIndex="-1">${stop.title}</h3>
        ${stop.caption||accuracy?html`<p>${stop.caption||accuracy}</p>`:null}
        ${stop.caption&&accuracy?html`<small>${accuracy}</small>`:null}
      </div>`:null}
      ${detail&&detail.kind!=="measure"?panel:null}
    </div>
    ${detail?.kind==="measure"?panel:null}
  </div>`;
}

// Positions represent progress along the authored route, never estimated seat rows.
function RouteProgress({guide,progress}){
  if(!progress||guide.length<2)return null;
  const count=Math.min(guide.length,8);
  const active=Math.floor(count*guide.findIndex(step=>step.ref===progress)/guide.length);
  return html`<span className="ti-tour-progress" aria-hidden="true">${Array.from({length:count},(_,i)=>html`<i key=${i} data-active=${i===active}/>`)}</span>`;
}
function Walkaround({model,aircraft,onSelect,aircrafts,t}){
  const [expanded,setExpanded]=useState(()=>!!model.session&&document.fullscreenElement===model.session.frame);
  const [denied,setDenied]=useState(false);
  const Stage=model.session?"div":"dialog";
  const expandButton=useRef(null);
  const stage=useRef(null);
  useLayoutEffect(()=>{
    if(model.session){
      const sync=()=>setExpanded(document.fullscreenElement===model.session.frame);
      document.addEventListener("fullscreenchange",sync);
      return ()=>document.removeEventListener("fullscreenchange",sync);
    }
    const node=stage.current;
    if(!node)return;
    if(expanded){
      // Native dialog stays inside the Wix embed and preserves the mounted camera.
      node.close();node.showModal();expandButton.current?.focus();
    }else if(!node.open)node.show();
  },[expanded,model.session]);
  useEffect(()=>{
    const fallback=root.current?.closest("[data-airline-panel]")?.querySelector("[data-fleet-fallback]");
    if(!fallback||!model.stops.length)return;
    fallback.hidden=true;
    return ()=>{fallback.hidden=false};
  },[model.stops]);
  const [route,setRoute]=useState([]);
  const [arrival,setArrival]=useState(null);
  const [motion,setMotion]=useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(()=>{
    const media=matchMedia("(prefers-reduced-motion: reduce)");
    const reduce=()=>{if(media.matches)setMotion(false)};
    media.addEventListener("change",reduce);
    return ()=>media.removeEventListener("change",reduce);
  },[]);
  const root=useRef(null);
  const [cameras,setCameras]=useState({});
  const heading=useRef(null);
  const focusAfterVisit=useRef(false);
  const {stops,start}=model;
  const active=stops.find(stop=>stop.ref===route.at(-1))||stops.find(stop=>stop.ref===start);
  useEffect(()=>{
    if(focusAfterVisit.current)heading.current?.focus({preventScroll:true});
    focusAfterVisit.current=false;
  },[active?.ref]);
  const groups=useMemo(()=>routeGroups(stops,model.guide),[stops,model.guide]);
  const parent=model.guide.find(step=>groups.get(step).includes(active));
  const progress=parent?.ref||[active?.ref,...route.slice(0,-1).reverse(),start].find(ref=>model.guide.some(s=>s.ref===ref));
  function visit(ref,focus=true,settings=null,from=null,pointId=null){
    if(!ref||!stops.some(s=>s.ref===ref))return;
    if(active?.ref===ref){
      if(pointId)setArrival({pointId});
      heading.current?.focus();return;
    }
    if(settings?.mode==="move"&&settings.transition!=="return"){
      const x=settings.focusX/100,y=settings.focusY/100;
      setCameras(previous=>previous[ref]?previous:{...previous,[ref]:{x,y,zoom:settings.zoom,yaw:(x-.5)*360,pitch:clamp((.5-y)*180,-82,82)}});
    }
    setArrival(pointId?{pointId}:motion?from||departure(root.current?.querySelector(".ti-walkaround-frame"),{transition:"fade",duration:320}):null);
    focusAfterVisit.current=focus;
    setRoute(path=>[...path,ref]);
  }
  function goBack(){
    const frame=root.current?.querySelector(".ti-walkaround-frame");
    setArrival(motion?departure(frame,{transition:"return",duration:520}):null);
    focusAfterVisit.current=true;
    setRoute(path=>path.slice(0,-1));
  }
  const name=a=>text(read(a,"aircraftName","aircraft_name","displayTitle","display_title","aircraftCode","aircraft_code"))||"Aircraft";
  const tourTitle=t(model.guideItem?"Explore views":"Aircraft & Walkaround");
  const accuracy=text(read(aircraft,"walkthrough_accuracy_label","walkthroughAccuracyLabel"));
  const expand=model.session?
    (!denied&&document.fullscreenEnabled&&model.session.frame.requestFullscreen?async()=>{
      try{
        if(document.fullscreenElement===model.session.frame)await document.exitFullscreen();
        else await model.session.frame.requestFullscreen();
      }catch{setDenied(true)}
    }:null):()=>{
      if(expanded)stage.current.close();
      setExpanded(!expanded);
    };
  const nav={heading,groups,progress,expanded,expandButton,expand,back:route.length?goBack:null,previous:route.length?(route.at(-2)||start):null,
    accuracy:model.guideItem?"":accuracy||t("Aircraft and cabin layouts can change."),
    toggleMotion:()=>setMotion(v=>!v),choose:onSelect,aircraft,aircrafts,name};
  return html`<section ref=${root} className="ti-walkaround" data-website-design-protected="true" aria-label=${tourTitle}>
    <${Stage} open=${model.session?undefined:true} ref=${stage} className="ti-tour-stage" aria-label=${tourTitle}
      onCancel=${model.session?undefined:e=>{e.preventDefault();stage.current.close();setExpanded(false)}}>
    ${active?html`<${WalkaroundCamera} t=${t} key=${active.ref} stop=${active} motion=${motion} nav=${nav}
      arrival=${arrival} model=${model} camera=${cameras[active.ref]||initialCamera} setCamera=${camera=>setCameras(previous=>({...previous,[active.ref]:camera}))} onVisit=${visit}/>
    `:html`<div className="ti-walkaround-empty"><p>${name(aircraft)} · ${t("Cabin images are unavailable for this aircraft.")}</p>
      ${aircrafts.length>1?html`<select aria-label=${t("Aircraft")} value=${aircraft.id} onChange=${e=>onSelect(e.target.value)}>
        ${aircrafts.map(a=>html`<option key=${a.id} value=${a.id}>${name(a)}</option>`)}</select>`:null}
    </div>`}
    </${Stage}>
  </section>`;
}

function App({bundle,airline}){
  const aircrafts=list(bundle.aircraft).filter(a=>a.id&&a.active!==false).slice().sort(order);
  const [aircraftId,setAircraftId]=useState("");
  const matches=airline.bookedModel?aircrafts.filter(a=>key(a.aircraftName)===key(airline.bookedModel)):[];
  const modelKey=v=>key(v).replace(/BOEING|AIRBUS|MAX|[^A-Z0-9]/g,"").replace(/^[AB](?=\d)/,"");
  const requested=airline.requestedModel?aircrafts.filter(a=>[a.aircraftName,a.displayTitle,a.aircraftCode].some(v=>modelKey(v)===modelKey(airline.requestedModel))):[];
  const preferred=requested.length===1?requested[0]:matches.length===1?matches[0]:null;
  const aircraft=aircrafts.find(a=>a.id===aircraftId)||preferred||aircrafts[0];
  const model=useMemo(()=>aircraft?makeWalkaround(bundle,aircraft,airline):null,[bundle,aircraft,airline]);
  useEffect(()=>{if(!model?.stops.length)airline.session?.ready()},[model,airline.session]);
  if(!aircraft){
    const message="No aircraft walkaround is available for this airline.";
    return html`<p className="ti-walkaround-empty">${airline.translate?.(message)||message}</p>`;
  }
  const chosen=aircraft===preferred&&matches.length===1&&matches[0]===aircraft&&airline.bookedCabin?cabinStops(model.stops,model.cabins)
    .filter(({title})=>key(title)===key(airline.bookedCabin)):[];
  const entry=chosen.length===1?chosen[0].entry:null;
  const t=airline.translate||((v)=>v);
  return html`<${Walkaround} t=${t} key=${aircraft.id} model=${{...model,session:airline.session,fleet:airline.fleet,preview:airline.preview===true,start:entry?.ref||model.start,booked:entry?chosen[0].title:""}} aircraft=${aircraft} aircrafts=${aircrafts} onSelect=${setAircraftId}/>`;
}
// Reuse the camera, measurement overlay, keyboard and reduced motion logic.
function GuideTour({views,title,t}){
  const stops=views.map((scene,i)=>{
    const stop=stopRecord({id:i+1,title:scene.title,image:scene.image,caption:scene.caption},"GUIDE");
    const points=list(scene.points).map((p,j)=>stopPoint(p,j,stop,[],[])).filter(Boolean);
    return {...stop,points,moves:[]};
  }).filter(s=>s.image);
  if(!stops.length)return html`<p>${t("Image unavailable")}</p>`;
  const model={stops,guide:stops.length>1?stops:[],cabins:[],start:stops[0].ref,guideItem:true};
  return html`<${Walkaround} model=${model} aircraft=${{aircraftName:title}} aircrafts=${[]} t=${t}/>`;
}
function mountGuide(element,views,title,t){
  if(!element||roots.has(element))return;
  const root=createRoot(element);roots.set(element,root);
  root.render(html`<${GuideTour} views=${views} title=${title} t=${t}/>`);
}
function mount(element,bundle,airline){
  if(!element)return;
  let root=roots.get(element);
  if(!root){root=createRoot(element);roots.set(element,root)}
  root.render(html`<${App} bundle=${bundle||{}} airline=${airline||{}}/>`);
}
function unmount(element){
  if(!element)return;
  roots.get(element)?.unmount();
  roots.delete(element);
}
window.SKANDIOnboardReact={mount,mountGuide,unmount,version:"SKANDI V12 Walkaround"};
window.dispatchEvent(new Event("SKANDI_ONBOARD_REACT_READY"));
