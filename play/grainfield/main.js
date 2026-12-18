import {Haptics} from './feedback.js'
import {Jar} from './jar.js'
import {SandTable,minerals,clamp,randomStream,spectrum,setPigment,CUSTOM,PRISM} from './sim.js'
import {createScene} from './scene.js'
import {Foley} from './foley.js'
const el=id=>document.getElementById(id)
const canvas=el('stage'),tip=el('tip'),tray=new SandTable(),sound=new Foley()
const ores=[],rnd=randomStream(76128)
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
const instructions={
  magnet:'Hold to lift a cluster · Release to drop',
  smooth:'Drag to level the sand',
  wind:'Sweep in any direction to blow sand',
  bloom:'Tap to press a flower into the sand',
  pour:'Drag to pour sand',
  rake:'Drag to comb the sand',
  vortex:'Hold to lift · Release to scatter',
  burst:'Tap to blast a crater',
  orbit:matchMedia('(pointer: coarse)').matches?'Drag to orbit · Pinch to zoom':'Drag to orbit · Scroll to zoom'
}
let view,tool='pour',showTimer,paused=false,soundOn=false,tail=false,empty=false
let zoom=1,yaw=0,tilt=.55,targetZoom=1,targetYaw=0,targetTilt=.55,impact=0
let dirty=true,orbit=false,lastX=0,lastY=0,pinch=0
const pointers=new Map()

// Mottled cross sections for the four material samples.
function texture(size,color){
  const layer=document.createElement('canvas')
  layer.width=layer.height=size
  const ctx=layer.getContext('2d'),image=ctx.createImageData(size,size)
  const d=image.data
  for(let i=0;i<d.length;i+=4){
    const u=(i/4%size)/size-.4,v=Math.floor(i/(4*size))/size-.27
    const shade=.89+.54*rnd()-.69*(u*u+v*v)
    const flash=rnd()**15*.87
    for(let j=0;j<3;j++)d[i+j]=255*(shade*color[j]+flash)
    d[i+3]=255
  }
  ctx.putImageData(image,0,0)
  return 'url('+layer.toDataURL()+')'
}

