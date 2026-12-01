import { Permissions,webMethod } from "@wix/web-methods";
import { fileControlCore } from "backend/SKANDI_CORE/fileControl";
const allowed=new Set(["LIST","PREPARE","FINALIZE","DOWNLOAD","HISTORY","CORRECT","RETURN","ARCHIVE"]);
export const handleFileControlAction=webMethod(Permissions.SiteMember,async request=>{
 const a=String(request?.action||"").toUpperCase();
 if(!allowed.has(a))return {ok:false,error:"UNKNOWN_ACTION"};
 try {return {ok:true,...await fileControlCore(a,request?.input||{})};}
 catch(error){const c=String(error?.message||"");const known=/^(?:FILE_CONTROL_ACCESS_DENIED|INVALID_ID|FILE_NOT_FOUND|INVALID_NAME|INVALID_FOLDER|INVALID_UPLOAD|UPLOAD_SIZE_MISMATCH|FILE_NOT_AVAILABLE|FILE_CHANGED_RELOAD|FILE_CHANGED_OR_RESTRICTED|TECHNICAL_FILENAME_PROTECTED)$/.test(c);return {ok:false,error:known?c:"FILE_CONTROL_REQUEST_FAILED"};}
});
