import {Light} from './light.js'
import {Touches} from './touches.js'
import {Garden,clamp,smooth} from './field.js'
import {createRenderer} from './renderer.js'
import {quiet} from './quiet.js'
import {Nocturne} from './nocturne.js'
const $=s=>document.querySelector(s);
const rm=matchMedia('(prefers-reduced-motion: reduce)');
const room=$('#room'),note=$('#note p'),sound=$('#voice'),tip=$('#tip'),hide=$('#bare'),reveal=$('#reveal'),full=$('#expand'),status=$('#status');
const music=new Nocturne();
const field=new Garden(room.clientWidth,room.clientHeight,rm.matches);
const touches=new Touches(field);
field.lamp=new Light();
let canvas=$('canvas'),renderer=null,paused=false,keyboard=false,touch=false;
let locked=-1,last=0,carry=0,headless=false,promptTimer,measureStart=0,frames=0;
let active=0,hadGesture=false,intro=!rm.matches;
const keys=new Set(),p=field.pointer;
const tips='Stroke slowly. Poke an eye. Linger.';
function noteFor(msg,ms=3800){
 note.textContent=msg;document.body.classList.remove('played');
 clearTimeout(promptTimer);
 if(ms)promptTimer=setTimeout(()=>document.body.classList.add('played'),ms)
}
function removeHint(){
 if(hadGesture)return;
 hadGesture=true;clearTimeout(promptTimer);
 promptTimer=setTimeout(()=>document.body.classList.add('played'),1750);
}
function cancel(){
 if(locked>=0&&canvas.hasPointerCapture(locked))canvas.releasePointerCapture(locked);
 locked=-1;touches.cancel();field.drop();keys.clear();keyboard=false;touch=false;tip.hidden=true;
}
function sample(x,y,stamp,pressed){
 const was=p.on;intro=false;
 touches.trace(x,y);field.move(x,y,stamp,pressed);active=field.time;
 if(pressed||(was&&p.speed>.17))removeHint();
}
function pointerMove(e){
 if((locked>=0&&locked!==e.pointerId)||(locked<0&&e.pointerType==='touch'))return;
 if(keyboard)cancel();
 keyboard=false;touch=e.pointerType==='touch';keys.clear();
 let list;
 try{list=e.getCoalescedEvents?.()}catch{}
 if(!list?.length)list=[e];
 for(let event of list)sample(event.clientX,event.clientY,event.timeStamp,locked>=0);
 revealAtEdge(e.clientX,e.clientY);
}
touches.onPoke=(strength,size,chorus)=>{
 music.poke(strength,size);
 status.textContent=chorus?'Every eye turns to stare at you.':'The eye squints and looks sideways.';
};
touches.onWave=()=>{music.tone(false);status.textContent='A wave of blinks crosses the velvet.'};
function pointerStart(e){
 if(locked>=0||e.button!==0)return;
 e.preventDefault();
 if(keyboard)cancel();
 locked=e.pointerId;touch=e.pointerType==='touch';keyboard=false;
 canvas.setPointerCapture(locked);
 sample(e.clientX,e.clientY,e.timeStamp,true);
 touches.begin(e.clientX,e.clientY,e.timeStamp,touch);
 if(headless&&touch&&e.clientX>field.w-84&&e.clientY<88)revealAtEdge(e.clientX,e.clientY);
}
function pointerEnd(e){
 if(locked!==e.pointerId)return;
 if(e.clientX>=0&&e.clientY>=0&&e.clientX<=field.w&&e.clientY<=field.h)
   touches.end(e.clientX,e.clientY,e.timeStamp);
 locked=-1; p.down=false;
 if(e.pointerType!=='mouse'||e.clientX<0||e.clientY<0||e.clientX>field.w||e.clientY>field.h)cancel();
}
function bindCanvas(){
 canvas.addEventListener('pointerdown',pointerStart);
 canvas.addEventListener('pointermove',pointerMove);
 canvas.addEventListener('pointerup',pointerEnd);
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(locked===e.pointerId)cancel()});
 canvas.addEventListener('pointerleave',()=>{if(locked<0&&!keyboard)cancel()});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('focus',()=>{if(canvas.matches(':focus-visible')&&!keyboard&&!touch){
   noteFor('Arrow keys move. Tap or hold Space.',5000)
 }});
}
function keyDown(e){
 if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
 if(e.key==='Escape'){if(headless)toggleChrome();else cancel();return}
 if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Space'].includes(e.code)){
    if((e.code==='Space'&&document.activeElement?.tagName==='BUTTON')||locked>=0)return;
    e.preventDefault();
    if(!keyboard){
       keyboard=true;touch=false;
       sample(p.on?p.x:field.eyes[0].x,p.on?p.y:field.eyes[0].y,e.timeStamp,false);
    }
    if(!e.repeat&&e.code==='Space'){
       sample(p.x,p.y,e.timeStamp,true);touches.begin(p.x,p.y,e.timeStamp);
    }
    keys.add(e.code);return;
 }
 if(e.repeat)return;
 switch(e.key.toLowerCase()){
   case 'h':toggleChrome();break;
   case 'f':if(!full.hidden)full.click();break;
   case 'm':sound.click();break;
   case 'l':field.lamp.steady=!field.lamp.steady;
     noteFor(field.lamp.steady||field.reduced?'Light held still.':'Light released.',1800);break;
   case 'r':cancel();touches.reset();field.lamp.reset();status.textContent='';intro=false;field.layout(field.w,field.h);renderer.layout(field);
     field.surprise=field.shock=0;hadGesture=false;noteFor(tips,0);break;
   case '?':noteFor('L holds the light. H hides controls. R resets.',5200);break;
 }
}
addEventListener('keydown',keyDown);
addEventListener('keyup',e=>{keys.delete(e.code);if(e.code==='Space'&&keyboard){touches.end(p.x,p.y,e.timeStamp);p.down=false}});
function step(dt){
 // Opening gesture touches the same nap and eyelids as the visitor.
 // It yields on the first sample and never controls the real pointer.
 if(intro&&!field.reduced&&field.time>.4){
    const phase=(field.time-.4)/1.58;
    if(phase>=1)intro=false;
    else{
       let x=field.w*(.14+.67*phase),y=field.h*(.52+.06*Math.sin(phase*6.283));
       let dx=field.w*.67*dt/1.58,dy=field.h*.06*6.283*Math.cos(phase*6.283)*dt/1.58;
       field.comb(x,y,dx,dy,Math.hypot(dx,dy),false);
       for(const eye of field.eyes){
          let r=Math.hypot(x-eye.x,y-eye.y);
          eye.shy=Math.max(eye.shy,.95*smooth(1-r/(eye.r+field.radius)));
       }
    }
 }
 if(keyboard&&keys.size){
   let x=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),y=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
   let d=field.unit*.64*dt/Math.max(1,Math.hypot(x,y));
   sample(p.x+x*d,p.y+y*d,field.time*1000,keys.has('Space'));
 }
 field.step(dt);field.lamp.step(dt,field.reduced);
}
function reflect(){
 const visible=p.on&&!touch;
 tip.hidden=!visible;
 if(visible){
    const b=field.blanket;
    let size=(p.down?.72:1)*(1-.95*b),stretch=1+Math.min(1.3,p.speed*.32)+smooth(field.linger/1.5)*.91;
    tip.style.transform='translate3d('+p.x+'px,'+p.y+'px,0) translate(-50%,-50%) scale('+size+')';
    tip.style.setProperty('--ring',stretch);tip.style.opacity=1-b*.92;
 }
}
field.onBloom=()=>{music.tone(false);status.textContent='An eye stirs.'};
field.onShock=()=>music.tone(true);
let peekTimer;
function temporary(){
 clearTimeout(peekTimer);document.body.classList.remove('quiet');
 peekTimer=setTimeout(()=>{document.body.classList.add('quiet')},2150)
}
function revealAtEdge(x,y){
 if(headless&&x>field.w-114&&y<109)temporary();
}
function toggleChrome(){
 headless=!headless;cancel();
 document.body.classList.toggle('bare',headless);
 $('header').inert=headless;
 reveal.hidden=!headless;
 if(headless)temporary();else noteFor(tips);
}
hide.onclick=reveal.onclick=toggleChrome;
sound.onclick=async()=>{
 try{
   const enabled=await music.toggle();
   sound.setAttribute('aria-pressed',enabled);
   if(!music.ac)noteFor('Sound unavailable on this device.');
 }catch{noteFor('Sound unavailable on this device.')}
}
if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)full.hidden=true;
full.onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{noteFor('Fullscreen unavailable here. Press H to hide controls.')}
}
document.addEventListener('fullscreenchange',()=>{
 const on=!!document.fullscreenElement;full.setAttribute('aria-pressed',on);full.setAttribute('aria-label',on?'Exit fullscreen':'Fullscreen');
});
rm.addEventListener?.('change',e=>field.reduced=e.matches);
let resizeFrame;
function resize(){
 cancelAnimationFrame(resizeFrame);
 resizeFrame=requestAnimationFrame(()=>{
   let w=room.clientWidth,h=room.clientHeight;
   if(!w||!h||w===field.w&&h===field.h)return;
   cancel();touches.reset();field.layout(w,h);renderer.layout(field);last=0;
 })
}
addEventListener('resize',resize);
function frame(t){
 requestAnimationFrame(frame);
 if(paused||document.hidden)return;
 const idle=!p.down&&keys.size===0&&field.time-active>3;
 const interval=field.reduced?1000/30-1:idle?1000/35-1:1000/90-1;
 if(t-last<interval&&last>0)return;
 const elapsed=last?clamp((t-last)/1000,0,.105):1/60;
 carry+=elapsed;last=t;
 while(carry>=1/120){step(1/120);carry-=1/120}
 music.update(field);reflect();renderer.draw(field);
 frames++;
 if(t-measureStart>2100){
    if(frames>1&&(!idle||frames*1000/(t-measureStart)<21)&&!field.reduced)renderer.adapt(field,frames*1000/(t-measureStart));
    measureStart=t;frames=0;
 }
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)cancel();music.gate(document.hidden);
 last=0;measureStart=performance.now();frames=0;
});
addEventListener('blur',()=>{cancel();music.gate(true)});
addEventListener('focus',()=>music.gate(false));
function setup(){
 try{renderer=createRenderer(canvas)}catch(err){console.warn('Switching to the soft canvas renderer.',err)}
 if(!renderer){
    const old=canvas;canvas=old.cloneNode(false);old.replaceWith(canvas);
    renderer=quiet(canvas);
 }else{
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancel();paused=true;music.gate(true)});
    canvas.addEventListener('webglcontextrestored',()=>{
      renderer=createRenderer(canvas);renderer.layout(field);paused=false;music.gate(false);last=0;
    })
 }
 bindCanvas();renderer.layout(field);
 measureStart=performance.now();requestAnimationFrame(frame);
}
setup();
