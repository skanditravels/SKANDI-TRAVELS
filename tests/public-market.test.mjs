import vm from "node:vm";
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inventory } from '../scripts/lib/inventory.mjs';
import { compilePage } from '../scripts/lib/compile.mjs';

const require = createRequire(new URL('../scripts/package.json',import.meta.url));
const { JSDOM, VirtualConsole } = require('jsdom');
const root = fileURLToPath(new URL('../',import.meta.url));
const { rows } = await inventory(root);
const about = await compilePage(root, rows.find(row=>row.key==='about'));
const sv = { language:'SV', currency:'SEK' };
const en = { language:'EN', currency:'USD' };
const tick = () => new Promise(resolve=>setTimeout(resolve,10));

test('the market selector is compiled once for every supported public page, never for staff',async()=>{
  const publicPages=rows.filter(row=>row.family==='public'&&row.status==='COMPLETE SOURCE');
  assert.ok(publicPages.length>=36);
  for (const page of publicPages) {
    const html=await compilePage(root,page);
    const tag='<script data-skandi-part="market">';
    assert.equal(html.split(tag).length,2,page.key);
    assert.ok(html.indexOf(tag)<html.indexOf(`<script data-skandi-part="${page.slug}">`),page.key);
    if(page.chrome==='public')assert.match(html,/id="settingsBtn"/,page.key);
  }
  const staff=await compilePage(root,rows.find(row=>row.key==='uniformControl'));
  assert.doesNotMatch(staff,/data-skandi-part="market"/);
});

function fixture(t, {cached,blocked=false,chrome=true}={}) {
  const dom=new JSDOM(about,{runScripts:'outside-only',url:'https://example.test/',virtualConsole:new VirtualConsole()});
  const w=dom.window, doc=w.document, messages=[];
  t.after(()=>w.close());
  const parent={postMessage:m=>messages.push(JSON.parse(JSON.stringify(m)))};
  Object.defineProperty(w,'parent',{value:parent});
  w.__SKANDI_SHELL__={mode:'compiled-single-embed'};
  if (cached)w.localStorage.setItem('skandi_market_v1',cached);
  if (blocked)Object.defineProperty(w,'localStorage',{get(){throw Error('blocked');}});
  const el=selector=>doc.querySelector(selector);
  const emit=(type,payload,source=parent)=>w.dispatchEvent(new w.MessageEvent('message',{
    source,data:{source:'SKANDI_WIX_PARENT',type,payload}
  }));
  const config=(settings=en,saved=false,source=parent)=>emit('SKANDI_MASTER_CONFIG',{
    settings,customerSettingsSaved:saved,brand:{assets:{}},routes:{},customer:{header:{}}
  },source);
  for (const part of chrome?['market','header','mobile-nav']:['market']) {
    w.eval(el(`script[data-skandi-part="${part}"]`).textContent);
  }
  const choose=language=>el(`[data-sk-market="${language}"]`).click();
  return {w,el,emit,config,choose,dialog:el('#skandi-market-dialog'),messages};
}

test('a default is not a preference, including when the visitor explicitly chooses English',t=>{
  const {w,el,config,choose,dialog,messages}=fixture(t,{cached:'corrupt'});
  config(en,true,{}); // unrelated frame
  assert.equal(w.skandiMarket.chosen,false);
  config();config();
  assert.ok(dialog.open);
  assert.equal(el('.sk-market-close').hidden,true);
  assert.equal(dialog.querySelectorAll('[data-sk-market] svg.sk-market-flag').length,5);
  assert.match(el('[data-sk-market="SV"]').textContent,/Sverige \(Svenska, SEK\)/);
  assert.doesNotMatch(dialog.textContent,/\p{Regional_Indicator}/u);
  choose('EN');
  assert.equal(dialog.open,false);
  assert.deepEqual(JSON.parse(w.localStorage.getItem('skandi_market_v1')),en);
  assert.deepEqual(messages.filter(m=>m.type==='UPDATE_SETTINGS').map(m=>m.payload),[en]);
  const returning=fixture(t,{cached:JSON.stringify(en)});
  returning.config(en,true);
  assert.equal(returning.dialog.open,false);
  assert.equal(returning.w.skandiMarket.chosen,true);
});

test('desktop and mobile reopen one selector, with all five language and currency pairs',async t=>{
  const {w,el,config,choose,dialog,messages,emit}=fixture(t,{blocked:true});
  config(sv,true);
  assert.equal(dialog.open,false);
  assert.equal(el('#settingsSummary').textContent,'SV · SEK');
  for(const [language,currency,locale] of [['FI','EUR','fi-FI'],['DA','DKK','da-DK'],['NO','NOK','nb-NO'],['EN','USD','en-US'],['SV','SEK','sv-SE']]){
    el(language==='FI'?'.sk-market-drawer':'#settingsBtn').click();
    assert.ok(dialog.open);
    assert.equal(el('.sk-market-close').hidden,false);
    choose(language);
    const state={language,currency};
    assert.deepEqual(messages.findLast(m=>m.type==='UPDATE_SETTINGS').payload,state);
    emit('CUSTOMER_SETTINGS_SAVED',{ok:true,state});
    config(state,true);
    await tick();
    assert.equal(w.document.documentElement.lang,locale);
    assert.equal(el('#settingsSummary').textContent,language+' · '+currency);
    assert.match(el('[data-sk-market-value]').textContent,new RegExp(currency));
    assert.equal(dialog.open,false);
  }
  el('#settingsBtn').click();el('.sk-market-close').click();
  assert.equal(w.document.activeElement.id,'settingsBtn');
});

