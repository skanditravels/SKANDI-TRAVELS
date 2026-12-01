// Bounded File Control pilot. Filename and extracted-text signals only; no OCR.
export function classify(originalName,text,sha256){
 const name=String(originalName||"");
 const ext=name.includes(".")?name.slice(name.lastIndexOf(".")+1).toLowerCase():"";
 const stem=ext?name.slice(0,-ext.length-1):name;
 const normalized=stem.replace(/[_-]+/g," ").toLowerCase();
 const technical=/^(js|mjs|cjs|jsx|ts|tsx|java|css|scss|html|htm|md|markdown|json|xml|yaml|yml|toml|ini|sql|py|sh|swift|go|rb|php|rs|lock|config)$/.test(ext);
 const image=/^(jpg|jpeg|png|gif|webp|avif|heic|tiff|svg|bmp)$/.test(ext);
 const evidence=normalized+" "+String(text||"").slice(0,262144);
 const restricted=/\b(?:passport\s*(?:number|no\.?|#)|social security number|personnummer|payroll|payslip|salary statement|bank statement|employee record|employment agreement|passenger manifest|passenger list|medical record|tax return|non.disclosure agreement|credentials)\b/i.test(evidence)||/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[_-]?key|service[_-]?role[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["'][^"'\n]{12,}["']/i.test(evidence)||/^(env|pem|p12|pfx|key|kdbx|keystore)$/.test(ext)||/^\.env(?:\.|$)/i.test(name);
 const base={method:text?"bounded-text":"filename-only",confidence:"LOW",preserveName:technical,restricted,usageRights:"UNVERIFIED",origin:"UNK",brand:null,category:"Unclassified",proposedFolder:"90_REVIEW_AND_DUPLICATES/01_UNCLASSIFIED",proposedName:name};
 if(restricted)return {...base,confidence:"HIGH",category:"Restricted",proposedFolder:"95_RESTRICTED_RECORDS/07_RESTRICTED_REVIEW"};
 const suggest=(folder,category,dep,type,brand=null,confidence="MEDIUM",origin="UNK",title=stem)=>{
  const safe=String(title).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,100)||"File";
  return {...base,confidence,category,brand,origin,proposedFolder:folder,proposedName:technical?name:`${origin}-${dep}-${type}__${safe}__UNVERIFIED__${sha256.slice(0,12)}${ext?"."+ext:""}`};
 };
 const brands=[["Norwegian","norwegian(?: air shuttle)?","NORWEGIAN"],["SAS","sas|scandinavian airlines","SAS"],["Delta Air Lines","delta air lines|delta airlines","DELTA_AIR_LINES"],["American Airlines","american airlines","AMERICAN_AIRLINES"],["United Airlines","united airlines","UNITED_AIRLINES"],["JetBlue","jetblue|jet blue","JETBLUE"],["Norse Atlantic Airways","norse atlantic(?: airways)?","NORSE_ATLANTIC_AIRWAYS"],["Finnair","finnair","FINNAIR"],["Lufthansa","lufthansa","LUFTHANSA"],["KLM","klm(?: royal dutch airlines)?","KLM"],["Air France","air france","AIR_FRANCE"],["British Airways","british airways","BRITISH_AIRWAYS"],["SWISS","swiss(?: international air lines)?","SWISS"],["Icelandair","icelandair","ICELANDAIR"],["Thai Airways","thai airways(?: international)?","THAI_AIRWAYS"],["Aegean Airlines","aegean airlines","AEGEAN_AIRLINES"],["Air Canada","air canada","AIR_CANADA"],["Iberia","iberia","IBERIA"],["Bangkok Airways","bangkok airways","BANGKOK_AIRWAYS"]];
 if(image&&/\b(?:logo|wordmark|logotype)\b/.test(normalized)&&!/\b(?:screenshot|aircraft|cabin|boarding pass)\b/.test(normalized)){
  const matches=brands.filter(b=>new RegExp("\\b(?:"+b[1]+")\\b","i").test(normalized));
  if(matches.length===1){const b=matches[0];return {...suggest("02_OPERATIONS_AND_INVENTORY/08_SUPPLIERS_AND_PARTNERS/01_AIRLINES/"+b[2]+"/01_LOGOS_AND_WORDMARKS","Partner / Airline","AIR","DESIGN",b[0],"MEDIUM","EXT",b[0]+"-Logo"),assetType:"Logo"}}
  return suggest("01_BRANDING/05_LOGOS_AND_WORDMARKS","Branding","BRAND","DESIGN");
 }
 if(/\b(?:draft|wip)\b/i.test(normalized))return suggest("10_WORKING_DRAFTS/"+(technical?"06_CODE_AND_HTML":image?"04_IMAGES_AND_DESIGN":"01_DOCUMENTS"),"Draft","UNK",technical?"CODE":image?"DESIGN":"DOC");
 if(technical){
   if(ext==="sql")return suggest("07_TECH_AND_DEV/05_DATABASE_AND_SQL","Development / SQL","IT","CODE",null,"HIGH");
   if(/\b(?:sample|fixture|mock|example|demo)\b/.test(normalized))return suggest("07_TECH_AND_DEV/09_TEST_FIXTURES_AND_SAMPLES","Development / Sample","IT","CODE");
   const targets=[["RIAINTRA",/\bria\s*intra\b/i,"02_RIA_INTRA"],["ALTEA",/\baltea\b/i,"03_ALTEA"],["SKANDI Travels",/\bskandi\s+travels\b/i,"01_SKANDI_TRAVELS"]].filter(x=>x[1].test(evidence.slice(0,3000)));
   if(targets.length===1)return suggest("07_TECH_AND_DEV/"+targets[0][2],"Development / "+targets[0][0],"IT","CODE");
   return suggest("07_TECH_AND_DEV/"+(/^(md|markdown)$/.test(ext)?"06_DOCUMENTATION_AND_MARKDOWN":/^(html|htm)$/.test(ext)?"08_HTML_AND_PROTOTYPES":"07_STANDALONE_CODE_AND_SNIPPETS"),"Development / Unverified","IT","CODE");
 }
 if(image){if(/\bscreenshot\b/.test(normalized))return suggest("06_MEDIA_AND_PRODUCT_DESIGN/10_SCREENSHOTS_AND_REFERENCES","Screenshot","UI","PHOTO");return suggest("06_MEDIA_AND_PRODUCT_DESIGN/01_PHOTOS","Media / Unidentified","UNK","PHOTO",null,"LOW")}
 const docRules=[
 [/\b(?:booking terms|privacy policy|legal agreement|contract)\b/i,"03_CORPORATE_GOVERNANCE/02_LEGAL_AND_CONTRACTS","Legal","LEGAL","AGR"],
 [/\b(?:employee handbook|staff handbook)\b/i,"04_PEOPLE_AND_FINANCE/01_HR_GENERAL","HR","HR","HBK"],
 [/\b(?:uniform manual|uniform regulation)\b/i,"04_PEOPLE_AND_FINANCE/03_UNIFORM_CENTER","Uniform","UC","MAN"],
 [/\bpress release\b/i,"03_CORPORATE_GOVERNANCE/07_COMMUNICATIONS_AND_PRESS","Press","COM","PR"],
 [/\bhotel inventory\b/i,"02_OPERATIONS_AND_INVENTORY/02_HOTELS","Inventory / Hotel","HOTEL","INV"]];
 const found=docRules.filter(r=>r[0].test(evidence.slice(0,3000)));
 if(found.length===1)return suggest(found[0][1],found[0][2],found[0][3],found[0][4]);
 if(/^(zip|rar|7z|tar|gz)$/.test(ext))return suggest("08_RELEASES_AND_PROJECT_PACKAGES/01_RECEIVED_PACKAGES","Package / Unverified","IT","PACKAGE");
 return base;
}
