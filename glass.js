// Liquid Glass for a web page. Safari keeps Apple's own material for native apps and can't bend a page through backdrop-filter, but every
// glass control here sits on a picture we own, so the lens is computed for real: Snell refraction through a curved rim, dispersion, a lit edge.
// One hidden WebGL canvas paints each control into its own small canvas, only when something about it changes. Between touches it costs nothing.
const FRAG=`#version 300 es
precision highp float;
uniform vec2 R,I,O,A;uniform float D,Y;uniform vec4 V;uniform sampler2D T;uniform int N;uniform vec4 S[3],G[3];uniform vec2 H;out vec4 o;
vec3 bg(vec2 p,float r){vec2 u=(p+O)/A;float a=A.x/A.y,i=I.x/I.y;vec2 k=a<i?vec2(a/i,1):vec2(1,i/a),c=vec2(.5,Y),v=c+(u-c)*k,q=r*.8/A*k;float l=log2(max(1.,r*I.x*k.x/A.x*.55));
  vec3 z=textureLod(T,v,l).rgb*1.5;z+=textureLod(T,v+q*vec2(1,0),l).rgb+textureLod(T,v-q*vec2(1,0),l).rgb+textureLod(T,v+q*vec2(0,1),l).rgb+textureLod(T,v-q*vec2(0,1),l).rgb;q*=.71;
  z+=textureLod(T,v+q,l).rgb+textureLod(T,v-q,l).rgb+textureLod(T,v+q*vec2(1,-1),l).rgb+textureLod(T,v+q*vec2(-1,1),l).rgb;z/=9.5;
  return mix(z,V.rgb,V.a*clamp((u.y-.56)/.30,0.,1.));}
float box(vec2 p,vec4 s,float r){vec2 q=abs(p-s.xy)-s.zw+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float field(vec2 p){float d=1e4;for(int i=0;i<N;i++)d=sm(d,box(p,S[i],G[i].x),G[i].y);return d;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,0)/D;p.y=R.y-gl_FragCoord.y/D;float d=field(p),s=field(p-vec2(0,2.5)),sh=.34*exp(-max(s,0.)/3.6)*smoothstep(10.,5.,max(s,d));vec4 c=vec4(0,0,0,sh);
  if(d<.8){float lit=G[N-1].w,m=min(S[N-1].z,S[N-1].w),b=min(22.,m*.8);vec2 g=vec2(field(p+vec2(.6,0))-field(p-vec2(.6,0)),field(p+vec2(0,.6))-field(p-vec2(0,.6)));g/=max(length(g),1e-4);
    float e=max(-d,0.),t=clamp(e/b,0.,1.),u=1.-t,q=1.-u*u*u*u,h=pow(q,.25),a=atan(u*u*u/pow(q+.002,.75)*1.7),z=tan(a-asin(sin(a)/1.5))*(14.+40.*h)*b/22.,r=mix(.6,2.4,smoothstep(.15,1.,t));
    vec3 v=vec3(bg(p-g*z*.92,r).r,bg(p-g*z,r).g,bg(p-g*z*1.09,r).b);float y=dot(v,vec3(.3,.59,.11));v=mix(vec3(y),v,1.3);v=mix(v,vec3(.13,.12,.16),.16)*(1.+.10*u)+.085;
    float f=dot(g,vec2(-.6,-.8)),lobe=f>0.?pow(f,2.4):.62*pow(-f,2.8);v+=smoothstep(1.7,.3,e)*(.20+.85*lobe)+smoothstep(9.,0.,e)*.16*lobe;v+=lit*(.08+.26*exp(-dot(p-H,p-H)/700.));
    float k=clamp(.5-d*D,0.,1.);c=mix(c,vec4(v,1),k);}
  o=clamp(c,0.,1.);}`;
export function glass(){
  const cv=document.createElement('canvas');let gl,U,tex=new Map();
  function init(){gl=cv.getContext('webgl2',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});if(!gl)return false;const pr=gl.createProgram();
    for(const[t,s]of[[gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID&1)*4-1,(gl_VertexID>>1)*4-1),0,1);}'],[gl.FRAGMENT_SHADER,FRAG]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(pr,h)}
    gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){if(!gl.isContextLost())console.warn(gl.getProgramInfoLog(pr));return false}
    gl.useProgram(pr);U={};for(let i=gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i--;){const n=gl.getActiveUniform(pr,i).name;U[n.replace('[0]','')]=gl.getUniformLocation(pr,n)}tex=new Map();return true}
  if(!init())return null;
  cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>{init();dispatchEvent(new Event('reglass'))});
  // out: the canvas to fill. w,h: its size. at: where it sits inside the backdrop. area: the backdrop's size, shown like object-fit:cover at height y.
  return{forget:k=>{const t=tex.get(k);if(t){gl.deleteTexture(t.id);tex.delete(k)}},
    paint({out,w,h,at,area,src,key,y=.5,shade=[0,0,0,0],shapes,touch=[-99,-99]}){
      if(gl.isContextLost())return false;const D=Math.min(devicePixelRatio||1,3),W=Math.round(w*D),H=Math.round(h*D);let t=tex.get(key);
      if(!t){t={id:gl.createTexture(),w:src.naturalWidth||src.width,h:src.naturalHeight||src.height};gl.bindTexture(gl.TEXTURE_2D,t.id);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);tex.set(key,t)}else gl.bindTexture(gl.TEXTURE_2D,t.id);
      if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}gl.viewport(0,0,W,H);gl.uniform2f(U.R,w,h);gl.uniform1f(U.D,D);gl.uniform2f(U.I,t.w,t.h);gl.uniform2f(U.O,...at);gl.uniform2f(U.A,...area);gl.uniform1f(U.Y,y);gl.uniform4f(U.V,...shade);gl.uniform2f(U.H,...touch);
      gl.uniform1i(U.N,shapes.length);gl.uniform4fv(U.S,shapes.flatMap(s=>s.slice(0,4)));gl.uniform4fv(U.G,shapes.flatMap(s=>[s[4],s[5]||6,0,s[6]||0]));gl.drawArrays(gl.TRIANGLES,0,3);
      if(out.width!==W||out.height!==H){out.width=W;out.height=H;out.style.width=w+'px';out.style.height=h+'px'}const c=out.getContext('2d');c.clearRect(0,0,W,H);c.drawImage(cv,0,0);return true}}}
