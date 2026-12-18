import * as T from './lib/three.module.min.js';
import {studio} from './studio.js';
import {Surface} from './surface.js';
import {Fluid,height as beadHeight} from './fluid.js';
import {Spring,Stroke,View,clamp,ease} from './motion.js';
import {makeJug} from './jug.js';
import {PourAudio} from './pour-audio.js';

const $=id=>document.getElementById(id);
const canvas=$('stage');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
if(!gl){$('error').hidden=false;throw new Error('WebGL 2 unavailable')}
const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:false});
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,90);
const {chrome,liquid,inside,cloth,u,well}=studio();
const {group,tip,fill}=makeJug(T,chrome,inside,well);
const pivot=new T.Group();
pivot.add(group);group.position.y=-1.19;
const ground=new T.Mesh(new T.PlaneGeometry(128,128),cloth);
ground.rotation.x=-Math.PI/2;
const surf=new Surface(),metal=new T.Mesh(surf.geometry,liquid);
metal.frustumCulled=false;
scene.add(ground,pivot,metal);
const audio=new PourAudio();
const view=new View(),yaw=new Spring(),pitch=new Spring(),zoom=new Spring();
const armX=new Spring(),armY=new Spring(),tilt=new Spring(),roll=new Spring(),slosh=new Spring();
const lean=new T.Vector2();
let dockV,dockX,toolV,toolX,holdTimer,seenSnap=false,seenMagnet=false;
let W,H,S,tall=false,scale=1,clock=0,frames=0,slow=false,angle=1,flow=1,life=1,pouring=true;
const mouse=new T.Vector2(),aim=new T.Vector2(),probe=new T.Raycaster();
const spot=new T.Vector3(),origin=new T.Vector3(),anchor=new T.Vector2(),target=new T.Vector2();
const path=Array.from({length:58},()=>new T.Vector4());
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let active=null,notice,guideTimer,immersive=false;
const fluid=new Fluid((volume,x,z)=>{
  audio.drop(volume,x*2/W);
  if(volume>.23)u.hit.value.set(x,z,clock);
},(force,x,z)=>{
  audio.snap(force,x*2/W);
  u.hit.value.set(x,z,clock);
  if(!seenSnap&&!seenMagnet)hint('Hold the table to draw the silver in');
  seenSnap=true;
});
const palettes=[
  ['Cherry soda','#ff69ab','#db0b32','#77122b','#cc123d','#fff8e7'],
  ['Blue raspberry','#a1e7ff','#1237db','#071c78','#1942df','#f0fbff'],
  ['Pistachio','#f5f69c','#67af66','#143d2a','#166448','#fffce1'],
  ['Black sesame','#e6e2db','#21222b','#15151c','#25252e','#faf6e9']
];
let flavor=0;
function tell(msg,period=1550){
  clearTimeout(notice);
  $('status').textContent=msg;$('status').classList.add('show');
  notice=setTimeout(()=>$('status').classList.remove('show'),period);
}
function palette(next){
  flavor=next%palettes.length;
  const [label,light,dark,ink,accent,paper]=palettes[flavor];
  for(const [name,color] of Object.entries({ink,red:accent,paper,high:light,low:dark})){
    document.documentElement.style.setProperty('--'+name,color);
  }
  u.bright.value.set(...new T.Color(light).convertLinearToSRGB().toArray());
  u.dark.value.set(...new T.Color(dark).convertLinearToSRGB().toArray());
  document.querySelector('meta[name="theme-color"]').content=accent;
  $('palette').title=label+' · Change colors (C)';
}
function setPour(on){
  if(on)fluid.burstTime=0;
  pouring=on;$('flow').setAttribute('aria-pressed',on);
}
function hint(text){
  clearTimeout(guideTimer);
  $('guide').textContent=text;
  $('guide').style.opacity=1;
  guideTimer=setTimeout(()=>$('guide').style.opacity=0,4000);
}
function layout(){
  const aspect=innerWidth/Math.max(innerHeight,1),old=tall;
  if(!aspect||!innerHeight)return;
  tall=aspect<.91;
  W=tall?Math.max(6.05,aspect*9.7):Math.max(11.45,aspect*6.85);
  H=W/aspect;
  S=tall ? .58 : .465;
  scale=tall ? .84 : 1;
  camera.left=-W/2;camera.right=W/2;camera.top=H/2;camera.bottom=-H/2;
  const dock=$('dock').getBoundingClientRect(),nav=document.querySelector('header nav').getBoundingClientRect();
  dockV=H*(dock.top/innerHeight-.5)-.09;dockX=W*dock.width/innerWidth*.5+.1;
  toolV=H*(nav.bottom/innerHeight-.5)+.1;toolX=W*(nav.left/innerWidth-.5)-.1;
  camera.updateProjectionMatrix();
  const pixelBudget=slow===2?670000:slow?1450000:3350000;
  renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(pixelBudget/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.getDrawingBufferSize(u.viewSize.value);
  fluid.bx=Math.min(W*.5-.06,8.4);
  fluid.bz=Math.min(H*.464/S,10.7);
  const step=(slow===2 ? .07 : slow ? .063 : .051)*Math.max(1,fluid.bx/6.8,fluid.bz/9.5);
  surf.size(fluid.bx*2,fluid.bz*2,step);
  u.occlusion.value=surf.shadow;
  u.extent.value.set(step*surf.nx,step*surf.nz);
  u.offset.value.set(surf.ox-step*.5,surf.oz-step*.5);
  if(old!==tall||!frames)reset();
  else moveTarget(target.x,target.y);
  frame(0);
}
function frame(dt){
  // Keep projection fixed throughout a grab so a resting pointer never slips.
  if(!active){
    const k=motion.matches?0:1;
    yaw.step(k*lean.x*.042,dt,7,.88);
    pitch.step(k*lean.y*.021,dt,7,.88);
    zoom.step(1,dt,7,.9);
  }
  view.set(S+pitch.x,yaw.x,zoom.x);
  fluid.yawSin=view.b;fluid.yawCos=view.a;fluid.rise=view.c/view.s;
  camera.position.set(view.b*view.c*29,view.s*29,view.a*view.c*29);
  camera.lookAt(0,0,0);
  if(camera.zoom!==view.zoom){camera.zoom=view.zoom;camera.updateProjectionMatrix()}
  camera.updateMatrixWorld();
  u.eyeDir.value.copy(camera.position).normalize();
}
function reset(){
  cancelInput();fluid.reset(tall);fluidClock=performance.now();
  target.set(tall?-1.28:-2.97,tall?-2.45:-1.28);
  anchor.copy(target);armX.reset(anchor.x);armY.reset(anchor.y);roll.reset();slosh.reset();
  yaw.reset();pitch.reset();lean.set(0,0);
  zoom.reset(motion.matches?1:.955);tilt.reset(motion.matches?1:.83);
  angle=flow=life=1;
  setPour(true);
  u.hit.value.z=-10;u.wake.value.z=0;
}
function pitcher(dt){
  const held=active?.jug;
  const w=held?29:18;
  anchor.set(armX.step(target.x,dt,w,.83),armY.step(target.y,dt,w,.83));
  angle=tilt.step(pouring?1:0,dt,11,.72);
  flow+=((pouring?1:0)-flow)*ease(13,dt);
  const wobble=motion.matches?0:.028;
  const rock=roll.step(clamp(-.022*armX.v-.015*armY.v,-.18,.18),dt,12,.52);
  const wave=slosh.step(clamp(.011*armX.v-.19*tilt.v,-.11,.11),dt,16,.46);
  pivot.rotation.set(0,-.392+Math.sin(clock*1.5)*wobble+rock*.69,
    -(.11+.759*angle)+wobble*Math.sin(clock*1.87)+rock*.55,'YXZ');
  pivot.scale.setScalar(scale);
  const v=anchor.y+wobble*Math.sin(clock*2.6);
  const height=clamp((tall?2.75:2.055)+(-v-1.5)*.56,1.68*scale,3.45);
  const pos=view.table(anchor.x,v,height);
  pivot.position.set(pos.x,height,clamp(pos.z,-fluid.bz+.55,fluid.bz-1.29));
  pivot.updateMatrixWorld(true);
  fill(pivot.rotation.z,flow,clock,wave);
  origin.copy(tip);group.localToWorld(origin);
  u.bowl.value.copy(pivot.position);
  u.bowl.value.x-=.18;
  const endX=origin.x+(.62+.034*Math.sin(clock*2.1))*scale;
  const endZ=origin.z+.244*scale;
  if(!frames||!dt)spot.set(endX,0,endZ);
  spot.x+=clamp(endX-spot.x,-.74,.74)*(1-Math.exp(-dt*16));
  spot.z+=clamp(endZ-spot.z,-.89,.89)*(1-Math.exp(-dt*16));
  spot.x=clamp(spot.x,endX-1.85,endX+1.85);
  spot.z=clamp(spot.z,endZ-2.2,endZ+2.2);
  spot.x=clamp(spot.x,-fluid.bx+.16,fluid.bx-.16);
  spot.z=clamp(spot.z,-fluid.bz+.16,fluid.bz-.16);
  life=clamp(life+dt*(pouring?4.6:-4.4),0,1);
  const power=flow*life;
  u.ring.value.set(spot.x,spot.z,power);
  if(life<=0)return [];
  // A sweeping parabolic strand which lags behind the tip if the jug is moved.
  for(let i=0;i<path.length;i++){
    const p=path[i],a=i/(path.length-1);
    const k=pouring?a*life:1-life+a*life;
    const x=1-Math.pow(1-k,3.4);
    const w=Math.sin(11*k-clock*4.7)*.014*Math.sin(k*Math.PI);
    p.x=origin.x+(endX-origin.x)*x+(spot.x-endX)*k*k+w-.266*scale*(1-x);
    p.z=origin.z+(endZ-origin.z)*x+(spot.z-endZ)*k*k-.105*scale*(1-x)+.012*Math.cos(15*k-clock*4);
    p.y=origin.y*(1-k*k)+.119*k*k+.066*Math.sin(k*Math.PI*1.8)+.158*scale*(1-x);
    p.r=(.117+.034*(1-k)-.009*Math.pow(1-k,6)+.23*Math.pow(k,11)+w*.77)
      *scale*clamp(life*1.55,.23,1)*(.946+.054*Math.cos(k*14-clock*5));
  }
  return path;
}
function action(kind){
  if(['collect','burst','resetBtn'].includes(kind))cancelInput();
  if(kind==='flow')audio.cue(pouring?'pourStop':'pourStart',anchor.x*2/W);
  if(kind==='burst'||kind==='palette')audio.cue(kind);
  if(kind==='collect')audio.cue('gather');
  if(kind==='flow'){
    setPour(!pouring);hint(pouring?'Drag the pitcher to pour':'Tap for a drop, hold to gather');
  }
  if(kind==='burst'){
    setPour(false);
    const center=fluid.drops.reduce((acc,p)=>[acc[0]+p.x,acc[1]+p.z],[0,0]);
    fluid.splash(center[0]/fluid.drops.length,center[1]/fluid.drops.length);
    hint('Grab a bead and fling it');
  }
  if(kind==='collect'){setPour(false);fluid.collect();hint('Pull the silver until it snaps')}
  if(kind==='resetBtn'){reset();frame(0);pitcher(0);hint('Drag the pitcher or pull the silver')}
  if(kind==='palette'){palette(flavor+1);tell(palettes[flavor][0])}
  if(kind==='audio'){
    const on=audio.setEnabled(!audio.enabled);
    $('audio').setAttribute('aria-pressed',on);$('audio').querySelector('use').setAttribute('href',on?'#sound':'#mute');
    if(on)audio.drop(.37,0);
  }
  if(kind==='screen'){
    if(immersive){immersive=false;updateFull()}
    else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
    else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(embeddedView);
    else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();
    else embeddedView();
  }
}
for(const button of document.querySelectorAll('button'))button.onclick=()=>{
  action(button.id);
  const icon=button.firstElementChild;
  if(!motion.matches&&icon?.animate){
    const turn=button.id==='resetBtn'?-335:button.id==='burst'?90:0;
    icon.animate([{transform:'scale(.65)'},{transform:'scale(1.24) rotate('+turn+'deg)',offset:.45},
      {transform:'scale(1) rotate('+turn+'deg)'}],{duration:370,easing:'ease-out'});
  }
};
let fadeTimer;
function embeddedView(){
  immersive=true;
  updateFull();
  tell('Clean view · Move to show controls',1850);
}
function showTools(){
  clearTimeout(fadeTimer);
  document.body.classList.remove('clean');
  if(immersive||document.fullscreenElement||document.webkitFullscreenElement){
    fadeTimer=setTimeout(()=>document.body.classList.add('clean'),2750);
  }
}
document.addEventListener('pointermove',showTools,{passive:true});
document.addEventListener('pointerdown',showTools,{passive:true});
document.addEventListener('focusin',showTools);
function updateFull(){
  showTools();
  const full=!!(immersive||document.fullscreenElement||document.webkitFullscreenElement);
  $('screen').setAttribute('aria-pressed',full);
  $('screen').querySelector('use').setAttribute('href',full?'#small':'#full');
}
document.addEventListener('fullscreenchange',updateFull);
document.addEventListener('webkitfullscreenchange',updateFull);
function pointer(e){
  mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
  aim.set(mouse.x*W*.5,-mouse.y*H*.5);
}
function overJug(){
  if(Math.abs(aim.x-anchor.x)>2.2*scale||Math.abs(aim.y-anchor.y)>2.2*scale)return false;
  probe.setFromCamera(mouse,camera);
  return probe.intersectObject(pivot,true).length>0;
}
function moveTarget(x,v){
  target.set(clamp(x,-fluid.bx+1.64*scale,fluid.bx-2.3*scale),
    clamp(v,-H/2+1.63*scale,Math.min(H/2-1.84*scale,fluid.bz*S-2.1*scale)));
}
// Keep the centers of drops reachable, including under the controls on a phone.
fluid.constrain=(p,r,dt)=>{
  const y=beadHeight(p),s=view.screen(p.x,p.z,y);
  const x=clamp(s.x,-W/2+r,W/2-r);
  const high=x>toolX-r?toolV:-H/2+.09;
  const low=Math.abs(x)<dockX+r?dockV:H/2-.05;
  const v=clamp(s.v,high+r,low-r*(view.s+(1-view.s)*p.round));
  if(x!==s.x||v!==s.v){
    const q=view.table(x,v,y);
    if((p.x-q.x)*p.vx>0&&Math.abs(p.x-q.x)>.003)p.vx*=-.5;
    if((p.z-q.z)*p.vz>0&&Math.abs(p.z-q.z)>.003)p.vz*=-.5;
    p.x=q.x;p.z=q.z;
  }
  // A bead rolling behind the bowl slides out from under its silhouette.
  const dx=s.x-anchor.x,dv=s.v-anchor.y,dd=dx*dx+dv*dv;
  if(p.round>.7&&p!==fluid.drag?.part&&dd<1.47*scale*scale&&p.lift<.1){
    const force=dt*12*(1.47*scale*scale-dd);
    p.vx+=force*dx;p.vz+=force*(dv>=0?dv+.28:dv-.28);
  }
};
function pick(e){
  const pad=Math.max(.115,W*(e.pointerType==='touch'?17:8)/innerWidth);
  return fluid.choose(aim.x,aim.y,view,pad);
}
function cancelInput(){
  clearTimeout(holdTimer);
  const a=active;active=null;
  if(a&&canvas.hasPointerCapture(a.id))canvas.releasePointerCapture(a.id);
  fluid.release();
  canvas.style.cursor='';
}
canvas.onpointerdown=e=>{
  if(active||e.button!==0)return;
  pointer(e);canvas.setPointerCapture(e.pointerId);
  fluidClock=performance.now();
  const jug=overJug(),p=view.table(aim.x,aim.y);
  const a=active={id:e.pointerId,jug,ox:anchor.x-aim.x,oy:anchor.y-aim.y,
    start:aim.clone(),moved:false,stroke:new Stroke(jug?aim.x:p.x,jug?aim.y:p.z,e.timeStamp)};
  if(!jug){
    const part=pick(e);
    fluid.grab(part,p.x,p.z);
    u.hit.value.set(p.x,p.z,clock);
    if(!part)holdTimer=setTimeout(()=>{
      if(a!==active||a.moved)return;
      seenMagnet=true;
      fluidClock=performance.now();fluid.attract();
      audio.cue('gather',p.x*2/W);
    },315);
  }
  canvas.style.cursor='grabbing';
  clearTimeout(guideTimer);$('guide').style.opacity=0;
};
function steer(e){
  const a=active;
  a.moved||=a.start.distanceTo(aim)>Math.max(.05,6*W/innerWidth);
  if(a.jug){
    a.stroke.add(aim.x,aim.y,e.timeStamp);
    moveTarget(aim.x+a.ox,aim.y+a.oy);
  }else if(fluid.drag){
    const p=view.table(aim.x,aim.y);
    a.stroke.add(p.x,p.z,e.timeStamp);
    fluid.drag.x=p.x;fluid.drag.z=p.z;
  }
}
canvas.onpointermove=e=>{
  if(active&&e.pointerId!==active.id)return;
  pointer(e);
  if(active){
    if(e.getCoalescedEvents){
      for(const sample of e.getCoalescedEvents()){pointer(sample);steer(sample)}
      pointer(e);
    }
    steer(e);
    if(!active.jug)advanceLiquid(performance.now());
    return;
  }
  if(e.pointerType!=='mouse')return;
  lean.copy(mouse);
  const part=pick(e),jug=overJug();
  canvas.style.cursor=jug||part?'grab':'crosshair';
  if(part&&part.round<.1&&!jug&&clock-u.hit.value.z>.32){
    const p=view.table(aim.x,aim.y,.19);u.hit.value.set(p.x,p.z,clock);
  }
};
canvas.onpointerleave=()=>lean.set(0,0);
canvas.onpointerup=e=>{
  if(!active||e.pointerId!==active.id)return;
  const a=active;clearTimeout(holdTimer);
  const old=aim.clone();pointer(e);
  if(old.distanceToSquared(aim)>.00001)steer(e);
  if(!a.jug)advanceLiquid(performance.now());
  const velocity=a.moved?a.stroke.velocity(e.timeStamp):{x:0,y:0};
  active=null;canvas.style.cursor='';
  if(a.jug){
    if(!a.moved)action('flow');
    else moveTarget(target.x+velocity.x*.06,target.y+velocity.y*.06);
  }else{
    const magnet=fluid.drag?.magnet;
    fluid.release(velocity.x,velocity.y);
    if(!a.moved&&!magnet&&!seenMagnet)hint('Hold the table to gather drops');
  }
};
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(active?.id===e.pointerId)cancelInput();
};
window.addEventListener('blur',cancelInput);
window.addEventListener('keydown',e=>{
  if(immersive&&e.key==='Escape'){immersive=false;updateFull();return}
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.tagName==='BUTTON'&&[' ','Enter'].includes(e.key))return;
  const act=({' ':'flow',b:'burst',g:'collect',r:'resetBtn',m:'audio',f:'screen',c:'palette'})[e.key.toLowerCase()];
  if(act){e.preventDefault();if(!e.repeat)action(act)}
  if(e.key.startsWith('Arrow')){
    e.preventDefault();
    moveTarget(target.x+(e.key==='ArrowRight' ? .25:e.key==='ArrowLeft'?-.25:0),
    target.y+(e.key==='ArrowDown' ? .25:e.key==='ArrowUp'?-.25:0));
  }
});
let last=performance.now(),initial=last,fluidClock=last,paused=false;
// Simulate on input between renders, including the last part of a quick stroke.
// One shared time cursor prevents duplicate steps on high-rate displays.
function advanceLiquid(now){
  if(now<=fluidClock)return;
  const dt=Math.min((now-fluidClock)*.001,.16);
  fluidClock=now;
  fluid.update(dt,spot,flow*life);
}
function animate(now){
  if(paused||document.hidden||!W)return;
  const dt=clamp((now-last)/1000,.0001,.105);last=now;
  clock+=dt*(motion.matches ? .35 : 1);
  u.time.value=clock;
  frame(dt);
  const stream=pitcher(dt);
  const strength=flow*life;
  advanceLiquid(now);
  const p=fluid.drag?.part,wake=u.wake.value;
  const magnet=!!fluid.drag?.magnet;
  if(magnet){wake.x=p.x;wake.y=p.z}
  wake.z+=((magnet?1:0)-wake.z)*ease(11,dt);
  const speed=p?Math.hypot(p.vx,p.vz):active?.jug?Math.hypot(armX.v,armY.v):0;
  audio.touch(speed>.09?speed/10:0,magnet ? .44 : fluid.tension,(p?p.x:anchor.x)*2/W);
  surf.build(fluid.drops,stream,clock,spot,strength,fluid.filament());
  renderer.render(scene,camera);
  audio.update(strength,spot.x*2/W);
  // Ignore shader warmup. Reduce the volumetric resolution on slow hardware.
  if(++frames===6)initial=now;
  if(frames===24&&now-initial>585){
    slow=now-initial>1350?2:1;layout();
  }
}
renderer.setAnimationLoop(animate);
palette(0);layout();frame(0);pitcher(0);addEventListener('resize',layout);
document.addEventListener('visibilitychange',()=>{last=fluidClock=performance.now();if(document.hidden)cancelInput()});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;tell('Graphics paused',25000)});
canvas.addEventListener('webglcontextrestored',()=>{paused=false;layout();tell('Display restored')});
