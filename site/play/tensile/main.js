import {Ghost} from './ghost.js'
import {Flux} from './field.js'
import {Motors} from './motors.js'
import {Bow} from './strings.js'
import {Signals} from './signals.js'
import {Wires} from './wires.js'
import {Stroke} from './motion.js'
import {Chamber,STEP,clamp,dist,push} from './physics.js'
import {Effects,layout,project,unproject,paintRoom,shadows,halo,circle} from './chamber.js'
import {LinkAudio} from './audio.js'
import {finishes,studio} from './metal.js'

const byId=id=>document.getElementById(id)
const room=byId('room').getContext('2d',{alpha:false}),shade=byId('shadows').getContext('2d')
const well=byId('well'),surface=byId('surface'),ctx=surface.getContext('2d')
const hint=byId('hint'),gauge=byId('gauge'),audio=new LinkAudio(),fx=new Effects()
const narrow=matchMedia('(pointer:coarse)'),quiet=matchMedia('(prefers-reduced-motion:reduce)')
const tools=[...document.querySelectorAll('[data-tool]')]
const history=[],cursor={x:0,y:0,inside:false,touch:false}
let rig=layout(well.clientWidth,well.clientHeight),view,mode='bow',tone=0,speed=1,paused=false
const held=new Set()
let tiltX=0,tiltY=0
let gesture=null,releaseAt=0,weldStart=null,notice='',noticeUntil=0,showEnds=0
let hoverTip=false,lastView=0
let past=0,acc=0,dirty=true,panX=0,panY=0,lastVibration=0,lastTick=0
const world=new Chamber(rig.w,rig.h,emit)

