import * as T from './lib/three.module.min.js';
import {Spring,Stroke,clamp,ease} from './motion.js';
import {SoftBody} from './body.js';
import {species,skin} from './forms.js';
import {studio,bubbles,contacts} from './studio.js';
import {JellyAudio} from './jelly-audio.js';
import {LivingSkin} from './armature.js';
import {Eye,Litter} from './creature.js';
import {defaults,presets,validate,createLab} from './lab.js';

const $=id=>document.getElementById(id),canvas=$('stage');
const V=T.Vector3, reduced=matchMedia('(prefers-reduced-motion: reduce)');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
if(!gl){$('error').hidden=false;throw Error('WebGL 2 unavailable')}
const render=new T.WebGLRenderer({canvas,context:gl});
const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.05,90),ray=new T.Raycaster();
const body=new SoftBody(),skinMesh=skin(body),light=studio(),u=light.u;
const floor=new T.Mesh(new T.PlaneGeometry(180,180),light.table);
floor.rotation.x=-Math.PI/2;
const cover=new LivingSkin(skinMesh);
const jelly=new T.Mesh(cover.geometry,light.shell);
scene.add(floor,jelly);
const micro=bubbles(jelly,cover,u);
const footprint=contacts(jelly,skinMesh,u);
const eyes=Array.from({length:3},(_,i)=>new Eye(scene,light,i));
const cfg={...defaults},audio=new JellyAudio();
const materialNames=['Jelly','Slime','Rubber','Glass','Marshmallow'];
let form=0,flavor=0,tool='Grab',paused=false,contextLost=false,labOpen=false;
let time=0,noticeTimer,hideTimer,cleanMode=false,lastPoke=-1,blinkTime=2.85;
const tilt=new Spring(),swivel=new Spring(),pan=new Spring(),pop=new Spring();
const yaw=new Spring(-.39),pitch=new Spring(),scale=new Spring(1);
let heading=-.39,elevation=0,spin=0,lift=0,vertical=0,gravity=14;
const hands=new Map(),keys=new Map();
const cursor=new T.Vector2(0,0);
let hovering=false,hoverEye=null,room=3,units=.004,deskWidth=0,deskHeight=0;
let W=1,H=1,slow=false;
const litter=new Litter(scene,light,(f,x)=>play('land',f,x));
function play(event,f=.5,x=0){audio.play(event,f,clamp(x/room,-1,1),flavor)}
function tell(label,ttl=1250){
  clearTimeout(noticeTimer);$('toast').textContent=label;$('toast').classList.add('show');
  noticeTimer=setTimeout(()=>$('toast').classList.remove('show'),ttl);
}
try{
  const saved=JSON.parse(localStorage.getItem('jelly-lab-play-2'));
  if(saved){
    Object.assign(cfg,validate(saved.config),{sound:false});
    form=Number.isInteger(saved.form)&&species[saved.form]?saved.form:0;
    flavor=Number.isInteger(saved.flavor)&&presets[saved.flavor]?saved.flavor:0;
  }
}catch{}
function change(key){
  if(key==='*'||key==='form'){
    if(form!==cfg.form){cancelAll();heading=-.28;form=cfg.form}
    if(key==='*')flavor=cfg.flavor;
  }
  cfg.form=form;cfg.flavor=flavor;
  if(!cfg.eyes){cancelAll();litter.clear()}
  light.sync(cfg);render.setClearColor(cfg.background);
  if(paused){scale.reset(cfg.size);pose(1,true)}
  document.body.style.background=cfg.background;
  document.querySelector('meta[name=theme-color]').content=cfg.background;
  $('tip').firstChild.textContent=cfg.eyes?'pull my eyes!':'pull me!';
  [...$('flavors').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',flavor===i&&cfg.color===presets[i].color));
  try{localStorage.setItem('jelly-lab-play-2',JSON.stringify({form,flavor,config:cfg}))}catch{}
}
function chooseFlavor(i){
  const keep={form,background:cfg.background,grid:cfg.grid,eyes:cfg.eyes,sound:cfg.sound};
  flavor=i;Object.assign(cfg,presets[i],keep);
  change('preset');lab.refresh();
  play('switch');tell(materialNames[i]);if(!paused)jiggle(.4,false);
}
function mutate(){
  cancelAll();form=(form+1)%species.length;
  if(paused)pause();
  heading=-.27;spin=0;elevation=0;
  const next=[0,1,2,4,3][form];
  chooseFlavor(next);cfg.eyes=true;
  change('form');lab.refresh();
  pop.reset(-.13,.5);jiggle(.82,false);
  tell(species[form].name);play('mutate',.87);
  if(!reduced.matches)$('mutate').firstElementChild.animate([{transform:'rotate(0deg)'},{transform:'rotate(365deg)'}],{duration:440,easing:'ease-out'});
}
function pause(){
  cancelAll();paused=!paused;
  audio.touch(0,0);lab.refresh();
  return paused;
}
function capture(){
  // A clean, centered studio photo, even while the tuning drawer is open.
  const view={...camera.view},prior=units;
  camera.clearViewOffset();
  units=1/Math.min(W/3.48,H/3.38);lens();
  render.render(scene,camera);
  canvas.toBlob(blob=>{
    if(!blob)return tell('Capture unavailable');
    const a=document.createElement('a');a.download='Jelly-Lab-V2.png';a.href=URL.createObjectURL(blob);
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500);
  },'image/png');
  units=prior;
  camera.setViewOffset(view.fullWidth,view.fullHeight,view.offsetX,view.offsetY,view.width,view.height);
  lens();
}
function toggleSound(){
  cfg.sound=audio.toggle();$('sound').setAttribute('aria-pressed',cfg.sound);
  $('sound').querySelector('use').setAttribute('href',cfg.sound?'#i-sound':'#i-mute');
  if(cfg.sound)play('switch',.55);else if(!audio.ctx)tell('Audio unavailable');
}
function hideHint(){
  $('tip').style.opacity=0;
}
function reset(){
  cancelAll();body.reset();litter.clear();
  heading=-.39;elevation=spin=lift=vertical=0;
  yaw.reset(heading);pitch.reset();pan.reset();pop.reset();scale.reset(cfg.size);
  tilt.reset();swivel.reset();eyes.forEach(e=>e.hide());
  u.touch.value.w=10;
  pose(.001,true);
}
const lab=createLab(cfg,change,open=>{
  cancelAll();labOpen=open;document.body.classList.toggle('lab-open',open);
  $('settings').setAttribute('aria-expanded',open);
  $('utilities').inert=open;document.querySelector('footer').inert=open;
  resize();
},{capture,reset,pause,isPaused:()=>paused});
function resize(){
  W=innerWidth||1;H=innerHeight||1;
  render.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt((slow?1060000:3100000)/(W*H))));
  render.setSize(W,H,false);
  deskWidth=labOpen&&W>=800?W-370:W;
  deskHeight=labOpen&&W<800?Math.max(150,$('lab').getBoundingClientRect().top):H;
  const compact=deskWidth<=980&&H>550&&!labOpen;
  const footerSpace=labOpen?4:compact?138:72;
  const top=labOpen&&W<800?22:compact?48:52;
  const available=deskHeight-footerSpace-top;
  const cx=deskWidth/2,cy=top+available*(labOpen ? .473 : .467);
  const pixels=Math.min(deskWidth/(deskWidth<700?3.52:3.82),available/3.55);
  units=1/Math.max(40,pixels);
  camera.aspect=W/H;
  camera.setViewOffset(W,H,W*.5-cx,H*.5-cy,W,H);
  camera.updateProjectionMatrix();
  room=Math.max(1.22,deskWidth*units*.404);
}
function lens(){
  const distance=units*H*.5/Math.tan(T.MathUtils.degToRad(13.5))*cfg.zoom/5.8;
  const angle=.335+pitch.x;
  const center=1.02+(cfg.size-1)*.82;
  camera.position.set(0,center+Math.sin(angle)*distance,Math.cos(angle)*distance);
  camera.lookAt(0,center,0);camera.updateMatrixWorld();
}
function jiggle(force=1,speak=true){
  if(paused)pause();
  const side=Math.random()>.5?1:-1;
  body.impulse([side*.42,.9,.23],[side*.61,-1,.25],1.08,force*cfg.force*3.52);
  lift=Math.max(.002,lift);vertical=Math.max(vertical,force*(reduced.matches?1:3.15));
  pan.v+=side*force*1.68;
  for(const eye of eyes)eye.kick(new V(.7*side,2.1+eye.index*.85,.74).multiplyScalar(force));
  if(speak)play('jiggle',force);
}
function pose(dt,instant=false){
  lens();
  skinMesh.update(dt,form,cfg.roundness);
  const k=scale.x*(1+pop.x);
  jelly.scale.setScalar(k);

  jelly.rotation.set(0,yaw.x+swivel.x,tilt.x,'YXZ');
  const b=skinMesh.geometry.boundingBox;
  // Keep the lowest skin point exactly in contact with the table as forms change.
  const pos=skinMesh.pos.array,sy=Math.sin(tilt.x),cy=Math.cos(tilt.x);
  let bottom=b.min.y;
  if(Math.abs(sy)>.0001){
    bottom=Infinity;
    for(let i=0;i<pos.length;i+=3)bottom=Math.min(bottom,sy*pos[i]+cy*pos[i+1]);
  }
  jelly.position.set(pan.x,lift-bottom*k,0);
  jelly.updateMatrixWorld();
  footprint();
  const breadth=clamp((b.max.x-b.min.x)*.465,.67,1.39)*k;
  u.turn.value=jelly.rotation.y;
  u.footprint.value.set(pan.x,0,breadth,lift);
  const face=new V(0,0,1).applyQuaternion(jelly.quaternion);
  const sockets=skinMesh.anchors[form];
  const blink=Math.max(0,1-Math.abs(blinkTime-.088)/.088);
  const pressure=Math.max(0,...[...hands.values()].map(h=>h.handle?.squash||0));
  for(const e of eyes){
    const a=sockets[e.index];
    if(!a||!cfg.eyes){e.hide();continue}
    const socket=new V().fromBufferAttribute(skinMesh.pos,a.id).applyMatrix4(jelly.matrixWorld);
    const m=socket.clone().project(camera);
    const target=camera.position.clone().sub(socket).normalize();
    if(hovering||hands.size){
      target.x+=clamp((cursor.x-m.x)*.79*W/H,-.66,.66);
      target.y+=clamp((cursor.y-m.y)*.83,-.57,.63);
    }else{
      target.x+=reduced.matches?0:Math.sin(1.5*time)*.083;
      target.y+=.045;
    }
    e.pose(dt,socket,a.r*k*(hoverEye===e&&!hands.size?1.064:1),face,target.normalize(),blink,pressure,cfg.stiffness,instant);
  }
  cover.update(eyes,sockets,jelly.matrixWorld);
  micro(k*render.getPixelRatio()*5.8/(cfg.zoom*units));
}
function step(dt){
  if(!dt)return;
  time+=dt;u.time.value=time;u.touch.value.w+=dt;
  blinkTime-=dt;
  if(blinkTime<0)blinkTime=2.4+Math.random()*4;
  const quiet=!hands.size;
  if(quiet){
    heading+=dt*(spin+(cfg.autoRotate?cfg.rotation:0));spin*=Math.exp(-3.65*dt);
    elevation*=Math.exp(-2.8*dt);
    swivel.step(hovering&&!reduced.matches?cursor.x*.105:0,dt,8,.86);
  }
  yaw.step(heading,dt,quiet?14:31,.79);pitch.step(elevation,dt,18,.81);
  tilt.step(0,dt,11,.54);pan.step(0,dt,9,.54);pop.step(0,dt,15,.5);scale.step(cfg.size,dt,15,.8);
  body.hold=[...hands.values(),...keys.values()].map(h=>h.handle).filter(Boolean);
  body.advance(dt,cfg);
  if(lift>0||vertical>0){
    gravity=10+3*cfg.gravity;vertical-=gravity*dt;lift+=vertical*dt;
    if(lift<=0){
      lift=0;
      if(vertical<-1.23){
        body.impulse([0,.81,0],[.11,-1,0],1.29,Math.min(3.5,-vertical*.66));
        play('land',Math.min(1,-vertical*.15));
        vertical=-vertical*.22*cfg.bounce;
      }else vertical=0;
    }
  }
  litter.animate(dt,room,1.8);
}
let last=performance.now(),start=last,frames=0,readoutAt=last,drawCount=0;
function simulate(now){
  if(now<=last||contextLost)return;
  let dt=Math.min(.11,(now-last)*.001)*cfg.speed;last=now;
  if(paused||document.hidden){lens();return}
  let left=dt;
  while(left>0){const h=Math.min(left,1/60);step(h);left-=h}
  pose(dt);
}
function animate(now){
  if(contextLost||document.hidden)return;
  simulate(now);
  let tension=0,speed=0;
  for(const h of hands.values()){
    const v=h.stroke.velocity(performance.now());
    tension=Math.max(tension,h.strain);speed=Math.max(speed,Math.hypot(v.x,v.y));
  }
  audio.touch(tension,speed/9,cursor.x);
  render.render(scene,camera);
  if(labOpen){
    drawCount++;
    if(now-readoutAt>730){
      $('fps').textContent=paused?'Paused':Math.round(1000*drawCount/(now-readoutAt))+' fps';
      drawCount=0;readoutAt=now;
    }
  }else {readoutAt=now;drawCount=0}
  if(++frames===6)start=now;
  if(frames===32&&now-start>1040){slow=true;resize()}
}
function pointer(e){
  cursor.set(e.clientX/W*2-1,1-e.clientY/H*2);
  ray.setFromCamera(cursor,camera);
}
function atDepth(z){
  return ray.ray.at((z-ray.ray.origin.z)/ray.ray.direction.z,new V());
}
function pick(e){
  const list=eyes.filter(e=>e.ball.visible).map(e=>e.ball);
  const minis=litter.items.filter(m=>m.group.visible);
  const hit=ray.intersectObjects([jelly,...list,...minis.flatMap(m=>m.group.children)],false)[0];
  if(hit?.object.userData.mini)return hit;
  for(const m of minis){
    const ptr=m.group.position.clone().project(camera);
    if(hit&&hit.point.z>m.group.position.z+.06)continue;
    const dist=Math.hypot((ptr.x-cursor.x)*W/2,(ptr.y-cursor.y)*H/2);
    if(dist<m.r/units+(e.pointerType==='touch'?13:6))return {object:m.group.children[0],point:m.group.position.clone()};
  }
  if(hit?.object.userData.eye)return hit;
  // A near miss on the white still counts. Never grab an eye through the back.
  for(const ball of list){
    const p=ball.position.clone().project(camera);
    const d=Math.hypot((p.x-cursor.x)*W/2,(p.y-cursor.y)*H/2);
    if(d<ball.scale.x/units+(e.pointerType==='touch'?15:6)&&(!hit||ball.position.z>hit.point.z-.16))
      return {object:ball,point:ball.position.clone()};
  }
  if(hit)return hit;
  const center=jelly.position.clone().project(camera);
  const probe=cursor.clone(),delta=center.sub(probe);
  const dist=Math.max(1,Math.hypot(delta.x*W/2,delta.y*H/2));
  probe.addScaledVector(delta,Math.min(.4,(e.pointerType==='touch'?21:9)/dist));
  ray.setFromCamera(probe,camera);
  const near=ray.intersectObject(jelly,false)[0];ray.setFromCamera(cursor,camera);
  return near;
}
function impact(point){u.touch.value.set(point.x,point.y,point.z,0)}
function localVector(v){return v.clone().applyQuaternion(jelly.quaternion.clone().invert()).divideScalar(jelly.scale.x)}
function cagePoint(hit){
  const i=cover.parent[hit.face.a]*3;return [...skinMesh.cage.subarray(i,i+3)];
}
function push(h,p,travel=0){
  const v=localVector(ray.ray.direction).normalize();
  h.handle={point:p,radius:cfg.radius,offset:v.multiplyScalar(cfg.force*(.21+travel)).toArray()};
}
function down(e){
  if(e.button!==0||hands.size>=3)return;
  if(paused){if(labOpen)return;pause()}
  pointer(e);const hit=pick(e);
  if(!hit&&hands.size)return;
  const mini=hit?.object.userData.mini;
  if(mini?.held)return;
  const action=mini?'Catch':(tool==='Spin'||!hit?'Spin':tool);
  const eye=action==='Spin'?null:hit?.object.userData.eye;
  if(eye?.held)return;
  hideHint();canvas.setPointerCapture(e.pointerId);
  const z=hit?.point.z||0,origin=atDepth(z),h={id:e.pointerId,action,eye,origin,z,
    px:e.clientX,py:e.clientY,x:e.clientX,y:e.clientY,
    strain:0,moved:false,stroke:new Stroke(origin.x,origin.y,e.timeStamp)};
  hands.set(h.id,h);canvas.style.cursor='grabbing';spin=0;
  if(action==='Spin')return;
  if(mini){
    h.mini=mini;h.start=mini.group.position.clone();h.target=h.start.clone();
    litter.hold(mini,h);play('blink',.72,h.start.x);return;
  }
  impact(hit.point);
  const a=eye?skinMesh.anchors[form][eye.index]:null;
  h.point=a?a.point:cagePoint(hit);
  const index=a?a.id:cover.parent[hit.face.a];
  const base=new V().fromArray(skinMesh.rest,index*3);
  h.old=new V().fromBufferAttribute(skinMesh.pos,index).sub(base);
  h.old.clampLength(0,.75);
  if(action==='Squish'){
    h.handle={squash:.43};h.strain=.43;play('squash',.54,hit.point.x);
  }else if(action==='Poke'){
    push(h,h.point);h.strain=.42;
    if(eye)eye.wink=.21;
    play('poke',.55,hit.point.x);
  }else{
    h.handle={point:h.point,offset:h.old.toArray(),radius:cfg.radius*(eye?1.14:1.04)};
    if(eye){eye.held=h;h.start=eye.ball.position.clone();h.target=h.start.clone()}
    else h.handle.offset=localVector(ray.ray.direction).normalize().multiplyScalar(.13).add(h.old).toArray();
    play('pull',.28,hit.point.x);
  }
  body.impulse(h.point,localVector(ray.ray.direction).normalize().toArray(),cfg.radius,cfg.force*.89);
}
function move(e){
  pointer(e);
  const h=hands.get(e.pointerId);
  if(!h){
    if(hands.size||paused||e.pointerType!=='mouse')return;
    hovering=true;
    const hit=pick(e);hoverEye=hit?.object.userData.eye;
    canvas.style.cursor=hit?(tool==='Poke'?'pointer':tool==='Squish'?'ns-resize':'grab'):'move';
    return;
  }
  const p=atDepth(h.z),delta=p.clone().sub(h.origin);
  h.moved||=Math.hypot(e.clientX-h.px,e.clientY-h.py)>5;
  h.stroke.add(p.x,p.y,e.timeStamp);
  if(h.mini){
    h.target.copy(h.start).add(delta);
    h.target.y=clamp(h.target.y,h.mini.r,2.61);
    h.strain=clamp(delta.length()*.32,0,1);
  }else if(h.action==='Spin'){
    heading+=(e.clientX-h.x)*units*1.06;elevation=clamp(elevation+(e.clientY-h.y)*units*.32,-.19,.46);
  }else if(h.action==='Squish'){
    h.handle.squash=h.strain=clamp(.43-delta.y*.71,0,1);
  }else if(h.action==='Poke'){
    const hit=pick(e);
    if(hit&&hit.object===jelly){
      push(h,cagePoint(hit),Math.min(delta.length()*.08,.19));
      impact(hit.point);
      if(time-lastPoke>.12){play('poke',.16,hit.point.x);lastPoke=time}
    }
  }else{
    const stretch=delta.length();
    const d=localVector(delta).multiplyScalar(cfg.force/1.4);
    h.strain=clamp(stretch*(h.eye ? .56 : .74),0,1);
    if(h.eye){
      h.target.copy(h.start).add(delta.clampLength(0,2.65));
      // Lift along the view ray so a sideways pull clears the jelly
      // without sliding off the pointer. Lift falls to zero on return.
      const lift=clamp(stretch*1.06,0,.48)*jelly.scale.x;
      h.target.addScaledVector(ray.ray.direction,-lift);
      h.target.x=clamp(h.target.x,-room,room);
      h.target.y=clamp(h.target.y,.28,1+Math.min(1.56,deskHeight*units*.31));
      d.multiplyScalar(.43);
    }
    h.handle.offset=d.clampLength(0,h.eye ? .69 : 1.52).add(h.old).clampLength(0,1.61).toArray();
  }
  h.x=e.clientX;h.y=e.clientY;
  if(performance.now()-last>10)simulate(performance.now());
}
function release(e,cancel=false){
  const h=hands.get(e.pointerId);if(!h)return;
  if(!cancel&&(h.x!==e.clientX||h.y!==e.clientY))move(e);
  simulate(performance.now());
  hands.delete(h.id);
  if(h.eye)h.eye.held=null;
  if(canvas.hasPointerCapture(h.id))canvas.releasePointerCapture(h.id);
  if(!hands.size){canvas.style.cursor='grab';audio.touch(0,0)}
  if(cancel){if(h.mini)litter.drop(h.mini,new V());return}
  const v=h.moved?h.stroke.velocity(e.timeStamp):{x:0,y:0};
  const flick=new V(v.x,v.y,0).clampLength(0,11);
  if(h.action==='Spin'){spin=flick.x*.85;return}
  if(h.mini){
    litter.drop(h.mini,h.moved?flick:new V(0,5.3,0));
    play('release',.68,h.target.x);return;
  }
  const power=clamp(h.strain*.93+flick.length()*.063,0,1);
  const from=h.eye?h.eye.ball.position.clone():h.origin.clone();
  impact(from);
  if(h.action==='Squish'){
    const f=h.handle.squash;vertical=f*(reduced.matches?1.3:3.38)*Math.sqrt(cfg.bounce);
    lift=.001;body.impulse([0,1,0],[0,1,0],1.2,f*2.28*cfg.bounce);
  }else if(h.action==='Poke'||!h.moved){
    body.impulse(h.point,[0,.23,1],cfg.radius,cfg.force*2.14*cfg.bounce);
    if(h.eye)h.eye.wink=.21;
  }else{
    const kick=localVector(flick).multiplyScalar(.42).addScaledVector(new V().fromArray(h.handle.offset),-1.88);
    body.impulse(h.point,kick.toArray(),cfg.radius*1.23,cfg.bounce);
    if(h.eye){
      h.eye.kick(flick.clone().multiplyScalar(.63*cfg.bounce));
      if(power>.74&&!reduced.matches)litter.scatter(from,flick,power,room);
    }
    pan.v+=clamp(flick.x*.24,-2,2);tilt.v+=clamp(-flick.x*.14,-1.1,1.1);
  }
  play(h.moved||h.action==='Squish'?'release':'poke',Math.max(.38,power),from.x);
}
function cancelAll(){
  for(const id of [...hands.keys()])release({pointerId:id},true);
  keys.clear();hoverEye=null;hovering=false;spin=0;audio.touch(0,0);
}
canvas.addEventListener('pointerdown',down);
canvas.addEventListener('pointermove',move);
canvas.addEventListener('pointerup',e=>release(e));
for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>release(e,true));
canvas.addEventListener('pointerleave',()=>{hovering=false;hoverEye=null});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('blur',cancelAll);
document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)cancelAll()});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;tell('Graphics paused',30000)});
canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;last=performance.now();resize();tell('Display restored')});
function selectTool(name){
  cancelAll();hideHint();
  tool=name;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===name);
  tell(({Grab:'Pull the jelly or an eye',Poke:'Press and draw a dent',Squish:'Drag down and let go',Spin:'Flick to spin'})[tool]);
}
function showTools(){
  clearTimeout(hideTimer);document.body.classList.remove('clean');
  if(cleanMode&&!labOpen)hideTimer=setTimeout(()=>document.body.classList.add('clean'),2350);
}
function fullState(on){
  cleanMode=on;
  $('full').setAttribute('aria-pressed',on);
  $('full').querySelector('use').setAttribute('href',on?'#i-exit':'#i-expand');
  showTools();
}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>fullState(false));
  else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
  else if(cleanMode)fullState(false);
  else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>fullState(true));
  else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();
  else fullState(true);
}
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>fullState(!!(document.fullscreenElement||document.webkitFullscreenElement)));
for(const name of ['pointermove','pointerdown','focusin'])document.addEventListener(name,showTools,{passive:true});
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>selectTool(b.dataset.mode);
[...$('flavors').children].forEach((b,i)=>b.onclick=()=>chooseFlavor(i));
$('sound').onclick=toggleSound;$('full').onclick=fullscreen;
$('settings').onclick=()=>lab.open();
$('reset').onclick=()=>{reset();tell('Motion reset')};
$('jiggle').onclick=()=>jiggle();
$('mutate').onclick=()=>{hideHint();mutate()};
const arrows={ArrowDown:[0,-1,0],ArrowUp:[0,1,0],ArrowLeft:[-1,0,0],ArrowRight:[1,0,0]};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Escape'){
    if(labOpen)lab.close();else if(cleanMode&&!document.fullscreenElement)fullState(false);
    return;
  }
  if(e.key===' '&&e.target.tagName==='BUTTON')return;
  const k=e.key.toLowerCase();
  if(Object.hasOwn(arrows,e.key)&&!paused){
    e.preventDefault();
    if(!keys.has(e.key)){
      const dir=arrows[e.key];
      keys.set(e.key,{handle:{point:[dir[0]*.61,.54,1],offset:dir,radius:cfg.radius}});
      play('pull',.62);hideHint();
    }return;
  }
  if(e.repeat)return;
  if(/^[1-5]$/.test(k)){chooseFlavor(+k-1);return}
  const actions={g:()=>selectTool('Grab'),p:()=>selectTool('Poke'),q:()=>selectTool('Squish'),o:()=>selectTool('Spin'),
    m:()=>$('mutate').click(),s:toggleSound,r:reset,f:fullscreen,l:()=>labOpen?lab.close():lab.open(),
    ' ':()=>jiggle(),c:capture};
  if(Object.hasOwn(actions,k)){e.preventDefault();actions[k]()}
});
document.addEventListener('keyup',e=>{
  if(keys.delete(e.key)){body.impulse([0,.4,1],arrows[e.key],.84,-1.33*cfg.bounce);play('release',.72)}
});
window.addEventListener('resize',()=>{cancelAll();resize()});
change('boot');resize();reset();
if(!reduced.matches){jiggle(.6,false);eyes[0].kick(new V(-1.3,1.8,.35))}
render.setAnimationLoop(animate);
