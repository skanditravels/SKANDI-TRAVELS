import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {build} from '../scripts/build-skandi-app.mjs';
import {compilePage,scopeSelector,cssFor,hash,normalizeHTML} from '../scripts/lib/compile.mjs';
import {inventory,scaffold} from '../scripts/lib/inventory.mjs';
import {renderPageReceiver} from '../scripts/lib/page-receiver.mjs';
import {publish} from '../scripts/publish-skandi-build.mjs';
import * as canonical from '../src/public/siteMap.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(new URL('../scripts/package.json',import.meta.url));
const {JSDOM,VirtualConsole}=require('jsdom');
const postcss=require('postcss');
const write=async(root,file,text)=>{await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.writeFile(path.join(root,file),text);};
async function fixture(t, extra={}) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'skandi-builder-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const routes={home:'/',search:'/search',successFactors:'/riaintra/home/success-factors',alteaLaunchpad:'/riaintra/home/altea',alteaReservations:'/riaintra/home/altea/reservations',bookingFlow:'/booking',...extra};
  const metadata=Object.fromEntries(Object.keys(routes).map(key=>[key,{controller:`src/pages/${key}.test.js`,embedIds:['#'+key+'Embed'],sources:['TEST_'+key.toUpperCase()]}]));
  const code=`export const SITE_MAP=${JSON.stringify(routes)};export const APP_ROUTES={};export const PAGE_BUILD_INTEGRATIONS=${JSON.stringify(metadata)};export const EDITORIAL_PAGE_CATALOG=[];export const INTERNAL_PATH_PREFIXES=['/riaintra','/altea','/_functions'];export const ALTEA_PATH_PREFIXES=['/riaintra/home/altea','/riaintra/altea','/altea'];export const CHROME_FREE_PATHS=['/booking'];\n`+
  ['isSafeInternalRoute','normalizeSitePath','getPageFamily','getPageChrome','resolveBuildRoute'].map(k=>'export '+canonical[k].toString()).join('\n');
  await write(root,'src/public/siteMap.js',code);await write(root,'package.json','{"type":"module"}');
  await write(root,'skandi-embeds/receiver/skandi-wix-universal-receiver.html',await fs.readFile(path.join(ROOT,'skandi-embeds/receiver/skandi-wix-universal-receiver.html'),'utf8'));
  for(const [key,m] of Object.entries(metadata))await write(root,m.controller,`// ${m.embedIds[0]} ${m.sources[0]}\nexport const bridge=true;`);
  for(const file of ['skandi-shell.css','skandi-shell.js','skandi-website-design.js','skandi-market.css','skandi-market.js','public-language.json'])await write(root,'skandi-embeds/global/'+file,await fs.readFile(path.join(ROOT,'skandi-embeds/global',file),'utf8'));
  for(const file of ['skandi-alexandra-chat.html','skandi-alexandra-chat.css','skandi-alexandra-chat.js','assets/alexandra-portrait.webp','assets/alexandra-portrait-still.webp'])await write(root,'skandi-embeds/global/alexandra/'+file,await fs.readFile(path.join(ROOT,'skandi-embeds/global/alexandra',file)));
  for(const family of ['public','riaintra','altea'])for(const role of family==='public'?['header','footer','mobile-nav']:['header','footer']) {
    const directory=family==='public'?'skandi-embeds/global':family+'-embeds/global',stem=(family==='public'?'skandi':family)+'-'+role;
    await write(root,`${directory}/${stem}.html`,`<div id="${family}-${role}">${family} ${role}</div>`);
    await write(root,`${directory}/${stem}.css`,':root{--brand:blue}html,body{margin:0}.content{color:blue}');
    await write(root,`${directory}/${stem}.js`,`const SOURCE=${JSON.stringify(stem)};`);
  }
  await scaffold(root);return root;
}
async function page(root,key,{html=`<section id="${key}-content">${key}</section>`,css='body.search-mode .content{color:red}',js=`const SOURCE='TEST_${key.toUpperCase()}';window.parent.postMessage({source:SOURCE,type:'READY',requestId:'req-1'},'*');`}={}) {
  const row=(await inventory(root)).rows.find(r=>r.key===key);
  for(const [i,text] of [html,css,js].entries())await write(root,row.files[i],text);
}
const run=root=>build({root,log:()=>{}});
const htmlOf=(root,slug)=>fs.readFile(path.join(root,'dist',slug,'index.html'),'utf8');

