self.addEventListener('install',e=>e.waitUntil(caches.open('sv-fallback-1').then(c=>c.add('/static/offline.html'))));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.mode==='navigate'&&url.origin===self.location.origin&&url.pathname==='/')
  e.respondWith(fetch(e.request).catch(()=>caches.match('/static/offline.html')));
});
