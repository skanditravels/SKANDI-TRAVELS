import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {inventory} from '../scripts/lib/inventory.mjs';
import {compilePage} from '../scripts/lib/compile.mjs';

const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole,ResourceLoader}=require('jsdom');
// Provide only a deterministic, inert video-frame document. No synthetic test
// depends on a remote resource or on an uncompleted iframe navigation.
class FixtureResources extends ResourceLoader {
  fetch(url,options){
    if(options?.element?.localName==='iframe'&&url==='https://example.test/synthetic-video')return Promise.resolve(Buffer.from('<!doctype html><title>Video fixture</title>'));
    return null;
  }
}
// Keep the native Node failure path intact, but retain the underlying stack
// if an asynchronous browser-fixture error reaches the test runner.
process.on('uncaughtExceptionMonitor', error=>console.error('VOY fixture uncaught exception:',error.stack||error));
const root=fileURLToPath(new URL('..',import.meta.url));
const compiled=(async()=>{
  const row=(await inventory(root)).rows.find(item=>item.key==='voy');
  assert.ok(row,'VOY must remain in the canonical route inventory');
  return compilePage(root,row);
})();
const delay=()=>new Promise(resolve=>setImmediate(resolve));
async function until(predicate,message){
  for(let index=0;index<100;index++){
    if(predicate())return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.ok(predicate(),message);
}
function fixture(){
  return {
    issues:[
      {issueId:'A',slug:'issue-a',title:'Synthetic featured issue',featured:true},
      {issueId:'B',slug:'issue-b',title:'Synthetic second issue'},
      {issueId:'empty',title:'Synthetic empty issue'}
    ],
    pages:[
      ...Array.from({length:4},(_,index)=>({issueId:'A',pageId:`a-${index}`,pageNo:index+1,template:index===0?'cover':index===1?'contents':'feature',title:`Authored page A${index+1}`,body:`Complete body A${index+1}.`,blocks:[{title:`Block A${index+1}`,subtitle:`Subtitle A${index+1}`,body:`Separate block body A${index+1}.`,...(index===1?{targetPage:4}:{})}],ctaLabel:'Explore authored journey',ctaPath:'/destinations'})),
      ...Array.from({length:2},(_,index)=>({issueId:'B',pageId:`b-${index}`,pageNo:index+1,template:'feature',title:`Authored page B${index+1}`,body:`Complete body B${index+1}.`}))
    ],
    interactions:[],categories:[],banners:[],travelCards:[]
  };
}
async function mount(t,{flip=true,paired=false,reducedMotion=false,pdf,orientation='landscape'}={}){
  const sent=[],errors=[],observers=new Set(),lifecycle={created:0,destroyed:0},log=new VirtualConsole();
  log.on('jsdomError',error=>{if(error.type!=='css parsing')errors.push(error.message);});
  const dom=new JSDOM(await compiled,{
    url:'https://embed.example/voy',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:log,resources:new FixtureResources(),
    beforeParse(window){
      // Run native observers unchanged throughout the assertions. Track their
      // handles so teardown can dispose them before JSDOM empties the body.
      const NativeMutationObserver=window.MutationObserver;
      window.MutationObserver=class extends NativeMutationObserver{
        constructor(callback){super(callback);observers.add(this);}
      };
      window.postMessage=message=>sent.push(message);
      window.scrollTo=()=>{};
      window.HTMLElement.prototype.scrollIntoView=()=>{};
      window.matchMedia=query=>({matches:reducedMotion&&query.includes('prefers-reduced-motion'),addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
      window.TextEncoder=TextEncoder;window.TextDecoder=TextDecoder;
      if(pdf)window.pdfjsLib=pdf;
      if(flip)window.St={PageFlip:class {
        constructor(container,options){
          assert.ok(container.isConnected,'A new reader must use an attached mount');
          this.container=container;this.options=options;this.current=0;this.events=new Map();lifecycle.created++;
        }
        loadFromHTML(pages){this.pages=Array.from(pages);this.current=this.options.startPage||0;}
        on(type,callback){this.events.set(type,callback);return this;}
        off(type){this.events.delete(type);}
        destroy(){lifecycle.destroyed++;this.container.remove();}
        update(){}
        getCurrentPageIndex(){return this.current;}
        getPageCount(){return this.pages.length;}
        getOrientation(){return orientation;}
        getSettings(){return this.options;}
        turnToPage(index){
          assert.ok(Number.isInteger(index)&&index>=0&&index<this.pages.length,'Only an existing integer page may reach PageFlip');
          this.current=paired&&index>0&&index%2===0?index-1:index;this.events.get('flip')?.({data:this.current});
        }
        flipNext(){this.turnToPage(Math.min(this.current+(paired&&this.current>0?2:1),this.pages.length-1));}
        flipPrev(){this.turnToPage(Math.max(0,this.current-(paired?2:1)));}
      }};
    }
  });
  const window=dom.window,document=window.document;
  t.after(async()=>{
    // JSDOM 26.1 window.close() clears the document body and recursively
    // closes child windows, but does not dispatch the browser's pagehide or
    // disconnect DOM observers. Dispose the compiled-page lifecycle before
    // that operation; otherwise body removal queues callbacks in a dead realm.
    await until(()=>document.readyState==='complete','Fixture document must finish loading');
    await new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(resolve)));
    window.dispatchEvent(new window.Event('pagehide'));
    observers.forEach(observer=>observer.disconnect());
    window.stop();
    // Detach frames while the parent document is still alive. This avoids
    // JSDOM's recursive child close followed by a second close on detachment.
    for(const frame of document.querySelectorAll('iframe,frame'))frame.remove();
    await delay();
    window.close();
  });
  await until(()=>document.readyState==='complete','Fixture document must finish loading');
  const receive=(type,payload,source=window)=>window.dispatchEvent(new window.MessageEvent('message',{source,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  const boot=async(payload=fixture())=>{receive('VOY_BOOTSTRAP_RESULT',payload);await until(()=>document.getElementById('issueSelect').options.length>0,'Issue options should be available');await delay();};
  const select=async value=>{const input=document.getElementById('issueSelect');input.value=value;input.dispatchEvent(new window.Event('change',{bubbles:true}));await delay();};
  const go=async page=>{receive('VOY_GO_TO_PAGE',{page});await delay();};
  return {window,document,dom,sent,errors,lifecycle,receive,boot,select,go};
}

test('VOY accepts its parent bootstrap, defaults to the featured issue, and survives repeated issue changes',async t=>{
  const app=await mount(t);
  app.receive('VOY_BOOTSTRAP_RESULT',fixture(),null);
  await delay();
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,0,'An unrelated sender cannot populate the reader');
  await app.boot();
  assert.equal(app.document.getElementById('issueTitle').textContent,'Synthetic featured issue','An empty requested slug must not match an issue without a slug');
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,4);
  await app.select('B');
  assert.equal(app.document.getElementById('issueTitle').textContent,'Synthetic second issue');
  assert.equal(app.document.querySelectorAll('#flipBook').length,1);
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,2);
  await app.select('A');
  assert.equal(app.document.querySelectorAll('#flipBook').length,1);
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,4);
  assert.ok(app.lifecycle.created>=3);
  assert.ok(app.lifecycle.destroyed>=2,'The test exercises the real library contract that destroy removes its mount');
  assert.deepEqual(app.errors,[]);
});