test('internal routes use their own source roots and generated receivers',async t=>{
  const root=await fixture(t);
  const {rows}=await inventory(root);
  for(const [key,prefix] of [['home','skandi-embeds/'],['successFactors','riaintra-embeds/'],['alteaLaunchpad','altea-embeds/'],['alteaReservations','altea-embeds/']]){
    const row=rows.find(item=>item.key===key);
    assert.ok(row.sourceDirectory.startsWith(prefix),key+': '+row.sourceDirectory);
    await page(root,key);
  }
  const result=await run(root);
  assert.deepEqual(result.errors,[]);
  for(const key of ['successFactors','alteaLaunchpad','alteaReservations']){
    const row=result.manifest.pages.find(item=>item.key===key);
    assert.equal(row.status,'BUILT');
    assert.ok(row.receiverFile.startsWith(row.sourceDirectory+'/'));
    const generated=await fs.readFile(path.join(root,row.receiverFile),'utf8');
    assert.equal(generated,await fs.readFile(path.join(ROOT,'skandi-embeds/receiver/skandi-wix-universal-receiver.html'),'utf8'));
  }
  const existing=result.manifest.pages.find(item=>item.key==='alteaReservations');
  assert.equal(existing.receiver,'skandi-embeds/altea-reservations/skandi-altea-reservations.receiver.html');
  assert.equal(existing.receiverFile,'altea-embeds/altea-reservations/skandi-altea-reservations.receiver.html');
});

test('page receiver generation returns the same universal receiver for every page',async()=>{
  const home=await renderPageReceiver(ROOT,{key:'home',route:'/'});
  const search=await renderPageReceiver(ROOT,{key:'search',route:'/search'});
  assert.equal(home,search);
  assert.match(home,/SKANDI_UNIVERSAL_RECEIVER/);
  assert.doesNotMatch(home,/EXPECTED=Object\.freeze/);
});

test('Media Control retains interleaved execution, stylesheet attributes and inert email payload',async t=>{
  const root=await fixture(t,{mediaControl:'/riaintra/home/media-control'});
  await page(root,'mediaControl',{html:'<!doctype html><html><head><link rel="stylesheet" href="skandi-media-control.css" id="theme" media="screen"></head><body><div id="before"></div><script src="skandi-media-control.js"></script><div id="after"></div><script id="email" type="application/octet-stream">PGRpdj5FbWFpbDwvZGl2Pg==</script></body></html>',css:'body{color:navy}',js:'window.correctOrder=!!document.getElementById("before")&&!document.getElementById("after");'});
  const result=await run(root);assert.deepEqual(result.errors,[]);
  const dom=new JSDOM(await htmlOf(root,'media-control'),{runScripts:'dangerously'});t.after(()=>dom.window.close());
  assert.equal(dom.window.correctOrder,true);assert.equal(dom.window.document.querySelector('style#theme').media,'screen');
  assert.equal(dom.window.document.querySelector('#email').textContent,'PGRpdj5FbWFpbDwvZGl2Pg==');
  assert.equal(dom.window.document.querySelector('#skandi-shell-root').dataset.skandiFamily,'riaintra');
  assert.equal(dom.window.__skandiWebsiteDesign,undefined);
});

