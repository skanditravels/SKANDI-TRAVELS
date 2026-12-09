import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";

const root = new URL("../altea-embeds/inventory-control/",import.meta.url);
const js=readFileSync(new URL("skandi-inventory-control.js",root),"utf8");
const css=readFileSync(new URL("skandi-inventory-control.css",root),"utf8");

test("inventory phone source parses and preserves the shared record actions",()=>{
  const result=spawnSync(process.execPath,["--input-type=module","--check"],{input:js,encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  const actions=js.slice(js.indexOf("function InventoryRecordActions("),js.indexOf("function RecordEditor("));
  for(const handler of ["onSave","onValidate","onPublish","onUnpublish","onArchive","reviewSales"]){
    assert.ok(actions.includes("onClick=${"+handler+"}"),handler);
  }
  assert.match(actions,/Unsaved changes/);
  assert.match(actions,/ic-more-toggle/);
  assert.match(actions,/aria-expanded=\$\{moreActions\}/);
  assert.match(actions,/ic-secondary-actions/);
  assert.match(js,/mobileRecord=\$\{true\}/);
  assert.match(css,/\.ic-phone-section,\.ic-more-toggle\{display:none\}/);
  assert.match(css,/\.ic-modal-actions,\.ic-secondary-actions\{display:contents\}/);
  assert.match(css,/\.modal\.ic-record-modal\{[^}]*grid-template-rows:auto minmax\(0,1fr\) auto/);
  assert.match(css,/\.ic-record-modal>\.modalbody\{[^}]*overflow:auto/);
  assert.match(css,/\.ic-record-modal>\.modalhead>\.toolbar>\.ic-modal-actions\{[^}]*grid-row:3/);
  assert.match(css,/\.ic-record-actions>\.ic-secondary-actions\.is-open\{display:grid/);
});

test("phone editors retain shared section state and evidence constraints",()=>{
  assert.ok(js.includes('Record section<select className="select" value=${tab} onChange=${e=>{setTab(e.target.value);'));
  assert.ok(js.includes('Property section<select className="select" value=${tab} onChange=${e=>setTab(e.target.value)}'));
  assert.match(js,/className="tabs ic-editor-tabs"/);
  assert.match(js,/className="tabs ic-property-tabs"/);
  const evidence=js.slice(js.indexOf("function VerificationEvidenceEditor("),js.indexOf("function inventoryDraftKey("));
  assert.match(evidence,/role="table" aria-label="Field verification checklist"/);
  assert.match(evidence,/className="ic-evidence-hit"/);
  assert.ok(evidence.includes('disabled=${states[path]==="MISSING"}'));
  assert.match(evidence,/authenticated staff identity/);
  assert.match(css,/\.ic-evidence-hit\{[^}]*min-width:44px;min-height:44px/);
  assert.match(css,/\.ic-travel-directory \.filters>\.field\.grow\{order:-1/);
});
