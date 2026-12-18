import {makeRunner,measureRunner,drawRunner,stepRunner} from './runners.js'
import {createCircuit} from './circuit.js'
import {paintCourse} from './scenery.js'
import {clamp} from './motion.js'
const $=n=>document.getElementById(n)
const inks=['#c4291e','#2044c3','#007658','#932084']
const font=n=>'700 '+Math.round(n)+'px Race, sans-serif'
export function startRace(lineup,kind,audio,exit,finish){
 let el=$('scene'),ctx,circuit
 const strips=$('lanebuttons'),counter=$('counter'),pause=$('pause')
 let running=true,paused=false,done=false,last=performance.now(),acc=0,clock=-2.42,marker=4,pass=0,oldest=0,cam=0,frame=0
 const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
 const calls=$('coach').parentElement
 function roadBottom(h){return Math.max(h*.50,Math.min(.80*h,calls.offsetTop-10))}
 $('coach').textContent=el.clientWidth<620?'Tap a name to boost':'Tap a name or press its number to boost'
 $('course').textContent=({classic:'The Hundred',spring:'Soda Pop Stakes',moon:'Moonwalk Cup'})[kind]
 pause.textContent='Pause';strips.replaceChildren();counter.textContent='3'
 const raceSeed=Math.round(Math.random()*1e7)
 const group=lineup.map((item,index)=>{
  const btn=document.createElement('button'),name=document.createElement('span'),hotkey=document.createElement('b')
  btn.className='key';btn.style.setProperty('--color',inks[index]);name.textContent=item.name;btn.title='Boost '+item.name
  hotkey.textContent=index+1;btn.append(hotkey,name);strips.append(btn)
  btn.onclick=()=>boost(index)
  return {item,index,runner:makeRunner(item.dna,raceSeed+index*449),measure:measureRunner(item.dna),charge:1,kick:0,btn,time:0,hop:0,up:0,nextPad:18}
 })
 function switchToPaper(){
   if(ctx||!running)return
   el.removeEventListener('webglcontextlost',switchToPaper)
   circuit?.dispose();circuit=null
   const fresh=el.cloneNode(false);el.replaceWith(fresh);el=fresh
   ctx=el.getContext('2d')
   el.onpointerdown=hitRoad
 }
 try{circuit=createCircuit(el,group,kind,inks,quiet);el.addEventListener('webglcontextlost',switchToPaper,{once:true})}
 catch(e){console.warn('Paper track',e);switchToPaper()}
 function boost(i){
  const a=group[i];if(!a||paused||a.time||clock<0||a.charge<.999||!running||done)return
  a.charge=0;a.kick=1;audio.fx('boost');a.btn.classList.add('pressed');setTimeout(()=>a.btn.classList.remove('pressed'),135)
 }
 function freeze(){
  if(done||paused||!running)return
  paused=true;counter.textContent='PAUSED';pause.textContent='Resume';audio.quiet()
 }
 function toggle(){
  if(!paused){freeze();return}
  paused=false;last=performance.now();pause.textContent='Pause';counter.textContent=clock<0?String(Math.ceil(-clock/.81)):'';audio.resume()
 }
 function keys(e){
  if(done||!running||e.repeat)return
  if(e.key==='Escape')exit()
  if(e.key.toLowerCase()==='p')toggle()
  if(/^[1-4]$/.test(e.key))boost(+e.key-1)
 }
 document.addEventListener('keydown',keys);$('quit').onclick=exit;pause.onclick=toggle
 function hitRoad(e){if(circuit){boost(circuit.pick(e.clientX,e.clientY));return}const end=roadBottom(el.clientHeight)/el.clientHeight;const n=Math.floor((e.clientY/el.clientHeight-.29)/(end-.29)*group.length);boost(n)}
 el.onpointerdown=hitRoad
 function fixed(dt){
  clock+=dt
  if(clock<0){
    const num=Math.ceil(-clock/.81)
    if(num!==marker){marker=num;audio.fx('beep');counter.textContent=num}
    return
  }
  if(marker>0){counter.textContent='GO!';marker=0;audio.fx('go')}
  else if(clock>.48&&marker===0){counter.textContent='';marker=-1}
  let lead=0,all=true
  for(const a of group){
   const r=a.runner,x=r.x,contact=r.contact,slip=r.stumble
   a.charge=Math.min(1,a.charge+dt*.34);a.kick=Math.max(0,a.kick-dt*.82)
   stepRunner(r,dt,a.kick)
   if(!a.time){
    if(slip<.15&&r.stumble>.85)audio.fx('stumble')
    if(r.contact>contact&&clock-oldest>.075){audio.fx('hoof',clamp(r.v*.075,.22,.95));oldest=clock}
    if(kind==='spring'&&x<a.nextPad&&r.x>=a.nextPad){
     a.up=2.4/Math.sqrt(r.mass);a.nextPad+=24;r.v+=1.68/r.mass;audio.fx('gate')
    }
    if(kind==='moon'&&!a.hop&&r.contact>contact){a.up=1.18/Math.sqrt(r.mass);r.v+=.36/r.mass}
    if(r.x>=100){
      a.time=clock-dt+dt*(100-x)/(r.x-x);a.btn.disabled=true
      if(!pass++){audio.fx('win');$('coach').textContent=a.item.name+' wins!'}
      a.btn.querySelector('span').textContent=a.time.toFixed(2)+'s'
    }
   }
   if(a.up||a.hop){a.up-=dt*(kind==='spring'?10:2.75);a.hop=Math.max(0,a.hop+a.up*dt);if(!a.hop)a.up=0}
   if(!a.time)all=false
   lead=Math.max(lead,Math.min(100,r.x))
  }
  const w=el.clientWidth,unit=Math.max(w*.028,13),cap=100-w*.54/unit
  const target=clamp(lead-w*.26/unit,0,cap)
  cam+=Math.min(1,dt*8)*(target-cam)
  if(all)done=true
 }
 function render(dt){
  const lead=group.reduce((n,a)=>Math.max(n,a.runner.x),0)
  $('meters').textContent=Math.min(100,Math.floor(lead))+' m / 100'
  for(const a of group){
   const percent=Math.floor(a.charge*100)
   if(a.percent!==percent){a.percent=percent;a.btn.style.setProperty('--charge',percent+'%')}
  }
  if(circuit)try{circuit.render(clock,dt,roadBottom(el.clientHeight)/Math.max(el.clientHeight,1));return}
  catch(e){console.warn('Paper track',e);switchToPaper()}
  const dpr=Math.min(1.6,window.devicePixelRatio||1),w=el.clientWidth,h=el.clientHeight
  if(!w||!h)return
  if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0)
  const top=h*.29,bottom=roadBottom(h),rows=group.length,lh=(bottom-top)/rows
  const unit=Math.max(w*.028,13)
  const xAt=m=>w*.265+(m-cam)*unit
  paintCourse(ctx,w,h,cam,top,bottom,rows,kind,Math.max(0,clock))
  if(kind==='spring')for(let m=18;m<100;m+=24)for(let i=0;i<rows;i++){
   const x=xAt(m),y=top+lh*(i+.88);ctx.fillStyle='#f44846';ctx.fillRect(x-14,y-4,28,8)
   ctx.fillStyle='#ffe877';ctx.fillRect(x-14,y-5,28,3)
  }
  ctx.fillStyle='#fff9e6';ctx.fillRect(xAt(0),top,3,bottom-top)
  for(let m=20;m<100;m+=20){
   const x=xAt(m)
   if(x<-60||x>w+60)continue
   ctx.fillStyle='#fff9db';ctx.fillRect(x-26,top-23,52,22);ctx.fillStyle='#23222d';ctx.font=font(17);ctx.textAlign='center';ctx.fillText(m+' m',x,top-6)
  }
  const finishX=xAt(100)
  if(finishX<w+30){
   const size=Math.max(6,Math.round((bottom-top)/40));ctx.save();ctx.translate(finishX,top)
   for(let j=0;j<3;j++)for(let n=0;n*size<bottom-top;n++){
     ctx.fillStyle=(j+n)%2?'#232225':'#fff9e9';ctx.fillRect(j*size,n*size,size+.35,size+.3)
   }
   ctx.fillStyle='#ed3828';ctx.fillRect(-32,-28,76,28);ctx.fillStyle='#fff6eb';ctx.font=font(20);ctx.textAlign='center';ctx.fillText('FINISH',5,-7);ctx.restore()
  }
  for(const a of group){
   const i=a.index,r=a.runner,dim=a.measure,ink=inks[i],s=Math.min(lh*(kind==='classic'?.84:.71)/dim.h,w*.24/dim.w,1.95)
   const y=top+lh*(i+.90),raw=xAt(r.x),front=Math.max(raw,w*.035+s*dim.w),x=front-s*dim.w*.5+s*6
   if(x>w+s*dim.w)continue
   const sy=y-a.hop*lh
   ctx.save();ctx.fillStyle='#6e2a1c33';ctx.beginPath();ctx.ellipse(x,y+.1*s,dim.w*s*.40,4*s,0,0,7);ctx.fill()
   if(!quiet&&clock>0&&r.v>2&&a.hop<.05){
    ctx.fillStyle='#fffcbeaa'
    for(let q=0;q<8;q++){
     const t=((clock+q*.093)*1.33)%1
     ctx.beginPath();ctx.arc(x-s*dim.w*.3-t*(25+33*a.kick)*s,y-2-8*t*(q%3+1)*s,(1-t)*4*s,0,7);ctx.fill()
    }
   }
   if(a.kick>0){
    ctx.globalAlpha=Math.min(a.kick*1.6,1);ctx.lineWidth=2*s;ctx.strokeStyle=ink
    for(let j=0;j<3;j++){let tx=x-dim.w*s*.4,ty=sy-dim.h*s*(.32+j*.12);ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(tx-(j===1?53:28)*a.kick*s,ty);ctx.stroke()}
    ctx.globalAlpha=1
   }
   drawRunner(ctx,r,x,sy,s,'#201e22',ink);ctx.restore()
   const N=clamp(lh*.25,17,32),bx=12+N*.5,by=y-.5*lh+5
   ctx.fillStyle=ink;ctx.beginPath();ctx.arc(bx,by,N*.54,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.font=font(N*.84);ctx.textAlign='center';ctx.fillText(i+1,bx,by+.29*N)
   a.btn.style.setProperty('--charge',Math.floor(a.charge*100)+'%')
  }
 }
 function loop(t){
  if(!running||done)return
  const dt=clamp((t-last)*.001,0,.45);last=t
  if(!paused){
   acc+=dt;while(acc>=1/120&&!done){fixed(1/120);acc-=1/120}
   render(dt)
  }
  if(done){setTimeout(()=>{if(running)finish([...group].sort((a,b)=>a.time-b.time))},580)}
  else frame=requestAnimationFrame(loop)
 }
 render(0);last=performance.now()
 frame=requestAnimationFrame(loop)
 return {pause:freeze,stop(){running=false;el.removeEventListener('webglcontextlost',switchToPaper);circuit?.dispose();document.removeEventListener('keydown',keys);el.onpointerdown=null;pause.onclick=null;$('quit').onclick=null;cancelAnimationFrame(frame)}}
}
