import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
test('public presentation exposes only explicitly published Store promotion metadata on Home',async()=>{
 const make=(d)=>({entity_type:'banner',data:{scope:'WEBSITE',presentationKind:'MEDIA_SLOT',pagePath:'/',slotId:'home-store-ad',status:'PUBLISHED',published:true,assetUrl:'https://example.test/ad.webp',promotionType:'OFFER',promotionHeadline:'Offer',...d}});
 let records=[make({promotionStart:'2026-12-01',promotionEnd:'2026-12-31',promotionProductId:'bag-123',internalNotes:'private draft notes'})];
 const ctx=vm.createContext({restRequest:async({table})=>table==='organizations'?[{id:'org'}]:records,getPublishedWebsiteDesignCore:async()=>null});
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
