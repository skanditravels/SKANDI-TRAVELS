import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {inventory} from '../scripts/lib/inventory.mjs';
import {compilePage} from '../scripts/lib/compile.mjs';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const root=fileURLToPath(new URL('..',import.meta.url));
const {rows}=await inventory(root),html=await compilePage(root,rows.find(p=>p.key==='mediaControl'));
const catalog=[{key:'home',path:'/',label:'Home',editorial:true,presentationRuntime:true,sections:[{id:'hero',label:'Hero',fields:[{id:'hero-title',label:'Title'}],mediaSlots:[]}]}];
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function setup(t){
 const sent=[],errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(html,{url:'https://example.test/riaintra/home/media-control',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){w.TextDecoder=globalThis.TextDecoder;w.TextEncoder=globalThis.TextEncoder;w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.CSS={supports:()=>true};w.confirm=()=>true;w.postMessage=m=>sent.push(m)}});
 const w=dom.window,d=w.document;
 t.after(async()=>{
  if(d.readyState!=='complete')await new Promise(resolve=>w.addEventListener('load',resolve,{once:true}));
  await new Promise(resolve=>w.requestAnimationFrame(resolve));
  await tick();
  dom.window.close();
 });
 const receive=(type,payload={},source=w)=>w.dispatchEvent(new w.MessageEvent('message',{source,origin:'https://example.test',data:{source:'SKANDI_WIX_PARENT',type,payload}}));
 receive('MEDIA_CONTROL_EDITORIAL_CATALOG',{pages:catalog,styleProperties:['color','font-size']});
 receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[],pages:[],articles:[],assets:[],session:{privateValue:'not-for-browser-storage'}});
 return {w,d,sent,errors,receive};
}

test('overview has task-oriented navigation and stores only interface preferences',t=>{
 const {w,d,errors}=setup(t);assert.equal(d.querySelector('#mmPageTitle').textContent,'Overview');assert(d.querySelector('[data-panel="websiteeditor"]'));assert(d.querySelector('[data-module="newsroom"]'));assert(!d.querySelector('[data-module="chargebrite"]'));assert.equal(d.querySelector('.mc-toolbar').hidden,true);
 const saved=w.localStorage.getItem('SKANDI_MEDIA_CONTROL_UI_V1');assert(saved);assert(!saved.includes('not-for-browser-storage'));assert(!saved.includes('assets'));assert.deepEqual(errors,[]);
 d.getElementById('mobileMenuBtn').click();assert.equal(d.getElementById('mobileMenuBtn').getAttribute('aria-expanded'),'true');d.getElementById('mcCloseMenu').click();assert.equal(d.getElementById('mobileMenuBtn').getAttribute('aria-expanded'),'false');
});

test('workspace drawer searches every section and closes accessibly after navigation',t=>{
 const {w,d}=setup(t);
 const menu=d.getElementById('mcSidebar'),toggle=d.getElementById('mobileMenuBtn'),search=d.getElementById('mcMenuSearch');
 assert.equal(menu.getAttribute('aria-hidden'),'true');assert(menu.hasAttribute('inert'));
 toggle.click();assert.equal(toggle.getAttribute('aria-expanded'),'true');assert.equal(menu.getAttribute('aria-hidden'),'false');assert(!menu.hasAttribute('inert'));assert.equal(d.activeElement,search);
 search.value='destination research';search.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert(d.getElementById('mmModules').hidden);const result=d.querySelector('#nav [data-panel="research"]');assert(result);assert.match(result.textContent,/Destination Research/);
 result.click();assert.equal(d.getElementById('mmPageTitle').textContent,'Destination Research');assert.equal(menu.getAttribute('aria-hidden'),'true');assert(menu.hasAttribute('inert'));assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(d.activeElement,d.getElementById('mmPageTitle'));
 toggle.click();const close=d.getElementById('mcCloseMenu');close.focus();const tab=new w.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true});close.dispatchEvent(tab);assert(tab.defaultPrevented);assert(menu.contains(d.activeElement));
 d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(d.activeElement,toggle);
 toggle.click();d.getElementById('mcDrawerOverlay').click();assert.equal(toggle.getAttribute('aria-expanded'),'false');
});

test('RIAINTRA chrome hosts the workspace menu without replacing the staff menu',async t=>{
 const {w,d}=setup(t);await tick();
 const desktop=d.getElementById('desktopMenuBtn'),mobile=d.getElementById('mobileMenuBtn');
 const globalMenu=d.querySelector('#skandi-mobile-nav-root [data-skandi-mobile-route="menu"]');
 const app=d.getElementById('skandi-app-root'),sidebar=d.getElementById('mcSidebar');
 assert(!d.querySelector('.mm-appbar'));
 assert(desktop.closest('#riaintra-global-header-root .shell-left'));
 assert.equal(mobile.parentElement.id,'skandi-mobile-nav-root');
 assert.equal(mobile.nextElementSibling,globalMenu);
 assert.equal(d.querySelectorAll('#skandi-mobile-nav-root [data-skandi-mobile-route]').length,5);
 assert.match(d.querySelector('.mc-menu-kicker').textContent,/RIAINTRA/);
 mobile.click();assert.equal(sidebar.getAttribute('aria-hidden'),'false');assert.equal(desktop.getAttribute('aria-expanded'),'true');
 d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 assert.equal(sidebar.getAttribute('aria-hidden'),'true');assert.equal(d.activeElement,mobile);
 desktop.click();assert.equal(mobile.getAttribute('aria-expanded'),'true');
 d.getElementById('mcCloseMenu').click();assert.equal(d.activeElement,desktop);
 globalMenu.click();assert(d.body.classList.contains('drawer-open'));assert.equal(app.inert,true);
 mobile.click();assert(!d.body.classList.contains('drawer-open'));assert(d.body.classList.contains('mobile-drawer-open'));assert.equal(app.inert,false);
 globalMenu.click();assert(!d.body.classList.contains('mobile-drawer-open'));assert(d.body.classList.contains('drawer-open'));
});

