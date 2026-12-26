import { parseDocument } from "./helpers/document-rich-parser.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

function backend(file,bindings,names) {
  const source=readFileSync(new URL("../src/backend/SKANDI_CORE/"+file+".js",import.meta.url),"utf8")
    .replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
  return new Function(...Object.keys(bindings),source+"\nreturn {"+names.join(",")+"}")( ...Object.values(bindings));
}
const policy={
  policy_id:"p1",document_id:"ST-123",title:"Sample",scope:"external",active:true,status:"Published",
  slug:"sample",version:"1.0",updated_at:"2026-12-01T09:00:00Z",pdf_status:"ready",
  pdf_file_url:"supabase://docunet-controlled/policies/st-123/previous.pdf",
  sections:[{title:"Arrival",bodyHtml:"Arrival hall",children:[{title:"Meeting",bodyHtml:"Terminal 2"}]}]
};
function fixture() {
  const f={policy:structuredClone(policy),writes:[],reads:[],history:[],files:[],session:{profile:{skId:"AA1111"},apps:[{id:"policy-control"}]}};
  f.drafts=[];
  const restRequest=async({table,method="GET",body,query})=>{
    if(table==="document_templates"&&query?.["payload->>source"]!=="eq.SKANDI_CONTENT_V1"){
      if(method==="POST"){
        const saved={id:randomUUID(),...structuredClone(body)};
        f.drafts.push(saved);
        return [structuredClone(saved)];
      }
      assert.equal(query.active,"eq.false");
      assert.equal(query["payload->>source"],"eq.SKANDI_POLICY_REVISION_V1");
      const found=f.drafts.filter(r=>r.active===false&&r.payload.source==="SKANDI_POLICY_REVISION_V1"&&
        (!query.id||query.id==="eq."+r.id)&&(!query.updated_at||query.updated_at==="eq."+r.updated_at)&&
        (query["payload->card->>review_state"]!=="neq.ARCHIVED"||r.payload.card.review_state!=="ARCHIVED")&&
        (!query.status||query.status==="eq."+r.status||query.status==="in.(DRAFT,PROCESSING)"&&["DRAFT","PROCESSING"].includes(r.status)));
      if(method==="PATCH")for(const r of found)Object.assign(r,structuredClone(body));
      if(query.select?.includes("card:payload"))return found.map(r=>({...r,card:r.payload.card}));
      return structuredClone(found);
    }
    if (table==="legal_policy_revisions") {
      if (method==="POST"){
        if(f.failLog==="before")throw Error("LOG_INTERRUPTED");
        f.history.push(structuredClone(body));
        if(f.failLog==="after")throw Error("LOG_INTERRUPTED");
      }
      if(method==="GET"&&query.revision_id)return f.history.filter(r=>query.revision_id==="eq."+r.revision_id);
      return [];
    }
    if(table==="document_templates"&&query["payload->>source"]==="eq.SKANDI_CONTENT_V1")
      return [{id:"11111111-1111-4111-8111-111111111111",revision:2}];
    assert.equal(table,"legal_policies");
    if(method==="PATCH"){
      if(f.race || query.updated_at!=="eq."+f.policy.updated_at || query.policy_id!=="eq."+f.policy.policy_id)return [];
      f.writes.push(body);Object.assign(f.policy,body);
    }
    return [structuredClone(f.policy)];
  };
  // The normal build isolates compiler dependencies. Use a byte stream double for storage checks.
  f.rects=[];f.words=[];
  class PDFDocument extends EventEmitter {
    constructor(){super();this.pages=0;this.y=140;}
    addPage(){this.pages++;this.page={width:595,height:842,margins:{top:140,bottom:110}};this.y=140;return this;}
    heightOfString(){return 10;}widthOfString(v){return String(v).length*5;}
    font(){return this;}fontSize(){return this;}fillColor(){return this;}text(...args){f.words.push(args);return this;}moveDown(){return this;}
    rect(...args){f.rects.push(args);return this;}fill(){return this;}switchToPage(){return this;}bufferedPageRange(){return {count:this.pages};}
    save(){return this;}restore(){return this;}lineWidth(){return this;}stroke(){return this;}moveTo(){return this;}lineTo(){return this;}
    addNamedDestination(){return this;}goTo(){return this;}openImage(){return {};}
    image(){return this;}
    end(){this.emit("data",Buffer.from("%PDF-1.7\nSample\n%%EOF\n"));this.emit("end");}
  }
  const rich=backend("documentRich",{parseDocument,Buffer},["checkSectionReferences","normalizeRichHtml","richPlainText","renderRichSection"]);
  const pdf=backend("documentPdf",{...rich,PDFDocument,...backend("documentArtwork",{},["travelsMark","groupMemberMark","letterheadBrands"]),SVGtoPDF:()=>{},convert:v=>v,Buffer,createHash,
    storageGetPublicUrl:async ({path})=>({publicUrl:"https://example.test/brand/"+path}),
    storageUploadBase64Object:async input=>{
      f.files.push(input);
      return {ok:true,sizeBytes:Buffer.from(input.dataBase64,"base64").length,path:input.path};
    },
    storageCreateSignedReadUrl:async input=>{
      f.reads.push(input);
      if(f.missing)throw Error("not found");
      return {signedUrl:"https://example.test/signed/"+input.path+"?token=sample"};
    },
    https:{get:(url,read)=>{
      const request=new EventEmitter();request.setTimeout=()=>{};
      queueMicrotask(()=>{
        const stream=Object.assign(new EventEmitter(),{headers:{"content-type":"application/pdf"},statusCode:200});
        read(stream);
        stream.emit("data",url.includes("/brand/")?Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'):f.corrupt?Buffer.from("bad"):Buffer.from(f.files.at(-1).dataBase64,"base64"));
        stream.emit("end");
      });
      return request;
    }}},["generatePolicyFile","renderDocumentPdf","renderPolicyPdf","policyFileUrl","policyBlocks","policyLayout","printable"]);
  Object.assign(pdf,backend("documentEditions",{},["letterhead","policyLabel","policyEdition","documentLanguage"]));
  Object.assign(pdf,backend("documentTranslations",{createHash},["reviewEditions","requireReviewedEditions"]));
  Object.assign(pdf,backend("documentContent",{restRequest},["policyContentLinks","verifyContentLinks"]));
  Object.assign(pdf,backend("documentPolicyRevisions",{restRequest},
    ["replacementKey","readReplacement","listReplacements","dueReplacements","writeReplacement"]));
  f.peers=new Map();
  Object.assign(pdf,backend("documentWorkflow",{createHash,documentStaffProfileCore:async id=>f.peers.get(id)},
    ["checkedProfile","recordEvent","publicFlow","requireRelease","reviewTransition","scheduleRelease","releaseDate","reviewNote"]));
  const distribution=backend("documentDistribution",{...pdf,EMAIL_PLATFORM:{siteUrl:"https://example.test"},
    SITE_MAP:{policies:"/policies",internalPolicies:"/staff/policies",uniformCenter:"/staff/uniform"}},["distributionReport"]);
  const api=backend("policyControl",{...distribution,uniformPolicyLinkedCore:(id,v)=>f.linked(id,v),SITE_MAP:{policies:"/about/legal/policies",internalPolicies:"/riaintra/home/legal-internal/policies-internal"},...rich,...pdf,restRequest,requireStaffPortalSessionCore:async()=>f.session},
    ["listPolicyDocumentsCore","policyDistributionCore","comparePolicyRevisionCore","policyReviewCore","archivePolicyDocumentCore","runPolicyReleaseSchedule","previewPolicyPdfCore","getPolicyDocumentCore","regeneratePolicyPdfCore","getInternalLegalDocumentCore","savePolicyDocumentCore","publishPolicyDocumentCore"]);
  const publicApi=backend("legalPolicy",{...pdf,restRequest,SITE_MAP:{policies:"/policies",legal:"/legal"}},["getPublicLegalDocumentCore"]);
  return Object.assign(f,api,publicApi,pdf);
}
const input={_id:policy.policy_id,expectedUpdatedAt:policy.updated_at};

test("policy generation verifies uploaded bytes before linking a fresh private file to the exact saved version",async()=>{
  const f=fixture();
  const result=await f.regeneratePolicyPdfCore({...input,sections:["ignored"],pdfUrl:"https://untrusted.test"});
  assert.equal(result.policy.pdfStatus,"ready");
  assert.match(result.policy.pdfUrl,/^https:\/\/example.test\/signed\//);
  assert.equal(f.policy.status,"Published");
  assert.equal(f.files[0].upsert,false);assert.equal(f.files[0].bucket,"docunet-controlled");
  assert.match(f.policy.pdf_file_url,/^supabase:\/\/docunet-controlled\/policies\/st-123\//);
  assert.equal(f.history[0].previous_snapshot.pdf_file_url,policy.pdf_file_url);
  assert.equal(f.history[0].snapshot.pdf_file_url,f.policy.pdf_file_url);
  assert.match(f.history[0].changed_fields.sha256,/^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(f.history),/token=/);
  await assert.rejects(f.regeneratePolicyPdfCore(input),/CHANGED_RELOAD/);
  assert.equal(f.files.length,1);
  const saved=await f.savePolicyDocumentCore({policy:{...result.policy,title:"Edited"}});
  assert.equal(saved.policy.pdfStatus,"pending");assert.equal(saved.policy.pdfUrl,"");
  assert.equal(f.policy.pdf_file_url,null);
});
test("denied, stale, corrupt and concurrent renders never replace the current policy PDF",async()=>{
  const f=fixture();
  f.session.apps=[];await assert.rejects(f.regeneratePolicyPdfCore(input),/ACCESS_REQUIRED/);
  f.session.isSystemAdmin=true;
  await assert.rejects(f.regeneratePolicyPdfCore({...input,expectedUpdatedAt:"older"}),/CHANGED_RELOAD/);
  assert.equal(f.files.length,0);
  f.corrupt=true;await assert.rejects(f.regeneratePolicyPdfCore(input),/VERIFICATION_FAILED/);
  f.corrupt=false;f.race=true;await assert.rejects(f.regeneratePolicyPdfCore(input),/NOT_CONFIRMED/);
  assert.equal(f.writes.length,0);assert.equal(f.history.length,0);
  assert.equal(f.policy.pdf_file_url,policy.pdf_file_url);
});
test("signed policy links require a current, correctly scoped policy path",async()=>{
  const f=fixture();
  const get=()=>f.getPublicLegalDocumentCore({slug:"sample"});
  assert.match((await get()).document.pdfUrl,/token=sample/);
  f.policy.pdf_file_url="supabase://docunet-controlled/policies/other/file.pdf";
  assert.equal((await get()).document.pdfUrl,"");
  f.policy.pdf_file_url="supabase://docunet-controlled/policies/st-123/../other/file.pdf";
  assert.equal((await get()).document.pdfUrl,"");assert.equal(f.reads.length,1);
  Object.assign(f.policy,policy,{scope:"internal"});
  await assert.rejects(get(),/LEGAL_DOCUMENT_NOT_FOUND/);
  assert.equal(f.reads.length,1);
  assert.match((await f.getInternalLegalDocumentCore({slug:"sample"})).document.pdfUrl,/token=sample/);
  f.missing=true;assert.equal((await f.getInternalLegalDocumentCore({slug:"sample"})).document.pdfUrl,"");
  f.policy.active=false;assert.equal((await f.getInternalLegalDocumentCore({slug:"sample"})).ok,false);
});
test("PDF supports Nordic text and nesting, fails visibly for unrenderable text",()=>{
  const f=fixture();
  assert.equal(f.printable("Ångström · Malmö · Ærø · €"),"Ångström · Malmö · Ærø · €");
  assert.throws(()=>f.printable("東京"),/FONT_UNSUPPORTED/);
  assert.deepEqual(f.policyBlocks(policy).map(s=>s.label),["1  Arrival","1.1  Meeting"]);
});

test("policy letterhead derives only from the canonical audience and brand and preserves the hierarchy",()=>{
  const f=fixture(),layout=f.policyLayout({...policy,brand:"ALTEA",scope:"internal",owner:"Operations",
    summary:"Overview",introduction_html:"Introduction",category:"Safety"});
  assert.equal(layout.kind,"POLICY");
  assert.equal(layout.letterhead.brand,"altea");
  assert.equal(layout.letterhead.classification,"Internal Use Only");
  assert.equal(layout.letterhead.recipient,undefined);
  assert.equal(layout.letterhead.owner,"Operations");
  assert.equal(layout.toc,true);
  assert.deepEqual(layout.sections.map(s=>s.depth),[0,1]);
  assert.equal(layout.summary,"Overview");
  assert.equal(layout.introduction,"Introduction");
  const external=f.policyLayout({...policy,brand:"SKANDI TRAVELS"});
  assert.equal(external.letterhead.brand,"travels");
  assert.equal(external.letterhead.classification,"External Publication");
  assert.equal(external.letterhead.recipient,undefined);
  const legacy=f.policyLayout({...policy,sections:[],body_html:"Existing policy text"});
  assert.equal(legacy.toc,false);
  assert.equal(legacy.introduction,"Existing policy text");
});

test("rich policy preview renders without changing the policy or uploading a file",async()=>{
  const f=fixture();
  const draft={documentId:"ST-123",title:"Draft preview",scope:"external",brand:"SKANDI TRAVELS",version:"1.0",
    sections:[{title:"Content",bodyHtml:"<p><strong>Bold</strong> and <em>italic</em></p><table><tr><th>Item</th><th>Value</th></tr><tr><td>A</td><td>B</td></tr></table>"}]};
  const preview=await f.previewPolicyPdfCore({policy:draft});
  assert.match(preview.base64,/^JVBER/);
  assert.equal(f.files.length,0);assert.equal(f.writes.length,0);assert.equal(f.history.length,0);
  f.session.apps=[];
  await assert.rejects(f.previewPolicyPdfCore({policy:draft}),/ACCESS_REQUIRED/);
});

test("current published editions have a fresh scoped PDF even with no archived file",async()=>{
  const f=fixture();
  Object.assign(f.policy,{pdf_file_url:null,pdf_status:"pending"});
  f.policy.sections[0].editions={language:"en",translations:{sv:{title:"Ankomst",summary:"Resan",sections:[
    {title:"Möte",bodyHtml:"Terminal 2",children:[]}
  ]}}};
  const input={slug:"sample",language:"sv-SE"};
  const check=({document:d})=>{
    assert.equal(d.language,"sv");
    assert.equal(d.title,"Ankomst");
    assert.equal(d.sections[0].title,"Möte");
    assert.equal(d.version,f.policy.version);
    assert.equal(d.editions,undefined);
    assert.ok(d.currentPdf?.base64);
  };
  check(await f.getPublicLegalDocumentCore(input));
  const fallback=await f.getPublicLegalDocumentCore({...input,language:"fi"});
  assert.equal(fallback.document.language,"en");
  assert.equal(fallback.document.sections[0].editions,undefined);
  f.policy.scope="internal";
  await assert.rejects(f.getPublicLegalDocumentCore(input),/LEGAL_DOCUMENT_NOT_FOUND/);
  check(await f.getInternalLegalDocumentCore(input));
  assert.equal(f.writes.length+f.files.length+f.history.length,0);
});

test("a policy can save unfinished translations but publication and active edits require current approval",async()=>{
  const f=fixture();
  Object.assign(f.policy,{active:false,status:"Draft",summary:"At the airport",sections:[
    {id:"arrival",title:"Arrival",bodyHtml:"<p>Follow the signs</p>",children:[
      {id:"meeting",title:"Meeting",bodyHtml:"<p>Terminal 2</p>",children:[]}
    ]}
  ]});
  const {policy:p}=await f.getPolicyDocumentCore({_id:"p1"});
  const linkedId="11111111-1111-4111-8111-111111111111";
  p.editions.shared=[{id:linkedId,revision:2,sectionId:"meeting"}];
  p.editions.translations.sv={title:"Ankomst",summary:"På flygplatsen",sections:[
    {id:"arrival",title:"Ankomst",bodyHtml:"<p>Följ skyltarna</p>",children:[
      {id:"meeting",title:"",bodyHtml:"",children:[]}
    ]}
  ]};
  const {policy:partial}=await f.savePolicyDocumentCore({policy:p});
  assert.equal(partial.translationReview.sv.state,"incomplete");
  assert.equal(partial.editions.shared[0].sectionId,"meeting");
  assert.deepEqual(f.policy.sections[0].editions.sharedIds,[linkedId]);
  assert.equal(f.policy.sections[0].editions.sharedVersions[linkedId],2);
  assert.equal(partial.editions.translations.sv.sections[0].children[0].title,"");
  const publish=p=>f.publishPolicyDocumentCore({_id:p._id,expectedUpdatedAt:p.updatedAt});
  const approve=policy=>f.savePolicyDocumentCore({policy,approveLanguages:["sv"],confirmTranslation:true});
  await assert.rejects(publish(partial),/TRANSLATION_INCOMPLETE/);
  await assert.rejects(approve(partial),/TRANSLATION_INCOMPLETE/);
  Object.assign(partial.editions.translations.sv.sections[0].children[0],{title:"Möte",bodyHtml:"<p>Terminal 2</p>"});
  partial.editions.reviews={sv:{by:"ZZ1234"}};
  const {policy:complete}=await f.savePolicyDocumentCore({policy:partial});
  assert.equal(complete.translationReview.sv.state,"review");
  assert.equal(complete.editions.reviews,undefined);
  await assert.rejects(publish(complete),/TRANSLATION_REVIEW/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...complete,status:"Published"}}),/TRANSLATION_REVIEW/);
  const pdf=await f.previewPolicyPdfCore({policy:complete,language:"sv-SE"});
  assert.match(pdf.base64,/^JVBER/);
  await assert.rejects(f.previewPolicyPdfCore({policy:complete,language:"da"}),/LANGUAGE_UNAVAILABLE/);
  f.session.permissionPreset="read-only";
  await assert.rejects(approve(complete),/ACCESS_REQUIRED/);
  delete f.session.permissionPreset;
  const {policy:signed}=await approve(complete);
  assert.equal(signed.translationReview.sv.by,"AA1111");
  assert.equal(signed.translationReview.sv.state,"approved");
  const {policy:live}=await publish(signed);
  live.sections[0].children[0].bodyHtml="<p>Terminal 3</p>";
  await assert.rejects(f.savePolicyDocumentCore({policy:live}),/TRANSLATION_REVIEW/);
  assert.equal(f.policy.sections[0].children[0].bodyHtml,"<p>Terminal 2</p>");
  const {document}=await f.getPublicLegalDocumentCore({slug:"sample",language:"sv"});
  assert.equal(document.sections[0].children[0].title,"Möte");
  assert.doesNotMatch(JSON.stringify(document),/reviews|translationReview|AA1111|ZZ1234/);
});

