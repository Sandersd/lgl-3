import {clamp} from './physics.js'
import {circle,project} from './chamber.js'
const {PI,sin,cos,abs,max,min}=Math
const TAU=PI*2
const dots=['#ffe3a6','#ffab62','#fff0ba','#97ccff','#e3aaff']
export class Signals{
  constructor(){this.hits=[]}
  add(p,power,wire=false){
    this.hits.push({p,power,color:wire?'#ff72c2':dots[p.tone],age:0})
    if(this.hits.length>32)this.hits.shift()
  }
  draw(ctx,rig,world,bow,flux,motors,wires,mode,dt,quiet){
    const u=rig.unit
    const pixel=v=>({x:v.x*u,y:v.y*u})
    ctx.save()
    ctx.lineJoin=ctx.lineCap='round'
    for(const [pin,track] of motors.tracks){
      const act=motors.recording===pin
      ctx.save()
      ctx.globalAlpha=act?1:mode==='loop'?.84:.43
      ctx.strokeStyle='#dcff6a'
      ctx.lineWidth=act?2:1.65
      if(!act){ctx.setLineDash([1.5,6]);ctx.lineDashOffset=-world.time*21}
      ctx.beginPath()
      for(const v of track.points)ctx.lineTo(v.x*u,v.y*u)
      if(track.closed)ctx.closePath()
      ctx.stroke()
      ctx.setLineDash([])
      circle(ctx,pixel(pin),u*(act?.77:.71),'#e6ff72',2)
      circle(ctx,pixel(track.points[0]),3.5,'#e6ff72',1,true)
      ctx.restore()
    }
    if(mode==='loop')for(const c of world.chains){
      if(c.debris)continue
      for(const p of [c.nodes[0],c.nodes.at(-1)]){
        if(p.lock&&!motors.tracks.has(p))circle(ctx,pixel(p),u*(quiet?.73:.73+.035*sin(world.time*5)),'#d8ff6ea3',1.6)
      }
    }
    for(const w of wires.draft?[...wires.lines,wires.draft]:wires.lines){
      const a=pixel(w.a),b=pixel(w.b),amp=w.heat||0
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1
      ctx.save()
      ctx.globalAlpha=mode==='wire'||amp>.1?.98:.68
      ctx.shadowBlur=7+amp*10;ctx.shadowColor='#ff2f9f'
      ctx.beginPath()
      for(let i=0;i<=54;i++){
        const t=i/54
        const h=quiet?0:amp*7*sin(t*PI)*sin(3*t*PI+world.time*48)
        ctx.lineTo(a.x+dx*t-h*dy/len,a.y+dy*t+h*dx/len)
      }
      ctx.lineWidth=2.6+amp*2;ctx.strokeStyle='#ff2796c9';ctx.stroke()
      ctx.strokeStyle='#ffd5f0';ctx.lineWidth=.95;ctx.stroke()
      if(amp>.1&&!quiet){ctx.save();ctx.translate(0,amp*3);ctx.stroke();ctx.restore()}
      for(const p of [a,b]){
        circle(ctx,p,5.5,'#ff45ab',1,true)
        circle(ctx,p,2.5,'white',1,true)
      }
      ctx.restore()
    }
    ctx.globalCompositeOperation='lighter'
    if(flux.power){
      const p=pixel(flux),r=flux.radius*u
      const hot=flux.power
      ctx.save()
      ctx.globalAlpha=hot
      const f=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r)
      f.addColorStop(0,'#93fdff63');f.addColorStop(.33,'#30bffd22');f.addColorStop(1,'#202cfc00')
      ctx.fillStyle=f;ctx.fillRect(p.x-r,p.y-r,r*2,r*2)
      if(flux.held){
        ctx.translate(p.x,p.y)
        const phase=flux.phase
        for(let j=1;j<=10;j++){
          const t=(j/10+1-world.time*.44%1)%1
          const s=max(1,r*t**1.4)
          const a=phase+j*2.38+t*flux.spin*3
          ctx.globalAlpha=hot*(1-t)**1.4
          ctx.lineWidth=1+t*.7
          ctx.strokeStyle='#78e5ff'
          ctx.beginPath();ctx.arc(0,0,s,a,a+PI*(.72+.39*abs(flux.spin)));ctx.stroke()
          circle(ctx,{x:s*cos(a),y:s*sin(a)},2,'#affffc',1,true)
        }
        ctx.globalAlpha=hot
        circle(ctx,{x:0,y:0},u*(.58+.3*abs(flux.spin)),'#87fff6',1.2)
        circle(ctx,{x:0,y:0},4,'#bbfffc',1,true)
      }else{
        circle(ctx,p,flux.wave*u,'#d0fcff',1.35)
        circle(ctx,p,flux.wave*u*.91,'#61e4ff66',6)
      }
      ctx.restore()
    }
    const trail=bow.trail
    for(let j=1;j<trail.length;j++){
      const a=trail[j-1],b=trail[j]
      if(b.time-a.time>.09||Math.hypot(a.x-b.x,a.y-b.y)>25)continue
      ctx.globalAlpha=clamp(1-(world.time-b.time)/.21,0,1)**2
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
      ctx.strokeStyle='#ff692c74';ctx.lineWidth=3+b.speed*.23;ctx.stroke()
      ctx.strokeStyle='#ffe0b5';ctx.lineWidth=1.6;ctx.stroke()
    }
    for(let j=this.hits.length-1;j>=0;j--){
      const z=this.hits[j],t=z.age/.44
      if(t>=1){this.hits.splice(j,1);continue}
      z.age+=dt
      const p=project(rig,z.p),k=p.k*(.84+z.power*.52),s=quiet?.26:1-(1-t)**3
      ctx.globalAlpha=(1-t)**2
      circle(ctx,p,k*(.33+s*.94),z.color,1.6)
      if(!quiet)for(let i=0;i<8;i++){
        const a=i*TAU/8+z.power*1.65,r=k*(.29+s*(.9+.5*sin(i*7.71)))
        ctx.beginPath();ctx.moveTo(p.x+cos(a)*r,p.y+sin(a)*r)
        ctx.lineTo(p.x+cos(a)*(r+k*.29*(1-t)),p.y+sin(a)*(r+k*.29*(1-t)))
        ctx.lineWidth=1.7;ctx.strokeStyle=z.color;ctx.stroke()
      }
    }
    ctx.restore()
  }
}
