import {clamp} from './physics.js'
const {hypot,min,max,PI,cos,sin}=Math
export function layout(width,height){
  const unit=clamp(min(width*.078,height*.072),17,78)
  const w=width/unit,h=height/unit
  return {width,height,w,h,unit,d:h*.79,ex:w*.5,ey:h*.766}
}
export function project(rig,p){
  const k=rig.d/(rig.d+(p.z??0))
  return {x:(rig.ex+(p.x-rig.ex)*k)*rig.unit,y:(rig.ey+(p.y-rig.ey)*k)*rig.unit,k:k*rig.unit}
}
export function unproject(rig,x,y,z=0){
  const k=1+z/rig.d
  return {x:rig.ex+(x/rig.unit-rig.ex)*k,y:rig.ey+(y/rig.unit-rig.ey)*k,z}
}
const at=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k})
function line(ctx,a,b,color,width=1){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
}
function poly(ctx,points){
  ctx.beginPath()
  points.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath()
}
function ramp(ctx,x,y,a,b,stops){
  const gradient=ctx.createLinearGradient(x,y,a,b)
  stops.forEach(([i,color])=>gradient.addColorStop(i,color))
  return gradient
}
function glow(ctx,x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,'transparent')
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function shade(ctx,x,y,w,h,inner,outer){
  ctx.save()
  ctx.translate(x,y);ctx.scale(w,h)
  const g=ctx.createRadialGradient(0,0,.03,0,0,1)
  g.addColorStop(0,inner);g.addColorStop(1,outer)
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}
const noise=document.createElement('canvas')
noise.width=noise.height=190
const nx=noise.getContext('2d'),im=nx.createImageData(190,190)
for(let i=0;i<im.data.length;i+=4){
  const s=Math.random()>.5?255:0
  im.data.set([s,s,s,Math.random()*8],i)
}
nx.putImageData(im,0,0)
export function paintRoom(ctx,rig,depth){
  const {width:w,height:h,ex,ey,unit}=rig
  const f=rig.d/(rig.d+depth),cx=ex*unit,cy=ey*unit
  const front=[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]
  const back=front.map(p=>at({x:cx,y:cy},p,f))
  const x=back[0].x,y=back[0].y,bw=f*w,bh=f*h
  const trans=ctx.getTransform()
  ctx.save()
  ctx.lineJoin='round'
  ctx.fillStyle='#07080b';ctx.fillRect(0,0,w,h)
  // Recessed matte backing with a grid of shallow, countersunk holes.
  shade(ctx,x+bw*.47,y+bh*.4,bw*.8,bh*.79,'#35384d','#10121e')
  const gap=unit*f*.89
  for(let j=-(Math.floor(bh/gap/2));j<=bh/gap/2;j++)for(let i=-Math.floor(bw/gap/2);i<=bw/gap/2;i++){
    const a=x+bw*.5+gap*i,b=y+bh*.5+j*gap
    const r=max(.8,gap*.063)
    ctx.beginPath();ctx.arc(a,b+.85,r,0,2*PI);ctx.fillStyle='#b8d3ff52';ctx.fill()
    ctx.beginPath();ctx.arc(a,b,r,0,2*PI);ctx.fillStyle='#0a0a17';ctx.fill()
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4,top=i===0,side=i%2===1
    const a=front[i],b=front[j],c=back[j],d=back[i]
    const A=at(a,b,.5),B=at(c,d,.5)
    ctx.save();poly(ctx,[a,b,c,d]);ctx.clip()
    const colors=top?[[0,'#101114'],[.04,'#26292e'],[.24,'#303242'],[.66,'#202131'],[.91,'#11121e'],[1,'#090a0c']]:
      side?[[0,'#121317'],[.04,'#282b2e'],[.24,'#25283a'],[.68,'#16192e'],[.91,'#17191d'],[1,'#08090b']]:
      [[0,'#141619'],[.05,'#313439'],[.24,'#33354a'],[.78,'#171a26'],[1,'#0a0a17']]
    ctx.fillStyle=ramp(ctx,A.x,A.y,side?B.x:A.x,side?A.y:B.y,colors)
    ctx.fillRect(0,0,w,h)
    if(top){
      shade(ctx,w*.45,h*.015,w*.55,h*.49,'#a1a7ee44','#00000000')
      shade(ctx,w*.1,h*.34,w*.5,h*.38,'#03030370','#00000000')
    }
    if(side)shade(ctx,A.x,h*.47,w*.22,h*.78,'#747bcc53','#00000000')
    for(const t of [.075,.914,.953]){
      const p=at(a,d,t),q=at(b,c,t)
      line(ctx,p,q,'#00000098',t>.94?4:1.35)
      line(ctx,at(p,d,.008),at(q,c,.008),'#adb1ba30',.9)
    }
    if(side){
      // Long white ceramic light inserts with a recess and a soft falloff.
      const l=at(a,d,.208),r=at(b,c,.208)
      const p=at(l,r,.235),q=at(l,r,.765)
      const thick=clamp(unit*.067,1.5,4)
      ctx.lineCap='round'
      line(ctx,at(l,r,.192),at(l,r,.808),'#ffffff18',thick*4.4)
      line(ctx,at(l,r,.193),at(l,r,.807),'#080a0c',thick*3.8)
      line(ctx,at(l,r,.207),at(l,r,.793),'#28292b',thick*2.4)
      ctx.shadowBlur=thick*8;ctx.shadowColor='#949aff'
      line(ctx,p,q,'#cedafff5',thick*1.12)
      ctx.shadowBlur=thick*2;line(ctx,p,q,'#fffdfa',thick*.68)
      ctx.shadowBlur=0
      const streak=at(p,q,.5)
      shade(ctx,streak.x,streak.y,unit*2,h*.55,'#5e7aff58','#00000000')
    }
    if(top||i===2){
      const c0=at(a,d,.947),c1=at(b,c,.947)
      ctx.shadowBlur=unit*.31;ctx.shadowColor='#6978ff'
      line(ctx,c0,c1,'#9eacff84',1.8)
      ctx.shadowBlur=0
    }
    // Depth markers and a recessed trim around the distant plate.
    if(top||i===2){
      for(let j=0;j<2;j++){
        const a0=j===0?.051:.949
        const p=at(a,b,a0),q=at(d,c,a0)
        line(ctx,p,q,'#08090a65',1.4)
        for(let n=2;n<18;n++){
          const t=n/18,u=1/(1+t*(1/f-1))
          const v=(1-u)/(1-f)
          const origin=at(p,q,v),target=at(origin,at(A,B,v),n%4===0?.058:.028)
          line(ctx,origin,target,'#d4d5d63d',.94)
        }
      }
    }
    ctx.restore()
    line(ctx,a,d,'#07080b',3)
    line(ctx,at(a,b,.002),at(d,c,.002),'#ffffff1b',.85)
    line(ctx,d,c,'#000000a0',3)
  }
  ctx.save()
  ctx.shadowBlur=unit*.55;ctx.shadowColor='#000000fd'
  ctx.lineWidth=unit*.15;ctx.strokeStyle='#040405';ctx.strokeRect(0,0,w,h)
  ctx.restore()
  ctx.setTransform(trans)
  ctx.fillStyle=ctx.createPattern(noise,'repeat');ctx.fillRect(0,0,w,h)
  ctx.restore()
}

