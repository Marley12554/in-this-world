// Liquid Glass drawn on the GPU. Safari keeps Apple's own glass material for native apps and can't bend a page through backdrop-filter,
// but the backdrop here is our own poster, so the lens can be computed for real: Snell refraction through a curved rim, dispersion, a lit edge.
// The page marks its controls with data-glass; this reads where they are and draws the glass under them.
const FRAG=`#version 300 es
precision highp float;
uniform vec2 R,Y;uniform float D,P,L,Q;uniform vec4 C;uniform sampler2D A,B;uniform vec4 aS,bS;uniform vec3 aT,bT,H;
uniform int N;uniform vec4 S[8],G[8];out vec4 o;
vec3 art(sampler2D t,vec4 s,vec3 tone,vec2 u,float r){
  float a=C.y/C.z,i=s.x/s.y;vec2 v=u;if(a<i)v.x=.5+(u.x-.5)*a/i;else v.y=.12+(u.y-.12)*i/a;
  vec3 c=mix(tone*1.1,tone*.45,u.y);if(s.z<=0.)return c;
  float k=s.y/C.z,l=log2(max(1.,r*k*.55));vec3 z=textureLod(t,v,l).rgb;
  if(r>.8){vec2 q=r*.8/vec2(C.y,C.z)*vec2(a<i?a/i:1.,a<i?1.:i/a);z*=1.5;
    z+=textureLod(t,v+q*vec2(1,0),l).rgb+textureLod(t,v-q*vec2(1,0),l).rgb+textureLod(t,v+q*vec2(0,1),l).rgb+textureLod(t,v-q*vec2(0,1),l).rgb;
    q*=.71;z+=textureLod(t,v+q,l).rgb+textureLod(t,v-q,l).rgb+textureLod(t,v+q*vec2(1,-1),l).rgb+textureLod(t,v+q*vec2(-1,1),l).rgb;z/=9.5;}
  return mix(c,z,s.z);}
vec3 bg(vec2 p,float r){
  float x=(p.x-C.x)/C.y,off=step(x,0.)+step(1.,x);if(off>0.)r+=46.;x=clamp(x,0.,.9999);float b=floor(P),q=P+x,y=p.y/C.z,t=P-b;vec3 c;
  if(q<b+1.){c=art(A,aS,aT,vec2(q-b-t*C.w,y),r);c*=1.-.45*t-.35*t*smoothstep(-.10,0.,q-b-1.);}
  else c=art(B,bS,bT,vec2(q-b-1.+(1.-t)*C.w,y),r);
  c*=1.-.56*smoothstep(Q-95.,Q+42.,p.y)-.22*smoothstep(.10,0.,y);if(off>0.)c*=.45;return c;}
float box(vec2 p,vec4 s,float r){vec2 q=abs(p-s.xy)-s.zw+r,m=max(q,0.);float n=r<min(s.z,s.w)-.5?2.6:2.;return pow(pow(m.x,n)+pow(m.y,n),1./n)+min(max(q.x,q.y),0.)-r;}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float field(vec2 p){float d=1e4;for(int i=0;i<N;i++)d=sm(d,box(p,S[i],G[i].x),G[i].y);return d;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,0)/D;p.y=R.y-gl_FragCoord.y/D;float d=p.y<Y.x||p.y>Y.y?1e4:field(p);vec3 c=bg(p,0.);
  if(d<70.){float s=field(p-vec2(0,6));c*=1.-.30*exp(-max(s,0.)/13.)-.10*exp(-max(d,0.)/2.);}
  if(d<.8){
    float w=0.,milk=0.,lit=0.,fr=0.;for(int i=0;i<N;i++){float k=exp(-max(box(p,S[i],G[i].x),0.)*.4);w+=k;milk+=k*max(G[i].z,0.);fr+=k*max(-G[i].z,0.);lit+=k*G[i].w;}milk/=w;lit/=w;fr/=w;
    vec2 g=vec2(field(p+vec2(.6,0))-field(p-vec2(.6,0)),field(p+vec2(0,.6))-field(p-vec2(0,.6)));g/=max(length(g),1e-4);
    float e=max(-d,0.),b=22.,t=clamp(e/b,0.,1.),u=1.-t,m=1.-u*u*u*u,h=pow(m,.25),sl=u*u*u/pow(m+.002,.75)*1.7;
    float a=atan(sl),z=tan(a-asin(sin(a)/1.5))*(14.+40.*h);
    float r=mix(.6+3.*fr,2.6+4.*milk+13.*fr,smoothstep(.15,1.,t));vec3 v;
    if(t<1.)v=vec3(bg(p-g*z*.93,r).r,bg(p-g*z,r).g,bg(p-g*z*1.08,r).b);else v=bg(p,r);
    float y=dot(v,vec3(.3,.59,.11));v=mix(vec3(y),v,1.3);v=mix(v,vec3(.13,.12,.16),.14+.42*fr)*(1.+.10*(1.-t))+.075*(1.-.6*fr);
    v=mix(v,vec3(.975)+(v-.4)*.05,milk*mix(.50,.90,smoothstep(.0,.30,t)));
    vec2 l=vec2(cos(L),sin(L));float f=dot(g,l),lobe=f>0.?pow(f,2.4):.62*pow(-f,2.8);
    v+=smoothstep(1.9,.3,e)*(.20+.85*lobe)+smoothstep(10.,0.,e)*.16*lobe-smoothstep(5.,1.5,e)*smoothstep(0.,1.8,e)*.07*(1.-lobe);
    v+=lit*(.06+.22*exp(-dot(p-H.xy,p-H.xy)/2600.))*(1.-milk*.8);v-=lit*milk*.06;
    c=mix(c,v,clamp(.5-d*D,0.,1.));}
  o=vec4(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.,1);}`;