test('dynamic labels, form fields, transcripts and supplier prices survive repeated switches',async t=>{
  const {el,config,w}=fixture(t,{chrome:false});
  const app=el('#skandi-app-root');
  app.innerHTML='<label>First name<input value="Search" placeholder="Search"></label><textarea placeholder="Search">Home</textarea><select><option>Home</option></select><p>1,500 USD</p><span data-market-verbatim>Search</span><div class="document-rich-content">Home</div>';
  el('#messages').textContent='Home';
  config(sv,true);
  await tick();
  assert.equal(app.querySelector('option').textContent,'Hem');
  assert.equal(app.querySelector('select').value,'Home');
  assert.equal(app.querySelector('input').placeholder,'Sök');
  assert.equal(app.querySelector('textarea').placeholder,'Sök');
  const button=w.document.createElement('button');
  app.appendChild(button);
  button.textContent='Search';
  await tick();
  assert.equal(button.textContent,'Sök');
  button.textContent='Home';
  await tick();
  assert.equal(button.textContent,'Hem');
  config({language:'FI',currency:'EUR'},true);
  await tick();
  assert.equal(button.textContent,'Etusivu');
  assert.equal(el('#messages').textContent,'Home');
  assert.equal(app.querySelector('span').textContent,'Search');
  assert.equal(app.querySelector('.document-rich-content').textContent,'Home');
  assert.equal(app.querySelector('p').textContent,'1,500 USD');
  assert.equal(app.querySelector('textarea').value,'Home');
  assert.equal(app.querySelector('input').value,'Search');
  config(en,true);
  await tick();
  assert.equal(app.querySelector('input').placeholder,'Search');
  assert.equal(button.textContent,'Home');
});

test('public interface dictionaries have a complete entry for each language',async()=>{
  const data=JSON.parse(await readFile(root+'skandi-embeds/global/public-language.json','utf8'));
  for(const [page,copy] of Object.entries(data)) {
    assert.ok(page==='shared'||rows.some(row=>row.slug===page&&row.family==='public'),page);
    for(const [key,values] of Object.entries(copy)){
      assert.equal(values.length,4,key);
      for(const text of values) {
        assert.deepEqual(text.match(/\d+/g),key.match(/\d+/g),key);
        if(key.includes('SKANDI'))assert.match(text,/SKANDI/i,key);
      }
      assert.ok(values.every(text=>typeof text==='string'&&text.trim()&&!/[<>@]|\p{Emoji_Presentation}|https?:\/\//u.test(text)),key);
    }
  }
});

test('an earlier English response cannot replace the current market data',async()=>{
  for(const [page,method,topic,policy] of [
    ['Legal.nvnld','getPublicLegalHub','LEGAL_HUB',true],
    ['Policies.sgcey','getPublicLegalDocument','LEGAL_DOCUMENT',true],
    ['Passport & Visa.zohjw','getPublicPassportVisaPayload','PASSPORT_VISA'],
    ['Insurance.ojo62','getPublicInsurancePayload','INSURANCE'],
    ['Baggage Allowance.tf8xc','getPublicBaggagePayload','BAGGAGE']
  ]){
    const calls=[],messages=[],embed={postMessage:m=>messages.push(m)};
    const source=await readFile(root+'src/pages/'+page+'.js','utf8');
    const code=source.replace(/^import\s+[^;]+;\s*$/gm,'');
    const load=vm.runInNewContext(code+'\n'+(policy?'embed=testEmbed;':'')+'load',{
      $w:{onReady(){}},testEmbed:embed,SITE_MAP:{},wixLocationFrontend:{query:{slug:'terms'}},
      preferredDocumentLanguage:()=>'EN',
      [method]:({language})=>new Promise(resolve=>calls.push({language,resolve}))
    });
    const request=language=>policy?load(true,language):load(embed,{language});
    const first=request('EN'),second=request('FI');
    assert.deepEqual(calls.map(x=>x.language),['EN','FI'],page);
    calls[1].resolve({ok:true,edition:'FI'});await second;
    calls[0].resolve({ok:true,edition:'EN'});await first;
    assert.deepEqual(messages.filter(m=>m.type===topic+'_DATA').map(m=>m.payload.edition),['FI'],page);
    assert.ok(!messages.some(m=>m.type.endsWith('_ERROR')),page);
  }
});