async function policyReviewFixture(){
  const f=fixture();
  Object.assign(f.policy,{active:false,status:"Draft",effective_date:"2026-01-01",
    sections:[{id:"A",title:"Service",bodyHtml:"<p>Old wording</p>",children:[]}]});
  for(const skId of ["AA1111","BB2222","CC3333"])f.peers.set(skId,{
    profile:{skId,departmentId:"Legal"},apps:[{id:"policy-control"}],authorized:true
  });
  f.as=skId=>{f.session=structuredClone(f.peers.get(skId));};
  f.as("AA1111");
  const {policy:p}=await f.getPolicyDocumentCore({_id:"p1"});
  await f.savePolicyDocumentCore({policy:p});
  f.decide=(decision,extra={})=>f.policyReviewCore({decision,policyId:"p1",updatedAt:f.policy.updated_at,confirmed:true,...extra});
  f.go=()=>f.publishPolicyDocumentCore({_id:"p1",expectedUpdatedAt:f.policy.updated_at});
  return f;
}

test("policy version comparison is bound to the selected policy and excludes staff notes, approval evidence and PDF paths",async()=>{
  const f=await policyReviewFixture();
  const {policy:p}=await f.getPolicyDocumentCore({_id:"p1"});
  p.sections[0].bodyHtml="<p>Revised wording</p>";
  await f.savePolicyDocumentCore({policy:p});
  await f.decide("SUBMIT",{reviewer:"BB2222",comment:"Private comment"});
  const params={policyId:"p1",updatedAt:f.policy.updated_at,revisionId:f.history[0].revision_id};
  const result=await f.comparePolicyRevisionCore(params);
  assert.match(result.design.sections[0].bodyHtml,/Old wording/);
  assert.match(result.current.sections[0].bodyHtml,/Revised wording/);
  assert.doesNotMatch(JSON.stringify(result),/Private comment|AA1111|fingerprint|pdf_file_url|supabase:/);
  await assert.rejects(f.comparePolicyRevisionCore({...params,updatedAt:"stale"}),/CHANGED_RELOAD/);
  f.history[0].snapshot.policy_id="someone-else";
  await assert.rejects(f.comparePolicyRevisionCore(params),/NOT_FOUND/);
});

