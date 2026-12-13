// Copy-only maintenance utility for a reviewed SKANDI public-asset relocation plan.
// Run locally with Node 22+; no credential is committed or printed.
// Default is dry-run. No SQL cutover or object deletion is performed here.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const plan=JSON.parse(await readFile(new URL('../supabase/maintenance/20261213-public-asset-relocation-plan.json',import.meta.url),'utf8'));
const copy=process.argv.includes('--copy');
const project='muvpffdnugzxjbnbpgac',bucket='skandi-public-assets';
const host='https://'+project+'.supabase.co',base=host+'/storage/v1';
if(plan.project!==project||plan.bucket!==bucket||!Array.isArray(plan.objects))throw Error('Unexpected storage plan');
const safePath=p=>typeof p==='string'&&p.length<=1500&&!p.split('/').some(v=>!v||v==='.'||v==='..'||/[\\\x00-\x1f]/.test(v));
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const encoded=p=>p.split('/').map(encodeURIComponent).join('/');
const targets=new Set(),sources=new Set(),ids=new Set();
for(const row of plan.objects){
  if(!idPattern.test(row.assetId)||!safePath(row.oldPath)||!safePath(row.newPath)||row.oldPath===row.newPath||!(/^[0-9a-f]{64}$/i.test(row.sha256))||!Number.isSafeInteger(row.bytes)||row.bytes<=0||row.newPath.split('/').length>4||targets.has(row.newPath)||sources.has(row.oldPath)||ids.has(row.assetId))throw Error('Invalid or conflicting plan row: '+row.assetId);
  targets.add(row.newPath);sources.add(row.oldPath);ids.add(row.assetId);
}
if([...targets].some(p=>sources.has(p)))throw Error('Target overlaps original objects');
console.log(JSON.stringify({mode:copy?'COPY ONLY':'DRY RUN',objects:plan.objects.length,totalBytes:plan.objects.reduce((n,r)=>n+r.bytes,0)},null,2));
if(!copy)process.exit(0);
const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!key)throw Error('Use an authorized server-side key from your local environment; do not paste it into chat or commit it.');
const auth={apikey:key,'Content-Type':'application/json'};
if(key.startsWith('eyJ'))auth.Authorization='Bearer '+key;
async function digest(path,allowMissing=false){
  const response=await fetch(base+'/object/public/'+bucket+'/'+encoded(path),{signal:AbortSignal.timeout(60000),cache:'no-store'});
  if(allowMissing&&[400,404].includes(response.status))return null;
  if(!response.ok||!response.body)throw Error('Public object read failed: '+response.status);
  const hash=createHash('sha256');let bytes=0;
  for await(const chunk of response.body){hash.update(chunk);bytes+=chunk.length;}
  return {sha256:hash.digest('hex'),bytes};
}
const matches=(row,d)=>Boolean(d&&d.sha256===row.sha256.toLowerCase()&&d.bytes===row.bytes);
const result=[];
for(const row of plan.objects){
  try{
    if(!matches(row,await digest(row.oldPath)))throw Error('Source SHA-256 or size differs from registered bytes');
    const existing=await digest(row.newPath,true);
    if(existing&&!matches(row,existing))throw Error('Target already contains different bytes');
    if(!existing){
      const response=await fetch(base+'/object/copy',{method:'POST',headers:auth,body:JSON.stringify({bucketId:bucket,sourceKey:row.oldPath,destinationKey:row.newPath}),signal:AbortSignal.timeout(60000)});
      if(!response.ok)throw Error('Storage copy failed: '+response.status);
    }
    if(!matches(row,await digest(row.newPath)))throw Error('Copied object SHA-256 or size verification failed');
    result.push({...row,state:'VERIFIED_COPY',verifiedAt:new Date().toISOString()});
  }catch(e){result.push({assetId:row.assetId,oldPath:row.oldPath,newPath:row.newPath,state:'BLOCKED',reason:String(e.message).slice(0,250)});}
  // Save checkpoints so an interrupted run does not lose its verification record.
  await writeFile(resolve('public-asset-copy-results.json'),JSON.stringify({project,bucket,results:result},null,2));
  console.log(result.length+'/'+plan.objects.length+' '+result.at(-1).state);
}
console.log('Original paths preserved. Review the result and perform an independently guarded reference cutover before any deletion.');
if(result.some(r=>r.state==='BLOCKED'))process.exitCode=1;
