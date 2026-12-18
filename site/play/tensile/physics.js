// Positions are measured in link pitches. z = 0 is the glass, +z points
// into the chamber. The fixed step keeps the same material on slow displays.
export const STEP=1/120
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const {sin,cos,PI,sqrt,hypot,abs,min,max,round}=Math
export function point(x,y,z=0,tone=0){
  return {x,y,z,ox:x,oy:y,oz:z,tone,lock:0,heat:0}
}
export function dist(a,b){return hypot(a.x-b.x,a.y-b.y,a.z-b.z)}
export function push(p,x,y,z){
  if(p.lock)return
  p.ox-=x*STEP;p.oy-=y*STEP;p.oz-=z*STEP
}
function pin(p,x,y,z=.28){
  p.lock=1;p.x=p.ox=x;p.y=p.oy=y;p.z=p.oz=z
}
function move(p,x,y,z){p.x+=x;p.y+=y;p.z+=z;p.ox+=x;p.oy+=y;p.oz+=z}
function constrain(a,b,len,limit=false){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const d2=x*x+y*y+z*z
  if(d2<1e-10||(limit&&d2>=len*len))return
  const k=(1-len/sqrt(d2))/(2-a.lock-b.lock||1)
  if(!a.lock){a.x+=x*k;a.y+=y*k;a.z+=z*k}
  if(!b.lock){b.x-=x*k;b.y-=y*k;b.z-=z*k}
}
const span=(a,b)=>hypot(b.x-a.x,b.y-a.y)
function create(nodes,closed){
  nodes[0].lock=1
  nodes[nodes.length-1].lock=closed?1:0
  return {nodes,closed,load:0,stress:0,pulses:[],attach:null,slide:0}
}
function limitPoint(p,maxX,maxY,deep){
  if(p.lock)return 0
  const x=clamp(p.x,.46,maxX-.46),y=clamp(p.y,.46,maxY-.46),z=clamp(p.z,.26,deep-.44)
  let impulse=0
  if(x!==p.x){impulse+=abs(p.x-p.ox);p.ox=x+.31*(p.x-p.ox);p.x=x}
  if(y!==p.y){impulse+=abs(p.y-p.oy);p.oy=y+.31*(p.y-p.oy);p.y=y}
  if(z!==p.z){
    impulse+=abs(p.z-p.oz)
    p.oz=z+.22*(p.z-p.oz);p.z=z
    if(z>.5){p.ox+=(p.x-p.ox)*.12;p.oy+=(p.y-p.oy)*.12}
  }
  return impulse
}

