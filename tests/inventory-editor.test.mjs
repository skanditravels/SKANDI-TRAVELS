import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {inventoryVerificationFields, requiredPublicationFields, applyFieldVerification} from '../src/backend/SKANDI_CORE/inventoryFieldVerification.js';
import * as routes from '../src/public/siteMap.js';
import * as media from '../src/public/inventoryMedia.js';

const {parse}=createRequire(new URL('../scripts/package.json',import.meta.url))('acorn');
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const editor=read('altea-embeds/inventory-control/skandi-inventory-control.js');
const backend=read('src/backend/SKANDI_CORE/inventory.js');
const api=vm.createContext({window:{},...routes,...media,URLSearchParams,URL,
  text:v=>String(v??''),array:v=>Array.isArray(v)?v:[],object:v=>v||{},
  upper:v=>String(v??'').toUpperCase(),MASTER_TYPES:new Set(['HOTEL','COUNTRY'])});
function load(source,names){
  const nodes=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body;
  for(const name of names){
    const node=nodes.find(n=>n.id?.name===name||n.declarations?.some(d=>d.id.name===name));
    assert.ok(node,name);
    vm.runInContext(source.slice(node.start,node.end),api);
  }
}
load(editor,['normalizeMedia','isSupplierMedia','isReferenceMediaDefault','mediaWithLibraryAsset',
  'inventoryMediaPlacementDuplicates','roomOrderLocked','applyPhotoSequence','roomPhotoCandidate','renamePhysicalRoom','renameRoomWithPhotos','roomMediaLink','roomMediaMatches','roomMediaRows','withRoomLink','updateRoomPhotos',
  'inventorySelectMatches','keyToken','smartTextType','RELATION_TYPES','GEOGRAPHY','COMPANY_TYPES','REFERENCE_LOCATIONS',
  'normalizeRelation','multipleInventoryRelations','allowedHierarchyTypes','eligibleRelatedRecords','addRelatedRecords']);
load(editor,['validateRoomPhotoLinks','validateEditorChanges']);
load(backend,['validateInventoryFields','validatePhysicalRooms']);
vm.runInContext(read('altea-embeds/inventory-control/skandi-inventory-workspace.js'),api);
vm.runInContext(read('src/public/destinationContent.js').replace(/^import .+;$/gm,'').replace(/^export /gm,''),api);
const {normalizeRoom}=api.createDestinationContent(()=>[]);
const asset=id=>({id,visibility:'PUBLIC',assetType:'IMAGE',publicUrl:'https://example.test/'+id+'.jpg',altText:id});
const draft=()=>({record:{entityType:'HOTEL',details:{rooms:[{name:'Suite',code:'ST'},{id:'twin',name:'Twin',code:'T'}]}},media:[],bundleRevision:'original'});
const edit=(d,action,n=0)=>api.updateRoomPhotos(d,n,action,()=> 'first');

test('physical room gallery supports independent covers, captions, attachment, sorting and detach',()=>{
  const before=draft();
  const d=edit(before,{assets:[asset('a'),asset('b'),asset('a'),{...asset('private'),visibility:'PRIVATE'},{...asset('bad'),assetType:'VIDEO'}]});
  assert.equal(before.media.length,0);
  assert.equal(d.media.length,2);
  assert.equal(d.record.details.rooms[0].id,'first');
  const moved=edit(d,{index:1,to:0});
  const captioned=edit(moved,{index:1,field:'caption',value:'View'});
  const shared=edit(captioned,{assets:[asset('b')]},1);
  assert.equal(shared.media.length,3);
  assert.equal(api.inventoryMediaPlacementDuplicates(shared.media).length,0);
  assert.equal(shared.bundleRevision,'original');
  assert.doesNotThrow(()=>api.validateRoomPhotoLinks(shared.record,shared.media));
  const [one,two]=shared.record.details.rooms;
  const room=normalizeRoom(one,shared.media);
  assert.equal(room.image,asset('b').publicUrl);
  assert.equal(room.gallery[0].caption,'View');
  assert.equal(room.gallery[1].url,asset('a').publicUrl);
  assert.equal(normalizeRoom(two,shared.media).gallery.length,1);
  assert.throws(()=>api.validateRoomPhotoLinks({details:{rooms:[one,{id:'other',code:'first'}]}},[shared.media[0]]),/one room/);
  const detached=edit(shared,{index:1,detach:true});
  assert.equal(detached.media[1].assetId,'b');
  assert.equal(detached.media[1].payload.roomLink,'');
  assert.equal(normalizeRoom(one,detached.media).image,asset('a').publicUrl);
  assert.equal(normalizeRoom(two,detached.media).image,asset('b').publicUrl);
  assert.equal(edit(detached,{index:2,detach:true}),detached);
});