const signals=new Signals(),flux=new Flux()
const bow=new Bow((p,power,degree,wire)=>{
  audio.note(degree,power,2*p.x/world.w-1,p.tone)
  signals.add(p,power,wire)
  if(!wire)buzz(power>.78?11:5)
})
const ghost=new Ghost(bow)
function haunt(on){
  if(on&&!world.chains.some(c=>!c.debris&&c.nodes.length>2)){
    say('Hang a chain for Ghost to play');return
  }
  if(on){
    if(paused)togglePause(false)
    ghost.play(world)
    say(audio.enabled?'Ghost is playing. Join in!':'Ghost is playing. Turn on sound for a duet.',2400)
  }else ghost.reset()
  status('ghost',on,on?'Stop Ghost':'Play Ghost duet','H')
}
const motors=new Motors((pin,power)=>{
  bow.onNote(pin,power*.72,Math.round(pin.y/world.h*8),false)
  pin.heat=.93
})
const wires=new Wires((chain,i,degree,power)=>{
  const p=chain.nodes[i]
  p.heat=1
  bow.hit(chain,i,power,degree,true)
})
let throwSpeed=null
function release(){
  const p=world.drag?.p,anchored=world.drag?.anchored
  world.release()
  if(p&&!anchored&&throwSpeed)push(p,throwSpeed.x*.82,throwSpeed.y*.82,-Math.hypot(throwSpeed.x,throwSpeed.y)*.28)
  releaseAt=0;throwSpeed=null
}
function nearestPin(x,y){
  let best,d=Infinity
  for(const c of world.chains){
    if(c.debris)continue
    for(const p of [c.nodes[0],c.nodes.at(-1)]){
      if(!p.lock)continue
      const pos=c.attach&&p!==c.nodes[0]?c.attach:p
      const q=Math.hypot(pos.x-x,pos.y-y)
      if(q<d){d=q;best=p}
    }
  }
  return best
}
function seed(){
  if(rig.width<rig.height*.98){
    world.demo(.13,.095,.862,.22,1.55,0)
    world.demo(.19,.435,.82,.51,1.59,4,-1)
    world.demo(.124,.79,.86,.72,1.59,1)
  }else{
    world.demo(.12,.146,.755,.105,1.19,0)
    world.demo(.235,.418,.89,.317,1.26,4,-1)
    world.demo(.11,.626,.785,.635,1.23,1)
  }
  if(quiet.matches)for(let i=0;i<280;i++)world.step()
  dirty=true
}
function resize(){
  const w=well.clientWidth,h=well.clientHeight
  if(!w||!h)return
  rig=layout(w,h)
  if(world.w!==rig.w||world.h!==rig.h){
    cancel()
    motors.resize(rig.w/world.w,rig.h/world.h);wires.resize(rig.w/world.w,rig.h/world.h)
    world.resize(rig.w,rig.h)
    fx.clear()
  }
  const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2600000/(w*h)))
  for(const c of [ctx,room,shade]){
    c.canvas.width=Math.round(w*dpr)
    c.canvas.height=Math.round(h*dpr)
    c.setTransform(dpr,0,0,dpr,0,0)
  }
  panX=panY=0
  paintRoom(room,rig,world.deep)
  view?.resize(w,h,dpr)
  dirty=true
}
function buzz(ms){
  const now=performance.now()
  if(now-lastVibration<80||!navigator.vibrate||!navigator.userActivation?.hasBeenActive)return
  lastVibration=now
  try{navigator.vibrate(ms)}catch{}
}
function emit(name,p,power){
  audio.event(name==='cut'?'snap':name,power,2*p.x/world.w-1,p.tone??tone)
  if(name==='pin'||name==='pulse'||name==='pluck')fx.ring(p,power)
  if(name==='snap'||name==='cut'||name==='weld'){
    fx.sparksAt(p,power)
    if(name!=='weld')showEnds=world.time+2.3
    buzz(name==='snap'?[24,28,32]:19)
  }else if(name==='pin'||name==='pluck'||name==='pulse')buzz(8)
  if(name==='snap'){
    releaseAt=0
    say('Snapped. Select Weld to join the loose ends.',2800)
  }
}
function say(text,ms=2100){
  notice=text;noticeUntil=performance.now()+ms
  updateHint()
}
const free=c=>!c.closed&&!c.debris
function updateHint(){
  const tap=narrow.matches?'Tap':'Click',drag=world.drag
  let msg
  if(paused)msg='Paused. Press play to resume.'
  else if(performance.now()<noticeUntil)msg=notice
  else if(!world.chains.some(c=>!c.debris)&&mode!=='chain'&&!(mode==='wire'&&wires.lines.length))msg='Select Chain to hang your first strand'
  else if(mode==='bow')msg=audio.enabled?'Sweep across the links. Go faster to hit harder.':'Sweep across the chains to play'
  else if(mode==='flux')msg=gesture?'Circle to spin. Release to fling.':'Hold to lift. Circle to spin. Release to fling.'
  else if(mode==='loop')msg=gesture?'Trace a path. Let go to repeat it.':motors.tracks.size?'Draw another path or tap a moving pin to stop':'Drag a pin to record its motion'
  else if(mode==='wire')msg=wires.lines.length?'Cross the wire to play it. Tap the line to erase.':'Draw a wire. Moving links play it.'
  else if(mode==='cut')msg='Swipe across a chain to cut it'
  else if(mode==='pulse')msg=tap+' to pulse. Drag to tilt gravity.'
  else if(mode==='weld')msg=world.chains.filter(free).length<2?'Cut a chain first to create two loose ends':weldStart?'Select the second loose end':'Select two loose ends to weld'
  else if(drag)msg=drag.anchored?(drag.c.closed?'Pull the pins apart to snap the chain':'Drag to move the pin'):'Release to pluck the chain'
  else if(world.pending)msg=tap+' again to pin the loose end'
  else if(hoverTip)msg='Click the loose end to pin it again'
  else if(mode==='chain'&&cursor.inside&&!cursor.touch&&surface.dataset.mode==='handle')msg='Drag a pin to pull. Drag a link to pluck.'
  else msg=tap+' to hang a chain'
  if(hint.textContent!==msg)hint.textContent=msg
  hint.classList.toggle('hot',!!world.pending&&mode==='chain'||!!weldStart||!!drag&&drag.c.load>.65)
}
function snapshot(){
  return {data:world.save(),paths:motors.save(world),lines:wires.save(),w:world.w,h:world.h}
}
function remember(state=snapshot()){
  history.push(state)
  if(history.length>28)history.shift()
  byId('undo').disabled=false
}
function cancel(){
  const previous=gesture
  gesture=null
  if(previous&&surface.hasPointerCapture(previous.id))surface.releasePointerCapture(previous.id)
  motors.cancel();wires.cancel();flux.cancel();audio.field(0);throwSpeed=null
  world.release(true);gesture=null;weldStart=null;releaseAt=noticeUntil=0;gauge.hidden=true
}
function undo(){
  if(!history.length)return
  cancel();fx.clear()
  const last=history.pop()
  world.restore(last.data);bow.clear();signals.hits.length=0
  motors.restore(world,last.paths);wires.restore(last.lines)
  if(last.w!==world.w||last.h!==world.h){
    const {w,h}=world
    motors.resize(w/last.w,h/last.h);wires.resize(w/last.w,h/last.h)
    world.w=last.w;world.h=last.h;world.resize(w,h)
  }
  if(world.pending)setMode('chain')
  byId('undo').disabled=!history.length
  dirty=true
}
function clear(){
  cancel()
  if(world.chains.length||wires.lines.length)remember()
  world.clear();fx.clear();motors.clear();wires.clear();haunt(false);bow.clear();signals.hits.length=0;setMode('chain');dirty=true
}
function setMode(tool){
  cancel();mode=tool;document.body.dataset.tool=tool
  if(mode!=='chain')world.pending=null
  for(const button of tools)button.setAttribute('aria-pressed',button.dataset.tool===mode)
  updateHint()
}
function togglePause(value){
  cancel();paused=value
  status('pause',paused,paused?'Play':'Pause','Space')
  past=performance.now()
  updateHint()
}
function status(id,pressed,label,key){
  const b=byId(id)
  b.setAttribute('aria-pressed',pressed)
  b.setAttribute('aria-label',label)
  b.title=label+' ('+key+')'
}
function panel(on){
  byId('panel').hidden=!on
  byId('settings').setAttribute('aria-expanded',on)
}
function controls(){
  audio.onMute=()=>{status('sound',false,'Enable sound','M');updateHint()}
  const metallic=[
    '#fff 2%,#e5e9f1 15%,#6b7481 37%,#cfd4dd 53%,#727986 73%,#272a34',
    '#fff3da,#ff8440 22%,#e8480c 53%,#ff712d 64%,#87320e',
    '#fff9c9,#ffd774 21%,#d38b23 44%,#ffdb77 61%,#985620',
    '#e3f6ff,#568fff 17%,#0b47e0 41%,#4485ff 61%,#0b2685',
    '#fff,#77fff1 15%,#7d7dff 29%,#eb75e8 52%,#ffb574 67%,#5656cf 80%'
  ]
  finishes.forEach((finish,i)=>{
    const b=document.createElement('button'),ball=document.createElement('i')
    b.setAttribute('aria-label',finish.name)
    b.setAttribute('aria-pressed',tone===i)
    ball.style.background='radial-gradient(circle at 34% 24%,'+metallic[i]+')'
    b.append(ball)
    b.onclick=()=>{
      tone=i
      setMode('chain')
      for(const item of byId('swatches').children)item.setAttribute('aria-pressed',item===b)
      if(world.pending){
        remember()
        for(const p of world.pending.nodes)p.tone=i
        dirty=true
      }else say(finish.name+' selected. '+(narrow.matches?'Tap':'Click')+' to hang a chain',1300)
    }
    byId('swatches').append(b)
  })
  for(const b of tools)b.onclick=()=>setMode(b.dataset.tool)
  byId('undo').onclick=undo
  byId('clear').onclick=clear
  byId('ghost').onclick=()=>haunt(!ghost.enabled)
  byId('pause').onclick=()=>togglePause(!paused)
  byId('settings').onclick=()=>panel(byId('panel').hidden)
  byId('close').onclick=()=>panel(false)
  byId('sound').onclick=async()=>{
    const wanted=!audio.enabled,on=await audio.enable(wanted)
    status('sound',on,on?'Mute sound':'Enable sound','M')
    if(wanted&&!on)say('Audio is unavailable in this browser')
    if(on)audio.note(4,.7,0,tone)
    updateHint()
  }
  if(!document.fullscreenEnabled)byId('full').hidden=true
  byId('full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{say('Fullscreen is unavailable in this view')}
  }
  document.addEventListener('fullscreenchange',()=>status('full',!!document.fullscreenElement,document.fullscreenElement?'Exit fullscreen':'Fullscreen','F'))
  byId('parallax').checked=!quiet.matches
  for(const id of ['gravity','length','strain','time']){
    const input=byId(id),output=document.querySelector('output[for="'+id+'"]')
    input.oninput=()=>{
      const v=Number(input.value)
      output.value=id==='gravity'?v.toFixed(1)+' g':id==='time'?v/100+'×':v+'%'
      if(id==='gravity')world.gravity=v
      if(id==='length')world.length=v/100
      if(id==='strain')world.strength=v/100
      if(id==='time')speed=v/100
    }
    input.oninput()
  }
  byId('show').onclick=()=>document.body.classList.remove('immersive')
  byId('hide').onclick=()=>{panel(false);document.body.classList.add('immersive')}
  byId('reset').onclick=()=>{
    remember();cancel();world.clear();fx.clear();motors.clear();wires.clear();haunt(false);bow.clear();signals.hits.length=0
    for(const input of byId('panel').querySelectorAll('[type=range]')){
      input.value=input.defaultValue;input.oninput()
    }
    byId('parallax').checked=!quiet.matches
    seed();setMode('bow');togglePause(false);panel(false)
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('button')&& !e.target.closest('#sound'))audio.event('ui',.57)
    if(!e.target.closest('#panel,#settings'))panel(false)
  })
  document.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase()
    if(k==='escape'){
      if(document.body.classList.contains('immersive')){document.body.classList.remove('immersive');return}
      panel(false);cancel();world.pending=null;setMode('chain')
    }else if(k.startsWith('arrow')&&!e.target.matches('input')){
      e.preventDefault();held.add(k)
      if(!paused)say('Tilt gravity with the arrow keys',900)
    }else if((e.ctrlKey||e.metaKey)&&k==='z'){
      e.preventDefault();undo()
    }else if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat){
      if(e.target.matches('input,button')&&k===' ')return
      if(k===' '){
        e.preventDefault();togglePause(!paused)
      }else if(k==='h')byId('ghost').click()
      else if(k==='r')byId('reset').click()
      else if(k==='i'){panel(false);document.body.classList.toggle('immersive')}
      else if('asdgjkl;'.includes(k)&&k.length===1&&!paused){
        const j='asdgjkl;'.indexOf(k)
        const strands=world.chains.filter(c=>!c.debris)
        const c=strands[j%strands.length]
        if(c){
          const i=Math.round((.21+.084*j)*(c.nodes.length-1))
          const p=c.nodes[i];push(p,0,-11,-16);p.heat=1;bow.hit(c,i,.85,j+3)
        }
      }
      else if('12345678'.includes(k))tools[Number(k)-1]?.click()
      else if(k==='c')clear()
      else if(k==='m')byId('sound').click()
      else if(k==='f')byId('full').click()
    }
  })
}

