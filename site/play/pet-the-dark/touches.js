// Only a short release adds a reaction. Press, brush and hold stay with Garden.
import {smooth} from './field.js'
function hit(field,x,y,touch){
  let best=1,found=null
  for(let i=0;i<field.eyes.length+(field.dream?1:0);i++){
    const e=field.eyes[i]||field.dream
    if(e.life<.32)continue
    const dx=x-e.x-e.sx,dy=y-e.y-e.sy,r=e.r*(e.life==null?1:.42+.58*smooth(e.life))
    const c=Math.cos(e.rot),s=Math.sin(e.rot),pad=touch?11:4
    // Include the shut lid. Hovering on the original velvet closes an eye.
    const u=(dx*c+dy*s)/(r*1.045+pad)
    const v=(dy*c-dx*s-r*(.09-.17*e.o))/(r*(.6+.22*e.o)+pad)
    const d=u*u+v*v
    if(d<best){best=d;found=e}
  }
  return found
}
export class Touches {
  constructor(field){this.field=field;this.reset()}
  reset(){this.press=this.last=this.response=null;this.streak=0;this.lastPoke=-Infinity}
  cancel(){this.press=null}
  begin(x,y,t,touch=false){
    const g=this.field,e=hit(g,x,y,touch)
    this.press={x,y,t,e,path:0,travel:0,lastX:x,lastY:y,limit:touch?14:8}
    for(const a of g.eyes){
      if(Math.hypot(a.x-x,a.y-y)<a.r+g.radius*.55)a.shy=1
    }
    if(e)e.vo=Math.min(e.vo,-3.1)
  }
  trace(x,y){
    const a=this.press
    if(a){
      a.path+=Math.hypot(x-a.lastX,y-a.lastY)
      a.travel=Math.max(a.travel,Math.hypot(x-a.x,y-a.y))
      a.lastX=x;a.lastY=y
    }
    // Immediately give control back to a new stroke, even during a glare.
    const b=this.response
    if(b&&Math.hypot(x-b.x,y-b.y)>b.limit){
      for(const eye of b.eyes)if(eye.reaction)eye.reaction.release=this.field.time
      this.response=null
    }
  }
  end(x,y,t){
    const a=this.press
    if(!a)return
    this.trace(x,y);this.press=null
    if(t-a.t>330||a.travel>a.limit||a.path>2.35*a.limit){this.last=null;return}
    const g=this.field,at=g.time,e=a.e
    if(!e){
      const double=this.last&&t-this.last.t<400&&Math.hypot(x-this.last.x,y-this.last.y)<42
      this.last=double?null:{x,y,t}
      if(double){
        for(const eye of g.eyes)eye.blink=at+.08+Math.hypot(eye.x-x,eye.y-y)/g.unit*.92
        this.onWave?.()
      }
      return
    }
    this.last=null
    this.streak=t-this.lastPoke<2100?this.streak+1:1
    this.lastPoke=t
    const chorus=this.streak===3,strength=.58+.21*(this.streak-1)
    if(chorus)this.streak=0
    const side=Math.abs(x-e.x)>.08*e.r?Math.sign(e.x-x):e.key>.5?1:-1
    const eyes=g.dream?[...g.eyes,g.dream]:g.eyes
    this.response={x,y,limit:a.limit,eyes}
    for(const b of eyes){
      const d=Math.hypot(x-b.x,y-b.y)/g.unit
      if(b!==e&&!chorus&&d>.62)continue
      b.reaction={respond:reaction,at,x,y,side,chorus,strength,hit:b===e,
        delay:b===e||chorus?0:.058+.19*Math.min(d,1),weight:chorus?1:smooth(1-d/.65)}
    }
    e.vo=-5.6;e.peek=e.pulse=0
    if(!g.reduced){e.bvx+=side*e.r*.97;e.bvy+=e.r*1.24}
    if(e===g.dream)e.until=at+4.5
    this.onPoke?.(strength,Math.min(1,e.r/(g.size*.1)),chorus)
  }
}
export function reaction(e,t,target){
  const r=e.reaction
  const age=t-r.at,local=age-r.delay
  const fade=r.release==null?1:1-smooth((t-r.release)/.1)
  const duration=r.hit?2.16:r.chorus?1.95:1.21
  if(age>=duration||fade===0){
    e.reaction=null;e.irk=0;e.look=0
    return target
  }
  if(local<0){e.irk=e.look=0;return target}
  const amount=fade*smooth((duration-age)/(r.hit?.84:.57))
  const join=smooth(local/.11)*amount
  if(r.hit){
    const dart=smooth((1.32-age)/.6)
    e.irk=r.strength*amount
    e.side=r.side
    e.look=join;e.gx=r.side*(.32+.58*dart);e.gy=-.12-.2*dart
    let lid=(.57-.24*r.strength)*smooth((age-.134)/.097)
    if(!r.chorus&&r.strength>.7)lid*=1-.85*smooth(1-Math.abs(age-.54)/.093)
    target+=(lid-target)*amount
  }else{
    const dx=r.x-e.x,dy=r.y-e.y,inv=1/(Math.hypot(dx,dy)+e.r*.24)
    e.irk=0;e.look=join*r.weight;e.gx=dx*inv;e.gy=dy*inv
    target+=(.97-target)*e.look
  }
  if(r.chorus){
    const shut=smooth((age-.016)/.065)*smooth((.34-age)/.07)
    const snap=smooth((age-.28)/.09)*smooth((.70-age)/.28)
    target+=(1.15-target)*snap*fade
    target+=(.54+.15*e.key-target)*join*smooth((age-.51)/.34)
    target*=1-shut*fade
  }
  return target
}