test('compiles Home and multiple pages with three distinct chrome families and chrome-free routes',async t=>{
  const root=await fixture(t);for(const key of ['home','search','successFactors','alteaReservations','bookingFlow'])await page(root,key);
  const {errors,built,manifest}=await run(root);assert.deepEqual(errors,[]);assert.equal(built.length,5);
  for(const [slug,chrome] of [['home','public'],['success-factors','riaintra'],['altea-reservations','altea'],['booking-flow','none']]){
    const html=await htmlOf(root,slug),dom=new JSDOM(html);t.after(()=>dom.window.close());
    assert.equal(dom.window.document.querySelectorAll('html').length,1);assert.equal(dom.window.document.querySelectorAll('iframe').length,0);
    assert.equal(dom.window.document.getElementById('skandi-shell-root').dataset.skandiChrome,chrome);
    for(const family of ['public','riaintra','altea'])assert.equal(Boolean(dom.window.document.getElementById(family+'-header')),chrome===family);
  }
  assert.equal(manifest.pages.find(p=>p.key==='home').output,'dist/home/index.html');
  assert.equal(manifest.pages.find(p=>p.key==='home').sha256,hash(await htmlOf(root,'home')));
  const homeReceiver=manifest.pages.find(p=>p.key==='home');
  assert.equal(homeReceiver.receiver,'skandi-embeds/home/skandi-home.receiver.html');
  assert.equal(await fs.readFile(path.join(root,homeReceiver.receiver),'utf8'),await fs.readFile(path.join(root,"skandi-embeds/receiver/skandi-wix-universal-receiver.html"),'utf8'));
  for (const slug of ['home','success-factors','altea-reservations']) {
    const html = await htmlOf(root,slug);
    assert.match(html, /<html[^>]*data-skandi-mobile-navigation/);
    assert.match(html, /id="skandi-mobile-nav-container"/);
    assert.match(html, /env\(safe-area-inset-bottom/);
    assert.match(html, /touch-action:\s*manipulation/);
    assert.match(html, /font-size: max\(16px, 1em\) !important/);
  }
  assert.doesNotMatch(await htmlOf(root,'booking-flow'), /id="skandi-mobile-nav-container"/);
});

test('scoping preserves body/html state, functional selectors, child combinators and keyframes',async()=>{
  assert.match(scopeSelector('body.search-mode #flight-selector','app'),/^body.search-mode #app #flight-selector$/);
  assert.match(scopeSelector('html body.search-mode > .result','app'),/^html body.search-mode #app > .result$/);
  assert.equal(scopeSelector(':root,html,body','app'),'#app,#app,#app');
  assert.match(scopeSelector('body:not(.busy) .row, :is(.a,.b)','app'),/body:not\(\.busy\) #app .row,\s*#app\s+:is\(\.a,.b\)/);
  const css=await cssFor('@keyframes spin{to{opacity:0}}.x{animation:spin 1s}#y{background:url(https://example.com/a.png)}','app','skandi-embeds/home/x.css',ROOT);
  assert.match(css,/@keyframes app-spin/);assert.match(css,/animation:app-spin 1s/);assert.doesNotMatch(css,/#app to/);assert.match(css,/https:\/\/example.com\/a.png/);
});

test('legacy complete documents preserve styles, scripts, templates, SVG, datasets and handlers without double execution',async t=>{
  const root=await fixture(t);
  await page(root,'home',{html:'<!doctype html><html lang="sv"><head><style>.label{color:red}</style></head><body class="search-mode"><button id="tap" onclick="tap(event)" data-item="one">Tap</button><template id="template"><svg viewBox="0 0 1 1"><path d="M0 0"/></svg><script>window.templateExecuted=true;</script></template><script>document.title="Updated page title";let n=0;function tap(){window.clicked=++n;}window.executions=(window.executions||0)+1;</script></body></html>',css:'/* styles are in the legacy document */',js:'/* script is in the legacy document */'});
  const result=await run(root);assert.deepEqual(result.errors,[]);
  const dom=new JSDOM(await htmlOf(root,'home'),{runScripts:'dangerously',url:'https://test.example',beforeParse:w=>{w.scrollTo=()=>{};}});t.after(()=>dom.window.close());
  assert.equal(dom.window.document.title,'Updated page title');assert.equal(dom.window.document.documentElement.lang,'sv');assert.equal(dom.window.document.body.className,'search-mode');
  dom.window.document.getElementById('tap').click();assert.equal(dom.window.clicked,1);assert.equal(dom.window.executions,1);assert.equal(dom.window.templateExecuted,undefined);
  assert.ok(dom.window.document.getElementById('template').content.querySelector('svg'));assert.equal(dom.window.document.getElementById('tap').dataset.item,'one');
});


test('VOY preserves only its blank PDF fallback iframe; other nested frames remain blocked',async()=>{
  const voyFile=path.join(ROOT,'skandi-embeds/voy/skandi-voy.html');
  const fallback='<iframe id="fallbackFrame" class="reader-fallback" title="VOY PDF fallback reader"></iframe>';
  const allowed=await normalizeHTML(fallback,'','/* inline styles */',{root:ROOT,file:voyFile,mount:'voy'});
  assert.match(allowed.html,/id="fallbackFrame"/);
  await assert.rejects(normalizeHTML(fallback,'','',{root:ROOT,file:path.join(ROOT,'skandi-embeds/home/skandi-home.html'),mount:'home'}),/nested iframe/);
  await assert.rejects(normalizeHTML(fallback.replace('</iframe>','<p>unexpected</p></iframe>'),'','',{root:ROOT,file:voyFile,mount:'voy'}),/nested iframe/);
});

test('overlapping legacy sidecars, invalid JavaScript, missing assets and duplicate IDs fail with page/file evidence',async t=>{
  const root=await fixture(t);
  for(const [content,expected] of [
    [{html:'<div id="duplicate"></div><div id="duplicate"></div>'},/home.*skandi-home\.html.*duplicate id/],
    [{js:'const broken = ;'},/home.*skandi-home\.js/],
    [{css:'.hero{background:url(missing.png)}'},/home.*missing asset missing.png/],
    [{html:'<div>Legacy</div><script>window.inline=true;</script>'},/inline JavaScript and sidecar/],
    [{html:'<iframe src="https://example.com"></iframe>'},/nested iframe/]
  ]){await page(root,'home',content);const result=await run(root);assert.ok(result.errors.some(e=>expected.test(e)),result.errors.join('\n'));assert.equal(result.manifest.pages.find(p=>p.key==='home').output,null);}
});

test('blank slots stay pending; partial source names exact missing files; stale output is retained but withdrawn',async t=>{
  const root=await fixture(t);let result=await run(root);assert.equal(result.built.length,0);assert.equal(result.manifest.pages[0].status,'PENDING SOURCE');
  await page(root,'home');await run(root);const before=await htmlOf(root,'home'),receiverPath='skandi-embeds/home/skandi-home.receiver.html',receiverBefore=await fs.readFile(path.join(root,receiverPath),'utf8');
  await write(root,'skandi-embeds/home/skandi-home.js','');result=await run(root);
  const row=result.manifest.pages.find(p=>p.key==='home');assert.equal(row.status,'FAILED');assert.match(row.error,/INCOMPLETE SOURCE: skandi-embeds\/home\/skandi-home.js/);assert.equal(row.output,null);assert.equal(row.receiver,undefined);assert.equal(row.retainedArtifact,true);assert.equal(await htmlOf(root,'home'),before);assert.equal(await fs.readFile(path.join(root,receiverPath),'utf8'),receiverBefore);
  for(const ext of ['html','css','js'])await fs.rm(path.join(root,'skandi-embeds/home/skandi-home.'+ext));
  result=await run(root);assert.equal(result.manifest.pages[0].status,'PENDING SOURCE');assert.equal(result.manifest.pages[0].output,null);assert.equal(await htmlOf(root,'home'),before);
});

test('route aliases and query views share a build; nested and explicit template routes keep their identity',async t=>{
  const root=await fixture(t,{country:'/destinations/:country',myProfile:'/my-profile'});
  const file=path.join(root,'src/public/siteMap.js');let source=await fs.readFile(file,'utf8');source=source.replace('export const APP_ROUTES={};','export const APP_ROUTES={homeAlias:"/",myTrips:"/my-profile?tab=trips"};');await fs.writeFile(file,source);
  await page(root,'country');await page(root,'alteaReservations');const {manifest,errors}=await run(root);assert.deepEqual(errors,[]);
  assert.equal(manifest.pages.find(p=>p.key==='homeAlias').aliasOf,'home');assert.equal(manifest.pages.find(p=>p.key==='myTrips').aliasOf,'myProfile');assert.equal(manifest.pages.find(p=>p.key==='country').dynamic,true);
  const {reg}=await inventory(root);assert.equal(reg.resolveBuildRoute('/destinations/sweden').key,'country');assert.equal(reg.resolveBuildRoute('/unknown'),null);assert.equal(reg.resolveBuildRoute('/riaintra/home/altea/reservations').key,'alteaReservations');
});

test('conflicting routes, unverified controllers and multi-component mappings cannot produce runnable output',async t=>{
  await assert.rejects(fixture(t,{secondHome:'/'}),/Conflicting controllers/);
  const other=await fixture(t);await page(other,'home');await fs.rm(path.join(other,'src/pages/home.test.js'));let result=await run(other);assert.equal(result.manifest.pages[0].status,'BLOCKED INTEGRATION');assert.equal(result.manifest.pages[0].output,null);
  const file=path.join(other,'src/public/siteMap.js');let text=await fs.readFile(file,'utf8');text=text.replace('"controller":"src/pages/search.test.js"','"binding":"multi-component","controller":"src/pages/search.test.js"');await fs.writeFile(file,text);await page(other,'search');result=await run(other);assert.equal(result.manifest.pages.find(p=>p.key==='search').status,'BLOCKED INTEGRATION');
});

test('local assets are verified and embedded; external asset URLs are preserved',async t=>{
  const root=await fixture(t);await write(root,'skandi-embeds/home/icon.svg','<svg xmlns="http://www.w3.org/2000/svg"/>');
  await page(root,'home',{html:'<img id="logo" src="icon.svg"><img src="https://static.wixstatic.com/a.png">',css:'.logo{background:url(icon.svg)}'});const result=await run(root);assert.deepEqual(result.errors,[]);const html=await htmlOf(root,'home');assert.match(html,/data:image\/svg\+xml;base64/);assert.match(html,/https:\/\/static.wixstatic.com\/a.png/);
});

test('pinned MapLibre styles and import-map module scripts survive compilation',async t=>{
  const root=await fixture(t);
  await page(root,'home',{html:'<!doctype html><html><head><script type="importmap">{"imports":{"sample":"https://example.com/sample.js"}}</script><link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.css"><script defer src="https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.js"></script></head><body><main id="home-content">Home</main><script type="module" src="skandi-home.module.js"></script></body></html>'});
  await write(root,'skandi-embeds/home/skandi-home.module.js','import {value} from "sample"; window.moduleValue=value;');
  const result=await run(root);assert.deepEqual(result.errors,[]);
  const html=await htmlOf(root,'home');assert.match(html,/https:\/\/unpkg\.com\/maplibre-gl@5\.24\.0\/dist\/maplibre-gl\.css/);assert.match(html,/<script type="importmap">\{"imports":\{"sample":"https:\/\/example\.com\/sample\.js"\}\}<\/script>/);assert.match(html,/<script defer(?:="")? src="https:\/\/unpkg\.com\/maplibre-gl@5\.24\.0\/dist\/maplibre-gl\.js"><\/script>/);assert.match(html,/<script type="module">import \{value\} from "sample"; window\.moduleValue=value;<\/script>/);assert.doesNotMatch(html,/skandi-home\.module\.js/);
});

test('a primary module sidecar is emitted once as a module, never as a classic script',async t=>{
  const root=await fixture(t);
  const code='import {value} from "sample"; window.moduleValue=value;';
  await page(root,'home',{html:'<!doctype html><html><head><script type="importmap">{"imports":{"sample":"https://example.com/sample.js"}}</script></head><body><main>Home</main><script type="module" src="skandi-home.js"></script></body></html>',js:code});
  const result=await run(root);
  assert.deepEqual(result.errors,[]);
  const html=await htmlOf(root,'home');
  assert.equal(html.split(code).length-1,1);
  assert.ok(html.includes('<script type="module">'+code+'</script>'));
  await assert.rejects(normalizeHTML('<script type="module" src="skandi-home.js"></script>','',code+' changed',{root,file:'skandi-embeds/home/skandi-home.html',mount:'home'}),/differs from sidecar/);
});

test('missing internal chrome blocks only that family; completed public pages still build',async t=>{
  const root=await fixture(t);await page(root,'home');await page(root,'successFactors');await write(root,'riaintra-embeds/global/riaintra-header.html','<!-- SKANDI_PENDING_SOURCE -->');const result=await run(root);assert.deepEqual(result.errors,[]);assert.deepEqual(result.built,['home']);assert.equal(result.manifest.pages.find(p=>p.key==='successFactors').status,'BLOCKED INTEGRATION');
});

test('public workflow gate keeps internal compile failures visible without blocking SKANDI pages',async t=>{
  const root=await fixture(t);await page(root,'home',{js:'const broken = ;'});await page(root,'successFactors',{js:'const brokenInternal = ;'});
  const result=await build({root,failOnFamilies:['public'],log:()=>{}});
  assert.equal(result.pageFailures.length,2);assert.equal(result.errors.length,1);assert.match(result.errors[0],/\[home/);assert.equal(result.manifest.pages.find(p=>p.key==='successFactors').status,'FAILED');
});

test('identical consecutive builds are byte-for-byte idempotent regardless of GITHUB_SHA',async t=>{
  const root=await fixture(t);await page(root,'home');await page(root,'search');await run(root);const files=['manifest.json','website-structure.md','wix-installation.csv','home/index.html','search/index.html'];const before=await Promise.all(files.map(f=>fs.readFile(path.join(root,'dist',f),'utf8')));process.env.GITHUB_SHA='a'.repeat(40);await run(root);delete process.env.GITHUB_SHA;assert.deepEqual(await Promise.all(files.map(f=>fs.readFile(path.join(root,'dist',f),'utf8'))),before);
});

test('repository outputs preserve IDs and contracts; failed sources are unadvertised; legacy Home receiver is unchanged',async t=>{
  const backendBefore=execFileSync('git',['diff','--','src/backend/'],{cwd:ROOT,encoding:'utf8'});
  const out=await fs.mkdtemp(path.join(os.tmpdir(),'skandi-actual-'));t.after(()=>fs.rm(out,{recursive:true,force:true}));
  const result=await build({root:ROOT,out,log:()=>{}});
  for(const row of result.manifest.pages) {
    if(!['BUILT','ALIAS'].includes(row.status)){assert.equal(row.output,null);assert.equal(row.receiver,undefined);}
    if(row.status==='BUILT') {
      assert.equal(row.receiverFile,`${row.sourceDirectory}/${row.stem}.receiver.html`);
      const pageReceiver=await fs.readFile(path.join(ROOT,row.receiverFile),'utf8');
      assert.equal(pageReceiver,await fs.readFile(path.join(ROOT,'skandi-embeds/receiver/skandi-wix-universal-receiver.html'),'utf8'));
    }
  }
  for(const [key,slug,source] of [['home','home','SKANDI_HOME'],['about','about','SKANDI_ABOUT_PAGE'],['flightStatus','flight-status','SKANDI_FLIGHT_STATUS'],['riaintra','riaintra','SKANDI_STAFF_LOGIN']]) {
    const entry=result.manifest.pages.find(p=>p.key===key);
    if(entry.status!=='BUILT'){assert.equal(entry.output,null);continue;}
    const html=await fs.readFile(path.join(out,slug,'index.html'),'utf8');assert.ok(html.includes(source));assert.ok(html.includes('SKANDI_WIX_PARENT'));assert.ok(html.includes('postMessage'));
    const dom=new JSDOM(html);t.after(()=>dom.window.close());const ids=Array.from(dom.window.document.querySelectorAll('[id]'),n=>n.id);assert.equal(new Set(ids).size,ids.length);assert.equal(result.manifest.pages.find(p=>p.key===key).status,'BUILT');
    if (key === 'home' || key === 'about') {
      const columns = dom.window.document.querySelector('#skandi-global-footer-root #skf-columns');
      assert.ok(columns, `${key} includes the shared customer footer columns`);
      assert.equal(dom.window.getComputedStyle(columns).display, 'grid', `${key} shows the desktop footer links`);
    }
    if (key === 'home') {
      const css = postcss.parse(dom.window.document.querySelector('style[data-skandi-part="home"]').textContent);
      const touch = css.nodes.find(node => node.name === 'media' && node.params === '(max-width: 1020px) and (pointer: coarse)');
      const layer = touch?.nodes.find(node => node.name === 'layer' && node.params === 'skandi-form-size');
      const rule = layer?.nodes.find(node => node.selector === '#skandi-home-content #search-tabs :is(input[type="text"], select)');
      const font = rule?.nodes.find(node => node.prop === 'font-size');
      assert.ok(font?.important, 'Home search overrides the shared font size for touch screens');
      assert.equal(font.value, 'max(13px, max(18px, 1em))');
    }
  }
  for (const [key, slug, embedId, childSource, startup] of [
    ['financeControl', 'finance-control', '#corporateFinanceEmbed', 'SKANDI_CORPORATE_FINANCE_CONTROL', 'CORPORATE_FINANCE_REFRESH'],
    ['documentControl', 'document-control', '#documentControlHtml', 'SKANDI_DOCUMENT_CONTROL', 'DOCUMENT_CONTROL_READY']
  ]) {
    const entry = result.manifest.pages.find(page => page.key === key);
    assert.equal(entry.status, 'BUILT', entry.error);
    assert.equal(entry.requiresStaff, true);
    assert.equal(entry.family, 'riaintra');
    assert.equal(entry.chrome, 'riaintra');
    assert.deepEqual(entry.embedIds, [embedId]);
    const html = await fs.readFile(path.join(out, slug, 'index.html'), 'utf8');
    assert.equal(entry.sha256, hash(html));
    const messages = [];
    const dom = new JSDOM(html, {
      runScripts: 'dangerously',
      url: 'https://widget.example',
      beforeParse(window) { window.postMessage = message => messages.push(message); }
    });
    t.after(() => dom.window.close());
    const { window } = dom;
    const { document } = window;
    assert.ok(messages.some(message => message.source === childSource && message.type === startup));
    const send = (type, payload, source = window) => window.dispatchEvent(new window.MessageEvent('message', {
      source,
      data: { source: 'SKANDI_WIX_PARENT', type, payload }
    }));
    if (key === 'financeControl') {
      send('CORPORATE_FINANCE_BOOTSTRAP', { data: {} });
      document.querySelector('[data-view="invoices"]').click();
      document.querySelector('#invPdfUrl').value = 'https://documents.example/invoice.pdf';
      document.querySelector('[data-action="view-invoice-pdf"]').click();
      assert.equal(document.querySelector('#pdfFrame').getAttribute('src'), 'https://documents.example/invoice.pdf');
      document.querySelector('#invPdfUrl').value = 'javascript:void(0)';
      document.querySelector('[data-action="view-invoice-pdf"]').click();
      assert.match(document.querySelector('#statusBox').textContent, /valid HTTPS URL/);
    } else {
      const payload = { instances: [
        { id: 'one', document_number: 'DOC-1' },
        { id: 'two', document_number: 'DOC-2', name: '<em>Second record</em>', status:'READY',version:3,updated_at:'2026-12-01T00:00:00Z' }
      ] };
      send('DOCUMENT_CONTROL_BOOTSTRAP', payload, null);
      assert.equal(document.querySelector('#tbody').textContent, '');
      send('DOCUMENT_CONTROL_BOOTSTRAP', payload);
      const search = document.querySelector('#search');
      search.value = 'DOC-2';
      search.dispatchEvent(new window.Event('input', { bubbles: true }));
      document.querySelector('#tbody [data-row]').click();
      assert.equal(messages.at(-1).type, 'DOCUMENT_CONTROL_VIEW');
      assert.equal(messages.at(-1).payload.documentId, 'two');
      send('DOCUMENT_CONTROL_OPEN_VIEWER',{kind:'instance',document:payload.instances[1],name:payload.instances[1].name,
        fields:[],actions:['ISSUE'],history:[],missingMappings:[]});
      assert.equal(document.querySelector('#drawerTitle').textContent, 'DOC-2');
      assert.equal(document.querySelector('#drawerBody em'), null);
      document.querySelector('#drawerBody [data-issue]').click();
      assert.equal(messages.at(-1).type, 'DOCUMENT_CONTROL_ISSUE');
      assert.equal(messages.at(-1).payload.documentId, 'two');
      assert.equal(messages.at(-1).payload.expectedVersion, 3);
      assert.equal(messages.at(-1).payload.expectedUpdatedAt, payload.instances[1].updated_at);
      document.querySelector('#staffDocumentDrawerClose').click();
      assert.equal(document.querySelector('#staffDocumentDrawer').classList.contains('open'), false);
    }
  }
  const old=execFileSync('git',['show','HEAD:skandi-embeds/receiver/skandi-wix-receiver.html'],{cwd:ROOT,encoding:'utf8'});assert.equal(await fs.readFile(path.join(ROOT,'skandi-embeds/receiver/skandi-wix-receiver.html'),'utf8'),old);
  assert.equal(execFileSync('git',['diff','--','src/backend/'],{cwd:ROOT,encoding:'utf8'}),backendBefore);
});

test('workflow builds page receivers with dist, validates PRs and avoids Pages deployment',async()=>{
  const yaml=await fs.readFile(path.join(ROOT,'.github/workflows/skandi-app-build.yml'),'utf8');assert.match(yaml,/name: SKANDI Website Builder/);assert.match(yaml,/workflow_dispatch:/);assert.match(yaml,/pull_request:/);assert.match(yaml,/npm ci --prefix scripts/);assert.match(yaml,/concurrency:/);assert.match(yaml,/publish-skandi-build.mjs/);assert.match(yaml,/build-skandi-app\.mjs --fail-on-public/);assert.match(yaml,/\*\*\/\*\.receiver\.html/);assert.match(yaml,/!skandi-embeds\/\*\*\/\*\.receiver\.html/);assert.doesNotMatch(yaml,/actions\/(?:deploy-pages|upload-pages|configure-pages)/);assert.doesNotMatch(yaml,/dist\/(?:home|flight-status)\/index.html/);await fs.access(path.join(ROOT,'scripts/package-lock.json'));
});

test('publisher stages generated dist and only successful page receivers, commits once and rejects concurrent main changes',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'skandi-publish-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const remote=path.join(dir,'remote.git'),repo=path.join(dir,'repo');await fs.mkdir(repo);
  const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','--bare',remote);git('init','-b','main');git('config','user.name','Test');git('config','user.email','test@example.invalid');await write(repo,'README.md','initial');git('add','.');git('commit','-m','Initial');git('remote','add','origin',remote);git('push','-u','origin','main');
  const pages=[{key:'home',status:'BUILT',sourceDirectory:'skandi-embeds/home',stem:'skandi-home',receiver:'skandi-embeds/home/skandi-home.receiver.html'},{key:'search',status:'BUILT',sourceDirectory:'skandi-embeds/search',stem:'skandi-search',receiver:'skandi-embeds/search/skandi-search.receiver.html'},{key:'failed',status:'FAILED',sourceDirectory:'skandi-embeds/failed',stem:'skandi-failed'}];
  await write(repo,'dist/manifest.json',JSON.stringify({schemaVersion:2,pages}));await write(repo,'dist/home/index.html','home');await write(repo,'dist/search/index.html','search');await write(repo,pages[0].receiver,'home receiver');await write(repo,pages[1].receiver,'search receiver');await write(repo,'skandi-embeds/failed/skandi-failed.receiver.html','stale failed receiver');
  assert.equal(publish(repo),true);const sha=git('rev-parse','HEAD');assert.equal(publish(repo),false);assert.equal(git('rev-parse','HEAD'),sha);assert.equal(git('ls-tree','-r','--name-only','HEAD','dist/').split('\n').length,3);assert.ok(git('ls-tree','-r','--name-only','HEAD').includes(pages[0].receiver));assert.ok(git('ls-tree','-r','--name-only','HEAD').includes(pages[1].receiver));assert.ok(!git('ls-tree','-r','--name-only','HEAD').includes('skandi-embeds/failed/skandi-failed.receiver.html'));
  git('commit','--allow-empty','-m','unpublished local change');await write(repo,'dist/home/index.html','changed');assert.throws(()=>publish(repo),/main changed during compilation/);
});

test('shared mobile sizing preserves zoom, and the Store opts in without duplicating desktop chrome', async () => {
  const css = await cssFor('.note{font-size:10px}.metric{font-size:clamp(9px,2vw,16px)}.icon{font-size:0px}.label{font:700 11px/1.4 Arial}', 'app', 'page.css', ROOT);
  assert.match(css, /\.note\{font-size:13px\}/);
  assert.match(css, /\.metric\{font-size:max\(13px, clamp\(9px,2vw,16px\)\)\}/);
  assert.match(css, /\.icon\{font-size:0px\}/);
  assert.match(css, /\.label\{font:700 13px\/1\.4 Arial\}/);
  assert.equal(canonical.getPageChrome(canonical.SITE_MAP.theStore), 'none');
  assert.equal(canonical.hasPageMobileNavigation(canonical.SITE_MAP.theStore), true);
  assert.equal(canonical.hasPageMobileNavigation(canonical.SITE_MAP.storeCheckout), false);
});

test('Success Factors uses one authorized list for its tiles, shortcuts and favorites', async () => {
  const staffAuth = await fs.readFile(path.join(ROOT,'src/backend/SKANDI_CORE/staffAuth.js'),'utf8');
  const catalog = staffAuth.slice(staffAuth.indexOf('const ALTEA_APPS'), staffAuth.indexOf('function memberId'));
  const getApps = new Function('SITE_MAP', 'APP_ROUTES', catalog.replace('export function','function')+'\nreturn getSuccessFactorsApps;')(canonical.SITE_MAP, canonical.APP_ROUTES);
  const apps = [
    { id:'altea',path:canonical.SITE_MAP.alteaLaunchpad },
    { id:'grouptalk',path:canonical.APP_ROUTES.groupTalk },
    { id:'inventory-control',path:canonical.SITE_MAP.inventoryControl },
    { id:'uniform-control',path:canonical.SITE_MAP.uniformControl },
    { id:'hr',path:canonical.SITE_MAP.successFactors },
    { id:'mail',path:canonical.SITE_MAP.mail }
  ];
  assert.deepEqual(getApps({apps}).map(app=>app.id),['altea','hr','mail']);
  assert.deepEqual(getApps({}),[]);
  const core = await fs.readFile(path.join(ROOT,'src/backend/SKANDI_CORE/orgStructure.js'),'utf8');
  assert.match(core,/const apps = getSuccessFactorsApps\(session\)/);
  assert.match(core,/quickActions: apps\.filter/);
  assert.match(core,/const allowed = new Set\(getSuccessFactorsApps\(session\)/);
});
