import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {inventory} from '../scripts/lib/inventory.mjs';
import {compilePage} from '../scripts/lib/compile.mjs';
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM}=require('jsdom');const root=fileURLToPath(new URL('..',import.meta.url));
const {rows}=await inventory(root);
async function mount(key,part){const dom=new JSDOM(await compilePage(root,rows.find(r=>r.key===key)),{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window,sent=[];w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.postMessage=m=>sent.push(m);w.eval(w.document.querySelector(`script[data-skandi-part="${part}"]`).textContent);return {dom,w,d:w.document,sent,receive:(type,payload)=>w.dispatchEvent(new w.MessageEvent('message',{source:w,data:{source:'SKANDI_WIX_PARENT',type,payload}}))}}
test('Store baggage calculator compares entered limits and its dialog closes',async()=>{const {dom,d}=await mount('theStore','the-store');d.getElementById('cabinSizerBtn').click();assert.equal(d.getElementById('cabinSizerModal').getAttribute('aria-hidden'),'false');for(const [id,value] of Object.entries({bagLength:50,bagWidth:40,bagHeight:20,allowLength:55,allowWidth:35,allowHeight:25}))d.getElementById(id).value=value;d.getElementById('checkBagFitBtn').click();assert.match(d.getElementById('bagFitResult').textContent,/larger/);d.getElementById('closeCabinSizerBtn').click();assert.equal(d.getElementById('cabinSizerModal').getAttribute('aria-hidden'),'true');dom.window.close()});
test('DocuNet displays only returned documents and waits for a confirmed acknowledgement',async()=>{const {dom,d,sent,receive}=await mount('docunet','docunet');assert(sent.some(m=>m.type==='DOCUNET_READY'));receive('DOCUNET_BOOTSTRAP_RESULT',{documents:[{id:'doc-1',title:'Test manual',code:'TST',requiresAcknowledgement:true,revision:'2',revisionId:'rev-2'}]});assert(sent.some(m=>m.type==='DOCUNET_OPEN_DOCUMENT'&&m.payload.documentId==='doc-1'));assert.equal(d.getElementById('ackBtn').disabled,true);receive('DOCUNET_DOCUMENT_ACCESS_RESULT',{documentId:'doc-1',revisionId:'rev-2',signedUrl:'https://example.test/storage/v1/object/sign/docunet-controlled/signed.pdf?token=test',expiresIn:600,revision:'2',requiresAcknowledgement:true});assert(d.querySelector('iframe.live-pdf'));const ack=d.getElementById('ackBtn');ack.click();assert(sent.some(m=>m.type==='DOCUNET_ACKNOWLEDGE'&&m.payload.revisionId==='rev-2'));assert.equal(ack.disabled,true);receive('DOCUNET_ACKNOWLEDGE_RESULT',{ok:true,documentId:'doc-1',revisionId:'rev-1',acknowledgedAt:'old'});assert.equal(ack.disabled,true);receive('DOCUNET_ACKNOWLEDGE_RESULT',{ok:false,documentId:'doc-1',revisionId:'rev-2'});assert.equal(d.getElementById('ackBtn').disabled,false);dom.window.close()});
test('Store Control compact menu opens the existing products panel',async()=>{const {dom,d}=await mount('storeControl','store-control');const menu=d.getElementById('storeControlSections');assert.equal(menu.open,false);menu.open=true;d.querySelector('[data-panel="products"]').click();assert.equal(menu.open,false);assert(d.getElementById('panel-products').classList.contains('active'));dom.window.close()});
test('Store kit sends items sequentially and stops on a failed cart update',async()=>{const {dom,w,d,sent,receive}=await mount('theStore','the-store');receive('STOREFRONT_PRODUCTS',{products:[{id:'bag',name:'Luggage bag',price:{amount:'25',currency:'USD'}},{id:'pillow',name:'Travel pillow',price:{amount:'10',currency:'USD'}}],categories:[]});const first=d.querySelector('[data-kit-slot="slot1"]');first.value='bag';first.dispatchEvent(new w.Event('change',{bubbles:true}));const second=d.querySelector('[data-kit-slot="slot2"]');second.value='pillow';second.dispatchEvent(new w.Event('change',{bubbles:true}));sent.length=0;d.getElementById('addKitToBagBtn').click();assert.equal(sent.filter(m=>m.type==='STOREFRONT_ADD_TO_CART').length,1);assert.equal(sent.at(-1).payload.productId,'bag');receive('STOREFRONT_CART_UPDATED',{action:'added',productId:'bag',cart:{lineItems:[]}});await new Promise(resolve=>setTimeout(resolve,5));assert.equal(sent.filter(m=>m.type==='STOREFRONT_ADD_TO_CART').length,2);receive('STOREFRONT_ERROR',{stage:'STOREFRONT_ADD_TO_CART',message:'Unavailable'});assert.match(d.getElementById('status').textContent,/1 item\(s\) were added/);assert.equal(d.getElementById('addKitToBagBtn').disabled,false);dom.window.close()});

test("a DocuNet reference opens only the requested assigned publication at the current revision",async t=>{
  for(const requested of ["doc-b","missing"]){
    const {dom,d,sent,receive}=await mount("docunet","docunet");
    t.after(()=>dom.window.close());
    receive("DOCUNET_BOOTSTRAP_RESULT",{openDocumentId:requested,documents:[
      {id:"doc-a",title:"First",revisionId:"a1"},{id:"doc-b",title:"Second",revisionId:"b2"}]});
    const opens=sent.filter(m=>m.type==="DOCUNET_OPEN_DOCUMENT");
    if(requested==="doc-b"){
      assert.equal(opens.length,1);
      assert.equal(opens[0].payload.documentId,"doc-b");
      assert.equal(opens[0].payload.revisionId,"b2");
    }else{
      assert.equal(opens.length,0);
      assert.match(d.getElementById("documentPage").textContent,/unavailable/);
    }
  }
});

test("DocuNet opens the preferred edition and changes only the PDF fragment when a reader switches",async t=>{
  const {dom,w,d,sent,receive}=await mount("docunet","docunet");
  t.after(()=>dom.window.close());
  receive("SKANDI_MASTER_CONFIG",{settings:{language:"sv-SE"}});
  receive("DOCUNET_BOOTSTRAP_RESULT",{openDocumentId:"doc",documents:[{id:"doc",title:"Handbook",revisionId:"v1",pages:7}]});
  const url="https://example.supabase.co/storage/v1/object/sign/docunet-controlled/handbook.pdf?token=short";
  receive("DOCUNET_DOCUMENT_ACCESS_RESULT",{documentId:"doc",revisionId:"v1",pages:7,signedUrl:url,
    preferredLanguage:"nb-NO",editionPages:{en:1,sv:3,no:5,fi:99}});
  const picker=d.querySelector("#docunetEdition");
  assert.equal(picker.options.length,3);assert.equal(picker.value,"no");
  assert.equal(d.querySelector(".docunet-open-pdf").href,url+"#page=5");
  const before=sent.length;
  picker.value="sv";picker.dispatchEvent(new w.Event("change",{bubbles:true}));
  assert.equal(d.querySelector(".docunet-open-pdf").href,url+"#page=3");
  assert.match(d.querySelector("iframe.live-pdf").src,/#page=3&/);
  assert.equal(sent.length,before);
});

test("DocuNet respects the site language without a staff preference and leaves older files on page one",async t=>{
  const {dom,d,receive}=await mount("docunet","docunet");
  t.after(()=>dom.window.close());
  receive("DOCUNET_BOOTSTRAP_RESULT",{openDocumentId:"guide",documents:[{id:"guide",title:"Guide",revisionId:"v1",pages:4}]});
  const url="https://example.supabase.co/storage/v1/object/sign/docunet-controlled/guide.pdf?token=short";
  const access={documentId:"guide",revisionId:"v1",pages:4,signedUrl:url};
  receive("DOCUNET_DOCUMENT_ACCESS_RESULT",{...access,editionPages:{en:1,sv:3}});
  receive("SKANDI_MASTER_CONFIG",{settings:{language:"sv-SE"}});
  assert.equal(d.querySelector("#docunetEdition").value,"sv");
  assert.equal(d.querySelector(".docunet-open-pdf").href,url+"#page=3");
  receive("DOCUNET_DOCUMENT_ACCESS_RESULT",access);
  assert.equal(d.querySelector("#docunetEdition"),null);
  assert.equal(d.querySelector(".docunet-open-pdf").href,url);
});
