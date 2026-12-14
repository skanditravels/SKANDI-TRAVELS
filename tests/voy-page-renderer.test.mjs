import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {inventory} from '../scripts/lib/inventory.mjs';
import {compilePage} from '../scripts/lib/compile.mjs';

const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const source=await readFile(new URL('../skandi-embeds/voy/voy-page-renderer.js',import.meta.url),'utf8');
const context=vm.createContext({window:{},URL});
vm.runInContext(source,context);
const renderer=context.window.SKANDI_VOY_RENDERER;
const ids=['cover','contents','brand-feature','offers','section-opener','feature','destination-grid','nightlife','experiences','travel-well','airline-guide','airline-profile','onboard-guide','airport-guide','route-map','transfer-promise','signature-collection','back-cover','advertisement','photo-essay','interview','culinary','itinerary','spread-left','spread-right'];
const fixture=(template='feature')=>({
  issueId:'test-issue',pageId:`page-${template}`,pageNo:1,template,status:'DRAFT',title:'Authored title',
  kicker:'Authored kicker',deck:'Authored standfirst',body:'PAGE_BODY_SENTINEL\nSecond authored line',
  imageUrl:'https://example.test/hero.png',secondaryImageUrl:'https://example.test/secondary.png',
  imageCredit:'Authored photographer',imageFit:'contain',imagePosition:'center 40%',
  ctaLabel:'Explore this story',ctaPath:'/destinations',destination:'Authored destination',
  footerText:'Authored footer',backgroundColor:'#07162c',textColor:'#ffffff',accentColor:'#5fc7cf',
  headingFont:'Playfair Display',bodyFont:'Inter',blocks:[{title:'Authored item',subtitle:'BLOCK_SUBTITLE_SENTINEL',body:'BLOCK_BODY_SENTINEL',booking:'Authored booking details',caption:'Authored caption',customNote:'UNMODELED_BLOCK_FIELD',imageUrl:'https://example.test/item.png'}]
});

test('the shared renderer retains the 18 existing IDs and adds seven editorial templates including paired spreads',()=>{
  assert.deepEqual(Array.from(renderer.templateIds),ids);
});
for(const template of ids)test(`${template}: page and full text retain body, item subtitle/body, imagery and CTA`,()=>{
  const page=fixture(template);
  for(const markup of [renderer.renderPage(page,{}),renderer.renderArticle(page,{})]){
    const d=new JSDOM(markup).window.document;
    assert.equal(d.querySelector('[data-voy-template]').dataset.voyTemplate,template);
    for(const phrase of ['PAGE_BODY_SENTINEL','BLOCK_SUBTITLE_SENTINEL','BLOCK_BODY_SENTINEL','Authored booking details','Authored photographer'])assert(d.body.textContent.includes(phrase),`${template}: missing ${phrase}`);
    assert(d.querySelector('img[src="https://example.test/secondary.png"]'));
    assert.equal(d.querySelector('[data-structured-path]').getAttribute('data-structured-path'),'/destinations');
  }
  assert(renderer.renderArticle(page,{}).includes('Authored caption'));
  assert(!renderer.renderArticle(page,{}).includes('UNMODELED_BLOCK_FIELD'));
  assert(renderer.pageText(page).includes('BLOCK_BODY_SENTINEL'));
});

test('empty editorial data has no invented offers, partner facts or routes',()=>{
  for(const template of ids){
    const markup=renderer.renderPage({template,title:'Only authored title',blocks:[]},{});
    assert.doesNotMatch(markup,/From \$|Athens city break|Santorini|Cabin baggage included|Special Edition|Untitled|Aircraft dependent|SKANDI partner airline/);
    assert.equal(new JSDOM(markup).window.document.querySelectorAll('.voyp-card').length,0);
  }
});

test('cover body is preserved alongside contents items rather than used only as a fallback',()=>{
  const markup=renderer.renderPage({...fixture('cover'),blocks:[{}]},{});
  assert(markup.includes('PAGE_BODY_SENTINEL'));
});

test('authored copy is escaped and unsafe image/link targets never become executable markup',()=>{
  const attack='<img src=x onerror="alert(1)"><script>alert(2)</script>';
  const page={...fixture(),title:attack,body:attack,ctaPath:'javascript:alert(1)',imageUrl:'data:image/svg+xml,<svg onload=alert(1)>',secondaryImageUrl:'https://example.test/a" onerror="alert(1)',blocks:[{title:attack,subtitle:attack,body:attack,href:'javascript:alert(1)',cta:'Bad target',imageUrl:'//untrusted.test/photo.jpg',customNote:attack}]};
  for(const markup of [renderer.renderPage(page,{}),renderer.renderArticle(page,{})]){
    const d=new JSDOM(markup).window.document;
    assert.equal(d.querySelector('script,[onerror],[onload],img'),null);
    assert.equal(d.querySelector('[data-structured-path],[data-structured-url]'),null);
    assert(d.body.textContent.includes(attack));
  }
  assert.equal(renderer.validatePage(page).valid,false);
});

test('safe URL query characters remain literal data and do not break image attributes',()=>{
  const page={...fixture(),imageUrl:'https://example.test/photo.png?a=1&b=%22test%22',secondaryImageUrl:''};
  const d=new JSDOM(renderer.renderPage(page,{})).window.document;
  assert.equal(d.querySelector('.voyp-hero img').getAttribute('src'),page.imageUrl);
  assert.equal(d.querySelector('[onerror]'),null);
});

test('contents navigation requires an explicit target; display page labels are not inferred',()=>{
  const page={...fixture('contents'),blocks:[{title:'Explicit destination',meta:'02',targetPage:2},{title:'Unlinked heading',meta:'03'},{title:'Bad target',targetPage:-1}],ctaLabel:'',ctaPath:''};
  const d=new JSDOM(renderer.renderPage(page,{})).window.document;
  assert.equal(d.querySelectorAll('[data-structured-page]').length,1);
  assert.equal(d.querySelector('[data-structured-page]').textContent,'Explicit destination');
  assert.equal(d.querySelector('[data-structured-page]').getAttribute('data-structured-page'),'2');
  assert.equal(renderer.validatePage(page).valid,false);
});

test('explicit target aliases skip blank inputs and reject nonnumeric target types',()=>{
  const page={...fixture('contents'),ctaLabel:'',ctaPath:'',blocks:[
    {title:'Legacy target',targetPage:'',page:'2'},
    {title:'Invalid target',targetPage:true,page:2}
  ]};
  const d=new JSDOM(renderer.renderPage(page,{})).window.document;
  assert.equal(d.querySelectorAll('[data-structured-page]').length,1);
  assert.equal(d.querySelector('[data-structured-page]').textContent,'Legacy target');
  assert.equal(d.querySelector('[data-structured-page]').getAttribute('data-structured-page'),'2');
  assert.equal(renderer.validatePage(page).valid,false);
});

