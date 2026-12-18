// A short contact carries momentum through adjacent links. The light travels
// along the same indices, so it follows a moving or deeply recessed strand.
import {push,clamp} from './physics.js'
export function impulse(c,i,x,y,speed,tap=false){
  const n=c.nodes.length-1
  const weight=tap?.66:clamp(.27+speed/32,.26,1)
  const norm=Math.hypot(x,y)||1
  const cx=tap?.2:x/norm,cy=tap?-.74:y/norm
  for(let j=Math.max(0,i-3);j<=Math.min(n,i+3);j++){
    const p=c.nodes[j],k=Math.exp(-.56*(i-j)**2)
    const strength=k*weight
    push(p,cx*strength*19,cy*strength*19,-14*strength)
    p.heat=Math.max(p.heat,k*(.55+.45*weight))
  }
  return weight
}
export class Bow {
  constructor(onNote){
    this.onNote=onNote
    this.clear()
  }
  clear(){
    this.contacts=new WeakMap()
    this.waves=[]
    this.trail=[]
  }
  // Sweep the entire stroke, including space between pointer events.
  sweep(g,x,y,velocity,unit,time,pick,tap=false){
    const dx=x-g.lastX,dy=y-g.lastY
    const len=Math.hypot(dx,dy)
    if(!tap&&len<.35)return
    const count=Math.max(1,Math.min(220,Math.ceil(len/Math.min(9,unit*.24))))
    const speed=Math.hypot(velocity.x,velocity.y)
    for(let j=1;j<=count;j++){
      const u=g.lastX+dx*j/count,v=g.lastY+dy*j/count
      this.trail.push({x:u,y:v,time,speed})
      const h=pick(u,v)
      if(!h)continue
      const {c,i,p}=h,last=this.contacts.get(c)
      if(!tap&&last&&(time-last.t<.032&&Math.abs(last.i-i)<3||time-last.t<.085&&Math.abs(last.i-i)<2))continue
      this.contacts.set(c,{i,t:time})
      const power=impulse(c,i,dx,dy,speed,tap)
      const degree=clamp(Math.round(10*i/(c.nodes.length-1)+[0,2,3,1,0][p.tone]),0,13)
      this.hit(c,i,power,degree)
    }
    if(this.trail.length>120)this.trail.splice(0,this.trail.length-120)
  }
  hit(c,i,power,degree,wire=false){
    this.onNote(c.nodes[i],power,degree,wire)
    this.waves.push({c,i,t:0,power})
    if(this.waves.length>48)this.waves.shift()
  }
  step(dt,time){
    while(this.trail.length&&time-this.trail[0].time>.21)this.trail.shift()
    for(let k=this.waves.length-1;k>=0;k--){
      const wave=this.waves[k],n=wave.c.nodes.length
      wave.t+=dt
      const phase=wave.t*26
      if(phase>Math.min(12,n)){this.waves.splice(k,1);continue}
      const f=wave.power*.82*(1-phase/12)**1.2
      for(const d of [-1,1]){
        const u=wave.i+d*phase
        for(let i=Math.floor(u);i<=Math.ceil(u);i++){
          const p=wave.c.nodes[i]
          if(p)p.heat=Math.max(p.heat,(1-Math.abs(i-u))*f)
        }
      }
    }
  }
}
