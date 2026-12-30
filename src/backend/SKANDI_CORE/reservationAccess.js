// Shared by the Reservations and agent desk SiteMember boundaries.
// Keep the authorization path independent of providers and document rendering.
import { getStaffPortalSessionCore } from "backend/SKANDI_CORE/staffAuth";

const clean=(v,n=12000)=>String(v??"").trim().slice(0,n);
const lower=(v,n=12000)=>clean(v,n).toLowerCase();
const arr=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};

function normalizedPermissionValues(session){
  const p=obj(session?.profile);
  return new Set([
    ...arr(session?.permissionKeys),...arr(session?.permissions),
    ...arr(session?.allowedApps),...arr(session?.permissionGroups),
    ...arr(p.permissionKeys),...arr(p.allowedApps),...arr(p.permissionGroups)
  ].map(x=>lower(typeof x==="string"?x:(x?.id||x?.key||x?.permission),160)).filter(Boolean));
}
export async function requireReservationsAccessCore({write=false}={}){
  const session=await getStaffPortalSessionCore();
  if(!session?.loggedIn||!session?.authorized){
    const e=new Error("AUTH_REQUIRED");e.code="AUTH_REQUIRED";throw e;
  }
  const p=obj(session.profile),keys=normalizedPermissionValues(session);
  const all=lower(session.permissionPreset||p.permissionPreset,80)==="all"||keys.has("system-admin");
  const hasApp=all||keys.has("altea")||keys.has("occ_controller")||keys.has("sales")||keys.has("dcs")||
    arr(session.allowedApps).map(x=>lower(typeof x==="string"?x:(x?.id||x?.key),100)).includes("altea");
  if(!hasApp){
    const e=new Error("ALTEA_ACCESS_DENIED");e.code="ALTEA_ACCESS_DENIED";throw e;
  }
  if(write&&!all&&lower(session.permissionPreset||p.permissionPreset,80)==="read-only"){
    const e=new Error("ALTEA_WRITE_ACCESS_DENIED");e.code="ALTEA_WRITE_ACCESS_DENIED";throw e;
  }
  return session;
}
