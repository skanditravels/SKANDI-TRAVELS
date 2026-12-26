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

const travelModes=["walk","turnLeft","turnRight","return","fade","compare","dayNight","open","close"];
function pointSettings(record){
  const s=record.walkaround_settings;
  if(s?.version!==1)return null;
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
    target:target?.ref, settings, kind:target?"move":inspect?"inspect":settings?.mode==="measure"?"measure":"note",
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
function CabinGuide({model,active,visit,t}){
  const {stops,cabins}=model;
  const chapters=cabinStops(stops,cabins);
  const map=stops.find(s=>s.kind==="AIRCRAFT"&&s.id==="SEATMAP"||s.viewType==="SEATMAP"||s.image===model.seatmap);
  const points=stops.flatMap(s=>s.points.filter(p=>p.kind==="measure").map(p=>({s,p})));
  if(!chapters.length&&!map&&!points.length)return null;
  return html`<details className="ti-air-compare">
    <summary>${t(cabins.length>1?"Compare cabins":"Explore")}${cabins.length>1?" · "+cabins.length:""}</summary>
    <div className="ti-cabin-choices">${chapters.map(({c,title,entry})=>html`<article key=${c.id}>
      ${entry?html`<img loading="lazy" src=${entry.image||entry.mobile} alt="" referrerPolicy="no-referrer"/>`:null}
      <h4>${title}</h4>
      ${Number(read(c,"seat_count","seatCount"))>0?html`<strong>${read(c,"seat_count","seatCount")} ${t("Seats")}</strong>`:null}
      <p>${text(read(c,"summary","description"))}</p>
      ${entry?html`<button type="button" aria-pressed=${active?.ref===entry.ref} onClick=${()=>visit(entry.ref)}>${t("Explore")} · ${title}</button>`:null}
    </article>`)}</div>
    <div className="ti-air-dimensions">
      ${map?html`<button type="button" onClick=${()=>visit(map.ref)}>${t("Seat map")}</button>`:null}
      ${points.map(({s,p})=>html`<button key=${s.ref+p.id} type="button" onClick=${()=>visit(s.ref,true,null,null,p.id)}>${s.title} · ${p.title} · ${measurementLabel(p.settings)}</button>`)}
    </div>
  </details>`;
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
      ${arc?html`${line(a,from,"guide")}${line(a,to,"guide")}<path className="ti-angle-arc" pathLength="1" d=${arc} fill="none" style=${{animationDuration:duration+"ms"}}/>`:html`
        ${s.offset?html`${line(a,from,"guide")}${line(b,to,"guide")}`:null}${arrow(from)}${arrow(to)}`}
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
    const drift={turnLeft:15,turnRight:-15,open:-6,close:6}[transition]||0;
    const scale=transition==="walk"?1.86:transition==="return" ? .83:drift?1.38:1;
    if(!node.animate||!duration){finish(true);return}
    const animation=node.animate([
      {transform:"none",opacity:1},
      {transform:`translateX(${drift*.38}%) scale(${1+(scale-1)*.32})`,opacity:.94,offset:.38},
      {transform:`translateX(${drift}%) scale(${scale})`,opacity:0}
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

function WalkaroundCamera({stop,camera:savedCamera,setCamera:saveCamera,onVisit,arrival,motion,model,t=value=>value}){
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
    const resize=()=>setSize({width:node.clientWidth,height:node.clientHeight});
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
  const fit=image?Math.min(size.width/image.width,size.height/image.height):0;
  const width=(image?.width||0)*fit*zoom,height=(image?.height||0)*fit*zoom;
  function offset(center,dim,frame){
    return dim<=frame?(frame-dim)/2:clamp(frame/2-center*dim,frame-dim,0);
  }
  const left=offset(camera.x,width,size.width),top=offset(camera.y,height,size.height);
  const zoomBy=delta=>setCamera({...camera,zoom:clamp(zoom+delta,1,3)});
  function usePoint(point,returnTo){
    if(point.target){onVisit(point.target,true,point.settings,departure(viewport.current,point.settings,point));return}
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
    if(event.key==="Escape"&&detail){event.stopPropagation();closeDetail();return}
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
    if(event.button!==0||!image||!pano&&zoom<=1||event.target.closest("button,.ti-walkaround-detail"))return;
    viewport.current.setPointerCapture(event.pointerId);
    gestures.current={id:event.pointerId,x:event.clientX,y:event.clientY,camera};
  }
  function pointerMove(event){
    const gesture=gestures.current;
    if(gesture?.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,start=gesture.camera;
    if(pano)setCamera({...start,yaw:(start.yaw-dx*100/Math.max(size.width,1))%360,pitch:clamp(start.pitch+dy*68/Math.max(size.height,1),-82,82)});
    else setCamera({...start,x:clamp(start.x-dx/Math.max(width,1),0,1),y:clamp(start.y-dy/Math.max(height,1),0,1)});
  }
  const pointSymbol=point=>point.kind==="move"?({walk:"↑",turnLeft:"↰",turnRight:"↱",return:"↩",compare:"⇄",dayNight:"◐",open:"+",close:"−"}[point.settings?.transition]||"→"):
    point.kind==="inspect"?"+":point.kind==="measure"?"↔":point.settings?.mode==="trip"?"↗":point.settings?.mode==="service"?"✦":"i";
  const pointLabel=point=>model.guideItem?point.title:point.kind==="move"?`Go to ${point.title}`:point.kind==="inspect"?`Inspect ${point.title}`:point.kind==="measure"?`Measure ${point.title}`:point.title;
  const showError=failed===source;
  const alternatives=measured?model.stops.flatMap(other=>other.ref===stop.ref?[]:other.points.filter(p=>p.kind==="measure"&&p.settings.dimension===detail.settings.dimension).map(p=>({other,p}))):[];
  const tools=image&&!showError?html`<div className="ti-walkaround-tools">
        <button type="button" disabled=${zoom<=1} aria-label="Zoom out" onClick=${()=>zoomBy(-.25)}>−</button>
        <button type="button" disabled=${zoom>=3} aria-label="Zoom in" onClick=${()=>zoomBy(.25)}>+</button>
        <button type="button" aria-label="Reset camera" onClick=${()=>setCamera(initialCamera)}>↺</button>
      </div>`:null;
  const panel=detail?html`<section className="ti-walkaround-detail" aria-label=${detail.title} onKeyDown=${onKey}>
    <div><h3>${detail.title}${detail.kind==="measure"?" · "+measurementLabel(detail.settings):""}</h3>
    ${detail.description?html`<p>${detail.description}</p>`:null}
    ${detail.thumbnail?html`<img src=${detail.thumbnail} alt=${detail.title} referrerPolicy="no-referrer"/>`:null}
    ${detail.settings?.mode==="trip"&&window.SKANDITravelInfo?.openMyTrips?html`<button className="ti-trip-link" type="button" onClick=${()=>window.SKANDITravelInfo.openMyTrips()}>Check options in My Trips</button>`:null}
    ${measured?html`<div className="ti-measure-options">
      <button type="button" onClick=${()=>setShowMeasure(v=>!v)}>${showMeasure?"Hide guides":"Show guides"}</button>
      ${motion&&showMeasure&&detail.settings.duration>0?html`<button type="button" onClick=${()=>setReplay(n=>n+1)}>Replay arrows</button>`:null}
      ${alternatives.map(({other,p})=>html`<button type="button" key=${other.ref+p.id} onClick=${()=>onVisit(other.ref,true,null,null,p.id)}>Compare with ${other.title} · ${measurementLabel(p.settings)}</button>`)}
    </div>`:null}
    </div>
    <button ref=${detailClose} type="button" aria-label="Close point details" onClick=${closeDetail}>×</button>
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

  return html`<div className="ti-walkaround-camera" data-motion=${motion} onKeyDown=${event=>{if(event.key==="Escape"&&detail){event.stopPropagation();closeDetail()}}}>
    <div className="ti-walkaround-frame" ref=${viewport} role="region" aria-label=${stop.title} tabIndex="0"
      data-draggable=${Boolean(image&&(pano||zoom>1))} onKeyDown=${onKey} onPointerDown=${pointerDown} onPointerMove=${pointerMove}
      onPointerUp=${()=>{gestures.current=null}} onLostPointerCapture=${()=>{gestures.current=null}}>
      ${!showError?html`<img key=${source} src=${source} alt=${stop.alt||stop.title} draggable="false" referrerPolicy="no-referrer"
        className="ti-walkaround-photo" style=${{width,height,left,top,visibility:pano?"hidden":undefined}}
        onLoad=${event=>{const {naturalWidth,naturalHeight}=event.currentTarget;setImageSize({source,width:naturalWidth,height:naturalHeight})}}
        onError=${()=>setFailed(source)}/>`:html`<p role="status" className="ti-walkaround-message">${t(model.guideItem?"Image unavailable":"This cabin image is unavailable.")}</p>`}
      ${!image&&!showError?html`<p role="status" className="ti-walkaround-message">${t(model.guideItem?"Loading image…":"Loading cabin image…")}</p>`:null}
      ${pano&&!showError?html`<${PanoramaCanvas} image=${source} yaw=${camera.yaw} pitch=${camera.pitch} zoom=${zoom} onFailure=${()=>setPanoFailed(true)}/>`:null}
      <${Approach} arrival=${arrival} image=${image} failed=${showError} motion=${motion}/>
      ${measured&&showMeasure&&!showError?html`<${DimensionOverlay} key=${replay} settings=${detail.settings} width=${width} height=${height} left=${left} top=${top} motion=${motion}/>`:null}
      ${image&&!showError&&!detail?stop.points.map(point=>{
        const p=pano?projectPanorama(point.x,point.y,camera,size.width/size.height):{x:(left+point.x*width)/size.width,y:(top+point.y*height)/size.height};
        if(!p||!(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))return null;
        return html`<button key=${point.id} className="ti-walkaround-pin" type="button" data-kind=${point.kind}
          title=${pointLabel(point)} aria-label=${pointLabel(point)} style=${{left:`clamp(22px, ${p.x*100}%, calc(100% - 22px))`,top:`clamp(22px, ${p.y*100}%, calc(100% - 22px))`}}
          onClick=${event=>usePoint(point,event.currentTarget)}><span aria-hidden="true">${pointSymbol(point)}</span></button>`;
      }):null}
      ${!measured?tools:null}
      ${detail?.kind!=="measure"?panel:null}
    </div>
    ${measured?tools:null}
    ${detail?.kind==="measure"?panel:null}
    ${stop.moves.length?html`<nav className="ti-walkaround-moves" aria-label=${t(model.guideItem?"Explore views":"Move through the aircraft")}>${stop.moves.map(move=>html`
      <button key=${move.direction} type="button" onClick=${()=>{
        const settings={transition:move.direction==="back"?"return":"walk",duration:820};
        onVisit(move.target,true,null,departure(viewport.current,settings));
      }}><span aria-hidden="true">${move.direction==="back"?"←":"→"}</span> ${move.title}</button>
    `)}</nav>`:null}
    ${stop.points.length?html`<details className="ti-walkaround-point-list"><summary>${t("Points in this scene")}</summary><ul>${stop.points.map(point=>html`
      <li key=${point.id}><button type="button" onClick=${event=>usePoint(point,event.currentTarget)}>${pointLabel(point)}</button></li>`)}</ul></details>`:null}
    ${stop.caption||stop.credit?html`<p className="ti-walkaround-credit">${[stop.caption,stop.credit].filter(Boolean).join(" · ")}</p>`:null}
  </div>`;
}

// Positions represent progress along the authored route, never estimated seat rows.
function RouteProgress({guide,progress}){
  if(!progress||guide.length<2)return null;
  const x=24+150*guide.findIndex(step=>step.ref===progress)/(guide.length-1);
  return html`<svg className="ti-tour-progress" aria-hidden="true" viewBox="0 0 204 54" fill="#d9ebf0" stroke="#7eacba">
    <path d="M69 20 104 2h13l-20 18h70l15-13h9l-8 15q15 2 15 5t-15 5l8 15h-9l-15-13H97l20 18h-13L69 34H24Q5 34 5 27t19-7Z"/>
    <path d="M24 27h150" strokeDasharray="3 3"/>
    <circle cx=${x} cy="27" r="6" fill="#07587d" stroke="white" strokeWidth="2"/>
  </svg>`;
}
function Walkaround({model,aircraft,onSelect,aircrafts,t}){
  const [expanded,setExpanded]=useState(false);
  const expandButton=useRef(null);
  const stage=useRef(null);
  useLayoutEffect(()=>{
    const node=stage.current;
    if(!node)return;
    if(expanded){
      // Native dialog stays inside the Wix embed and preserves the mounted camera.
      node.close();node.showModal();expandButton.current?.focus();
    }else if(!node.open)node.show();
  },[expanded]);
  const [route,setRoute]=useState([]);
  const [arrival,setArrival]=useState(null);
  const [motion,setMotion]=useState(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const root=useRef(null);
  const [cameras,setCameras]=useState({});
  const heading=useRef(null);
  const focusAfterVisit=useRef(false);
  const {stops,start,cabins}=model;
  const active=stops.find(stop=>stop.ref===route.at(-1))||stops.find(stop=>stop.ref===start);
  useEffect(()=>{
    if(focusAfterVisit.current)heading.current?.focus({preventScroll:true});
    focusAfterVisit.current=false;
  },[active?.ref]);
  const progress=[active?.ref,...route.slice(0,-1).reverse(),start].find(ref=>model.guide.some(s=>s.ref===ref));
  useEffect(()=>{
    const button=root.current?.querySelector('.ti-tour-guide button[aria-current="step"]');
    if(button){
      const rail=button.parentElement;
      rail.scrollLeft+=button.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-button.offsetWidth)/2;
    }
  },[progress]);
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
  const guideJump=(...args)=>{
    visit(...args);
    root.current?.querySelector(".ti-walkaround-location")?.scrollIntoView({block:"center"});
  };
  return html`<section ref=${root} className="ti-walkaround" aria-label=${tourTitle}>
    ${!model.guideItem?html`<div className="ti-fleet-intro">
      ${aircrafts.length>1?html`<div className="ti-air-fleet">${aircrafts.map(a=>html`<button type="button" key=${a.id} aria-pressed=${aircraft.id===a.id} onClick=${()=>onSelect(a.id)}>
        ${mediaUrl(a.thumbnailImageUrl||a.exteriorImageUrl)?html`<img alt="" loading="lazy" src=${mediaUrl(a.thumbnailImageUrl||a.exteriorImageUrl)}/>`:null}
        ${name(a)} ${text(a.variant)} </button>`)}</div>`:null}
      <strong>${t("Cabin preview")} · ${name(aircraft)}</strong>
      <p>${accuracy||t("Aircraft and cabin layouts can change.")}</p>
      <${CabinGuide} model=${model} active=${active} visit=${guideJump} t=${t}/>
    </div>`:null}
    <dialog open ref=${stage} className="ti-tour-stage" aria-label=${tourTitle}
      onCancel=${e=>{e.preventDefault();stage.current.close();setExpanded(false)}}>
    <button type="button" className="ti-tour-expand" ref=${expandButton} onClick=${()=>{
      if(expanded)stage.current.close();
      setExpanded(!expanded);
    }}>${t(expanded?"Close":"Full screen")}</button>
    <header className="ti-walkaround-bar">
      <h2>${model.guideItem?name(aircraft):"Walkaround"}</h2>
      ${expanded&&aircrafts.length>1?html`<label>${t("Aircraft")}<select value=${aircraft.id} onChange=${event=>onSelect(event.target.value)}>${aircrafts.map(item=>html`<option key=${item.id} value=${item.id}>${name(item)}</option>`)}</select></label>`:null}
      ${active&&stops.length>1&&(!model.guideItem||stops.length>5)?html`<label>${t("Scene")}<select value=${active.ref} onChange=${event=>visit(event.target.value,false)}>${stops.map(stop=>html`<option key=${stop.ref} value=${stop.ref}>${stop.title}</option>`)}</select></label>`:null}
    </header>
    ${active?html`<div className="ti-tour-strip">
      ${!model.guideItem?html`<${RouteProgress} guide=${model.guide} progress=${progress}/>`:null}
      ${model.guide.length?html`<nav className="ti-tour-guide" aria-label=${t(model.guideItem?"Explore views":"Guided route through the aircraft")}>
        ${model.guide.map((node,i)=>html`<button key=${node.ref} type="button" aria-current=${node.ref===progress?"step":undefined} onClick=${()=>visit(node.ref)}><span>${i+1}</span> ${node.title}</button>`)}
      </nav>`:null}
      <button type="button" className="ti-motion-toggle" aria-pressed=${motion} onClick=${()=>setMotion(v=>!v)}>${t(motion?"Motion on":"Motion off")}</button>
    </div><div className="ti-walkaround-location"><h3 ref=${heading} tabIndex="-1">${active.title}</h3>${route.length?html`<button type="button" onClick=${goBack}>← ${t("Previous view")}</button>`:null}</div>
      <${WalkaroundCamera} t=${t} key=${active.ref} stop=${active} motion=${motion} arrival=${arrival} model=${model} camera=${cameras[active.ref]||initialCamera} setCamera=${camera=>setCameras(previous=>({...previous,[active.ref]:camera}))} onVisit=${visit}/>
    `:html`<p className="ti-walkaround-empty">Cabin images are unavailable for this aircraft.</p>`}
    </dialog>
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
  if(!aircraft)return html`<p className="ti-walkaround-empty">No aircraft walkaround is available for this airline.</p>`;
  const chosen=aircraft===preferred&&matches.includes(aircraft)&&airline.bookedCabin?cabinStops(model.stops,model.cabins)
    .filter(({title})=>key(title)===key(airline.bookedCabin)):[];
  const entry=chosen.length===1?chosen[0].entry:null;
  const t=airline.translate||((v)=>v);
  return html`<${Walkaround} t=${t} key=${aircraft.id} model=${entry?{...model,start:entry.ref}:model} aircraft=${aircraft} aircrafts=${aircrafts} onSelect=${setAircraftId}/>`;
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
