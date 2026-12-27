import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
// Relative paths resolve inside registration.scope, including /repo/ on GitHub Pages.
const files = (await readdir("dist/assets")).sort().map((f) => "assets/" + f);
const shell = [
  "",
  "index.html",
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  ...files,
];
const hash = createHash("sha256");
for (const file of shell)
  hash.update(await readFile("dist/" + (file || "index.html")));
hash.update(await readFile(new URL(import.meta.url)));
const version = hash.digest("hex").slice(0, 12);
await writeFile(
  "dist/sw.js",
  `const base=new URL(self.registration.scope);
const PREFIX="fitnesshub:"+base.pathname+":";
const CACHE=PREFIX+${JSON.stringify(version)};
const SHELL=${JSON.stringify(shell)}.map(path=>new URL(path,base).href);
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(url=>new Request(url,{cache:"reload"}))))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
  // Never cache Auth callbacks, database requests, user data or any non-shell files.
  if(e.request.mode==="navigate"){
    e.respondWith(fetch(e.request).catch(()=>caches.open(CACHE).then(c=>c.match(base.href,{ignoreVary:true}))));return;
  }
  if(SHELL.includes(u.href))e.respondWith(caches.open(CACHE).then(c=>c.match(u.href,{ignoreVary:true}).then(r=>r||fetch(e.request))));
});`,
);
await writeFile("dist/.nojekyll", "");
