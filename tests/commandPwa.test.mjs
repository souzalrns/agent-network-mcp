import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import config from "../next.config.js";
const file = p => readFileSync(new URL("../"+p,import.meta.url));
test("PWA manifest targets the Command and has correct icon dimensions", () => {
 const manifest=JSON.parse(file("public/command/manifest.webmanifest"));
 assert.equal(manifest.id,"/command"); assert.equal(manifest.start_url,"/command");
 assert.equal(manifest.display,"standalone"); assert.equal(manifest.scope,"/");
 for(const icon of [...manifest.icons,{src:"/command/icons/apple-touch-icon.png",sizes:"180x180"}]){
  const buf=file("public"+icon.src), [w,h]=icon.sizes.split("x").map(Number);
  assert.equal(buf.readUInt32BE(16),w); assert.equal(buf.readUInt32BE(20),h);
 }
 assert.ok(manifest.icons.some(i=>i.purpose==="maskable"));
});
test("metadata provides iOS home icon and standalone support",()=>{
 const layout=file("app/command/layout.js").toString();
 assert.match(layout,/appleWebApp:\s*\{ capable: true/);
 assert.match(layout,/manifest: "\/command\/manifest.webmanifest"/);
 assert.match(layout,/apple-touch-icon.png/);
});
test("service worker has a confined scope and cannot cache data",async()=>{
 const h=await config.headers(), sw=h.find(v=>v.source==="/command/sw.js");
 assert.equal(sw.headers.find(v=>v.key==="Service-Worker-Allowed").value,"/command");
 assert.match(sw.headers.find(v=>v.key==="Cache-Control").value,/no-store/);
 const source=file("public/command/sw.js").toString();
 const events={};let requests=0;
 vm.runInNewContext(source,{URL,Response,fetch:async()=>{requests++;throw Error("offline")},self:{location:{origin:"https://example.test"},addEventListener:(name,fn)=>events[name]=fn}});
 function dispatch(method,mode,path){let result; events.fetch({request:{method,mode,url:"https://example.test"+path},respondWith:r=>result=r});return result;}
 assert.equal(dispatch("POST","navigate","/command"),undefined);
 assert.equal(dispatch("GET","cors","/api/command"),undefined);
 assert.equal(dispatch("GET","navigate","/dashboard"),undefined);
 const result=await dispatch("GET","navigate","/command");
 assert.equal(requests,1); assert.equal(result.status,503);
 assert.equal(result.headers.get("Cache-Control"),"no-store");
 assert.match(await result.text(),/Sem ligação/);
 assert.doesNotMatch(source,/caches\.|indexedDB|localStorage|backgroundsync/i);
});