test("controlled policy approval locks the saved wording and preserves reader and publication boundaries",async()=>{
  const f=await policyReviewFixture();
  await f.decide("SUBMIT",{reviewer:"BB2222"});
  const {policy:p}=await f.getPolicyDocumentCore({_id:"p1"});
  assert.equal(p.status,"In Review");
  await assert.rejects(f.go(),/APPROVAL_REQUIRED/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...p,active:true,status:"Published"}}),/APPROVAL_REQUIRED/);
  await assert.rejects(f.decide("APPROVE"),/REVIEWER/);
  f.as("CC3333");
  await assert.rejects(f.decide("APPROVE"),/REVIEWER/);
  f.as("BB2222");
  await f.decide("RETURN",{comment:"Confirm wording"});
  f.as("AA1111");
  const {policy:d}=await f.getPolicyDocumentCore({_id:"p1"});
  assert.equal(d.status,"Draft");
  await f.savePolicyDocumentCore({policy:{...d,title:"Confirmed wording"}});
  await f.decide("SUBMIT",{reviewer:"BB2222"});
  f.as("BB2222");
  await f.decide("APPROVE",{comment:"Reviewed privately"});
  assert.equal(f.policy.active,false);
  assert.equal(f.policy.approved_by_sk_id,"BB2222");
  await assert.rejects(f.go(),/APPROVAL_REQUIRED/);
  f.as("AA1111");
  const result=await f.go();
  assert.equal(result.policy.status,"Published");
  assert.equal(result.policy.releaseFlow.state,"PUBLISHED");
  const {document}=await f.getPublicLegalDocumentCore({slug:"sample"});
  assert.doesNotMatch(JSON.stringify(document),/Reviewed privately|releaseFlow|fingerprint|reviewer/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...result.policy,title:"Bypass"}}),/APPROVAL_REQUIRED/);
  const archived=await f.archivePolicyDocumentCore({_id:"p1",expectedUpdatedAt:f.policy.updated_at});
  await f.savePolicyDocumentCore({policy:{...archived.policy,status:"Draft"}});
  await assert.rejects(f.go(),/APPROVAL_REQUIRED/);
});