test('card actions inherit only an authored page path and never replace an explicit target',()=>{
  const page={...fixture('offers'),blocks:[
    {title:'Shared destination',cta:'Read shared story'},
    {title:'External destination',cta:'Open partner',href:'https://example.test/booking'},
    {title:'Invalid destination',cta:'Invalid link',href:'javascript:alert(1)'},
    {title:'Page destination',cta:'Open page',targetPage:2}
  ]};
  for(const markup of [renderer.renderPage(page,{}),renderer.renderArticle(page,{})]){
    const d=new JSDOM(markup).window.document;
    assert.equal(d.querySelector('[data-voy-block="0"] .voyp-cta').getAttribute('data-structured-path'),'/destinations');
    assert.equal(d.querySelector('[data-voy-block="1"] .voyp-cta').getAttribute('data-structured-url'),'https://example.test/booking');
    assert.equal(d.querySelector('[data-voy-block="2"] .voyp-cta'),null);
    assert.equal(d.querySelector('[data-voy-block="3"] .voyp-cta').getAttribute('data-structured-page'),'2');
  }
  assert(!renderer.validatePage(page).warnings.some(warning=>warning.startsWith('Item 1:')));
  const unconfigured={...page,ctaLabel:'',ctaPath:'',blocks:[{title:'No path',cta:'Unconfigured'}]};
  assert.equal(new JSDOM(renderer.renderArticle(unconfigured,{})).window.document.querySelector('.voyp-cta'),null);
});

test('page CTA destinations distinguish local paths and safe external links',()=>{
  for(const [target,attribute] of [['/skandi-club','path'],['/','path'],['https://example.test/story','url'],['mailto:editor@example.test','url']]){
    const d=new JSDOM(renderer.renderPage({...fixture(),ctaPath:target},{})).window.document;
    assert.equal(d.querySelector('.voyp-cta').getAttribute(`data-structured-${attribute}`),target);
  }
  for(const target of ['//example.test','/\\example.test','javascript:alert(1)','https://user:password@example.test']){
    assert.equal(new JSDOM(renderer.renderPage({...fixture(),ctaPath:target},{})).window.document.querySelector('.voyp-cta'),null);
  }
});

test('validation rejects malformed items and unsupported templates without imposing a text-length limit',()=>{
  assert.equal(renderer.validatePage({...fixture(),blocks:'not JSON'}).valid,false);
  assert.equal(renderer.validatePage({...fixture(),blocks:[null,[]]}).valid,false);
  assert.equal(renderer.validatePage({...fixture(),template:'unknown-template'}).valid,false);
  assert.equal(renderer.validatePage({...fixture(),body:'Long authored text. '.repeat(2000)}).valid,true);
  const d=new JSDOM(renderer.renderPage({...fixture(),template:'unknown-template'},{})).window.document;
  assert.equal(d.querySelector('[data-voy-template]').dataset.voyTemplate,'feature');
});

test('approved font/color choices survive rendering while CSS injection is discarded',()=>{
  const good=new JSDOM(renderer.renderPage(fixture(),{})).window.document.querySelector('.voyp');
  assert.equal(good.style.getPropertyValue('--p-bg'),'#07162c');
  assert.equal(good.style.getPropertyValue('--p-text'),'#ffffff');
  assert.equal(good.style.getPropertyValue('--p-heading'),"'Playfair Display'");
  const bad=new JSDOM(renderer.renderPage({...fixture(),headingFont:"Inter';background:url(evil)",backgroundColor:'#000000;display:none',imageFit:'constructor'},{})).window.document;
  assert.equal(bad.querySelector('.voyp').style.getPropertyValue('--p-heading'),"'Montserrat'");
  assert.equal(bad.querySelector('.voyp').style.getPropertyValue('--p-bg'),'#ffffff');
  assert.equal(bad.querySelector('img').style.objectFit,'cover');
});

test('full text and search omit record identifiers and internal notes',()=>{
  const page={...fixture(),seoNotes:'PRIVATE_SEO',blocks:[{title:'Public title',body:'Public body',caption:'Public detail',internalNotes:'PRIVATE_INTERNAL',customNote:'PRIVATE_UNMODELED',updated_by_wix_member_id:'PRIVATE_ACTOR'}]};
  for(const value of [renderer.renderArticle(page,{}),renderer.pageText(page)]){
    assert(value.includes('Public detail'));assert.doesNotMatch(value,/PRIVATE_SEO|PRIVATE_ACTOR|PRIVATE_INTERNAL|PRIVATE_UNMODELED/);
  }
});

test('overflow measurement does not claim a hidden or zero-size preview fits',()=>{
  const d=new JSDOM(renderer.renderPage(fixture(),{})).window.document;
  assert.equal(renderer.measureOverflow(d.body),null);
});

const root=fileURLToPath(new URL('..',import.meta.url));
const {rows}=await inventory(root);
const mediaHtml=await compilePage(root,rows.find(row=>row.key==='mediaControl'));
function editor(t,pages){
  const errors=[],sent=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error.message));
  const dom=new JSDOM(mediaHtml,{url:'https://example.test/riaintra/success-factors/media-control',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){w.TextDecoder=globalThis.TextDecoder;w.TextEncoder=globalThis.TextEncoder;w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.CSS={supports:()=>true};w.confirm=()=>true;w.postMessage=message=>sent.push(message);}});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  w.dispatchEvent(new w.MessageEvent('message',{source:w,origin:'https://example.test',data:{source:'SKANDI_WIX_PARENT',type:'VOY_ADMIN_BOOTSTRAP_RESULT',payload:{issues:[{issueId:'test-issue',title:'Test issue'}],pages,articles:[],assets:[]}}}));
  d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="builder"]').click();
  return{w,d,sent,errors};
}
test('Media Control preview and print render the same 25 authored layouts as the public renderer',t=>{
  const {w,d,errors}=editor(t,ids.map((id,index)=>({...fixture(id),pageNo:index+1})));
  w.print=()=>{};
  for(const template of ids){
    d.querySelector(`[data-edit-page="page-${template}"]`).click();
    const preview=d.querySelector('#voyPagePreview .voyp');
    assert.equal(preview.dataset.voyTemplate,template);
    for(const phrase of ['PAGE_BODY_SENTINEL','BLOCK_SUBTITLE_SENTINEL','BLOCK_BODY_SENTINEL'])assert(preview.textContent.includes(phrase),`${template}: preview missing ${phrase}`);
    assert(preview.querySelector('img[src="https://example.test/secondary.png"]'));
    d.querySelector('[data-action="print-page"]').click();
    const print=d.querySelector('#voy-print-root .voyp');
    assert(print,`${template}: print did not render`);
    for(const phrase of ['PAGE_BODY_SENTINEL','BLOCK_SUBTITLE_SENTINEL','BLOCK_BODY_SENTINEL'])assert(print.textContent.includes(phrase),`${template}: print missing ${phrase}`);
    assert(print.querySelector('img[src="https://example.test/secondary.png"]'));
    assert(print.querySelector('[data-structured-path="/destinations"]'));
    w.dispatchEvent(new w.Event('afterprint'));
  }
  assert.deepEqual(errors,[]);
});
test('unsaved editor changes refresh the shared preview and preserve unmodeled item fields when saved',async t=>{
  const {w,d,sent,errors}=editor(t,[fixture('offers')]);
  const field=d.getElementById('pageBody');field.value='Unsaved review text';field.dispatchEvent(new w.Event('input',{bubbles:true}));
  await new Promise(resolve=>w.requestAnimationFrame(resolve));
  assert(d.querySelector('#voyPagePreview').textContent.includes('Unsaved review text'));
  assert(!d.querySelector('#voyArticlePreviewContent').textContent.includes('UNMODELED_BLOCK_FIELD'));
  assert(d.querySelector('#voyArticlePreviewContent').textContent.includes('Authored caption'));
  d.querySelector('[data-action="save-page"]').click();
  const saved=sent.find(message=>message.type==='VOY_ADMIN_SAVE_PAGE');
  assert(saved);assert.equal(saved.payload.page.body,'Unsaved review text');
  assert.equal(saved.payload.page.blocks[0].body,'BLOCK_BODY_SENTINEL');
  assert.equal(saved.payload.page.blocks[0].customNote,'UNMODELED_BLOCK_FIELD');
  assert.deepEqual(errors,[]);
});