test('legacy selling links remain intact and supplier or inactive images cannot be reassigned',()=>{
  const d=draft();
  d.record.details.sellingRooms=[{id:'sale',physId:'ST'}];
  d.media=[{url:asset('a').publicUrl,payload:{room_link:'sale'}},
    {url:asset('b').publicUrl,role:'GALLERY',sortOrder:24,payload:{credit:'retained'}},
    {url:asset('c').publicUrl,source:'SUPPLIER'},{url:asset('d').publicUrl,active:false}];
  const linked=edit(d,{existing:[1,2,3]});
  assert.equal(linked.media[0].payload.room_link,'sale');
  assert.equal(linked.media[1].sortOrder,24);
  assert.equal(linked.media[1].payload.credit,'retained');
  assert.equal(linked.media[2].payload.roomLink,undefined);
  assert.equal(linked.media[3].payload.roomLink,undefined);
  assert.equal(normalizeRoom(linked.record.details.rooms[0],linked.media,d.record.details.sellingRooms).gallery.length,2);
});

test('room image links require a unique physical room and a valid image',()=>{
  const d=edit(draft(),{assets:[asset('a')]});
  const bad=payload=>api.validateRoomPhotoLinks(d.record,[{payload:{...d.media[0].payload,...payload}}]);
  assert.throws(()=>bad({roomLink:'missing'}),/one room/);
  assert.throws(()=>api.validateRoomPhotoLinks(d.record,[{...d.media[0],mediaType:'VIDEO'}]),/one room/);
  d.record.details.rooms.push({id:'first'});
  assert.throws(()=>bad({}),/one room/);
});

test('published flat room links and order match the editor without private metadata',()=>{
  const d=edit(draft(),{assets:[asset('one'),asset('two')]});
  d.media[0].sortOrder=100;
  d.media[1].sortOrder=100;
  const changed=edit(d,{index:1,to:0});
  const publicPhotos=changed.media.map(row=>({url:row.url,roomLink:row.payload.roomLink,sort_order:row.sortOrder}));
  const room=normalizeRoom(changed.record.details.rooms[0],publicPhotos);
  assert.equal(room.image,asset('two').publicUrl);
  assert.equal(room.gallery.length,2);
  assert.equal(normalizeRoom({id:'other'},publicPhotos).gallery.length,0);
  d.media[0].isPrimary=true;
  assert.equal(edit(d,{index:1,to:0}),d);
});

test('countries use structural validation while retaining only server-owned historical evidence',()=>{
  assert.deepEqual(inventoryVerificationFields('COUNTRY'),[]);
  assert.deepEqual(requiredPublicationFields('COUNTRY'),[]);
  assert.ok(requiredPublicationFields('HOTEL').length);
  const old={publication:{fieldVerification:{name:{verifiedBy:'original'}}}};
  const rec={entityType:'COUNTRY',publication:{fieldVerification:{name:{verifiedBy:'client'}}}};
  assert.deepEqual(applyFieldVerification(rec,old,null).publication.fieldVerification,old.publication.fieldVerification);
  assert.throws(()=>applyFieldVerification(rec,old,{fields:['name']}),/Countries use ISO/);
  assert.throws(()=>api.validateInventoryFields({...rec,code:'ABC'}),/ISO country/);
});

