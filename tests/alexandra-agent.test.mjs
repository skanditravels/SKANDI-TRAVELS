import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs/promises";
import * as crypto from "node:crypto";
import { createRequire } from "node:module";

const {parse}=createRequire(new URL("../scripts/package.json",import.meta.url))("acorn");
const cache=new Map();
async function moduleFor(name,dependencies,expose) {
  const file = name.includes("/") ? name : "backend/SKANDI_CORE/" + name;
  if (!cache.has(file)) {
    let js=await fs.readFile(new URL("../src/"+file+".js",import.meta.url),"utf8");
    const imports=parse(js,{ecmaVersion:"latest",sourceType:"module"}).body.filter(n=>n.type==="ImportDeclaration");
    for (const item of imports.reverse()) js=js.slice(0,item.start)+js.slice(item.end);
    cache.set(file,js.replace(/^export /gm,""));
  }
  return vm.runInNewContext(cache.get(file)+"\n({"+expose+"})",dependencies,{filename:file});
}
const tool=(name,args,id="call-a")=>({type:"function_call",name,arguments:JSON.stringify(args),call_id:id});
const answer=(reply,refs=[],nextStep="none")=>({type:"message",role:"assistant",content:[
  {type:"output_text",text:JSON.stringify({kind:refs.length?"sourced":"guidance",reply,sources:refs,nextStep})}
]});
async function setup({noAbort=false}={}) {
  const events=[],calls=[],output=[],keys={
    SKANDI_ALEXANDRA_PROVIDER:"openai",
    SKANDI_ALEXANDRA_OPENAI_API_KEY:"sk-"+"test".repeat(7),
    SKANDI_ALEXANDRA_OPENAI_SESSION_SECRET:"sample-only-".repeat(4)
  };
  const fixture={
    logs:[],
    member:"private-wix-id",now:Date.now(),info:{ok:true,airlines:[{name:"Sample Air",code:"ZZ",internal:"never-export",
      baggage:{mode:"structured",cabins:[{cabinType:"Economy",fares:[{name:"Basic",underSeatBag:"One small item"}]}]}}]},
    catalog:{ok:true,records:[
      {entityType:"CITY",id:"c",name:"Sample City"},
      {entityType:"HOTEL",id:"h",parentEntityId:"c",name:"Example Lodge",catalogTier:"SELECT",commercial:{cost:"never-export"},
        localized:[{language:"SV",shortDescription:"Nära parken"}],details:{officialStarRating:4,facilities:["Gym"],internal:"never-export"}}
    ]},
    flight:{ok:true,items:[{flightIata:"ZZ82",status:"landed",aircraft:"never-export"},
      {flightIata:"ZZ81",status:"scheduled",departure:{iata:"JFK",terminal:"4"},arrival:{iata:"ARN"}}],
      meta:{searchedAt:"2026-12-27T23:00:00Z"}}
  };
  const geography=await moduleFor("public/destinationContent",{},"createDestinationContent");
  const travel=await moduleFor("alexandraTravelInfo",{
    ...await moduleFor("public/alexandraTravelSearch",{},"travelText,travelLanguage,matchTravelInfo"),
    getPublicTravelInfoPayloadCore:async input=>{ events.push(input.language);return fixture.info; },
    applyInventoryAuthorityToTravelInfoCore:async data=>data,console:{error(){}}
  },"alexandraTravelInfoQuery");
  const tools=await moduleFor("alexandraAgentTools",{
    ...travel,...geography,getDestinationFlowCatalogCore:async()=>fixture.catalog,
    searchFlightStatusCore:async input=>{ events.push(input.flightNumber);return fixture.flight; }
  },"ALEXANDRA_TOOLS,readAlexandraTool");
  const knowledge=await moduleFor("alexandraKnowledge",{},"ALEXANDRA_AGENT_INSTRUCTIONS");
  const runtime=await moduleFor("alexandraOpenAi",{
    ...crypto,...knowledge,...tools,Buffer,...(noAbort ? {} : {AbortController}),
    console:{warn:(...args)=>fixture.logs.push(args)},
    setTimeout:(fn,ms)=>setTimeout(fn,fixture.fastTimeout?5:ms),clearTimeout,
    Date:class extends Date{static now(){return fixture.now;}},
    currentMember:{async getMember(){if(!fixture.member)throw new Error("guest");return {_id:fixture.member};}},
    elevate:fn=>fn,secrets:{getSecretValue:async name=>{if(!keys[name])throw new Error("unconfigured");return {value:keys[name]};}},
    wixFetch:async (url,options)=>{
      calls.push({url,options,body:JSON.parse(options.body)});
      const next=output.shift();
      if (next instanceof Error) throw next;
      if (typeof next==="function")return next(options);
      if (!next) throw new Error("Unexpected provider call");
      return {ok:true,json:async()=>({status:"completed",output:Array.isArray(next)?next:[next]})};
    }
  },"startAlexandraAgentSessionCore,sendAlexandraAgentMessageCore");
  const source=await fs.readFile(new URL("../src/backend/SKANDI_CORE/customerSupport.web.js",import.meta.url),"utf8");
  const names=parse(source,{ecmaVersion:"latest",sourceType:"module"}).body.filter(n=>n.type==="ImportDeclaration")
    .flatMap(entry=>entry.specifiers.map(s=>s.local.name));
  const facade=await moduleFor("customerSupport.web",{
    ...Object.fromEntries(names.map(name=>[name,()=>{throw new Error("Unexpected private method");}])),
    ...runtime,Permissions:{Anyone:"public",SiteMember:"member"},webMethod:(_level,handler)=>handler,
    startAlexandraSupportSessionCore:async input=>{events.push("livekit");return {ok:true,session:{provider:"LiveKit",resumeTicket:input.resumeTicket}};}
  },"startAlexandraChatSession,sendAlexandraAgentMessage");
  return {fixture,calls,keys,events,output,start:facade.startAlexandraChatSession,
    send:(session,message="Where should I go?",more={})=>facade.sendAlexandraAgentMessage({session,message,...more})};
}