test('the contents editor saves numeric targets and describes the public page CTA contract',t=>{
  const {w,d,sent,errors}=editor(t,[{...fixture('contents'),ctaLabel:'',ctaPath:'',blocks:[{title:'Next story',targetPage:2}]}]);
  const target=d.querySelector('[data-block-field="targetPage"]');
  assert.equal(target.type,'number');target.value='3';target.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.equal(d.getElementById('pageCtaLabel').value,'');
  assert.match(d.querySelector('label[for="pageCtaPath"]').textContent,/public SKANDI path/);
  assert.match(d.getElementById('pageCtaPathHelp').textContent,/registered public SKANDI path/);
  d.querySelector('[data-action="save-page"]').click();
  const saved=sent.find(message=>message.type==='VOY_ADMIN_SAVE_PAGE');
  assert(saved);assert.equal(saved.payload.page.blocks[0].targetPage,3);
  assert.equal(saved.payload.page.ctaLabel,'');assert.equal(saved.payload.page.ctaPath,'');
  assert.deepEqual(errors,[]);
});


test('full-text review printing uses unconstrained article flow for long authored copy',t=>{
  const {w,d}=editor(t,[{...fixture(),body:'Long authored paragraph. '.repeat(500)+'LAST_REVIEW_SENTINEL'}]);
  w.print=()=>{};
  d.querySelector('[data-action="print-page-text"]').click();
  const print=d.querySelector('#voy-print-root.voy-print-text');
  assert(print);assert(print.querySelector('.voy-article'));assert.equal(print.querySelector('.mag-page'),null);
  assert(print.textContent.includes('LAST_REVIEW_SENTINEL'));assert(print.textContent.includes('BLOCK_BODY_SENTINEL'));
  w.dispatchEvent(new w.Event('afterprint'));assert.equal(d.getElementById('voy-print-root'),null);
});


test('advertisement disclosures are explicit in magazine, article, preview and print, not inferred for editorial stories',t=>{
  const page={...fixture('advertisement'),blocks:[{title:'Synthetic advertiser',body:'Authored ad text',cta:'Visit advertiser',href:'https://example.test/advertiser'}]};
  for(const markup of [renderer.renderPage(page,{}),renderer.renderArticle(page,{})]){
    const d=new JSDOM(markup).window.document;
    assert.equal(d.querySelector('.voyp-ad-disclosure').textContent,'Advertisement');
    assert.equal(d.querySelector('[data-structured-url]').getAttribute('data-structured-url'),'https://example.test/advertiser');
    assert(!d.body.textContent.includes('Paid'));
  }
  assert.equal(new JSDOM(renderer.renderPage(fixture('feature'),{})).window.document.querySelector('.voyp-ad-disclosure'),null);
  const {w,d,errors}=editor(t,[page]);w.print=()=>{};
  d.querySelector('[data-edit-page="page-advertisement"]').click();
  assert.equal(d.querySelector('#voyPagePreview .voyp-ad-disclosure').textContent,'Advertisement');
  d.querySelector('[data-action="print-page"]').click();
  assert.equal(d.querySelector('#voy-print-root .voyp-ad-disclosure').textContent,'Advertisement');
  assert.deepEqual(errors,[]);
});


test('facing-page validation requires an even left page, matching right page and a shared panoramic hero',()=>{
  const left={...fixture('spread-left'),pageNo:2,imageFit:'cover',imagePosition:'center center'};
  const right={...fixture('spread-right'),pageNo:3,imageFit:'cover',imagePosition:'center center'};
  const pages=[left,right];
  for(const page of pages){
    const result=renderer.validateSpread(page,pages);
    assert.equal(result.valid,true);
    assert.deepEqual(Array.from(result.pages,row=>row.template),['spread-left','spread-right']);
    const markup=renderer.renderPage(page,{});
    assert(new JSDOM(markup).window.document.querySelector('.voyp-overlay'));
  }
  assert.equal(renderer.validateSpread(left,[left]).valid,false);
  assert.equal(renderer.validateSpread({...left,pageNo:3},pages).valid,false);
  assert.equal(renderer.validateSpread({...left,imageUrl:'https://example.test/other.jpg'},pages).valid,false);
  assert.equal(renderer.validateSpread({...left,imageFit:'contain'},pages).valid,false);
  assert.equal(renderer.validateSpread({...left,imagePosition:'left top'},pages).valid,false);
  assert.equal(renderer.validateSpread(left,[left,{...right,issueId:'other-issue'}]).valid,false);
  assert.equal(renderer.validateSpread(fixture('feature'),pages),null);
});

