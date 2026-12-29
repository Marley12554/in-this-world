const $=s=>document.querySelector(s),CH=524288,ls=localStorage,root=new URL('./',location).href;
let eps=[],q=ls.q||'small',busy=false,stop=false,cur=null;const have={},prog=JSON.parse(ls.prog||'{}');
const mb=n=>(n/1e6).toFixed(n<2e7?1:0)+' MB',mmss=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`,f=(e,k=q)=>e[k]||e.full,store=()=>caches.open('video-v1'),n=x=>Math.ceil(x.size/CH);
const hevc=!!document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"');
const ICON={get:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',done:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',stop:'<path d="M9 8v8M15 8v8"/>'};
async function scan(){const c=await store(),keys=new Set((await c.keys()).map(r=>r.url));for(const e of eps)for(const k of['small','full'])if(e[k]){let i=0;const x=e[k];while(i<n(x)&&keys.has(`${root}chunk/${x.file}/${i}`))i++;have[x.file]=i}
  // forget pieces of versions that were replaced
  const live=new Set(eps.flatMap(e=>[e.small,e.full]).filter(Boolean).map(x=>x.file));for(const u of keys){const m=/\/chunk\/([^/]+)\//.exec(u);if(m&&!live.has(m[1]))await c.delete(u)}}
const full=x=>x&&have[x.file]>=n(x),ready=e=>full(e.full)?e.full:full(e.small)?e.small:null;
function draw(){
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-checked',b.dataset.q===q));
  const last=eps.find(e=>e.id===ls.last),go=last||eps[0],hp=$('#hplay');hp.disabled=!go;hp.lastElementChild.textContent=go?(last&&prog[go.id]>3?`Resume ${go.title}`:`Play ${go.title}`):'First episode on its way';hp.onclick=()=>open_(go);
  $('#sub').textContent=eps.length?`${eps.length} ${eps.length===1?'video':'videos'}, ${eps.filter(ready).length} saved on this phone`:'';
  const left=eps.filter(e=>!full(f(e))),sum=left.reduce((s,e)=>s+f(e).size-Math.min(f(e).size,(have[f(e).file]||0)*CH),0),al=$('#all');
  al.disabled=!left.length&&!busy;al.textContent=busy?'Pause downloads':left.length?`Download ${left.length===1?left[0].title:'all'} (${mb(sum)})`:eps.length?'Everything is saved':'Nothing to download yet';
  const g=$('#grid');g.textContent='';for(const e of eps){const x=f(e),r=ready(e),p=100*Math.min(1,(have[x.file]||0)/n(x)),d=document.createElement('div');d.className='ep';
    d.innerHTML=`<button class="pic" aria-label="Play ${e.title}" style="background-image:linear-gradient(#0000 55%,#120d1cbb),url(${e.art})"><b>${e.num||''}</b>${prog[e.id]?`<i style="width:${100*prog[e.id]/e.dur}%"></i>`:''}</button><div class="meta"><div><strong>${e.title}</strong><span class="${r?'ok':''}">${r?'Saved':mb(x.size)}, ${mmss(e.dur)}</span></div><button class="dl ${full(x)?'done':''}" style="--p:${full(x)?0:p}%" aria-label="${full(x)?'Remove download of':'Download'} ${e.title}"><svg viewBox="0 0 24 24">${full(x)?ICON.done:busy===x.file?ICON.stop:ICON.get}</svg></button></div>`;
    d.querySelector('.pic').onclick=()=>open_(e);d.querySelector('.dl').onclick=()=>full(x)?drop(e,x):busy?(stop=true):run([e]);g.append(d)}}
const note=t=>$('#note').textContent=t;
async function drop(e,x){if(!confirm(`Remove ${e.title} from this phone?`))return;const c=await store();for(let i=0;i<n(x);i++)await c.delete(`${root}chunk/${x.file}/${i}`);have[x.file]=0;draw()}
// one 512 KB piece at a time. Each is saved as it lands, so a dropped connection only costs the piece in flight.
async function piece(x,i){const a=i*CH,b=Math.min(x.size,a+CH)-1,ac=new AbortController(),t=setTimeout(()=>ac.abort(),120000);
  try{const r=await fetch('v/'+x.file,{headers:{Range:`bytes=${a}-${b}`},signal:ac.signal,cache:'no-store'});let bl=await r.blob();if(r.status===200&&bl.size===x.size)bl=bl.slice(a,b+1);else if(r.status!==206)throw Error('status '+r.status);if(bl.size!==b-a+1)throw Error('short piece');return bl}finally{clearTimeout(t)}}
async function run(list){if(busy)return;stop=false;let lock;try{await navigator.storage?.persist?.();lock=await navigator.wakeLock?.request('screen')}catch{}
  const c=await store();try{for(const e of list){const x=f(e);busy=x.file;let wait=1;for(let i=have[x.file]||0;i<n(x)&&!stop;){draw();note(`${e.title}: ${Math.round(100*i/n(x))}%. Keep the app open while it downloads.`);
      try{const bl=await piece(x,i);await c.put(`${root}chunk/${x.file}/${i}`,new Response(bl,{headers:{'Content-Type':'application/octet-stream'}}));have[x.file]=++i;wait=1}
      catch(err){if(err.name==='QuotaExceededError'){note('This phone is out of space for downloads. Remove one, or switch to Small.');stop=true;break}note(`Connection dropped at ${Math.round(100*i/n(x))}%. Trying again, nothing is lost.`);await new Promise(r=>{const t=setTimeout(r,wait*1000);addEventListener('online',()=>{clearTimeout(t);r()},{once:true})});wait=Math.min(15,wait*2)}}if(stop)break}}
  finally{busy=false;try{lock?.release()}catch{}draw();note(stop?($('#note').textContent.includes('space')?$('#note').textContent:'Paused. It picks up from here.'):'Saved. These play in airplane mode.')}}
const v=$('#v');
async function open_(e){cur=e;ls.last=e.id;const x=ready(e);$('#next').hidden=true;$('#player').hidden=false;document.body.style.overflow='hidden';v.dataset.fb='';
  v.src=x&&navigator.serviceWorker?.controller?`play/${x.file}?size=${x.size}&chunk=${CH}`:'v/'+f(e).file;const p=prog[e.id]||0;v.onloadedmetadata=()=>{if(p>3&&p<v.duration-4)v.currentTime=p};
  // if the phone won't stream the saved copy, hand it over whole
  v.onerror=async()=>{if(!x||v.dataset.fb)return;v.dataset.fb=1;const c=await store(),b=[];for(let i=0;i<n(x);i++)b.push(await(await c.match(`${root}chunk/${x.file}/${i}`)).blob());v.src=URL.createObjectURL(new Blob(b,{type:'video/mp4'}));v.play().catch(()=>{})};
  v.play().catch(()=>{})}
function close_(){v.pause();v.removeAttribute('src');v.load();$('#player').hidden=true;document.body.style.overflow='';draw()}
$('#close').onclick=close_;v.ontimeupdate=()=>{if(cur&&v.currentTime>0){prog[cur.id]=v.currentTime;ls.prog=JSON.stringify(prog)}};
v.onended=()=>{delete prog[cur.id];ls.prog=JSON.stringify(prog);const nx=eps[eps.indexOf(cur)+1];if(!nx)return;const b=$('#next');b.textContent=`Play ${nx.title}`;b.hidden=false;b.onclick=()=>open_(nx)};
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{if(busy)return;q=ls.q=b.dataset.q;draw()});$('#all').onclick=()=>busy?(stop=true):run(eps.filter(e=>!full(f(e))));
async function load(){try{const j=await(await fetch('episodes.json')).json();eps=j.episodes}catch{}if(!hevc)eps.forEach(e=>{if(e.small?.hevc)delete e.small});await scan();if(!busy)draw()}
$('#install').hidden=!(/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');load();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy)setTimeout(load,1500),load()});
