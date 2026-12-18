import {clamp,STEP} from './physics.js'

const {hypot,min,max}=Math
const speed=34
const gap=(a,b)=>hypot(a.x-b.x,a.y-b.y)
const pinOn=(c,p)=>!c.debris&&(c.nodes[0]===p||c.closed&&c.nodes.at(-1)===p)
const place=(p,x,y)=>{p.x=p.ox=x;p.y=p.oy=y;p.z=p.oz=.28}
const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k})

// Keep corners and changes of speed in long takes. At each pass compare
// every other sample with where its neighbors would put it at that time.
function compact(t){
  if(t.points.length<640)return
  const p=t.points,errors=[]
  for(let i=1;i<p.length-1;i+=2){
    const a=p[i-1],b=p[i+1],k=(p[i].t-a.t)/(b.t-a.t)
    errors.push([gap(p[i],mix(a,b,k)),i])
  }
  const skip=new Set(errors.sort((a,b)=>a[0]-b[0]).slice(0,180).map(e=>e[1]))
  t.points=p.filter((_,i)=>!skip.has(i))
}
function sample(t){
  const p=t.points
  let a=0,b=p.length-1
  while(b-a>1){
    const i=(a+b)>>1
    if(p[i].t<t.position)a=i
    else b=i
  }
  return mix(p[a],p[b],(t.position-p[a].t)/(p[b].t-p[a].t))
}
function append(t,p,dt){
  const last=t.points.at(-1),d=gap(last,p)
  t.length+=d
  t.points.push({x:p.x,y:p.y,t:last.t+max(dt,d/speed)})
  compact(t)
}
function reach(c,p,target){
  if(!c.closed)return target
  const q=c.nodes[0]===p?c.nodes.at(-1):c.nodes[0]
  return mix(q,target,min(1,.974*(c.nodes.length-1)/(gap(q,target)||1)))
}

