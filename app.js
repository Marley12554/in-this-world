import{glass}from'./glass.js';
const $=(s,r=document)=>r.querySelector(s),CH=524288,ls=localStorage,root=new URL('./',location).href,iPhone=/iPhone/.test(navigator.userAgent),installed=navigator.standalone||matchMedia('(display-mode:standalone)').matches;
let eps=[],busy=null,cur=null,jobs=[];const have={},tiles=new Map(),prog=JSON.parse(ls.prog||'{}'),kept=JSON.parse(ls.kept||'{}');
const mb=n=>Math.max(1,Math.round(n/1e6))+' MB',mmss=q=>{const s=Math.round(q);return`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`},f=(e,k)=>e[k]||e.full,store=()=>caches.open('video-v1'),n=x=>Math.ceil(x.size/CH);
const hevc=!!document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'),v=$('#v'),all=$('#all'),allMenu=$('select',all),allHold=$('button',all);
const full=x=>!!x&&have[x.file]>=n(x),current=e=>full(e.full)?e.full:full(e.small)?e.small:null,ready=e=>current(e)||(full(kept[e.id])?kept[e.id]:null),got=x=>Math.min(1,(have[x.file]||0)/n(x)),left=x=>x.size-Math.min(x.size,(have[x.file]||0)*CH);
const ICON={get:'<path d="M12 4.2v11M7.2 10.8 12 15.6l4.8-4.8M5.5 19.8h13"/>',done:'<path d="M5.2 12.8l4.4 4.4L19 7.6"/>',hold:'<path d="M9 7.5v9M15 7.5v9"/>'},PLAY='<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.2.7v8.6L9.4 5z"/></svg>';

