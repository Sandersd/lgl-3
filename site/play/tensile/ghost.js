import {impulse} from './strings.js'
import {clamp} from './physics.js'

// A second player. Every hit uses the live link position in front of the
// player. It alternates registers and leaves rests for manual strokes.
const pattern=[
  [0,0,.32],[3,1,.52],[4,2,.7],[7,0,.81],[9,2,.52],[10,1,.31],[12,0,.14],
  [16,2,.33],[18,0,.56],[19,1,.32],[22,2,.73],[24,1,.86],[27,0,.49],[30,2,.21]
]
const beat=.161,period=32*beat
const {hypot,sin,cos,PI}=Math
export class Ghost{
  constructor(bow){this.bow=bow;this.reset()}
  reset(){
    this.enabled=false;this.target=null;this.ink=[]
    this.clock=this.prevTime=this.nextTime=this.index=0
    this.x=this.y=0
  }
  play(world){
    this.reset()
    this.enabled=true;this.x=world.w*.5;this.y=world.h*.2
    this._aim(world)
  }
  _aim(world){
    const c=world.chains.filter(s=>!s.debris&&s.nodes.length>2)
    if(!c.length){this.target=null;return}
    const cycle=Math.floor(this.index/pattern.length),k=this.index%pattern.length
    const [time,layer,raw]=pattern[k]
    const t=cycle%2?1-raw:raw
    const chain=c[(layer+cycle)%c.length]
    const i=clamp(Math.round((chain.nodes.length-1)*t),1,chain.nodes.length-2)
    this.target={chain,i,p:chain.nodes[i],degree:clamp(Math.round(10*t+layer),0,13)}
    this.prevTime=this.clock;this.startX=this.x;this.startY=this.y
    this.nextTime=.55+time*beat+cycle*period
  }
  step(world,dt,rig){
    if(!this.enabled)return
    this.clock+=dt
    const aim=this.target
    if(!aim||!world.chains.includes(aim.chain)||aim.p!==aim.chain.nodes[aim.i]){
      this._aim(world)
      if(!this.target){this.reset();return}
      return
    }
    const {p,chain,i,degree}=aim
    const t=clamp((this.clock-this.prevTime)/Math.max(.001,this.nextTime-this.prevTime),0,1)
    const f=t*t*(3-2*t),s=sin(PI*t)
    const k=rig.d/(rig.d+p.z)
    const dx=rig.ex+(p.x-rig.ex)*k-this.startX,dy=rig.ey+(p.y-rig.ey)*k-this.startY
    const x=clamp(this.startX+dx*f+s*1.4*cos(this.index*2.71),.11,world.w-.11)
    const y=clamp(this.startY+dy*f-s*(1+.55*sin(this.index)),.11,world.h-.11)
    this.x=x;this.y=y
    this.ink.push({x,y})
    if(this.ink.length>40)this.ink.shift()
    if(t>=1){
      const power=impulse(chain,i,dx,dy+1.34,6+8*(this.index%3===0)+4*sin(this.index)**2)
      this.bow.hit(chain,i,power,degree,true)
      this.index++;this._aim(world)
    }
  }
  draw(ctx,unit,quiet){
    if(!this.enabled)return
    ctx.save()
    ctx.globalCompositeOperation='lighter';ctx.lineCap='round'
    const x=this.x*unit,y=this.y*unit
    if(!quiet)for(let a=-1;a<=1;a++){
      const n=this.ink.length
      for(let j=1;j<n;j++){
        const p=this.ink[j-1],q=this.ink[j],u=j/n
        const dx=unit*a*.15*sin(u*PI)*cos(6*u+this.clock*12)
        const dy=unit*a*.34*sin(u*PI)*sin(6*u+this.clock*12)
        ctx.beginPath();ctx.moveTo(p.x*unit+dx,p.y*unit+dy);ctx.lineTo(q.x*unit+dx,q.y*unit+dy)
        ctx.strokeStyle=a===0?'#e3baff':'#9162ff';ctx.lineWidth=a?1.6:4.1*u
        ctx.globalAlpha=u*u*.82;ctx.stroke()
      }
    }
    ctx.globalAlpha=1
    const r=clamp(unit*.24,8,15)
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r*4)
    gradient.addColorStop(0,'#efe4ff');gradient.addColorStop(.14,'#d690ffba')
    gradient.addColorStop(.48,'#9656ff62');gradient.addColorStop(1,'#8265ff00')
    ctx.fillStyle=gradient;ctx.fillRect(x-4*r,y-4*r,8*r,8*r)
    ctx.translate(x,y)
    ctx.beginPath();ctx.arc(0,0,r,-PI,0)
    ctx.lineTo(r,r*.88);ctx.lineTo(.5*r,.58*r);ctx.lineTo(0,r);ctx.lineTo(-r*.5,r*.58);ctx.lineTo(-r,.9*r);ctx.closePath()
    ctx.fillStyle='#f9eaff';ctx.fill()
    ctx.globalCompositeOperation='source-over'
    for(const a of [-1,1]){
      ctx.beginPath();ctx.ellipse(a*r*.36,-r*.05,.124*r,.25*r,0,0,2*PI);ctx.fillStyle='#331858';ctx.fill()
    }
    ctx.restore()
  }
}