export function shadows(ctx,rig,world){
  ctx.clearRect(0,0,rig.width,rig.height)
  const {h,deep}=world
  ctx.lineJoin=ctx.lineCap='round'
  for(const c of world.chains){
    if(c.debris)continue
    // Intersect parallel light rays with the floor and the side walls.
    const points=c.nodes.map(p=>{
      const t=Math.min(deep-p.z,(h-p.y)/.44,(world.w-p.x)/.26)
      return project(rig,{x:p.x+.26*t,y:p.y+.44*t,z:p.z+t})
    })
    ctx.beginPath()
    for(const p of points)ctx.lineTo(p.x,p.y)
    for(let i=4;i>=1;i--){
      ctx.strokeStyle='rgba(0,0,0,'+(.075+.014*(4-i))+')'
      ctx.lineWidth=rig.unit*(.44+i*.39)
      ctx.stroke()
    }
    for(const i of c.closed?[0,c.nodes.length-1]:[0]){
      const p=project(rig,i===0?c.nodes[i]:c.attach||c.nodes[i])
      glow(ctx,p.x+p.k*.09,p.y+p.k*.25,p.k*1.19,'#000000ad')
    }
  }
}
export function circle(ctx,p,r,color,width=1.4,fill=false,angle=2*PI){
  ctx.beginPath();ctx.arc(p.x,p.y,r,-PI*.5,angle-PI*.5)
  if(fill){ctx.fillStyle=color;ctx.fill()}
  else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
}
export function halo(ctx,p,time,value=1){
  const radius=clamp(p.k*.68,12,52)
  const progress=(time*1.04)%1
  circle(ctx,p,radius+9*progress,'rgba(255,130,64,'+((1-progress)*.8)+')',1.25)
  circle(ctx,p,radius,'#ff863e',1.6)
  if(value>=1)glow(ctx,p.x,p.y,29,'#ff631a73')
}

export class Effects{
  constructor(){
    this.sparks=[];this.rings=[]
  }
  sparksAt(p,power){
    const count=roundCount(power)
    for(let i=0;i<count;i++){
      const angle=Math.random()*2*PI,r=power*(1+Math.random()**2*16)
      const life=.17+Math.random()*.54
      this.sparks.push({x:p.x,y:p.y,z:p.z,vx:cos(angle)*r,vy:sin(angle)*r,vz:(Math.random()-.6)*r*.8,age:0,life,hot:Math.random()})
    }
  }
  ring(p,power){this.rings.push({x:p.x,y:p.y,z:p.z||0,power,age:0})}
  clear(){this.sparks=[];this.rings=[]}
  draw(ctx,rig,dt){
    ctx.save();ctx.globalCompositeOperation='lighter'
    for(let i=this.sparks.length-1;i>=0;i--){
      const s=this.sparks[i];s.age+=dt
      if(s.age>s.life){this.sparks.splice(i,1);continue}
      const a=project(rig,s),t=1-s.age/s.life
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z=max(.002,s.z+s.vz*dt);s.vz+=36*dt
      const b=project(rig,s)
      ctx.globalAlpha=t
      glow(ctx,b.x,b.y,6+t*6,'#ff47048c')
      line(ctx,at(a,b,.5),b,s.hot>.35?'#ffb541':'#fffbd6',.9+t*1.35)
    }
    for(let i=this.rings.length-1;i>=0;i--){
      const s=this.rings[i];s.age+=dt
      if(s.age>.42){this.rings.splice(i,1);continue}
      const p=project(rig,s),t=1-s.age/.42
      ctx.globalAlpha=t*.85
      circle(ctx,p,(.48+(1-t*t)*s.power)*p.k,'#ff8441',2*t)
      glow(ctx,p.x,p.y,1.12*p.k,'#ff692f51')
    }
    ctx.restore()
  }
}
function roundCount(a){return Math.ceil(65*a)}
