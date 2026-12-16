import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {SITE_MAP} from '../src/public/siteMap.js';
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
test('public presentation exposes only explicitly published Store promotion metadata on Home',async()=>{
 const make=(d)=>({entity_type:'banner',data:{scope:'WEBSITE',presentationKind:'MEDIA_SLOT',pagePath:'/',slotId:'home-store-ad',status:'PUBLISHED',published:true,assetUrl:'https://example.test/ad.webp',promotionType:'OFFER',promotionHeadline:'Offer',...d}});
 let records=[make({promotionStart:'2026-12-01',promotionEnd:'2026-12-31',promotionProductId:'bag-123',internalNotes:'private draft notes'})];
 const ctx=vm.createContext({SITE_MAP,restRequest:async({table})=>table==='organizations'?[{id:'org'}]:records,getPublishedWebsiteDesignCore:async()=>null});
 vm.runInContext((await read('src/backend/SKANDI_CORE/presentation.js')).replace(/^import .*;$/gm,'').replace(/^export /gm,''),ctx);
 let p=await ctx.getPublicPagePresentationCore({path:'/'});
 assert.equal(p.mediaSlots[0].promotion.type,'OFFER');assert.equal(p.mediaSlots[0].promotion.productId,'bag-123');
 assert.equal(p.mediaSlots[0].promotion.internalNotes,undefined);
 assert.equal((await ctx.getPublicPagePresentationCore({path:'/flights'})).mediaSlots.length,0);
 for(const bad of [{status:'READY',published:false},{status:'DRAFT',published:true},{promotionStart:'2026-02-30'},{promotionStart:'2026-12-31',promotionEnd:'2026-12-01'},{promotionType:'UNKNOWN'}]){
  records=[make(bad)];assert.equal((await ctx.getPublicPagePresentationCore({path:'/'})).mediaSlots.length,0);
 }
 records=[make({promotionType:'OFF',promotionHeadline:'',assetUrl:''})];assert.equal((await ctx.getPublicPagePresentationCore({path:'/'})).mediaSlots[0].promotion.type,'OFF');
});
test('Flights keeps the original form and dedicated visual identity',async()=>{
 const html=await read('skandi-embeds/flights/skandi-flights.html'),css=await read('skandi-embeds/flights/skandi-flights.css');
 assert.match(html,/class="flight-identity"/);assert.match(html,/class="flight-ticket-heading"/);assert.match(html,/data-route="flightStatus"/);
 for(const id of ['flight-from','flight-to','flight-date-picker','flight-submit','flight-class'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(css,/\.flights-hero\{background:#1d2244;display:grid/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
});

test('Staff Home uses existing published intranet images only as fallback for its two registered slots',async()=>{
 const make=(pagePath,slotId,assetUrl,extra={})=>({entity_type:'banner',data:{scope:'WEBSITE',presentationKind:'MEDIA_SLOT',pagePath,slotId,status:'PUBLISHED',assetUrl,...extra}});
 const old='/riaintra/success-factors';
 const records=[make(old,'riaintra-welcome','https://example.test/old.jpg'),make(old,'riaintra-team','https://example.test/team.jpg'),make(old,'unrelated','https://example.test/unrelated.jpg'),make(SITE_MAP.staffHome,'riaintra-welcome','https://example.test/new.jpg')];
 const ctx=vm.createContext({SITE_MAP,restRequest:async({table})=>table==='organizations'?[{id:'org'}]:records,getPublishedWebsiteDesignCore:async()=>null});
 vm.runInContext((await read('src/backend/SKANDI_CORE/presentation.js')).replace(/^import .*;$/gm,'').replace(/^export /gm,''),ctx);
 const p=await ctx.getPublicPagePresentationCore({path:SITE_MAP.staffHome});
 assert.equal(p.mediaSlots.length,2);
 assert.equal(p.mediaSlots.find(x=>x.slotId==='riaintra-welcome').assetUrl,'https://example.test/new.jpg');
 assert.equal(p.mediaSlots.find(x=>x.slotId==='riaintra-team').assetUrl,'https://example.test/team.jpg');
 assert.equal((await ctx.getPublicPagePresentationCore({path:SITE_MAP.successFactors})).mediaSlots.length,0);
});