function hint(text,duration=0){
  clearTimeout(showTimer)
  tip.textContent=text
  tip.classList.remove('hide')
  if(duration>0)showTimer=setTimeout(()=>tip.classList.add('hide'),duration)
}
function pressed(button,yes){button.setAttribute('aria-pressed',String(yes))}
const trayButtons=[...document.querySelectorAll('#tools [data-tool],#extras [data-tool]')]
const jarButtons=[...document.querySelectorAll('#jarTools [data-tool]')]
jarButtons[0].prepend(trayButtons[0].querySelector('svg').cloneNode(true))
const extras=el('extras'),more=el('more'),moreIcon=more.innerHTML
const palette=el('palette'),paletteButton=el('paletteButton')
const glass=new Jar(),touch=new Haptics()
let jar=false,bottle,material=0,activeMenu=null,previousFill=-1,holdAngle=0,anchor=0
let toolTray='pour',toolJar='pour',motion=false,lastMotion=0,motionTicket=0
const jarHints={pour:'Hold to fill · Drag to place the stream',tilt:'Drag sideways to tilt the jar',drain:'Hold to remove sand'}
function closeMenus(){
  for(const [btn,menu] of [[more,extras],[paletteButton,palette]]){
    btn.setAttribute('aria-expanded','false');menu.hidden=true
  }
  document.body.classList.remove('menu-open')
  activeMenu=null
}
function menu(btn,panel){
  const open=activeMenu!==panel
  closeMenus()
  if(open){
    btn.setAttribute('aria-expanded','true')
    panel.hidden=false;activeMenu=panel
    document.body.classList.add('menu-open')
  }
}
more.onclick=()=>menu(more,extras)
paletteButton.onclick=()=>menu(paletteButton,palette)
document.addEventListener('pointerdown',event=>{
  if(activeMenu&&!event.target.closest('#extras,#more,#palette,#paletteButton')){
    closeMenus()
    if(event.target===canvas)event.stopPropagation()
  }
},true)
document.addEventListener('click',e=>{
  if(e.target.closest('button')&&!e.target.closest('#haptics,[data-do]'))touch.pulse('select')
})
function pickTool(next){
  closeMenus()
  if(tray.brush){tray.release();tail=false}
  glass.cancel();pointers.clear()
  tool=next
  canvas.dataset.tool=next
  canvas.classList.remove('moving')
  if(jar){
    toolJar=next
    for(const b of jarButtons)pressed(b,b.dataset.tool===next)
    hint(jarHints[tool])
  }else{
    toolTray=next
    for(const b of trayButtons)pressed(b,b.dataset.tool===next)
    const option=extras.querySelector('button[aria-pressed=true]')
    more.classList.toggle('extraChosen',!!option)
    more.innerHTML=option?option.innerHTML:moreIcon
    more.setAttribute('aria-label',option?option.textContent.trim()+', more tools':'More tools')
    pressed(more,!!option)
    hint(empty&&next!=='orbit'&&next!=='pour'?'Pour some sand first':instructions[tool])
  }
}
function refreshColors(){
  for(const b of ores)pressed(b,Number(b.dataset.ore)===material)
  pressed(el('prism'),material===PRISM)
  el('picker').classList.toggle('selected',material===CUSTOM)
  const recent=el('recent')
  if(material>3){
    recent.hidden=false;recent.dataset.ore=material
    recent.setAttribute('aria-label',minerals[material].name+' selected')
    recent.firstChild.style.backgroundImage=material===PRISM?'conic-gradient(#ff5073,#fbcb56,#84ef96,#49c8fd,#b76af4,#ff5073)':texture(56,minerals[material].color)
    pressed(recent,true)
    el('minerals').children[3].hidden=true
  }else{
    recent.hidden=true
    el('minerals').children[3].hidden=false
  }
}
function choose(index){
  material=tray.material=index
  refreshColors()
  pickTool('pour')
  hint((jar?'Hold to pour ':'Drag to pour ')+minerals[index].name)
}
function swatch(i,parent,name=minerals[i].name){
  const b=document.createElement('button')
  b.dataset.ore=i
  b.setAttribute('aria-label',name)
  const chip=document.createElement('span')
  chip.className='sample'
  chip.style.backgroundImage=texture(56,minerals[i].color)
  b.append(chip)
  b.onclick=()=>choose(Number(b.dataset.ore))
  ores.push(b)
  parent.insertBefore(b,parent===el('minerals')?paletteButton:null)
  return b
}
for(let i=0;i<4;i++)swatch(i,el('minerals'))
swatch(4,el('minerals')).id='recent'
for(let i=0;i<PRISM;i++)swatch(i,el('swatches'),minerals[i].name)
el('prism').onclick=()=>choose(PRISM)
const picker=el('custom')
function customColor(){
  setPigment(CUSTOM,picker.value.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16)/255))
  material=tray.material=CUSTOM
  refreshColors()
}
picker.oninput=customColor
picker.onchange=()=>{customColor();choose(CUSTOM)}
for(const b of [...trayButtons,...jarButtons])b.onclick=()=>pickTool(b.dataset.tool)
choose(0)
hint(instructions.pour)

const hapticsButton=el('haptics')
hapticsButton.hidden=!touch.supported
pressed(hapticsButton,touch.enabled)
hapticsButton.onclick=()=>{
  pressed(hapticsButton,touch.toggle())
  hint(touch.enabled?'Haptics on':'Haptics off',1500)
}
function mode(toJar){
  if(toJar===jar)return
  impact=0
  if(!toJar)disableMotion()
  jar=toJar;dirty=true;acc=0
  pressed(el('jar'),jar);pressed(el('tray'),!jar)
  el('tools').hidden=jar
  el('jarTools').hidden=el('jarStatus').hidden=!jar
  el('clear').title=jar?'Empty the jar (C)':'Empty the tray (C)'
  canvas.setAttribute('aria-label',jar?'Glass sand jar. Hold to fill. Use Tilt, Shake or Flip to mix the layers.':'Sand table. Drag to use a tool. Shift and drag to orbit. Use the wheel to zoom.')
  if(view&&jar&&!bottle)bottle=view.jar(glass)
  pickTool(jar?toolJar:toolTray)
}
el('tray').onclick=()=>mode(false)
el('jar').onclick=()=>mode(true)
function impulse(action){
  if(!jar)return
  if(paused)setPause(false)
  if(action==='shake')glass.shake()
  else glass.flip()
  impact=1;dirty=true
  touch.pulse(action);sound.hit(0,action==='shake'?.59:.29)
  const b=document.querySelector('[data-do="'+action+'"]')
  b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit')
  tip.classList.add('hide')
}
document.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>impulse(b.dataset.do))