/* ---- saved videos ---- */
async function scan(){const c=await store(),keys=new Set((await c.keys()).map(r=>r.url));for(const e of eps)for(const x of[e.small,e.full,kept[e.id]])if(x){let i=0;while(i<n(x)&&keys.has(`${root}chunk/${x.file}/${i}`))i++;have[x.file]=i}
  // kept = the copy saved for each episode. When an episode is replaced, the old copy stays watchable until the new one is saved.
  if(!eps.length)return;const ids=new Set(eps.map(e=>e.id));for(const k in kept)if(!ids.has(k))delete kept[k];
  for(const e of eps){const x=current(e);if(x)kept[e.id]=x;if(full(e.full)&&e.small)have[e.small.file]=0}ls.kept=JSON.stringify(kept);
  // forget pieces nobody can play any more (the list is known to be real here), and the smaller copy once the better one is complete
  const live=new Set([...eps.flatMap(e=>full(e.full)?[e.full]:[e.small,e.full]),...Object.values(kept)].filter(Boolean).map(x=>x.file));for(const u of keys){const m=/\/chunk\/([^/]+)\//.exec(u);if(m&&!live.has(m[1]))await c.delete(u)}}
async function drop(e){const c=await store();for(const x of[e.small,e.full,kept[e.id]])if(x){for(let i=0;i<n(x);i++)await c.delete(`${root}chunk/${x.file}/${i}`);have[x.file]=0}delete kept[e.id];await scan();draw()}
// one 512 KB piece at a time. Each is saved as it lands, so a dropped connection only costs the piece in flight.
async function piece(x,i,ac){const a=i*CH,b=Math.min(x.size,a+CH)-1,t=setTimeout(()=>ac.abort(),120000);
  try{const r=await fetch('v/'+x.file,{headers:{Range:`bytes=${a}-${b}`},signal:ac.signal,cache:'no-store'});let bl=await r.blob();if(r.status===200&&bl.size===x.size)bl=bl.slice(a,b+1);else if(r.status!==206)throw Error('status '+r.status);if(bl.size!==b-a+1)throw Error('short piece');return bl}finally{clearTimeout(t)}}
// the list of what's being saved is remembered, so if iOS closes the app midway it carries on at the next open
const remember=()=>{ls.jobs=JSON.stringify(jobs.map(j=>({id:j.e.id,k:j.k})))};
function save(list,k){ls.q=k;for(const e of list)if(!jobs.some(j=>j.e===e))jobs.push({e,k});remember();draw();work()}
function pause(e){jobs=jobs.filter(j=>e&&j.e!==e);remember();if(busy&&(!e||busy.e===e)){busy.stop=true;busy.ac?.abort();busy.wake?.()}draw()}
let lock=null;const awake=async()=>{try{if(busy&&!document.hidden)lock=await navigator.wakeLock?.request('screen')}catch{}};
async function work(){if(busy)return;let saved=0,out=false;const c=await store();try{await navigator.storage?.persist?.()}catch{}
  while(jobs.length&&!busy){const{e,k}=jobs[0],x=f(e,k),b=busy={e,x,note:''};awake();let wait=1;
    for(let i=have[x.file]||0;i<n(x)&&!b.stop;){draw();b.ac=new AbortController();
      try{const bl=await piece(x,i,b.ac);await c.put(`${root}chunk/${x.file}/${i}`,new Response(bl,{headers:{'Content-Type':'application/octet-stream'}}));have[x.file]=++i;wait=1;b.note=''}
      catch(err){if(b.stop)break;if(err.name==='QuotaExceededError'){out=true;jobs=[];b.stop=true;break}b.note='No connection';draw();await new Promise(r=>{b.wake=r;const t=setTimeout(r,wait*1000);addEventListener('online',()=>{clearTimeout(t);r()},{once:true})});wait=Math.min(15,wait*2)}}
    if(!b.stop)saved++;jobs=jobs.filter(j=>j.e!==e||j.k!==k);remember();busy=null;await scan();draw()}
  try{lock?.release()}catch{}lock=null;if(out)toast('This iPhone is out of space');else if(saved)toast('Saved. Plays without a connection');settle()}

/* ---- tiles ---- */
const opts=(title,rows)=>`<optgroup label="${title}">${rows.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</optgroup>`,pair=(list,sum)=>[list.some(e=>e.small)&&['small',`Smaller file, ${mb(sum('small'))}`],['full',`Best quality, ${mb(sum('full'))}`]].filter(Boolean);
const choices=e=>current(e)?opts(`${e.title} is saved`,[...(full(e.full)?[]:[['full',`Switch to best quality, ${mb(left(e.full))}`]]),['drop','Remove from this iPhone']]):opts(`${ready(e)?'Update':'Save'} ${e.title}`,pair([e],k=>left(f(e,k))));
// Save opens a plain select, which iOS draws itself: that menu is the system's own Liquid Glass.
function fill(m,h){if(m.dataset.h===h)return;m.dataset.h=h;m.innerHTML=h;m.selectedIndex=-1}
function tile(e){const t=document.createElement('article');t.className='tile';t.style.setProperty('--tone',e.tone||'#2a2140');
  t.innerHTML=`<button class="open"><img alt="" decoding="async"><span class="text"><strong></strong><span class="meta"></span></span><i class="seen" hidden></i></button><div class="save glass" data-press><canvas class="lens"></canvas><svg class="ring" viewBox="0 0 60 60"><circle cx="30" cy="30" r="26"/><circle cx="30" cy="30" r="26" pathLength="100"/></svg><svg class="ico" viewBox="0 0 24 24"></svg><select></select><button hidden></button></div>`;
  $('strong',t).textContent=e.title;const im=$('img',t),m=$('select',t);im.src=e.art;im.decode().then(()=>lens(t),()=>{});$('.open',t).onclick=()=>play(e);
  m.onchange=()=>{const k=m.value;m.selectedIndex=-1;m.blur();if(k==='drop'){if(confirm(`Remove ${e.title} from this iPhone?`))drop(e)}else save([e],k)};$('.save>button',t).onclick=()=>pause(e);return t}
function draw(){for(const e of eps){const t=tiles.get(e.id);if(!t)continue;const on=busy?.e===e,q=!on&&jobs.some(j=>j.e===e),part=!current(e)&&[e.small,e.full].find(x=>x&&have[x.file]>0),p=on?got(busy.x):part?got(part):0,seen=prog[e.id]>3?prog[e.id]:0;
    const s=on?busy.note||`Saving ${Math.round(100*p)}%`:q?'Waiting':part?`Paused at ${Math.round(100*p)}%`:'',m=$('.meta',t),h=s||PLAY+(seen?`${mmss(e.dur-seen)} left`:mmss(e.dur));if(m.h!==h){m.h=h;m.innerHTML=h}
    $('.open',t).setAttribute('aria-label',`${seen?'Resume':'Play'} ${e.title}, ${mmss(e.dur)}${s?', '+s:current(e)?', saved':''}`);const b=$('.seen',t);b.hidden=!seen;b.style.setProperty('--p',100*seen/e.dur+'%');
    const ic=on||q?'hold':current(e)?'done':'get',i=$('.ico',t);if(i.k!==ic){i.k=ic;i.innerHTML=ICON[ic]}$('.ring',t).classList.toggle('on',on||q||p>0);$('.ring circle+circle',t).style.strokeDasharray=`${Math.max(p*100,on?1.5:0)} 100`;
    const mn=$('select',t),hd=$('.save>button',t);mn.hidden=on||q;hd.hidden=!(on||q);mn.setAttribute('aria-label',`Save options for ${e.title}`);hd.setAttribute('aria-label',`Pause saving ${e.title}`);fill(mn,choices(e))}
  const rest=eps.filter(e=>!current(e)),w=jobs.length>1?'Pause all':'Save all',was=all.hidden?'':all.textContent;all.hidden=jobs.length<2&&(rest.length<2||rest.every(e=>jobs.some(j=>j.e===e)));$('span',all).textContent=w;allHold.hidden=jobs.length<2;allMenu.hidden=jobs.length>1;if(rest.length)fill(allMenu,opts(rest.length===eps.length?'Save every episode':`Save the other ${rest.length}`,pair(rest,k=>rest.reduce((s,e)=>s+left(f(e,k)),0))));if(!all.hidden&&was!==w)lens(all)}
allMenu.onchange=()=>{const k=allMenu.value;allMenu.selectedIndex=-1;allMenu.blur();save(eps.filter(e=>!current(e)),k)};allHold.onclick=()=>pause();
function build(){const keep=new Set(eps.map(e=>e.id));for(const[id,t]of tiles)if(!keep.has(id)){t.remove();tiles.delete(id)}
  for(const e of eps){const key=e.art+e.title,o=tiles.get(e.id);if(o?.key===key){$('#tiles').append(o);continue}o?.remove();const t=tile(e);t.key=key;tiles.set(e.id,t);$('#tiles').append(t)}$('#empty').hidden=!!eps.length;$('#hint').hidden=!(iPhone&&!installed&&eps.length);glow()}

/* ---- glass ---- */
const G=glass(),PAD=10;if(!G)document.documentElement.classList.add('nogl');
function lens(host,lit=0,touch){if(!G)return;const b=host.classList.contains('glass')?host:$('.glass',host),inTile=b.closest('.tile'),w=b.offsetWidth,h=b.offsetHeight;if(!w)return;let o;
  if(inTile){const im=$('img',inTile);if(!im.naturalWidth)return;o={src:im,key:im.src,at:[b.offsetLeft-PAD,b.offsetTop-PAD],area:[inTile.clientWidth,inTile.clientHeight],y:.12,shade:[10/255,8/255,18/255,.72]}}
  else{const g=$('#glow'),r=b.getBoundingClientRect();o={src:g,key:'glow',at:[r.left-PAD,r.top+scrollY-PAD-pulled],area:[innerWidth,g.clientHeight]}}
  G.paint({...o,out:$('.lens',b),w:w+2*PAD,h:h+2*PAD,shapes:[[w/2+PAD,h/2+PAD,w/2,h/2,Math.min(w,h)/2,6,lit]],touch})}
const relens=()=>{for(const t of tiles.values())lens(t);if(!all.hidden)lens(all)};addEventListener('reglass',relens);let rs=0;addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(relens,80)});
// glass swells under a finger and lights up where it was touched
addEventListener('pointerdown',ev=>{const b=ev.target.closest?.('[data-press]');if(!b)return;const r=b.getBoundingClientRect(),at=[ev.clientX-r.left+PAD,ev.clientY-r.top+PAD];let to=1,l=0;b.classList.add('press');
  const step=()=>{l+=(to-l)*(to?.35:.14);if(!to&&l<.02){lens(b);return}lens(b,l,at);if(to&&l>.98)return;requestAnimationFrame(step)};step();const up=()=>{to=0;b.classList.remove('press');if(l>.98)step();for(const n of['pointerup','pointercancel'])removeEventListener(n,up)};for(const n of['pointerup','pointercancel'])addEventListener(n,up)},{passive:true});
