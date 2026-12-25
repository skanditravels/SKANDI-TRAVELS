import { letterheadBrands, travelsMark, groupMemberMark } from "backend/SKANDI_CORE/documentArtwork";

// Standalone HTML documents do not load the Document Creator stylesheet.
// A controlled edition is body content inside one document-wide letterhead.
const logoRoot="https://muvpffdnugzxjbnbpgac.supabase.co/storage/v1/object/public/skandi-public-assets/logos/";
const esc=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
export function htmlLetterhead(head={},invoice=false){
  const brand=head.brand||"travels";
  if(!Object.hasOwn(letterheadBrands,brand))throw new Error("CREATOR_LETTERHEAD");
  const [label,file]=letterheadBrands[brand];
  const logo=brand==="travels"?"data:image/png;base64,"+travelsMark:logoRoot+file;
  const office=[...new Set([head.office,head.registeredContact,head.contact].map(v=>String(v||"").trim()).filter(Boolean))];
  const legal=[head.issuer,head.region!=="INT"&&head.region,head.registration&&"Org.nr "+head.registration].filter(Boolean).join("  •  ");
  const minimal=head.footerStyle==="minimal";
  const member=!minimal&&(brand!=="group"||head.footerStyle==="group");
  const footer=[legal,head.footerText].filter(Boolean).map(esc).join("<br>")||(minimal?"":esc(label));
  const css=`<style>
    .sk-band{height:31pt;background:#022e64;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    .sk-mast,.sk-end{color:#465e7d;display:flex;gap:14pt;align-items:center;justify-content:space-between;font:8pt/1.4 Arial,sans-serif;break-inside:avoid;overflow-wrap:anywhere}
    .sk-mast{position:relative;padding:13pt 0;text-align:right;border-bottom:1px solid #d8e2ec;margin-bottom:16pt}
    .sk-mast:after{content:"";position:absolute;left:0;bottom:-1px;width:13%;border-bottom:1px solid #009fa5}
    .sk-mast b{display:block;text-transform:uppercase;font-size:8.4pt;letter-spacing:.035em;color:#022e64;margin-bottom:2pt}
    .sk-mast img{width:26%;max-width:112pt;height:36pt;object-fit:contain;object-position:left center}
    .sk-end{margin-top:20pt;padding-top:10pt;border-top:1px solid #d8e2ec;font-size:7.5pt}
    .sk-end img{width:25%;max-width:94pt;height:14pt;object-fit:contain;object-position:right center}
    @media print{@page{margin:0 0 32pt}body{box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:44pt 36pt 0!important}.sk-band{position:fixed;top:0;left:0;right:0;margin:0!important}.sk-mast{padding-top:0}}
  </style>`;
  const top=`<div class="sk-band" aria-hidden="true"></div><div class="sk-mast"><img ${invoice?'id="brand_logo" ':""}src="${logo}" alt="${esc(label)}"><div><b>${esc(head.issuer||label)}</b>${office.map(esc).join("<br>")}</div></div>`;
  const end=footer||member?`<div class="sk-end"><div>${footer}</div>${member?'<img alt="'+(brand==="group"?esc(label):"SKANDI Group Member")+'" src="'+(brand==="group"?logo:"data:image/jpeg;base64,"+groupMemberMark)+'">':""}</div>`:"";
  return {css,top,end};
}