test('VOY without PageFlip displays the selected page and clamps jumps to available pages',async t=>{
  const app=await mount(t,{flip:false});await app.boot();
  await app.go(2);
  const visiblePages=()=>Array.from(app.document.querySelectorAll('#flipBook .page')).filter(element=>!element.hidden&&app.window.getComputedStyle(element).display!=='none');
  assert.equal(visiblePages().length,1);
  assert.equal(visiblePages()[0].dataset.pageNumber,'2');
  assert.match(app.document.getElementById('pageInfo').textContent,/2\s*\/\s*4/);
  await app.go(999);
  assert.equal(visiblePages()[0].dataset.pageNumber,'4');
  assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  app.document.getElementById('nextBtn').click();await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  await app.go(-20);
  assert.equal(visiblePages()[0].dataset.pageNumber,'1');
  assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  assert.deepEqual(app.errors,[]);
});

test('VOY article mode retains body and blocks, follows page navigation, and uses the existing navigation message',async t=>{
  const app=await mount(t);await app.boot();
  app.document.getElementById('readingModeBtn').click();await delay();
  const article=()=>app.document.getElementById('articleContent');
  assert.equal(app.document.getElementById('articlePanel').hidden,false);
  assert.match(article().textContent,/Complete body A1\./);
  assert.match(article().textContent,/Subtitle A1/);
  assert.match(article().textContent,/Separate block body A1\./);
  const cta=Array.from(article().querySelectorAll('button')).find(button=>button.textContent==='Explore authored journey');
  assert.ok(cta);cta.click();
  assert.ok(app.sent.some(message=>message.type==='VOY_NAVIGATE'&&message.path==='/destinations'));
  await app.go(2);
  assert.match(article().textContent,/Complete body A2\./);
  const contentsLink=article().querySelector('[data-structured-page="4"]');
  assert.ok(contentsLink);contentsLink.click();await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  assert.match(article().textContent,/Complete body A4\./);
  app.document.getElementById('readingModeBtn').click();await delay();
  assert.equal(app.document.getElementById('articlePanel').hidden,true);
  assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  assert.deepEqual(app.errors,[]);
});