test('overview counts distinguish loaded records from unavailable data',t=>{
 const {d,receive}=setup(t);
 assert.equal(d.querySelector('[data-mc-count="assets"]').textContent,'—');assert.equal(d.querySelector('[data-mc-count="pressreleases"]').textContent,'—');
 receive('MEDIA_CONTROL_LIBRARY',{assets:[{id:'one'},{id:'two'}]});assert.equal(d.querySelector('[data-mc-count="assets"]').textContent,'2');
 receive('NEWSROOM_ADMIN_DATA',{data:{posts:[{id:'one'}]}});assert.equal(d.querySelector('[data-mc-count="pressreleases"]').textContent,'1');assert.equal(d.querySelector('[data-mc-count="assets"]').textContent,'2');
});

test('all content workspaces remain reachable from the slide-out menu',t=>{
 const {d}=setup(t);const toggle=d.getElementById('mobileMenuBtn');
 for(const [module,panel] of [['website','websiteeditor'],['assets','assets'],['voy','dashboard'],['newsroom','pressreleases'],['marketing','campaign'],['review','presentationmatrix']]){
  if(toggle.getAttribute('aria-expanded')!=='true')toggle.click();
  const button=d.querySelector(`#mmModules [data-module="${module}"]`);assert(button);button.click();assert(d.getElementById(`panel-${panel}`).classList.contains('active'));
  if(toggle.getAttribute('aria-expanded')==='true')d.getElementById('mcCloseMenu').click();
 }
});

test('background updates and workspace navigation do not erase unsaved page copy',t=>{
 const {w,d,receive}=setup(t);d.querySelector('[data-panel="websiteeditor"]').click();d.querySelector('[data-panel="webcontent"]').click();const field=d.getElementById('webContentValue');assert(field);field.value='Unfinished copy';field.dispatchEvent(new w.Event('input',{bubbles:true}));
 receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[],pages:[],articles:[],assets:[]});assert.equal(d.getElementById('webContentValue'),field);assert.equal(field.value,'Unfinished copy');
 d.querySelector('[data-module="overview"]').click();d.querySelector('[data-module="website"]').click();d.querySelector('[data-panel="webcontent"]').click();assert.equal(d.getElementById('webContentValue').value,'Unfinished copy');
 d.querySelector('[data-save-web-content]').click();receive('VOY_ADMIN_ERROR',{action:'VOY_ADMIN_SAVE_ARTICLE',message:'Could not save copy.'});assert.equal(d.querySelector('.mc-inline-error')?.textContent,'Could not save copy.');assert.equal(field.value,'Unfinished copy');
});

test('quality checks use actual loaded content and do not claim automatic fact verification',t=>{
 const {d,receive}=setup(t);receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'i1',title:'Test issue'}],pages:[{issueId:'i1',pageId:'p1',title:'Test title',body:'A word word appears.'}],articles:[],assets:[]});d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="quality"]').click();d.querySelector('[data-action="copy-chief-review"]').click();assert.match(d.querySelector('.mc-quality-result').textContent,/repeated adjacent word/i);d.querySelector('[data-action="fact-check-claims"]').click();assert.match(d.querySelector('.mc-quality-result').textContent,/does not verify claims automatically/i);assert(d.querySelector('#panel-quality button[disabled]'));
});

test('untrusted child messages cannot replace server-owned data',t=>{
 const {d,receive}=setup(t);receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'bad',title:'Untrusted issue'}]},{});d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="issues"]').click();assert.doesNotMatch(d.querySelector('#panel-issues').textContent,/Untrusted issue/);
});

test('page editor sends structured content through the existing draft action',async t=>{
 const {w,d,sent,receive}=setup(t);d.querySelector('[data-panel="websiteeditor"]').click();const choose=d.querySelector('[data-we="page"]');choose.value='home';d.querySelector('[data-we-action="load"]').click();await tick();
 let request=sent.find(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='GET_WEBSITE_DESIGN');assert(request);receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{page:{key:'home'},revision:1,draft:{version:1,elements:[]}}});await tick();
 request=sent.find(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='GET_WEBSITE_PREVIEW');assert(request);receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{html:'<!doctype html><html><head></head><body><div id="skandi-app-root"><section id="hero">Example</section></div></body></html>'}});await tick();
 const frame=d.querySelector('[data-we="preview"]');const nonce=frame.srcdoc.match(/"nonce":"([^"]+)"/)?.[1];assert(nonce);w.dispatchEvent(new w.MessageEvent('message',{source:frame.contentWindow,data:{source:'SKANDI_WEBSITE_PREVIEW',type:'WEBSITE_PREVIEW_SELECTED',nonce,payload:{selector:'#hero',tag:'section',text:'Example',canAddBlocks:true,styles:{}}}}));
 d.querySelector('[data-we-add-block="heading"]').click();const block=d.querySelector('[data-we-block-field="text"]');assert(block);block.value='New welcome';block.dispatchEvent(new w.Event('input',{bubbles:true}));block.dispatchEvent(new w.Event('change',{bubbles:true}));d.querySelector('[data-we-action="save"]').click();await tick();
 const save=sent.find(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='SAVE_WEBSITE_DESIGN');assert(save);assert.equal(save.payload.input.action,'SAVE');assert.equal(save.payload.input.design.elements[0].blocks[0].text,'New welcome');assert(d.querySelector('[data-we-action="publish"]').disabled);receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:save.payload.requestId,result:{revision:2,draft:save.payload.input.design}});await tick();assert(!d.querySelector('[data-we-action="publish"]').disabled);
});

