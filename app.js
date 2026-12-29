import{glass}from'./glass.js';
const $=s=>document.querySelector(s),CH=524288,ls=localStorage,root=new URL('./',location).href,iPhone=/iPhone/.test(navigator.userAgent),installed=navigator.standalone||matchMedia('(display-mode:standalone)').matches;
let eps=[],busy=null,stop=false,cur=null,queue=[],note='',at=0;const have={},prog=JSON.parse(ls.prog||'{}'),kept=JSON.parse(ls.kept||'{}');
const mb=n=>Math.max(1,Math.round(n/1e6))+' MB',mmss=q=>{const s=Math.round(q);return`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`},f=(e,k)=>e[k]||e.full,store=()=>caches.open('video-v1'),n=x=>Math.ceil(x.size/CH);
const hevc=!!document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'),v=$('#v'),pager=$('#pager'),strip=$('#strip'),menu=$('#menu');
const full=x=>!!x&&have[x.file]>=n(x),current=e=>full(e.full)?e.full:full(e.small)?e.small:null,ready=e=>current(e)||(full(kept[e.id])?kept[e.id]:null),got=x=>Math.min(1,(have[x.file]||0)/n(x)),left=x=>x.size-Math.min(x.size,(have[x.file]||0)*CH);
const ICON={get:'<path d="M12 4.2v11M7.2 10.8 12 15.6l4.8-4.8M5.5 19.8h13"/>',done:'<path d="M5.2 12.8l4.4 4.4L19 7.6"/>',hold:'<path d="M9 7.5v9M15 7.5v9"/>'};