// Motion input starts only from the opt-in button in Jar. Never leave a
// listener running after the vessel changes or the page becomes hidden.
const sensor=el('motion')
sensor.hidden=!('DeviceMotionEvent' in window&&navigator.maxTouchPoints>0)
function sense(e){
  if(!jar||!motion||paused||pointers.size)return
  const a=e.acceleration
  if(a?.x!=null||e.accelerationIncludingGravity?.x!=null)sensor.ready=true
  if(a&&Math.hypot(a.x,a.y,a.z)>14&&performance.now()-lastMotion>1150){
    lastMotion=performance.now()
    impulse('shake')
  }
  const g=e.accelerationIncludingGravity
  if(g&&Number.isFinite(g.x)&&Number.isFinite(g.y)&&Math.hypot(g.x,g.y)>2.8){
    const rot=(screen.orientation?.angle||0)*Math.PI/180
    const lateral=g.x*Math.cos(rot)-g.y*Math.sin(rot)
    const sign=/iPhone|iPad|Macintosh/.test(navigator.userAgent)?1:-1
    const baseline=Math.round(glass.target/Math.PI)*Math.PI
    glass.target=baseline+clamp(sign*lateral*.124,-1.23,1.23)
  }
}
function disableMotion(){
  motionTicket++;motion=false;sensor.ready=false
  clearTimeout(sensor.timer)
  window.removeEventListener('devicemotion',sense)
  pressed(sensor,false)
  sensor.textContent='Motion'
}
sensor.onclick=async()=>{
  if(motion){disableMotion();hint('Motion off',1500);return}
  try{
    const ticket=++motionTicket
    if(typeof DeviceMotionEvent.requestPermission==='function'&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error()
    if(!jar||ticket!==motionTicket)return
    window.addEventListener('devicemotion',sense)
    motion=true;pressed(sensor,true)
    sensor.textContent='Motion on'
    sensor.timer=setTimeout(()=>{
      if(!motion||sensor.ready)return
      disableMotion();hint('Use Tilt or Shake on this device',3200)
    },2500)
    hint('Tilt or shake your phone',2900)
  }catch{disableMotion();hint('Use Tilt or Shake on this device',3000)}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){disableMotion();touch.stop();previous=0}
})
function setPause(value){
  paused=value
  pressed(el('pause'),value)
  el('pause').title=(value?'Resume':'Pause')+' (Space)'
  el('pause').setAttribute('aria-label',value?'Resume':'Pause')
  if(value){
    touch.stop()
    hint('Paused · Press play to resume')
    sound.update(0,'idle',0,0)
  }else hint(jar?jarHints[tool]:instructions[tool],2600)
  dirty=true
}
el('pause').onclick=()=>setPause(!paused)
el('audio').onclick=async()=>{
  soundOn=!soundOn
  const ok=await sound.enable(soundOn)
  if(!ok&&soundOn){soundOn=false;hint('Audio unavailable',2400)}
  pressed(el('audio'),soundOn)
  el('audio').title=(soundOn?'Mute':'Sound on')+' (M)'
  el('audio').setAttribute('aria-label',soundOn?'Mute':'Enable sound')
}
if(!document.fullscreenEnabled)el('fullscreen').hidden=true
el('fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{hint('Fullscreen unavailable',2500)}
}
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement
  pressed(el('fullscreen'),active)
  el('fullscreen').title=(active?'Exit fullscreen':'Fullscreen')+' (F)'
  el('fullscreen').setAttribute('aria-label',active?'Exit fullscreen':'Fullscreen')
})
function initialTilt(){
  if(innerWidth<innerHeight*.8)return .82
  return innerHeight<=520?.43:.46
}
function home(){
  targetYaw=Math.round(yaw/(2*Math.PI))*2*Math.PI
  targetTilt=initialTilt()
  targetZoom=1
  dirty=true
}
function reset(clear){
  touch.stop()
  if(jar){
    glass.reset(clear)
    if(!clear)choose(0)
    else pickTool('pour')
    setPause(false);hint(jarHints.pour)
    return
  }
  empty=clear
  tray.reset(clear)
  impact=0;tail=false
  if(!clear){choose(0);home()}else pickTool('pour')
  setPause(false)
  hint(instructions.pour)
}
el('reset').onclick=()=>reset(false)
el('clear').onclick=()=>reset(true)
window.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.altKey||event.metaKey||event.repeat)return
  const k=event.key.toLowerCase()
  if(k===' '&&event.target.closest('button')&&event.target.matches(':focus-visible'))return
  if(k==='escape'){closeMenus();return}
  if(k==='j'||k==='t')mode(k==='j')
  else if(/^[1-9]$/.test(k)){
    const n=Number(k)-1
    if(jar&&n>=3){if(n===3||n===4)impulse(n===3?'shake':'flip')}
    else pickTool((jar?jarButtons:trayButtons)[n].dataset.tool)
  }
  else if(k==='0')home()
  else if(k==='-'||k==='='||k==='+'){targetZoom=clamp(targetZoom*(k==='-'?.91:1.1),.74,1.76);dirty=true}
  else{
    const name=({' ':'pause',r:'reset',c:'clear',m:'audio',f:'fullscreen'})[k]
    if(!name)return
    event.preventDefault()
    el(name).click()
  }
})