test('VOY interaction refresh preserves the reader position and does not scale percentage coordinates twice',async t=>{
  const app=await mount(t);await app.boot();await app.go(3);
  app.receive('VOY_INTERACTIONS_UPDATE',{interactions:[{id:'new-note',issueId:'A',page:3,type:'popup',label:'Updated note',x:'1%',y:'0.5%',width:'20%',height:'6%',body:'Authored note body.'}]});
  await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/3(?:–4)?\s*\/\s*4/);
  const hotspot=Array.from(app.document.querySelectorAll('.mag-hotspot')).find(button=>button.textContent==='Updated note');
  assert.ok(hotspot);
  assert.equal(hotspot.style.left,'1%');
  assert.equal(hotspot.style.top,'0.5%');
  assert.deepEqual(app.errors,[]);
});

test('VOY keeps a requested right-hand spread page when opening its full article',async t=>{
  const app=await mount(t,{paired:true});await app.boot();await app.go(3);
  assert.match(app.document.getElementById('pageInfo').textContent,/2–3\s*\/\s*4/);
  app.document.getElementById('readingModeBtn').click();await delay();
  assert.match(app.document.getElementById('articleContent').textContent,/Complete body A3\./);
  assert.match(app.document.getElementById('pageInfo').textContent,/3\s*\/\s*4/);
  app.document.getElementById('readingModeBtn').click();await delay();
  app.document.getElementById('readingModeBtn').click();await delay();
  assert.match(app.document.getElementById('articleContent').textContent,/Complete body A3\./);
  assert.deepEqual(app.errors,[]);
});

test('VOY reduced-motion navigation advances complete spreads without getting stuck',async t=>{
  const app=await mount(t,{paired:true,reducedMotion:true});await app.boot();
  app.document.getElementById('nextBtn').click();await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/2–3\s*\/\s*4/);
  app.document.getElementById('nextBtn').click();await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  assert.equal(app.document.getElementById('nextBtn').disabled,true);
  app.document.getElementById('prevBtn').click();await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/2–3\s*\/\s*4/);
  assert.deepEqual(app.errors,[]);
});

