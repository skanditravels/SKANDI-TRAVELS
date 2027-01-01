import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const backend=name=>read('src/backend/SKANDI_CORE/'+name+'.js');
const run=(src,context,names)=>new Function(...Object.keys(context),
  src.replace(/^import\s+[^;]*;\s*$/gm,'').replace(/^export /gm,'')+'\nreturn {'+names+'};')(...Object.values(context));
const ui=read('altea-embeds/inventory-control/skandi-inventory-control.js');
const part=(src,start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const editor=run(part(ui,'function geographyAncestors(','function geographicParentChoices(')+part(ui,'const clone=v','function replaceDisplayMedia(')+
  part(ui,'function roomMediaLink(','function roomMediaRows(')+
  part(ui,'function validateRoomPhotoLinks(','function validateEditorChanges(')+
  part(ui,'function nuiteePropertyLink(','function NuiteePropertyImport('),{},
  'nuiteeParent,nuiteeChanges,nuiteeDraft,nuiteePropertyLink,nuiteeRooms,addNuiteePhoto,validateRoomPhotoLinks');
const hotelId='lp100';
const actor='11111111-1111-4111-8111-111111111111';
const key=randomBytes(32).toString('hex');
const secrets={getSecretValue:async name=>({value:name==='NUITEE_API_KEY'?'sandbox_fixture':key})};
const base={createHash,createCipheriv,createDecipheriv,randomBytes,secrets,elevate:f=>f,text:v=>String(v??'')};
const security=run(backend('bookingSecurity'),base,'encryptBookingData,decryptBookingData');
const photo=n=>'https://snaphotelapi.com/hotels/'+n+'.jpg';
const data={id:hotelId,name:'Sample Hotel',hotelDescription:'<b>Hotel</b> &amp; spa<script>ignore()</script>',
  hotelImportantInformation:'No parking',location:{latitude:0,longitude:-74},country:'us',zip:'10000',
  starRating:4,rating:8.6,reviewCount:300,hotelFacilities:['Pool','pool'],facilities:[{name:'Lift'}],
  checkinCheckoutTimes:{checkinStart:'04:00 PM',checkout:'12:30 AM'},
  hotelImages:[{url:photo(1)},{url:photo(2),defaultImage:true,caption:'Lobby'},{url:photo(2)},
    {url:'http://snaphotelapi.com/f.jpg'},{url:'https://snaphotelapi.com.invalid/photo.jpg'}],
  rooms:[{id:33,roomName:'Studio',maxOccupancy:3,maxChildren:2,maxAdults:2,
    description:'A studio',roomSizeSquare:33,roomSizeUnit:'m2',bedTypes:[{quantity:1,bedType:'King'}],
    roomAmenities:[{name:'Desk'}],photos:[{url:photo(3)}]}]};
const asset={id:'asset1',assetCode:'A1',publicUrl:'https://images.invalid/1.jpg',visibility:'PUBLIC',assetType:'IMAGE'};
function fixture(opts={}){
  const calls=[];
  const {nuiteeClient}=run(backend('nuiteeClient'),{...base,
    meteredNuitee:(live,op,identity,fn)=>{assert.equal(live,false);assert.equal(op,'search');if(opts.limit)throw Error('limit');return fn()},
    fetch:async(url,init)=>{
      calls.push(url);assert.equal(url,'https://api.liteapi.travel/v3.0/data/hotel?hotelId=lp100&language=en');
      assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.headers['X-API-Key'],'sandbox_fixture');
      return {ok:true,status:200,text:async()=>JSON.stringify({data:opts.data??data,sandbox:true})};
    }},'nuiteeClient');
  const https={get(url,cb){
    calls.push(url);const req=new EventEmitter();
    queueMicrotask(()=>{
      const res=new EventEmitter();res.headers={};res.statusCode=opts.redirect?302:200;
      res.destroy=()=>req.emit('close');cb(res);
      if(opts.redirect)return;
      res.emit('data',opts.bytes??Buffer.from('ffd8ff00112233445566778899aabbccffd9','hex'));
      res.emit('end');req.emit('close');
    });
    return req;
  }};
  const {previewNuiteeProperty,importNuiteePhoto}=run(backend('nuiteeProperty'),{...security,https,createHash,Buffer,
    prepareAssetUploadCore:async args=>{
      calls.push('prepare');assert.equal(args.libraryRoot,'HOTELS');assert.match(args.sha256,/^[0-9a-f]{64}$/);
      return opts.duplicate?{duplicate:true,exactDuplicates:[opts.duplicate]}:
        {requestId:'r',upload:{bucket:'skandi-public-assets',storagePath:'approved'}};
    },
    storageUploadBase64Object:async args=>{
      calls.push('upload');assert.equal(args.upsert,false);assert.equal(args.path,'approved');
      return {ok:true,sizeBytes:Buffer.from(args.dataBase64,'base64').length};
    },
    finalizeAssetUploadCore:async args=>{calls.push('finalize');assert.equal(args.requestId,'r');return {asset};}
  },'previewNuiteeProperty,importNuiteePhoto');
  return {calls,nuiteeClient,importNuiteePhoto,preview:async()=>previewNuiteeProperty(await nuiteeClient(),hotelId,actor)};
}