test('an earlier save acknowledgement does not erase changes made while it was in flight',t=>{
 const {w,d,sent,receive}=setup(t);d.querySelector('[data-panel="websiteeditor"]').click();d.querySelector('[data-panel="webcontent"]').click();const field=d.getElementById('webContentValue');field.value='First version';field.dispatchEvent(new w.Event('input',{bubbles:true}));d.querySelector('[data-save-web-content]').click();
 const pending=sent.find(x=>x.type==='VOY_ADMIN_SAVE_ARTICLE');assert(pending?.payload?.requestId);field.value='Newer unsaved version';field.dispatchEvent(new w.Event('input',{bubbles:true}));receive('VOY_ADMIN_SAVED',{action:'VOY_ADMIN_SAVE_ARTICLE',requestId:pending.payload.requestId});receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[],pages:[],articles:[],assets:[]});assert.equal(d.getElementById('webContentValue'),field);assert.equal(field.value,'Newer unsaved version');
});

test('VOY editorial assets and the shared asset library are kept distinct',t=>{
 const {d,receive}=setup(t);receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[],pages:[],articles:[],assets:[{assetId:'editorial-one',license:'review',creator:'Test',sourceUrl:'https://example.test'}]});receive('MEDIA_CONTROL_LIBRARY',{assets:[{id:'a'},{id:'b'}]});d.querySelector('[data-module="voy"]').click();const card=[...d.querySelectorAll('#panel-dashboard .kpi')].find(x=>x.textContent.includes('VOY assets'));assert(card);assert.equal(card.querySelector('b').textContent,'1');
});

test('asset library searches and paginates the loaded assets without losing the search',async t=>{
 const {w,d,sent,receive}=setup(t);await new Promise(resolve=>setTimeout(resolve,40));
 const request=sent.filter(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').at(-1);assert(request?.payload?.requestId);assert(!request.payload.search);
 const assets=Array.from({length:151},(_,i)=>({assetId:`asset-${i}`,name:`Image ${String(i).padStart(3,'0')}`,bucket:'public',public:true,isImage:true,imageUrl:`https://example.test/image-${i}.jpg`}));
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:request.payload.requestId,assets});await tick();d.querySelector('[data-module="assets"]').click();
 assert.equal(d.querySelectorAll('[data-sk-media-assets] .sk-media-card').length,24);assert.match(d.querySelector('[data-sk-media-count]').textContent,/1–24 of 151/);
 d.querySelector('[data-sk-media-next]').click();assert.match(d.querySelector('[data-sk-media-count]').textContent,/25–48 of 151/);
 const search=d.querySelector('[data-sk-media-library-query]');search.value='Image 150';search.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(d.querySelectorAll('[data-sk-media-assets] .sk-media-card').length,1);
 receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[],pages:[],articles:[],assets:[]});assert.equal(d.querySelector('[data-sk-media-library-query]'),search);assert.equal(search.value,'Image 150');
});

test('library errors are shown by the action and stale responses are ignored',async t=>{
 const {d,sent,receive}=setup(t);await new Promise(resolve=>setTimeout(resolve,40));d.querySelector('[data-module="assets"]').click();const first=sent.filter(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').at(-1);
 const refresh=d.querySelector('[data-sk-media-refresh]');refresh.click();const next=sent.filter(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').at(-1);assert.notEqual(first.payload.requestId,next.payload.requestId);
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:first.payload.requestId,assets:[{assetId:'old',name:'Stale image'}]});assert.doesNotMatch(d.querySelector('[data-sk-media-assets]').textContent,/Stale image/);
 receive('VOY_ADMIN_ERROR',{action:'VOY_MEDIA_LIBRARY_REQUEST',requestId:next.payload.requestId,message:'Library could not be reached.'});await tick();assert.equal(refresh.nextElementSibling?.textContent,'Library could not be reached.');assert.match(d.querySelector('[data-sk-media-assets]').textContent,/could not be loaded/i);
});

const libraryOrganization={canWrite:true,roots:['HOTELS','SKANDI','VOY']};
const assetFixture=(id,displayName,folder,subfolder='',visibility='PUBLIC')=>({
 id,displayName,visibility,assetType:'IMAGE',status:'ACTIVE',bucket:'skandi-public-assets',
 libraryRoot:'SKANDI',libraryFolder:folder,librarySubfolder:subfolder,updatedAt:'2026-12-10T00:00:00Z',
 publicUrl:visibility==='PUBLIC'?'https://example.test/'+id+'.png':''
});

