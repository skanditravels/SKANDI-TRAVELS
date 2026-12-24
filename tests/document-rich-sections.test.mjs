import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseDocument} from "./helpers/document-rich-parser.mjs";
const source=readFileSync(new URL("../src/backend/SKANDI_CORE/documentRich.js",import.meta.url),"utf8")
  .replace(/^import\s+[^;]+;\n/gm,"").replace(/^export /gm,"");
const rich=Function("parseDocument","Buffer",source+"\nreturn {normalizeRichHtml,richPlainText,renderRichSection};")(parseDocument,Buffer);
test("rich document grammar preserves authored text, lists, table cells and image widths without executable markup",()=>{
  const image="data:image/png;base64,iVBORw0KGgo=";
  const html=rich.normalizeRichHtml('<p onclick="bad()"><b>Bold</b> <em>Italic</em> <a href="javascript:bad()">unsafe</a></p><script>bad()</script><svg onload="bad()"></svg><ul><li>List</li></ul><table><tr><th>Title</th><td>Value</td></tr></table><img src="'+image+'" alt="Example" data-width="50" onerror="bad()">');
  assert.match(html,/<b>Bold<\/b> <em>Italic<\/em>/);
  assert.match(html,/<table>/);assert.match(html,/data-width="50"/);
  assert.doesNotMatch(html,/onclick|onerror|javascript:|<script|<svg|bad\(\)/);
  assert.match(rich.richPlainText(html),/Bold Italic unsafe/);
  assert.match(rich.richPlainText(html),/Example/);
  assert.throws(()=>rich.normalizeRichHtml('<img src="data:image/svg+xml;base64,AAAA">'),/DOCUMENT_RICH_IMAGE_INVALID/);
});
class PdfDouble{
  constructor(){this.page={height:280,margins:{top:25,bottom:25}};this.y=25;this.pages=1;this.log=[];}
  addPage(){this.pages++;this.y=25;return this;}
  font(name){this.name=name;return this;}
  fontSize(size){this.size=size;return this;}
  widthOfString(s){return String(s).length*this.size*.5;}
  fillColor(){return this;}
  text(s,x,y,options){this.log.push({s,x,y,options,font:this.name,page:this.pages});return this;}
  rect(){return this;}fill(){return this;}stroke(){return this;}lineWidth(){return this;}
  openImage(){return {width:400,height:200};}
  image(asset,x,y,options){this.log.push({image:true,x,y,...options,page:this.pages});return this;}
}
test("rich PDF flow measures styled text and preserves rows and proportional images across pages",()=>{
  const doc=new PdfDouble(),rows=Array.from({length:30},(_,i)=>"<tr><td>Row "+i+"</td><td>Content</td></tr>").join("");
  rich.renderRichSection(doc,'<p><b>Bold</b> <i>Italic</i></p><table><tr><th>Header</th><th>Value</th></tr>'+rows+'</table><img src="data:image/png;base64,iVBORw0KGgo=" data-width="50">',20,200,v=>String(v));
  assert.ok(doc.pages>1);
  assert.ok(doc.log.some(v=>v.font==="Helvetica-Bold"&&v.s==="Bold"));
  assert.ok(doc.log.some(v=>v.font==="Helvetica-Oblique"&&v.s==="Italic"));
  for(let i=0;i<30;i++)assert.ok(doc.log.some((v,j)=>v.s==="Row"&&doc.log.slice(j+1,j+3).some(x=>x.s===String(i))));
  const image=doc.log.find(v=>v.image);assert.equal(image.width,100);assert.equal(image.height,50);
  assert.ok(image.y+image.height<=255);
  assert.ok(doc.log.filter(v=>v.s==="Header").length>1);
  assert.throws(()=>rich.renderRichSection(new PdfDouble(),'<img src="https://example.test/image.jpg">',20,200,String),/DOCUMENT_RICH_IMAGE_REIMPORT/);
});
test("underlined PDF runs retain the measured width without PDFKit line wrapping",()=>{
  const doc=new PdfDouble();
  rich.renderRichSection(doc,'<p><a href="https://example.test">Terms</a> <u>Notes</u></p>',20,200,String);
  for(const label of ["Terms","Notes"]){
    const run=doc.log.find(v=>v.s===label);
    assert.equal(run.options.underline,true);
    assert.equal(run.options.lineBreak,false);
    assert.ok(Number.isFinite(run.options.textWidth)&&run.options.textWidth>0);
    assert.equal(run.options.wordCount,1);
  }
});

test("PDF links use language-specific section destinations and preserve absolute document URLs",()=>{
  const doc=new PdfDouble();
  const html='<p><a href="#ref-guide">Guiden</a> <a href="https://example.test/guide">DocuNet</a></p>';
  rich.renderRichSection(doc,html,20,200,String,15,"sv");
  assert.equal(doc.log.find(x=>x.s==="Guiden").options.goTo,"sv-ref-guide");
  assert.equal(doc.log.find(x=>x.s==="DocuNet").options.link,"https://example.test/guide");
  assert.equal(doc.size,15);
});

test("DC-03 permits exact block and tag pairs and paints long notices over several PDF pages",()=>{
  const html=rich.normalizeRichHtml('<blockquote data-block="important" style="display:none" onclick="bad()">Read</blockquote><p data-block="note">Plain</p><ul data-block="checklist"><li>Check</li></ul><p data-block="signature">Sign</p><p data-block="caption">Caption</p><table data-block="facts"><tr><th>Key</th><td>Value</td></tr></table><table data-block="columns"><tr><td>Left</td><td>Right</td></tr></table><p data-block="constructor">Normal</p>');
  assert.doesNotMatch(html,/onclick|style=|data-block="note"|constructor/);
  assert.equal((html.match(/data-block=/g)||[]).length,6);
  const doc=new PdfDouble(),rects=[];
  doc.rect=(x,y,w,h)=>{rects.push({x,y,w,h});return doc;};
  rich.renderRichSection(doc,'<blockquote data-block="note">'+("Important details. ".repeat(125))+'</blockquote>'+html,20,200,v=>String(v),11);
  assert.equal(doc.log.filter(v=>v.s==="Important").length,125);
  assert.ok(doc.pages>4);
  for(const word of ["Read","Check","Sign","Caption","Key","Value","Left","Right"])assert.equal(doc.log.filter(v=>v.s===word).length,1);
  assert.ok(rects.some(r=>r.w===3&&r.h>100));
  assert.ok(rects.every(r=>r.y>=25&&r.y+r.h<=255.01));
  assert.ok(doc.log.every(r=>r.y>=25&&r.y<=255));
});

test("the last printed signature reserves room for the measured control",()=>{
  const doc=new PdfDouble();
  doc.y=150;
  rich.renderRichSection(doc,'<p data-block="signature">Sign</p>',20,200,v=>v,11,"en",80);
  assert.equal(doc.log.find(v=>v.s==="Sign").page,2);
  assert.ok(doc.y+80<=255);
});
