// Adapt the isolated compiler's installed HTML DOM to the htmlparser2 tree
// interface. Production uses the pinned htmlparser2 package directly.
import { createRequire } from "node:module";
const require=createRequire(new URL("../../scripts/package.json",import.meta.url));
const {JSDOM}=require("jsdom");
export function parseDocument(html){
  const doc=JSDOM.fragment(html);
  function node(n){
    if(n.nodeType===3)return {type:"text",data:n.data};
    if(n.nodeType!==1)return {type:"comment"};
    return {type:"tag",name:n.localName,attribs:Object.fromEntries([...n.attributes].map(a=>[a.name,a.value])),
      children:[...n.childNodes].map(node)};
  }
  return {children:[...doc.childNodes].map(node)};
}
