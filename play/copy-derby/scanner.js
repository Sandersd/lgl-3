import {makeRunner,drawRunner} from './runners.js'
import {clamp} from './motion.js'

// The lens uses a fixed scale until an outsized print needs more room.
// This keeps the size of an unrelated body part stable under the hand.
export function lens(r,w,h){
 const g=r.g,hi=g.H+g.Y+23+(g.heads-1)*11
 const left=g.half+Math.max(54,39*g.legs), right=g.half+Math.max(34*g.legs+4,21*g.neck+28+5*(g.heads-1))
 const k=Math.min(h/126,h*.845/(hi+4),w*.786/(left+right))
 const ox=w*.49+(left-right)*k*.5
 const oy=h*.485+hi*.5*k
 const pt=(x,y)=>({x:(ox+k*x)/w,y:(oy-k*y)/h})
 return {k,ox,oy,head:pt(g.half+g.neck*17+14,g.H+g.Y-1),feet:pt(g.pairs===1?-12*g.legs:-g.half-12*g.legs,16*g.legs),body:pt(0,g.H+4-g.curve)}
}
export function createScanner(){
 const holder=document.getElementById('figurine'),glass=document.getElementById('glass')
 const canvas=document.createElement('canvas'),leads=document.getElementById('leads')
 const head=document.getElementById('headwire'),leg=document.getElementById('legwire')
 canvas.setAttribute('aria-hidden','true')
 let three,flat,key='',lastFrame=null
 const fallback=()=>{
    if(flat)return
    flat=document.createElement('canvas');flat.setAttribute('aria-hidden','true')
    holder.replaceChildren(flat);three?.dispose();three=null
    if(lastFrame)paint(...lastFrame)
 }
 import('./porcelain.js').then(({studio})=>{
    try{
     three=studio(canvas);holder.replaceChildren(canvas)
     if(lastFrame)paint(...lastFrame)
    }catch{fallback()}
 }).catch(fallback)
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()},{once:true})
 let markers={head:{x:.69,y:.255},body:{x:.5,y:.48},feet:{x:.35,y:.75}}
 function wire(path,from,to,w,h){
   const a=from.x*w,b=from.y*h,n=to.x*w,p=to.y*h
   path.setAttribute('d','M'+a+' '+b+' H'+(a*.65+n*.35)+' L'+n+' '+p)
 }
 function paint(dna,t,impulse,press,quiet){
   const w=glass.clientWidth,h=glass.clientHeight
   if(!(w&&h))return
   lastFrame=[dna,t,impulse,press,quiet]
   const r=makeRunner(dna,dna.seed)
   markers=lens(r,w,h)
   if(three){
     try{three.draw(r,w,h,markers,t,impulse,press,quiet)}
     catch{fallback()}
   }else if(flat){
     const d=Math.min(devicePixelRatio||1,2)
     if(flat.width!==Math.round(w*d)||flat.height!==Math.round(h*d)){flat.width=w*d;flat.height=h*d}
     const c=flat.getContext('2d')
     c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
     const fill=c.createLinearGradient(0,h*.3,0,h*.72)
     fill.addColorStop(0,'#203aad');fill.addColorStop(.24,'#2b58d7');fill.addColorStop(.49,'#142b89');fill.addColorStop(1,'#0b1752')
     drawRunner(c,r,markers.ox-r.g.ox*markers.k,markers.oy,markers.k,fill,'#ffc738')
   }
   const id=[w,h,dna.length,dna.heads,dna.neck,dna.legs,dna.bulk,dna.bend,dna.pairs].join()
   if(id!==key){
     key=id;leads.setAttribute('viewBox','0 0 '+w+' '+h)
     wire(head,{x:.886,y:.17},markers.head,w,h)
     wire(leg,{x:.106,y:.78},markers.feet,w,h)
   }
 }
 return {paint,get markers(){return markers}}
}
