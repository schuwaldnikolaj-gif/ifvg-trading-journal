const CACHE='ifvg-v37-replay';
const ASSETS=['./replay.css?v=1','./replay.js?v=1','./capture.js?v=4','./period-profiles.js?v=3.9.1','./ai-coach-core.js?v=3.9.1','./ai-coach-ui.js?v=3.9.1','./journal-advisor.js?v=3.9.1','./advisor-ui.js?v=3.9.1','./advisor.css?v=3.9.1','./market-style.css?v=3.9.1','./journal-visuals.js?v=3.9.1','./journal-visuals.css?v=3.9.1','./','./index.html','./sync-core.js?v=3.9.1','./ui.js?v=3.9.1','./journal-cloud.js?v=3.9.1','./journal-features.js?v=4','./journal-pro.js?v=4','./vendor/supabase.js','./assets/live-up-club.jpg','./manifest.json','./assets/app-icon.svg?v=3.9.1','./assets/app-icon-192.png?v=3.9.1','./assets/app-icon-512.png?v=3.9.1'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ifvg-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  // Auth tokens, API replies and user documents must never enter the shared PWA cache.
  if(req.method!=='GET'||url.origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.registration.scope).href===url.href))return;
  event.respondWith((async()=>{
    try{const response=await fetch(req);if(response.ok){const cache=await caches.open(CACHE);await cache.put(req,response.clone());return response;}throw new Error('Asset unavailable');}
    catch(err){const cached=await caches.match(req);if(cached)return cached;if(req.mode==='navigate')return caches.match('./index.html');throw err;}
  })());
});