test('Asset Library loads all pages, browses logical folders and saves a rename without moving the file',async t=>{
 const {w,d,sent,receive}=setup(t);
 d.querySelector('[data-module="assets"]').click();
 const first=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const logo=assetFixture('a','First logo','Brand');
 const photo=assetFixture('b','Hidden in a folder','Trips','Sweden / Stockholm / Winter / 2026');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:first.requestId,assets:[logo],organization:libraryOrganization,hasMore:true,nextOffset:250});
 await tick();const next=sent.filter(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').at(-1).payload;
 assert.equal(first.offset,0);assert.equal(next.offset,250);assert.notEqual(first.requestId,next.requestId);
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:next.requestId,assets:[photo],organization:libraryOrganization,hasMore:false});
 await tick();assert.match(d.querySelector('[data-sk-media-count]').textContent,/1–2 of 2/);
 const folder=d.querySelector('[data-sk-media-folder]');
 folder.value=JSON.stringify(['SKANDI','Trips','Sweden']);
 folder.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(d.querySelectorAll('[data-sk-media-assets] article').length,0);
 assert.match(d.querySelector('[data-sk-explorer-nav]').textContent,/Stockholm/);
 const openPath=parts=>[...d.querySelectorAll('[data-sk-explorer-path]')].find(el=>el.dataset.skExplorerPath===JSON.stringify(parts)).click();
 openPath(['SKANDI','Trips','Sweden','Stockholm']);
 openPath(['SKANDI','Trips','Sweden','Stockholm','Winter']);
 openPath(['SKANDI','Trips','Sweden','Stockholm','Winter','2026']);
 assert.equal(d.querySelectorAll('[data-sk-media-assets] article').length,1);
 const view=d.querySelector('[data-sk-explorer-view]');view.value='grid';view.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(d.querySelector('[data-sk-media-path]').textContent,'SKANDI / … / Winter / 2026');
 d.querySelector('[data-sk-media-edit="b"]').click();
 const dialog=d.getElementById('skMediaDetails'),form=dialog.querySelector('form');
 form.elements.displayName.value='Stockholm in winter';
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const request=sent.find(x=>x.type==='MEDIA_CONTROL_ORGANIZE').payload;
 assert.equal(request.location,null);assert.equal(request.assets[0].displayName,'Stockholm in winter');
 assert.equal(request.assets[0].expectedUpdatedAt,photo.updatedAt);
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:request.requestId,assets:[{...photo,displayName:'Stockholm in winter'}],failures:[]});
 await tick();assert.equal(dialog.open,false);
 assert.match(d.querySelector('[data-sk-media-assets]').textContent,/Stockholm in winter/);
 assert.equal(d.querySelector('[data-sk-media-assets] img').src,photo.publicUrl);
});

test('bulk move reports partial results and keeps the failed file selected',async t=>{
 const {w,d,sent,receive}=setup(t);
 d.querySelector('[data-module="assets"]').click();
 const a=assetFixture('a','First','Brand'),b=assetFixture('b','Second','Trips');
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[a,b],organization:libraryOrganization});await tick();
 d.querySelector('[data-sk-media-select-page]').click();d.querySelector('[data-sk-media-move]').click();
 const dialog=d.getElementById('skMediaDetails'),form=dialog.querySelector('form');
 form.elements.destinationMode.value='new';
 form.elements.destinationMode.dispatchEvent(new w.Event('change',{bubbles:true}));
 form.elements.libraryFolder.value='Current';
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const request=sent.find(x=>x.type==='MEDIA_CONTROL_ORGANIZE').payload;
 assert.equal(request.location.libraryFolder,'Current');assert.equal(request.assets.length,2);
 assert(request.assets.every(asset=>!Object.hasOwn(asset,'displayName')));
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:request.requestId,assets:[{...a,libraryFolder:'Current'}],failures:[{assetId:b.id,code:'ASSET_CHANGED_RELOAD'}]});
 await tick();
 assert.match(d.getElementById('skMediaDetailStatus').textContent,/1 asset updated.*1 could not be saved/);
 assert.equal(dialog.open,true);
 assert.equal(d.querySelector('[data-sk-media-select="a"]').checked,false);
 assert.equal(d.querySelector('[data-sk-media-select="b"]').checked,true);
});

test('private previews are requested on demand and stay out of content pickers',async t=>{
 const {d,sent,receive}=setup(t);
 d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const a=assetFixture('a','Public image','Brand'),b=assetFixture('b','Staff image','Brand','','PRIVATE');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[a,b],organization:{...libraryOrganization,canWrite:false}});await tick();
 assert.equal(d.querySelector('[data-sk-media-upload="library"]').disabled,true);
 assert(!d.querySelector('[data-sk-media-edit]'));
 assert(!d.querySelector('[data-asset-id="b"] img'));
 d.querySelector('[data-sk-media-preview="b"]').click();
 const preview=sent.find(x=>x.type==='VOY_MEDIA_REFRESH_URL').payload;
 receive('VOY_MEDIA_REFRESH_URL_RESULT',{requestId:preview.requestId,assetId:'b',url:'https://example.test/signed-b.png'});
 await tick();assert.equal(d.querySelector('.sk-media-open-file').href,'https://example.test/signed-b.png');
 d.getElementById('skMediaDetailClose').click();
 d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="issues"]').click();
 await new Promise(resolve=>setTimeout(resolve,35));
 d.querySelector('[data-sk-media-choose="issue:cover"]').click();
 assert(d.querySelector('#skMediaPickerGrid [data-sk-media-use="a"]'));
 assert(!d.querySelector('#skMediaPickerGrid [data-asset-id="b"]'));
 assert(!d.querySelector('[src="https://example.test/signed-b.png"]'));
 await new Promise(resolve=>setTimeout(resolve,35));
});