test('numeric field checks reject changed invalid values and preserve untouched historical values',()=>{
  const check=(details,previous={})=>api.validateEditorChanges({record:{entityType:'HOTEL',details}},{record:{details:previous}});
  assert.throws(()=>check({reviewCount:1.5}),/whole number/);
  assert.throws(()=>check({guestRating:6,guestRatingScale:5}),/five-point/);
  assert.throws(()=>check({minimumAge:21,maximumAge:12}),/minimum age/);
  assert.doesNotThrow(()=>check({guestRating:4.7,guestRatingScale:5,reviewCount:0}));
  assert.doesNotThrow(()=>check({reviewCount:'n/a'},{reviewCount:'n/a'}));
  assert.equal(api.smartTextType('contact.phoneNumber',''),'tel');
  assert.equal(api.smartTextType('details.roomLink',''),'text');
});

test('multi-linking skips duplicates and inactive targets while preserving external reference types',()=>{
  const rec={record:{entityType:'PACKAGE',id:'bundle'},relations:[{relationType:'HOTEL',targetEntityId:'a'}]};
  const records=['a','b','c','d'].map(id=>({id,entityType:'HOTEL',active:id!=='c',status:id==='d'?'ARCHIVED':'DRAFT'}));
  const d=api.addRelatedRecords(rec,records,'HOTEL',['a','b','c','d','b']);
  assert.equal(d.relations.length,2);
  assert.equal(d.relations[1].targetEntityId,'b');
  assert.equal(api.addRelatedRecords(d,records,'HOTEL',['b']),d);
  assert.equal(api.addRelatedRecords({...rec,record:{entityType:'COUNTRY'}},records,'HOTEL',['b']).relations.length,1);
  const airport=api.addRelatedRecords({record:{entityType:'AIRPORT'}},[{id:'carrier',entityType:'AIRLINE'}],'AIRLINE',['carrier']);
  assert.equal(airport.relations[0].targetRecordType,'AIRLINE');
  assert.equal(airport.relations[0].targetRecordId,'carrier');
});

test('filters preserve selected options and owner queries combine with category and queue',()=>{
  const list=[{label:'Åre',value:'SE'},{label:'Paris',value:'FR'},{label:'Oslo',value:'NO'}];
  assert.deepEqual(api.inventorySelectMatches(list,'are se','NO'),[list[0],list[2]]);
  const rows=['Nordics','Other',''].map(owner=>({owner,search:'hotel',record:{entityType:'HOTEL',status:'DRAFT'}}));
  const {queryRows}=api.window.SkandiInventoryWorkspace;
  assert.equal(queryRows(rows,{owner:'Nordics',queue:'Drafts',type:'HOTEL'})[0],rows[0]);
  assert.equal(queryRows(rows,{queue:'Unassigned'})[0],rows[2]);
});

test('renaming a legacy physical code does not lose its assigned photos',()=>{
  const d=draft();
  d.media=[{url:asset('a').publicUrl,payload:{room_link:'ST'},sortOrder:12},{role:'GALLERY',visibility:'PRIVATE',url:asset('hidden').publicUrl}];
  const renamed=api.renameRoomWithPhotos(d,0,'GS',()=> 'stable');
  assert.equal(renamed.media[0].payload.roomLink,'stable');
  assert.equal(d.record.details.rooms[0].code,'ST');
  assert.equal(renamed.media[0].sortOrder,12);
  assert.equal(normalizeRoom(renamed.record.details.rooms[0],renamed.media).image,asset('a').publicUrl);
  assert.equal(edit(renamed,{existing:[1]}),renamed);
});
