import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,randomInt,randomBytes,randomUUID} from "node:crypto";
import * as validation from "../src/backend/SKANDI_CORE/platformValidation.js";

function load(name,bindings,keys){
  const code=readFileSync(new URL("../src/backend/SKANDI_CORE/"+name+".js",import.meta.url),"utf8")
    .replace(/^import\s+[\s\S]*?;\s*$/gm,"").replace(/^export /gm,"");
  return Function(...Object.keys(bindings),code+"\nreturn {"+keys+"};")(...Object.values(bindings));
}
const {SkandiError}=load("platformErrors",validation,"SkandiError");
const role=randomUUID(),agent=randomUUID();
function setup(){
  const calls=[],routes=[],sent=[];
  const state={email:"VERIFIED",manage:true,active:true,available:true,private:true};
  const base={
    auth:{elevate:f=>f},customTrigger:{},members:{},memberAuthentication:{},authorization:{},
    secrets:{getSecretValue:async key=>({value:key.endsWith("ROLE_IDS")?JSON.stringify({SKANDI_STAFF:role,HOST:agent}):role})},
    restRequest:async args=>{
      calls.push(args);
      if(args.method==="HEAD"){
        if(args.table===state.missing)throw Error("private diagnostic");
        return null;
      }
      if(args.method==="POST")return state.noSave?[]:[{id:randomUUID(),...args.body}];
      if(args.table==="career_applicant_accounts"&&state.existing)return [{applicant_id:"candidate-1"}];
      return [];
    },
    requireStaffPortalSessionCore:async()=>({profile:{id:agent},permissionKeys:[state.manage?"recruiting.manage":"recruiting.read"]}),
    rpcAvailability:async names=>{
      if(!state.available)throw Error("private metadata");
      return Object.fromEntries(names.map(k=>[k,state.active]));
    },
    storageIsPrivate:async()=>state.private,
    checkRecruitingEmail:async(key,language)=>{routes.push([key,language]);return state.email;},
    notifyApplicantChallenge:async input=>{sent.push(input);return state.delivery;},
    createHash,randomBytes,randomUUID,randomInt,SkandiError
  };
  const notices=load("recruitingNotices",base,"applicantAccessAvailable,recruitingReadiness");
  const portal=load("careers",{...base,...notices},"requestApplicantPortalCodeCore,getPublicCareerDataCore");
  const hr=load("orgStructure",{...validation,...base,...notices},"testRecruitingIntegrationsCore,getRecruitingBootstrapCore");
  return {calls,routes,state,notices,portal,hr,sent};
}

test("outages stop before any applicant lookup, supersession or code claim, regardless of address",async()=>{
  for(const scenario of [{email:"NOT_CONFIGURED"},{email:"CHECK"},{missing:"career_candidate_profiles"},{active:false}]){
    const {calls,state,portal,sent}=setup();
    Object.assign(state,scenario);
    const ask=email=>portal.requestApplicantPortalCodeCore({email,language:"EN"});
    const failed=await ask("person@example.invalid");
    assert.equal(failed.code,"CAREERS_ACCESS_UNAVAILABLE");
    assert.equal(failed.ok,false);
    state.existing=true;
    assert.deepEqual(await ask("other@example.invalid"),failed);
    assert(calls.every(c=>c.method==="HEAD"&&c.query.limit===0&&!JSON.stringify(c).includes("@")));
    assert.equal(sent.length,0);
    const list=await portal.getPublicCareerDataCore();
    assert.equal(list.accessAvailable,false);assert.deepEqual(list.positions,[]);
    assert.doesNotMatch(JSON.stringify(list),/CHECK|SKANDI_EMAIL|private diagnostic|candidate_profiles/);
  }
});

test("preflight coalesces simultaneous catalogue reads per language and skips unsupported email locales",async()=>{
  const {notices,routes,state}=setup();
  assert.deepEqual(await Promise.all(["en","EN-US","en"].map(lang=>notices.applicantAccessAvailable(lang))),[true,true,true]);
  assert.equal(routes.length,1);
  state.email="NOT_CONFIGURED";
  assert.equal(await notices.applicantAccessAvailable("sv-SE"),false);
  assert.equal(await notices.applicantAccessAvailable("da"),false);
  assert.equal(routes.length,2);
  await notices.recruitingReadiness();
  assert.equal(await notices.applicantAccessAvailable("en"),false);
});