test('the new embed keeps existing upload and preview controls with the prior Wix controller',async t=>{
 const {d,sent,receive}=setup(t);
 d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const privateImage=assetFixture('a','Staff image','Brand','','PRIVATE');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[privateImage]});await tick();
 assert.equal(d.querySelector('[data-sk-media-upload="library"]').disabled,false);
 assert(!d.querySelector('[data-sk-media-edit]'));
 d.querySelector('[data-sk-media-preview="a"]').click();
 receive('VOY_MEDIA_REFRESH_URL_RESULT',{assetId:'wrong',url:'https://example.test/other-file'});
 assert(!d.querySelector('.sk-media-open-file'));
 receive('VOY_MEDIA_REFRESH_URL_RESULT',{assetId:'a',url:'https://example.test/staff-file'});
 await tick();
 assert.equal(d.querySelector('.sk-media-open-file').href,'https://example.test/staff-file');
});

test('file uploads use the chosen folder and finalize only the correlated Storage upload',async t=>{
 const {w,d,sent,receive}=setup(t);
 const uploads=[];
 Object.defineProperty(w.crypto,'subtle',{value:{digest:async()=>new Uint8Array(32).buffer}});
 w.fetch=async(url,options)=>{uploads.push({url,options});return {ok:true};};
 d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const existing=assetFixture('a','Public image','Brand');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[existing],organization:libraryOrganization});await tick();
 const folder=d.querySelector('[data-sk-media-folder]');folder.value=JSON.stringify(['SKANDI','Brand']);
 folder.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-sk-media-upload="library"]').click();
 const form=d.querySelector('#skMediaDetails form');
 Object.defineProperty(form.elements.files,'files',{value:[{name:'Brief.pdf',size:32,type:'application/pdf',arrayBuffer:async()=>new ArrayBuffer(32)}]});
 form.elements.visibility.value='PRIVATE';
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();
 const prepare=sent.find(x=>x.type==='VOY_MEDIA_UPLOAD_CREATE').payload;
 assert.equal(prepare.libraryFolder,'Brand');assert.equal(prepare.visibility,'PRIVATE');assert.equal(prepare.file.type,'application/pdf');
 receive('VOY_MEDIA_UPLOAD_READY',{clientRequestId:'unrelated-upload',requestId:'wrong',upload:{signedUrl:'https://example.test/ignored'}});
 await tick();assert.deepEqual(uploads,[]);
 receive('VOY_MEDIA_UPLOAD_READY',{clientRequestId:prepare.clientRequestId,requestId:'storage-session',upload:{signedUrl:'https://example.test/upload',contentType:'application/pdf'}});
 await tick();assert.equal(uploads.length,1);assert.equal(uploads[0].options.method,'PUT');
 const finish=sent.find(x=>x.type==='VOY_MEDIA_UPLOAD_FINALIZE').payload;
 assert.equal(finish.requestId,'storage-session');
 receive('VOY_MEDIA_UPLOAD_COMPLETE',{clientRequestId:finish.clientRequestId,asset:{...assetFixture('b','Brief.pdf','Brand','','PRIVATE'),assetType:'DOCUMENT'}});
 await tick();assert.equal(d.getElementById('skMediaDetails').open,false);
 assert.match(d.querySelector('[data-sk-media-status]').textContent,/1 uploaded/);
 assert.match(d.querySelector('[data-sk-media-assets]').textContent,/Brief\.pdf/);
});

test('Wix controller connects Email Studio to the existing authorized workspace',async()=>{
 const source=await readFile(new URL('../src/pages/Media Control.chm91.js',import.meta.url),'utf8');
 const code=source.replace(/^import\s+[^;]+;\n/gm,'');
 const sent=[],calls=[];
 let receive;
 const $w=Object.assign(()=>({postMessage:message=>sent.push(message),onMessage:handler=>{receive=handler;}}),{onReady:fn=>fn()});
 vm.runInNewContext(code,{
  $w,console,SITE_MAP:{},EDITORIAL_PAGE_CATALOG:[],WEBSITE_STYLE_PROPERTIES:[],
  wixLocation:{path:['riaintra','success-factors','media-control']},
  getStaffPortalSession:async()=>({loggedIn:true,authorized:true}),getVoyAdminBootstrap:async()=>({}),getNewsroomAdminBootstrap:async()=>({}),
  getAutomationWorkspace:async()=>({ok:true,templates:[]}),deleteAutomationTemplate:async()=>({ok:true}),
  saveAutomationTemplate:async template=>({ok:true,template}),
  createAutomationDraft:async input=>{calls.push(input);return {ok:false,reason:'Administrator confirmation required.'};},
  syncAutomationDesignedEmail:async input=>{calls.push(input);return {ok:true,dryRun:input.dryRun};}
 });
 const email=async(type,payload={})=>{
  const requestId=type.toLowerCase();
  await receive({data:{source:'SKANDI_MEDIA_EMAIL_STUDIO',type,requestId,payload}});
  return sent.find(message=>message.requestId===requestId);
 };
 assert.equal((await email('EMAIL_STUDIO_READY')).type,'EMAIL_STUDIO_DATA');
 assert.equal((await email('EMAIL_STUDIO_SAVE',{template:{title:'Confirmation'}})).payload.result.template.title,'Confirmation');
 await email('EMAIL_STUDIO_DRY_RUN',{dryRun:false});assert.equal(calls.at(-1).dryRun,true);
 const draft=await email('EMAIL_STUDIO_CREATE_DRAFT',{entityId:'test'});assert.equal(calls.at(-1).confirm,undefined);
 assert.equal(draft.payload.result.ok,false);
 const unsupported=await email('EMAIL_STUDIO_SEND_TEST');assert.equal(unsupported.type,'EMAIL_STUDIO_ERROR');
 assert.equal(unsupported.requestId,'email_studio_send_test');
});

