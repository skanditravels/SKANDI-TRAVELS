import assert from "node:assert/strict";
import test from "node:test";
import { adobeFixture } from "./helpers/adobe-pdf.mjs";

// Keep the optional provider adapter covered independently from DocuNet's private parser.
const check=service=>service.verify({url:"https://example.test/asset.pdf"});
test("Adobe PDF Properties still reads job metadata, including earlier response shapes",async()=>{
  const service=adobeFixture();
  service.pending=1;
  const verified=await check(service);
  assert.equal(verified.pageCount,7);
  assert.equal(verified.pdfVersion,"1.7");
  assert.equal(service.upload.toString(),"%PDF");
  assert.deepEqual(JSON.parse(service.calls.find(([,url])=>url.endsWith("/operation/pdfproperties"))[2]),
    {assetID:"test-asset",pageLevel:false});
  service.result={status:"done",metadata:{document:{pageCount:7,pdfVersion:"1.7"}}};
  assert.equal((await check(service)).pageCount,7);
  service.result={status:"done",pdfProperties:{document:{pageCount:2}}};
  assert.equal((await check(service)).pageCount,2);
});

test("Adobe PDF Properties rejects invalid counts and returns safe transport errors",async()=>{
  const service=adobeFixture();
  for(const page_count of [undefined,null,0,1.5,true,[2],"abc"]){
    service.result={status:"done",metadata:{document:{page_count}},pageCount:123};
    await assert.rejects(check(service),/ADOBE_PDF_PAGE_COUNT_MISSING/);
  }
  for(const [scenario,code] of [
    [{failBinary:"GET"},"SOURCE_FAILED"],
    [{abortBinary:"GET"},"SOURCE_FAILED"],
    [{deny:true},"ACCESS_FAILED"],
    [{failBinary:"PUT"},"UPLOAD_FAILED"],
    [{result:{status:"failed",error:{message:"private provider response"}}},"JOB_FAILED"],
    [{result:{status:"in progress"}},"TIMEOUT"]
  ]){
    await assert.rejects(check(Object.assign(adobeFixture(),scenario)),{message:"ADOBE_PDF_"+code});
  }
});
