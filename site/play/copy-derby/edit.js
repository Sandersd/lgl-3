// A scan edits exactly one part. Reversing the drag restores the starting shape.
import {clamp,scrub} from './motion.js'
export const editLabels={pairs:'LEGS',heads:'HEADS',length:'BODY',legs:'LEG HEIGHT',neck:'NECK',bulk:'BELLY',bend:'SPINE'}
export function partAt(x,y,markers){
 const {head,feet,body}=markers
 // Use the changing outline, not fixed screen quadrants. Feet also catch the empty
 // area between hooves, which is especially important on a phone.
 const edge=body.y+(feet.y-body.y)*.44
 if(y>=edge)return 'feet'
 if(x>head.x-.105&&y<head.y+.18||y<body.y-.116&&x>body.x+.07)return 'head'
 return 'body'
}
export class DragEdit{
 constructor(dna,part,x,y,w,h,t=0){
  Object.assign(this,{dna:{...dna},part,x,y,w,h,key:null,lastX:x,lastY:y,t,time:t,vel:0,delta:0})
 }
 move(x,y,t){
  const dx=(x-this.x)/this.w,dy=(y-this.y)/this.h
  if(!this.key&&Math.hypot(x-this.x,y-this.y)>=Math.max(5,Math.min(9,this.w*.013))){
    if(Math.abs(x-this.x)>Math.abs(y-this.y)*.91)this.key='length'
    else this.key=this.part==='feet'?'legs':this.part==='head'?'neck':'bulk'
  }
  const {dna,key}=this
  if(!key)return dna
  const axis=key==='length'?x-this.lastX:y-this.lastY
  const u=axis/Math.max(1,t-this.t)*1000/(key==='length'?this.w:this.h)
  this.vel=clamp(this.vel*.22+u*.78,-4,4)
  this.t=t;this.lastX=x;this.lastY=y
  this.delta=({length:dx*5.2,neck:-dy*2.35,legs:dy*2.18,bulk:dy*1.83})[key]
  return scrub({...dna,[key]:dna[key]+this.delta})
 }
 velocity(t){return t-this.t>=98?0:this.vel*clamp(1-(t-this.t)/98,0,1)}
}
export function tapCopy(dna,part){
 const key=part==='head'?'heads':'pairs'
 return {...dna,[key]:dna[key]%(key==='heads'?3:8)+1}
}