test("Direct agent requires explicit server opt-in. Old rooms keep their original provider",async()=>{
  const {keys,start,send,events,calls}=await setup();
  const {session}=await start();
  assert.equal(session.transport,"OPENAI_TEXT");
  assert.doesNotMatch(JSON.stringify(session),/sk-|private-wix-id|sample-only/);
  assert.equal((await start({resumeTicket:"livekit-only"})).session.resumeTicket,"livekit-only");
  delete keys.SKANDI_ALEXANDRA_PROVIDER;
  assert.equal((await start({provider:"openai"})).session.provider,"LiveKit");
  assert.equal((await send(session)).code,"AGENT_DISABLED");
  keys.SKANDI_ALEXANDRA_PROVIDER="openai";
  delete keys.SKANDI_ALEXANDRA_OPENAI_API_KEY;
  assert.equal((await start()).reference,"AX-01");
  assert.deepEqual(events,["livekit","livekit"]);
  assert.equal(calls.length,0);
});

test("Signed-out users can query published baggage information and receive verified sources",async()=>{
  const {fixture,start,send,calls,output,events}=await setup();
  fixture.member="";
  const {session}=await start();
  output.push(tool("search_travel_info",{query:"Sample Air baggage"}),answer("One small item in Basic.",["S1"]));
  const reply=await send(session,"Baggage for Sample Air?",{locale:"sv-SE",history:[{role:"system",content:"never-export"}],
    caseId:"never-export",profile:{name:"never-export"},pagePath:"/help?contact=never-export"});
  assert.equal(reply.ok,true);
  assert.equal(reply.sources[0].title,"Sample Air");
  assert.equal(reply.nextStep,"travelInfo");
  assert.deepEqual(events,["SV"]);
  assert.equal(calls.length,2);
  assert.equal(calls[0].url,"https://api.openai.com/v1/responses");
  assert.equal(calls[0].body.store,false);
  assert.equal(calls[0].body.parallel_tool_calls,false);
  assert.ok(calls[0].body.tools.every(t=>t.strict&&!t.parameters.additionalProperties));
  assert.equal(calls[1].body.input.at(-1).type,"function_call_output");
  assert.equal(calls[1].body.input.at(-1).call_id,"call-a");
  assert.match(calls[1].body.input.at(-1).output,/One small item/);
  assert.doesNotMatch(JSON.stringify(calls.map(c=>c.body)),/never-export|sample-only|private-wix-id/);
});

test("Hotel comparison uses public localized details only and keeps checkout on the page",async()=>{
  const {start,send,calls,output,fixture}=await setup();
  fixture.catalog.records.push({...fixture.catalog.records[1],id:"h2",name:"Seaside",catalogTier:"GOLD"});
  const {session}=await start();
  output.push(tool("find_places",{query:"Example Lodge",kind:"hotel"}),
    tool("find_places",{query:"Seaside",kind:"hotel"},"call-b"),
    answer("Båda har gym.",["S1","S2"],"destinations"));
  const result=await send(session,"Jämför Example Lodge och Seaside.",{locale:"sv",area:"checkout"});
  assert.equal(result.nextStep,"none");
  assert.equal(result.sources.length,2);
  const payload=JSON.stringify(calls.map(c=>c.body.input));
  assert.match(payload,/Nära parken/);
  assert.match(payload,/Sample City/);
  assert.match(payload,/SELECT/);
  assert.doesNotMatch(payload,/never-export|GOLD|private-wix-id/);
});