test("an outage after browsing is rechecked before issuing a new code",async()=>{
  const {portal,state,sent,calls}=setup();
  assert.equal((await portal.getPublicCareerDataCore()).accessAvailable,true);
  state.email="CHECK";
  assert.equal((await portal.requestApplicantPortalCodeCore({email:"test@example.invalid"})).ok,false);
  assert.equal(sent.length,0);
  assert(!calls.some(c=>c.method==="POST"||c.method==="PATCH"));
});

test("a registration and an existing account have the same response, even with different provider outcomes",async()=>{
  const {portal,state,sent}=setup();
  const ask=()=>portal.requestApplicantPortalCodeCore({email:"synthetic@example.invalid",language:"SV"});
  state.delivery="TRIGGER_ACCEPTED";
  const result=await ask();
  state.existing=true;state.delivery="BLOCKED";
  assert.deepEqual(await ask(),result);
  assert(result.ok);
  assert.deepEqual(sent.map(e=>e.registration),[true,false]);
  assert.doesNotMatch(JSON.stringify(result),/TRIGGER_ACCEPTED|BLOCKED|candidate-1|\d{6}|synthetic/);
});

test("read-only staff cannot read or run diagnostics, managers see sanitized saved checks and failed saves reject",async()=>{
  const {hr,calls,routes,state}=setup();
  state.manage=false;
  await assert.rejects(hr.testRecruitingIntegrationsCore(),{code:"RECRUITING_MANAGE_ACCESS_REQUIRED"});
  assert.deepEqual((await hr.getRecruitingBootstrapCore()).integrationSnapshots,[]);
  assert(!calls.some(c=>c.table==="career_integration_snapshots"));assert.equal(routes.length,0);
  state.manage=true;
  const {snapshot}=await hr.testRecruitingIntegrationsCore();
  assert.equal(snapshot.status,"CONFIG_PRESENT");
  const checks=snapshot.payload.checks;
  assert.equal(Object.keys(checks).length,19);
  assert.equal(checks.private_assets,"PRIVATE");
  assert.equal(checks.EMAIL_RECRUITING_ACCESS_SV,"VERIFIED");
  assert.equal(checks.consume_career_applicant_code,"LISTED");
  assert(!JSON.stringify(checks).includes(role));
  assert.deepEqual(calls.filter(c=>c.method==="POST").map(c=>c.table),["career_integration_snapshots"]);
  state.available=false;state.private=false;
  const review=await hr.testRecruitingIntegrationsCore();
  assert.equal(review.snapshot.status,"ACTION_REQUIRED");
  assert.equal(review.snapshot.payload.checks.issue_career_offer,"UNVERIFIED");
  assert.equal(review.snapshot.payload.checks.private_assets,"CHECK");
  state.noSave=true;
  await assert.rejects(hr.testRecruitingIntegrationsCore(),{code:"RECRUITING_CHECK_NOT_SAVED"});
});

test("Supabase discovery uses allowed metadata GETs, returns only booleans and rejects unknown names",async()=>{
  const calls=[];
  let paths={"/rpc/issue_career_offer":{post:{}},"/private":{}};
  const server=load("supabaseServer",{...validation,SkandiError,elevate:f=>f,
    secrets:{getSecretValue:async name=>name==="SUPABASE_URL"?"https://example.supabase.co":"test"},
    fetch:async(url,opts)=>{
      calls.push({url,opts});
      return {ok:true,status:200,text:async()=>JSON.stringify(url.includes("/storage/")?
        {id:"skandi-private-assets",public:false}:{paths})};
    }},"rpcAvailability,storageIsPrivate");
  assert.deepEqual(await server.rpcAvailability(["issue_career_offer","consume_career_applicant_code"]),
    {issue_career_offer:true,consume_career_applicant_code:false});
  assert.equal(calls[0].opts.headers.Accept,"application/openapi+json");
  assert.equal(await server.storageIsPrivate("skandi-private-assets"),true);
  assert(calls.every(c=>c.opts.method==="GET"));
  await assert.rejects(server.rpcAvailability(["not_allowed"]),{code:"SUPABASE_RPC_NOT_ALLOWED"});
  await assert.rejects(server.storageIsPrivate("../unlisted"),{code:"SUPABASE_STORAGE_BUCKET_NOT_ALLOWED"});
  assert.equal(calls.length,2);
  paths={};
  await assert.rejects(server.rpcAvailability(["issue_career_offer"]),{code:"SUPABASE_RPC_CATALOG_UNAVAILABLE"});
});