/* ---- saved videos ---- */
async function scan(){const c=await store(),keys=new Set((await c.keys()).map(r=>r.url));for(const e of eps)for(const x of[e.small,e.full,kept[e.id]])if(x){let i=0;while(i<n(x)&&keys.has(`${root}chunk/${x.file}/${i}`))i++;have[x.file]=i}
  // kept = the copy saved for each episode. When an episode is replaced, the old copy stays watchable until the new one is saved.
  if(!eps.length)return;const ids=new Set(eps.map(e=>e.id));for(const k in kept)if(!ids.has(k))delete kept[k];
  for(const e of eps){const x=current(e);if(x)kept[e.id]=x;if(full(e.full)&&e.small)have[e.small.file]=0}ls.kept=JSON.stringify(kept);
  // forget pieces nobody can play any more (the list is known to be real here), and the smaller copy once the better one is complete
  const live=new Set([...eps.flatMap(e=>full(e.full)?[e.full]:[e.small,e.full]),...Object.values(kept)].filter(Boolean).map(x=>x.file));for(const u of keys){const m=/\/chunk\/([^/]+)\//.exec(u);if(m&&!live.has(m[1]))await c.delete(u)}}
async function drop(e){const c=await store();for(const x of[e.small,e.full,kept[e.id]])if(x){for(let i=0;i<n(x);i++)await c.delete(`${root}chunk/${x.file}/${i}`);have[x.file]=0}delete kept[e.id];await scan();draw()}
// one 512 KB piece at a time. Each is saved as it lands, so a dropped connection only costs the piece in flight.
async function piece(x,i){const a=i*CH,b=Math.min(x.size,a+CH)-1,ac=new AbortController(),t=setTimeout(()=>ac.abort(),120000);
  try{const r=await fetch('v/'+x.file,{headers:{Range:`bytes=${a}-${b}`},signal:ac.signal,cache:'no-store'});let bl=await r.blob();if(r.status===200&&bl.size===x.size)bl=bl.slice(a,b+1);else if(r.status!==206)throw Error('status '+r.status);if(bl.size!==b-a+1)throw Error('short piece');return bl}finally{clearTimeout(t)}}
async function run(list,k){if(busy)return;ls.q=k;stop=false;queue=[...list];let lock,out=false;try{await navigator.storage?.persist?.();lock=await navigator.wakeLock?.request('screen')}catch{}
  const c=await store();try{while(queue.length&&!stop){const e=queue.shift(),x=f(e,k);busy={e,x};note='';let wait=1;for(let i=have[x.file]||0;i<n(x)&&!stop;){draw();
      try{const bl=await piece(x,i);await c.put(`${root}chunk/${x.file}/${i}`,new Response(bl,{headers:{'Content-Type':'application/octet-stream'}}));have[x.file]=++i;wait=1;note=''}
      catch(err){if(err.name==='QuotaExceededError'){out=stop=true;break}note='No connection, retrying';draw();await new Promise(r=>{const t=setTimeout(r,wait*1000);addEventListener('online',()=>{clearTimeout(t);r()},{once:true})});wait=Math.min(15,wait*2)}}if(!stop)await scan()}}
  finally{const done=!stop;busy=null;queue=[];note='';try{lock?.release()}catch{}await scan();draw();toast(out?'This iPhone is out of space':done?'Saved. Plays without a connection':'Paused');settle()}}

/* ---- screen ---- */
const status=e=>{const x=busy?.e===e?busy.x:null;if(x)return note||`Saving, ${Math.round(100*got(x))}%`;if(queue.includes(e))return'Waiting to save';if(current(e))return'Saved';if(ready(e))return'Saved, new version available';const p=[e.small,e.full].find(x=>x&&have[x.file]>0);return p?`Paused at ${Math.round(100*got(p))}%`:''};
const opts=(title,rows)=>rows.length?`<optgroup label="${title}">${rows.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</optgroup>`:'';
function choices(e){const pair=(id,list,sum)=>[list.some(e=>e.small)&&[`${id} small`,`Smaller file, ${mb(sum('small'))}`],[`${id} full`,`Best quality, ${mb(sum('full'))}`]].filter(Boolean),one=k=>left(f(e,k)),rest=eps.filter(e=>!current(e)),many=k=>rest.reduce((s,e)=>s+left(f(e,k)),0);
  const mine=current(e)?opts(`${e.title} is saved`,[...(full(e.full)?[]:[['one full',`Switch to best quality, ${mb(one('full'))}`]]),['drop','Remove from this iPhone']]):opts(ready(e)?`Update ${e.title}`:`Save ${e.title}`,pair('one',[e],one));
  return mine+(rest.length>1||(rest.length===1&&rest[0]!==e)?opts(rest.length===eps.length?'Save every episode':'Save the rest',pair('all',rest,many)):'')}
let shown='';
function build(){pager.textContent='';strip.textContent='';for(const e of eps){const p=document.createElement('section');p.className='page';p.style.setProperty('--art',`url(${e.art})`);const t=document.createElement('div');t.className='text';const h=document.createElement('h2');h.textContent=e.title;const m=document.createElement('p');m.className='meta';t.append(h,m);if(iPhone&&!installed){const i=document.createElement('p');i.className='hint';i.textContent='To watch offline, tap Share, then Add to Home Screen.';t.append(i)}p.append(t);pager.append(p);
    const b=document.createElement('button');b.className='th';b.dataset.press='';b.setAttribute('aria-label',e.title);b.style.setProperty('--tone',e.tone||'#2a2140');b.style.backgroundImage=`url(${e.art})`;b.onclick=()=>go(eps.indexOf(e));strip.append(b)}
  strip.hidden=eps.length<2;$('#empty').hidden=!!eps.length;$('#save').hidden=!eps.length;G?.wake(500)}
const go=(i,smooth=true)=>pager.scrollTo({left:i*pager.clientWidth,behavior:smooth&&!matchMedia('(prefers-reduced-motion:reduce)').matches?'smooth':'instant'});
function draw(){eps.forEach((e,i)=>{const p=prog[e.id]>3?prog[e.id]:0,s=status(e),t=[p?`${mmss(e.dur-p)} left`:mmss(e.dur),s].filter(Boolean).join(' · '),m=pager.children[i]?.querySelector('.meta');if(m&&m.textContent!==t)m.textContent=t;const b=strip.children[i],on=busy?.e===e||queue.includes(e);b?.style.setProperty('--busy',on?1:0);b?.style.setProperty('--p',busy?.e===e?100*got(busy.x)+'%':'0%')});
  const e=eps[at],pl=$('#play');pl.disabled=!e;if(!e)return;pl.lastElementChild.textContent=prog[e.id]>3?'Resume':'Play';pl.setAttribute('aria-label',`${pl.textContent.trim()} ${e.title}`);
  const mine=busy?.e===e,part=[e.small,e.full].find(x=>x&&have[x.file]>0),p=mine?got(busy.x):queue.includes(e)?0:!ready(e)&&part?got(part):0;$('#save .ico').innerHTML=busy?ICON.hold:current(e)?ICON.done:ICON.get;$('.ring').classList.toggle('on',mine||queue.includes(e)||p>0);$('#arc').style.strokeDasharray=`${Math.max(p*100,mine?1.5:0)} 100`;
  $('#hold').hidden=!busy;$('#hold').setAttribute('aria-label','Pause saving');menu.hidden=!!busy;menu.setAttribute('aria-label',`Save options for ${e.title}`);const h=choices(e);if(h!==shown){shown=h;menu.innerHTML=h;menu.selectedIndex=-1}}
// Save opens a plain select, which iOS draws itself: that menu is the system's own Liquid Glass.
menu.onchange=()=>{const[a,k]=menu.value.split(' '),e=eps[at];menu.selectedIndex=-1;menu.blur();if(!e)return;if(a==='drop'){if(confirm(`Remove ${e.title} from this iPhone?`))drop(e)}else run(a==='one'?[e]:eps.filter(e=>!current(e)).sort((x,y)=>(y===e)-(x===e)),k)};
$('#hold').onclick=()=>{stop=true;note='Pausing';draw()};
let G=null,textTop=600;const view=()=>{const W=innerWidth,w=W<600?W:Math.min(W,Math.max(360,innerHeight*.5));return{page:eps.length?Math.max(0,Math.min(eps.length-1,pager.scrollLeft/pager.clientWidth||0)):0,x:(W-w)/2,w,text:textTop,extra:pulled>0?[lip()]:[]}};
function size(){const w=view().w;document.documentElement.style.setProperty('--w',w+'px');document.documentElement.style.setProperty('--dock',$('#dock').offsetHeight-parseFloat(getComputedStyle($('#dock')).paddingBottom)+'px');textTop=$('h2')?.getBoundingClientRect().top||innerHeight*.7;G?.wake(200)}
let seen=-1;function frame(p){[...strip.children].forEach((b,i)=>{const o=Math.max(0,1-Math.abs(i-p)).toFixed(3);if(b.o!==o){b.o=o;b.style.setProperty('--on',o)}});const i=Math.round(p);if(i!==at&&eps[i]){at=i;draw()}
  if(at!==seen&&eps[at]){seen=at;[...strip.children].forEach((b,i)=>i===at?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'));const b=strip.children[at];if(b)strip.scrollTo({left:b.offsetLeft-strip.clientWidth/2+24,behavior:'smooth'})}}
pager.addEventListener('scroll',()=>G?G.wake(160):frame(view().page),{passive:true});
let keep=0;addEventListener('resize',()=>{size();clearTimeout(keep);keep=setTimeout(()=>go(at,false),120)});

/* ---- playing: iPhone hands the video to its own full screen player ---- */
async function play(e){cur=e;ls.last=e.id;const x=ready(e);$('#player').hidden=false;v.dataset.fb='';v.poster=e.art;
  v.src=x&&navigator.serviceWorker?.controller?`play/${x.file}?size=${x.size}&chunk=${CH}`:'v/'+f(e,ls.q||'small').file;const p=prog[e.id]||0;v.onloadedmetadata=()=>{if(p>3&&p<v.duration-4)v.currentTime=p};
  // if the phone won't stream the saved copy, hand it over whole
  v.onerror=async()=>{if(!x||v.dataset.fb||!cur)return;v.dataset.fb=1;const c=await store(),b=[];for(let i=0;i<n(x);i++)b.push(await(await c.match(`${root}chunk/${x.file}/${i}`)).blob());v.src=URL.createObjectURL(new Blob(b,{type:'video/mp4'}));v.play().catch(()=>{})};
  try{navigator.mediaSession.metadata=new MediaMetadata({title:e.title,artist:'In This World',artwork:[{src:e.art,sizes:'960x2080',type:'image/webp'}]})}catch{}
  v.play().catch(()=>{})}
function shut(){if(!cur)return;cur=null;v.pause();v.removeAttribute('src');v.load();$('#player').hidden=true;draw();G?.wake(300);settle()}
if(!iPhone)v.playsInline=true;v.addEventListener('webkitendfullscreen',()=>setTimeout(()=>{if(v.webkitPresentationMode!=='picture-in-picture')shut()},60));
$('#play').onclick=()=>eps[at]&&play(eps[at]);$('#close').onclick=shut;v.ontimeupdate=()=>{if(cur&&v.currentTime>0){prog[cur.id]=v.currentTime;ls.prog=JSON.stringify(prog)}};
v.onended=()=>{const i=eps.indexOf(cur);delete prog[cur?.id];ls.prog=JSON.stringify(prog);try{if(v.webkitDisplayingFullscreen)v.webkitExitFullscreen()}catch{}shut();if(eps[i+1]){ls.last=eps[i+1].id;setTimeout(()=>go(i+1),350)}};
addEventListener('keydown',e=>{if(e.key==='Escape')shut();else if($('#player').hidden&&(e.key==='ArrowRight'||e.key==='ArrowLeft')&&e.target!==menu){e.preventDefault();go(Math.max(0,Math.min(eps.length-1,at+(e.key==='ArrowRight'?1:-1))))}});

/* ---- new episodes arrive by themselves ---- */
// The saved list shows at once; then the site is asked for the real one.
const LIST='episodes.json',usable=j=>Array.isArray(j?.episodes)&&j.episodes.length>0;
async function apply(j){const was=JSON.stringify(eps),ids=new Set(eps.map(e=>e.id)),here=eps[at]?.id;const next=j.episodes;if(!hevc)next.forEach(e=>{if(e.small?.hevc)delete e.small});if(JSON.stringify(next)===was)return 0;eps=next;await scan();build();size();
  at=Math.max(0,eps.findIndex(e=>e.id===(here||ls.last)));seen=-1;shown='';go(at,false);draw();if(!G)frame(at);for(const e of eps)fetch(e.art).catch(()=>{});return ids.size?eps.filter(e=>!ids.has(e.id)).length||-1:0}
let checking=null,newer=false;
function check(){return checking||=(async()=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
  try{navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{});const r=await fetch(`${LIST}?fresh=${Date.now()}`,{cache:'no-store',signal:ac.signal});if(!r.ok)throw 0;const j=await r.json();if(!usable(j))throw 0;return busy||cur?0:await apply(j)}catch{return null}finally{clearTimeout(t);checking=null}})()}
const say=k=>k===null?"Can't reach the site":k>0?`${k} new ${k===1?'episode':'episodes'}`:k<0?'Episodes updated':'Up to date';
let tt;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');G?.wake(900);clearTimeout(tt);tt=setTimeout(()=>{e.classList.remove('on');G?.wake(900)},2600)}
async function auto(){if(busy||cur||document.hidden)return;const k=await check();if(k)toast(say(k))}
// a newer app version waits until nothing is playing or downloading
function settle(){if(newer&&!busy&&!cur)location.reload()}

/* ---- pull down to refresh: a drop of glass pulled out of the top edge. Home Screen apps have none of their own; Safari does. ---- */
const drop_=$('#pull'),T=78;let pulled=0;const inset=()=>parseFloat(getComputedStyle($('#toast')).top)-10||0,lip=()=>{const i=inset(),k=Math.min(1,pulled/40);return i>=54?[innerWidth/2,i-29.5,60*k,16*k,16,34]:[innerWidth/2,-16,64,18,18,34]};
let anim=0;function put(y){pulled=y;const i=inset();drop_.style.top=(i>=54?i-46:i-60)+'px';drop_.style.transform=`translateY(${y}px) scale(${Math.min(1,.45+y/90)})`;drop_.style.setProperty('--o',Math.max(0,Math.min(1,(y-22)/34)));drop_.style.setProperty('--turn',y*3.4+'deg');G?.wake(80)}
function ease(to){cancelAnimationFrame(anim);const a=pulled,t0=performance.now();const st=t=>{const u=Math.min(1,(t-t0)/320),k=1-(1-u)**3;put(a+(to-a)*k);if(u<1)anim=requestAnimationFrame(st);else if(!to)drop_.style.top='-60px'};anim=requestAnimationFrame(st)}
if(installed||!iPhone&&'ontouchstart'in window){let y0=null,x0=0,d=0,live=false;pager.style.touchAction='pan-x';
  addEventListener('touchstart',e=>{y0=e.touches.length===1&&$('#player').hidden&&!drop_.classList.contains('spin')&&!e.target.closest('#dock')?e.touches[0].clientY:null;x0=e.touches[0].clientX;d=0;live=false},{passive:true});
  addEventListener('touchmove',e=>{if(y0===null)return;const m=e.touches[0].clientY-y0;if(!live){if(m<-4||Math.abs(e.touches[0].clientX-x0)>Math.abs(m)+6){y0=null;return}if(m<8)return;live=true}
    if(e.cancelable)e.preventDefault();d=Math.max(0,m-8)*.5;d=d>T?T+(d-T)*.25:d;put(d)},{passive:false});
  const end=async e=>{if(!live){y0=null;return}y0=null;live=false;if(d<T||e.type==='touchcancel'){ease(0);return}
    drop_.classList.add('spin');const w=setInterval(()=>G?.wake(100),90);ease(T);const[k]=await Promise.all([busy?-2:check(),new Promise(r=>setTimeout(r,650))]);clearInterval(w);drop_.classList.remove('spin');ease(0);setTimeout(()=>toast(k===-2?'Pause saving first':say(k)),260)};
  addEventListener('touchend',end);addEventListener('touchcancel',end)}

G=glass($('#gl'),{view,frame,page:i=>eps[i]});if(!G)document.documentElement.classList.add('nogl');
if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){newer=true;settle()}});navigator.serviceWorker.register('sw.js')}
size();try{const j=await(await fetch(LIST)).json();if(usable(j))await apply(j)}catch{}if(!eps.length){$('#empty').hidden=false;draw()}auto();document.addEventListener('visibilitychange',auto);addEventListener('online',auto);setInterval(auto,180000);