test("a scheduled policy release cannot run early, ignore cancellation, or bypass a revoked approval grant",async()=>{
  const f=await policyReviewFixture();
  await f.decide("SUBMIT",{reviewer:"BB2222"});
  f.as("BB2222");
  await f.decide("APPROVE");
  f.as("AA1111");
  const schedule=()=>f.decide("SCHEDULE",{runAt:"2099-01-01"});
  const due=()=>{f.policy.sections[0].editions.flow.runAt="2025-01-01";};
  await schedule();
  assert.equal((await f.runPolicyReleaseSchedule()).published,0);
  await assert.rejects(f.go(),/APPROVAL_REQUIRED/);
  await f.decide("UNSCHEDULE");
  await schedule();due();
  f.peers.get("BB2222").apps=[];
  await assert.rejects(f.runPolicyReleaseSchedule(),/SCHEDULE_FAILED/);
  assert.equal(f.policy.active,false);
  f.peers.get("BB2222").apps=[{id:"policy-control"}];
  await schedule();due();
  f.session={};
  assert.equal((await f.runPolicyReleaseSchedule()).published,1);
  assert.equal(f.policy.active,true);
  assert.equal((await f.runPolicyReleaseSchedule()).published,0);
});

test("policy references use stable nested IDs, reject missing destinations and honor the current internal route",async()=>{
  const f=fixture(),draft={documentId:"ST-123",title:"Policy",scope:"internal",brand:"SKANDI TRAVELS",version:"1.0",
    editions:{language:"en",letterhead:{fontSize:14},translations:{}},
    introductionHtml:'<p>See <a href="#ref-desk">Arrival desk</a></p>',
    sections:[{id:"start",title:"Arrival",bodyHtml:"Read this.",children:[{id:"desk",title:"Desk",bodyHtml:"Contact us."}]}]};
  assert.match((await f.previewPolicyPdfCore({policy:draft})).base64,/^JVBER/);
  draft.sections[0].children=[];
  await assert.rejects(f.previewPolicyPdfCore({policy:draft}),/CREATOR_REFERENCE/);
  f.policy.scope="internal";
  const {policy:record}=await f.getPolicyDocumentCore({_id:"p1"});
  assert.equal(record.route,"/riaintra/home/legal-internal/policies-internal?slug=sample");
  record.introductionHtml=draft.introductionHtml;
  await assert.rejects(f.savePolicyDocumentCore({policy:record}),/CREATOR_REFERENCE/);
  assert.equal(f.writes.length,0);
});

