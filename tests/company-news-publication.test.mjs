import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/publicContent.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function safeNewsroomUrl(')).replace(/^export\s+/gm,'');
const uuid='00000000-0000-4000-8000-000000000001';
function backend({admin=false,authorized=true}={}) {
 const db={newsroom_articles:[
   {id:'00000000-0000-4000-8000-000000000002',article_id:'PUBLIC-1',title:'Public release',status:'PUBLISHED',payload:{contentType:'Press release'}},
   {id:'00000000-0000-4000-8000-000000000003',article_id:'LEGACY-1',title:'Misplaced staff notice',status:'PUBLISHED',payload:{contentType:'Company news'}}
 ],intranet_news:[{id:'00000000-0000-4000-8000-000000000004',title:'Restricted notice',status:'PUBLISHED',active:true,audience:{departmentCodes:['HR']},payload:{}}],newsroom_categories:[],newsroom_media_assets:[],newsroom_press_contacts:[]};
 const matches=(row,query)=>Object.entries(query).every(([k,v])=>!String(v).startsWith('eq.')||String(row[k])===String(v).slice(3));
 const rows=(table,query={})=>db[table].filter(row=>matches(row,query));
 const context={Date,editorialText:(v,max=5000)=>String(v??'').trim().slice(0,max),editorialObject:v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{},editorialArray:v=>Array.isArray(v)?v:[],editorialNow:()=>new Date().toISOString(),editorialEq:v=>'eq.'+v,editorialKey:()=> 'NEW-POST',
  ensureEditorialContext:async()=>{if(!authorized)throw Error('DENIED');return {session:{isSystemAdmin:admin},profile:{}}},
  editorialRows:async(table,q)=>rows(table,q),
  editorialFirst:async(table,q)=>rows(table,q)[0]||null,
  editorialInsert:async(table,body)=>{const row={...body,id:uuid};db[table].push(row);return row},
  editorialPatch:async(table,q,body)=>{const row=rows(table,q)[0];if(!row)return null;Object.assign(row,body);return row}
 };
 vm.runInNewContext(code+'\nglobalThis.api={getPublicNewsroomDataCore,listNewsroomAdminDataCore,saveNewsroomPostCore,publishNewsroomPostCore,archiveNewsroomPostCore};',context);
 return {db,api:context.api};
}
test('public newsroom excludes misplaced employee posts and does not read internal records',async()=>{
 const {api}=backend();
 const data=await api.getPublicNewsroomDataCore();
 assert.equal(data.posts.length,1);assert.equal(data.posts[0].title,'Public release');
});
test('employee draft, publication and archive stay in the existing intranet table',async()=>{
 const {api,db}=backend();
 const saved=await api.saveNewsroomPostCore({publicationChannel:'INTERNAL',contentType:'Company news',title:'Staff update',summary:'Short',bodyPlainText:'Full story',status:'PUBLISHED',audience:{departmentCodes:['OPS']}});
 assert.equal(saved.post.postId,'INTERNAL:'+uuid);
 assert.equal(saved.post.status,'DRAFT');assert.equal(db.intranet_news.at(-1).active,false);
 assert.equal(Object.keys(db.intranet_news.at(-1).audience).length,0);
 const published=await api.publishNewsroomPostCore({id:saved.post.postId});
 assert.equal(published.post.status,'PUBLISHED');assert.equal(db.intranet_news.at(-1).active,true);
 assert.equal(db.intranet_news.at(-1).body,'Full story');assert.equal(db.newsroom_articles.length,2);
 assert.equal((await api.getPublicNewsroomDataCore()).posts.length,1);
 await api.archiveNewsroomPostCore({id:saved.post.postId});assert.equal(db.intranet_news.at(-1).active,false);
});
test('legacy and forged internal classifications cannot publish through the public write path',async()=>{
 const {api,db}=backend();
 await assert.rejects(api.saveNewsroomPostCore({title:'Staff-only',contentType:'Company news'}),/INTERNAL_CHANNEL_REQUIRED/);
 await assert.rejects(api.saveNewsroomPostCore({articleId:'LEGACY-1',title:'Changed type',contentType:'Press release'}),/LEGACY_INTERNAL_ARCHIVE_REQUIRED/);
 await assert.rejects(api.publishNewsroomPostCore({id:'LEGACY-1'}),/LEGACY_INTERNAL_ARCHIVE_REQUIRED/);
 await api.archiveNewsroomPostCore({id:'LEGACY-1'});assert.equal(db.newsroom_articles[1].status,'ARCHIVED');
});
test('ordinary editors cannot see or modify restricted existing employee news; staff gate is required',async()=>{
 const {api}=backend();
 const list=await api.listNewsroomAdminDataCore();
 assert.equal(list.posts.some(p=>p.title==='Restricted notice'),false);
 const restricted='INTERNAL:00000000-0000-4000-8000-000000000004';
 await assert.rejects(api.publishNewsroomPostCore({id:restricted}),/INTRANET_NEWS_NOT_FOUND/);
 await assert.rejects(api.saveNewsroomPostCore({publicationChannel:'INTERNAL',postId:restricted,title:'Changed'}),/INTRANET_NEWS_NOT_FOUND/);
 const sys=backend({admin:true});assert.equal((await sys.api.listNewsroomAdminDataCore()).posts.some(p=>p.title==='Restricted notice'),true);
 const denied=backend({authorized:false});await assert.rejects(denied.api.saveNewsroomPostCore({publicationChannel:'INTERNAL',title:'Denied'}),/DENIED/);
});
test('public drafts require explicit publish and store canonical edited fields',async()=>{
 const {api}=backend();
 const draft=await api.saveNewsroomPostCore({title:'New release',publicationChannel:'PUBLIC',contentType:'Press release',status:'PUBLISHED',summary:'Edited excerpt',bodyHtml:'Edited body',heroImage:'https://example.test/a.png'});
 assert.equal(draft.post.status,'DRAFT');assert.equal(draft.post.excerpt,'Edited excerpt');assert.equal(draft.post.body,'Edited body');assert.equal(draft.post.imageUrl,'https://example.test/a.png');
 const published=await api.publishNewsroomPostCore({id:draft.post.postId});assert.equal(published.post.status,'PUBLISHED');
});

test("RIAINTRA Home receives published Media Control stories and images only for their employee audience",async()=>{
 const {api,db}=backend();
 const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/orgStructure.js',import.meta.url),'utf8');
 const ctx={
  text:(v,max=5000)=>String(v??'').trim().slice(0,max),
  stringArray:v=>Array.isArray(v)?v:[],
  selectAllPaged:async(table,q)=>{
   assert.equal(table,'intranet_news');
   assert.equal(q.active,'eq.true');
   assert.equal(q.status,'ilike.PUBLISHED');
   assert.match(q.or,/published_at\.lte\./);
   assert.match(q.order,/^published_at\.desc/);
   assert.match(q.select,/image_url/);
   return db.intranet_news.filter(r=>r.active&&r.status==='PUBLISHED'&&(!r.published_at||Date.parse(r.published_at)<=Date.now()));
  }
 };
 vm.runInNewContext(source.slice(source.indexOf('function portalObject('),source.indexOf('async function loadPortalTasks('))+'\nglobalThis.read=loadPortalNews;',ctx);
 const staff=()=>ctx.read({profile:{departmentCode:'OPS'}});
 const saved=await api.saveNewsroomPostCore({publicationChannel:'INTERNAL',contentType:'Company news',title:'Staff story',
   summary:'Short description',bodyPlainText:'Full employee story',heroImage:'https://example.test/team.png'});
 assert.equal((await staff()).length,0);
 await api.publishNewsroomPostCore({id:saved.post.postId});
 const stories=await staff();
 assert.equal(stories.length,1);
 assert.equal(stories[0].category,'Company news');
 assert.equal(stories[0].imageUrl,'https://example.test/team.png');
 assert.equal(stories[0].summary,'Short description');
 assert.equal(stories[0].details,'Full employee story');
 assert.equal((await ctx.read({profile:{departmentCode:'HR'}})).length,2);
 await api.archiveNewsroomPostCore({id:saved.post.postId});
 assert.equal((await staff()).length,0);
});