test('only an exact hotel ID uses the existing metered transport, mismatches and exhausted budgets fail closed',async()=>{
  const f=fixture(),client=await f.nuiteeClient();
  for(const value of ['Stockholm','lp123&x=2','lp12/3','acc_123',null])assert.throws(()=>client.hotelDetails(value),{code:'NUITEE_INVALID_ID'});
  assert.deepEqual(f.calls,[]);
  await assert.rejects(fixture({data:{...data,id:'lpother'}}).preview(),{code:'NUITEE_ID_MISMATCH'});
  const capped=fixture({limit:true});await assert.rejects(capped.preview(),/limit/);assert.deepEqual(capped.calls,[]);
});
test('hotel details and mapped rooms become bounded plain-text, typed editor values',async()=>{
  const f=fixture(),p=await f.preview();
  assert.equal(f.calls.length,1);assert.equal(p.mode,'sandbox');assert.equal(p.photos.length,3);
  assert.equal(p.skippedPhotos,2);assert.equal(p.photos[0].url,photo(2));assert.equal(p.photos[2].room,'33');
  assert.equal(p.content.fullDescription,'Hotel & spa');assert.equal(p.content.importantInformation,'No parking');
  assert.deepEqual(p.details.facilities,['pool','Lift']);assert.equal(p.details.latitude,0);assert.equal(p.details.countryName,'United States');
  assert.equal(p.details.checkinTime,'16:00');assert.equal(p.details.checkoutTime,'00:30');
  assert.equal(p.rooms[0].fields.maxGuests,3);assert.deepEqual(p.rooms[0].fields.features,['Desk']);
  assert.doesNotMatch(JSON.stringify(p),/sandbox_fixture|<script|ignore/i);
});
test('actor-bound tickets reject other staff, substitution, expired photos, unsafe redirects and invalid image bytes',async()=>{
  const f=fixture(),p=await f.preview(),{ticket}=p.photos[0];
  const fail={code:'NUITEE_IMAGE_EXPIRED'};
  await assert.rejects(f.importNuiteePhoto(ticket,'other'),fail);
  await assert.rejects(f.importNuiteePhoto({url:photo(1)},actor),fail);
  await assert.rejects(f.importNuiteePhoto({...ticket,ciphertext:'bad'},actor),fail);
  const payload=await security.decryptBookingData(ticket);
  await assert.rejects(f.importNuiteePhoto(await security.encryptBookingData({...payload,expires:1}),actor),fail);
  assert.equal(f.calls.length,1);
  for(const opts of [{redirect:true},{bytes:Buffer.from('<svg>untrusted</svg>')}]){
    const g=fixture(opts);await assert.rejects(g.importNuiteePhoto(ticket,actor),{code:'NUITEE_IMAGE_FAILED'});
    assert.deepEqual(g.calls,[photo(2)]);
  }
});
test('photos pass through the Asset Library and reuse only eligible public images',async()=>{
  const f=fixture(),p=await f.preview(),{ticket}=p.photos[0];
  const got=await f.importNuiteePhoto(ticket,actor);
  assert.equal(got.asset.id,asset.id);assert.equal(got.key,p.photos[0].key);
  assert.deepEqual(f.calls.slice(1),[photo(2),'prepare','upload','finalize']);
  const reused=fixture({duplicate:asset});await reused.importNuiteePhoto(ticket,actor);
  assert.deepEqual(reused.calls,[photo(2),'prepare']);
  for(const duplicate of [{...asset,visibility:'PRIVATE'},{...asset,studio:{rights:'Restricted'}},{...asset,studio:{expiry:'2001-01-01'}}])
    await assert.rejects(fixture({duplicate}).importNuiteePhoto(ticket,actor),{code:'NUITEE_IMAGE_RIGHTS'});
});