test("the navy strip stays empty on every policy page and the footer preserves copy identity",async()=>{
  const f=fixture();
  const file=await f.renderPolicyPdf({...policy,language:"sv",letterhead:{
    issuer:"Sample issuer",office:"Test office",contact:"test@example.test"
  }},true);
  const bars=f.rects.filter(([x,y,w])=>x===0&&y===0&&w===595);
  assert.ok(file.pages>1);
  assert.equal(bars.length,file.pages);
  assert.ok(bars.every(r=>r[3]===31));
  assert.ok(f.words.every(([,x,y])=>typeof y!=="number"||y>=31));
  assert.equal(f.words.filter(([v])=>v==="SAMPLE ISSUER").length,file.pages);
  assert.equal(f.words.filter(([v])=>v==="Test office\ntest@example.test").length,file.pages);
  assert.equal(f.words.filter(([v,,y])=>y>750&&/ST-123.*v1\.0.*Preview.*SV/.test(v)).length,file.pages);
});

test("a multilingual PDF returns one-based edition boundaries and single-language PDFs keep their old contract",async()=>{
  const f=fixture();
  const part=language=>({title:"Test",number:"T01",version:"1",layout:{language,kind:"MANUAL",sections:[{title:"Notes",body:"Example"}]}});
  const one=await f.renderDocumentPdf(part("sv"));
  assert.equal(one.editionPages,undefined);
  const multi=await f.renderDocumentPdf({...part("sv"),editions:["en","no","da","fi"].map(part)});
  assert.deepEqual(multi.editionPages,{sv:1,en:2,no:3,da:4,fi:5});
});

