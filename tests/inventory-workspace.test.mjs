import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";

const get=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const dir="altea-embeds/inventory-control/";
const window={};
const workspace=await get(dir+"skandi-inventory-workspace.js");
vm.runInNewContext(workspace,{window});
vm.runInNewContext(await get("riaintra-embeds/media-control/skandi-asset-studio.js"),{window});
const w=window.SkandiInventoryWorkspace, studio=window.SkandiAssetStudio;
const plain=v=>JSON.parse(JSON.stringify(v));

test("the page loads its workspace before React and delegates writes to the owning editors",async()=>{
  const html=await get(dir+"skandi-inventory-control.html");
  const app=await get(dir+"skandi-inventory-control.js");
  assert.ok(html.includes("skandi-inventory-workspace.css"));
  assert.ok(html.indexOf("skandi-inventory-workspace.js")>html.indexOf("skandi-walkaround-workbook.js"));
  assert.ok(html.indexOf("skandi-inventory-workspace.js")<html.indexOf("skandi-inventory-control.js"));
  assert.doesNotMatch(workspace,/localStorage|sessionStorage|innerHTML|INVENTORY_\w*(?:SAVE|APPLY|PUBLISH|DELETE|IMPORT)|\bfetch\(/);
  for(const component of ["Desk","Calendar","PackageBoard","Changes"])assert.ok(app.includes("Workbench."+component));
  assert.match(app,/expectedReview:row.review.revision/);
  assert.match(app,/revision:result.revision,proposed:result.proposed,approved:true/);
});

const record={id:"one",name:"Åre walking tour",code:"WALK",entityType:"GUIDED_TOUR",source:"MANUAL",status:"PUBLISHED",active:true};
const row={record,owner:"A",lineage:["Sweden"],mine:true,findings:[],rank:4};
test("lookup folds accents, matches multiple terms and keeps aircraft keys distinct",()=>{
  const items=w.indexRows([row],[{id:"one",airlineCode:"SK",aircraftCode:"359",aircraftName:"Aircraft"}],
    [{type:"AIRCRAFT",section:"walkaround",title:"Views missing",rows:[{id:"one"}]}]);
  assert.equal(items.length,2);
  assert.equal(w.queryRows(items,{q:"are Sweden walk"})[0].record,record);
  assert.equal(w.queryRows(items,{q:"SK 359",queue:"Findings"})[0].findings[0].section,"walkaround");
  assert.equal(w.queryRows(items,{queue:"Mine"}).length,1);
  assert.equal(w.queryRows(items,{queue:"Pinned",pins:["AIRCRAFT:one"]})[0].record.entityType,"AIRCRAFT");
  assert.equal(w.queryRows(items,{type:"GUIDED_TOUR",q:"359"}).length,0);
});

test("report counts distinct blocked records and preserves unassigned groups",()=>{
  const items=w.indexRows([{...row,blocker:true,rank:0,findings:[{issue:"Code"},{issue:"Title"}]},
    {...row,record:{...record,id:"two",status:"REVIEW"},owner:""}],[],[{title:"Code",rows:[{issue:"Code",type:record.entityType,id:record.id}]}]);
  assert.equal(items[0].findings.length,2);
  assert.deepEqual(plain(w.reportRows(items,"source")),[{key:"MANUAL",published:1,review:1,blockers:1,count:2,unassigned:1}]);
  assert.equal(w.reportRows(items,"owner").length,2);
  assert.equal(w.queryRows(items,{queue:"Blockers"}).length,1);
});

test("session review tabs deduplicate without losing context on close",()=>{
  const empty={tabs:[],active:"",recent:[],pins:["a"]};
  const state=["a","b","a"].reduce((s,key)=>w.sessionTab(s,key),empty);
  assert.deepEqual(plain(state.tabs),["a","b"]);
  assert.deepEqual(plain(state.recent),["a","b"]);
  assert.equal(w.sessionTab(state,"a",true).active,"b");
  assert.equal(w.sessionTab(state,"b",true).active,"a");
  assert.equal(empty.tabs.length,0);
  assert.equal(Array.from({length:30},(_,i)=>i).reduce((s,n)=>w.sessionTab(s,String(n)),empty).recent.length,10);
});

test("draft summary includes visibility and changed placements without disclosing payloads",()=>{
  const a={record:{name:"A",customerVisible:false},media:[{id:"a"}]};
  const b={record:{name:"B",customerVisible:true,payload:{notes:"sensitive"}},media:[{id:"b"}]};
  const changes=w.changeList(a,b);
  assert.equal(changes.length,3);
  assert.doesNotMatch(JSON.stringify(changes),/sensitive/);
  assert.deepEqual(plain(w.changeList(a,a)),[]);
});

test("translation and sales reviews reject stale versions, empty proposals and incomplete arrays",()=>{
  const data={ok:true,revision:"r1",fields:[{field:"title",source:"Hi"},{field:"highlights",source:["Text"]}],proposed:{title:"Hej",highlights:["Text"]}};
  assert.ok(w.validReview("translation",data,"r1"));
  assert.equal(w.validReview("translation",data,"r2"),false);
  assert.equal(w.validReview("translation",{...data,proposed:{title:"Hej",highlights:[]}},"r1"),false);
  assert.equal(w.validReview("translation",{...data,proposed:{}},"r1"),false);
  assert.equal(w.validReview("sales",{ok:true,revision:"r1",issues:[]},"r1"),true);
  assert.equal(w.validReview("sales",data,"r1"),false);
});

const dated={id:"row",entityId:"one",updatedAt:"rev",status:"OPEN",capacityTotal:10,sold:2,held:3,available:5,publicPrice:100,currency:"EUR",priceBasis:"PER_PERSON",supplierCost:60};
test("calendar uses service dates across leap months and year boundaries",()=>{
  const feb=w.monthGrid("2028-02");
  assert.equal(feb.length,42);
  assert.equal(feb[0],"2028-01-31");
  assert.ok(feb.includes("2028-02-29"));
  assert.ok(w.monthGrid("2026-12").includes("2027-01-01"));
  assert.equal(w.monthGrid("2027-13").length,0);
});

test("revenue scenarios keep each row's price basis and preserve allocation and revision",()=>{
  const s=w.simulate(Object.freeze(dated),record,20,-5);
  assert.deepEqual(plain(s),{price:120,capacity:5,margin:50});
  assert.equal(dated.updatedAt,"rev");
  assert.equal(w.simulate({...dated,supplierCost:0},record,0,1).margin,null);
  assert.equal(w.simulate({...dated,currency:"JPY"},record,1.2,0).price,101);
  assert.equal(w.simulate({...dated,publicPrice:12.345},record,0,1).price,12.345);
  assert.ok(w.simulate(dated,record,0,-6).reason);
  assert.ok(w.simulate(dated,record,-100,0).reason);
  assert.ok(w.simulate(dated,record,0,0.5).reason);
});

test("untrusted or unsellable stock cannot be proposed as open stock",()=>{
  for(const patch of [{id:""},{entityId:"other"},{updatedAt:""},{stopSale:true},{blackout:true},{status:"STOP_SALE"},{sold:11},
    {available:0},{priceBasis:""},{currency:""},{publicPrice:0},{supplierReference:"external"},{payload:{hotelAllotmentPlanning:true}}]){
    assert.ok(w.simulate({...dated,...patch},record,5,0).reason,JSON.stringify(patch));
  }
  for(const patch of [{source:"TIQETS"},{source:"DUFFEL"},{source:""},{entityType:"CAR_RENTAL"},{active:false},{status:"ARCHIVED"}])
    assert.ok(w.simulate(dated,{...record,...patch},5,0).reason);
});

test("itinerary respects saved sequence and service days, inactive links and other relations",()=>{
  const component={relationType:record.entityType,targetEntityId:record.id,sequenceNo:20,payload:{packagePlanning:{role:"INCLUDED",serviceDay:2,quantity:2}}};
  const list=[{relationType:"COUNTRY",sequenceNo:99},component,{...component,active:false},
    {...component,targetEntityId:"other",sequenceNo:10}];
  const plan=w.itinerary(list,[record],{startDate:"2027-12-31",endDate:"2028-01-01"},(_,kind)=>kind===record.entityType);
  assert.equal(plan.length,2);
  assert.ok(plan[0].issues.includes("Check link"));
  assert.equal(plan[1].date,"2028-01-01");
  assert.equal(plan[1].issues.length,0);
  const revised=w.reorder(list,plan.map(p=>p.index),0,1);
  assert.equal(revised[1].sequenceNo,10);
  assert.equal(revised[1].payload,component.payload);
  assert.equal(revised[2],list[2]);
  assert.equal(revised[0],list[0]);
  assert.equal(component.sequenceNo,20);
  assert.equal(w.reorder(list,[3,1],-1,0),list);
  const invalid=w.itinerary([component],[record],{startDate:"2027-01-01",endDate:"2027-01-01"},()=>true);
  assert.ok(invalid[0].issues.includes("Outside package dates"));
});

const pending={hash:"a".repeat(64),category:{value:"HERO"},tags:{value:"Light, Cabin"},file:{name:"private.jpg"},review:{checked:true},receipts:{source:{id:"skip"}}};
test("media plans persist only pending editorial metadata and never upload authority",()=>{
  const plan=studio.writePlan([pending,{...pending,done:true}]);
  assert.deepEqual(plain(plan.items),[{hash:pending.hash,category:"HERO",tags:"Light, Cabin"}]);
  const restored=studio.readPlan({...plan,items:[{...plan.items[0],approved:true,folder:"ignored"}]});
  assert.deepEqual(plain(restored.get(pending.hash)),{category:"HERO",tags:"Light, Cabin"});
  assert.equal(restored.has("b".repeat(64)),false);
  assert.equal(studio.tagList("Light, Cabin","cabin, Air, air"),"Light, Cabin, Air");
});

test("media plans reject malformed, duplicate, oversized and unscanned entries",()=>{
  assert.throws(()=>studio.writePlan([pending,pending]));
  assert.throws(()=>studio.writePlan([{...pending,hash:null}]));
  const plan=studio.writePlan([pending]);
  assert.throws(()=>studio.readPlan({...plan,format:"unknown"}));
  assert.throws(()=>studio.readPlan({...plan,items:Array(101).fill(plan.items[0])}));
  for(const patch of [{hash:"name"},{tags:"x\n"},{category:"x".repeat(121)}]){
    assert.throws(()=>studio.readPlan({...plan,items:[{...plan.items[0],...patch}]}));
  }
});