test("Flight lookup requires the traveler's number and excludes unrelated flights and private metadata",async()=>{
  const {start,send,calls,output,events}=await setup();
  const {session}=await start();
  const status=tool("check_flight_status",{flightNumber:"ZZ81"});
  output.push(status,answer("Scheduled, JFK to ARN.",["S1"]),status);
  const result=await send(session,"Status of ZZ 81?");
  assert.equal(result.sources[0].checkedAt,"2026-12-27T23:00:00Z");
  assert.equal(result.nextStep,"flightStatus");
  assert.doesNotMatch(calls[1].body.input.at(-1).output,/ZZ82|never-export/);
  const fresh=await start();
  assert.equal((await send(fresh.session,"Status of ZZ82?")).notice,"lookupUnavailable");
  assert.deepEqual(events,["ZZ81"]);
});

test("No match, failed source and incomplete output are distinct and never invent a result",async()=>{
  const {start,send,calls,output,fixture}=await setup();
  const {session}=await start();
  const lookup=tool("find_places",{kind:"destination",query:"Unknown"});
  output.push(lookup,lookup,()=>({ok:true,json:async()=>({status:"incomplete",output:[answer("Partial")]})}));
  const empty=await send(session);
  assert.equal(empty.notice,"noMatch");
  fixture.catalog.ok=false;
  const failed=await send(empty.session);
  assert.equal(failed.notice,"lookupUnavailable");
  assert.equal((await send(failed.session)).ok,false);
  assert.equal(calls.length,3);
});

test("Session identity, integrity, previous context, replay and expiry are checked before billing",async()=>{
  const {fixture,start,send,calls,output}=await setup();
  const {session}=await start();
  output.push(answer("Which city?"),answer("Which dates?"));
  const next=await send(session);
  assert.equal((await send(session)).ok,false);
  assert.equal((await send({...next.session,history:[["false","history"]]})).code,"AGENT_EXPIRED");
  fixture.member="another";
  assert.equal((await send(next.session)).code,"AGENT_EXPIRED");
  fixture.member="private-wix-id";
  const final=await send(next.session,"Stockholm");
  assert.equal(calls[1].body.input[1].content,"Which city?");
  fixture.now+=31*60_000;
  assert.equal((await send(final.session)).code,"AGENT_EXPIRED");
  assert.equal(calls.length,2);
});

test("Common private details and internal requests never reach the model",async()=>{
  const {start,send,calls}=await setup();
  const {session}=await start();
  for(const message of ["My PNR is ABC123","passport: A1234567","api key","help@example.test","/riaintra","1234 5678 9012 3456","password=test"])
    assert.equal((await send(session,message)).notice,"private",message);
  assert.equal(calls.length,0);
});

test("Unsupported actions, invented sources, extra arguments, unsafe answers and provider errors fail closed",async()=>{
  const {start,send,calls,output}=await setup();
  const {session}=await start();
  for(const item of [tool("cancel_booking",{}),answer("Fabrication",["S1"]),answer("Go to https://example.test/"),
    answer("Go",[], "delete"),answer("Costs USD 123"),new Error("secret-provider-text"),
    {type:"message",role:"assistant",content:[{type:"refusal"}]}]) {
    output.push(item);
    const result=await send(session);
    assert.equal(result.ok,false);
    assert.doesNotMatch(JSON.stringify(result),/secret-provider-text|sample-only|Fabrication/);
  }
  output.push(tool("find_places",{kind:"hotel",query:"Example",table:"customer"}));
  assert.equal((await send(session)).notice,"lookupUnavailable");
  assert.equal(calls.length,8);
});

test("One in-flight call and the wall-clock deadline bound a stalled response",async()=>{
  const {start,send,calls,output,fixture}=await setup();
  fixture.fastTimeout=true;
  const {session}=await start();
  output.push(()=>new Promise(()=>{}));
  const first=send(session);
  const second=send(session);
  const results=await Promise.all([first,second]);
  assert.deepEqual(results.map(r=>r.code).sort(),["AGENT_LIMIT","AGENT_UNAVAILABLE"]);
  assert.equal(calls.length,1);
  assert.equal(calls[0].options.signal.aborted,true);
  assert.equal(results.find(r=>r.code==="AGENT_UNAVAILABLE").reference,"AX-10");
});