async function replacementFixture(){
  const f=await policyReviewFixture();
  await f.decide("SUBMIT",{reviewer:"BB2222"});f.as("BB2222");
  await f.decide("APPROVE");f.as("AA1111");
  await f.go();
  f.original=structuredClone(f.policy);
  f.step=async(d,decision,more={})=>(await f.policyReviewCore({decision,policyId:d._id,updatedAt:d.updatedAt,confirmed:true,...more})).policy;
  f.revise=async()=>{
    const draft=(await f.decide("REVISE")).policy;
    draft.sections[0].bodyHtml="<p>New release only</p>";
    draft.effectiveDate="2026-01-01";
    return (await f.savePolicyDocumentCore({policy:draft})).policy;
  };
  f.approve=async d=>{
    const pending=await f.step(d,"SUBMIT",{reviewer:"BB2222"});
    f.as("BB2222");
    const approved=await f.step(pending,"APPROVE");
    f.as("AA1111");
    return approved;
  };
  f.release=async d=>(await f.publishPolicyDocumentCore({_id:d._id,expectedUpdatedAt:d.updatedAt})).policy;
  return f;
}
test("a policy replacement remains private until approved and switches the original URL in one conditional write",async()=>{
  const f=await replacementFixture(),draft=await f.revise();
  assert.equal(draft.version,"1.1");
  assert.equal(draft.replacement.policyId,"p1");
  assert.equal(draft.active,false);
  assert.ok((await f.listPolicyDocumentsCore()).policies.some(r=>r._id===draft._id&&r.baseVersion==="1.0"));
  await assert.rejects(f.release(draft),/APPROVAL_REQUIRED/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...draft,active:true,status:"Published"}}),/APPROVAL_REQUIRED/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...draft,scope:"internal"}}),/METADATA/);
  await assert.rejects(f.savePolicyDocumentCore({policy:{...draft,version:"0.8"}}),/METADATA/);
  const compared=await f.comparePolicyRevisionCore({policyId:draft._id,updatedAt:draft.updatedAt,revisionId:"@published"});
  assert.match(compared.design.sections[0].bodyHtml,/Old wording/);
  assert.match(compared.current.sections[0].bodyHtml,/New release/);
  const approved=await f.approve(draft);
  await assert.rejects(f.savePolicyDocumentCore({policy:draft}),/CHANGED_RELOAD/);
  assert.deepEqual(f.policy,f.original);
  assert.doesNotMatch(JSON.stringify(await f.getPublicLegalDocumentCore({slug:"sample"})),/New release|replacementId|DCR-/);
  const count=f.writes.length;
  const live=await f.release(approved);
  assert.equal(f.writes.length,count+1);
  assert.equal(live._id,"p1");
  assert.equal(live.slug,"sample");
  assert.equal(live.pdfUrl,"");
  assert.equal(f.policy.sections[0].bodyHtml,"<p>New release only</p>");
  assert.equal(f.history.at(-1).previous_snapshot.version,"1.0");
  assert.equal(f.history.at(-1).snapshot.version,"1.1");
  assert.equal(f.drafts[0].status,"PUBLISHED");
  await assert.rejects(f.release(approved),/CHANGED_RELOAD/);
  const rev=f.history.at(-1).revision_id;
  const restore=await f.step(live,"RESTORE",{revisionId:rev,prior:true,comment:"Reinstate wording",title:"Forged"});
  assert.match(restore.sections[0].bodyHtml,/Old wording/);
  assert.equal(restore.version,"1.2");
  assert.equal(restore.releaseFlow.required,true);
  assert.equal(restore.approvedBySkId,"");
  assert.equal(f.policy.version,"1.1");
  await assert.rejects(f.release(restore),/APPROVAL_REQUIRED/);
  await assert.rejects(f.step(live,"RESTORE",{revisionId:rev,prior:true,comment:""}),/REVIEW_NOTE/);
});
test("policy replacement scheduling rechecks staff, preserves concurrent updates and releases only once",async()=>{
  for(const mode of ["ok","revoked","changed","cancelled","race"]){
    const f=await replacementFixture(),d=await f.approve(await f.revise());
    const scheduled=await f.step(d,"SCHEDULE",{runAt:"2099-01-01"});
    assert.equal((await f.runPolicyReleaseSchedule()).published,0);
    if(mode==="cancelled")await f.step(scheduled,"UNSCHEDULE");
    const task=f.drafts[0].payload;
    task.policy.sections[0].editions.flow.runAt=task.card.run_at="2026-01-01";
    if(mode==="revoked")f.peers.get("BB2222").apps=[];
    if(mode==="changed")f.policy.updated_at="2098-02-02";
    if(mode==="race")f.race=true;
    f.session={};
    if(mode==="ok"||mode==="cancelled")assert.equal((await f.runPolicyReleaseSchedule()).published,mode==="ok"?1:0);
    else await assert.rejects(f.runPolicyReleaseSchedule(),/SCHEDULE_FAILED/);
    assert.equal(f.policy.version,mode==="ok"?"1.1":"1.0");
    assert.equal(f.policy.active,true);
    assert.equal((await f.runPolicyReleaseSchedule()).published,0);
  }
});

