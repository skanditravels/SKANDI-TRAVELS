import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { ENTERPRISE_SOURCES, buildFinanceEnterprise } from '../src/backend/SKANDI_CORE/financeEnterprise.js';
import * as validation from '../src/backend/SKANDI_CORE/platformValidation.js';
import { TtlCache } from '../src/backend/SKANDI_CORE/platformCache.js';
import { APP_ROUTES, SITE_MAP } from '../src/public/siteMap.js';
const root=new URL('../',import.meta.url);
const read=path=>fs.readFile(new URL(path,root),'utf8');

test('portal exposes the automation editor only to its backend-authorized administrators',async()=>{
 const s=await read('src/backend/SKANDI_CORE/staffAuth.js');
 const defs=s.slice(s.indexOf('const APP_CATALOG'),s.indexOf('function memberId')).replace('export function','function');
 const funcs=s.slice(s.indexOf('function isWildcardAllowed'),s.indexOf('function unauthorized'));
 const paths=new Proxy({},{get:(_,k)=>'/'+String(k)});
 const ctx={SITE_MAP:paths,APP_ROUTES:paths,PRIVILEGED_ACCESS_ROLES:new Set(['SUPER_ADMIN','OWNER','COMPANY_OWNER']),stringArray:x=>Array.isArray(x)?x:[],lower:x=>String(x||'').toLowerCase(),upper:x=>String(x||'').toUpperCase(),text:x=>String(x||'')};
 vm.createContext(ctx);vm.runInContext(defs+'\n'+funcs+'\nthis.api={portalApps,alteaApps,getSuccessFactorsApps}',ctx);
 const auth={allowedApps:[],permissionKeys:[],permissionGroups:[],accessRoleCode:'STAFF',canManage:false,isSystemAdmin:false};
 const ids=a=>Array.from(a,x=>x.id);
 assert.ok(ids(ctx.api.portalApps({...auth,accessRoleCode:'OWNER'})).includes('automation-control'));
 assert.ok(ids(ctx.api.portalApps({...auth,permissionGroups:['system-admin']})).includes('automation-control'));
 assert.ok(!ids(ctx.api.portalApps({...auth,allowedApps:['*']})).includes('automation-control'));
 const general=ctx.api.portalApps(auth);assert.ok(ids(general).includes('docunet-viewer'));assert.ok(!ids(general).includes('docunet'));assert.ok(!ids(general).includes('docunet-admin'));
 assert.ok(!ids(general).includes('policies'));
 const creators=ctx.api.getSuccessFactorsApps({apps:ctx.api.portalApps({...auth,allowedApps:['policies']})}).filter(app=>app.id==='policies');
 assert.equal(creators.length,1);
 assert.equal(creators[0].title,'Document Creator');
 assert.ok(creators[0].subtitle.includes('Policy Control'));
 assert.equal(creators[0].path,paths.policyControl);
 const rosterAuth={...auth,allowedApps:['myroster']};assert.ok(ids(ctx.api.portalApps(rosterAuth)).includes('altea'));
 assert.ok(ids(ctx.api.alteaApps({...rosterAuth,accessRole:'STAFF'})).includes('myroster'));
});