document.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
function updateCursor(e){
  const rect=surface.getBoundingClientRect()
  cursor.x=e.clientX-rect.left;cursor.y=e.clientY-rect.top
  cursor.inside=cursor.x>=0&&cursor.y>=0&&cursor.x<=rig.width&&cursor.y<=rig.height
  cursor.touch=e.pointerType==='touch'
}
function pick(x=cursor.x,y=cursor.y){
  let best=null,score=Infinity
  for(const c of world.chains){
    if(c.debris)continue
    for(let i=0;i<c.nodes.length;i++){
      const end=i===c.nodes.length-1,p=c.nodes[i],pin=i===0||end&&c.closed
      if(mode==='weld'&&c.closed)continue
      const screen=pin?project(rig,{...((end&&c.attach)||p),z:0}):project(rig,p)
      const d=Math.hypot(x-screen.x,y-screen.y)
      const radius=mode==='weld'?Math.max(screen.k*1.24,end?56:35):Math.max(screen.k*(pin?.76:mode==='cut'?.83:.67),cursor.touch?22:14)
      const value=d/radius-(pin&&mode==='chain'?.43:0)+p.z*.003
      if(d<=radius&&value<score){
        best={c,i,end,p,pin,screen}
        score=value
      }
    }
  }
  return best
}
function cutHere(hit){
  if(!hit||gesture.cut||hit.c.nodes.length<3)return
  remember()
  if(world.cut(hit.c,hit.i))gesture.cut=true
}
function pointerDown(e){
  if(!view||gesture||e.button!==0||!e.isPrimary)return
  if(!byId('panel').hidden){panel(false);return}
  e.preventDefault()
  surface.focus({preventScroll:true})
  if(paused)togglePause(false)
  if(releaseAt)release()
  surface.setPointerCapture(e.pointerId)
  updateCursor(e)
  const {x,y}=cursor,wx=x/rig.unit,wy=y/rig.unit
  noticeUntil=0
  gesture={id:e.pointerId,x,y,lastX:x,lastY:y,cut:false,moved:false,stroke:new Stroke(wx,wy,e.timeStamp)}
  const hit=pick()
  if(mode==='bow')bow.sweep(gesture,x,y,{x:0,y:0},rig.unit,world.time,pick,true)
  else if(mode==='flux'){
    flux.start(wx,wy);buzz(8)
  }else if(mode==='wire'){
    gesture.before=snapshot()
    wires.start(wx,wy)
  }else if(mode==='loop'){
    const pin=nearestPin(wx,wy)
    if(pin){
      gesture.before=snapshot()
      gesture.hadTrack=motors.tracks.has(pin)
      motors.start(world,pin,wx,wy)
      emit('pin',pin,.56)
    }
  }else if(mode==='cut')cutHere(hit)
  else if(mode==='pulse'){
    if(hit)world.pulse(hit.c,hit.i)
    else{
      for(const c of world.chains){
        if(c.debris)continue
        let index=0,min=Infinity
        c.nodes.forEach((p,i)=>{
          const a=project(rig,p),d=(x-a.x)**2+(y-a.y)**2
          if(d<min){min=d;index=i}
        })
        world.pulse(c,index,.94)
      }
      if(!world.chains.length)say('Hang a chain first')
    }
  }else if(mode==='weld'){
    if(!hit)say(weldStart?'Choose another strand to join':'Select either loose strand',1100)
    else if(weldStart===hit.c)weldStart=null
    else if(!weldStart){weldStart=hit.c;emit('pin',hit.c.nodes.at(-1),.51)}
    else{
      remember()
      world.weld(weldStart,hit.c)
      weldStart=null
      say('Weld complete. Drag either pin to pull.',1800)
      if(world.chains.filter(free).length<2){mode='chain';for(const b of tools)b.setAttribute('aria-pressed',b.dataset.tool===mode)}
    }
  }else if(world.pending&&(!hit?.pin||hit.c!==world.pending)){
    remember()
    world.attach(world.pending,wx,wy)
    say('Drag a pin to pull. Drag a link to pluck.',3200)
  }else if(hit){
    const s=hit.screen
    gesture.hit=hit
    gesture.dx=s.x-x;gesture.dy=s.y-y;gesture.z=hit.p.z
    gesture.before=snapshot()
    if(hit.pin&&motors.tracks.has(hit.p)){motors.stop(hit.p);gesture.stopped=true}
    world.beginDrag(hit.c,hit.i)
  }else if(world.chains.length>=24||world.count>460)say('Chamber full. Undo or clear to make room.')
  else{
    remember()
    world.drop(wx,wy,tone)
  }
  dirty=true
  updateHint()
}
function pointerMove(e){
  if(gesture&&gesture.id!==e.pointerId)return
  updateCursor(e)
  if(!gesture)return
  const g=gesture,{x,y}=cursor
  const distance=Math.hypot(x-g.x,y-g.y)
  if(distance>4&&!g.moved){
    g.moved=true
    if(g.hit){
      remember(g.before)
    }
  }
  const wx=x/rig.unit,wy=y/rig.unit
  if(g.lastX!==x||g.lastY!==y)g.stroke.add(wx,wy,e.timeStamp)
  if(mode==='bow')bow.sweep(g,x,y,g.stroke.velocity(e.timeStamp),rig.unit,world.time,pick)
  if(mode==='flux')flux.move(wx,wy)
  if(mode==='loop')motors.move(world,wx,wy)
  if(mode==='wire')wires.move(clamp(wx,0,world.w),clamp(wy,0,world.h))
  if(mode==='cut'&&!g.cut){
    const steps=Math.ceil(Math.hypot(x-g.lastX,y-g.lastY)/7)
    for(let i=1;i<=steps&&!g.cut;i++)cutHere(pick(g.lastX+(x-g.lastX)*i/steps,g.lastY+(y-g.lastY)*i/steps))
  }
  g.lastX=x;g.lastY=y
  if(g.moved&&world.drag){
    const z=g.hit.pin?0:Math.max(.34,g.z-Math.min(g.z*.6,distance/rig.unit*.52))
    const target=unproject(rig,x+g.dx,y+g.dy,z)
    world.dragTo(target.x,target.y,z)
  }
}
function pointerUp(e){
  if(gesture?.id!==e.pointerId)return
  pointerMove(e)
  const g=gesture,d=world.drag
  if(mode==='flux'){
    const power=flux.power
    flux.release();buzz(14)
    audio.event('release',power,flux.x/world.w*2-1,tone)
  }
  if(mode==='loop'&&motors.recording){
    const ok=motors.finish(world)
    if(ok||g.hadTrack)remember(g.before)
    say(ok?'Pin looping. Tap it in Loop to stop.':g.hadTrack?'Pin stopped':'Drag a pin to start a loop',1600)
  }
  if(mode==='wire'){
    const result=wires.finish(world,rig)
    if(result)remember(g.before)
    say(result==='removed'?'Wire removed':result?'Wire armed. Sweep a chain through it.':'Drag to draw a wire',1600)
  }
  if(d){
    if(g.moved){
      // A quick flick often ends between two physics frames. Let the pin
      // catch up before releasing or the final pull will disappear.
      throwSpeed=g.stroke.velocity(e.timeStamp)
      releaseAt=world.tick+Math.min(30,Math.ceil(dist(d,d.p)/.64)+5)
    }else{
      if(g.stopped)remember(g.before)
      world.release(true)
      if(!g.hit.pin&&g.hit.end&&free(g.hit.c)){
        world.pending=g.hit.c
        emit('pin',d.p,.58)
      }else{
        const p=g.hit.pin?g.hit.c.nodes[g.hit.i===0?1:g.hit.i-1]:d.p
        push(p,3,-15,-17);emit('pluck',p,.74)
      }
    }
  }
  gesture=null
  if(surface.hasPointerCapture(e.pointerId))surface.releasePointerCapture(e.pointerId)
  if(cursor.touch)cursor.inside=false
  updateHint()
}
function gestures(){
  surface.addEventListener('pointerdown',pointerDown)
  surface.addEventListener('pointermove',e=>{
    const samples=gesture&&(mode==='bow'||mode==='loop')&&e.getCoalescedEvents?.()
    if(samples?.length)for(const v of samples)pointerMove(v)
    else pointerMove(e)
  })
  surface.addEventListener('pointerup',pointerUp)
  surface.addEventListener('pointerleave',()=>cursor.inside=false)
  surface.addEventListener('pointercancel',cancel)
  surface.addEventListener('lostpointercapture',e=>{if(gesture?.id===e.pointerId)cancel()})
  surface.addEventListener('contextmenu',e=>e.preventDefault())
  window.addEventListener('blur',()=>{cancel();held.clear();cursor.inside=false})
  document.addEventListener('visibilitychange',()=>{if(document.hidden){held.clear();cancel()}past=0;acc=0})
}
function paint(dt){
  ctx.clearRect(0,0,rig.width,rig.height)
  const d=world.drag,hover=!cursor.touch&&!gesture&&cursor.inside?pick():null
  hoverTip=!!(hover&&hover.end&&!hover.pin&&mode==='chain')
  for(const c of world.chains)if(c.seam){
    // Keep the weld visible as the two swinging ends approach.
    const joint=c.seam
    const a=project(rig,c.nodes[joint.start]),b=project(rig,c.nodes[joint.start+joint.steps])
    const length=Math.hypot(b.x-a.x,b.y-a.y),segments=Math.max(2,Math.ceil(length/11))
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    ctx.lineCap='round';ctx.lineJoin='round'
    ctx.beginPath();ctx.moveTo(a.x,a.y)
    for(let j=1;j<segments;j++){
      const f=j/segments,z=Math.sin(j*9+Math.floor(world.time*30)*3.5)*Math.sin(Math.PI*f)*3
      ctx.lineTo(a.x+(b.x-a.x)*f+z*.53,a.y+(b.y-a.y)*f+z)
    }
    ctx.lineTo(b.x,b.y)
    ctx.strokeStyle='#ff6b27c4';ctx.lineWidth=3;ctx.shadowColor='#ff632c';ctx.shadowBlur=15;ctx.stroke()
    ctx.strokeStyle='#fff4b3';ctx.lineWidth=1;ctx.stroke()
    circle(ctx,a,4,'#ffe18a',1,true);circle(ctx,b,4,'#ffe18a',1,true)
    ctx.restore()
  }
  surface.dataset.mode=d?'drag':hover?mode==='chain'?'handle':'action':''
  for(const c of world.chains)if(free(c)&&(mode==='weld'||c===world.pending||world.time<showEnds)){
    const end=project(rig,c.nodes.at(-1))
    const active=c===weldStart||mode==='weld'&&hover?.c===c
    halo(ctx,end,world.time,active?1:.7)
    if(active)circle(ctx,end,Math.max(15,end.k*.84),'#ffdeac',1.7)
    if(c===weldStart){
      circle(ctx,end,5,'#ffbe80',1,true)
      if(!cursor.touch&&cursor.inside){
        const target=hover&&hover.c!==c?project(rig,hover.c.nodes.at(-1)):cursor
        ctx.save();ctx.beginPath();ctx.moveTo(end.x,end.y);ctx.lineTo(target.x,target.y)
        ctx.strokeStyle='#ff935eab';ctx.lineWidth=1.35;ctx.setLineDash([5,7]);ctx.stroke();ctx.restore()
      }
    }
  }
  if(!gesture&&!cursor.touch&&cursor.inside){
    if(world.pending&&mode==='chain'&&!hover?.pin){
      circle(ctx,cursor,rig.unit*.57,'#ffa170b0',1.4)
      circle(ctx,cursor,3,'#ff864e',1,true)
    }else if(mode==='loop'){
      const pin=nearestPin(cursor.x/rig.unit,cursor.y/rig.unit)
      if(pin)circle(ctx,{x:pin.x*rig.unit,y:pin.y*rig.unit},rig.unit*.8,'#daff67',1.7)
    }else if(mode==='flux'||mode==='wire'){
      circle(ctx,cursor,mode==='flux'?rig.unit*.76:7,mode==='flux'?'#72edeac7':'#ff88cf',1.25)
    }else if(hover&&mode!=='weld'){
      circle(ctx,hover.screen,Math.max(12,hover.screen.k*(hover.pin?.77:.65)),mode==='cut'?'#ff723d':'#ffffffa6',1.4)
    }
  }
  if(mode==='pulse'&&gesture?.moved){
    const a=gesture,b=cursor,theta=Math.atan2(b.y-a.y,b.x-a.x)
    const v=clamp(Math.hypot(b.x-a.x,b.y-a.y),0,rig.unit*2)
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(theta)
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(v,0);ctx.lineTo(v-6,5);ctx.moveTo(v,0);ctx.lineTo(v-6,-5)
    ctx.lineWidth=2;ctx.strokeStyle='#ff834e';ctx.stroke();ctx.restore()
    circle(ctx,a,Math.max(19,rig.unit*.84),'#ff874f86')
  }
  if(d&&d.c.closed&&gesture?.moved){
    const load=d.c.load,percent=Math.round(load*100)+'%'
    gauge.hidden=false
    gauge.style.left=clamp(cursor.x+23,5,rig.width-100)+'px'
    gauge.style.top=clamp(cursor.y-(cursor.touch?84:54),6,rig.height-46)+'px'
    gauge.style.setProperty('--load',percent)
    gauge.querySelector('span').textContent=percent
    if(load>.38&&world.time>lastTick){buzz(5);lastTick=world.time+.31-load*.23}
    audio.tension(load,2*d.p.x/world.w-1)
  }else gauge.hidden=true
  fx.draw(ctx,rig,dt)
  signals.draw(ctx,rig,world,bow,flux,motors,wires,mode,dt,quiet.matches)
  ghost.draw(ctx,rig.unit,quiet.matches)
  audio.field(flux.held?flux.power:0,flux.spin,flux.x*2/world.w-1)
}
function frame(now){
  let dt=past?clamp((now-past)/1000,0,world.count>200?.09:.17):0
  past=now
  if(paused)dt=0
  const parallax=byId('parallax').checked&&cursor.inside&&!cursor.touch
  // The surface is a virtual level. Swiping steers gravity laterally
  // while retaining its downward component to keep the tips in the well.
  const tilt=mode==='pulse'&&gesture?.moved
  const u=tilt?(cursor.x-gesture.x)/(rig.unit*3):Number(held.has('arrowright'))-Number(held.has('arrowleft'))
  const v=tilt?(cursor.y-gesture.y)/(rig.unit*3):Number(held.has('arrowdown'))-Number(held.has('arrowup'))
  const k=1/Math.max(1,Math.hypot(u,v)),spring=1-Math.exp(-dt*10)
  tiltX+=(k*u-tiltX)*spring;tiltY+=(k*v-tiltY)*spring
  world.gx=tiltX*1.55;world.gy=tiltY*1.55
  const ease=((gesture&&!tilt)||releaseAt||paused||mode==='weld')?0:1-Math.exp(-Math.min(.12,(now-lastView)/1000)*7.2)
  const dx=((parallax?cursor.x/rig.width-.5:0)+(byId('parallax').checked?tiltX*.65:0)-panX)*ease
  const dy=((parallax?cursor.y/rig.height-.5:0)+(byId('parallax').checked?tiltY*.65:0)-panY)*ease
  if(now-lastView>23&&Math.abs(dx)+Math.abs(dy)>.00017){
    lastView=now
    panX+=dx;panY+=dy
    rig.ex=rig.w*(.5+panX*.145);rig.ey=rig.h*(.766+panY*.17)
    paintRoom(room,rig,world.deep)
    dirty=true
  }
  const elapsed=dt*speed*(mode==='weld'?.55:1)
  acc+=elapsed
  while(acc>=STEP){
    motors.step(world,STEP)
    flux.step(world,STEP,rig)
    if(ghost.enabled){ghost.step(world,STEP,rig);if(!ghost.enabled)haunt(false)}
    bow.step(STEP,world.time)
    world.step();acc-=STEP
    wires.step(world,STEP,rig)
    if(releaseAt&&(!world.drag||world.tick>=releaseAt||dist(world.drag,world.drag.p)<.025)){
      release()
    }
    if(world.chains.length)dirty=true
  }
  if(dirty){
    shadows(shade,rig,world)
    view.draw(world,rig);dirty=false
  }
  paint(elapsed)
  updateHint()
  requestAnimationFrame(frame)
}
async function start(){
  resize();seed()
  controls();setMode('bow')
  new ResizeObserver(resize).observe(well)
  view=await studio(byId('metal'))
  document.body.dataset.renderer=view.mode
  resize();gestures();frame(performance.now())
  byId('loading').classList.add('ready')
  setTimeout(()=>byId('loading').hidden=true,420)
}
start().catch(err=>{
  console.error(err)
  byId('loading').querySelector('span').textContent='Enable hardware acceleration and reload to start Tensile.'
})
