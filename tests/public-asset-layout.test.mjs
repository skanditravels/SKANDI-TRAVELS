import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../src/backend/SKANDI_CORE/assets.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('const clean='),source.indexOf('function extensionOf('));
const ctx=vm.createContext({randomUUID:()=>'unique',classifyAssetType:()=>'IMAGE'});vm.runInContext(helpers+'\nthis.path=assetUploadStoragePath;',ctx);
const input={libraryRoot:'AIRLINES',libraryFolder:'SAS Scandinavian Airlines',librarySubfolder:'Aircraft / Airbus A350-900 / Views / Cabin view',category:'CABIN VIEW',mimeType:'image/png',originalName:'Cabin Photo.png',id:'unique',date:new Date('2026-12-13T00:00:00Z')};
test('public uploads have only meaningful category folders, no date or repeated role paths',()=>{
 const path=ctx.path({...input,visibility:'PUBLIC'});
 assert.equal(path,'airlines/sas-scandinavian-airlines/aircraft-airbus-a350-900-views-cabin-view/unique-cabin-photo.png');
 assert.equal(ctx.path({...input,librarySubfolder:'',visibility:'PUBLIC'}),'airlines/sas-scandinavian-airlines/unique-cabin-photo.png');
 assert.notEqual(path,ctx.path({...input,id:'other',visibility:'PUBLIC'}));
 assert.doesNotMatch(path,/\/2026\/12\//);
});
test('private upload paths and metadata-only organizer remain unchanged',()=>{
 assert.match(ctx.path({...input,visibility:'PRIVATE'}),/\/cabin-view\/2026\/12\/unique-cabin-photo\.png$/);
 const organizer=source.slice(source.indexOf('async function organizeAsset('),source.indexOf('export async function organizeAssetCore('));
 assert.doesNotMatch(organizer,/storage_path\s*:|public_url\s*:/);
});