test('the effective SUPER_ADMIN assignment gives application access with a minimal active preset', async () => {
  const source = await read('src/backend/SKANDI_CORE/staffAuth.js');
  const script = source.replace(/^import\b[\s\S]*?;/gm, '').replace(/^export /gm, '');
  const errors = (await read('src/backend/SKANDI_CORE/platformErrors.js')).replace(/^import .+;/gm, '').replace(/^export /gm, '');
  function fixture({ accessRole = 'SUPER_ADMIN', employment = 'ACTIVE', active = true, presetActive = true } = {}) {
    const rows = {
      agent_users: [{
        id:'employee', wix_member_id:'wix-member', member_id:'wix-member', last_login_at:new Date().toISOString(),
        active:true, authorized:true, portal_access:true, employment_status:employment, access_role:'SUPER_ADMIN'
      }],
      org_employee_assignments: [{ active:true, access_role:accessRole, permission_preset_id:'narrow' }],
      org_access_roles: [{ active, preset_id:'narrow' }],
      org_permission_presets: [{ active:presetActive, permission_keys:[], allowed_apps:[] }]
    };
    const context = vm.createContext({
      ...validation, TtlCache, SITE_MAP, APP_ROUTES,
      currentMember:{ getMember:async () => ({ _id:'wix-member' }) },
      restRequest:async ({ table, method }) => {
        assert.equal(method, 'GET');
        return rows[table];
      }
    });
    vm.runInContext(errors, context);
    vm.runInContext(script + '\nthis.applicationCatalog = Object.values(APP_CATALOG);', context);
    return context;
  }
  const context = fixture({ accessRole:'Super_Admin' });
  const session = await context.getStaffPortalSessionCore();
  assert.equal(session.authorized, true, session.reason);
  assert.equal(session.accessRole, 'SUPER_ADMIN');
  assert.equal(session.isSystemAdmin, true);
  assert.equal(session.profile.isSystemAdmin, true);
  assert.equal(session.canAccessGroupTalk, true);
  assert.equal(session.canAccessPayroll, true);
  assert.ok(session.permissionKeys.includes('system-admin'));
  assert.deepEqual(Array.from(session.apps, app => app.id), Array.from(context.applicationCatalog, app => app.id));

  const launchpad = await context.getAlteaLaunchpadAppsCore();
  assert.equal(launchpad.apps.find(app=>app.id==="docunet-viewer").path,SITE_MAP.docunet);
  assert.ok(context.getSuccessFactorsApps(session).some(app=>app.id==="docunet-viewer"));
  for (const app of launchpad.apps.filter(app => app.available)) {
    assert.ok(session.pageAccess.allowed.includes(app.path), app.id + ' can open from the launchpad');
  }
  assert.equal(launchpad.apps.find(app => app.id === 'ticketing').available, false);

  const staff = await fixture({ accessRole:'STAFF' }).getStaffPortalSessionCore();
  assert.equal(staff.authorized, true);
  assert.equal(staff.isSystemAdmin, false);
  assert.ok(!staff.apps.some(app => app.id === 'finance-control' || app.id === 'docunet-admin'));
  const onboarding = await fixture({ employment:'ONBOARDING' }).getStaffPortalSessionCore();
  assert.equal(onboarding.authorized, true);
  assert.equal(onboarding.accessRole, 'READ_ONLY');
  assert.equal(onboarding.isSystemAdmin, false);
  for (const options of [{ active:false }, { employment:'SUSPENDED' }, { presetActive:false }]) {
    const denied = await fixture(options).getStaffPortalSessionCore();
    assert.equal(denied.authorized, false);
    assert.equal(denied.apps.length, 0);
  }
});

test('asset organization keeps physical links intact, requires write permission and rejects stale edits',async()=>{
 let s=await read('src/backend/SKANDI_CORE/assets.js');s=s.replace(/import[\s\S]*?from\s+["'][^"']+["'];\s*/g,'').replace(/export\s+/g,'');
 const id='13b7f361-f47e-4a28-93bf-1cbcc8ce6624';let writes=[];let canWrite=true;
 const row={id,status:'ACTIVE',visibility:'PUBLIC',updated_at:'2026-01-01T00:00:00Z',library_root:'SKANDI',library_folder:'Old',display_name:'Old name',bucket:'skandi-public-assets',storage_path:'old/stable.png',public_url:'https://example.test/stable.png'};
 const ctx={getStaffPortalSessionCore:async()=>({loggedIn:true,authorized:true,canManage:canWrite,profile:{id}}),restRequest:async req=>{if(req.method==='GET')return [row];writes.push(req);return [{...row,...req.body}]},randomUUID:()=>id,console};
 vm.createContext(ctx);vm.runInContext(s+'\nthis.organize=organizeAssetCore;',ctx);
 const input={assetId:id,expectedUpdatedAt:row.updated_at,displayName:'New name',libraryRoot:'SKANDI',libraryFolder:'Photos',librarySubfolder:'Trips / Sweden'};
 const result=await ctx.organize(input);assert.equal(result.asset.folderPath,'SKANDI / Photos / Trips / Sweden');assert.equal(result.asset.publicUrl,row.public_url);assert.equal(writes[0].body.storage_path,undefined);assert.equal(writes[0].body.public_url,undefined);
 writes=[];await assert.rejects(ctx.organize({...input,expectedUpdatedAt:'stale'}),/ASSET_CHANGED_RELOAD/);assert.equal(writes.length,0);
 await assert.rejects(ctx.organize({...input,librarySubfolder:'../other'}),/ASSET_FOLDER_INVALID/);canWrite=false;await assert.rejects(ctx.organize(input),/ASSET_WRITE_ACCESS_DENIED/);
});