test('link and refresh preserve edits, sales, room identities, other languages, catalog and gallery',async()=>{
  const p=await fixture().preview();
  let i=0;
  const makeId=()=>String(++i);
  const draft={record:{entityType:'HOTEL',status:'DRAFT',customerVisible:false,details:{}},media:[],localizedContent:[]};
  const defaults=d=>new Set([...editor.nuiteeChanges(d,p).filter(c=>c.empty).map(c=>c.path),'room:33']);
  const {next,links}=editor.nuiteeDraft(draft,p,defaults(draft),makeId);
  assert.equal(draft.record.name,undefined);assert.equal(next.record.name,p.name);
  assert.equal(next.record.status,'DRAFT');assert.equal(next.record.customerVisible,false);
  assert.equal(next.record.details.channels[0].propId,hotelId);
  assert.equal(next.record.details.guestRatingScale,10);
  assert.equal(next.record.details.rooms[0].children,2);
  assert.equal(next.record.details.rooms[0].bedType,'1 King');
  assert.equal(editor.addNuiteePhoto(next,p.photos[0],links,asset),true);
  assert.equal(editor.addNuiteePhoto(next,p.photos[0],links,asset),false);
  assert.equal(editor.addNuiteePhoto(next,p.photos[2],links,asset),true);
  assert.equal(next.media[1].payload.roomLink,next.record.details.rooms[0].id);
  editor.validateRoomPhotoLinks(next.record,next.media);
  assert.doesNotMatch(JSON.stringify(next),/snaphotelapi|ciphertext|ticket/);
  next.record.id='saved';next.record.name='Local name';next.record.details.rooms[0].name='Edited room';
  next.record.details.rooms[0].maxGuests=4;next.record.details.skandiRating=5;
  next.record.details.sellingRooms=[{id:'sell',physId:links.get('33')}];
  next.record.details.hotelInventoryMode='REQUEST_ONLY';next.record.commercial={currency:'SEK'};
  next.localizedContent[0].fullDescription='Edited copy';next.localizedContent.push({language:'SV',title:'Svenska'});
  next.catalog={catalogType:'SKANDI_COLLECTION',partnerTier:'SIGNATURE'};
  assert.deepEqual(editor.nuiteeDraft(next,p,defaults(next),makeId).next,next);
  const picked=defaults(next);picked.add('en.fullDescription');
  const changed=editor.nuiteeDraft(next,p,picked,makeId).next;
  assert.equal(changed.localizedContent[0].fullDescription,p.content.fullDescription);
  assert.equal(changed.record.name,'Local name');
});
test('ambiguous room matches, an inactive link and conflicting active properties are not silently adopted',async()=>{
  const p=await fixture().preview();
  assert.throws(()=>editor.nuiteePropertyLink({channels:[{provider:'NUITEE',propId:'lpother'}]},hotelId),/active/);
  assert.throws(()=>editor.nuiteePropertyLink({channels:[{provider:'NUITEE',active:false,propId:hotelId}]},hotelId),/active/);
  assert.equal(editor.nuiteeRooms({rooms:[{name:'studio'},{name:'Studio'}]},p)[0].blocked,true);
  assert.equal(editor.nuiteeRooms({rooms:[{name:'Studio'}]},p)[0].suggest,false);
});
test('staff dispatcher verifies write access, revision and duplicate IDs before lookup or transfer',async()=>{
  let actorIdValue=actor,existing=[],calls=0;
  const code=part(backend('inventory'),'async function nuiteeInventoryActor','// Bind both the target account');
  const api=run(code,{
    actorId:()=>actorIdValue,requireInventoryAccess:async access=>assert.deepEqual(access,{write:true}),
    isUuid:id=>id===actor,inventoryBundleRevision:()=>1,inventoryConcurrentEdit:()=>new Error('stale'),
    readInventoryWriteSnapshot:async()=>({primary:{entity_type:'HOTEL'}}),selectAllPaged:async()=>existing,array:x=>x||[],
    nuiteeClient:async()=>({}),previewNuiteeProperty:async()=>calls++,importNuiteePhoto:async()=>calls++
  },'inventoryNuiteePropertyCore,inventoryNuiteePhotoCore');
  actorIdValue=null;
  await assert.rejects(api.inventoryNuiteePhotoCore({}),/ACCESS_DENIED/);
  await assert.rejects(api.inventoryNuiteePropertyCore({hotelId}),/ACCESS_DENIED/);
  actorIdValue=actor;
  await assert.rejects(api.inventoryNuiteePropertyCore({hotelId,id:actor,bundleRevision:0}),/stale/);
  existing=[{id:'different',code:'A',channels:[{provider:'NUITEE',propId:hotelId}]}];
  await assert.rejects(api.inventoryNuiteePropertyCore({hotelId}),/NUITEE_HOTEL_LINKED/);
  assert.equal(calls,0);existing=[];
  await api.inventoryNuiteePropertyCore({hotelId,id:actor,bundleRevision:1});assert.equal(calls,1);
  for(const type of ['INVENTORY_V9_NUITEE_PHOTO','INVENTORY_V9_NUITEE_PROPERTY']){
    assert.ok(backend('inventory.web').includes('action("'+type+'_RESULT"'));assert.ok(ui.includes('request("'+type+'"'));
  }
});


test('only a unique active city under the same SKANDI country can be suggested for a new hotel',()=>{
  const places=[{id:'SE',entityType:'COUNTRY',name:'Sweden'},{id:'STO',parentEntityId:'SE',entityType:'CITY',name:'Stockholm'}];
  const info={countryName:'Sweden',city:'Stockholm'};
  assert.equal(editor.nuiteeParent({},info,places)?.id,'STO');
  assert.equal(editor.nuiteeParent({id:'saved'},info,places),null);
  assert.equal(editor.nuiteeParent({parentEntityId:'local'},info,places),null);
  assert.equal(editor.nuiteeParent({},info,[...places,{...places[1],id:'STH'}]),null);
  assert.equal(editor.nuiteeParent({},{...info,countryName:'United States'},places),null);
});