export function glass(cv,app){
  let gl,U={},tex=new Map(),raf=0,until=0,last=0;const calm=matchMedia('(prefers-reduced-motion:reduce)');
  const lit=new WeakMap(),touch=[0,0];
  function init(){
    gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});if(!gl)return false;
    const pr=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID&1)*4-1,(gl_VertexID>>1)*4-1),0,1);}'],[gl.FRAGMENT_SHADER,FRAG]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(pr,h)}
    gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){if(!gl.isContextLost())console.warn(gl.getProgramInfoLog(pr));return false}
    gl.useProgram(pr);U={};for(let i=gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i--;){const n=gl.getActiveUniform(pr,i).name;U[n.replace('[0]','')]=gl.getUniformLocation(pr,n)}
    gl.uniform1i(U.A,0);gl.uniform1i(U.B,1);tex.clear();return true}
  // posters are kept on the GPU only while they're near the screen
  function poster(i){const e=app.page(i);if(!e)return null;let t=tex.get(e.art);if(t){t.at=i;return t}
    t={at:i,w:1,h:1,a:0,tone:e.tone};tex.set(e.art,t);const im=new Image();im.src=e.art;
    im.decode().then(()=>{if(gl.isContextLost()||tex.get(e.art)!==t)return;t.id=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,t.id);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);t.w=im.naturalWidth;t.h=im.naturalHeight;wake(500)}).catch(()=>{tex.delete(e.art)});return t}
  const rgb=h=>[1,3,5].map(k=>parseInt((h||'#2a2140').slice(k,k+2),16)/255);
  function tick(now){raf=0;const dt=Math.min(50,now-last||16);last=now;
    if(gl.isContextLost())return;const W=innerWidth,Hh=cv.clientHeight,D=Math.min(devicePixelRatio||1,3),w=Math.round(W*D),h=Math.round(Hh*D);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
    const v=app.view(),p=v.page,i=Math.floor(p);app.frame?.(p);
    for(const[k,t]of tex)if(Math.abs(t.at-p)>2.5){if(t.id)gl.deleteTexture(t.id);tex.delete(k)}
    for(const[k,j]of[[0,i],[1,i+1]]){const t=poster(j),n=k?'b':'a';if(t?.id&&t.a<1){t.a=Math.min(1,t.a+dt/260);wake(50)}
      gl.uniform4f(U[n+'S'],t?.w||1,t?.h||1,t?.id?t.a:0,0);gl.uniform3fv(U[n+'T'],rgb(t?.tone));gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t?.id||null)}
    poster(i-1);
    const S=[],G=[];for(const e of document.querySelectorAll('[data-glass]')){if(S.length>=28)break;const r=e.getBoundingClientRect();if(!r.width||r.bottom<-30||r.top>Hh+30||e.hidden)continue;
      let l=lit.get(e)||0;const to=e.classList.contains('press')?1:0;if(l!==to){l=Math.abs(to-l)<.02?to:l+(to-l)*Math.min(1,dt/(to?60:180));lit.set(e,l);wake(50)}
      S.push(r.left+r.width/2,r.top+r.height/2,r.width/2,r.height/2);G.push(Math.min(+e.dataset.r||99,r.width/2,r.height/2),+e.dataset.k||6,({prominent:1,text:-1})[e.dataset.glass]||0,l)}
    for(const x of v.extra||[]){S.push(...x.slice(0,4));G.push(x[4],x[5],0,0)}
    gl.viewport(0,0,w,h);gl.uniform2f(U.R,W,Hh);gl.uniform1f(U.D,D);gl.uniform1f(U.P,p);gl.uniform1f(U.Q,v.text);gl.uniform1f(U.L,-2.2+(calm.matches?0:p*.8));gl.uniform4f(U.C,v.x,v.w,Hh,calm.matches?0:.28);
    gl.uniform3f(U.H,touch[0],touch[1],0);let y0=1e4,y1=-1e4;for(let k=0;k<S.length;k+=4){y0=Math.min(y0,S[k+1]-S[k+3]);y1=Math.max(y1,S[k+1]+S[k+3])}gl.uniform2f(U.Y,y0-55,y1+75);gl.uniform1i(U.N,S.length/4);if(S.length){gl.uniform4fv(U.S,S);gl.uniform4fv(U.G,G)}gl.drawArrays(gl.TRIANGLES,0,3);
    if(performance.now()<until&&!raf)raf=requestAnimationFrame(tick)}
  function wake(ms=60){until=Math.max(until,performance.now()+ms);if(!raf&&gl)raf=requestAnimationFrame(tick)}
  if(!init())return null;
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();raf=0});cv.addEventListener('webglcontextrestored',()=>{init();wake(300)});
  // glass swells under a finger and lights up from where it was touched
  addEventListener('pointerdown',e=>{const b=e.target.closest?.('[data-press]');if(!b)return;touch[0]=e.clientX;touch[1]=e.clientY;b.classList.add('press');wake(900);const up=()=>{b.classList.remove('press');wake(900);for(const n of['pointerup','pointercancel'])removeEventListener(n,up)};for(const n of['pointerup','pointercancel'])addEventListener(n,up)},{passive:true});
  document.addEventListener('transitionrun',e=>{if(e.propertyName==='transform')wake(900)});addEventListener('resize',()=>wake(400));addEventListener('pageshow',()=>wake(300));document.addEventListener('visibilitychange',()=>wake(300));
  wake(400);return{wake}}
