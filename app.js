const $=s=>document.querySelector(s),CH=524288,ls=localStorage,root=new URL('./',location).href;
let eps=[],q=ls.q||'small',busy=false,stop=false,cur=null;const have={},prog=JSON.parse(ls.prog||'{}'),kept=JSON.parse(ls.kept||'{}');
const mb=n=>(n/1e6).toFixed(n<2e7?1:0)+' MB',mmss=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`,f=(e,k=q)=>e[k]||e.full,store=()=>caches.open('video-v1'),n=x=>Math.ceil(x.size/CH);
const hevc=!!document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"');
const ICON={get:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',done:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',stop:'<path d="M9 8v8M15 8v8"/>'};
async function scan(){const c=await store(),keys=new Set((await c.keys()).map(r=>r.url));for(const e of eps)for(const x of[e.small,e.full,kept[e.id]])if(x){let i=0;while(i<n(x)&&keys.has(`${root}chunk/${x.file}/${i}`))i++;have[x.file]=i}
  // kept = the copy saved for each episode. When an episode is replaced, the old copy stays watchable until the new one is saved.
  for(const e of eps){const x=current(e);if(x)kept[e.id]=x}ls.kept=JSON.stringify(kept);
  // forget pieces nobody can play any more, but never on the word of a list that failed to load
  if(!eps.length)return;const live=new Set([...eps.flatMap(e=>[e.small,e.full]),...Object.values(kept)].filter(Boolean).map(x=>x.file));for(const u of keys){const m=/\/chunk\/([^/]+)\//.exec(u);if(m&&!live.has(m[1]))await c.delete(u)}}
const full=x=>x&&have[x.file]>=n(x),current=e=>full(e.full)?e.full:full(e.small)?e.small:null,ready=e=>current(e)||(full(kept[e.id])?kept[e.id]:null);
function draw(){
  document.querySelectorAll('.seg button').forEach(b=>b.setAttribute('aria-checked',b.dataset.q===q));
  const last=eps.find(e=>e.id===ls.last),go=last||eps[0],hp=$('#hplay');hp.disabled=!go;hp.lastElementChild.textContent=go?(last&&prog[go.id]>3?`Resume ${go.title}`:`Play ${go.title}`):'First episode on its way';hp.onclick=()=>open_(go);
  $('#sub').textContent=eps.length?`${eps.length} ${eps.length===1?'video':'videos'}, ${eps.filter(ready).length} saved on this phone`:'';
  const left=eps.filter(e=>!full(f(e))),sum=left.reduce((s,e)=>s+f(e).size-Math.min(f(e).size,(have[f(e).file]||0)*CH),0),al=$('#all');
  al.disabled=!left.length&&!busy;al.textContent=busy?'Pause downloads':left.length?`Download ${left.length===1?left[0].title:'all'} (${mb(sum)})`:eps.length?'Everything is saved':'Nothing to download yet';
  const g=$('#grid');g.textContent='';for(const e of eps){const x=f(e),r=ready(e),p=100*Math.min(1,(have[x.file]||0)/n(x)),d=document.createElement('div');d.className='ep';
    d.innerHTML=`<button class="pic" aria-label="Play ${e.title}" style="background-image:linear-gradient(#0000 55%,#120d1cbb),url(${e.art})"><b>${e.num||''}</b>${prog[e.id]?`<i style="width:${100*prog[e.id]/e.dur}%"></i>`:''}</button><div class="meta"><div><strong>${e.title}</strong><span class="${r?'ok':''}">${r?(current(e)?'Saved':'Saved, newer version out'):mb(x.size)}, ${mmss(e.dur)}</span></div><button class="dl ${full(x)?'done':''}" style="--p:${full(x)?0:p}%" aria-label="${full(x)?'Remove download of':'Download'} ${e.title}"><svg viewBox="0 0 24 24">${full(x)?ICON.done:busy===x.file?ICON.stop:ICON.get}</svg></button></div>`;
    d.querySelector('.pic').onclick=()=>open_(e);d.querySelector('.dl').onclick=()=>full(x)?drop(e,x):busy?(stop=true):run([e]);g.append(d)}}
const note=t=>$('#note').textContent=t;
async function drop(e,x){if(!confirm(`Remove ${e.title} from this phone?`))return;const c=await store();for(let i=0;i<n(x);i++)await c.delete(`${root}chunk/${x.file}/${i}`);have[x.file]=0;if(kept[e.id]?.file===x.file)delete kept[e.id];await scan();draw()}
// one 512 KB piece at a time. Each is saved as it lands, so a dropped connection only costs the piece in flight.
async function piece(x,i){const a=i*CH,b=Math.min(x.size,a+CH)-1,ac=new AbortController(),t=setTimeout(()=>ac.abort(),120000);
  try{const r=await fetch('v/'+x.file,{headers:{Range:`bytes=${a}-${b}`},signal:ac.signal,cache:'no-store'});let bl=await r.blob();if(r.status===200&&bl.size===x.size)bl=bl.slice(a,b+1);else if(r.status!==206)throw Error('status '+r.status);if(bl.size!==b-a+1)throw Error('short piece');return bl}finally{clearTimeout(t)}}
async function run(list){if(busy)return;stop=false;let lock;try{await navigator.storage?.persist?.();lock=await navigator.wakeLock?.request('screen')}catch{}
  const c=await store();try{for(const e of list){const x=f(e);busy=x.file;let wait=1;for(let i=have[x.file]||0;i<n(x)&&!stop;){draw();note(`${e.title}: ${Math.round(100*i/n(x))}%. Keep the app open while it downloads.`);
      try{const bl=await piece(x,i);await c.put(`${root}chunk/${x.file}/${i}`,new Response(bl,{headers:{'Content-Type':'application/octet-stream'}}));have[x.file]=++i;wait=1}
      catch(err){if(err.name==='QuotaExceededError'){note('This phone is out of space for downloads. Remove one, or switch to Small.');stop=true;break}note(`Connection dropped at ${Math.round(100*i/n(x))}%. Trying again, nothing is lost.`);await new Promise(r=>{const t=setTimeout(r,wait*1000);addEventListener('online',()=>{clearTimeout(t);r()},{once:true})});wait=Math.min(15,wait*2)}}if(stop)break}}
  finally{busy=false;try{lock?.release()}catch{}await scan();draw();settle();note(stop?($('#note').textContent.includes('space')?$('#note').textContent:'Paused. It picks up from here.'):'Saved. These play in airplane mode.')}}
const v=$('#v');
async function open_(e){cur=e;ls.last=e.id;const x=ready(e);$('#next').hidden=true;$('#player').hidden=false;document.body.style.overflow='hidden';v.dataset.fb='';
  v.src=x&&navigator.serviceWorker?.controller?`play/${x.file}?size=${x.size}&chunk=${CH}`:'v/'+f(e).file;const p=prog[e.id]||0;v.onloadedmetadata=()=>{if(p>3&&p<v.duration-4)v.currentTime=p};
  // if the phone won't stream the saved copy, hand it over whole
  v.onerror=async()=>{if(!x||v.dataset.fb)return;v.dataset.fb=1;const c=await store(),b=[];for(let i=0;i<n(x);i++)b.push(await(await c.match(`${root}chunk/${x.file}/${i}`)).blob());v.src=URL.createObjectURL(new Blob(b,{type:'video/mp4'}));v.play().catch(()=>{})};
  v.play().catch(()=>{})}
function close_(){v.pause();v.removeAttribute('src');v.load();$('#player').hidden=true;document.body.style.overflow='';draw();settle()}
$('#close').onclick=close_;v.ontimeupdate=()=>{if(cur&&v.currentTime>0){prog[cur.id]=v.currentTime;ls.prog=JSON.stringify(prog)}};
v.onended=()=>{delete prog[cur.id];ls.prog=JSON.stringify(prog);const nx=eps[eps.indexOf(cur)+1];if(!nx)return;const b=$('#next');b.textContent=`Play ${nx.title}`;b.hidden=false;b.onclick=()=>open_(nx)};
document.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{if(busy)return;q=ls.q=b.dataset.q;draw()});$('#all').onclick=()=>busy?(stop=true):run(eps.filter(e=>!full(f(e))));
// The saved list shows at once; then the site is asked for the real one, so new episodes appear without reopening anything.
const LIST='episodes.json',usable=j=>Array.isArray(j?.episodes)&&j.episodes.length>0;
async function apply(j){const was=JSON.stringify(eps),ids=new Set(eps.map(e=>e.id));eps=j.episodes;if(!hevc)eps.forEach(e=>{if(e.small?.hevc)delete e.small});if(JSON.stringify(eps)===was)return 0;await scan();draw();return ids.size?eps.filter(e=>!ids.has(e.id)).length||-1:0}
let checking=null,newer=false;
function check(){return checking||=(async()=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
  try{navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{});const r=await fetch(`${LIST}?fresh=${Date.now()}`,{cache:'no-store',signal:ac.signal});if(!r.ok)throw 0;const j=await r.json();if(!usable(j))throw 0;return busy?0:await apply(j)}catch{return null}finally{clearTimeout(t);checking=null}})()}
const say=k=>k===null?"Couldn't reach the site":k>0?`${k} new ${k===1?'episode':'episodes'}`:k<0?'Episodes updated':'Up to date';
let tt;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2600)}
async function auto(){if(busy||document.hidden)return;const k=await check();if(k)toast(say(k))}
// a newer app version waits until nothing is playing or downloading
function settle(){if(newer&&!busy&&$('#player').hidden)location.reload()}
// Home Screen apps on iPhone have no pull to refresh of their own (Safari does), so this is ours.
if(navigator.standalone){const p=$('#pull'),T=74;let y0=null,x0=0,d=0,live=false;const put=(y,a)=>{p.style.transition=a?'transform .28s cubic-bezier(.2,.8,.2,1),opacity .28s':'none';p.style.transform=`translate(-50%,${y}px)`;p.style.opacity=Math.min(1,y/46);p.style.setProperty('--turn',`${y*3.6}deg`)};
  addEventListener('touchstart',e=>{y0=scrollY<=0&&e.touches.length===1&&$('#player').hidden&&!p.classList.contains('spin')?e.touches[0].clientY:null;x0=e.touches[0].clientX;d=0;live=false},{passive:true});
  addEventListener('touchmove',e=>{if(y0===null)return;const m=e.touches[0].clientY-y0;if(!live){if(m<-4||Math.abs(e.touches[0].clientX-x0)>Math.abs(m)+6){y0=null;return}if(m<8)return;live=true}
    if(e.cancelable)e.preventDefault();d=Math.max(0,m-8)*.5;d=d>T?T+(d-T)*.3:d;put(d);p.classList.toggle('go',d>=T)},{passive:false});
  const end=async e=>{if(!live){y0=null;return}y0=null;live=false;if(d<T||e.type==='touchcancel'){p.classList.remove('go');put(0,1);return}
    p.classList.add('spin');put(58,1);const[k]=await Promise.all([busy?-2:check(),new Promise(r=>setTimeout(r,600))]);p.classList.remove('spin','go');put(0,1);toast(k===-2?'Finish or pause the download first':say(k))};
  addEventListener('touchend',end);addEventListener('touchcancel',end)}
async function load(){try{const j=await(await fetch(LIST)).json();if(usable(j))await apply(j)}catch{}if(!eps.length)draw();auto()}
$('#install').hidden=!(/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone);
if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){newer=true;settle()}});navigator.serviceWorker.register('sw.js')}
load();document.addEventListener('visibilitychange',auto);addEventListener('online',auto);setInterval(auto,180000);