test('VOY keyboard shortcuts leave focused buttons and an open modal in control',async t=>{
  const app=await mount(t);
  const payload=fixture();payload.interactions=[{id:'note',issueId:'A',page:1,type:'popup',label:'Read note',body:'Synthetic dialog content.',x:'20%',y:'20%',width:'20%',height:'8%'}];
  await app.boot(payload);
  const button=app.document.getElementById('readingModeBtn');button.focus();
  const space=new app.window.KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true});button.dispatchEvent(space);
  assert.equal(space.defaultPrevented,false,'The native button Space action must not be consumed by global page navigation');
  assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  const hotspot=app.document.querySelector('.mag-hotspot');assert.ok(hotspot);hotspot.focus();hotspot.click();
  assert.ok(app.document.getElementById('readerModal').classList.contains('show'));
  app.document.getElementById('readerModalClose').dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
  assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  app.document.getElementById('readerModalClose').dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  assert.equal(app.document.getElementById('readerModal').classList.contains('show'),false);
  assert.equal(app.document.activeElement,hotspot,'Closing the dialog should restore the activating control');
  app.receive('VOY_INTERACTIONS_UPDATE',{interactions:[{id:'video',issueId:'A',page:1,type:'video',label:'Play fixture video',url:'https://example.test/synthetic-video',x:'20%',y:'20%',width:'20%',height:'8%'}]});await delay();
  app.document.querySelector('.mag-hotspot').click();
  const frame=app.document.querySelector('#readerModal iframe');assert.ok(frame);
  await until(()=>frame.contentDocument?.readyState==='complete'&&frame.contentDocument?.title==='Video fixture','Synthetic video frame must complete its fixture navigation');
  const close=app.document.getElementById('readerModalClose');close.focus();
  close.dispatchEvent(new app.window.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));
  assert.equal(app.document.activeElement,frame,'The focus loop must include embedded video controls');
  close.click();
  assert.deepEqual(app.errors,[]);
});

test('VOY missing-content and empty bootstrap states clear the previous issue and recover',async t=>{
  const app=await mount(t);await app.boot();await app.select('empty');
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,0,'The previous issue must not remain under the new title');
  assert.equal(app.document.getElementById('articleContent').textContent.trim(),'');
  assert.match(app.document.getElementById('status').textContent,/not|no|unavailable|published|content|PDF/i);
  await app.select('B');assert.equal(app.document.querySelectorAll('#flipBook .page').length,2);
  app.document.getElementById('query').value='Complete body';app.document.getElementById('searchBtn').click();
  assert.match(app.document.getElementById('searchResults').textContent,/Complete body B1/);
  app.receive('VOY_BOOTSTRAP_RESULT',{issues:[],pages:[],interactions:[],banners:[],travelCards:[]});await delay();
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,0);
  assert.equal(app.document.getElementById('articleContent').textContent.trim(),'');
  assert.doesNotMatch(app.document.getElementById('activeIssueTitle').textContent,/Synthetic/,'The Reading now sidebar must not advertise the old issue');
  assert.doesNotMatch(app.document.getElementById('searchResults').textContent,/Complete body B1/,'Search hits from the previous issue must be cleared');
  assert.doesNotMatch(app.document.getElementById('indexInfo').textContent,/2 pages available/);
  assert.equal(app.document.getElementById('readingModeBtn').getAttribute('aria-pressed'),'false');
  assert.deepEqual(app.errors,[]);
});

test('VOY ignores a stale PDF load after the reader changes to another issue',async t=>{
  let resolvePdf,destroyed=0,oldDocumentReads=0;
  const pending=new Promise(resolve=>{resolvePdf=resolve;});
  const pdf={GlobalWorkerOptions:{},getDocument:()=>({promise:pending,destroy(){destroyed++;}})};
  const app=await mount(t,{pdf});const payload=fixture();
  payload.issues.push({issueId:'slow',slug:'slow',title:'Slow synthetic PDF',pdfUrl:'https://example.test/slow.pdf'});
  await app.boot(payload);await app.select('slow');await app.select('B');
  resolvePdf({numPages:2,destroy(){},getPage(){oldDocumentReads++;throw new Error('Stale PDF must not render');}});
  await delay();await delay();
  assert.equal(app.document.getElementById('issueTitle').textContent,'Synthetic second issue');
  assert.equal(app.document.querySelectorAll('#flipBook .page').length,2);
  assert.match(app.document.getElementById('flipBook').textContent,/Complete body B1/);
  assert.equal(oldDocumentReads,0);
  assert.ok(destroyed>=1,'Changing issues cancels the old PDF loading task');
  assert.deepEqual(app.errors,[]);
});

