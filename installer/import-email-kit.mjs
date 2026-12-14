// Build the private copy resource consumed by the existing email compiler.
// Reads only the pinned kit's catalog and MJML. Never imports samples or recipient data.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(process.argv[2] || 'SKANDI-Email-Kit');
const digest = data => createHash('sha256').update(data).digest('hex');
const manifest = readFileSync(resolve(root, 'SHA256SUMS.txt'), 'utf8');
assert.equal(digest(manifest), '797792096b49eccb4c4359a520726a4ade732ec54277f9dad2f9f24612cb764c', 'Review the release before changing the pinned kit');
const checks = new Map(manifest.trim().split(/\r?\n/).map(line => [line.slice(66), line.slice(0,64)]));
function read(path) {
  const raw = readFileSync(resolve(root, path), 'utf8');
  assert.equal(digest(raw), checks.get(path), path);
  return raw;
}
const parts = new Map(), copy = [];
for (const row of JSON.parse(read('catalog.json'))) {
  const {key, audience, locale, subject, preheader, fields, group, type, referenceCode} = row;
  const src = read(row.folder + '/' + locale + '.mjml');
  assert.deepEqual([...new Set([...src.matchAll(/\{\{(\w+)\}\}/g)].map(x => x[1]))].sort(), fields.slice().sort());
  // The Wix MJML editor encodes CSS child selectors as entities.
  const markup = src.replaceAll('.side > table > tbody > tr > td', '.side td[style*="direction:ltr"]');
  const sequence = markup.split(/(<[^>]+>)/).filter(Boolean).map(token => {
    if (!parts.has(token)) parts.set(token, parts.size);
    return parts.get(token);
  });
  copy.push([key,audience,locale,group,type,referenceCode,subject,preheader,fields,sequence]);
}
assert.equal(copy.length,532);
const array = list => '[\n' + [...list].map(x=>'  '+JSON.stringify(x)).join(',\n') + '\n]';
const output = '// Generated from SKANDI Email Kit 1.0 via installer/import-email-kit.mjs. Content only.\n' +
  'const fragments = ' + array(parts.keys()) + ';\n' +
  'const variations = ' + array(copy) + ';\n' +
  'export function forEachEmailCopy(visit) {\n' +
  '  for (const [key,audience,locale,group,type,referenceCode,subject,preheader,fields,sequence] of variations) {\n' +
  '    visit({key,audience,locale,group,type,referenceCode,subject,preheader,fields,markup:()=>sequence.map(i=>fragments[i]).join("")});\n' +
  '  }\n}\n';
const path = new URL('../src/backend/SKANDI_CORE/automationEmailCopy.js', import.meta.url);
if (process.argv.includes('--check')) assert.equal(readFileSync(path,'utf8'),output);
else writeFileSync(path,output);
console.log(copy.length, 'verified locale and audience variants');
