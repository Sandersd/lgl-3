import {STEP,clamp} from './physics.js'

const {hypot,min,max,abs}=Math
const copy=w=>({a:{...w.a},b:{...w.b},heat:w.heat})
const length=w=>hypot(w.b.x-w.a.x,w.b.y-w.a.y)
const limit=5

function distance(w,x,y){
  const dx=w.b.x-w.a.x,dy=w.b.y-w.a.y
  const k=clamp(((x-w.a.x)*dx+(y-w.a.y)*dy)/(dx*dx+dy*dy||1),0,1)
  return hypot(x-w.a.x-k*dx,y-w.a.y-k*dy)
}

export class Wires{
  constructor(note=()=>{}){
    this.note=note
    this.clear()
  }
  clear(){
    this.lines=[]
    this.draft=null
    this.contacts=new WeakMap()
  }
  start(x,y){this.draft={a:{x,y},b:{x,y},heat:1}}
  move(x,y){if(this.draft)this.draft.b={x,y}}
  cancel(){this.draft=null}
  finish(world,rig){
    const w=this.draft
    this.cancel()
    if(!w)return false
    for(const p of [w.a,w.b]){
      p.x=clamp(p.x,0,world.w);p.y=clamp(p.y,0,world.h)
    }
    if(length(w)<.48){
      let best=-1,r=max(.4,13/(rig?.unit||36))
      for(let i=0;i<this.lines.length;i++){
        const d=distance(this.lines[i],w.a.x,w.a.y)
        if(d<=r){r=d;best=i}
      }
      if(best<0)return false
      this.lines.splice(best,1)
      return 'removed'
    }
    if(this.lines.length>=limit)this.lines.shift()
    this.lines.push(w)
    this._scan(w,world,rig,0,true)
    return 'added'
  }
  save(){return this.lines.map(copy)}
  restore(saved=[]){
    this.clear()
    this.lines=saved.slice(-limit).filter(w=>length(w)>0).map(copy)
  }
  resize(sx,sy){
    for(const w of [...this.lines,this.draft]){
      if(!w)continue
      for(const p of [w.a,w.b]){p.x*=sx;p.y*=sy}
    }
    this.contacts=new WeakMap()
  }
  step(world,dt=STEP,rig){
    if(dt<=0)return
    for(const w of this.lines){
      w.heat*=Math.exp(-7*dt)
      this._scan(w,world,rig,dt,false)
    }
  }
  _scan(w,world,rig,dt,drawn){
    let strands=this.contacts.get(w)
    if(!strands){strands=new WeakMap();this.contacts.set(w,strands)}
    const d=rig?.d??world.h*.79,ex=rig?.ex??world.w*.5,ey=rig?.ey??world.h*.766
    const ax=ex-w.a.x,ay=ey-w.a.y
    const len=length(w),tx=(w.b.x-w.a.x)/len,ty=(w.b.y-w.a.y)/len
    for(const chain of world.chains){
      if(chain.debris)continue
      let strand=strands.get(chain)
      if(!strand){
        strand={cooldown:0,history:new WeakMap()}
        strands.set(chain,strand)
      }
      strand.cooldown=max(0,strand.cooldown-dt)
      let winner=-1,at=Infinity,power=0,lastS,lastH
      const nodes=chain.nodes
      for(let i=0;i<nodes.length;i++){
        const p=nodes[i]
        const k=d/(d+p.z),x=ax+(p.x-ex)*k,y=ay+(p.y-ey)*k
        // s runs along the finite wire. h is signed distance across it.
        const s=x*tx+y*ty,h=y*tx-x*ty
        let old=strand.history.get(p)
        if(!old){
          old={side:0}
          strand.history.set(p,old)
        }else{
          // Project both ends of the motion through today's camera so a
          // change of viewpoint never plucks a stationary link.
          const k0=d/(d+old.z),x0=ax+(old.x-ex)*k0,y0=ay+(old.y-ey)*k0
          const h0=y0*tx-x0*ty
          if(old.side*h0>0&&old.side*h<=0){
            old.side=0
            // Intersect the swept path, including links fast enough to jump
            // across the entire beam between two simulation ticks.
            const s0=x0*tx+y0*ty,u=h0/(h0-h),cross=s0+(s-s0)*u
            const v=abs(h-h0)/dt
            if(cross>=0&&cross<=len&&v>.09&&v>power){
              winner=i;at=cross;power=v
            }
          }
        }
        // A link has to exit a small band before it earns a return stroke.
        if(abs(h)>.035+.13*k)old.side=Math.sign(h)
        old.x=p.x;old.y=p.y;old.z=p.z
        if(drawn){
          // Catch a newly drawn line between two interlocked ring centers
          // as well as a line drawn directly over the body of one ring.
          if(s>=0&&s<=len&&s<at&&abs(h)<.22*k){winner=i;at=s}
          if(i&&lastH*h<0){
            const u=lastH/(lastH-h),cross=lastS+(s-lastS)*u
            if(cross>=0&&cross<=len&&cross<at){winner=u<.5?i-1:i;at=cross}
          }
          lastS=s;lastH=h
        }
      }
      // Share the cooldown across adjacent links of this strand only.
      if(winner>=0&&!strand.cooldown){
        strand.cooldown=.145
        w.heat=1
        this.note(chain,winner,Math.round(13*at/len),drawn?.6:clamp(.22+power/22,.24,1),w)
      }
    }
  }
}
