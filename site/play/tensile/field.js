import {push,clamp} from './physics.js'

const {hypot,min,max,abs,exp}=Math
const ease=(k,t)=>1-exp(-k*t)

// World-space magnetic well. The projected distance controls who feels
// the field. Actual XYZ positions drive the forces, including the lift.
export class Flux {
  constructor(){
    this.x=this.y=this.phase=0
    this.cancel()
  }
  cancel(){
    this.held=false
    this.power=this.spin=this.wave=this.age=0
    this.radius=0
    this.vx=this.vy=0
    this.sent=null
  }
  start(x,y){
    this.cancel()
    this.x=this.tx=this.cx=x
    this.y=this.ty=this.cy=y
    this.held=true
    this.radius=3.4
    this.power=.57
  }
  move(x,y){
    if(this.held){this.tx=x;this.ty=y}
  }
  release(){
    if(!this.held)return
    this.held=false
    this.sent=new Set()
    this.charge=this.power
    this.age=0
  }
  step(world,dt=1/120,rig){
    if(!this.power||dt<=0)return
    this.age+=dt
    this.x=clamp(this.x,.46,world.w-.46);this.y=clamp(this.y,.46,world.h-.46)
    if(this.held){
      // A short velocity history and a slower center estimate distinguish
      // circling from straight pulls, without relying on input event rate.
      const dx=clamp(this.tx,.46,world.w-.46)-this.x,dy=clamp(this.ty,.46,world.h-.46)-this.y
      const k=min(ease(44,dt),dt*55/max(.001,hypot(dx,dy)))
      this.x+=k*dx;this.y+=k*dy
      this.vx+=(dx*k/dt-this.vx)*ease(24,dt)
      this.vy+=(dy*k/dt-this.vy)*ease(24,dt)
      const rx=this.x-this.cx,ry=this.y-this.cy
      this.cx+=rx*ease(4.3,dt);this.cy+=ry*ease(4.3,dt)
      const spin=clamp((rx*this.vy-ry*this.vx)/(.39+rx*rx+ry*ry)/6,-1,1)
      this.spin+=(spin-this.spin)*ease(abs(spin)>.08?15:3.5,dt)
      this.power=1-.43*exp(-this.age*8)
      this.radius=clamp(min(world.w,world.h)*.48,5.8,9)*(.6+.4*this.power)
    }else{
      this.wave+=dt*22
      this.power=this.charge*max(0,1-this.wave/(this.radius+1.4))
      if(!this.power){this.cancel();return}
    }
    this.phase+=(1.2+this.spin*8)*dt
    const d=rig?.d??world.h*.79,ex=rig?.ex??world.w*.5,ey=rig?.ey??world.h*.766
    for(const chain of world.chains){
      if(chain.debris)continue
      for(const p of chain.nodes){
        if(p.lock)continue
        const z=p.z,pr=d/(d+z)
        const dx=(p.x-ex)*pr+(ex-this.x),dy=(p.y-ey)*pr+(ey-this.y)
        const r=hypot(dx,dy)
        if(r>this.radius)continue
        const f=1-(r/this.radius)**2
        const w=f*f
        if(this.held){
          // Center well with a small soft core. Circling enlarges the core
          // and transfers tangential momentum rather than piling links up.
          const a=(p.x-this.x),b=(p.y-this.y),len=max(.15,hypot(a,b))
          const core=.75+.79*abs(this.spin)
          const pull=clamp((len-core)*86,-64,194)
          const swirl=this.spin*168
          const drag=10.5
          const fx=(-pull*a-swirl*b)/len+drag*(.59*this.vx-(p.x-p.ox)/dt)
          const fy=(-pull*b+swirl*a)/len+drag*(.59*this.vy-(p.y-p.oy)/dt)-11.28*world.gravity
          const fz=clamp((.64-z)*155,-345,74)-11.7*(z-p.oz)/dt-48*world.gravity
          const gain=w*this.power*dt*min(1,460/max(.01,hypot(fx,fy,fz)))
          push(p,fx*gain,fy*gain,fz*gain)
          p.heat=max(p.heat,w*this.power*(.47+.34*abs(this.spin)))
        }else if(r<this.wave&&!this.sent.has(p)){
          // A single shock per link, even if it crosses the wavefront twice.
          this.sent.add(p)
          const a=dx/max(.25,r),b=dy/max(.25,r),s=.74*this.spin
          const amplitude=(.25+.75*this.charge)*w
          push(p,amplitude*(17*(a-b*s)+.63*this.vx),
            amplitude*(17*(b+a*s)+.63*this.vy),amplitude*15)
          p.heat=max(p.heat,amplitude)
        }
      }
    }
  }
}