test('VOY shares only a trusted public issue URL and reports success after the share completes',async t=>{
  const app=await mount(t,{paired:true}),shared=[];const payload=fixture();
  payload.issues[0].publicUrl='/voy-magazine?issue=A';
  Object.defineProperty(app.window.navigator,'share',{configurable:true,value:async value=>{shared.push(value);}});
  await app.boot(payload);await app.go(3);
  app.document.getElementById('shareBtn').click();await delay();
  assert.equal(shared.length,0,'An unresolved relative URL must not become an iframe link');
  assert.equal(app.sent.filter(message=>message.type==='VOY_SHARE_ISSUE').length,0);
  app.receive('SKANDI_MASTER_CONFIG',{baseUrl:'https://www.skanditravels.com',settings:{language:'EN'}});
  app.document.getElementById('shareBtn').click();await delay();
  assert.equal(shared.length,1);
  const url=new URL(shared[0].url);
  assert.equal(url.origin,'https://www.skanditravels.com');
  assert.equal(url.pathname,'/voy-magazine');
  assert.equal(url.searchParams.get('issue'),'A');assert.equal(url.searchParams.get('page'),'3');
  assert.equal(app.sent.filter(message=>message.type==='VOY_SHARE_ISSUE').length,1);
  Object.defineProperty(app.window.navigator,'share',{configurable:true,value:async()=>{throw new Error('Synthetic sharing failure');}});
  app.document.getElementById('shareBtn').click();await delay();
  assert.equal(app.sent.filter(message=>message.type==='VOY_SHARE_ISSUE').length,1,'A failed share must not emit a success event');
  assert.match(app.document.getElementById('status').textContent,/could not be shared/i);
  assert.deepEqual(app.errors,[]);
});

test('VOY prevents duplicate save requests and distinguishes saved:false from a completed save',async t=>{
  const app=await mount(t);await app.boot();
  const button=app.document.getElementById('saveIssueBtn');button.click();button.click();
  assert.equal(app.sent.filter(message=>message.type==='VOY_SAVE_ISSUE').length,1);
  app.receive('VOY_ISSUE_SAVED',{ok:true,saved:false,reason:'CUSTOMER_PROFILE_NOT_LINKED',issueId:'A'});await delay();
  assert.equal(button.disabled,false);
  assert.match(app.document.getElementById('status').textContent,/not saved/i);
  assert.equal(app.document.getElementById('status').classList.contains('ok'),false);
  button.click();assert.equal(app.sent.filter(message=>message.type==='VOY_SAVE_ISSUE').length,2);
  app.receive('VOY_ISSUE_SAVED',{ok:true,saved:true,issueId:'A'});await delay();
  assert.match(app.document.getElementById('status').textContent,/Issue saved/i);
  assert.ok(app.document.getElementById('status').classList.contains('ok'));
  assert.deepEqual(app.errors,[]);
});

test('VOY identifies a pending save result for the original issue after the reader switches issues',async t=>{
  const app=await mount(t);await app.boot();
  const button=app.document.getElementById('saveIssueBtn');button.click();
  const request=app.sent.find(message=>message.type==='VOY_SAVE_ISSUE');assert.ok(request.requestId);
  await app.select('B');
  app.receive('VOY_ISSUE_SAVED',{saved:true,issueId:'B',requestId:'unrelated-result'});await delay();
  assert.equal(button.disabled,true,'An unrelated result must not complete the pending save');
  button.click();assert.equal(app.sent.filter(message=>message.type==='VOY_SAVE_ISSUE').length,1);
  app.receive('VOY_ISSUE_SAVED',{saved:true,issueId:'A',requestId:request.requestId});await delay();
  assert.equal(button.disabled,false);
  assert.match(app.document.getElementById('status').textContent,/Synthetic featured issue/,'The result must name the original issue');
  assert.doesNotMatch(app.document.getElementById('status').textContent,/Synthetic second issue/);
  button.click();assert.equal(app.sent.filter(message=>message.type==='VOY_SAVE_ISSUE').length,2);
  assert.equal(app.sent.filter(message=>message.type==='VOY_SAVE_ISSUE')[1].issueId,'B');
  assert.deepEqual(app.errors,[]);
});