// the top of the page picks up the colours of the episode you're on
function glow(){const e=eps.find(e=>e.id===ls.last)||eps[0],g=$('#glow');if(!e||g.dataset.of===e.art)return;const im=new Image();im.src=e.art;im.decode().then(()=>{g.dataset.of=e.art;const s=document.createElement('canvas');s.width=5;s.height=6;const a=s.getContext('2d');a.imageSmoothingQuality='high';a.drawImage(im,0,0,im.naturalWidth,im.naturalHeight*.55,0,0,5,6);
  const c=g.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(s,0,0,48,60);const d=c.createLinearGradient(0,0,0,60);d.addColorStop(0,'#0d0b1470');d.addColorStop(1,'#0d0b14');c.fillStyle=d;c.fillRect(0,0,48,60);G?.forget('glow');if(!all.hidden)lens(all)}).catch(()=>{})}

/* ---- playing: iPhone hands the video to its own full screen player ---- */
async function play(e){cur=e;ls.last=e.id;const x=ready(e);$('#player').hidden=false;v.dataset.fb='';v.poster=e.art;
  v.src=x&&navigator.serviceWorker?.controller?`play/${x.file}?size=${x.size}&chunk=${CH}`:'v/'+f(e,ls.q||'small').file;const p=prog[e.id]||0;v.onloadedmetadata=()=>{if(p>3&&p<v.duration-4)v.currentTime=p};
  // if the phone won't stream the saved copy, hand it over whole
  v.onerror=async()=>{if(!x||v.dataset.fb||!cur)return;v.dataset.fb=1;const c=await store(),b=[];for(let i=0;i<n(x);i++)b.push(await(await c.match(`${root}chunk/${x.file}/${i}`)).blob());v.src=URL.createObjectURL(new Blob(b,{type:'video/mp4'}));v.play().catch(()=>{})};
  try{navigator.mediaSession.metadata=new MediaMetadata({title:e.title,artist:'In This World',artwork:[{src:e.art,sizes:'960x2080',type:'image/webp'}]})}catch{}
  v.play().catch(()=>{})}