export class Motors {
  constructor(turn=()=>{}){
    this.turn=turn
    this.tracks=new Map()
    this.clear()
  }
  clear(){
    this.tracks.clear()
    this.recording=this.previous=null
  }
  stop(pin){
    if(pin===this.recording)this.recording=this.previous=null
    return this.tracks.delete(pin)
  }
  cancel(){
    if(!this.recording)return
    if(this.previous)this.tracks.set(this.recording,this.previous)
    else this.tracks.delete(this.recording)
    this.recording=this.previous=null
  }
  start(world,pin,x,y){
    this.cancel()
    const c=world.chains.find(c=>pinOn(c,pin))
    if(!c||!pin.lock)return false
    // Resolve an in-flight pin exactly as a manual grab does.
    if(c.attach){place(c.nodes.at(-1),c.attach.x,c.attach.y);c.attach=null}
    this.previous=this.tracks.get(pin)
    this.recording=pin
    this.dx=pin.x-x;this.dy=pin.y-y;this.elapsed=0
    this.tracks.set(pin,{points:[{x:pin.x,y:pin.y,t:0}],length:0,closed:false,position:0,dir:1,delay:0})
    return true
  }
  move(world,x,y){
    const pin=this.recording
    if(!pin)return
    const c=world.chains.find(c=>pinOn(c,pin))
    if(!c||!pin.lock){this.stop(pin);return}
    const t=this.tracks.get(pin)
    const target=reach(c,pin,world.bounds(x+this.dx,y+this.dy))
    if(gap(t.points.at(-1),target)<(t.points.length===1?.15:.022))return
    // Time comes from simulation ticks. Preserve deliberate pauses between
    // strokes without adding a dead beat while the user first grabs a pin.
    let dt=this.elapsed
    if(dt>.1){
      if(t.points.length>1)append(t,t.points.at(-1),dt-.025)
      dt=.025
    }
    append(t,target,dt)
    this.elapsed=0
  }
  finish(world){
    const p=this.recording
    if(!p)return false
    const t=this.tracks.get(p)
    this.recording=this.previous=null
    if(!p.lock||!world.chains.some(c=>pinOn(c,p))||t.points.length<2){
      this.stop(p)
      return false
    }
    const start=t.points[0],end=t.points.at(-1),distance=gap(start,end)
    t.closed=t.length>1.8&&distance<min(.68,t.length*.13)
    if(t.closed&&distance>.0001)append(t,start,max(.016,distance/18))
    const duration=t.points.at(-1).t
    const scale=max(1+min(STEP,this.elapsed)/duration,(t.closed?.48:.24)/duration)
    if(scale>1)for(const q of t.points)q.t*=scale
    // If a whole stroke arrived between two ticks, play it forward first.
    // Otherwise catch the release point before reversing an open stroke.
    if(gap(p,start)>.08){
      t.delay=gap(p,t.points.at(-1))/speed
      if(!t.closed){t.position=duration*scale;t.dir=-1}
    }
    return true
  }
  _goal(world,p,t,dt){
    if(!t)return p
    let q
    if(this.recording===p){
      this.elapsed+=dt
      q=t.points.at(-1)
    }else{
      const duration=t.points.at(-1).t
      const wait=min(dt,t.delay)
      t.delay-=wait
      t.position+=t.dir*(dt-wait)
      if(t.dir>0&&t.position>=duration||t.dir<0&&t.position<=0){
        if(t.closed)t.position-=duration
        else{
          t.position=t.position<=0?-t.position:2*duration-t.position
          t.dir=-t.dir
        }
        this.turn(p,clamp(.22+t.length/(duration*32),.24,1))
      }
      q=sample(t)
    }
    return world.bounds(q.x,q.y)
  }
  step(world,dt=STEP){
    if(!this.tracks.size||dt<=0)return
    let seen=0
    for(const c of world.chains){
      if(c.debris)continue
      const a=c.nodes[0],b=c.nodes.at(-1)
      const left=a.lock&&this.tracks.get(a),right=c.closed&&b.lock&&this.tracks.get(b)
      if(!left&&!right)continue
      seen+=Number(!!left)+Number(!!right)
      if(c.attach||world.drag?.c===c)continue
      let u=this._goal(world,a,left,dt),v=this._goal(world,b,right,dt)
      // Project two moving goals together. A common interpolation factor
      // keeps every intermediate span feasible, even with competing motors.
      if(c.closed){
        const shrink=1-.974*(c.nodes.length-1)/(gap(u,v)||1)
        if(shrink>0){
          const k=shrink/(left&&right?2:1),old=u
          if(left)u=mix(u,v,k)
          if(right)v=mix(v,old,k)
        }
      }
      const k=min(1-Math.exp(-83*dt),speed*dt/max(.001,gap(a,u),gap(b,v)))
      if(left)place(a,a.x+(u.x-a.x)*k,a.y+(u.y-a.y)*k)
      if(right)place(b,b.x+(v.x-b.x)*k,b.y+(v.y-b.y)*k)
    }
    // Split and weld preserve surviving pins by identity. Attach sometimes
    // replaces the nodes. Only scan for invalid references after a mismatch.
    if(seen!==this.tracks.size)for(const p of this.tracks.keys()){
      if(!p.lock||!world.chains.some(c=>pinOn(c,p)))this.stop(p)
    }
  }
  save(world){
    const saved=[]
    world.chains.filter(c=>!c.debris).forEach((c,index)=>{
      for(const end of c.closed?[0,1]:[0]){
        const pin=end?c.nodes.at(-1):c.nodes[0]
        const t=pin===this.recording?this.previous:this.tracks.get(pin)
        if(t)saved.push({index,end,...t,points:t.points.map(p=>({...p}))})
      }
    })
    return saved
  }
  restore(world,saved=[]){
    this.clear()
    const chains=world.chains.filter(c=>!c.debris)
    for(const {index,end,...t} of saved){
      const c=chains[index]
      if(!c||end&&!c.closed||t.points.length<2)continue
      this.tracks.set(end?c.nodes.at(-1):c.nodes[0],{...t,points:t.points.map(p=>({...p}))})
    }
  }
  resize(sx,sy){
    if(this.recording){this.dx*=sx;this.dy*=sy}
    for(const t of [...this.tracks.values(),this.previous]){
      if(!t)continue
      t.length=0
      for(let i=0;i<t.points.length;i++){
        const p=t.points[i]
        p.x*=sx;p.y*=sy
        if(i)t.length+=gap(p,t.points[i-1])
      }
    }
  }
}