test('Media Control facing-page proof joins the current unsaved page with its matching issue page',async t=>{
  const left={...fixture('spread-left'),pageNo:2,imageFit:'cover',imagePosition:'center center',title:'Left authored title'};
  const right={...fixture('spread-right'),pageNo:3,imageFit:'cover',imagePosition:'center center',title:'Right authored title'};
  const {w,d,errors}=editor(t,[left,right]);d.querySelector('[data-edit-page="page-spread-left"]').click();
  await new Promise(resolve=>w.requestAnimationFrame(resolve));
  assert.equal(d.getElementById('voySpreadPreviewDetails').hidden,false);
  assert.deepEqual(Array.from(d.querySelectorAll('#voySpreadPreview [data-voy-template]'),node=>node.dataset.voyTemplate),['spread-left','spread-right']);
  const title=d.getElementById('pageTitle');title.value='Unsaved left page';title.dispatchEvent(new w.Event('input',{bubbles:true}));
  await new Promise(resolve=>w.requestAnimationFrame(resolve));
  assert.match(d.getElementById('voySpreadPreview').textContent,/Unsaved left page/);
  assert.match(d.getElementById('voySpreadPreview').textContent,/Right authored title/);
  const position=d.getElementById('pageImagePosition');position.value='left top';position.dispatchEvent(new w.Event('input',{bubbles:true}));
  await new Promise(resolve=>w.requestAnimationFrame(resolve));
  assert.equal(d.getElementById('voySpreadPreview').hidden,true);
  assert.match(d.getElementById('voySpreadStatus').textContent,/same HTTPS panoramic hero image/);
  assert.deepEqual(errors,[]);
});


test('Media Control advertising planning saves a stable campaign ID only on backend confirmation and keeps failures editable',async t=>{
  const {w,d,sent,errors}=editor(t,[{...fixture('advertisement'),pageNo:2}]);
  d.querySelector('[data-module="marketing"]').click();d.querySelector('[data-panel="campaign"]').click();d.querySelector('[data-action="open-ad-campaigns"]').click();
  const field=(id,value)=>{const node=d.getElementById(id);node.value=value;node.dispatchEvent(new w.Event('change',{bubbles:true}))};
  field('adCampaignName','Synthetic plan');field('adAdvertiserName','Synthetic advertiser');
  field('adIssueId','test-issue');field('adPageId','page-advertisement');field('adStartDate','2027-01-01');field('adEndDate','2027-02-01');field('adStatus','REVIEW');
  const save=()=>d.querySelector('[data-action="save-ad-campaign"]').click();
  const messages=()=>sent.filter(x=>x.type==='VOY_ADMIN_SAVE_CAMPAIGN');
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  save();save();assert.equal(messages().length,1);
  const first=messages()[0];assert.equal(first.payload.campaign.pageId,'page-advertisement');assert.equal(first.payload.campaign.scope,'VOY_ADVERTISING');
  assert.equal(d.querySelectorAll('[data-edit-ad-campaign]').length,0);
  assert.equal(d.getElementById('campName'),null,'Separate campaign views prevent one save from discarding the other form');
  receive('VOY_ADMIN_SAVED',{ok:true,requestId:'unrelated',entity:{entityType:'campaign',campaignId:'unrelated'}});
  assert.equal(d.querySelector('[data-action="save-ad-campaign"]').disabled,true);
  receive('VOY_ADMIN_ERROR',{action:first.type,requestId:first.payload.requestId,message:'Synthetic save failure'});
  assert.equal(d.getElementById('adCampaignName').value,'Synthetic plan');
  save();assert.equal(messages().length,2);
  const second=messages()[1];assert.equal(second.payload.campaign.campaignId,first.payload.campaign.campaignId);
  const entity={...second.payload.campaign,entityId:second.payload.campaign.campaignId,entityType:'campaign',updatedAt:'2026-12-14T12:00:00.000Z',published:false};
  receive('VOY_ADMIN_SAVED',{ok:true,action:second.type,requestId:second.payload.requestId,entity});
  assert.equal(d.querySelectorAll('[data-edit-ad-campaign]').length,1);
  d.querySelector('[data-edit-ad-campaign]').click();assert.equal(d.getElementById('adAdvertiserName').value,'Synthetic advertiser');
  field('adCampaignName','Changed plan');save();
  assert.equal(messages()[2].payload.campaign.campaignId,entity.campaignId);
  assert.equal(messages()[2].payload.campaign.expectedUpdatedAt,entity.updatedAt);
  assert.deepEqual(errors,[]);
});


test('placement report uses correlated requests, displays missing measurement honestly, and clears stale issue results',t=>{
  const {w,d,sent,errors}=editor(t,[fixture('advertisement')]);
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'test-issue',title:'Test issue'},{issueId:'second-issue',title:'Second issue'}],pages:[],articles:[],assets:[]});
  d.querySelector('[data-module="marketing"]').click();d.querySelector('[data-panel="campaign"]').click();d.querySelector('[data-action="open-ad-report"]').click();
  d.querySelector('[data-action="load-ad-report"]').click();
  const first=sent.filter(x=>x.type==='VOY_ADVERTISING_REPORT_REQUEST').at(-1).payload;
  assert.equal(first.issueId,'test-issue');
  const result={ok:true,requestId:first.requestId,issueId:first.issueId,issueStatus:'PUBLISHED',snapshotStatus:'AVAILABLE',revision:3,publishedAt:'2026-12-01T00:00:00Z',placements:[{advertiserName:'Synthetic advertiser',name:'Synthetic campaign',placement:'FULL_PAGE',planningStatus:'REVIEW',publishedPageNo:2,evidence:'SNAPSHOT_MATCH',duplicateAssignment:true}],measurement:{status:'NOT_MEASURED',impressions:null,clicks:null,ctr:null}};
  receive('VOY_ADVERTISING_REPORT_RESULT',{...result,requestId:'unrelated'});assert.equal(d.querySelector('.voy-ad-report-table'),null);
  receive('VOY_ADVERTISING_REPORT_RESULT',result);
  const section=d.querySelector('.voy-ad-report');assert.match(section.textContent,/Published placement matches/);assert.match(section.textContent,/Impressions: Not measured/);assert.match(section.textContent,/Review duplicate assignment/);
  const select=d.getElementById('adReportIssueFilter');select.value='second-issue';select.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(d.querySelector('.voy-ad-report-table'),null);
  d.querySelector('[data-action="load-ad-report"]').click();
  const second=sent.filter(x=>x.type==='VOY_ADVERTISING_REPORT_REQUEST').at(-1).payload;
  receive('VOY_ADVERTISING_REPORT_RESULT',result);assert.equal(d.querySelector('.voy-ad-report-table'),null);
  receive('VOY_ADMIN_ERROR',{action:'VOY_ADVERTISING_REPORT_REQUEST',requestId:second.requestId,message:'Synthetic report failure'});
  assert.match(d.getElementById('adReportStatus').textContent,/Synthetic report failure/);
  assert.equal(d.querySelector('[data-action="load-ad-report"]').disabled,false);
  assert.deepEqual(errors,[]);
});


