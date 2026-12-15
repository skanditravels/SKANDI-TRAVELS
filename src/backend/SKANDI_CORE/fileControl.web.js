import { Permissions,webMethod } from "@wix/web-methods";
import { fileControlCore } from "backend/SKANDI_CORE/fileControl";
const allowed=new Set(["LIST","PREPARE","FINALIZE","DOWNLOAD","HISTORY","CORRECT","RETURN","ARCHIVE","CATEGORIES","HANDOFF","RELEASE"]);
export const handleFileControlAction=webMethod(Permissions.SiteMember,async request=>{
 const a=String(request?.action||"").toUpperCase();
 if(!allowed.has(a))return {ok:false,error:"UNKNOWN_ACTION"};
 try {return {ok:true,...await fileControlCore(a,request?.input||{})};}
 catch(error){const c=String(error?.message||"");if(["PGRST205","42P01"].includes(error?.supabase?.code))return {ok:false,error:"FILE_CONTROL_NOT_CONFIGURED"};
 const known=/^(?:FILE_CONTROL_ACCESS_DENIED|INVALID_ID|FILE_NOT_FOUND|INVALID_NAME|INVALID_FOLDER|INVALID_UPLOAD|UPLOAD_SIZE_MISMATCH|FILE_NOT_AVAILABLE|FILE_CHANGED_RELOAD|FILE_CHANGED_OR_RESTRICTED|TECHNICAL_FILENAME_PROTECTED|TARGET_NOT_VERIFIED|CHECK_MEDIA_DUPLICATE|PREPARATION_FAILED|CHECK_DESTINATION|RELEASE_NOT_READY|RELEASE_NOT_CONFIRMED)$/.test(c);return {ok:false,error:known?c:"FILE_CONTROL_REQUEST_FAILED"};}
});
