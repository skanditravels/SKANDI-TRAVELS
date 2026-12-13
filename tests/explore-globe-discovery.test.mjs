import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as routes from '../src/public/siteMap.js';
import {inventoryCardImage} from '../src/public/inventoryMedia.js';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM}=require('jsdom');
const read=path=>fs.readFile(new URL('../'+path,import.meta.url),'utf8');
const wait=()=>new Promise(resolve=>setTimeout(resolve,20));
const square={type:'Polygon',coordinates:[[[10,50],[20,50],[20,60],[10,50]]]};
const topology={transform:{scale:[1,1],translate:[0,0]},arcs:[[[10,50],[10,0],[0,10],[-10,-10]]],objects:{countries:{geometries:[{type:'Polygon',id:'752',properties:{name:'Sweden'},arcs:[[0]]}]}}};
const records=[{id:'se',type:'COUNTRY',code:'SE',iso2:'SE',name:'Sweden',path:'/destinations/explore?country=sweden',position:{latitude:62,longitude:15}},{id:'us',type:'COUNTRY',code:'US',name:'United States',path:'/destinations/explore?country=united-states'},{id:'county',type:'REGION',code:'SE-SSL',name:'Stockholm County (mid)',parentId:'se',path:'/destinations/explore?country=sweden&region=stockholm-county'},{id:'south',type:'REGION',name:'Götaland',parentId:'se',path:'/destinations/explore?country=sweden&region=gotaland'},{id:'city',type:'CITY',name:'Stockholm',parentId:'county',path:'/destinations/explore?country=sweden&city=stockholm'}];
test('globe country polygon hover, progressive region navigation and explicit guide preserve catalog ownership',async t=>{
 const base='skandi-embeds/destinations/skandi-destinations';
 const dom=new JSDOM(await read(base+'.html'),{url:'https://example.test/destinations',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window,d=w.document,nav=[],requests=[];w.matchMedia=()=>({matches:false});w.open=url=>nav.push(url);w.ResizeObserver=class{observe(){}disconnect(){}};
 const download='https://www.geoboundaries.org/data/snapshots/test/gbOpen/SWE/ADM1/geoBoundaries-SWE-ADM1_simplified.geojson';
 w.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>url.includes('countries-110m')?topology:url===download?{features:[{properties:{shapeName:'Stockholm'},geometry:square}]}:{boundaryISO:'SWE',boundaryType:'ADM1',simplifiedGeometryGeoJSON:download}}};
 let map;class MapMock{constructor(){map=this;this.sources={};this.handlers={};this.canvas=d.createElement('canvas');this.visibility={};this.camera=[];this.hit=[];this.states=[]}
 addControl(){} on(k,fn){this.handlers[k]=fn;if(k==='load')w.setTimeout(fn,0);return this}getStyle(){return{layers:[]}}setProjection(v){this.projection=v}addSource(id){this.sources[id]={setData(data){this.data=data}}}getSource(id){return this.sources[id]}addLayer(){}getLayer(){return true}setPaintProperty(){}setLayoutProperty(id,key,value){this.visibility[id]=value}setFeatureState(ref,value){this.states.push({ref,value})}getCanvas(){return this.canvas}queryRenderedFeatures(){return this.hit}getZoom(){return 3}setFilter(){}easeTo(x){this.camera.push(x)}jumpTo(x){this.camera.push(x)}fitBounds(x){this.camera.push(x)}resize(){}remove(){}}
 w.maplibregl={Map:MapMock,AttributionControl:class{},LngLatBounds:class{extend(){return this}isEmpty(){return false}}};
 w.eval(await read(base+'.js'));d.dispatchEvent(new w.Event('DOMContentLoaded'));await wait();
 w.loadMapData({destinations:[],hotels:[],airports:[],airlines:[],routes:[],inventoryHierarchy:records});await wait();
 assert.equal(map.projection.type,'globe');assert.equal(d.getElementById('modeRail').hidden,false);
 assert.deepEqual(Array.from(map.sources['sk-discovery-areas'].data.features,x=>x.id),['se']);
 assert.equal(d.querySelectorAll('#discoveryPlaces button').length,2);
 map.hit=[{layer:{id:'sk-discovery-fill'},properties:{id:'se',name:'Sweden'}}];map.handlers.mousemove({point:{x:60,y:60}});
 assert.equal(map.states.at(-1).value.hover,true);map.handlers.click({point:{x:60,y:60}});await wait();
 assert.equal(d.getElementById('networkTitle').textContent,'Sweden');assert(requests.includes(download));
 assert.deepEqual(Array.from(map.sources['sk-discovery-areas'].data.features,x=>x.id),['county']);
 assert.deepEqual(Array.from(d.querySelectorAll('#discoveryPlaces button'),x=>x.textContent),['Götaland','Stockholm County (mid)']);
 assert.equal(map.sources['sk-discovery-points'].data.features.length,0);
 map.hit=[{layer:{id:'sk-discovery-fill'},properties:{id:'county',name:'Stockholm County (mid)'}}];map.handlers.click({point:{x:60,y:60}});
 await wait();assert.equal(nav.length,0);assert.equal(d.getElementById('networkTitle').textContent,'Stockholm County (mid)');
 assert.deepEqual(Array.from(d.querySelectorAll('#discoveryPlaces button'),x=>x.textContent),['Stockholm']);
 d.getElementById('discoveryGuide').click();assert.match(nav.at(-1),/region=stockholm-county$/);
 d.getElementById('discoveryBack').click();await wait();assert.equal(d.getElementById('networkTitle').textContent,'Sweden');
 d.getElementById('discoveryBack').click();await wait();assert.equal(d.getElementById('networkTitle').textContent,'Explore the world');
});
test('local maps include precise published locations without substituting parent coordinates',async()=>{
 const source=(await read('src/public/destinationContent.js')).replace(/^import .+;$/gm,'').replace(/^export /gm,'');
 const context=vm.createContext({...routes,inventoryCardImage,URLSearchParams});vm.runInContext(source,context);
 const rec=(id,entityType,parentEntityId,details={})=>({id,entityType,parentEntityId,name:id,slug:id,details});
 const country=rec('se','COUNTRY',''),city=rec('stockholm','CITY','se',{latitude:59,longitude:18}),area=rec('old-town','AREA','stockholm',{latitude:59.3,longitude:18.1}),hotel=rec('hotel','HOTEL','old-town',{latitude:59.31,longitude:18.12}),unmapped=rec('unmapped','HOTEL','old-town');
 const c=context.createDestinationContent(()=>[country,city,area,hotel,unmapped]);
 assert.equal(c.countryPage(country,'EN').localMap,null);
 const data=c.countryPage(city,'EN').localMap;assert.equal(data.primaryId,'stockholm');assert.deepEqual(Array.from(data.places,p=>p.id),['stockholm','old-town','hotel']);
 assert.equal(c.hotelPage(hotel,'EN').localMap.center.latitude,59.31);
 const missing=c.hotelPage(unmapped,'EN').localMap;assert.equal(missing.center,null);assert.equal(missing.primaryId,'');assert(!missing.places.some(x=>x.id==='unmapped'));
});
test('local map fallback exposes a verified map link and rejects fake coordinates',async t=>{
 const dom=new JSDOM('<section id="map"></section>',{url:'https://example.test',runScripts:'outside-only'});t.after(()=>dom.window.close());
 const w=dom.window;w.eval(await read('skandi-embeds/shared/skandi-location-map.js'));const host=w.document.getElementById('map');
 w.SKANDI_LOCATION_MAP.mount(host,{center:null,places:[{id:'fake',name:'Fake',latitude:0,longitude:0},{id:'a',name:'Hotel',type:'HOTEL',latitude:59,longitude:18}]},{language:'SV'});await wait();
 assert.match(host.textContent,/Läge och omgivningar/);assert.match(host.textContent,/Platsen är ännu inte kartlagd/);assert(!host.textContent.includes('Fake'));assert.match(host.querySelector('a').href,/mlat=59&mlon=18/);assert.equal(host.querySelector('.sj-location-map').hidden,true);
});