test('duplicate creates an isolated draft, preserves original approval and waits for confirmed save',async t=>{
  const original={...fixture('feature'),status:'APPROVED'};
  const {w,d,sent,errors}=editor(t,[original]);
  const send=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  d.getElementById('pageBody').value='Copy from the editor';
  d.getElementById('pageBody').dispatchEvent(new w.Event('input',{bubbles:true}));
  d.querySelector('[data-action="copy-page"]').click();
  assert.equal(d.getElementById('pageNo').value,'2');
  assert.equal(d.getElementById('pageStatus').value,'DRAFT');
  assert.equal(d.getElementById('pageBody').value,'Copy from the editor');
  assert.equal(sent.filter(x=>x.type==='VOY_ADMIN_SAVE_PAGE').length,0);
  assert.equal(d.querySelectorAll('#panel-builder [data-edit-page]').length,1);
  const save=()=>d.querySelector('[data-action="save-page"]').click();
  save();save();const messages=()=>sent.filter(x=>x.type==='VOY_ADMIN_SAVE_PAGE');assert.equal(messages().length,1);
  const first=messages()[0].payload;assert.notEqual(first.page.pageId,original.pageId);assert.equal(first.page.status,'DRAFT');
  send('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'test-issue',title:'Test issue'}],pages:[original],articles:[],assets:[]});
  assert.equal(d.getElementById('pageBody').value,'Copy from the editor');
  send('VOY_ADMIN_ERROR',{action:'VOY_ADMIN_SAVE_PAGE',requestId:first.requestId,message:'Synthetic failure'});
  save();assert.equal(messages().length,2);const second=messages()[1].payload;assert.equal(second.page.pageId,first.page.pageId);
  send('VOY_ADMIN_SAVED',{ok:true,requestId:second.requestId,page:second.page});
  assert.equal(d.querySelectorAll('#panel-builder [data-edit-page]').length,2);
  assert.match(d.getElementById('builderSaveNotice').textContent,/Page saved/);
  d.querySelector('[data-edit-page="page-feature"]').click();
  assert.equal(d.getElementById('pageStatus').value,'APPROVED');assert.equal(d.getElementById('pageBody').value,original.body);
  assert.deepEqual(errors,[]);
});
test('reuse layout copies presentation only and draft discard never posts a delete',t=>{
  const {d,sent,errors}=editor(t,[{...fixture('feature'),status:'PUBLISHED'}]);
  d.querySelector('[data-action="reuse-page-layout"]').click();
  assert.equal(d.getElementById('pageTemplate').value,'feature');assert.equal(d.getElementById('pageStatus').value,'DRAFT');
  assert.equal(d.getElementById('pageBackgroundColor').value,'#07162c');assert.equal(d.getElementById('pageHeadingFont').value,'Playfair Display');
  for(const id of ['pageDeck','pageBody','pageImageUrl','pageSecondaryImageUrl','pageImageCredit','pageCtaLabel','pageCtaPath','pageSeoNotes'])assert.equal(d.getElementById(id).value,'',id);
  assert.equal(d.getElementById('pageBlocks').value,'[]');
  d.querySelector('[data-action="delete-current-page"]').click();
  assert.equal(sent.filter(x=>x.type==='VOY_ADMIN_DELETE_PAGE'||x.type==='VOY_ADMIN_SAVE_PAGE').length,0);
  assert.equal(d.getElementById('pageTitle').value,'Authored title');assert.deepEqual(errors,[]);
});
test('a spread cannot be duplicated as an invalid isolated page',t=>{
  const {d,sent,errors}=editor(t,[{...fixture('spread-left'),pageNo:2}]);
  d.querySelector('[data-action="copy-page"]').click();
  assert.match(d.querySelector('.mc-inline-error').textContent,/matched pair/);
  assert.equal(sent.filter(x=>x.type==='VOY_ADMIN_SAVE_PAGE').length,0);assert.deepEqual(errors,[]);
});


test('issue production QA checks numbering, approval, links and spreads without stale cross-issue results',t=>{
  const cover={...fixture('cover'),status:'APPROVED',pageNo:1};
  const bad={...fixture('contents'),pageNo:3,status:'REVIEW',blocks:[{title:'Bad target',targetPage:20}]};
  const spread={...fixture('spread-left'),pageNo:3,status:'APPROVED'};
  const {w,d,sent,errors}=editor(t,[cover,bad,spread]);
  d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="printqa"]').click();
  d.querySelector('[data-action="run-print-qa"]').click();
  const qa=d.getElementById('panel-printqa');
  assert.match(qa.textContent,/Page numbering must be consecutive/);
  assert.match(qa.textContent,/Duplicate page number/);
  assert.match(qa.textContent,/requires editorial approval/);
  assert.match(qa.textContent,/target page is missing or invalid/);
  assert.match(qa.textContent,/spread starts on an even-numbered left page/);
  assert.doesNotMatch(qa.textContent,/100%|press-ready file certified/);
  assert.equal(sent.filter(x=>x.type==='VOY_PRINT_QA_REQUEST').length,0);
  w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'VOY_ADMIN_BOOTSTRAP_RESULT',payload:{issues:[{issueId:'other-issue',title:'Other issue'}],pages:[],articles:[],assets:[]}}}));
  assert.match(qa.textContent,/Other issue/);assert.match(qa.textContent,/No saved pages/);assert.doesNotMatch(qa.textContent,/Duplicate page number/);
  assert.deepEqual(errors,[]);
});

test('unsaved block edits and drafts never enter the loaded issue flatplan or publication request',t=>{
  const {w,d,sent,errors}=editor(t,[{...fixture('feature'),status:'APPROVED'}]);
  d.querySelector('[data-action="add-block"]').click();
  d.querySelector('[data-action="copy-page"]').click();
  d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="printqa"]').click();
  assert.match(d.getElementById('panel-printqa').textContent,/Unsaved or pending page changes exist/);
  d.querySelector('[data-action="export-print"]').click();assert.equal(d.getElementById('voy-print-root'),null);
  d.querySelector('[data-module="voy"]').click();d.querySelector('[data-panel="dashboard"]').click();
  d.querySelector('#panel-dashboard [data-action="publish-issue"]').click();
  assert.equal(sent.filter(x=>x.type==='VOY_ADMIN_PUBLISH_ISSUE').length,0);
  d.querySelector('[data-panel="builder"]').click();d.querySelector('[data-action="delete-current-page"]').click();
  assert.equal(d.querySelectorAll('#panel-builder [data-block-field="title"]').length,1,'Discard restores original structured items');
  assert.deepEqual(errors,[]);
});


