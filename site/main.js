import {draft,repairDraft} from './contact.js?v=repair1'
import {plate} from './client-graphics.js'
const $=q=>document.querySelector(q)
const $$=q=>[...document.querySelectorAll(q)]
const toys=[
 ['silver-service','Silver Service','Pour liquid chrome.'],
 ['jelly-lab','Jelly Lab','Pull an eye. Let it snap back.'],
 ['tensile','Tensile','Play a chain like a harp.'],
 ['copy-derby','Copy Derby','Print a horse. Race the misprints.'],
 ['grainfield','Grainfield','Rake a field of glowing sand.'],
 ['pet-the-dark','Pet the Dark II','Stroke the velvet. Poke an eye.']
]
// Keep old bookmarks and shared links out of the gallery rotation.
const playable=[...toys,
 ['eastbound','Eastbound'],
 ['spice-drift','Spice Drift']
]
const cases={
 bullpen:['Bullpen.fi','Bullpen traders need to read price history while the market keeps moving. Looks Good Labs built custom charts for the trading interface and connected them to live market data.','Studio artwork inspired by the charts. Move across the image to shift the layers.','https://bullpen.fi/'],
 predicate:['Predicate','Predicate gives developers a way to set rules for onchain transactions. Looks Good Labs worked on the web interface for the team behind the protocol.','Studio artwork inspired by the protocol. Move across the image to rotate the knot.','https://predicate.io/']
}
const hero=$('.hero'),canvas=$('#bloom'),finishes=$$('.finishes button')
let mascot=null,activeDialog=null,cleanup=null,previous=null,current=-1
const colors=['#cbc0fb','#ffd4df','#ffe991']
function finish(i){
  finishes.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
  hero.style.background=colors[i]
  hero.dataset.shape=i
  $('meta[name=theme-color]').content=colors[i]
  mascot?.finish(i)
}
finishes.forEach((b,i)=>b.onclick=()=>finish(i))
function fallback(){
  $('.portrait').classList.add('flat')
  canvas.tabIndex=-1
  canvas.setAttribute('aria-hidden','true')
  $('.finishes').hidden=true
}
import('./mascot.js?v=compact3').then(m=>{
  mascot=m.build(canvas)
  if(!mascot)fallback()
  else{
    const selected=finishes.findIndex(b=>b.getAttribute('aria-pressed')==='true')
    if(selected>0)mascot.finish(selected)
    if(activeDialog)mascot.pause(true)
  }
}).catch(err=>{console.warn('Using still artwork',err);fallback()})
for(const c of $$('[data-plate]'))plate(c,c.dataset.plate)
const menu=$('#menu'),nav=$('#nav')
function toggleMenu(open){
  nav.classList.toggle('open',open)
  if(open)nav.querySelector('a').focus({preventScroll:true})
  menu.setAttribute('aria-expanded',open)
  menu.setAttribute('aria-label',open?'Close menu':'Open menu')
}
menu.onclick=()=>toggleMenu(!nav.classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggleMenu(false)})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&nav.classList.contains('open')){toggleMenu(false);menu.focus()}
})
document.addEventListener('focusin',e=>{if(nav.classList.contains('open')&&!nav.contains(e.target)&&!menu.contains(e.target))toggleMenu(false)})
matchMedia('(min-width:761px)').addEventListener('change',()=>toggleMenu(false))
for(const [key,name,line] of toys){
 const tile=document.createElement('a')
 tile.href='#play/'+key;tile.className='toy'
 tile.innerHTML='<div class="still"><img src="assets/'+key+'.jpg" loading="lazy" alt="" width="1100" height="744"></div><div class="caption"><div><h3>'+name+'</h3><p>'+line+'</p></div><span class="round"><svg><use href="#play"/></svg></span></div>'
 $('#experiments').append(tile)
}
const screen=$('#screen'),stage=$('#stage'),brief=$('#brief'),detail=$('#detail')
function show(dialog){
  if(activeDialog===dialog)return
  if(activeDialog)close(false)
  activeDialog=dialog
  mascot?.pause(true)
  dialog.showModal()
  dialog.scrollTop=0
  dialog.querySelector('[data-close]').focus({preventScroll:true})
}
function close(restore=true){
  if(!activeDialog)return
  const d=activeDialog;activeDialog=null
  cleanup?.();cleanup=null
  clearShare()
  screen.replaceChildren()
  d.close()
  if(!restore)return
  mascot?.pause(false)
  previous?.focus({preventScroll:true})
  previous=null
}
function player(n){
  clearShare()
  current=n
  const [slug,name]=playable[n]
  $('#playing').textContent=name
  show(stage)
  const frame=document.createElement('iframe')
  frame.title=name
  frame.allow="fullscreen 'self'; microphone 'none'; "+(slug==='eastbound'?"camera 'self'; screen-wake-lock 'self'":"camera 'none'")

  frame.addEventListener('load',()=>{
    if(frame!==screen.firstChild)return
    frame.classList.add('live')
    const doc=frame.contentDocument
    doc?.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!doc.fullscreenElement&&!doc.webkitFullscreenElement&&!doc.querySelector('body.bare,#track:not([hidden]),.projection,.cinema,#full[aria-pressed="true"],#screen[aria-pressed="true"],.lab-open,.immersive,.panel:not([hidden]),#panel:not([hidden]),dialog[open]')){e.preventDefault();dismiss()}
    },true)
    frame.focus({preventScroll:true})
  })
  frame.src='play/'+slug+'/index.html'
  screen.replaceChildren(frame)
}
function client(key){
  const [name,description,note,url]=cases[key]
  $('#caseName').textContent=name
  $('#caseText').textContent=description
  $('#caseNote').textContent=note
  $('#visit').href=url
  show(detail)
  cleanup?.();cleanup=plate($('.case-art canvas'),key)
}
const compose=$('#compose')
let copyVersion=0
function resetCompose(){
  copyVersion++
  compose.textContent='Review and send in your email app.'
}
const isBrief=h=>h==='#project'||h==='#repair'
const modalHash=h=>isBrief(h)||h.startsWith('#play/')||h.startsWith('#work/')
function route(){
  const hash=location.hash
  if(isBrief(hash)){
    const repair=hash==='#repair'
    $('#briefHeading').textContent=repair?'Request a fix':'Start a project'
    $('#intro').hidden=$('#project-fields').hidden=repair
    $('#repair-fields').hidden=$('#general-link').hidden=!repair
    resetCompose()
    // Switching between two briefs reuses the dialog. Reset scroll and focus.
    if(activeDialog===brief){
      brief.scrollTop=0
      brief.querySelector('[data-close]').focus({preventScroll:true})
    }
    const reference=history.state?.ref||''
    $('#reference').hidden=!reference
    $('#reference span').textContent='Reference · '+reference
    if(reference&&!repair&&activeDialog!==brief)$('#inquiry input[value="3D experience"]').checked=true
    return show(brief)
  }
  if(hash.startsWith('#work/')&&Object.hasOwn(cases,hash.slice(6)))return client(hash.slice(6))
  if(hash.startsWith('#play/')){
    const n=playable.findIndex(([slug])=>slug===hash.slice(6))
    if(n>=0)return player(n)
  }
  close()
}
function openRoute(hash,source,ref=''){
  if(!activeDialog){
    previous=source
    history.pushState({fromPage:true},'',hash)
  }else history.replaceState({...history.state,ref},'',hash)
  route()
}
function dismiss(){
  if(!activeDialog)return
  if(history.state?.fromPage)history.back()
  else{
    const hash=activeDialog===stage?'#playground':activeDialog===detail?'#work':'#contact'
    history.replaceState(null,'',hash)
    close()
    $(hash).scrollIntoView({behavior:'instant'})
  }
}
for(const item of $$('[data-contact]'))item.href='#project'
for(const link of $$('a[href^="#"]')){
  if(!modalHash(link.hash))continue
  link.addEventListener('click',e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    openRoute(link.hash,link,activeDialog===brief?history.state?.ref:'')
  })
}
for(const dialog of $$('dialog')){
  dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
  dialog.querySelector('[data-close]').onclick=dismiss
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()
  })
}
$('#like').onclick=()=>openRoute('#project',null,playable[current][1])
$('#reference button').onclick=()=>{
  resetCompose()
  $('#reference').hidden=true
  history.replaceState({...history.state,ref:''},'',location.hash)
  $('#idea').focus()
}
$('#next').onclick=()=>openRoute('#play/'+(toys[current+1]??toys[0])[0])
$('#surprise').onclick=e=>{
  const choices=toys.filter((_,i)=>i!==current)
  openRoute('#play/'+choices[Math.floor(Math.random()*choices.length)][0],e.currentTarget)
}
const share=$('#share'),notice=$('.share-message')
let dismissShare
function clearShare(){
  clearTimeout(dismissShare);notice.replaceChildren();notice.hidden=true
}
share.onclick=async()=>{
  const url=location.href, title=playable[current][1]+' | Looks Good Labs'
  if(navigator.share&&matchMedia('(pointer: coarse)').matches){
    try{await navigator.share({title,url});return}catch(e){if(e.name==='AbortError')return}
  }
  clearShare()
  try{
    await navigator.clipboard.writeText(url)
    if(location.href!==url)return
    notice.textContent='Link copied';notice.hidden=false
    dismissShare=setTimeout(clearShare,2100)
  }catch{
    const input=document.createElement('input')
    input.readOnly=true;input.value=url;input.setAttribute('aria-label','Copy this experiment link')
    notice.hidden=false;notice.replaceChildren(input);input.select()
    input.onblur=clearShare
  }
}
window.addEventListener('hashchange',route)
route()
const address=$('[data-email]').textContent
const copy=$('#copy')
copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(address);copy.textContent='Copied!'}
  catch{
    const r=document.createRange();r.selectNodeContents($('.direct .email'))
    const s=getSelection();s.removeAllRanges();s.addRange(r);copy.textContent='Select and copy'
  }
  setTimeout(()=>copy.textContent='Copy email',2200)
}
function makeDraft(){
  const data=new FormData($('#inquiry'))
  if(location.hash==='#repair')return repairDraft(address,data.get('problem'))
  return draft(address,data.get('kind'),data.get('idea'),data.get('timing'),history.state?.ref)
}
$('#copy-brief').onclick=async()=>{
  const version=++copyVersion
  const url=new URL(makeDraft())
  const content=url.searchParams.get('subject')+'\n\n'+url.searchParams.get('body')
  try{
    await navigator.clipboard.writeText(content)
    if(version!==copyVersion||activeDialog!==brief)return
    compose.textContent='Brief copied. Paste it into your email to Dylan.'
  }catch{
    if(version!==copyVersion||activeDialog!==brief)return
    const box=document.createElement('textarea')
    box.value=content;box.readOnly=true;box.setAttribute('aria-label','Copy your brief')
    compose.replaceChildren(box);box.select()
  }
}
$('#inquiry').addEventListener('input',resetCompose)
$('#inquiry').addEventListener('submit',e=>{
  e.preventDefault()
  copyVersion++
  compose.textContent='No email app? Copy the address and brief below.'
  location.href=makeDraft()
})