function shut(){if(!cur)return;cur=null;v.pause();v.removeAttribute('src');v.load();$('#player').hidden=true;draw();glow();settle()}
if(!iPhone)v.playsInline=true;v.addEventListener('webkitendfullscreen',()=>setTimeout(()=>{if(v.webkitPresentationMode!=='picture-in-picture')shut()},60));
$('#close').onclick=shut;v.ontimeupdate=()=>{if(cur&&v.currentTime>0){prog[cur.id]=v.currentTime;ls.prog=JSON.stringify(prog)}};
v.onended=()=>{const nx=eps[eps.indexOf(cur)+1];delete prog[cur?.id];ls.prog=JSON.stringify(prog);if(nx)ls.last=nx.id;try{if(v.webkitDisplayingFullscreen)v.webkitExitFullscreen()}catch{}shut();if(nx)tiles.get(nx.id)?.scrollIntoView({block:'nearest',behavior:'smooth'})};
addEventListener('keydown',e=>{if(e.key==='Escape')shut()});

/* ---- new episodes arrive by themselves ---- */
// The saved list shows at once; then the site is asked for the real one.
const LIST='episodes.json',usable=j=>Array.isArray(j?.episodes)&&j.episodes.length>0;
async function apply(j){const was=JSON.stringify(eps),ids=new Set(eps.map(e=>e.id)),next=j.episodes;if(!hevc)next.forEach(e=>{if(e.small?.hevc)delete e.small});if(JSON.stringify(next)===was)return 0;eps=next;await scan();build();draw();return ids.size?eps.filter(e=>!ids.has(e.id)).length||-1:0}
let checking=null,newer=false;
function check(){return checking||=(async()=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
  try{navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{});const r=await fetch(`${LIST}?fresh=${Date.now()}`,{cache:'no-store',signal:ac.signal});if(!r.ok)throw 0;const j=await r.json();if(!usable(j))throw 0;return busy||cur?0:await apply(j)}catch{return null}finally{clearTimeout(t);checking=null}})()}