test('review PDF proof supports A4 and Letter, with explicit editorial provenance and cleanup',t=>{
  const {w,d,errors}=editor(t,[{...fixture('feature'),status:'APPROVED'}]);
  let prints=0;w.print=()=>prints++;
  d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="printqa"]').click();
  const paper=d.querySelector('#panel-printqa [data-review-paper]');
  paper.value='letter';paper.dispatchEvent(new w.Event('change',{bubbles:true}));
  d.querySelector('[data-action="export-review-layout"]').click();
  const root=d.getElementById('voy-print-root');assert(root);assert.equal(root.dataset.paper,'letter');assert.equal(root.dataset.source,'editorial');
  assert.equal(root.querySelectorAll('.voy-review-sheet').length,1);assert.match(root.querySelector('.voy-proof-label').textContent,/REVIEW COPY.*Loaded editorial pages.*APPROVED/);
  assert.match(root.textContent,/PAGE_BODY_SENTINEL/);
  w.dispatchEvent(new w.Event('afterprint'));assert.equal(d.getElementById('voy-print-root'),null);
  paper.value='a4';paper.dispatchEvent(new w.Event('change',{bubbles:true}));
  d.querySelector('[data-action="export-review-text"]').click();
  assert(d.querySelector('#voy-print-root.voy-print-review.voy-print-text'));assert.equal(d.getElementById('voy-print-root').dataset.paper,'a4');
  assert.equal(prints,2);assert.deepEqual(errors,[]);
  w.dispatchEvent(new w.Event('afterprint'));
});
test('publication history correlates requests and prints only the inspected historical snapshot',t=>{
  const {w,d,sent,errors}=editor(t,[{...fixture('feature'),title:'Mutable draft title'}]);
  let prints=0;w.print=()=>prints++;
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'test-issue',title:'Mutable issue'},{issueId:'second-issue',title:'Second issue'}],pages:[fixture('feature')],articles:[],assets:[]});
  d.querySelector('[data-panel="publicationhistory"]').click();d.querySelector('[data-action="load-revision-history"]').click();
  const requests=()=>sent.filter(x=>x.type==='VOY_REVISION_HISTORY_REQUEST');
  const listRequest=requests().at(-1).payload;assert.equal(listRequest.issueId,'test-issue');assert.equal(listRequest.revision,null);
  const list={ok:true,issueId:'test-issue',issueStatus:'PUBLISHED',requestId:listRequest.requestId,revisions:[{revision:3,isCurrent:true,publishedAt:'2026-12-01T12:00:00Z'},{revision:2,isCurrent:false,publishedAt:'2026-11-01T12:00:00Z'}]};
  receive('VOY_REVISION_HISTORY_RESULT',{...list,requestId:'wrong'});assert.equal(d.querySelector('[data-inspect-revision="2"]'),null);
  receive('VOY_REVISION_HISTORY_RESULT',list);d.querySelector('[data-inspect-revision="2"]').click();
  const request=requests().at(-1).payload;assert.equal(request.revision,2);
  const historicalPage={...fixture('feature'),title:'Historical published title',body:'HISTORICAL_SNAPSHOT_BODY',status:'PUBLISHED',snapshotRevision:2};
  const snapshot={ok:true,issueId:'test-issue',requestId:request.requestId,revision:2,isCurrent:false,publishedAt:'2026-11-01T12:00:00Z',issue:{issueId:'test-issue',title:'Historical issue title',revision:2},pages:[historicalPage]};
  receive('VOY_REVISION_HISTORY_RESULT',snapshot);
  assert.match(d.querySelector('.voy-revision-preview').textContent,/Historical published title/);
  assert.doesNotMatch(d.querySelector('.voy-revision-preview').textContent,/Mutable draft title/);
  d.querySelector('[data-action="print-revision-layout"]').click();
  const root=d.getElementById('voy-print-root');assert.equal(root.dataset.source,'snapshot');assert.match(root.textContent,/Publication revision 2/);assert.match(root.textContent,/HISTORICAL_SNAPSHOT_BODY/);assert.doesNotMatch(root.textContent,/Mutable issue|Mutable draft title/);assert.equal(prints,1);
  w.dispatchEvent(new w.Event('afterprint'));
  const select=d.getElementById('revisionIssueFilter');select.value='second-issue';select.dispatchEvent(new w.Event('change',{bubbles:true}));
  assert.equal(d.querySelector('.voy-revision-preview'),null);
  receive('VOY_REVISION_HISTORY_RESULT',snapshot);assert.equal(d.querySelector('.voy-revision-preview'),null);
  d.querySelector('[data-action="load-revision-history"]').click();const second=requests().at(-1).payload;
  receive('VOY_ADMIN_ERROR',{action:'VOY_REVISION_HISTORY_REQUEST',requestId:second.requestId,message:'Synthetic error'});
  assert.match(d.getElementById('revisionHistoryStatus').textContent,/Synthetic error/);
  assert.equal(d.querySelector('[data-action="load-revision-history"]').disabled,false);
  assert.equal(sent.filter(x=>/VOY_ADMIN_(SAVE|PUBLISH|DELETE|ARCHIVE)/.test(x.type)).length,0);assert.deepEqual(errors,[]);
});


test('revision recovery uses one stable draft ID, retries failure and opens only a confirmed saved issue',t=>{
  const {w,d,sent,errors}=editor(t,[fixture('feature')]);
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  d.querySelector('[data-panel="publicationhistory"]').click();d.querySelector('[data-action="load-revision-history"]').click();
  const listReq=sent.filter(x=>x.type==='VOY_REVISION_HISTORY_REQUEST').at(-1).payload;
  receive('VOY_REVISION_HISTORY_RESULT',{ok:true,issueId:'test-issue',requestId:listReq.requestId,issueStatus:'PUBLISHED',revisions:[{revision:2,isCurrent:false,publishedAt:'2026-11-01T12:00:00Z'}]});
  d.querySelector('[data-inspect-revision="2"]').click();const req=sent.filter(x=>x.type==='VOY_REVISION_HISTORY_REQUEST').at(-1).payload;
  receive('VOY_REVISION_HISTORY_RESULT',{ok:true,issueId:'test-issue',requestId:req.requestId,revision:2,isCurrent:false,publishedAt:'2026-11-01T12:00:00Z',issue:{issueId:'test-issue',title:'Old issue',revision:2},pages:[{...fixture('feature'),snapshotRevision:2,status:'PUBLISHED'}]});
  const requests=()=>sent.filter(x=>x.type==='VOY_RECOVER_REVISION_REQUEST');
  d.querySelector('[data-action="recover-revision-draft"]').click();d.querySelector('[data-action="recover-revision-draft"]').click();
  assert.equal(requests().length,1);const first=requests()[0].payload;assert.match(first.targetIssueId,/^RECOVERY-/);assert.equal(first.revision,2);assert.equal(first.pages,undefined);
  receive('VOY_ADMIN_ERROR',{action:'VOY_RECOVER_REVISION_REQUEST',requestId:first.requestId,message:'Synthetic interruption'});
  d.querySelector('[data-action="retry-revision-recovery"]').click();
  const second=requests()[1].payload;assert.equal(second.targetIssueId,first.targetIssueId);
  const result={ok:true,issueId:second.targetIssueId,sourceIssueId:'test-issue',sourceRevision:2,pageCount:1,publishStatus:'DRAFT'};
  receive('VOY_RECOVER_REVISION_RESULT',{...result,requestId:first.requestId});assert.match(d.querySelector('.voy-recovery-notice').textContent,/Recovering revision/);
  receive('VOY_RECOVER_REVISION_RESULT',{...result,requestId:second.requestId});
  assert.match(d.querySelector('.voy-recovery-notice').textContent,/Draft created with 1 pages/);assert.equal(d.querySelector('[data-action="open-recovered-draft"]'),null);
  const newIssue={issueId:second.targetIssueId,title:'Recovered draft',publishStatus:'DRAFT'};
  receive('VOY_ADMIN_BOOTSTRAP_RESULT',{issues:[{issueId:'test-issue',title:'Original'},newIssue],pages:[fixture('feature'),{...fixture('feature'),issueId:newIssue.issueId,pageId:newIssue.issueId+'-p1',title:'Recovered page',status:'DRAFT'}],articles:[],assets:[]});
  d.querySelector('[data-action="open-recovered-draft"]').click();assert.equal(d.getElementById('pageTitle').value,'Recovered page');assert.equal(d.getElementById('pageStatus').value,'DRAFT');
  assert.equal(sent.filter(x=>/VOY_ADMIN_(SAVE|PUBLISH|DELETE|ARCHIVE)/.test(x.type)).length,0);assert.deepEqual(errors,[]);
});

