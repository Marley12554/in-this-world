// Shell and downloaded episodes both live on the phone, so nothing here waits on the network when it doesn't have to.
const SHELL='shell-3c484ae634',VID='video-v1',ART='art-v1',FILES=['./','index.html','app.css','app.js','glass.js','manifest.webmanifest','episodes.json','img/icon-180.png','img/icon-192.png','img/icon-512.png'];
const root=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(SHELL);await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  // posters come along with the app, so a new version never opens to blank pages on a plane
  try{const a=await caches.open(ART);for(const x of(await(await c.match(root+'episodes.json')).json()).episodes)if(!await a.match(root+x.art)){const r=await fetch(root+x.art);if(r.ok)await a.put(root+x.art,r)}}catch{}
  await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(![SHELL,VID,ART].includes(k))await caches.delete(k);
  try{const l=new Set((await(await(await caches.open(SHELL)).match(root+'episodes.json')).json()).episodes.map(x=>root+x.art)),a=await caches.open(ART);for(const q of await a.keys())if(!l.has(q.url))await a.delete(q)}catch{}
  await self.clients.claim()})()));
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
  if(u.pathname.endsWith('/episodes.json'))return e.respondWith(list(u));
  // app files come from the phone and only change together, when a new version of this worker installs. Covers are kept once seen.
  e.respondWith((async()=>{
    const key=e.request.mode==='navigate'?root:u.origin+u.pathname,hit=await caches.match(key);if(hit)return hit;
    const r=await fetch(key);if(r.ok&&!r.redirected&&u.pathname.includes('/img/'))await(await caches.open(ART)).put(key,r.clone());return r})())});
// The list. ?fresh asks the site; the saved copy is only replaced by a real list, never by a Wi-Fi login page.
async function list(u){
  const c=await caches.open(SHELL),key=root+'episodes.json';if(!u.searchParams.has('fresh')){const hit=await c.match(key);if(hit)return hit}
  const r=await fetch(`${key}?t=${Date.now()}`,{cache:'no-store'}),t=await r.clone().text();try{if(r.ok&&JSON.parse(t).episodes.length)await c.put(key,new Response(t,{headers:{'Content-Type':'application/json'}}))}catch{}
  return r}