const say=k=>k===null?"Can't reach the site":k>0?`${k} new ${k===1?'episode':'episodes'}`:k<0?'Episodes updated':'Up to date';
let tt;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2600)}
async function auto(){if(document.hidden)return;if(busy){awake();return}if(cur)return;const k=await check();if(k)toast(say(k));resume()}
function resume(){if(busy||jobs.length||!navigator.onLine)return;let l=[];try{l=JSON.parse(ls.jobs||'[]')}catch{}jobs=l.map(j=>({e:eps.find(e=>e.id===j.id),k:j.k})).filter(j=>j.e&&!full(f(j.e,j.k)));if(jobs.length){draw();work()}}
// a newer app version waits until nothing is playing or downloading
function settle(){if(newer&&!busy&&!jobs.length&&!cur)location.reload()}

/* ---- pull down to refresh: a drop of glass pulled out of the top edge. Home Screen apps have none of their own; Safari does. ---- */
const page=$('#page'),T=72;var pulled=0;const inset=()=>parseFloat(getComputedStyle(page).paddingTop)-12||0;let anim=0;
function put(y){pulled=y;const i=inset(),d=$('#drop'),s=$('#spin'),isl=i>=54,r=24*Math.min(1,.45+y/85),cy=(isl?i-26:i-34)+y*1.0,W=innerWidth;page.style.transform=y?`translateY(${y}px)`:'';d.style.visibility=y>0&&G?'visible':'hidden';s.style.opacity=Math.max(0,Math.min(1,(y-20)/30));s.style.transform=`translateY(${cy-11.5}px) rotate(${y*3.4}deg)`;
  if(y>0&&G){const k=Math.min(1,y/36);G.paint({out:d,w:W,h:230,at:[0,0],area:[W,$('#glow').clientHeight],src:$('#glow'),key:'glow',shapes:[isl?[W/2,i-29.5,60*k,16*k,16*k,34]:[W/2,-16,64,18,18,34],[W/2,cy,r,r,r,34]]})}}
function ease(to){cancelAnimationFrame(anim);const a=pulled,t0=performance.now(),st=t=>{const u=Math.max(0,Math.min(1,(t-t0)/320));put(a+(to-a)*(1-(1-u)**3));if(u<1)anim=requestAnimationFrame(st)};anim=requestAnimationFrame(st)}
if(installed){let y0=null,x0=0,d=0,live=false;const sp=$('#spin');
  addEventListener('touchstart',e=>{y0=scrollY<=0&&e.touches.length===1&&!cur&&!sp.classList.contains('go')?e.touches[0].clientY:null;x0=e.touches[0].clientX;d=0;live=false},{passive:true});
  addEventListener('touchmove',e=>{if(y0===null)return;const m=e.touches[0].clientY-y0;if(!live){if(m<-4||Math.abs(e.touches[0].clientX-x0)>Math.abs(m)+6){y0=null;return}if(m<8)return;live=true}
    if(e.cancelable)e.preventDefault();d=Math.max(0,m-8)*.5;d=d>T?T+(d-T)*.25:d;put(d)},{passive:false});
  const end=async e=>{if(!live){y0=null;return}y0=null;live=false;if(d<T||e.type==='touchcancel'){ease(0);return}
    sp.classList.add('go');ease(T);const[k]=await Promise.all([busy?-2:check(),new Promise(r=>setTimeout(r,650))]);sp.classList.remove('go');ease(0);setTimeout(()=>toast(k===-2?'Still saving, will check after':say(k)),260);resume()};
  addEventListener('touchend',end);addEventListener('touchcancel',end)}

if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){newer=true;settle()}});navigator.serviceWorker.register('sw.js')}
try{const j=await(await fetch(LIST)).json();if(usable(j))await apply(j)}catch{}if(!eps.length)$('#empty').hidden=false;auto();document.addEventListener('visibilitychange',auto);addEventListener('online',auto);setInterval(auto,180000);