test('publication action submits only loaded version stamps, prevents duplicates and requires refresh after failure',t=>{
  const stamp='2026-12-14T10:00:00.000Z',page={...fixture('feature'),status:'APPROVED',revision:2,updatedAt:stamp};
  const {w,d,sent,errors}=editor(t,[page]);
  const receive=(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}));
  const loaded={issues:[{issueId:'test-issue',title:'Test issue',publishStatus:'DRAFT',revision:1,updatedAt:stamp}],pages:[page],articles:[],assets:[]};
  receive('VOY_ADMIN_BOOTSTRAP_RESULT',loaded);d.querySelector('[data-panel="dashboard"]').click();
  const button=()=>d.querySelector('#panel-dashboard [data-action="publish-issue"]');
  button().click();button().click();
  const requests=()=>sent.filter(x=>x.type==='VOY_ADMIN_PUBLISH_ISSUE');
  assert.equal(requests().length,1);const req=requests()[0].payload;
  assert.equal(req.issue,undefined);assert.equal(req.pages,undefined);assert.deepEqual(JSON.parse(JSON.stringify(req.expected)),{issueRevision:1,issueUpdatedAt:stamp,pages:[{pageId:page.pageId,revision:2,updatedAt:stamp}]});
  receive('VOY_ADMIN_PUBLISHED',{ok:true,requestId:'wrong',issueId:'test-issue',revision:2,publishedAt:stamp});assert.equal(button().disabled,true);
  receive('VOY_ADMIN_ERROR',{action:'VOY_ADMIN_PUBLISH_ISSUE',requestId:req.requestId,message:'Synthetic conflict'});
  button().click();assert.equal(requests().length,1);
  receive('VOY_ADMIN_BOOTSTRAP_RESULT',loaded);button().click();assert.equal(requests().length,2);assert.deepEqual(errors,[]);
});


test('localization prepares an actual allowlisted source worksheet without translation or provider requests',t=>{
  const stamp='2026-12-14T12:00:00.000Z';
  const page={...fixture('feature'),revision:2,updatedAt:stamp,seoNotes:'PRIVATE NOTES',blocks:[{title:'A useful heading',body:'A useful paragraph',price:'999 USD',path:'/destinations',imageUrl:'https://example.test/image.jpg',internalNotes:'PRIVATE BLOCK'}]};
  const {w,d,sent,errors}=editor(t,[page]);
  const receive=(payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'VOY_ADMIN_BOOTSTRAP_RESULT',payload}}));
  const issue={issueId:'test-issue',title:'Test issue',edition:'Winter edition',publishStatus:'DRAFT',revision:1,updatedAt:stamp,searchText:'PRIVATE SEARCH'};
  receive({issues:[issue],pages:[page],articles:[],assets:[],campaigns:[{advertiserName:'PRIVATE ADVERTISER'}]});
  d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="quality"]').click();
  const select=(id,value)=>{const element=d.getElementById(id);element.value=value;element.dispatchEvent(new w.Event('change',{bubbles:true}))};
  const prepare=()=>d.querySelector('[data-action="translate-package"]');
  assert.equal(prepare().disabled,true);
  select('voyLocaleSource','EN');select('voyLocaleTarget','EN');assert.equal(prepare().disabled,true);
  select('voyLocaleTarget','SV');prepare().click();
  const worksheet=JSON.parse(d.getElementById('voyLocalizationJson').value);
  assert.equal(worksheet.format,'SKANDI_VOY_LOCALIZATION_SOURCE_V1');assert.equal(worksheet.status,'TRANSLATION_PENDING');assert.equal(worksheet.sourceLanguage,'EN');assert.equal(worksheet.targetLanguage,'SV');assert.equal(worksheet.issueRevision,1);
  assert.ok(worksheet.units.some(unit=>unit.sourceText==='A useful paragraph'&&unit.pageId===page.pageId&&unit.blockIndex===0));
  assert.ok(worksheet.units.every(unit=>unit.translation===''&&unit.reviewStatus==='PENDING'));
  assert.doesNotMatch(JSON.stringify(worksheet),/PRIVATE|999 USD|example\.test|\/destinations/);
  assert.equal(sent.filter(message=>message.type==='VOY_TRANSLATION_PACKAGE_REQUEST').length,0);
  let downloaded;w.URL.createObjectURL=blob=>{downloaded=blob;return 'blob:synthetic'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
  d.querySelector('[data-action="download-localization"]').click();assert(downloaded);assert.match(d.getElementById('voyLocalizationStatus').textContent,/Download requested/);
  receive({issues:[issue],pages:[{...page,body:'Changed saved body',updatedAt:'2026-12-14T12:01:00.000Z'}],articles:[],assets:[]});
  assert.equal(d.getElementById('voyLocalizationJson'),null);assert.match(d.getElementById('voyLocalizationStatus').textContent,/changed/);
  assert.deepEqual(errors,[]);
});
test('localization blocks unsaved builder changes and missing page numbers',t=>{
  const {w,d,sent,errors}=editor(t,[fixture('feature')]);
  d.getElementById('pageBody').value='Unsaved text';d.getElementById('pageBody').dispatchEvent(new w.Event('input',{bubbles:true}));
  d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="quality"]').click();
  for(const [id,value] of [['voyLocaleSource','EN'],['voyLocaleTarget','FI']]){const select=d.getElementById(id);select.value=value;select.dispatchEvent(new w.Event('change',{bubbles:true}))}
  assert.equal(d.querySelector('[data-action="translate-package"]').disabled,true);
  assert.equal(d.getElementById('voyLocalizationJson'),null);assert.equal(sent.filter(message=>message.type==='VOY_TRANSLATION_PACKAGE_REQUEST').length,0);assert.deepEqual(errors,[]);
});

