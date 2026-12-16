import { parseDocument } from "./helpers/document-rich-parser.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
  const restRequest=async({table,method="GET",body,query})=>{
    if (table==="legal_policy_revisions") {
      if (method==="POST") f.history.push(body);
      return [];
    }
    assert.equal(table,"legal_policies");
    if(method==="PATCH"){
      if(f.race || query.updated_at!=="eq."+f.policy.updated_at || query.policy_id!=="eq."+f.policy.policy_id)return [];
      f.writes.push(body);Object.assign(f.policy,body);
    }
    return [structuredClone(f.policy)];
  };
  // The normal build isolates compiler dependencies. Use a byte stream double for storage checks.
  class PDFDocument extends EventEmitter {
    constructor(){super();this.pages=0;this.y=140;}
    addPage(){this.pages++;this.page={width:595,height:842,margins:{top:140,bottom:110}};this.y=140;return this;}
    heightOfString(){return 10;}widthOfString(v){return String(v).length*5;}
    font(){return this;}fontSize(){return this;}fillColor(){return this;}text(){return this;}moveDown(){return this;}
    rect(){return this;}fill(){return this;}switchToPage(){return this;}bufferedPageRange(){return {count:this.pages};}
    save(){return this;}restore(){return this;}lineWidth(){return this;}stroke(){return this;}moveTo(){return this;}lineTo(){return this;}
    addNamedDestination(){return this;}goTo(){return this;}openImage(){return {};}
    image(){return this;}
    end(){this.emit("data",Buffer.from("%PDF-1.7\nSample\n%%EOF\n"));this.emit("end");}
  }
  const rich=backend("documentRich",{parseDocument,Buffer},["normalizeRichHtml","richPlainText","renderRichSection"]);
  const pdf=backend("documentPdf",{...rich,PDFDocument,SVGtoPDF:()=>{},convert:v=>v,Buffer,createHash,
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
    }}},["generatePolicyFile","renderPolicyPdf","policyFileUrl","policyBlocks","policyLayout","printable"]);
  Object.assign(pdf,backend("documentEditions",{},["letterhead","policyLabel","policyEdition"]));
  const api=backend("policyControl",{...rich,...pdf,restRequest,requireStaffPortalSessionCore:async()=>f.session},
    ["previewPolicyPdfCore","getPolicyDocumentCore","regeneratePolicyPdfCore","getInternalLegalDocumentCore","savePolicyDocumentCore","publishPolicyDocumentCore"]);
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
  assert.equal(layout.letterhead.recipient,"Authorized SKANDI staff");
  assert.equal(layout.letterhead.owner,"Operations");
  assert.equal(layout.toc,true);
  assert.deepEqual(layout.sections.map(s=>s.depth),[0,1]);
  assert.equal(layout.summary,"Overview");
  assert.equal(layout.introduction,"Introduction");
  const external=f.policyLayout({...policy,brand:"SKANDI TRAVELS"});
  assert.equal(external.letterhead.brand,"travels");
  assert.equal(external.letterhead.classification,"External Publication");
  assert.equal(external.letterhead.recipient,"Customers and public readers");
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
