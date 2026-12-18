import {T,material,clock,seed,add,offAxis,noise,u,tau} from './common.js';
import {portal} from './manhattan.js';
import {canyon} from './canyon.js';

function gate(world){
 const archMat=material(`
 void main(){
  vec2 p=vec2(wp.x,max(wp.y-3.53,0.));
  float r=length(p),v=(r-2.399)/.424;
  float angle=atan(p.x,p.y);
  float a=angle*2.62+sign(wp.x)*min(wp.y-3.53,0.)*(-1.);
  float marbling=fbm(vec2(a*2.,r*26.+sin(a*1.8)*.88));
  float stripe=fbm(vec2(a*6.3+sin(v*8.),r*65.));
  float cut=abs(fract(a*1.48+.5)-.5);
  float splinter=1.-smoothstep(.001,.013,cut);
  float lit=dot(normalize(N),normalize(vec3(-.9,.52,.27)));
  float hot=clamp(.7-.54*sin(angle)+.12*sin(wp.y),.0,1.);
  vec3 c=mix(vec3(.69,.255,.11),vec3(1.,.69,.305),hot);
  c*=.64+.56*max(.0,lit)+.15*max(.0,cos(angle));
  c+=vec3(.25,.14,.044)*(marbling-.24)+.18*(stripe-.54)-.084*splinter;
  if(abs(N.z)<.5)c=mix(vec3(.26,.085,.089),vec3(.73,.276,.087),max(.0,lit));
  c+=vec3(.39,.19,.053)*exp(-abs(v-.07)*6.);
  c+=vec3(.19,.11,.042)*exp(-abs(v-.939)*12.);
  c+=vec3(.16,.055,.005)*clamp(1.-abs(v-.84)*64.,0.,1.);
  c-=.10*(1.-smoothstep(.005,.027,abs(v-.79)));
  float band=max(1.-smoothstep(.029,.046,abs(v-.064)),1.-smoothstep(.010,.024,abs(v-.939)));
  c=mix(c,vec3(1.,.952,.699),band);
  c+=vec3(1.,.63,.265)*exp(-abs(v-.068)*12.)*.58;
  c+=vec3(.63,.27,.085)*exp(-max(wp.y,.0)*5.);
  gl_FragColor=vec4(c+grain()*.076,1.);
 }`,{},{side:T.DoubleSide});
 const s=new T.Shape();s.moveTo(-2.82,-.21);s.lineTo(-2.82,3.53);
 s.absarc(0,3.53,2.82,Math.PI,0,true);s.lineTo(2.82,-.21);s.lineTo(2.404,-.21);s.lineTo(2.404,3.53);
 s.absarc(0,3.53,2.404,0,Math.PI,false);s.lineTo(-2.404,-.21);s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.405,bevelEnabled:true,bevelSegments:4,steps:1,bevelThickness:.018,bevelSize:.017,curveSegments:96});
 g.translate(0,0,-.414);add(world,g,archMat);
 const light=material(`void main(){
  float r=length(vec2(wp.x,max(wp.y-3.53,0.)));
  float falloff=exp(-abs(r-2.426)*10.);
  float glow=exp(-abs(r-2.77)*6.);
  float beam=falloff*(.79+.064*sin(t*.7))+.145*glow;
  gl_FragColor=vec4(vec3(1.,.531,.177),beam*smoothstep(-.082,.052,wp.y));
 }`,{},{transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 add(world,new T.PlaneGeometry(8,8),light).position.set(0,3.50,.017);
}
function dust(world){
 const rand=seed(288),n=1640,g=new T.BufferGeometry(),pts=[],scale=[];
 for(let i=0;i<n;i++){
  pts.push((rand()-.5)*28,rand()**2*(i%5?2.42:7),rand()*12-5.2);
  scale.push(rand(),rand(),rand());
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('s',new T.Float32BufferAttribute(scale,3));
 const m=new T.ShaderMaterial({uniforms:{t:clock,factor:u(1)},
 vertexShader:`attribute vec3 s;uniform float t,factor;varying float a;
 void main(){
  vec3 p=position;
  p.x=mod(14.+p.x+t*(.068+.23*s.x),28.)-14.;
  p.y+=.16*sin(p.x+3.*s.z+t*s.y*.92)+.31;
  p.z+=.28*cos(t*.44+12.*s.y);
  vec4 cam=modelViewMatrix*vec4(p,1.);
  a=(.22+.78*pow(.5+.5*sin(t*1.46+43.*s.z),3.))*(.34+.66*s.x);
  a*=.21+.79*smoothstep(2.3,3.1,abs(p.x));
  gl_PointSize=clamp(factor*(1.28+4.2*pow(s.z,7.))*11./-cam.z,1.,10.);
  gl_Position=projectionMatrix*cam;
 }`,
 fragmentShader:`varying float a;void main(){
  float r=length(gl_PointCoord-.5);
  gl_FragColor=vec4(1.,.792,.404,a*(1.-smoothstep(.09,.48,r)));
 }`,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const points=new T.Points(g,m);world.add(points);return m;
}
function birds(world){
 const pos=new Float32Array(5*12*3),g=new T.BufferGeometry(),att=new T.BufferAttribute(pos,3);
 g.setAttribute('position',att);
 const m=material('void main(){gl_FragColor=vec4(.134,.068,.112,1.);}',{},{side:T.DoubleSide});
 const flock=add(world,g,m);flock.frustumCulled=false;
 return t=>{
  let k=0;
  for(let j=0;j<5;j++){
    const a=[.21,-.17,.09,.25,-.33][j],
    x=-6.93+.47*j+Math.sin(t*.095)*1.48,
    y=5.43+a+.12*j+.23*Math.sin(.31*t+.3*j),
    z=-5.8-.14*j,w=(1.24-j*.105)*.116,
    h=w*(.37+.32*Math.sin(t*3.22+j*5.7));
    for(let s of [-1,1]){
      pos.set([x,y,z,x+s*w*.52,y+h*.76,z+.035,x+s*w,y+h,z-.045,
       x,y,z,x+s*w*.52,y+h*.76,z+.035,x+s*w*.41,y+h*.24,z+.03],k);k+=18;
    }
  }
  att.needsUpdate=true;
 }
}
export function createWorld(canvas,gl){
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true,powerPreference:'high-performance'});
 const cityPlane=new T.Scene(),cam=new T.PerspectiveCamera(45,1,.1,240);
 const width=canyon(cityPlane);
 const city=portal(cityPlane);
 gate(cityPlane);
 const motes=dust(cityPlane),flock=birds(cityPlane);
 let w,h,cy;
 function resize(iw,ih,quality){
  const aspect=iw/ih;
  h=Math.max(9.94,7.16/aspect);w=h*aspect;cy=2.49+Math.min(.52,(h-9.94)*.134);
  width.value=w;
  const scale=Math.min(quality===2?2:1.6,devicePixelRatio,Math.sqrt([1050000,2550000,6900000][quality]/(iw*ih)));
  const bw=Math.round(iw*scale),bh=Math.round(ih*scale);
  renderer.setSize(bw,bh,false);motes.uniforms.factor.value=scale;
  city.resize(bh/h)
 }
 return {resize,draw(x,y,z,elapsed){
   cam.position.set(x*1.52,cy+y*.64,11.-z*1.28);
   offAxis(cam,-w/2,w/2,cy-h/2,cy+h/2);
   clock.value=elapsed;flock(elapsed);
   city.draw(renderer,x,y,z);
   renderer.render(cityPlane,cam);
 }};
}
