import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";

// Exercise the backend transport and response parser. Only Wix, HTTPS and the clock are simulated.
export function adobeFixture() {
  const source=readFileSync(new URL("../../src/backend/SKANDI_CORE/adobePdf.js",import.meta.url),"utf8")
    .replace(/^import .*;$/gm,"").replace(/^export /gm,"");
  const state={calls:[],result:{status:"done",metadata:{document:{
    page_count:7,pdf_version:"1.7",file_size:900,is_encrypted:false
  }}}};
  const url="https://pdf-services.adobe.io";
  const location=url+"/operation/pdfproperties/job/status";
  const json=(data,status=200)=>({ok:status<300,status,text:async()=>JSON.stringify(data)});
  const fetch=async(path,{method,body})=>{
    state.calls.push([method,path,body]);
    if(path===url+"/token")return state.deny?json({message:"private provider response"},401):json({access_token:"test"});
    if(path===url+"/assets")return json({uploadUri:"https://upload.example.test/asset",assetID:"test-asset"});
    if(path===url+"/operation/pdfproperties")return {ok:true,headers:{get:key=>key==="location"?location:null}};
    if(path!==location)throw Error("Unexpected request");
    if(state.pending>0){
      state.pending--;
      return json({status:"in progress"});
    }
    return json(state.result);
  };
  const https={request:(options,read)=>{
    const request=new EventEmitter();
    request.write=bytes=>{state.upload=bytes;};
    request.setTimeout=()=>{};
    request.end=()=>queueMicrotask(()=>{
      const response=new EventEmitter();
      response.headers={};
      response.statusCode=options.method===state.failBinary?403:200;
      read(response);
      if(options.method===state.abortBinary){
        response.emit("aborted");
        return;
      }
      if(options.method==="GET")response.emit("data",Buffer.from("%PDF"));
      response.emit("end");
    });
    return request;
  }};
  const secrets={getSecretValue:async name=>({value:name==="PDF_SERVICES_REGION"?"":"test"})};
  state.verify=Function("https","Buffer","fetch","secrets","elevate","setTimeout",
    source+"\nreturn getAdobePdfPropertiesFromUrl;")(https,Buffer,fetch,secrets,fn=>fn,fn=>fn());
  return state;
}