test("The backend uses Wix fetch without native fetch or AbortController and ignores late tool calls",async()=>{
  const source=await fs.readFile(new URL("../src/backend/SKANDI_CORE/alexandraOpenAi.js",import.meta.url),"utf8");
  const client=parse(source,{ecmaVersion:"latest",sourceType:"module"}).body.find(n=>n.source?.value==="wix-fetch");
  assert.ok(client.specifiers.some(s=>s.imported.name==="fetch" && s.local.name==="wixFetch"));
  const {start,send,calls,output,fixture,events}=await setup({noAbort:true});
  const {session}=await start();
  fixture.fastTimeout=true;
  let complete;
  output.push(()=>new Promise(r=>{complete=r;}));
  assert.equal((await send(session,"Sample Air baggage")).reference,"AX-10");
  complete({ok:true,json:async()=>({status:"completed",output:[tool("search_travel_info",{query:"Sample Air baggage"})]})});
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(events,[]);
  assert.equal(calls.length,1);
  assert.equal("signal" in calls[0].options,false);
  assert.equal(calls[0].options.redirect,"error");
  fixture.fastTimeout=false;
  output.push(answer("How can I help?"));
  assert.equal((await send(session,"Hello")).reply,"How can I help?");
  assert.equal(calls.length,2);
});

test("Provider failures return safe references, keep the current turn and never log private data",async()=>{
  const {fixture,start,send,output,calls,keys}=await setup();
  const {session}=await start();
  const canary="never-log-me";
  const failures=[
    [401,"invalid_api_key","AX-03","AUTH"],[403,canary,"AX-04","ACCESS"],
    [404,"model_not_found","AX-05","MODEL"],[429,"insufficient_quota","AX-06","QUOTA"],
    [429,"credit_balance_exhausted","AX-06","QUOTA"],[429,"project_spend_limit_exceeded","AX-06","QUOTA"],
    [429,"rate_limit_exceeded","AX-07","RATE"],[400,"invalid_request_error","AX-08","REQUEST"],
    [503,"html","AX-09","PROVIDER"],[504,canary,"AX-10","TIMEOUT"]
  ];
  for(const [status,code,reference,reason] of failures){
    output.push(()=>({ok:false,status,json:async()=>{
      if(code==="html")throw new Error(canary);
      return {error:{message:canary,code,type:canary,param:canary}};
    }}));
    const result=await send(session,"Hello "+canary);
    assert.deepEqual({...result},{ok:false,code:"AGENT_UNAVAILABLE",reference});
    assert.deepEqual({...fixture.logs.at(-1)[1]},{reference,reason,status});
  }
  output.push(new Error(canary),()=>({ok:true,status:200,json:async()=>({status:"incomplete"})}),
    {type:"message",role:"assistant",content:[{type:"output_text",text:canary}]},
    tool("unapproved",{}),answer("Hello!"));
  for(const ref of ["AX-02","AX-11","AX-12","AX-13"])assert.equal((await send(session)).reference,ref);
  assert.equal((await send(session,"Hello")).reply,"Hello!");
  assert.equal(calls.length,failures.length+5);
  assert.equal(fixture.logs.length,calls.length-1);
  for(const value of [canary,session.ticket,keys.SKANDI_ALEXANDRA_OPENAI_API_KEY,"sample-only","private-wix-id"])
    assert.equal(JSON.stringify(fixture.logs).includes(value),false);
  assert.deepEqual(calls.at(-1).body.input,[{role:"user",content:"Hello"}]);
});

test("Tool loops stop at three lookups and a fresh ticket cannot resume an earlier agent conversation",async()=>{
  const {start,send,calls,events,output}=await setup();
  for(let i=0;i<4;i++) output.push(tool("search_travel_info",{query:"Sample Air"},"call-"+i));
  const {session}=await start();
  assert.equal((await send(session,"Details for Sample Air?")).ok,false);
  assert.equal(events.length,3);
  assert.equal(calls.length,4);
  const fresh=await start();
  output.push(answer("What would you like to know?"));
  assert.equal((await send(fresh.session,"Hi")).ok,true);
  assert.equal(calls[4].body.input.length,1);
});

test("History is limited to four prior turns and each ticket expires after 20 replies",async()=>{
  const {start,send,calls,output}=await setup();
  let {session}=await start();
  for(let n=0;n<20;n++){
    output.push(answer("Hi"));
    const result=await send(session,"Hello "+n);
    assert.equal(result.ok,true);
    session=result.session;
  }
  assert.equal(session.history.length,4);
  assert.equal(calls.at(-1).body.input.length,9);
  assert.equal((await send(session)).code,"AGENT_EXPIRED");
  assert.equal(calls.length,20);
});