test('asset workspace renames legacy rows and moves matching versions without touching their files',async()=>{
 let source=await read('src/backend/SKANDI_CORE/assets.js');
 source=source.replace(/^import\s+[^;]+;\n/gm,'').replace(/^export /gm,'');
 const first='13b7f361-f47e-4a28-93bf-1cbcc8ce6624',second='13b7f361-f47e-4a28-93bf-1cbcc8ce6625';
 const version='2026-01-01T00:00:00Z',writes=[];
 const rows=new Map([first,second].map(id=>[id,{id,status:'ACTIVE',visibility:'PUBLIC',bucket:'skandi-public-assets',updated_at:version,library_root:'SKANDI',
   library_folder:'Legacy/Photos',display_name:id,storage_path:'legacy/photo.png',public_url:'https://example.test/photo.png'}]));
 let authorizedWrites=true;
 const session={loggedIn:true,authorized:true,profile:{id:first}};
 const ctx={getStaffPortalSessionCore:async()=>({...session,canManage:authorizedWrites}),restRequest:async req=>{
   if(!req.query.id)return [...rows.values()];
   const row=rows.get(req.query.id.slice(3));
   if(req.method==='GET')return row?[row]:[];
   writes.push(req);
   if(req.query.updated_at!=='eq.'+row.updated_at)return [];
   const next={...row,...req.body};rows.set(row.id,next);return [next];
 }};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.organize=organizeAssetsCore;this.list=listAssetsCore;',ctx);
 const listed=await ctx.list({workspace:true,offset:250,limit:250});assert.equal(listed.organization.canWrite,true);
 const rename=await ctx.organize({assets:[{assetId:first,expectedUpdatedAt:version,displayName:'New name'}]});
 assert.equal(rename.assets[0].displayName,'New name');assert.equal(rename.assets[0].libraryFolder,'Legacy/Photos');
 const moved=await ctx.organize({assets:[{assetId:first,expectedUpdatedAt:version},{assetId:second,expectedUpdatedAt:version}],
  location:{libraryRoot:'SKANDI',libraryFolder:'Photos',librarySubfolder:'Sweden / 2026'}});
 assert.equal(moved.failures[0].code,'ASSET_CHANGED_RELOAD');
 assert.equal(moved.assets[0].librarySubfolder,'Sweden / 2026');
 assert.equal(moved.assets[0].displayName,second);
 assert(writes.every(req=>!Object.hasOwn(req.body,'storage_path')&&!Object.hasOwn(req.body,'public_url')));
 authorizedWrites=false;
 assert.equal((await ctx.list({workspace:true})).organization.canWrite,false);
 await assert.rejects(ctx.organize({assets:[{assetId:second,displayName:'Denied'}]}),/ASSET_WRITE_ACCESS_DENIED/);
 assert.equal(writes.length,2);
});

test('finance backend rejects ordinary staff before any data access',async()=>{
 let source=await read('src/backend/SKANDI_CORE/financeControl.js');source=source.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 let session={authorized:true,accessRole:'STAFF',allowedApps:['mail'],permissionKeys:[],permissionGroups:[],apps:[{id:'mail'}]};let reads=0;
 class SkandiError extends Error{constructor(code,message){super(message);this.code=code}}
 const ctx={ENTERPRISE_SOURCES,buildFinanceEnterprise,requireStaffPortalSessionCore:async()=>session,restRequest:async()=>{reads++;return []},SkandiError,console};vm.createContext(ctx);vm.runInContext(source+'\nthis.bootstrap=getFinanceControlBootstrapCore;',ctx);
 await assert.rejects(ctx.bootstrap(),/Finance access is required/);assert.equal(reads,0);
 session={...session,allowedApps:['finance-control']};await assert.rejects(ctx.bootstrap(),/Finance access is required/);assert.equal(reads,0);
 session={...session,apps:[{id:'finance-control'}]};const result=await ctx.bootstrap();assert.equal(result.ok,true);assert.ok(reads>0);
});
