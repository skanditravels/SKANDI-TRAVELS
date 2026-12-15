import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {parse}=require('acorn');
const read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
const raw=await read('src/backend/SKANDI_CORE/assets.js');
const core=raw.replace(/^import\s+[^;]+;\n/gm,'').replace(/^export /gm,'');
const id=n=>'13b7f361-f47e-4a28-93bf-'+String(n).padStart(12,'0');
function fixture(){
  let canManage=true;const calls=[],writes=[];
  const rows=Array.from({length:504},(_,n)=>({id:id(n),status:'ACTIVE',visibility:'PUBLIC',bucket:'skandi-public-assets',asset_type:'IMAGE',display_name:n===503?'Luleå winter hotel':'Unrelated '+n,original_name:'image.png',library_root:'HOTELS',library_folder:n===503?'Bodensia':'Other',tags:n===503?['collection:Scandinavia','snow']:[],width_px:1920,height_px:1080,updated_at:'2026-12-10T00:00:00Z',storage_path:'stable/'+n+'.png',public_url:'https://example.test/'+n+'.png'}));
  const context=vm.createContext({getStaffPortalSessionCore:async()=>({loggedIn:true,authorized:true,canManage,profile:{id:id(42)}}),restRequest:async req=>{
    calls.push(req);
    if(req.table==='platform_asset_usages')return [{asset_id:id(503),record_id:id(42),system:'Inventory Control',record_type:'HOTEL',usage_role:'HERO'}];
    if(req.table==='inventory_canonical_entities_v')return [{id:id(42),entity_type:'HOTEL',name:'Quality Hotel Bodensia',code:'BDN-H02',parent_entity_id:id(43)},{id:id(43),entity_type:'CITY',name:'Boden',code:'BDN'}];
    if(req.method==='PATCH'){
      writes.push(req);const i=rows.findIndex(r=>'eq.'+r.id===req.query.id&&'eq.'+r.updated_at===req.query.updated_at);if(i<0)return [];
      rows[i]={...rows[i],...req.body};return [rows[i]];
    }
    const data=req.query.id?rows.filter(r=>'eq.'+r.id===req.query.id):rows;
    return data.slice(Number(req.query.offset||0),Number(req.query.offset||0)+Number(req.query.limit||data.length));
  }});
  vm.runInContext(core+'\nthis.list=listAssetsCore;this.organize=organizeAssetsCore;this.details=getAssetDetailsCore;',context);
  return {context,calls,writes,rows,deny:()=>{canManage=false}};
}
test('DAM searches every eligible page before paginating, folds accents and preserves linked assets and collection tags',async()=>{
  const f=fixture();
  const r=await f.context.list({search:'lulea hotel',limit:1,workspace:true,contextRecordId:id(42)});
  assert.equal(r.total,1);assert.equal(r.hasMore,false);assert.equal(r.assets[0].id,id(503));
  assert.equal(r.assets[0].orientation,'Landscape');assert.equal(r.assets[0].relatedToRecord,true);
  assert.ok(r.assets[0].collections.includes('Scandinavia'));assert.ok(r.assets[0].collections.includes('Hotels & resorts'));
  assert.equal(f.calls.filter(x=>x.table==='platform_assets').length,2);
  assert.ok(r.assets[0].relatedInventory.some(x=>x.code==='BDN-H02'));
  const byCode=await f.context.list({search:'BDN-H02',workspace:true});assert.equal(byCode.total,1);assert.equal(byCode.assets[0].id,id(503));
  const empty=await f.context.list({search:'lulea airport'});assert.equal(empty.total,0);
});
test('same authorized bulk metadata action preserves original URLs, rejects stale writes and protects usage evidence',async()=>{
  const f=fixture(),r=f.rows[503];
  const update=await f.context.organize({assets:[{assetId:r.id,expectedUpdatedAt:r.updated_at,metadata:{tags:['collection:Winter','hotel'],altText:'Exterior',widthPx:2000,heightPx:1000,publicUrl:'bad',visibility:'PRIVATE'}}]});
  assert.equal(update.failures.length,0);assert.equal(update.assets[0].publicUrl,r.public_url);assert.equal(update.assets[0].orientation,'Landscape');
  assert.equal(f.writes[0].body.storage_path,undefined);assert.equal(f.writes[0].body.public_url,undefined);assert.equal(f.writes[0].body.visibility,undefined);
  const stale=await f.context.organize({assets:[{assetId:r.id,expectedUpdatedAt:r.updated_at,metadata:{tags:['stale']}}]});assert.equal(stale.failures[0].code,'ASSET_CHANGED_RELOAD');
  const details=await f.context.details({assetId:r.id});assert.equal(details.usageVisible,true);assert.equal(details.usages.length,1);
  f.deny();const restricted=await f.context.details({assetId:r.id});assert.equal(restricted.usageVisible,false);assert.equal(restricted.usages.length,0);
  await assert.rejects(f.context.organize({assets:[{assetId:r.id,metadata:{tags:['denied']}}]}),/ASSET_WRITE_ACCESS_DENIED/);
});
test('Inventory picker treats context as ranking, not an exact location restriction',async()=>{
  const source=await read('altea-embeds/inventory-control/skandi-inventory-control.js');
  const tree=parse(source,{ecmaVersion:'latest',sourceType:'module'});
  const extract=name=>{const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name===name);assert(n);return source.slice(n.start,n.end)};
  const ctx=vm.createContext({});
  vm.runInContext(['damText','damMatches','damScore','damDuplicates'].map(extract).join('\n')+'\nthis.score=damScore;this.matches=damMatches;this.duplicates=damDuplicates;',ctx);
  const linked={id:'a',displayName:'Luleå exterior',libraryRoot:'SKANDI',libraryFolder:'Other',relatedToRecord:true,tags:['hotel']},same={id:'b',displayName:'Hotel logo',libraryRoot:'HOTELS',libraryFolder:'Bodensia',category:'LOGO'};
  assert(ctx.score(linked,{libraryRoot:'HOTELS',libraryFolder:'Bodensia',category:'HERO'})>ctx.score(same,{libraryRoot:'HOTELS',libraryFolder:'Bodensia',category:'HERO'}));
  assert(ctx.matches(linked,'hotel lulea'));assert(!ctx.matches(linked,'airport lulea'));
  const duplicates=ctx.duplicates([{...linked,sha256:'abc'},{...same,sha256:'abc'}]);assert(duplicates.every(a=>a.isKnownDuplicate));
  assert.match(source,/workspace:true,contextRecordId:context\?\.contextRecordId/);
  assert.match(source,/INVENTORY_ASSET_ORGANIZE_BATCH/);
  const media=await read('riaintra-embeds/media-control/skandi-media-control.part-03.js');
  parse(media,{ecmaVersion:'latest',sourceType:'module'});
  assert.match(media,/MEDIA_CONTROL_ORGANIZE/);assert.match(media,/webkitdirectory/);
});