test('connection tests use the approved bridge and show actual success or failure',async t=>{
 const {d,sent,receive}=setup(t);d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="api"]').click();await new Promise(resolve=>setTimeout(resolve,40));
 assert(d.querySelector('[data-mi-test="research"]'));const unverified=d.querySelector('[data-mi-card="travelbriefing"]');assert.match(unverified.textContent,/Not connected/);assert(!unverified.querySelector('[data-mi-test]'));
 const testButton=d.querySelector('[data-mi-test="wikimedia"]');assert(testButton);assert.equal(testButton.closest('.mi-card').querySelector('[data-mi-state]').textContent,'Not tested');testButton.click();
 const request=sent.filter(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='TEST_MEDIA_CONNECTOR').at(-1);assert.equal(request.payload.input.provider,'wikimedia');receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{ok:true,count:3}});await tick();assert.match(testButton.closest('.mi-card').querySelector('[data-mi-state]').textContent,/Responded · 3 results/);
 testButton.click();const failed=sent.filter(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='TEST_MEDIA_CONNECTOR').at(-1);receive('MEDIA_CONTROL_ERROR',{requestId:failed.payload.requestId,message:'Service is unavailable.'});await tick();assert.equal(testButton.nextElementSibling.textContent,'Service is unavailable.');assert.equal(testButton.closest('.mi-card').querySelector('[data-mi-state]').textContent,'Could not verify');
});

test('writing suggestions require an explicit apply action and retain the current draft',async t=>{
 const {w,d,sent,receive}=setup(t);receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'i',title:'Issue'}],pages:[{issueId:'i',pageId:'p',title:'Stockholm',body:'Original copy',template:'feature'}],articles:[],assets:[]});d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="builder"]').click();
 const body=d.getElementById('pageBody');assert.equal(body.value,'Original copy');d.querySelector('[data-media-writing="pageBody"]').click();const generate=d.querySelector('[data-mi-generate]');assert(generate);generate.click();const request=sent.filter(x=>x.type==='MEDIA_CONTROL_WEBSITE_ACTION'&&x.payload.action==='CREATE_EDITORIAL_SUGGESTION').at(-1);assert.equal(request.payload.input.text,'Original copy');receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{suggestion:'A better draft'}});await tick();assert.equal(body.value,'Original copy');assert.equal(d.querySelector('[data-mi-suggestion]').value,'A better draft');d.querySelector('[data-mi-apply]').click();assert.equal(body.value,'A better draft');
});

test('VOY print output uses real page content without the preview examples',t=>{
 const {w,d,receive}=setup(t);receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'i',title:'Issue'}],pages:[{issueId:'i',pageId:'p',pageNo:1,title:'My issue page',deck:'Actual deck',body:'Actual body',template:'offers',blocks:[]}],articles:[],assets:[]});d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="builder"]').click();let printed=false;w.print=()=>{printed=true};d.querySelector('[data-action="print-page"]').click();assert(printed);const output=d.getElementById('voy-print-root');assert.match(output.textContent,/My issue page/);assert.doesNotMatch(output.textContent,/Athens city break|Santorini escape|Start writing the article/);w.dispatchEvent(new w.Event('afterprint'));assert.equal(d.getElementById('voy-print-root'),null);
});

test('Canva browsing paginates and reports configuration failures by its button',async t=>{
 const {d,sent,receive}=setup(t);d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="api"]').click();await new Promise(resolve=>setTimeout(resolve,40));
 const browse=d.querySelector('[data-mi-canva]');browse.click();let request=sent.filter(x=>x.payload?.action==='LIST_CANVA_TEMPLATES').at(-1);receive('MEDIA_CONTROL_ERROR',{requestId:request.payload.requestId,message:'Canva is not connected.'});await tick();assert.equal(browse.nextElementSibling.textContent,'Canva is not connected.');
 browse.click();request=sent.filter(x=>x.payload?.action==='LIST_CANVA_TEMPLATES').at(-1);receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{templates:[{id:'a',title:'Campaign',createUrl:'https://www.canva.com/design/a/remix'}],continuation:'next-token'}});await tick();assert.match(d.querySelector('[data-mi-canva-results]').textContent,/Campaign/);d.querySelector('[data-mi-canva-more]').click();request=sent.filter(x=>x.payload?.action==='LIST_CANVA_TEMPLATES').at(-1);assert.equal(request.payload.input.continuation,'next-token');receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{templates:[{id:'b',title:'Newsletter',createUrl:''}],continuation:''}});await tick();assert.match(d.querySelector('[data-mi-canva-results]').textContent,/Newsletter/);assert.equal(d.querySelector('[data-mi-canva-more]'),null);
});

