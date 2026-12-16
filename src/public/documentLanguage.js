// Same preference store as masterPage. A language is never inferred from currency.
import { local } from "wix-storage-frontend";
export function preferredDocumentLanguage(){
  try{return String(JSON.parse(local.getItem("skandi_customer_settings_v1")||"{}").language||"").slice(0,16);}
  catch(_){return "";}
}
