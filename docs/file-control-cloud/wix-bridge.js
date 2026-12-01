// INTEGRATION CANDIDATE ONLY. Do not publish without verifying actual Wix page,
// route, component ID, staff app permission and receiver binding.
// Place in the verified Wix page controller after the page is provisioned.
import { handleFileControlAction } from "backend/SKANDI_CORE/fileControl.web";
export function bindFileControl(html){
 html.onMessage(async event=>{
   const m=event?.data||{};
   if(m.source!=="SKANDI_FILE_CONTROL"||m.type!=="FILE_CONTROL_ACTION")return;
   const p=m.payload||{};
   if(!/^\d{1,12}$/.test(String(p.requestId)))return;
   const result=await handleFileControlAction({action:p.action,input:p.input});
   html.postMessage({source:"SKANDI_WIX_PARENT",type:"FILE_CONTROL_RESULT",payload:{requestId:p.requestId,result}});
 });
}