test('destination research renders cited links and does not overwrite inventory',async t=>{
 const {d,sent,receive}=setup(t);d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="research"]').click();await new Promise(resolve=>setTimeout(resolve,40));d.querySelector('[data-mi-destination]').value='Stockholm';d.querySelector('[data-mi-research]').click();const request=sent.filter(x=>x.payload?.action==='RESEARCH_DESTINATION').at(-1);assert.equal(request.payload.input.destination,'Stockholm');receive('MEDIA_CONTROL_WEBSITE_RESULT',{requestId:request.payload.requestId,result:{destination:'Stockholm',sources:[{title:'Stockholm',summary:'Source description',url:'https://en.wikipedia.org/wiki/Stockholm'}]}});await tick();const link=d.querySelector('[data-mi-research-results] a');assert.equal(link.getAttribute('href'),'https://en.wikipedia.org/wiki/Stockholm');assert(!sent.some(x=>/INVENTORY|SAVE/.test(x.type)&&x.type!=='MEDIA_CONTROL_WEBSITE_ACTION'));await new Promise(resolve=>setTimeout(resolve,60));
});

test('news editor requires channel-aware backend and separates staff and public publication',t=>{
 const {d,sent,receive}=setup(t);
 d.querySelector('[data-module="newsroom"]').click();
 assert.equal(d.querySelector('[data-action="new-company-news"]').disabled,true);
 receive('NEWSROOM_ADMIN_DATA',{publicationChannels:true,posts:[
  {postId:'PUBLIC-1',title:'Press release',publicationChannel:'PUBLIC',status:'PUBLISHED'},
  {postId:'LEGACY-1',title:'Misplaced announcement',publicationChannel:'PUBLIC',legacyInternal:true,status:'PUBLISHED'},
  {postId:'INTERNAL:00000000-0000-4000-8000-000000000001',title:'Staff announcement',publicationChannel:'INTERNAL',status:'PUBLISHED'}
 ]});
 assert.equal(d.querySelector('[data-publish-news-post="LEGACY-1"]').disabled,true);
 d.querySelector('[data-action="new-company-news"]').click();
 assert.match(d.querySelector('#panel-pressreleases').textContent,/RIAINTRA Home · employees only/);
 d.getElementById('newsPostTitle').value='Staff update';
 d.querySelector('[data-action="save-news-post"]').click();
 const save=sent.find(x=>x.type==='NEWSROOM_SAVE_POST');
 assert.equal(save.payload.item.publicationChannel,'INTERNAL');
 assert.equal(save.payload.item.contentType,'Company news');assert.equal(save.payload.item.postId,'');
 receive('NEWSROOM_ADMIN_SAVED',{requestId:save.payload.requestId,post:{postId:'INTERNAL:00000000-0000-4000-8000-000000000005',publicationChannel:'INTERNAL',title:'Staff update',status:'DRAFT'}});
 d.querySelector('[data-action="new-news-post"]').click();
 assert.equal(d.getElementById('newsPostType').disabled,false);
 assert.equal([...d.getElementById('newsPostType').options].some(o=>o.value==='Company news'),false);
 d.getElementById('newsPostTitle').value='Public update';
 d.querySelector('[data-action="save-news-post"]').click();
 assert.equal(sent.filter(x=>x.type==='NEWSROOM_SAVE_POST').at(-1).payload.item.publicationChannel,'PUBLIC');
});

test('file explorer quick rename does not rewrite metadata or storage identity',async t=>{
 const {w,d,sent,receive}=setup(t);d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const a=assetFixture('a','Original.png','Brand');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[a],organization:libraryOrganization});await tick();
 d.querySelector('[data-sk-explorer-rename="a"]').click();
 const form=d.querySelector('#skMediaDetails form');form.elements.displayName.value='New.png';
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const req=sent.find(x=>x.type==='MEDIA_CONTROL_ORGANIZE').payload;
 assert.equal(req.assets[0].displayName,'New.png');assert.equal(req.assets[0].expectedUpdatedAt,a.updatedAt);assert.equal(req.assets[0].metadata,undefined);assert.equal(req.location,undefined);
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:req.requestId,assets:[{...a,displayName:'New.png'}],failures:[]});await tick();
 assert.match(d.querySelector('[data-sk-media-assets]').textContent,/New\.png/);
});
test('folder move previews a subtree and keeps descendants in their original relative folders',async t=>{
 const {w,d,sent,receive}=setup(t);d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const a=assetFixture('a','Logo.png','Brand'),b=assetFixture('b','Icon.png','Brand','Icons');
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[a,b],organization:libraryOrganization});await tick();
 const folder=d.querySelector('[data-sk-media-folder]');folder.value=JSON.stringify(['SKANDI','Brand']);folder.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-sk-explorer-rename-folder]').click();
 const form=d.querySelector('#skMediaDetails form');form.elements.path.value='Brand Assets';
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 let req=sent.filter(x=>x.type==='MEDIA_CONTROL_ORGANIZE').at(-1).payload;
 assert.equal(req.location.libraryFolder,'Brand Assets');assert.equal(req.location.librarySubfolder,'');assert.equal(req.assets[0].assetId,'a');
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:req.requestId,assets:[{...a,libraryFolder:'Brand Assets'}],failures:[]});await tick();
 req=sent.filter(x=>x.type==='MEDIA_CONTROL_ORGANIZE').at(-1).payload;
 assert.equal(req.location.librarySubfolder,'Icons');assert.equal(req.assets[0].assetId,'b');
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:req.requestId,assets:[{...b,libraryFolder:'Brand Assets'}],failures:[]});await tick();
 const refresh=sent.filter(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').at(-1).payload;
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:refresh.requestId,assets:[{...a,libraryFolder:'Brand Assets'},{...b,libraryFolder:'Brand Assets'}],organization:libraryOrganization});await tick();
 assert.match(d.querySelector('[data-sk-explorer-nav]').textContent,/Brand Assets/);
});
test('bulk rename previews before sending any writes and preserves extensions',async t=>{
 const {w,d,sent,receive}=setup(t);d.querySelector('[data-module="assets"]').click();
 const list=sent.find(x=>x.type==='VOY_MEDIA_LIBRARY_REQUEST').payload;
 const a={...assetFixture('a','Photo.png','Brand'),extension:'png'},b={...assetFixture('b','Icon.png','Brand'),extension:'png'};
 receive('VOY_MEDIA_LIBRARY_RESULT',{requestId:list.requestId,assets:[a,b],organization:libraryOrganization});await tick();
 d.querySelector('[data-sk-media-select-page]').click();d.querySelector('[data-sk-explorer-bulk-rename]').click();
 const form=d.querySelector('#skMediaDetails form');form.elements.suffix.value=' - Approved';
 form.querySelector('[data-sk-rename-review]').click();assert.match(form.querySelector('[data-sk-rename-preview]').textContent,/Photo - Approved\.png/);assert(!sent.some(x=>x.type==='MEDIA_CONTROL_ORGANIZE'));
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const req=sent.find(x=>x.type==='MEDIA_CONTROL_ORGANIZE').payload;assert.deepEqual(Array.from(req.assets,x=>x.displayName).sort(),['Icon - Approved.png','Photo - Approved.png']);
 receive('MEDIA_CONTROL_ORGANIZED',{requestId:req.requestId,assets:[{...a,displayName:'Photo - Approved.png'},{...b,displayName:'Icon - Approved.png'}],failures:[]});await tick();
 assert.match(d.querySelector('[data-sk-media-status]').textContent,/2 renamed/);
});

