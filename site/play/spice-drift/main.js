import {layout,Spindrift} from './field.js'
import {Sand} from './sand.js'
import {Nomad} from './nomad.js'
import {createSimple} from './simple.js'
import {Ambience} from './sound.js'
const get=id=>document.getElementById(id)
const body=document.body,surface=get('surface'),graphics=get('graphics'),world=get('world')
const pause=get('pause'),full=get('full'),audio=get('audio')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const terrain=new Sand()
terrain.restore()
const state={terrain,time:0,flow:0,gust:0,brush:0,px:0,py:.64,dx:0,dy:0,zoom:1}
let holding=false,paused=reduce.matches,px=0,py=0,last=0,request,frame,images,backend,ratio
let soundOn=false,elapsed=0,frames=0,pulseUntil=0,showerUntil=0
let pointer=null,mode='sculpt',gesture='',hintTimer=0
const ambience=new Ambience()
const particles=new Spindrift(innerWidth<700?8500:14800)
const nomad=new Nomad()
const simple=createSimple(surface,particles,nomad)
backend=simple
const cache={}
const capture=get('capture')
let statusTimer=0
// Read back a fresh, high-resolution frame before the browser presents it.
// The interface lives outside the canvas, so exports contain only the art.
async function photograph(){
  if(!frame||capture.disabled)return
  capture.disabled=true
  try{
    const output=backend===simple?surface:graphics
    const target=Math.min(2560/Math.max(frame.w,frame.h),4.5)
    let blob
    try{
      backend.resize(frame,images,target)
      paint()
      blob=new Promise(resolve=>output.toBlob(resolve,'image/png'))
    }finally{
      backend.resize(frame,images,ratio)
      paint()
    }
    const image=await blob
    if(!image)throw Error('Empty frame')
    const url=URL.createObjectURL(image),link=document.createElement('a')
    link.href=url
    link.download='Spice-Drift.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
    hint('Landscape captured',1700)
  }catch{
    showMessage('Image export unavailable in this view.')
  }finally{
    capture.disabled=false
  }
}
capture.onclick=photograph
function load(name){
  const image=new Image()
  image.src='./field/'+name+'.webp'
  return image.decode().then(()=>image)
}
function showMessage(text) {
  get('status').textContent=text
  clearTimeout(statusTimer)
  statusTimer=setTimeout(()=>{get('status').textContent=''},3200)
}
let resizeId=0
async function fit(){
  const id=++resizeId
  const f=layout(innerWidth,innerHeight)
  const key=f.tall?'sky-tall':'sky'
  cache[key]??=load(key)
  cache.layers??=Promise.all(['far','ridge','near'].map(load))
  const [sky,layers]=await Promise.all([cache[key],cache.layers])
  if(id!==resizeId)return
  frame=f
  images={sky,layers,terrain}
  ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3600000/(f.w*f.h)))
  backend.resize(frame,images,ratio)
  paint()
}
function paint(){
  if(!frame)return
  particles.update(state,frame)
  nomad.draw(state.flow,state.gust)
  backend.draw(state)
  const speed=Math.round(14+2*Math.sin(.78*state.time)+1.6*Math.sin(1.74*state.time)+state.gust*(58+6*Math.sin(2.31*state.time)))
  const label=get('wind').querySelector('b')
  if(label.textContent!==String(speed)){
    label.textContent=speed
    get('wind').setAttribute('aria-label',speed+' kilometers per hour')
  }
}
function tick(now){
  request=0
  if(document.hidden||paused)return
  const dt=last?Math.min(.115,(now-last)*.001):0
  last=now
  const s=state
  s.time+=dt
  const blowing=gesture==='wind'||s.time<pulseUntil
  const shaping=gesture==='sculpt'||s.time<showerUntil
  if(gesture==='wind')terrain.blow(dt,s.px-frame.offset)
  terrain.tick(dt)
  s.gust+=((blowing?1:0)-s.gust)*(1-Math.exp(-dt*(blowing?2.8:1.13)))
  s.brush+=((shaping?1:0)-s.brush)*(1-Math.exp(-dt*(shaping?13:3.8)))
  s.flow+=dt*(.84+.13*Math.sin(s.time*.76)+s.gust*3.72)
  if(!shaping){
    s.zoom+=(1+.014*(1-Math.cos(s.time*.134))+.053*s.gust-s.zoom)*(1-Math.exp(-dt*4))
    s.dx+=(px*.025+.007*Math.sin(s.time*.19)-s.dx)*(1-Math.exp(-dt*2.6))
    s.dy+=(-py*.012+.004*Math.sin(s.time*.265)-s.dy)*(1-Math.exp(-dt*2.6))
  }
  ambience.setGust(Math.min(1,s.gust+s.brush*.25))
  paint()
  if(frame&&dt>0){
    frames++
    elapsed+=dt
    if(frames>=50){
      if(elapsed>1.58 && ratio>.84){
        ratio=Math.max(.82,ratio*.84)
        backend.resize(frame,images,ratio)
      }
      frames=0;elapsed=0
    }
  }
  request=requestAnimationFrame(tick)
}
function resume(){
  last=0
  if(!paused&&!request&&!document.hidden)request=requestAnimationFrame(tick)
}
function setPause(value){
  paused=value
  body.classList.toggle('is-paused',paused)
  pause.setAttribute('aria-label',paused?'Play animation':'Pause animation')
  pause.title=paused?'Play (P)':'Pause (P)'
  if(paused){
    pulseUntil=showerUntil=0
    cancelAnimationFrame(request)
    request=0
    end()
    if(terrain.moving){terrain.tick(0,true);paint()}
  }else resume()
}
function hint(message,ms=4300){
  clearTimeout(hintTimer)
  const label=get('hint')
  label.textContent=message
  label.classList.remove('faded')
  hintTimer=setTimeout(()=>label.classList.add('faded'),ms)
}
const line=()=>mode==='sculpt'?'Drag up or down to shape the dunes':'Hold and drag to sweep the sand'
function buttons(){
  get('undo').disabled=!terrain.undoStack.length
  get('reset').disabled=!terrain.edited
  for(const key of ['sculpt','air'])get(key).setAttribute('aria-pressed',String(key===mode))
  body.classList.toggle('mode-wind',mode==='air')
}
function refresh(){
  buttons()
  if(paused||reduce.matches){
    terrain.tick(0,true)
    paint()
  }
}
function setMode(key){
  end()
  mode=key
  body.classList.remove('on-sand')
  buttons()
  hint(line())
}
function action(key){
  end()
  if(key==='shuffle'){
    terrain.generate(Math.floor(Math.random()*0x100000000))
    if(!paused)pulseUntil=state.time+.3
    hint('A new landscape',1550)
  }else if(key==='reset'){
    terrain.reset()
    hint('Original dunes restored',1550)
  }else if(key==='undo'||key==='redo'){
    if(!(key==='undo'?terrain.undoStack:terrain.redoStack).length)return
    terrain.swap(key==='undo')
    hint(key==='undo'?'Last change undone':'Change restored',1300)
  }
  refresh()
}
for(const key of ['sculpt','air'])get(key).onclick=()=>setMode(key)
for(const key of ['shuffle','undo','reset'])get(key).onclick=()=>action(key)
buttons()
function point(x,y){
  const unit=frame.unit*state.zoom
  return [(x-frame.w*.5)/(unit*frame.stretch),.5+(y-frame.h*.5)/unit]
}
function cursor(x,y){
  px=2*x/frame.w-1
  py=2*y/frame.h-1
  get('brush').style.transform='translate3d('+x+'px,'+y+'px,0)'
}
function start(e){
  if(!frame||holding||(e&&(e.button!==0||!e.isPrimary)))return
  let pos
  if(e){
    pointer=e.pointerId
    world.setPointerCapture(pointer)
    cursor(e.clientX,e.clientY)
    pos=point(e.clientX,e.clientY)
  }else pos=[0,.65]
  const [x,y]=pos, wx=x-frame.offset
  const hit=mode==='sculpt'&&e?terrain.pick(wx,y,state.dx,state.dy):null
  gesture=hit?'sculpt':'wind'
  if(!hit&&paused)setPause(false)
  holding=true
  body.classList.toggle('on-sand',!!hit)
  body.classList.toggle('sculpting',!!hit)
  body.classList.add('holding')
  state.px=x
  state.py=y
  particles.resetTrail(state)
  terrain.begin(hit,wx,y,!hit)
  clearTimeout(hintTimer)
  get('hint').classList.add('faded')
  if(hit){
    showerUntil=state.time+.15
    state.gust*=.15
    refresh()
  }else{
    pulseUntil=state.time+.23
    terrain.blow(.12,wx)
  }
}
function move(e){
  if(!frame||!e.isPrimary)return
  if(holding&&e.pointerId!==pointer)return
  const [x,y]=point(e.clientX,e.clientY)
  cursor(e.clientX,e.clientY)
  if(!holding){
    const over=mode==='sculpt'&&terrain.pick(x-frame.offset,y,state.dx,state.dy)
    body.classList.toggle('on-sand',!!over)
    return
  }
  state.px=x
  state.py=y
  if(gesture==='sculpt'){
    terrain.drag(x-frame.offset,y)
    if(paused||reduce.matches)refresh()
  }
}
function end(e){
  if(!holding||e?.pointerId!==undefined&&e.pointerId!==pointer)return
  if(e?.type==='pointerup'&&gesture==='sculpt')move(e)
  terrain.finish()
  holding=false
  gesture=''
  pointer=null
  body.classList.remove('holding','sculpting','on-sand')
  refresh()
}
world.addEventListener('pointerdown',start)
world.addEventListener('pointermove',move)
world.addEventListener('pointerleave',()=>{if(!holding)body.classList.remove('on-sand')})
world.addEventListener('lostpointercapture',end)
world.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('pointerup',end)
window.addEventListener('pointercancel',end)
window.addEventListener('blur',()=>end())
pause.onclick=()=>setPause(!paused)
let audioId=0
audio.onclick=async()=>{
  const id=++audioId
  const target=!soundOn
  soundOn=target
  const enabled=await ambience.setEnabled(target)
  if(audioId!==id)return
  if(target&&!enabled)showMessage('Audio unavailable in this browser')
  soundOn=enabled
  audio.setAttribute('aria-pressed',String(enabled))
  audio.querySelector('span').textContent=enabled?'Sound on':'Sound off'
  audio.setAttribute('aria-label',enabled?'Turn sound off':'Turn sound on')
}
let immersive=false,hideTimer
function reveal(){
  body.classList.remove('quiet')
  clearTimeout(hideTimer)
  if(immersive)hideTimer=setTimeout(()=>body.classList.add('quiet'),2200)
}
function cinema(on){
  immersive=on
  body.classList.toggle('cinema',on)
  full.setAttribute('aria-label',on?'Exit cinema view':'Enter cinema view')
  full.title=on?'Exit cinema view (F)':'Cinema view (F)'
  reveal()
  if(on)body.classList.add('quiet')
}
full.onclick=async()=>{
  if(immersive){
    cinema(false)
    if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{})
    return
  }
  cinema(true)
  if(document.fullscreenEnabled) {
    try {await document.documentElement.requestFullscreen()} catch {/* The borderless view stays in the current window. */}
  }
}
document.addEventListener('fullscreenchange',()=>cinema(Boolean(document.fullscreenElement)))
window.addEventListener('pointermove',e=>{if(immersive&&!holding&&e.pointerType==='mouse')reveal()})
window.addEventListener('pointerdown',e=>{if(immersive&&e.pointerType!=='mouse')reveal()})
window.addEventListener('focusin',e=>{if(immersive&&e.target.matches(':focus-visible'))reveal()})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.repeat)return
  if(e.code==='KeyZ'){
    e.preventDefault()
    action(e.shiftKey?'redo':'undo')
    return
  }
  if(e.ctrlKey||e.metaKey)return
  if(e.code==='Space'&&(!e.target.closest('button')||!e.target.matches(':focus-visible'))){
    e.preventDefault()
    start()
  }
  if(e.code==='Escape'&&immersive)full.click()
  if(e.code==='KeyP')pause.click()
  if(e.code==='KeyF')full.click()
  if(e.code==='KeyS')audio.click()
  if(e.code==='KeyC')get('capture').click()
  if(e.code==='KeyN')action('shuffle')
  if(e.code==='KeyR'&&terrain.edited)action('reset')
  if(e.code==='KeyW')setMode('air')
  if(e.code==='KeyD')setMode('sculpt')
})
window.addEventListener('keyup',e=>{if(e.code==='Space'&&holding&&pointer===null){e.preventDefault();end()}})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cancelAnimationFrame(request);request=0;end()}else resume()
  if(soundOn)ambience.setEnabled(!document.hidden)
})
reduce.addEventListener('change',()=>setPause(reduce.matches))
window.addEventListener('resize',fit)
function recover(){
  graphics.hidden=true
  surface.hidden=false
  backend=simple
  body.dataset.renderer=backend.mode
  backend.resize(frame,images,ratio)
  paint()
}
async function boot(){
  const gpu=import('./gpu.js').catch(e=>{console.warn(e)})
  await fit()
  body.dataset.renderer=simple.mode
  setPause(paused)
  hint(line(),7200)
  capture.disabled=false
  const mod=await gpu
  if(!mod)return
  try{
    const accelerated=await mod.createGPU(graphics,particles,nomad,!navigator.gpu,recover)
    const startFrame=frame
    accelerated.resize(frame,images,ratio)
    accelerated.draw(state)
    await new Promise(resolve=>requestAnimationFrame(resolve))
    if(frame.w!==innerWidth || frame.h!==innerHeight)await fit()
    if(startFrame!==frame)accelerated.resize(frame,images,ratio)
    backend=accelerated
    body.dataset.renderer=backend.mode
    paint()
    surface.hidden=true
    frames=0;elapsed=0
  }catch(e){
    console.warn('Using the software renderer',e)
    recover()
  }
}
boot()
