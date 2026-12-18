import {saveCard,escapePaper} from './paper.js'
import {makeRunner,measureRunner,drawRunner} from './runners.js'
import {DerbyAudio} from './audio.js'
import {neutral,bounds,clamp,scrub,spring} from './motion.js'
import {DragEdit,partAt,tapCopy,editLabels} from './edit.js'
import {createScanner} from './scanner.js'
import {buildField} from './lineup.js'
import {startRace} from './track.js'
const $=s=>document.querySelector(s),id=s=>document.getElementById(s),action=(k,fn)=>id(k).onclick=fn
const audio=new DerbyAudio(),glass=id('glass'),pop=id('popup'),content=id('content'),sheet=id('sheet')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const seed=()=>1+Math.floor(Math.random()*9999999)
const starter={...neutral}
const nick=['Carbon','Toner','Tax','Staple','Laser','Velvet','Receipt','Double','Paper','Sticky','Secret','Pixel','Jumbo','Pocket','Turbo','Corporate','Extra','Legal','Office','Deli','Magic','Printer','Miss','Dizzy','Spare','Tiny','Noodle','Lemon','Copy','Receipt']
const last=['Jam','Noodle','Express','Dennis','Ghost','Baby','Sauce','Bandit','Tornado','Miracle','Bingo','Pants','Fiesta','Glitch','Clippy','Fax','Confetti','Toast','Soup','Steve','Tax','Mouse','Mustard','Giddyup','Lasagna','Pony','Sprinter','Pudding','Cannon','Wizard','CEO']
const names=['Filet Mignon','Clip Clop','Neigh Sayer','Ink Jet','Sir Prints A Lot','Loose Staple','Fax Machine','Page Not Found','Paper Jam','Hoof Hearted','Copy Cat','Horse Divorce','Trotsky','Payroll Error','Third Leg Greg','The Intern','Hot Glue','Inkognito','Ctrl Alt Gallop','Tax Evasion','Full Bleed','Clop Goblin']
function nickname(n){return n%4===0?names[(n>>4)%names.length]:nick[n%nick.length]+' '+last[Math.floor(n/31)%last.length]}
const storageKey='lgl.copyderby.v1'
let stored=true,stable=[],sequence=1,selected=[],course='classic',draft,exiting,peril,timer,scan,pid,lastT=performance.now(),race=null,clock=0
const color=['#c92a21','#2245bc','#087657','#932d87']
try{const saved=JSON.parse(localStorage.getItem(storageKey)||'{}')
 stable=(saved.stable||[]).filter(f=>typeof f.name==='string'&&Number.isInteger(f.id)&&f.dna?.seed).slice(0,48).map(f=>({...f,dna:scrub(f.dna)}));sequence=Math.max(0,...stable.map(d=>d.id),Number(saved.count)||0)+1;selected=stable.slice(0,4).map(f=>f.id)
}catch{stored=false}
function remember(){try{localStorage.setItem(storageKey,JSON.stringify({stable,count:sequence-1}))}catch{stored=false}}
function message(text){clearTimeout(timer);id('message').textContent=text;id('message').classList.add('show');timer=setTimeout(()=>id('message').classList.remove('show'),2450)}
const small=matchMedia('(max-width:760px) and (orientation:portrait),(max-aspect-ratio:9/10)')
const label=id('name')
function fit(){label.style.fontSize=(small.matches?5.35:2.75)*Math.min(1,14/(label.value.length||1))+'cqw'}
function setName(n){label.value=n;fit()}
function name(){return label.value.trim().replace(/\s+/g,' ')||nickname(draft.seed)}
label.oninput=fit;label.onfocus=()=>label.select();label.onblur=()=>setName(name())
label.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();label.blur()}}
function raster(canvas,dna,ink='#222122',accent=ink){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const ratio=Math.min(3,Math.max(2,devicePixelRatio||1))
 if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
 const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
 const dim=measureRunner(dna),s=Math.min((w-3)/dim.w,(h-3)/dim.h)
 drawRunner(ctx,makeRunner(dna,dna.seed),w/2,(h+dim.h*s)*.5-1,s,ink,accent)
}
function render(){
 id('legcount').textContent=draft.pairs*2;id('headcount').textContent=draft.heads;id('plural').textContent=draft.heads>1?'HEADS':'HEAD'
 id('length').textContent=draft.length.toFixed(1)+'×';id('total').textContent=stable.length;id('serial').textContent='CD-'+String(sequence).padStart(4,'0')
 raster(id('proof'),draft);id('proof').setAttribute('aria-label',draft.pairs*2+' legs, '+draft.heads+(draft.heads===1?' head':' heads'))
}
function fresh(d,n){draft=scrub({...d,seed:seed()});setName(n||nickname(draft.seed));render()}
fresh(starter,sequence===1?'Toner Pony':null)
const proofKey=()=>JSON.stringify([name(),draft])
let savedProof=proofKey()
new ResizeObserver(()=>{lastPaint=-1;render();fit();if(pop.open)pop.querySelectorAll('canvas').forEach(c=>c.redraw?.())}).observe(sheet)
const scanner=createScanner(), beam=$('.beam'),lamp=id('lamp'),hand=id('hand'),state=id('screenstate')
const directions=id('directions'),undo=id('lastedit'),light={x:.23,v:0},impulse={x:0,v:0}
const historyStack=[]
let bar=.4,press=0,lastPaint=-1,highlight,note,oldKey,stamp=0,printedAt=-2000
function rememberEdit(d=draft,n=name()){
 historyStack.push({draft:{...d},name:n})
 if(historyStack.length>60)historyStack.shift()
 undo.disabled=false
}
function revert(){
 if(!historyStack.length)return
 up(null,true)
 const last=historyStack.pop()
 draft=last.draft;setName(last.name);undo.disabled=!historyStack.length
 tutorial();nod(.6);render();state.textContent='UNDONE';audio.fx('click')
}
action('lastedit',revert)
function nod(a=1){impulse.v+=a*16;lastPaint=-1}
function tutorial(){printedAt=-2000;hand.style.opacity=0}
function updateDirections(t){
 clearTimeout(note)
 directions.textContent=t
 note=setTimeout(()=>{if(!scan)directions.textContent='Drag the body. Tap the head or legs to copy.'},3500)
}
function describe(k){
 let text=editLabels[k],v=draft[k]
 if(k==='pairs')text=2*v+' LEGS'
 else if(k==='heads')text=v+(v===1?' HEAD':' HEADS')
 else text+=' '+v.toFixed(2)+'×'
 state.textContent=text
 const p=k==='pairs'?'legcount':k==='heads'?'headcount':k==='length'?'length':null
 if(oldKey!==p){$('.changed')?.classList.remove('changed');oldKey=p}
 if(p)id(p).parentNode.classList.add('changed')
 clearTimeout(highlight)
 highlight=setTimeout(()=>{$('.changed')?.classList.remove('changed');oldKey=null},670)
}
function copy(part){
 rememberEdit()
 if(part==='body'){draft={...draft,length:draft.length>=3.59?1:Math.min(3.6,draft.length+.45)}}
 else draft=tapCopy(draft,part)
 const k=part==='head'?'heads':part==='feet'?'pairs':'length'
 tutorial();render();describe(k);audio.fx('stamp');nod(1.15)
 bar=part==='head'?scanner.markers.head.x:part==='feet'?scanner.markers.feet.x:.5
 stamp=performance.now()
 updateDirections(part==='feet'?'Pull a hoof down for longer legs.':part==='head'?'Pull the head up for a longer neck.':'Drag sideways to stretch or squash the body.')
}
for(const [id_,part] of [['addhead','head'],['addlegs','feet']]){
 const b=id(id_)
 b.onclick=()=>{if(!scan&&!pop.open&&!race)copy(part)}
}
function hover(e){
 if(scan||e.pointerType==='touch'||e.target.closest('button'))return
 const b=glass.getBoundingClientRect()
 const part=partAt((e.clientX-b.x)/b.width,(e.clientY-b.y)/b.height,scanner.markers)
 if(glass.dataset.over===part)return
 glass.dataset.over=part
 glass.style.cursor=part==='body'?'ew-resize':'pointer'
}
glass.addEventListener('pointermove',hover)
glass.addEventListener('pointerleave',()=>{delete glass.dataset.over;glass.style.cursor=''})
function down(e){
 if(scan||e.button>0||e.target.closest('button'))return
 e.preventDefault()
 glass.focus({preventScroll:true});glass.setPointerCapture(e.pointerId);pid=e.pointerId
 const b=glass.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
 const part=partAt(x,y,scanner.markers)
 scan=new DragEdit(draft,part,e.clientX,e.clientY,b.width,b.height,e.timeStamp)
 scan.origin=b;glass.dataset.part=part
 if(part!=='body')id(part==='head'?'addhead':'addlegs').classList.add('live')
 tutorial();bar=clamp(x,.02,.975);stamp=performance.now();light.x=bar;light.v=0;audio.fx('grab')
 state.textContent=part==='feet'?'LEGS':part==='head'?'HEAD':'BODY'
 updateDirections(part==='feet'?'Tap for two more legs. Pull down for height.':part==='head'?'Tap to copy. Lift to lengthen the neck.':'Drag sideways for length. Pull down for a belly.')
 audio.motion(.2);lastPaint=-1
}
function move(e){
 if(!scan||e.pointerId!==pid)return
 const before=scan.key,d=scan.move(e.clientX,e.clientY,e.timeStamp)
 if(!scan.key)return
 if(!before)directions.textContent=({length:'Left to squash. Right to stretch.',neck:'Pull up to lengthen the neck.',bulk:'Pull down for a belly. Lift to slim down.',legs:'Pull down for stilts. Lift for short legs.'})[scan.key]
 bar=clamp((e.clientX-scan.origin.left)/scan.w,.018,.978)
 audio.motion(clamp(.16+Math.abs(scan.vel)*.4,0,1))
 draft=d;describe(scan.key);render();lastPaint=-1
}
function up(e,cancel=false){
 if(!scan||(e&&e.pointerId!==pid))return
 if(e&&!cancel&&((e.clientX!==scan.lastX)||(e.clientY!==scan.lastY)))move(e)
 const s=scan
 scan=null;delete glass.dataset.part;$('.target.live')?.classList.remove('live')
 if(glass.hasPointerCapture(pid))glass.releasePointerCapture(pid)
 audio.motion(0);stamp=performance.now()
 if(cancel){draft=s.dna;lastPaint=-1;state.textContent='READY';render();updateDirections('Drag the body. Tap the head or legs to copy.');return}
 if(!s.key){copy(s.part);return}
 if(draft[s.key]!==s.dna[s.key])rememberEdit(s.dna)
 const v=Math.abs(s.velocity(e.timeStamp))
 nod(.25+v*.3);audio.fx('drop',clamp(.3+v*.2,.2,1))
 describe(s.key);updateDirections('Tap a head or hoof to copy it. Print to keep.')
}
glass.onpointerdown=down;glass.onpointermove=move;glass.onpointerup=up;glass.onpointercancel=e=>up(e,true);glass.onlostpointercapture=e=>up(e,true)
glass.oncontextmenu=e=>e.preventDefault()
function loop(t){
 const dt=Math.min(.075,Math.max(0,(t-lastT)/1000));lastT=t
 if(!race&&!document.hidden&&!pop.open){
  clock+=dt
  if(scan&&t-scan.t>100)audio.motion(.12)
  const locked=scan||t-stamp<560
  const printAge=t-printedAt,sweep=!scan&&!motion.matches&&printAge>=0&&printAge<630
  const line=sweep?clamp((printAge-105)/490,.012,.985):locked?bar:motion.matches?.21:.5+.456*Math.sin(clock*1.32-.35)
  if(sweep){light.x=line;light.v=0}
  spring(light,line,dt,locked?38:18,.91)
  spring(impulse,0,dt,16,.45);press+=((scan?1:0)-press)*(1-Math.exp(-dt*28))
  const w=glass.clientWidth
  beam.style.transform=lamp.style.transform='translateX('+(light.x*w)+'px)'
  if(lastPaint===-1||(!motion.matches&&t-lastPaint>=(scan||Math.abs(impulse.x)>.01?14:45))){
    scanner.paint(draft,clock,motion.matches?0:impulse.x,press,motion.matches);lastPaint=t
  }
 }
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
function keyEdit(e){
 if(scan||race||pop.open||e.target.tagName==='INPUT')return
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();revert();return}
 if(e.target.tagName==='BUTTON')return
 const map={ArrowLeft:['length',-.14],ArrowRight:['length',.14],ArrowUp:['legs',.1],ArrowDown:['legs',-.1],'+':['pairs',1],'=':['pairs',1],'-':['pairs',-1]}
 if(map[e.key]){
  e.preventDefault();if(!e.repeat)rememberEdit();tutorial();const [key,by]=map[e.key];draft=scrub({...draft,[key]:draft[key]+by});describe(key);nod(.22);render()
 }else if(e.code==='Space'&&!e.repeat){e.preventDefault();printHorse()}
}
window.addEventListener('keydown',keyEdit)
action('hear',()=>{const on=audio.toggle();id('hear').setAttribute('aria-pressed',on);id('hear').setAttribute('aria-label',on?'Mute sound':'Enable sound');$('#hear use').setAttribute('href',on?'#sound':'#mute');if(on)audio.fx('click')})
if(!document.fullscreenEnabled)id('full').hidden=true
action('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{message('Fullscreen unavailable here')}})
document.onfullscreenchange=()=>{$('#full use').setAttribute('href',document.fullscreenElement?'#shrink':'#expand');id('full').setAttribute('aria-label',document.fullscreenElement?'Leave fullscreen':'Fullscreen')}
function reset(){up(null,true);rememberEdit();audio.fx('click');fresh(neutral,'Original Copy');state.textContent='READY';updateDirections('Drag the body. Tap the head or legs to copy.');hand.style.opacity=1;nod(.6)}
function misprint(){
 up(null,true);rememberEdit();tutorial();let n=seed()
 const recipes=[
  [3.55,8,.68,.86,.91,-.42,2],[.55,1,1.7,1.74,.7,.72,1],[.95,2,.54,.76,1.64,.65,3],[3.4,2,1.65,.61,.9,.96,1],[1.8,6,1.11,1.85,.92,-1,3],[1.15,8,.58,.58,1.6,-.1,1]]
 let k=(n%recipes.length);if(recipes[k][1]===draft.pairs)k=(k+1)%recipes.length
 const [length,pairs,legs,neck,bulk,bend,heads]=recipes[k]
 fresh({length,pairs,legs,neck,bulk,bend,heads});audio.fx('whinny');state.textContent='PAPER JAM';nod(1.5)
}
action('reset',reset);action('shuffle',misprint)
function dialog(title,html,exit=null){
 up(null,true);audio.fx('click');id('heading').textContent=title;content.innerHTML=html;exiting=exit
 if(!pop.open)pop.showModal();pop.scrollTop=0;id('close').focus({preventScroll:true})
}
function close(){const f=exiting;exiting=null;pop.close();f?.()}
action('close',close);pop.oncancel=e=>{e.preventDefault();close()};pop.onclick=e=>{if(e.target===pop){const r=pop.getBoundingClientRect();if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)close()}}
action('help',()=>{
 dialog('How to play','<p><strong>1. Drag the blue horse.</strong> Drag sideways to stretch or squash. Tap a hoof for two more legs, or tap the head to double it. Drag down on a hoof for stilts, down on the body for a belly, or up on a head for a long neck. The scan matches the ticket. Undo steps back.</p><p><strong>2. Make a misprint.</strong> Roll Misprint for a surprise or use Tune for precision. Edit the name on the ticket. Print to keep the result in your stable.</p><p><strong>3. Race two to four.</strong> Pick runners and a course. If you need a rival, the house supplies one. Download a souvenir ticket from Stable. Tap a lane or press its number for a burst of speed. A crowded spine tangles more easily.</p><details><summary>Keyboard and storage</summary><p>Arrow keys adjust body and leg length. Plus and minus change leg pairs. Space prints while the scanner is focused. Tab reaches all controls. P pauses the race. Prints stay in this browser when local storage is available.</p></details><div class="tools"><button class="key blue" id="ready">Back to the copier</button></div>');action('ready',close)
})
action('tune',()=>{
 let local={...draft}
 dialog('Tune the copy','<canvas id="sample"></canvas>'+Object.entries(bounds).map(([k,[a,b,s,title]])=>'<label class="tuner">'+title+'<input data-k="'+k+'" type="range" min="'+a+'" max="'+b+'" step="'+s+'" value="'+local[k]+'"><output></output></label>').join('')+'<div class="tools"><button id="plain" class="key">Original</button><button id="apply" class="key blue">Use this horse</button></div>')
 const inputs=[...content.querySelectorAll('input')],sample=id('sample')
 const paint=()=>{raster(sample,local);inputs.forEach(i=>{const k=i.dataset.k;i.nextElementSibling.value=(+local[k]).toFixed(bounds[k][2]===1?0:2)})}
 sample.redraw=paint
 for(const input of inputs)input.oninput=()=>{local[input.dataset.k]=+input.value;paint()}
 paint();action('plain',()=>{Object.assign(local,neutral);inputs.forEach(i=>i.value=local[i.dataset.k]);paint()})
 action('apply',()=>{rememberEdit();draft=scrub(local);tutorial();render();close();audio.fx('stamp');nod()})
})
function printHorse(){
 up(null,true);if(stable.length>=48){openStable();return}
 const horse={id:sequence++,name:name(),dna:{...draft},wins:0,starts:0}
 stable.unshift(horse);selected=[horse.id,...selected].slice(0,4);remember()
 audio.fx('print');printedAt=performance.now();if(!motion.matches){
 glass.animate([{filter:'brightness(1)'},{filter:'brightness(1.28)'},{filter:'brightness(1)'}],{duration:475})
 const a=id('proof').getBoundingClientRect(),b=id('stable').getBoundingClientRect()
 escapePaper(horse,a,b)
 audio.fx('tear')
 sheet.animate([{clipPath:'inset(0 0 98% 0)'},{clipPath:'inset(0 0 0% 0)'}],{duration:540,delay:110,fill:'backwards'})
 }
 setTimeout(()=>{audio.fx('stamp');id('stable').animate([{filter:'brightness(1.9)'},{filter:'none'}],{duration:470})},874)
 message(stored?horse.name+' joined the stable':horse.name+' saved for this session')
 draft={...draft,seed:seed()};setName(nickname(draft.seed));render();savedProof=proofKey();state.textContent='PRINT SAVED';updateDirections('Change the horse and print a rival, or race now.')
}
action('press',printHorse)
action('stable',()=>openStable());action('race',()=>openCard(savedProof!==proofKey()))
const house=()=>({id:-1,name:'House Special',dna:{...neutral,seed:2147,length:1.15,legs:.98}})
function savedRow(parent,item,choose=false,index=0){
 const row=document.createElement('div');row.className='row';const caption=document.createElement('label'),description=document.createElement('div'),t=document.createElement('b'),sub=document.createElement('small')
 t.textContent=item.name;sub.textContent=item.dna.pairs*2+' legs · '+(item.id>0?item.wins+(item.wins===1?' win':' wins'):item.id===-1?'House rival':'Live proof')
 description.append(t,sub);const c=document.createElement('canvas');c.redraw=()=>raster(c,item.dna,'#242125',color[index%4])
 if(choose){
  const box=document.createElement('input');box.type='checkbox';box.checked=selected.includes(item.id);box.setAttribute('aria-label','Enter '+item.name)
  box.onchange=()=>{if(box.checked){if(selected.length>=4){box.checked=false;id('details').textContent='Four lanes full. Uncheck a runner to swap.';return}selected.push(item.id)}else selected=selected.filter(x=>x!==item.id);updateSelected()}
  caption.append(box)
 }
 caption.append(c,description);row.append(caption);parent.append(row);c.redraw()
 return row
}
function updateSelected(){id('details').textContent=selected.length+' of 4 lanes filled. '+(selected.length<2?'Pick a rival or race the house.':'Ready for the starting line.');id('enter').disabled=!selected.length}
function openStable(){
 dialog('The stable','<div class="note" id="details"></div><section id="list"></section><div class="tools"><button class="key" id="back">Copier</button><button class="key blue" id="enter">Race selected</button></div>')
 action('back',close);action('enter',()=>openCard(false))
 if(!stable.length){id('list').innerHTML='<p>Print a horse to give it a place in your stable. You can also try the current proof against a house rival.</p>';id('enter').textContent='Try a race';return}
 stable.forEach((h,i)=>{
 const row=savedRow(id('list'),h,true,i),edit=document.createElement('button'),del=document.createElement('button')
 edit.textContent='Remix';edit.title='Load a copy onto the scanner';edit.onclick=()=>{rememberEdit();fresh(h.dna,h.name);tutorial();close();nod();message('Copy loaded. Print to keep a new version.')}
 del.className='tiny';del.innerHTML='<svg><use href="#x"/></svg>';del.setAttribute('aria-label','Retire '+h.name);del.onclick=()=>{
 if(peril!==h.id){peril=h.id;del.textContent='Retire?';del.className='';setTimeout(()=>{if(peril===h.id)peril=null;del.innerHTML='<svg><use href="#x"/></svg>';del.className='tiny'},2300);return}
 stable=stable.filter(v=>v!==h);selected=selected.filter(v=>v!==h.id);remember();render();openStable()}
 const save=document.createElement('button');save.className='tiny';save.title='Download race ticket';save.setAttribute('aria-label','Save ticket for '+h.name);save.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';save.onclick=()=>{audio.fx('print');saveCard(h)}
 row.append(edit,save,del)
 });updateSelected();if(stable.length>=48)id('details').textContent='Stable full. Retire a print to free a spot.'
}
function openCard(preview=false){
 const lineup=buildField(selected,stable,{id:0,name:name(),dna:{...draft}},preview,house())
 dialog('Race card','<div id="field"></div><div id="tracks"></div><div id="terms" class="note"></div><div class="tools"><button class="key" id="pick">Choose horses</button><button class="key blue" id="start">Start race</button></div>')
 lineup.forEach((f,i)=>savedRow(id('field'),f,false,i))
 const variants={classic:['Classic','100 m of flat track. Tap a lane or press 1–4 to boost.'],spring:['Soda pop','Spring pads kick light horses high into the air.'],moon:['Moonwalk','Low gravity. Big leaps, slow landings and moon dust.']}
 function change(){id('terms').textContent=(lineup[0].id===0?'Print to save this proof. ':'')+variants[course][1];[...id('tracks').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.key===course))}
 Object.keys(variants).forEach(k=>{const b=document.createElement('button');b.dataset.key=k;b.textContent=variants[k][0];b.onclick=()=>{course=k;change();audio.fx('click')};id('tracks').append(b)})
 change();action('pick',openStable);action('start',()=>{close();go(lineup)})
}
function go(lineup){
 if(race)race.stop()
 id('desk').hidden=true;id('track').hidden=false;id('message').classList.remove('show');audio.motion(0);audio.fx('gate')
 race=startRace(lineup,course,audio,()=>home(),results=>{
  for(const [i,r] of results.entries())if(r.item.id>0){r.item.starts++;if(i===0)r.item.wins++}
  remember()
  dialog('Photo finish','<p id="victor"></p><div id="results"></div><div class="tools"><button class="key" id="leave">Copier</button><button class="key blue" id="again">Rematch</button></div><div class="tools"><button id="swap" class="key">Change lineup</button></div>',home)
  id('victor').textContent=results[0].item.name+' wins by '+(results[1].time-results[0].time).toFixed(3)+' s!'
  results.forEach((r,i)=>{const row=savedRow(id('results'),r.item,false,r.index);if(!i)row.classList.add('win');const t=document.createElement('small');t.className='finished';t.textContent=r.time.toFixed(3)+'s';row.append(t)})
  action('again',()=>{exiting=null;close();go(lineup)});action('leave',close);action('swap',()=>{close();openStable()})
 })
}
function home(){race?.stop();race=null;id('track').hidden=true;id('desk').hidden=false;lastPaint=-1;render();id('race').focus({preventScroll:true})}
function quiet(){up(null,true);race?.pause();audio.quiet()}
window.addEventListener('blur',quiet);window.addEventListener('focus',()=>audio.resume())
document.addEventListener('visibilitychange',()=>document.hidden?quiet():audio.resume())
window.addEventListener('pointerdown',()=>audio.resume(),{passive:true})