test('Inventory explorer derives immediate folder children without storage object paths',async()=>{
 const source=await read('altea-embeds/inventory-control/skandi-inventory-control.js');
 const tree=parse(source,{ecmaVersion:'latest',sourceType:'module'});
 const extract=name=>{const n=tree.body.find(x=>x.type==='FunctionDeclaration'&&x.id.name===name);assert(n);return source.slice(n.start,n.end)};
 const ctx=vm.createContext({});
 vm.runInContext(['damLocation','damFolderChildren'].map(extract).join('\n')+'\nthis.children=damFolderChildren;this.location=damLocation;',ctx);
 const rows=[{libraryRoot:'SKANDI',libraryFolder:'Logos',librarySubfolder:'ALTEA / App',storagePath:'unrelated/physical/file.png'},{libraryRoot:'SKANDI',libraryFolder:'Logos',librarySubfolder:'ALTEA'},{libraryRoot:'SKANDI',libraryFolder:'Logos'},{libraryRoot:'HOTELS',libraryFolder:'Stockholm'}];
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.children(rows,[]))),[['HOTELS',1],['SKANDI',3]]);
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.children(rows,['SKANDI','Logos']))),[['ALTEA',2]]);
 assert.deepEqual(Array.from(ctx.location(rows[0])),['SKANDI','Logos','ALTEA','App']);
 assert.match(source,/Choose existing destination/);
});