export class Chamber {
  constructor(width,height,emit=()=>{}){
    this.w=width;this.h=height;this.emit=emit
    this.chains=[];this.pending=null;this.drag=null
    this.gravity=1;this.strength=.065;this.length=1;this.time=0
    this.tick=0;this.gx=0;this.gy=0
    this.nextHit=0;this.pairs=[]
    this.deep=Math.max(14,height*.97)
  }
  get count(){let n=0;for(const c of this.chains)n+=c.nodes.length;return n}
  clear(){this.chains=[];this.pending=null;this.drag=null;this.pairs=[]}
  bounds(x,y){
    return {x:clamp(x,.83,this.w-.83),y:clamp(y,.83,this.h-.83),z:.28}
  }
  resize(w,h){
    const sx=w/this.w,sy=h/this.h
    this.w=w;this.h=h;this.deep=Math.max(14,h*.97)
    this.release()
    for(const c of this.chains){
      const a=c.nodes[0],b=c.nodes.at(-1)
      const startX=a.x,startY=a.y
      const left=this.bounds(a.x*sx,a.y*sy),right=this.bounds(b.x*sx,b.y*sy)
      const dx=left.x-startX,dy=left.y-startY
      for(const p of c.nodes)move(p,dx,dy,0)
      if(c.closed){
        const k=min(1,(c.nodes.length-1)*.974/(span(left,right)||1))
        const x=left.x+(right.x-left.x)*k,y=left.y+(right.y-left.y)*k
        const u=x-b.x,v=y-b.y
        c.nodes.forEach((p,i)=>move(p,u*i/(c.nodes.length-1),v*i/(c.nodes.length-1),0))
        pin(b,x,y)
      }
      c.attach=null
    }
  }
  demo(ax,ay,bx,by,slack,tone,sway=1){
    const a=this.bounds(ax*this.w,ay*this.h),b=this.bounds(bx*this.w,by*this.h)
    const n=Math.max(7,round(span(a,b)*slack))
    // Arc-length sampling of a bowed starting pose.
    let lo=0,hi=n
    const samples=[],lens=[0]
    for(let it=0;it<14;it++){
      const depth=(lo+hi)*.5
      for(let i=0;i<=180;i++){
        const f=i/180,t=PI*f,u=sin(t)*depth
        samples[i]={x:a.x+(b.x-a.x)*f+.05*sway*u*cos(t),y:a.y+(b.y-a.y)*f+.29*u,z:.28+.96*u}
        if(i)lens[i]=lens[i-1]+dist(samples[i],samples[i-1])
      }
      if(lens[180]<n)lo=depth
      else hi=depth
    }
    let j=1
    const nodes=[]
    for(let i=0;i<=n;i++){
      const len=lens[180]*i/n
      while(j<180&&lens[j]<len)j++
      const f=(len-lens[j-1])/(lens[j]-lens[j-1])
      const p=samples[j-1],q=samples[j]
      const item=point(p.x+f*(q.x-p.x),p.y+f*(q.y-p.y),p.z+f*(q.z-p.z),tone)
      push(item,0,sway*3.2*sin(PI*i/n),0)
      nodes.push(item)
    }
    const c=create(nodes,true)
    this.chains.push(c)
    return c
  }
  drop(x,y,tone){
    const a=this.bounds(x,y)
    const n=clamp(round(min(this.w,this.h)*.78*this.length),6,31)
    const nodes=[point(a.x,a.y,.28,tone)]
    const sign=a.x>this.w*.5?-1:1,down=a.y>this.h*.68?-1:1
    const offset=clamp(min(sign>0?this.w-a.x:a.x,down>0?this.h-a.y:a.y)/n,.08,.67)
    const dx=.674*offset*sign,dy=.72*offset*down,dz=sqrt(1-dx*dx-dy*dy)
    for(let i=1;i<=n;i++){
      const p=point(a.x+i*dx,a.y+i*dy,min(.28+i*dz,this.deep-.52),tone)
      push(p,sign*(.75+3*i/n),-down*4*i/n,3*i/n)
      nodes.push(p)
    }
    const c=create(nodes,false)
    this.chains.push(c);this.pending=c
    this.emit('pin',nodes[0],.84)
    return c
  }
  // Feed extra links through the second pin only during placement. Once
  // attached, the amount of metal stays fixed until a cut or a weld.
  attach(chain,x,y){
    if(chain.closed||!this.chains.includes(chain))return
    const end=this.bounds(x,y),nodes=chain.nodes,a=nodes[0],b=nodes.at(-1)
    const d=span(a,end)
    const more=max(0,Math.ceil(d*1.12+1)-nodes.length+1)
    if(more){
      const count=nodes.length+more
      const old=nodes.slice()
      nodes.length=0
      for(let i=0;i<count;i++){
        const f=i*(old.length-1)/(count-1),k=min(old.length-2,Math.floor(f)),u=f-k
        const p=old[k],q=old[k+1]
        nodes.push(point(p.x+(q.x-p.x)*u,p.y+(q.y-p.y)*u,p.z+(q.z-p.z)*u,p.tone))
      }
      pin(nodes[0],a.x,a.y)
    }
    const tail=nodes.at(-1)
    tail.lock=1
    chain.attach={x:end.x,y:end.y,z:0,start:{x:b.x,y:b.y,z:b.z},age:0,duration:clamp(dist(b,end)*.022,.27,.62)}
    chain.closed=true;chain.stress=chain.load=0
    this.pending=null
    this.emit('pin',end,.94)
  }
  beginDrag(c,index){
    if(!this.chains.includes(c))return
    if(c.attach){
      pin(c.nodes.at(-1),c.attach.x,c.attach.y)
      c.attach=null
    }
    const p=c.nodes[index]
    this.drag={c,index,p,anchored:!!p.lock,x:p.x,y:p.y,z:p.z,rawX:p.x,rawY:p.y,dx:0,dy:0,dz:0,speed:0}
    p.lock=1
  }
  dragTo(x,y,z){
    const d=this.drag
    if(!d)return
    const t=this.bounds(x,y)
    d.rawX=x;d.rawY=y
    d.x=t.x;d.y=t.y;d.z=d.anchored?.28:clamp(z,.34,this.deep-.46)
    if(!d.anchored&&!d.c.closed){
      const a=d.c.nodes[0],f=min(1,.996*d.index/(dist(a,d)||1))
      d.x=a.x+(d.x-a.x)*f
      d.y=a.y+(d.y-a.y)*f
      d.z=a.z+(d.z-a.z)*f
    }
  }
  release(quiet=false){
    const d=this.drag
    if(!d)return
    if(!d.anchored){
      d.p.lock=0
      const k=.65*min(1,26*STEP/(d.speed||1))
      push(d.p,d.dx*k/STEP,d.dy*k/STEP,d.dz*k/STEP)
      if(!quiet)this.emit('pluck',d.p,.3+min(.69,d.c.load+d.speed))
    }
    this.drag=null
  }
  split(c,link,force=false){
    if(!c.closed||!this.chains.includes(c)||c.nodes.length<4)return false
    if(this.drag?.c===c)this.release(true)
    const nodes=c.nodes
    if(c.attach)pin(nodes.at(-1),c.attach.x,c.attach.y)
    const k=clamp(round(link),1,nodes.length-3)
    const l=nodes.slice(0,k+1),r=nodes.slice(k+1).reverse()
    const p=l.at(-1),q=r.at(-1)
    const pointOfBreak=point((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,p.tone)
    const f=(force?17:6)/(dist(p,q)||1)
    for(const side of [l,r]){
      const s=side===l?f:-f
      for(let i=1;i<side.length;i++){
        const u=i/(side.length-1)
        const a=side[i]
        a.ox=a.x;a.oy=a.y;a.oz=a.z;a.heat=force?u**4:0
        push(a,(p.x-q.x)*s*u,(p.y-q.y)*s*u+sin(i*.87)*2,5*u)
      }
    }
    this.chains.splice(this.chains.indexOf(c),1,create(l,false),create(r,false))
    this.emit(force?'snap':'cut',pointOfBreak,force?1:.65)
    return true
  }
  cut(c,link){
    if(c.closed)return this.split(c,link)
    if(c.nodes.length<3)return false
    const k=clamp(round(link),1,c.nodes.length-2)
    this.release(true)
    const part=c.nodes.splice(k+1)
    this.emit('cut',c.nodes.at(-1),.62)
    // A trimmed free piece falls to the floor and fades out.
    this.chains.push({...create(part,false),debris:1.28})
    part[0].lock=0
    return true
  }
  weld(a,b){
    if(a===b||a.closed||b.closed||a.debris||b.debris||!this.chains.includes(a)||!this.chains.includes(b))return false
    this.release()
    const left=a.nodes,right=b.nodes.slice().reverse()
    const d=span(left[0],right.at(-1))
    const bridge=max(0,Math.ceil(d*1.09)-(left.length+right.length-1))
    const p=left.at(-1),q=right[0],middle=point((p.x+q.x)*.5,(p.y+q.y)*.5,(p.z+q.z)*.5,p.tone)
    const nodes=[...left]
    for(let i=1;i<=bridge;i++){
      const f=i/(bridge+1)
      nodes.push(point(p.x+(q.x-p.x)*f,p.y+(q.y-p.y)*f,p.z+(q.z-p.z)*f,p.tone))
    }
    nodes.push(...right)
    const c=create(nodes,true)
    // Keep the original links, close the open joint over a short time.
    c.seam={start:left.length-1,steps:bridge+1,age:0,initial:dist(p,q)}
    this.chains=this.chains.filter(k=>k!==a&&k!==b)
    this.chains.push(c)
    this.pending=null;this.emit('weld',middle,.85)
    return true
  }
  pulse(c,i=0,power=1){
    if(!c||c.debris)return
    const dir=c.nodes[i].y>this.h*.5?-1:1
    c.pulses.push({i,t:0,power,dir})
    if(c.pulses.length>4)c.pulses.shift()
    this.emit('pulse',c.nodes[i],power)
  }
  _load(c){
    const n=c.nodes.length-1,a=c.nodes[0],b=c.nodes[n],d=this.drag
    let ratio=0,k=round(n*.5)
    if(d?.c===c&&!c.attach&&!c.seam){
      if(d.anchored&&c.closed){
        ratio=dist(a,b)/n
        const other=d.index===0?b:a
        const over=(abs(d.x-d.rawX)+abs(d.y-d.rawY))*.52
        ratio+=over*clamp((dist(d.p,other)-n*.65)/(n*.35),0,1)/n
      }else if(!d.anchored){
        const u=dist(a,d.p)/max(1,d.index)
        const v=c.closed?dist(b,d.p)/max(1,n-d.index):0
        ratio=max(u,v)
        k=u>v?d.index*.56:d.index+(n-d.index)*.45
        if(min(d.index,n-d.index)<3)ratio*=.85
        if(!c.closed)ratio=min(.995,ratio)
      }
    }
    const load=clamp((ratio-.88)/(.12+this.strength),0,1)
    c.load+=(load-c.load)*.36
    c.stress=ratio>1+this.strength?c.stress+STEP:0
    if(c.closed&&c.stress>=.016){this.split(c,k,true);return true}
    return false
  }
  _pairs(){
    const pairs=this.pairs
    pairs.length=0
    // Broad phase bins are slightly wider than a link. Nearby centers on
    // different strands collide. Direct neighbors deliberately interlock.
    const map=new Map()
    for(const c of this.chains){
      const nodes=c.nodes
      for(let i=0;i<nodes.length;i++){
        const p=nodes[i]
        const key=Math.floor(p.x)+128*Math.floor(p.y)+16384*Math.floor(p.z)
        for(let a=-16384;a<=16384;a+=16384)for(let b=-128;b<=128;b+=128)for(let k=-1;k<=1;k++){
          const set=map.get(key+a+b+k)
          if(!set)continue
          for(const q of set){
            if(q===nodes[i-1]||q===nodes[i-2])continue
            const x=p.x-q.x,y=p.y-q.y,z=p.z-q.z
            if(x*x+y*y+z*z<1)pairs.push(p,q)
          }
        }
        if(map.has(key))map.get(key).push(p)
        else map.set(key,[p])
      }
    }
  }
  step(dt=STEP){
    this.time+=dt;this.tick++
    const g=48*this.gravity*dt*dt
    const d=this.drag
    if(d){
      const {p}=d
      const x=d.x-p.x,y=d.y-p.y,z=d.z-p.z
      const w=min(.52,.64/(hypot(x,y,z)||1))
      d.dx=x*w;d.dy=y*w;d.dz=z*w
      d.speed=hypot(d.dx,d.dy,d.dz)
      pin(p,p.x+d.dx,p.y+d.dy,p.z+d.dz)
    }
    let loud=0,strike=null
    for(let ci=this.chains.length-1;ci>=0;ci--){
      const c=this.chains[ci],nodes=c.nodes
      if(c.debris){
        c.debris-=dt
        if(c.debris<=0){this.chains.splice(ci,1);continue}
      }
      if(c.attach){
        const a=c.attach
        a.age+=dt
        const u=min(1,a.age/a.duration),s=u*u*(3-2*u)
        pin(nodes.at(-1),a.start.x+(a.x-a.start.x)*s,a.start.y+(a.y-a.start.y)*s,a.start.z+(.28-a.start.z)*s)
        if(u===1)c.attach=null
      }
      if(c.seam){
        c.seam.age+=dt
        if(c.seam.age>.32)c.seam=null
      }
      if(this._load(c))continue
      for(const p of nodes){
        p.heat*=.94
        if(p.lock)continue
        const x=p.x-p.ox,y=p.y-p.oy,z=p.z-p.oz
        const drag=min(.996,.46/(sqrt(x*x+y*y+z*z)||1))
        p.ox=p.x;p.oy=p.y;p.oz=p.z
        p.x+=x*drag+this.gx*g
        p.y+=y*drag+(.235+this.gy)*g
        p.z+=z*drag+g
      }
      for(const wave of c.pulses){
        const old=wave.t;wave.t+=dt*36
        for(let i=0;i<nodes.length;i++){
          const dist=Math.abs(i-wave.i)
          if(dist+.1>=old&&dist+.1<wave.t){
            const p=nodes[i]
            p.heat=1
            const f=wave.power*(1-.45*dist/nodes.length)
            push(p,5.5*f,9*f*wave.dir,-8*f)
          }
        }
      }
      if(c.pulses.length&&c.pulses[0].t>nodes.length)c.pulses.shift()
    }
    this._pairs()
    const iterations=this.drag?23:13
    for(let it=0;it<iterations;it++){
      const reverse=(it+this.tick)&1
      for(const c of this.chains){
        const nodes=c.nodes,n=nodes.length-1,seam=c.seam
        if(it===0||it===5)for(let i=0;i<n-1;i++)constrain(nodes[i],nodes[i+2],1.34,true)
        for(let j=0;j<n;j++){
          const i=reverse?n-1-j:j
          let rest=1
          if(seam&&i>=seam.start&&i<seam.start+seam.steps){
            rest+=max(0,seam.initial/seam.steps-1)*(1-seam.age/.32)**2
          }
          constrain(nodes[i],nodes[i+1],rest)
        }
      }
      const pairs=this.pairs
      if(it%3===0)for(let k=0;k<pairs.length;k+=2)constrain(pairs[k],pairs[k+1],.78,true)
      if(it===0||it%4===0||it===iterations-1){
        for(const c of this.chains)for(const p of c.nodes){
          const v=limitPoint(p,this.w,this.h,this.deep)
          if(v>loud){loud=v;strike=p}
        }
      }
    }
    if(loud>.065&&this.time>this.nextHit){
      this.nextHit=this.time+.105;this.emit('clink',strike,min(.61,loud*1.6))
    }
  }
  save(){
    return this.chains.filter(c=>!c.debris).map(c=>({
      pending:c===this.pending,closed:c.closed,items:c.nodes.map((p,i)=>
        i===c.nodes.length-1&&c.attach?[c.attach.x,c.attach.y,.28,p.tone]:[p.x,p.y,p.z,p.tone])
    }))
  }
  restore(data){
    this.clear()
    for(const item of data){
      const c=create(item.items.map(v=>point(...v)),item.closed)
      this.chains.push(c)
      if(item.pending)this.pending=c
    }
  }
}
