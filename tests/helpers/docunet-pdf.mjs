import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const {PDFDocument}=createRequire(new URL("../../scripts/package.json",import.meta.url))("pdf-lib");
const source=readFileSync(new URL("../../src/backend/SKANDI_CORE/docuNetPdf.js",import.meta.url),"utf8")
  .replace(/^import .*;$/gm,"").replace(/^export /gm,"");
export const objectUrl=path=>"https://example.test/storage/v1/object/sign/docunet-controlled/"+path;

// Exercise the production parser and byte reader. Only the private HTTPS response is simulated.
export async function pdfFixture(count=3, useObjectStreams=true) {
  const doc=await PDFDocument.create();
  for(let i=0;i<count;i++)doc.addPage().drawText("Test page "+(i+1));
  const bytes=Buffer.from(await doc.save({useObjectStreams,addDefaultPage:false}));
  const state={bytes,reads:[],type:"application/pdf",status:200};
  const https={get:(target,read)=>{
    state.reads.push(target.href);
    const request=new EventEmitter();
    request.destroy=()=>request.emit("close");
    queueMicrotask(()=>{
      const response=Object.assign(new EventEmitter(),{headers:{"content-type":state.type},
        statusCode:state.status,destroy(){this.destroyed=true;}});
      read(response);
      if(state.abort)response.emit("aborted");
      else if(!response.destroyed){
        response.emit("data",state.bytes.subarray(0,50));
        response.emit("data",state.bytes.subarray(50));
        response.emit("end");
      }
      request.emit("close");
    });
    return request;
  }};
  state.verify=Function("https","Buffer","createHash","PDFDocument",source+"\nreturn inspectDocuNetPdf;")(
    https,Buffer,createHash,PDFDocument);
  return state;
}