test('File Control requires the approved parent and clears private records when access ends',async t=>{
 const {w,d,sent,receive}=setup(t);
 const module=()=>d.querySelector('[data-module="filecontrol"]');
 const post=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,origin:'https://www.skanditravels.com',data:{source:'SKANDI_WIX_PARENT',type,payload}}));
 assert(!module());
 receive("FILE_CONTROL_ACCESS",{enabled:true});assert(!module());
 post("FILE_CONTROL_ACCESS",{enabled:true});module().click();
 const req=sent.find(m=>m.source==="SKANDI_FILE_CONTROL"&&m.payload.action==="LIST");
 assert(req);assert.equal(req.type,"FILE_CONTROL_ACTION");
 const result={ok:true,items:[{id:"restricted",state:"RESTRICTED",display_name:'<img id="fc-test">',bytes:1024,created_at:"2026-01-01"}],roots:[]};
 receive("FILE_CONTROL_RESULT",{requestId:req.payload.requestId,result});await tick();
 assert(!d.querySelector('[data-fc="item"]'));
 post("FILE_CONTROL_RESULT",{requestId:req.payload.requestId,result});await tick();
 assert(!d.getElementById("fc-test"));
 d.querySelector('[data-fc="item"]').click();await tick();
 const panel=d.getElementById("panel-filecontrol");
 assert.match(panel.textContent,/Restricted/);
 assert(!panel.querySelector('[data-fc="DOWNLOAD"],#fc-review,#fc-handoff'));
 assert(!JSON.stringify(w.localStorage).includes("fc-test"));
 post("FILE_CONTROL_ACCESS",{enabled:false});assert(!module());assert.equal(panel.textContent,"");
});

test('Media Control Wix bridge isolates File Control messages and preserves request IDs',async()=>{
 const page=await readFile(new URL('../src/pages/Media Control.chm91.js',import.meta.url),'utf8');
 const sent=[],calls=[];let receive;
 const $w=Object.assign(id=>{assert.equal(id,"#mediaControlEmbed");return {postMessage:m=>sent.push(m),onMessage:h=>{receive=h;}};},{onReady:f=>f()});
 vm.runInNewContext(page.replace(/^import\s+[^;]+;\n/gm,''),{
  $w,console,SITE_MAP:{},EDITORIAL_PAGE_CATALOG:[],WEBSITE_STYLE_PROPERTIES:[],
  wixLocation:{path:["riaintra","success-factors","media-control"]},
  getStaffPortalSession:async()=>({loggedIn:true,authorized:true,permissionPreset:"all"}),getVoyAdminBootstrap:async()=>({}),getNewsroomAdminBootstrap:async()=>({}),
  deleteAutomationTemplate:async()=>({}),createAutomationDraft:async()=>({}),
  handleFileControlAction:async input=>{calls.push(input);return {ok:true,items:[]};}
 });
 await tick();assert(sent.some(s=>s.type==="FILE_CONTROL_ACCESS"&&s.payload.enabled));
 const send=(source,requestId)=>receive({data:{source,type:"FILE_CONTROL_ACTION",payload:{requestId,action:"LIST",input:{}}}});
 await send("SKANDI_MEDIA_CONTROL",1);await send("",1);await send("SKANDI_FILE_CONTROL","bad");assert.equal(calls.length,0);
 await send("SKANDI_FILE_CONTROL",17);assert.equal(calls.length,1);
 assert.equal(sent.at(-1).type,"FILE_CONTROL_RESULT");assert.equal(sent.at(-1).payload.requestId,17);
});
