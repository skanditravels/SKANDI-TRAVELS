// Internal only. Call after requireOwnedCart / the ALTEA booking grant. Do not
// pass a client-supplied booking, template, recipient or storage path here.
import { createHash } from "crypto";
import { loadBookingRows } from "backend/SKANDI_CORE/documentBookingTables";
import { restRequest, storageCreateSignedReadUrl, storageUploadBase64Object } from "backend/SKANDI_CORE/supabaseServer";
import { bookingEdition, bookingLanguage, chooseEdition, bookingProjection, resolveBookingSections, documentFacts } from "backend/SKANDI_CORE/documentEditions";
import { renderDocumentPdf, verifyBytes } from "backend/SKANDI_CORE/documentPdf";
import { SITE_MAP } from "public/siteMap";

export async function publishedBookingDefinition(code){
  if(!["C01","C02"].includes(code))throw new Error("DOCUMENT_DEFINITION_NOT_FOUND");
  const rows=await restRequest({table:"document_definitions",query:{code:"eq."+code,limit:2,
    select:"code,active,template_version,settings,field_schema,customer_instance_access"}});
  if(!Array.isArray(rows)||rows.length!==1||rows[0].code!==code||!rows[0].active)throw new Error("DOCUMENT_DEFINITION_NOT_FOUND");
  const def=rows[0];
  // The unconfigured system catalog keeps the current itinerary / invoice.
  if(!def.field_schema?.layout?.creator){
    if(def.settings?.source==="DOCUMENT_CREATOR"||Object.keys(def.field_schema||{}).length)throw new Error("DOCUMENT_FORM_LOCKED");
    return null;
  }
  return def;
}
export async function reservationEdition(booking,variant,preview=false,context=null){
  const code=variant==="BOOKING_CONFIRMATION"?"C01":variant==="INVOICE"?"C02":"";
  if(!code)return null;
  const def=await publishedBookingDefinition(code);
  if(!def)return null;
  let source=booking,cart;
  if(booking.cart_id){
    const select=["cart_id,updated_at,payload->>documentLanguage,payload->>language,payload->>customerLanguage,payload->>locale",
      "searchLanguage:payload->search->>language",bookingProjection(def.field_schema)].filter(Boolean).join(",");
    const carts=await restRequest({table:"booking_carts",query:{cart_id:"eq."+booking.cart_id,limit:2,select}});
    if(carts.length>1)throw new Error("DOCUMENT_BOOKING_REQUIRED");
    const locale=carts[0]&&bookingLanguage({payload:carts[0]})||carts[0]?.searchLanguage;
    if(carts[0]){
      cart=carts[0];
      if(carts[0].cart_id!==booking.cart_id)throw Error("DOCUMENT_BOOKING_REQUIRED");
      const projected=Object.fromEntries(Object.entries(carts[0]).filter(([key])=>key.startsWith("dc_")));
      source={...booking,...projected,payload:{...booking.payload,...(locale?{documentLanguage:locale}:{})}};
    }
  }
  const layout=def.field_schema.layout;
  const scoped=context&&{...context,airOrder:booking.payload?.duffelOrder||booking.payload?.airOrder};
  const rows=layout.sections?.some(s=>s.repeat)
    ?await loadBookingRows(resolveBookingSections(layout,documentFacts(source)),restRequest,{cart,context:scoped,bookingId:booking.id}):{};
  return bookingEdition(def,source,{preview,rows});
}
// Keep customer copies outside the DocuNet staff file browser.
const bucket="skandi-private-assets";
const folder=cart=>"booking-confirmations/"+createHash("sha256").update(cart.cart_id).digest("hex")+"/";
function issuedLink(cart,id){
  return SITE_MAP.documentFiller+"?bookingId="+encodeURIComponent(cart.cart_id)+"&documentId="+encodeURIComponent(id);
}
async function privateLink(cart,hash){
  if(!/^[a-f0-9]{64}$/.test(hash))throw new Error("DOCUMENT_FILE_INVALID");
  const path=folder(cart)+hash+".pdf";
  const link=await storageCreateSignedReadUrl({bucket,path,expiresIn:3600});
  if(link.public!==false||!link.signedUrl?.startsWith("https://"))throw new Error("DOCUMENT_FILE_INVALID");
  return link.signedUrl;
}
export async function prepareConfirmation(cart,memberId,reference){
  const def=await publishedBookingDefinition("C01");
  if(!def)return null;
  const language=chooseEdition(def.field_schema.layout,bookingLanguage(cart),true);
  const version=def.template_version;
  const title=def.field_schema.layout.translations?.[language]?.title||def.field_schema.layout.title;
  if(def.settings?.requires_approval||def.settings?.requires_signature){
    // Restricted records remain behind the member's own access check. A
    // guest link or an unapproved re-render cannot substitute for a record.
    if(!memberId||cart.member_id!==memberId)throw new Error("DOCUMENT_APPROVAL_REQUIRED");
    const records=await restRequest({table:"document_instances",query:{
      select:"id,status,booking_id,document_code,issued_at,issued_payload,superseded_by_document_id",
      document_code:"eq.C01",booking_id:"eq."+cart.cart_id,status:"in.(ISSUED,SENT,ACKNOWLEDGED)",
      superseded_by_document_id:"is.null",order:"issued_at.desc",limit:2}});
    const r=records[0],p=r?.issued_payload;
    if(records.length!==1||!r.id||!r.issued_at||r.superseded_by_document_id||r.booking_id!==cart.cart_id||
      r.document_code!=="C01"||!["ISSUED","SENT","ACKNOWLEDGED"].includes(r.status)||
      p?.form?.version!==version||p?.form?.schema?.layout?.creator!==def.field_schema.layout.creator||
      p.form.schema.layout.language!==language||def.settings.requires_approval&&!p.execution?.approved||
      def.settings.requires_signature&&!p.execution?.signed)throw new Error("DOCUMENT_APPROVAL_REQUIRED");
    return {title,url:issuedLink(cart,r.id),receipt:{code:"C01",language,version,id:r.id}};
  }
  const layout=def.field_schema.layout;
  const source={...cart,booking_reference:reference};
  const rows=layout.sections?.some(s=>s.repeat)
    ?await loadBookingRows(resolveBookingSections(layout,documentFacts(source)),restRequest,{cart,owned:true}):{};
  const edition=bookingEdition(def,source,{rows});
  return {title,edition,receipt:{code:"C01",language,version}};
}
export async function saveConfirmation(cart,prepared,reference){
  if(!prepared?.edition)return prepared;
  const {layout,version,fields}=prepared.edition;
  const file=await renderDocumentPdf({title:layout.title,number:reference,version,date:cart.created_at,
    classification:"C01",sections:fields,layout});
  const path=folder(cart)+file.sha256+".pdf";
  const upload=await storageUploadBase64Object({bucket,path,dataBase64:file.base64,mimeType:"application/pdf",upsert:false});
  if(!upload.ok||upload.sizeBytes!==file.size||upload.path!==path)throw new Error("DOCUMENT_FILE_INVALID");
  const url=await privateLink(cart,file.sha256);
  await verifyBytes(url,file);
  return {...prepared,url,receipt:{...prepared.receipt,hash:file.sha256}};
}
export async function confirmationDownload(cart){
  if(cart.status!=="Confirmed")return null;
  const [row]=await restRequest({table:"customer_notifications",query:{notification_id:"eq.SKANDI_BOOKING_CONFIRMED:"+cart.cart_id,
    type:"eq.BOOKING_CONFIRMATION_EMAIL",entity_id:"eq."+cart.cart_id,select:"entity_id,payload",limit:1}});
  const r=row?.payload?.document;
  if(!r||r.code!=="C01"||row.entity_id!==cart.cart_id)return null;
  const url=r.id?issuedLink(cart,r.id):await privateLink(cart,r.hash);
  return {language:r.language,version:r.version,url};
}
