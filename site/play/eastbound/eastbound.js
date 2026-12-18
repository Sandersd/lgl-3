import {createWorld} from './world.js';
import {HeadTracker} from './tracking/tracker.js';
import {Ambience} from './ambience.js';

const $=id=>document.getElementById(id);
const root=$('stage'), canvas=$('scene'), panel=$('panel'), camera=$('camera'), project=$('project'), hint=$('hint'), audio=$('audio');
const neutral=()=>({x:0,y:0,z:0}),clamp=v=>Math.min(1,Math.max(-1,v));
const user=neutral(),view=neutral(),head=neutral(),motion=matchMedia('(prefers-reduced-motion: reduce)');
const coarse=matchMedia('(pointer:coarse)').matches;
const sound=new Ambience();
let projecting=false, dimmer, alarm, hintTimer, lock, last=performance.now(),elapsed=1.2,engine;
const gl = canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
if(gl){
 engine=createWorld(canvas,gl);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();tell('Graphics paused. Waiting for your display to reconnect.',30000)});
 canvas.addEventListener('webglcontextrestored',()=>{resize();tell('Display restored')});
}else{
 const {illustrate}=await import('./illustration.js');
 engine=illustrate(canvas);$('compat').hidden=false;
}
function resize(){engine.resize(innerWidth,innerHeight,Number($('quality').value))}
for(const id of ['flip','quality','gain']){
 const el=$(id);
 try{
  const value=localStorage.getItem('eastbound.'+id);
  if(value!==null){if(id==='flip')el.checked=value==='yes';else if(id!=='quality'||['0','1','2'].includes(value))el.value=value}
 }catch{}
 el.oninput=()=>{
  try{localStorage.setItem('eastbound.'+id,id==='flip'?(el.checked?'yes':'no'):el.value)}catch{}
  if(id==='quality')resize();
  if(id==='gain')updateLabel()
 }
}
function updateLabel(){document.querySelector('output').value=$('gain').value+'%'}
updateLabel();resize();addEventListener('resize',resize);
function tell(text,delay=2900){
 const el=$('notice');el.textContent=text;el.classList.add('visible');
 clearTimeout(alarm);alarm=setTimeout(()=>el.classList.remove('visible'),delay)
}
function icon(button,name){button.querySelector('use').setAttribute('href','#i-'+name)}
function hintText(text,fade=false){
 $('guide').textContent=text;hint.classList.remove('dim');
 clearTimeout(hintTimer);hintTimer=0;if(fade)hintTimer=setTimeout(()=>hint.classList.add('dim'),5500)
}
const baseGuide=coarse?'Drag to look around':'Move your cursor to look around';
hintText(baseGuide);
async function listCameras(){
 const pick=$('source');
 if(!navigator.mediaDevices?.enumerateDevices||!tracker.session)return;
 try{
  const cams=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId);
  if(!tracker.session||cams.length<2)return;
  const selected=tracker.video.srcObject?.getVideoTracks()[0]?.getSettings()?.deviceId;
  pick.replaceChildren(...cams.map((d,i)=>new Option(d.label||'Camera '+(i+1),d.deviceId,false,d.deviceId===selected)));
  $('devices').hidden=false
 }catch{}
}
function stateChange(state,detail){
 if(state==='searching')listCameras();
 if(state==='off'||state==='error')$('devices').hidden=true;
 const active=state!=='off'&&state!=='error';
 const labels={off:'Camera off',error:'Camera off',searching:'Finding face',loading:'Starting',tracking:'Tracking',lost:'Face lost'};
 $('status').textContent=labels[state];
 $('preview').hidden=!active;
 camera.setAttribute('aria-pressed',String(active));
 camera.querySelector('span').textContent=active?'Stop camera':'Enable camera';
 icon(camera,active?'stop':'camera');
 icon(hint,active?'center':'pointer');
 if(!active){
  Object.assign(head,neutral());Object.assign(user,neutral());hintText(baseGuide);
  if(state==='error'){tell(detail,6800);reveal()}
 }else if(state==='tracking'){
  hintText('Move your head to look around',true);
  if(projecting)reveal(1200);
 }else{
  hintText(detail);if(projecting&&!root.classList.contains('quiet'))reveal(3500)
 }
}
const tracker=new HeadTracker(p=>Object.assign(head,p),stateChange);
$('preview').append(tracker.video);
function toggleCamera(){
 if(tracker.session)tracker.stop();
 else{Object.assign(user,neutral());tracker.start()}
}
camera.onclick=toggleCamera;
$('source').onchange=()=>{const id=$('source').value;tracker.stop();tracker.start(id)};
navigator.mediaDevices?.addEventListener?.('devicechange',listCameras);
function recenter(){
 Object.assign(user,neutral());
 if(tracker.session&&!tracker.center())return tell('Face the camera, then recenter.');
 tell('View centered',1400)
}
$('center').onclick=recenter;
function showPanel(open){
 panel.hidden=!open;
 $('settings').setAttribute('aria-expanded',String(open));
 reveal();
 if(open)$('dismiss').focus({preventScroll:true})
}
$('settings').onclick=()=>showPanel(panel.hidden);
$('dismiss').onclick=()=>{showPanel(false);$('settings').focus({preventScroll:true})};
audio.onclick=async()=>{
 try{
  if(sound.on)sound.disable();else await sound.enable();
  icon(audio,sound.on?'audio':'mute');
  const label=sound.on?'Mute sound':'Turn on sound';
  audio.setAttribute('aria-label',label);audio.title=label+' (M)';
  audio.setAttribute('aria-pressed',String(sound.on))
 }catch{sound.disable();tell('Sound unavailable in this browser.')}
};
function reveal(ms=3600){
 clearTimeout(dimmer);root.classList.remove('quiet');
 if(projecting&&panel.hidden){
  dimmer=setTimeout(()=>{
   if(!projecting||!panel.hidden)return;
   root.classList.add('quiet');if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  },ms)
 }
}
async function keepAwake(){
 if(!projecting||!navigator.wakeLock||document.hidden||lock)return;
 try{
  let request=await navigator.wakeLock.request('screen');
  if(!projecting){request.release();return}
  lock=request;request.addEventListener('release',()=>{if(lock===request)lock=null})
 }catch{}
}
function projection(enabled){
 projecting=enabled;root.classList.toggle('projection',enabled);
 project.setAttribute('aria-pressed',String(enabled));
 project.querySelector('span').textContent=enabled?'Exit projector':'Projector mode';
 icon(project,enabled?'exit':'project');
 project.blur();showPanel(false);resize();
 if(enabled){reveal(1900)}
 else{lock?.release().catch(()=>{});lock=null;reveal();$('notice').classList.remove('visible')}
}
const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
async function toggleProjection(){
 if(projecting){
  projection(false);
  if(full()){try{await(document.exitFullscreen||document.webkitExitFullscreen).call(document)}catch{}}
  return
 }
 const target=document.documentElement;let started=false;
 try{
  const entry=target.requestFullscreen ? target.requestFullscreen() : target.webkitRequestFullscreen?.();
  projection(true);started=true;
  await entry;
  if(!target.requestFullscreen&&!target.webkitRequestFullscreen)throw new Error('Fullscreen unavailable');
  if(projecting)tell('Tap for controls. Press Esc to exit.',1800)
 }catch(error){
  console.info('Fullscreen request declined',error.name,error.message);
  if(!started)projection(true);if(!projecting)return;
  tell('Windowed projection. Use your browser’s fullscreen command. Tap for controls.',3800);
 }
 if(projecting)keepAwake();
}
function fullChange(){if(!full()&&projecting)projection(false);resize()}
document.addEventListener('fullscreenchange',fullChange);
document.addEventListener('webkitfullscreenchange',fullChange);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){last=performance.now();keepAwake()}});
project.onclick=toggleProjection;
addEventListener('pagehide',()=>{sound.disable();lock?.release().catch(()=>{});});
addEventListener('pageshow',e=>{if(e.persisted){projection(false);icon(audio,'mute');audio.setAttribute('aria-pressed','false');audio.title='Turn on sound (M)';audio.setAttribute('aria-label','Turn on sound')}});
function aim(e){
 if(tracker.state==='tracking'||!panel.hidden||e.target!==canvas)return;
 user.x=clamp(2*e.clientX/innerWidth-1);user.y=clamp(1-2*e.clientY/innerHeight);
 if(!tracker.session&&!hint.classList.contains('dim')&&!hintTimer)hintTimer=setTimeout(()=>hint.classList.add('dim'),4300)
}
let down;
canvas.addEventListener('pointerdown',e=>{
 if(!panel.hidden){showPanel(false);return}
 down=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);aim(e)
});
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)aim(e)});
canvas.addEventListener('pointerup',e=>{
 if(projecting&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<10){
  if(root.classList.contains('quiet'))reveal(4800);else reveal(50)
 }
 down=null
});
canvas.addEventListener('pointercancel',()=>down=null);
canvas.addEventListener('wheel',e=>{
 if(tracker.state!=='tracking')user.z=clamp(user.z-e.deltaY*.0019)
},{passive:true});
for(const item of document.querySelectorAll('.chrome')){
 item.addEventListener('pointermove',()=>reveal());item.addEventListener('focusin',()=>reveal());
}
window.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(k==='escape'){
  if(!panel.hidden)showPanel(false);
  else if(projecting)toggleProjection();
  return
 }
 if(k==='tab')reveal(7000);
 if(e.target.matches('input,select')&&(k.startsWith('arrow')||k===' '))return;
 if(k.startsWith('arrow')){
  if(tracker.state==='tracking')return;
  e.preventDefault();
  if(k==='arrowleft'||k==='arrowright')user.x=clamp(user.x+(k==='arrowright'?.09:-.09));
  else user.y=clamp(user.y+(k==='arrowup'?.09:-.09));
  return
 }
 if(e.repeat)return;
 if(k==='f'||k==='p')toggleProjection();
 else if(k==='h')toggleCamera();
 else if(k==='s')showPanel(panel.hidden);
 else if(k==='m')audio.click();
 else if(k==='c')recenter()
});
let ready=false;
function render(now){
 const delta=Math.min(.12,Math.max(0,(now-last)*.001));last=now;
 if(!motion.matches)elapsed+=delta;
 const tracking=tracker.state==='tracking';
 const input=tracking?head:user;
 const factor=Number($('gain').value)*.01;
 const speed=1-Math.exp(-delta*(tracking?16:6.6));
 for(const axis of ['x','y','z']){
  const target=clamp(input[axis]*factor*(axis==='x'&&$('flip').checked?-1:1));
  view[axis]+=(target-view[axis])*(motion.matches?1:speed)
 }
 sound.move(view.x,view.y,view.z);
 engine.draw(view.x,view.y,view.z,elapsed);
 if(!ready){ready=true;root.classList.add('ready');$('loading').addEventListener('transitionend',()=>{$('loading').hidden=true},{once:true})}
 requestAnimationFrame(render)
}
requestAnimationFrame(render);