test('featured issue discovery uses only published authored images, titles and page targets',async t=>{
  const app=await mount(t);const payload=fixture();payload.issues[0].snapshotRevision=1;
  payload.issues[0].coverImageUrl='https://example.test/cover.jpg';
  payload.pages[2].template='section-opener';payload.pages[2].imageUrl='https://example.test/hero.jpg';
  payload.pages[3].imageUrl='javascript:alert(1)';
  await app.boot(payload);
  assert.equal(app.document.getElementById('featuredIssueTitle').textContent,payload.issues[0].title);
  assert.equal(app.document.querySelector('#featuredIssueCover img').src,payload.issues[0].coverImageUrl);
  const thumb=app.document.querySelector('.page-thumb[data-page="3"]');
  assert.equal(thumb.querySelector('img').src,payload.pages[2].imageUrl);
  assert.equal(thumb.querySelector('.structured-thumb-view').textContent,payload.pages[2].title);
  assert.equal(app.document.querySelector('.page-thumb[data-page="4"] img'),null);
  thumb.querySelector('img').dispatchEvent(new app.window.Event('error'));assert.equal(thumb.querySelector('img'),null);
  const story=app.document.querySelector('[data-featured-page="3"]');assert(story);story.click();await delay();
  app.document.getElementById('readingModeBtn').click();await delay();
  assert.match(app.document.getElementById('articleContent').textContent,/Complete body A3/);
  assert.deepEqual(app.errors,[]);
});

test('chapter navigation is derived from authored sections and explicit contents targets and clears on issue change',async t=>{
  const app=await mount(t,{flip:false});const payload=fixture();payload.pages[2].template='section-opener';
  payload.pages[1].blocks.push({title:'Unlinked display only',meta:'99'});
  await app.boot(payload);const select=app.document.getElementById('chapterSelect');
  assert.deepEqual(Array.from(select.options).map(option=>option.value),['','1','2','3','4']);
  assert.doesNotMatch(select.textContent,/Unlinked display only/);
  select.value='3';select.dispatchEvent(new app.window.Event('change',{bubbles:true}));await delay();
  assert.match(app.document.getElementById('pageInfo').textContent,/3\s*\/\s*4/);
  assert.equal(app.document.getElementById('readingProgress').value,3);
  await app.select('B');assert.equal(app.document.getElementById('chapterControl').hidden,true);
  assert.deepEqual(app.errors,[]);
});

test('reading position restores only the same publication revision and explicit page links take precedence',async t=>{
  const app=await mount(t,{flip:false});const payload=fixture();payload.issues[0].snapshotRevision=3;payload.issues[1].snapshotRevision=1;
  const key='skandi.voy.reading-position.v1';
  app.window.localStorage.setItem(key,JSON.stringify([{issueId:'A',revision:3,page:3,updatedAt:Date.now()}]));
  await app.boot(payload);assert.match(app.document.getElementById('pageInfo').textContent,/3\s*\/\s*4/);
  assert.match(app.document.getElementById('featuredResumeBtn').textContent,/page 3/);
  await app.go(4);assert.equal(JSON.parse(app.window.localStorage.getItem(key))[0].page,4);
  await app.select('B');await app.select('A');assert.match(app.document.getElementById('pageInfo').textContent,/4\s*\/\s*4/);
  await app.boot({...payload,requestedIssue:'A',requestedPage:2});assert.match(app.document.getElementById('pageInfo').textContent,/2\s*\/\s*4/);
  app.document.getElementById('restartReadingBtn').click();await delay();
  assert.equal(app.window.localStorage.getItem(key),null);
  await app.go(3);await app.select('B');
  const revised=fixture();revised.issues[0].snapshotRevision=4;revised.issues[1].snapshotRevision=1;
  await app.boot({...revised,requestedIssue:'A'});
  assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  assert.equal(app.document.getElementById('featuredResumeBtn').hidden,true);
  assert.deepEqual(app.errors,[]);
});

test('expired, malformed and unavailable browser reading preferences do not block issue loading',async t=>{
  const app=await mount(t,{flip:false});const payload=fixture();payload.issues[0].snapshotRevision=1;
  const key='skandi.voy.reading-position.v1';
  app.window.localStorage.setItem(key,JSON.stringify([{issueId:'A',revision:1,page:4,updatedAt:Date.now()-91*86400000}]));
  await app.boot(payload);assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  Object.defineProperty(app.window,'localStorage',{configurable:true,get(){throw new Error('Storage denied')}});
  await app.go(2);assert.match(app.document.getElementById('pageInfo').textContent,/2\s*\/\s*4/);
  await app.select('B');await app.select('A');assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  assert.deepEqual(app.errors,[]);
});


