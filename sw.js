// Shell and downloaded episodes both live on the phone, so nothing here waits on the network when it doesn't have to.
const SHELL='shell-v1',VID='video-v1',FILES=['./','index.html','app.css','app.js','manifest.webmanifest','episodes.json','img/cover.jpg','img/icon-180.png','img/icon-192.png','img/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==SHELL&&k!==VID)await caches.delete(k);await self.clients.claim()})()));
const root=new URL('./',self.location).href;
// play/<file>?size=&chunk= is assembled from saved pieces, answering the byte ranges iOS asks for
async function play(req,u){
  const size=+u.searchParams.get('size'),ch=+u.searchParams.get('chunk'),name=u.pathname.split('/play/')[1],c=await caches.open(VID);
  const m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||'');let a=0,b=size-1;
  if(m){if(m[1]===''){a=Math.max(0,size-+m[2])}else{a=+m[1];if(m[2]!=='')b=Math.min(b,+m[2])}}
  if(a>b)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
  const k0=Math.floor(a/ch),k1=Math.floor(b/ch),parts=[];
  for(let k=k0;k<=k1;k++){const r=await c.match(`${root}chunk/${name}/${k}`);if(!r)return new Response('missing piece',{status:404});parts.push(await r.blob())}
  const body=new Blob(parts).slice(a-k0*ch,b-k0*ch+1,'video/mp4'),h={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(b-a+1)};
  if(m)h['Content-Range']=`bytes ${a}-${b}/${size}`;return new Response(body,{status:m?206:200,headers:h})}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(root))return;
  if(u.pathname.includes('/play/'))return e.respondWith(play(e.request,u));
  if(u.pathname.includes('/v/'))return; // straight to the network
  e.respondWith((async()=>{
    const c=await caches.open(SHELL),key=e.request.mode==='navigate'?root:u.origin+u.pathname,hit=await c.match(key);
    const net=fetch(key,{cache:'no-cache'}).then(r=>{if(r.ok&&!r.redirected)return c.put(key,r.clone()).then(()=>r);return r});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}return net})())});