const separation=()=>{
  const [a,b]=pointers.values()
  return Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))
}
let lastBurst
function pop(p){
  sound.hit(p.x,1);touch.pulse('burst')
  impact=reduceMotion?0:1
  lastBurst=p
}
canvas.addEventListener('contextmenu',e=>e.preventDefault())
canvas.addEventListener('pointerdown',e=>{
  if(!view||pointers.size>1||jar&&pointers.size)return
  if(e.button===0&&!e.shiftKey&&!reduceMotion&&tool!=='orbit'&&tool!=='tilt'){
    const wave=document.createElement('i')
    wave.className='pulse'
    wave.style.left=e.clientX+'px';wave.style.top=e.clientY+'px'
    canvas.parentElement.appendChild(wave)
    wave.onanimationend=()=>wave.remove()
  }
  const x=e.clientX,y=e.clientY
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,{x,y})
  lastX=x;lastY=y;tail=false
  if(tray.brush)tray.release()
  if(jar){
    if(paused)setPause(false)
    tip.classList.add('hide')
    if(tool==='tilt'||e.button!==0||e.shiftKey){
      orbit=true;holdAngle=glass.target;anchor=x
      canvas.classList.add('moving')
      touch.pulse('select')
    }else{
      orbit=false;glass.begin(tool,bottle.hit(x,y))
      touch.pulse(tool==='drain'?'smooth':'pour')
    }
    return
  }
  if(pointers.size===2){pinch=separation();orbit=true;return}
  const p=view.hit(x,y)
  orbit=tool==='orbit'||e.shiftKey||e.button!==0||!p
  if(orbit){
    tip.classList.add('hide')
    canvas.classList.add('moving')
  }else{
    if(empty&&tool!=='pour'){hint('Pour some sand first');return}
    empty=false
    if(paused)setPause(false)
    tip.classList.add('hide')
    tray.begin(tool,p.x,p.z)
    touch.pulse(tool==='bloom'?'rake':tool)
    if(tool==='wind'){
      tray.brush.dirX=Math.cos(yaw);tray.brush.dirZ=-Math.sin(yaw)
    }
    if(tool==='bloom')sound.hit(p.x,.23)
    if(tool==='burst')pop(p)
  }
  dirty=true
})
canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)||!view)return
  const x=e.clientX,y=e.clientY
  pointers.set(e.pointerId,{x,y})
  if(jar){
    if(orbit){
      const prev=glass.target
      glass.target=holdAngle+(x-anchor)*Math.PI/Math.min(innerWidth*.46,355)
      if(Math.abs(glass.target-prev)>.11)touch.pulse('rake')
    }else glass.cursor=bottle.hit(x,y)
    dirty=true;lastX=x;lastY=y
    return
  }
  if(pointers.size===2){
    const gap=separation()
    targetZoom=clamp(targetZoom*gap/pinch,.74,1.76)
    pinch=gap
  }else if(orbit){
    targetYaw-=(x-lastX)*.008
    targetTilt=clamp(targetTilt+(y-lastY)*.006,.19,1.51)
  }else if(tray.brush){
    const p=view.hit(x,y,true)
    if(p){
      tray.move(p.x,p.z)
      if(tool==='burst'&&Math.hypot(p.x-lastBurst.x,p.z-lastBurst.z)>.31){
        tray.blast(p.x,p.z)
        pop(p)
      }
    }
  }
  lastX=x;lastY=y;dirty=true
})
function endPointer(e){
  if(!pointers.delete(e.pointerId))return
  if(pointers.size===1){
    const [p]=pointers.values()
    lastX=p.x;lastY=p.y;return
  }
  canvas.classList.remove('moving')
  if(jar){glass.end();return}
  const b=tray.brush
  if(!b)return
  if(['vortex','pour','magnet','wind'].includes(b.tool))tail=true
  else tray.release()
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,endPointer)
window.addEventListener('blur',()=>{
  pointers.clear();glass.cancel();touch.stop();tray.release();tail=false;canvas.classList.remove('moving')
})
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  if(jar)return
  targetZoom=clamp(targetZoom*Math.exp(-clamp(e.deltaY,-140,140)*.0013),.74,1.76)
  dirty=true
},{passive:false})
let previous=0,acc=0,lastTilt=initialTilt()
tilt=targetTilt=lastTilt
function resize(){
  if(!view)return
  const w=innerWidth,h=innerHeight
  if(targetTilt===lastTilt)targetTilt=initialTilt()
  lastTilt=initialTilt()
  view.resize(w,h,Math.min(devicePixelRatio,2.35,Math.sqrt(2800000/(w*h))))
  dirty=true
}
let frameId
function frame(now){
  const dt=previous?clamp((now-previous)*.001,0,.133):0
  previous=now
  if(material===PRISM)spectrum(jar?glass.clock:tray.clock)
  if(jar){
    if(!bottle)bottle=view.jar(glass)
    if(!paused){
      const lift=glass.shifting
      glass.advance(dt,material)
      if(glass.held){
        const done=glass.held==='pour'?glass.count===glass.capacity:glass.count===0
        if(done){
          hint(glass.count?'Jar full · Tilt, flip or drain':'Jar empty · Choose a color',3000)
          glass.cancel();touch.pulse('hit')
        }else touch.pulse(glass.held==='pour'?'pour':'smooth')
      }else if(glass.kick>.25)touch.pulse('shake')
      if(lift>.56&&glass.shifting<.5){sound.hit(0,.26);touch.pulse('hit')}
      if(soundOn){
        const flow=glass.held?'pour':glass.kick>0?'shake':'flip'
        const amount=glass.held?.92:Math.min(1,glass.shifting+.62*glass.kick)
        sound.update(dt,flow,glass.held?glass.cursor:glass.jolt,amount)
      }
    }
    if(!paused||dirty){
      bottle.draw(innerWidth,innerHeight,reduceMotion)
      if(previousFill!==glass.percent){
        previousFill=glass.percent
        el('percentage').textContent=previousFill+'% full'
        el('level').value=previousFill
      }
      dirty=false
    }
    frameId=requestAnimationFrame(frame);return
  }
  if(!paused){
    acc+=dt
    while(acc>=1/90){
      tray.advance(1/90);acc-=1/90
      if(tail&&tray.brush&&tray.brush.age>=(tray.brush.tool==='pour'?.16:.235)){
        tail=false;tray.release()
      }
    }
    impact*=Math.exp(-dt*10.6)
    const b=tray.brush
    if(b&&b.tool!=='burst'&&b.tool!=='bloom'&&(b.tool!=='rake'||b.speed>.1))touch.pulse(b.tool)
    if(soundOn){
      const type=b?.tool==='bloom'?'idle':b?.tool||(tray.idle?'pour':tray.count?'pour':'idle')
      const a=b?(type==='rake'?Math.min(1,b.speed*1.6):type==='burst'?impact:1):tray.idle?.43:Math.min(.48,tray.count/6800)
      const src=b||tray.source
      sound.update(dt,type,src.x*Math.cos(yaw)-src.z*Math.sin(yaw),a)
    }
  }
  const ease=1-Math.exp(-dt*15.8)
  const moving=Math.abs(zoom-targetZoom)+Math.abs(yaw-targetYaw)+Math.abs(tilt-targetTilt)>.00008
  yaw+=(targetYaw-yaw)*ease
  tilt+=(targetTilt-tilt)*ease
  zoom+=(targetZoom-zoom)*ease
  if(!paused||dirty||moving){
    view.pose(yaw,tilt,zoom,paused?0:.045*impact*Math.sin(now*.089))
    view.draw()
    dirty=false
  }
  frameId=requestAnimationFrame(frame)
}
function unavailable(){
  cancelAnimationFrame(frameId)
  canvas.classList.remove('ready')
  el('load').textContent='The renderer stopped. Reload Grainfield to restart.' 
}
try{
  view=await createScene(canvas,tray,unavailable)
  document.body.dataset.renderer=view.mode
  window.addEventListener('resize',resize)
  resize()
  if(reduceMotion)setPause(true)
  frame(performance.now())
  canvas.classList.add('ready')
}catch(error){console.error(error);unavailable()}
