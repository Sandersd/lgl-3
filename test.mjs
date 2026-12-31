import {feels,Jelly} from './dist/spring.js'
import {surface} from './dist/skin.js'
import assert from 'node:assert/strict'
import * as T from './dist/play/jelly-lab/lib/three.module.min.js'
const shell=surface()
for(const [material,feel] of feels.entries()){
  const coat=new T.Vector3().setComponent(material,1)
  for(const hz of [30,60,120]){
    const toy=new Jelly(),dt=1/hz
    toy.feel=feel
    const axis=[0,1]
    toy.grab(0,1,0,axis)
    const hold=(d,t)=>{
      toy.move(0,1+d,t)
      for(let j=0;j<Math.round(hz*.5);j++)toy.step(dt)
    }
    hold(.21,100)
    assert(toy.tip[1].x>.22,'light pull')
    hold(.82,600)
    const link=toy.tip[1],travel=link.x
    assert(travel>.70&&travel<.98)
    toy.drop(1200);assert(Math.abs(link.v)<.4)
    let recoil=0
    for(let i=0;i<hz*2;i++){toy.step(dt);recoil=Math.min(recoil,link.x)}
    console.log(feel.name,hz,'Hz, reach',travel.toFixed(3),'recoil',recoil.toFixed(3))
    assert(Math.abs(link.x)<.00015)
    assert(recoil<-.13&&recoil>-.32)
    toy.grab(0,1,2700,axis)
    toy.move(5,1,2720);toy.step(dt);toy.move(-4,1,2740);toy.drop(2740)
    assert(toy.tip[0].v<0)
    toy.grab(0,0,2750,axis,true);toy.step(dt);toy.drop(2760,true)
    for(let i=0;i<hz*3;i++)toy.step(dt)
    assert(toy.motion<.001)
    for(const v of [new T.Vector3(),new T.Vector3(0,1.12,0),new T.Vector3(-.8,-.75,-.02)]){
      toy.center=false
      shell.deform(toy,coat,v,0)
      for(const attr of Object.values(shell.geo.attributes))assert(attr.array.every(Number.isFinite))
      assert(shell.geo.boundingSphere.radius<2.6)
    }
  }
}
console.log('All shapes, normal vectors, movement, flick reversals, re-grabs and rest checks passed.')
import {draft} from './dist/contact.js'
const m=new URL(draft('hello@empireworkroom.com','3D experience','  Lights & sound? #4/5 + video 🎬 ', '$5–10k this fall','Silver Service'))
assert.equal(m.protocol,'mailto:')
assert.equal(m.pathname,'hello@empireworkroom.com')
assert.equal(m.searchParams.get('subject'),'Looks Good Labs / 3D experience inquiry')
assert(m.searchParams.get('body').includes('Lights & sound? #4/5 + video 🎬'))
assert(m.searchParams.get('body').includes('Playground reference: Silver Service'))
assert(m.searchParams.get('body').includes('$5–10k this fall'))
assert(!decodeURIComponent(draft('h@example.com','Website','idea','')).includes('reference:'))
console.log('Email destination, project selection, timing, unicode and optional reference passed.')
import fs from 'node:fs'
import path from 'node:path'
const read=p=>fs.readFileSync(p,'utf8')
const html=read('dist/index.html'),js=read('dist/main.js')
const verify=file=>assert(fs.existsSync(file)&&fs.statSync(file).size>0,'Missing '+file)
const featured=['silver-service','jelly-lab','tensile','copy-derby','grainfield','pet-the-dark']
const names=[...featured,'eastbound','spice-drift']
const active=js.split('const toys=[')[1].split('\n]')[0]
assert.deepEqual([...active.matchAll(/\['([^']+)'/g)].map(m=>m[1]),featured)
assert(js.includes('playable.findIndex')&&js.includes('of toys)'))
for(const name of ['copy-derby','pet-the-dark']){
  const dir='dist/play/'+name
  for(const file of fs.readdirSync(dir).filter(f=>/\.(css|js)$/.test(f))){
    for(const m of read(dir+'/'+file).matchAll(/(?:from\s*|import\(|url\()['"]?([.\w/-]+\.[a-z0-9]+)/g))
      verify(path.join(dir,m[1]))
  }
}
for(const name of names){
  assert(js.includes("['"+name+"',"))
  verify('dist/assets/'+name+'.jpg')
  verify('dist/play/'+name+'/index.html')
}
for(const f of ['studio.jpg','petal.jpg','400Regular.woff','700Bold.woff','caveat.woff'])verify('dist/assets/'+f)
for(const file of ['dist/index.html',...names.map(v=>'dist/play/'+v+'/index.html')]){
  const folder=path.dirname(file),src=read(file)
  for(const m of src.matchAll(/\s(?:src|href)="([^"]+)"/g)){
    if(!/^(#|https?:|mailto:|data:)/.test(m[1]))verify(path.resolve(folder,m[1].split(/[?#]/)[0]))
  }
}
const ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1])
assert.equal(new Set(ids).size,ids.length)
assert(html.includes('https://calendly.com/l-g-l/15-min-chat'))
assert(html.includes('hello@empireworkroom.com'))
console.log('All six featured experiments, both earlier entry points, linked HTML assets, studio previews, identifiers and inquiry paths passed.')
assert(html.includes('<link rel="canonical" href="https://looksgoodlabs.com/">'))
assert(html.includes('id="copy-brief"')&&html.includes('id="share"'))
assert(js.includes("camera 'none'")&&js.includes("camera 'self'"))
assert(js.includes("microphone 'none'"))
for(const f of ['main.js','mascot.js','skin.js','spring.js','client-graphics.js','contact.js']){
 for(const m of read('dist/'+f).matchAll(/(?:from |import\()['"]([.][^'"]+)['"]/g))verify('dist/'+m[1].split(/[?#]/)[0])
}
assert(html.includes('data-layout="compact"'))
assert(html.includes('href="mobile.css'))
assert(!html.includes('layout=roomy'))
console.log('Launch checks passed.')

import './test-grab.mjs'

import {repairDraft} from './dist/contact.js'
import {test} from 'node:test'

test('repair inquiry keeps one fixed scope and treats the description as body text',()=>{
  const problem='Mobile checkout & cart #2? A+B 🎈\r\nbcc=somebody@example.org'
  const result=new URL(repairDraft('hello@empireworkroom.com','  '+problem+'  '))
  assert.equal(result.protocol,'mailto:')
  assert.equal(result.pathname,'hello@empireworkroom.com')
  assert.deepEqual([...result.searchParams.keys()],['subject','body'])
  assert.match(result.searchParams.get('subject'),/\$425/)
  const body=result.searchParams.get('body')
  assert(body.includes(problem))
  assert.match(body,/48 hours/)
  assert(!body.includes('Playground reference'))
  assert(!body.includes('Budget and timing'))
  assert(html.includes('href="#repair"'))
  assert(html.includes('id="problem"'))
})

test('an empty repair inquiry still gives buyers prompts in their email app',()=>{
  const body=new URL(repairDraft('hello@empireworkroom.com','   ')).searchParams.get('body')
  for(const prompt of ['Page','Steps','Expected','Actual']) assert(body.includes(prompt))
})
