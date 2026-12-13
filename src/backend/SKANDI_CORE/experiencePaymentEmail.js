// Server-only Wix custom trigger; follows bookingConfirmationEmail pattern.
import { customTrigger } from "@wix/automations";
import { auth } from "@wix/essentials";
import { secrets } from "wix-secrets-backend.v2";
import { elevate } from "wix-auth";
const runTrigger=auth.elevate(customTrigger.runTrigger);
const getSecretValue=elevate(secrets.getSecretValue);
const value=r=>String(typeof r==="string"?r:r?.value??r?.secretValue??r?.secret?.value??"").trim();
export async function experiencePaymentTriggerCore(){
  try{
    const id=value(await getSecretValue("SKANDI_EXPERIENCE_PAYMENT_TRIGGER_ID"));
    const ready=value(await getSecretValue("SKANDI_EXPERIENCE_PAYMENT_READY"));
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||ready.toLowerCase()!=="true")throw Error("NOT_READY");
    return id;
  }catch(_){const e=new Error("EXPERIENCE_EMAIL_NOT_CONFIGURED");e.publicMessage="The experience email automation is not configured and verified. Offer saved; no email requested.";throw e;}
}
export async function dispatchExperiencePaymentEmailCore(triggerId,payload){
  return runTrigger({triggerId,payload});
}
