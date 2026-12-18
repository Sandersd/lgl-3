import {Spring,Stroke,clamp} from './play/jelly-lab/motion.js'
export {clamp}
const {hypot,max,min,tanh}=Math
// Distances in object units, time in seconds. The spring under the pointer
// stays fast on all three. The free end and the body have different inertia.
export const feels=[
  {name:'Chrome', reach:1.06, gain:1.16, returnRate:15, loss:.40, follow:28, coupling:.22, kick:.25, turn:-.263},
  {name:'Bubblegum', reach:1.39, gain:1.31, returnRate:10.8, loss:.47, follow:18, coupling:.15, kick:.18, turn:.105},
  {name:'Lemon', reach:.93, gain:1.18, returnRate:21.5, loss:.29, follow:36, coupling:.28, kick:.45, turn:-.16}
]
const pair=()=>[new Spring(),new Spring()]
export class Jelly {
  constructor(){
    this.tip=pair()
    this.body=pair()
    this.press=new Spring()
    this.twist=new Spring()
    this.motion=0
    this.active=null
    this.feel=feels[0]
    this.axis=[0,1]
    this.center=false
  }
  grab(x,y,t,axis,center=false,compact=false){
    this.axis=axis;this.center=center
    const start=compact?this.body.map(s=>s.x):[0,0]
    this.tip.forEach((spring,i)=>spring.reset(start[i]))
    this.active={x,y,speed:new Stroke(x,y,t),drag:0,compact,start,target:start.slice()}
    this.press.v+=1.7
  }
  move(x,y,t){
    const h=this.active
    if(!h)return
    h.speed.add(x,y,t)
    const dx=x-h.x,dy=y-h.y,n=hypot(dx,dy)
    h.drag=max(n,h.drag)
    const {reach,gain}=this.feel
    if(h.compact){
      // Track the first ~70 CSS px directly. Ease into a longer limit using
      // a single radial distance so diagonals feel the same as straight pulls.
      const knee=.94,room=1.23+reach*.37
      const dx1=dx+h.start[0],dy1=dy+h.start[1],travel=hypot(dx1,dy1)
      const wanted=travel*(1.045+.10*(gain-1))
      const pulled=wanted<=knee?wanted:knee+room*tanh((wanted-knee)/room)
      const ratio=travel?pulled/travel:0
      h.target=[dx1*ratio,dy1*ratio]
      return
    }
    const reachLimit=reach*(this.center?.72:1)
    const s=n?reachLimit*tanh(n*gain/reachLimit)/n:1
    h.target=[dx*s,dy*s]
  }
  pop(side=1,amp=1){
    this.body[1].v+=5*amp
    this.press.v=clamp(this.press.v+6*amp,-8,9)
    this.twist.v=clamp(this.twist.v+side*5*amp,-8,8)
  }
  drop(t,quiet=false){
    const h=this.active
    if(!h)return
    this.active=null
    if(quiet)return
    if(h.drag<.033){
      this.pop(h.x<0?-1:1)
      return
    }
    const v=h.speed.velocity(t),{kick}=this.feel
    for(let j=0;j<2;j++){
      const s=this.tip[j],dv=j?v.y:v.x
      s.v=clamp(dv*kick+(s.v*dv>0?s.v*.085:0),-8,8)
      s.x+=(h.target[j]-s.x)*.74
    }
    this.press.v-=min(3,h.drag*4)
    this.twist.v=clamp(-v.x*kick,-4,4)
  }
  step(dt){
    const h=this.active,{returnRate,loss,follow,coupling}=this.feel
    const d=h?h.target:[0,0]
    // When the grip crosses the face, let the whole body follow. This
    // prevents the grabbed section from collapsing through the opposite side.
    const into=max(0,-d[0]*this.axis[0]-d[1]*this.axis[1])
    let part=this.center?.88:coupling+(.67-coupling)*min(1,into*1.65)
    if(h?.compact){
      // Carry the weight of the face with a long tug. Limit only the local
      // deformation so a fingertip crossing the eyes won't invert the mesh.
      const n=hypot(...d)
      const sideways=Math.abs(d[0]*this.axis[1]-d[1]*this.axis[0])
      const across=clamp((sideways+2*into)/max(.001,n),0,1)
      const give=this.center?.055:(1-coupling)*(.91-.55*across)
      part=max(1-give,1-min(.98,.74*this.feel.reach)/max(.001,n))
    }
    for(let j=0;j<2;j++){
      this.tip[j].step(d[j],dt,h?116:returnRate,h?.92:loss)
      this.body[j].step(d[j]*part,dt,h?(h.compact?follow+17:follow):returnRate*.83,h?.77:loss+.12)
    }
    this.press.step(h?.049:0,dt,returnRate*1.32,.47)
    this.twist.step(h?-d[0]*(this.center?.165:.085):0,dt,returnRate,.49)
    this.motion=0
    for(const s of [...this.body,...this.tip,this.press,this.twist]){
      this.motion=max(this.motion,Math.abs(s.x),Math.abs(s.v)*.058)
    }
  }
}
