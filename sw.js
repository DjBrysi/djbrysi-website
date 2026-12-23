'use strict';
// Shows an offline page when there is no signal. It stores that page and its logo, nothing else:
// audio, artwork, member pages and API replies are never cached here and always come from the network.
const PREFIX='brysi-offline-',CACHE=PREFIX+'v1',PAGE='/offline',LOGO='/brysi-logo.png?offline=1';
self.addEventListener('install',event=>{self.skipWaiting();event.waitUntil(caches.open(CACHE).then(c=>c.addAll([PAGE,LOGO].map(u=>new Request(u,{cache:'reload'})))));});
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(url.pathname+url.search===LOGO){event.respondWith(caches.match(LOGO).then(hit=>hit||fetch(request)));return;}
 // Administration sits behind Cloudflare Access, so its sign-in redirects are left completely alone.
 if(request.mode!=='navigate'||/^\/(?:mix-admin|soundcloud-analytics|live-listeners|api|cdn-cgi)/i.test(url.pathname))return;
 event.respondWith(fetch(request).catch(async()=>await caches.match(PAGE)||Response.error()));
});