test('refresh of the active issue with a new publication revision does not restore the old page',async t=>{
  const app=await mount(t,{flip:false});const payload=fixture();payload.issues[0].snapshotRevision=1;
  await app.boot(payload);await app.go(3);
  const refreshed=fixture();refreshed.issues[0].snapshotRevision=2;
  await app.boot(refreshed);
  assert.match(app.document.getElementById('pageInfo').textContent,/1\s*\/\s*4/);
  assert.equal(app.document.getElementById('featuredResumeBtn').hidden,true);
  assert.deepEqual(app.errors,[]);
});


test('paired spread navigation preserves each page and switches to a full panorama in portrait/static reading',async t=>{
  const payload=fixture();const image='https://example.test/panorama.jpg';
  Object.assign(payload.pages[1],{template:'spread-left',imageUrl:image,imageFit:'cover'});
  Object.assign(payload.pages[2],{template:'spread-right',imageUrl:image,imageFit:'cover'});
  for(const options of [{paired:true},{orientation:'portrait'},{flip:false}]){
    const app=await mount(t,options);await app.boot(payload);await app.go(3);
    assert.equal(app.document.getElementById('bookMount').classList.contains('voy-spread-single'),!options.paired);
    assert.equal(app.document.querySelector('[data-voy-template="spread-left"] .voyp-hero img').src,image);
    assert.equal(app.document.querySelector('[data-voy-template="spread-right"] .voyp-hero img').src,image);
    app.document.getElementById('readingModeBtn').click();await delay();
    assert.match(app.document.getElementById('articleContent').textContent,/Complete body A3/);
    assert.deepEqual(app.errors,[]);
  }
});

test('fullscreen keeps status and interactive dialogs inside the reader, restores them on exit, and falls back to focus mode',async t=>{
  const app=await mount(t,{flip:false});const payload=fixture();
  payload.interactions=[{id:'modal-1',issueId:'A',page:1,type:'popup',label:'Read note',body:'Authored fullscreen note',x:1,y:1,width:20,height:8}];
  await app.boot(payload);
  const {document:d,window:w}=app,reader=d.getElementById('voyReader'),modal=d.getElementById('readerModal'),status=d.getElementById('status');
  const modalHome=modal.parentNode,statusHome=status.parentNode;
  let fullscreen=null;
  Object.defineProperty(d,'fullscreenElement',{configurable:true,get:()=>fullscreen});
  reader.requestFullscreen=async()=>{fullscreen=reader;d.dispatchEvent(new w.Event('fullscreenchange'))};
  d.exitFullscreen=async()=>{fullscreen=null;d.dispatchEvent(new w.Event('fullscreenchange'))};
  d.getElementById('fullscreenBtn').click();await delay();
  assert.equal(d.getElementById('fullscreenBtn').getAttribute('aria-pressed'),'true');
  assert.equal(modalHome,reader,'The modal is mounted permanently inside the reader');
  assert.equal(modal.parentNode,reader);assert.equal(status.parentNode,reader);
  d.querySelector('.mag-hotspot').click();assert.equal(modal.hidden,false);
  assert.match(modal.textContent,/Authored fullscreen note/);
  await d.exitFullscreen();await delay();
  assert.equal(modal.parentNode,modalHome);assert.equal(status.parentNode,statusHome);
  assert.equal(modal.hidden,false,'Exiting fullscreen does not dismiss or remount an open dialog');
  assert.equal(d.getElementById('fullscreenBtn').getAttribute('aria-pressed'),'false');
  d.getElementById('readerModalClose').click();
  reader.requestFullscreen=async()=>{throw new Error('Denied')};
  d.getElementById('fullscreenBtn').click();await delay();
  assert.equal(d.body.classList.contains('focus-reader'),true);
  assert.match(status.textContent,/Focus mode is active/);
  d.getElementById('focusModeBtn').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(d.body.classList.contains('focus-reader'),false);
  assert.deepEqual(app.errors,[]);
});