function localReviewFixture(t){
  const stamp='2026-12-14T12:00:00.000Z';
  const issue={issueId:'test-issue',title:'Test issue',edition:'Winter edition',publishStatus:'DRAFT',revision:1,updatedAt:stamp};
  const page={...fixture('feature'),revision:2,updatedAt:stamp};
  const e=editor(t,[page]),{w,d}=e;
  const receive=(pages=[page],issues=[issue])=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type:'VOY_ADMIN_BOOTSTRAP_RESULT',payload:{issues,pages,articles:[],assets:[]}}}));
  receive();d.querySelector('[data-module="review"]').click();d.querySelector('[data-panel="quality"]').click();
  const click=action=>d.querySelector('[data-action="'+action+'"]').click();
  const input=(id,value)=>{const field=d.getElementById(id);field.value=value;field.dispatchEvent(new w.Event('input',{bubbles:true}))};
  for(const [id,value] of [['voyLocaleSource','EN'],['voyLocaleTarget','SV']]){const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}))}
  click('translate-package');
  const source=JSON.parse(d.getElementById('voyLocalizationJson').value);
  const importJson=value=>{input('voyLocalizationImport',typeof value==='string'?value:JSON.stringify(value));click('import-localization')};
  const reviewJson=()=>{click('select-localization-review');return JSON.parse(d.getElementById('voyLocalizationReviewJson').value)};
  return {...e,issue,page,source,receive,click,input,importJson,reviewJson};
}

test('localization imports only exact saved source units, resets imported review, edits and exports local review without writing records',t=>{
  const {w,d,sent,errors,source,click,input,importJson,reviewJson}=localReviewFixture(t);
  const incoming=JSON.parse(JSON.stringify(source));incoming.status='LOCAL_REVIEW_COMPLETE';
  for(const unit of incoming.units){unit.translation='Svensk text '+unit.path;unit.reviewStatus='REVIEWED_LOCALLY'}
  incoming.units.reverse();const before=sent.length;importJson(incoming);
  assert.match(d.getElementById('voyLocalizationStatus').textContent,/All review markings are pending/);
  let result=reviewJson();assert.equal(result.status,'LOCAL_REVIEW_IN_PROGRESS');assert(result.units.every(unit=>unit.reviewStatus==='PENDING'));assert.equal(result.units[0].path,source.units[0].path);
  click('localization-review-unit');assert.equal(reviewJson().units[0].reviewStatus,'REVIEWED_LOCALLY');
  input('voyLocalizationTranslation','Ändrad text <img src=x onerror=alert(1)>');
  result=reviewJson();assert.equal(result.units[0].reviewStatus,'PENDING');assert.match(result.units[0].translation,/Ändrad text/);assert.equal(d.querySelector('.voy-local-review img'),null);
  for(let i=0;i<source.units.length;i++){click('localization-review-unit');if(i<source.units.length-1)click('localization-next')}
  result=reviewJson();assert.equal(result.status,'LOCAL_REVIEW_COMPLETE');assert(result.units.every(unit=>unit.reviewStatus==='REVIEWED_LOCALLY'));
  let downloaded;w.URL.createObjectURL=blob=>{downloaded=blob;return 'blob:review'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
  click('download-localization-review');assert(downloaded);assert.match(d.getElementById('voyLocalizationStatus').textContent,/Download requested/);
  assert.equal(JSON.parse(d.getElementById('voyLocalizationJson').value).units[0].translation,'');
  assert.equal(sent.slice(before).filter(message=>/SAVE|PUBLISH|TRANSLATION_PACKAGE/.test(message.type)).length,0);
  assert.doesNotMatch(w.localStorage.getItem('SKANDI_MEDIA_CONTROL_UI_V1')||'',/Ändrad text|Svensk text/);assert.deepEqual(errors,[]);
});

test('localization rejects tampered, duplicate, stale and malformed worksheets without replacing existing target text',t=>{
  const {d,errors,source,input,importJson,reviewJson}=localReviewFixture(t);
  input('voyLocalizationTranslation','Keep this translation');
  const cases=[
    value=>{value.units[0].sourceText='Different text'},
    value=>{value.units[0].translation={html:'bad'}},
    value=>{value.units[0].reviewStatus='APPROVED'},
    value=>{value.units[1]=value.units[0]},
    value=>{value.units.pop()},
    value=>{value.issueRevision+=1},
    value=>{value.targetLanguage='FI'},
    value=>{value.extra='unexpected'},
    value=>{value.status='STALE_SOURCE'}
  ];
  for(const tamper of cases){const incoming=JSON.parse(JSON.stringify(source));tamper(incoming);importJson(incoming);assert.equal(reviewJson().units[0].translation,'Keep this translation');assert.notEqual(d.getElementById('voyLocalizationImport').value,'')}
  importJson('{invalid');assert.match(d.getElementById('voyLocalizationStatus').textContent,/Invalid worksheet JSON/);assert.equal(reviewJson().units[0].translation,'Keep this translation');assert.deepEqual(errors,[]);
});

test('a saved version change invalidates local review and retains stale recovery text without enabling publication or import',t=>{
  const {d,errors,page,receive,click,input,source,importJson}=localReviewFixture(t);
  input('voyLocalizationTranslation','Retain this unfinished translation');click('localization-review-unit');
  receive([{...page,revision:page.revision+1,updatedAt:'2026-12-14T12:02:00.000Z'}]);
  assert.equal(d.getElementById('voyLocalizationJson'),null);assert.equal(d.querySelector('[data-action="download-localization-review"]'),null);assert.equal(d.querySelector('[data-action="import-localization"]'),null);
  const recovery=JSON.parse(d.getElementById('voyLocalizationRecovery').value);assert.equal(recovery.status,'STALE_SOURCE');assert.equal(recovery.units[0].translation,'Retain this unfinished translation');
  click('translate-package');importJson(source);assert.match(d.getElementById('voyLocalizationStatus').textContent,/does not match|modified/);assert.deepEqual(errors,[]);
});

test('localization requires saved issue and page version stamps, and preserves work when replacement is cancelled',t=>{
  const {w,d,page,receive,click,input,reviewJson,issue,errors}=localReviewFixture(t);
  input('voyLocalizationTranslation','Keep text');w.confirm=()=>false;click('translate-package');assert.equal(reviewJson().units[0].translation,'Keep text');
  const target=d.getElementById('voyLocaleTarget');target.value='FI';target.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(target.value,'SV');assert.equal(reviewJson().units[0].translation,'Keep text');
  w.confirm=()=>true;receive([{...page,updatedAt:undefined}],[issue]);click('translate-package');assert.match(d.getElementById('voyLocalizationStatus').textContent,/version stamps/);assert.equal(d.getElementById('voyLocalizationJson'),null);assert(d.getElementById('voyLocalizationRecovery'));assert.deepEqual(errors,[]);
});