test("interrupted policy releases reconcile the audit entry without repeating the publication",async()=>{
  for(const failLog of ["before","after"]){
    const f=await replacementFixture(),approved=await f.approve(await f.revise());
    f.failLog=failLog;
    await assert.rejects(f.release(approved),/LOG_INTERRUPTED/);
    assert.equal(f.policy.version,"1.1");
    const count=f.writes.length,record=f.drafts[0];
    const open=async()=>(await f.getPolicyDocumentCore({_id:approved._id})).policy;
    const pending=await open();
    assert.equal(pending.replacement.processing,true);
    assert.doesNotMatch(JSON.stringify(pending),/previous_snapshot|Old wording/);
    await assert.rejects(f.release(pending),/STILL_PROCESSING/);
    record.updated_at=new Date(Date.now()-125000).toISOString();
    f.failLog=null;
    const recovered=await f.release(await open());
    assert.equal(recovered.version,"1.1");
    assert.equal(f.writes.length,count);
    assert.equal(f.history.filter(h=>h.changed_fields?.replacementId===approved._id).length,1);
    assert.equal(f.history.at(-1).previous_snapshot.version,"1.0");
    assert.equal(record.status,"PUBLISHED");
    assert.equal(record.payload.prior,undefined);
  }
});

test("the policy reviewer can comment on a nested section and an author can safely archive a returned draft",async()=>{
  const f=await replacementFixture(),draft=await f.revise();
  draft.sections[0].children=[{id:"b",title:"Directions",bodyHtml:"<p>Right</p>"}];
  const saved=(await f.savePolicyDocumentCore({policy:draft})).policy;
  const review=await f.step(saved,"SUBMIT",{reviewer:"BB2222"});
  const dated=await f.step(review,"DEADLINE",{due:"2099-01-01"});
  const reminder=await f.step(dated,"REMIND");
  f.as("BB2222");
  const issue=await f.step(reminder,"RETURN",{sectionId:"b",comment:"Verify the route"});
  assert.equal(issue.releaseFlow.events.at(-1).section.number,"1.1");
  const archive=()=>f.archivePolicyDocumentCore({_id:issue._id,expectedUpdatedAt:issue.updatedAt});
  await assert.rejects(archive(),/APPROVAL_REQUIRED/);
  f.as("AA1111");
  await archive();
  assert.deepEqual(f.policy,f.original);
  assert.equal((await f.listPolicyDocumentsCore()).policies.some(p=>p._id===issue._id),false);
  await assert.rejects(f.release(issue),/CHANGED_RELOAD/);
});

test("policy distribution checks the actual reader slug and version while replacements stay private",async()=>{
  const f=await replacementFixture();
  const inspect=(d=f.policy)=>f.policyDistributionCore({policyId:d._id||d.policy_id,updatedAt:d.updatedAt||d.updated_at});
  const before=structuredClone([f.history,f.policy,f.writes,f.files]);
  const active=await inspect();
  assert.equal(active.ready,true,JSON.stringify(active.checks));
  assert.equal(active.destinations[0].href,"https://example.test/policies?slug="+f.policy.slug);
  assert.equal(active.publishedAt,f.policy.published_at);
  assert.doesNotMatch(JSON.stringify(active),/supabase|fingerprint|pdf_file_url|base64/);
  assert.deepEqual([f.history,f.policy,f.writes,f.files],before);
  const draft=await f.revise();
  assert.equal((await inspect(draft)).ready,false);
  const approved=await f.approve(draft);
  const next=await inspect(approved);
  assert.equal(next.ready,true,JSON.stringify(next.checks));
  assert.equal(next.destinations[0].href,undefined);
  f.policy.updated_at="2026-12-25T20:10:00.000Z";
  assert.equal((await inspect(approved)).ready,false);
  await assert.rejects(inspect(f.original),/POLICY_CHANGED_RELOAD/);
});

test("Uniform Center is a separate conditional on the exact published internal policy",async()=>{
  const f=fixture();
  f.policy.scope="internal";
  const inspect=()=>f.policyDistributionCore({policyId:"p1",updatedAt:f.policy.updated_at});
  f.linked=()=>false;
  const first=await inspect();
  assert.equal(first.destinations[0].href,"https://example.test/staff/policies?slug=sample");
  assert.equal(first.destinations[1].status,"unlinked");
  f.linked=(id,v)=>id==="ST-123"&&v==="1.0";
  assert.equal((await inspect()).destinations[1].href,"https://example.test/staff/uniform");
  f.linked=()=>{throw Error("UNIFORM_POLICY_CHANGED");};
  const failed=await inspect();
  assert.equal(failed.destinations[1].status,"attention");
  assert.equal(failed.destinations[0].status,"available");
  assert.deepEqual(f.writes,[]);
});
