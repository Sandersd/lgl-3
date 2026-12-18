// Copy Derby · gait solver & racing print. X is in metres. Local drawing units are pixels.
// The ground moves under the animal at 42 local pixels/metre. A foot in stance
// retains its world coordinate until its toe comes off the ground.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t
const tau=2*Math.PI, sin=Math.sin, cos=Math.cos
function form(d={}){
  const num=(k,lo,hi,def=1)=>clamp(Number.isFinite(d[k])?d[k]:def,lo,hi)
  const length=num('length',.55,3.6), legs=num('legs',.52,1.7),
    neck=num('neck',.55,1.85),bulk=num('bulk',.65,1.65),
    bend=num('bend',-1,1,0),pairs=Math.round(num('pairs',1,8,2)),
    heads=Math.round(num('heads',1,3))
  const half=26*length, H=14*bulk+38*legs, Y=26*Math.pow(neck,.88)
  const left=half+Math.max(45,40*legs),right=half+Math.max(42*legs,21*neck+26+(heads-1)*8)
  return {length,legs,neck,bulk,bend,pairs,heads,half,H,Y,
    curve:bend*Math.min(16,9*length,12*legs), ox:(left-right)/2,
    w:Math.ceil(left+right+6),h:Math.ceil(H+Y+26+(heads-1)*15+5*Math.max(0,bulk-1))}
}
export function measureRunner(dna){const {w,h}=form(dna);return {w,h}}
function random(r){
  let a=r.rng|0
  a^=a<<13;a^=a>>>17;a^=a<<5
  r.rng=a>>>0
  return r.rng/4294967296
}
export function makeRunner(dna={},seed=dna.seed||1){
  const g=form(dna)
  const r={dna,g,x:0,v:0,t:0,contact:0,stumble:0,pitch:0,omega:0,
    y:-4,dy:0,arch:0,darch:0,head:0,dhead:0,tail:0,dtail:0,fold:0,
    phase:0,rng:(((Math.imul(seed,2654435761))^(dna.seed||0)^0x1cca0773)>>>0)||13,
    feet:[],stumbles:0}
  const {pairs,length,legs,bulk,heads,neck,bend}=g
  // A packed spine is nimble off the line but trips over its own feet.
  const crowd=Math.max(0,pairs-2*length)/6
  r.mass=.56+.34*bulk*Math.sqrt(length)+.10*heads*neck
  r.balance=Math.abs(length-1)*.075+crowd*.36+Math.abs(bend)*.15+
    Math.abs(bulk-1)*.12+Math.abs(legs-1)*.14+(heads-1)*.09
  // A longer frame buys reach, then costs leverage. Very long prints
  // recover some of it by distributing the load across more pairs.
  const lift=Math.min(1,pairs/(2*length))
  const leverage=.72*(length-1)-.23*(length-1)**2-.38*(1-lift)
  r.pace=clamp(9.74+.73*(legs-1)+leverage-.79*(bulk-1)-
    .76*r.balance+(pairs===1?-.71:Math.min(1,pairs-2)*.37)-crowd*.27+
    (random(r)-.5)*1.37,7.98,11.15)
  r.rhythm=2.63/(.6+legs*.4)+.075*Math.sqrt(pairs-1)+(random(r)-.5)*.25
  r.duty=pairs===1 ? .237:.30
  r.wobble=random(r)*tau
  r.tripIn=2.4+random(r)*3.5
  for(let i=0;i<pairs;i++){
    const u=pairs===1?0:2*i/(pairs-1)-1
    for(let side=0;side<=1;side++){
      // Each pair has a staggered left and right phase. Through the body,
      // the fore/hind transition becomes a travelling ripple on long prints.
      const offset=(pairs===1 ? .28+side*.5:.364+.48*(u+1)*.5+side*.091)
      r.feet.push({u,side,front:pairs===1?!side:u>=0,
        ax:g.half*u+(side?1:-1)*2.25,
        offset,stance:false,world:0,dx:0,y:0,load:0})
    }
  }
  setFeet(r)
  return r
}
function hip(r,u){
  const dy=r.y+(r.g.curve+r.arch)*(1-u*u)+r.pitch*u
  // A caught toe causes a forward roll over the forelegs. Keep enough
  // clearance for the accordion belly to fold without piercing the track.
  const roll=r.fold*(u-.24)
  return Math.min(dy+roll,38*r.g.legs-10)-r.g.H
}
function setFeet(r){
  const g=r.g,t=Math.min(1,r.t*8),returning=t*t*(3-2*t),l=g.legs
  for(const f of r.feet){
    const p=(f.offset+r.phase)%1, s=Math.max(0,(p-r.duty)/(1-r.duty))
    if(!f.stance){
      const drive=clamp(r.v*.076,.28,1)
      const reach=f.ahead??(14*l+4)
      const takeoff=f.toeOff??-reach
      f.dx=mix(takeoff,reach,s*s*(3-2*s))-sin(tau*s)*(11*l+3)*(.65+.35*drive)
      f.y=-(15+6*l)*Math.pow(Math.max(0,sin(s*Math.PI)),1.05)*
        (f.front ? .97:.83)*(1+r.stumble*.24)
    }else{
      const reach=30*l+5
      f.dx=clamp((f.world-r.x)*42,-reach,reach)
      f.y=0
    }
    if(t<1) {
      const spread=f.front?1:-1
      const start=(f.side?18:35)*l*spread
      f.dx=mix(start,f.dx,returning)
      f.y=mix(f.side?-3:-Math.min(13,17*l),f.y,returning)
    }
  }
}
function tick(r,dt,boost){
  const g=r.g, feet=r.feet
  r.t+=dt
  const cycle=r.rhythm*(.78+.22*clamp(r.v/r.pace,0,1.4))*
    (1+.1*boost+.038*sin(r.t*5+r.wobble)-.28*r.stumble)
  r.phase=(r.phase+dt*cycle)%1
  r.stumble=Math.max(0,r.stumble-dt*1.8)
  let up=0,torque=0,drive=0,arch=0
  const coeff=1/(feet.length*r.duty)
  for(const f of feet){
    const p=(r.phase+f.offset)%1, stance=p<r.duty
    f.ahead=clamp(.5*r.duty*42*r.v/cycle,5,22*g.legs+3)
    if(!stance&&f.stance)f.toeOff=f.dx
    if(stance&&!f.stance){
      f.world=r.x+f.ahead/42
      r.contact++
      if(r.t>r.tripIn){
        r.tripIn=r.t+2.2+random(r)*3.9
        if(random(r)<.11+r.balance*.56+boost*.15){
          r.stumbles++
          r.stumble=1
          r.v*=.61
          r.dy+=80
          r.omega+=95
          r.dhead+=110
        }
      }
    }
    f.stance=stance
    if(!stance){f.load=0;continue}
    // Damped leg spring. Weight transfer follows each planted hoof, including
    // the fore/aft moment arm of the toe and the compression of the spine.
    const u=f.u, b=1-u*u
    const compression=10.2+r.y+r.pitch*u+r.arch*b-7*r.stumble*(1+u*.45)
    const spring=clamp(315*compression+22*(r.dy+r.omega*u+r.darch*b),0,4100)
    const roll=sin(p/r.duty*Math.PI)
    const force=spring*roll*coeff
    f.load=force/1300
    up+=force
    torque+=force*clamp(u+(f.world-r.x)*.53,-1.16,1.16)
    arch+=force*(b-.38)
    // Toe-off contributes more than the braking half of a contact.
    drive+=(.22+.78*p/r.duty)*roll*coeff*2.55*(.77+.23*clamp(spring/1550,.2,1.7))
  }
  const speed=r.pace*(1+.066*sin(r.t*2.4+r.wobble)+.052*sin(r.t*4.6-r.wobble)+
    .23*boost+.025*cos(r.phase*tau)-.08*r.stumble)
  const push=clamp((speed-r.v)*3.1,-5,15)
  r.v=clamp(r.v+dt*(drive*(push+1.2)*clamp(1/r.mass,.68,1.28)-.013*r.v*r.v),0,14.5)
  r.x+=r.v*dt
  r.dy+=dt*(990-up-6*r.dy-54*r.y)
  r.y=clamp(r.y+r.dy*dt,-10,10)
  r.omega+=dt*(-torque*.93-203*r.pitch-13*r.omega+880*r.stumble)
  r.pitch=clamp(r.pitch+r.omega*dt,-7,7)
  r.fold=r.stumble>0 ? 12*sin(Math.PI*(1-r.stumble)*1.6)*r.stumble : 0
  const flex=85+80*(g.length-1)+40*Math.abs(g.bend)
  r.darch+=dt*(-.61*arch-250*r.arch-11*r.darch+flex*sin(r.phase*tau))
  r.arch=clamp(r.arch+r.darch*dt,-5,5)
  r.dhead+=dt*(95*sin(r.phase*tau-.5)+610*r.stumble-8.5*r.dhead-125*r.head-.22*torque)
  r.head=clamp(r.head+r.dhead*dt,-6,10)
  r.dtail+=dt*(270*sin(r.phase*tau-1)-18*r.dy*.38-10*r.dtail-100*r.tail)
  r.tail=clamp(r.tail+r.dtail*dt,-8,8)
  setFeet(r)
}
export function stepRunner(r,dt,effort=0){
  if(!(dt>0&&Number.isFinite(dt)))return r
  const boost=Number.isFinite(effort)?clamp(effort,0,1):0
  const steps=Math.ceil(dt*120)
  for(let i=0;i<steps;i++)tick(r,dt/steps,boost)
  return r
}
// A tapered, convex brush follows each bone. The joints and hoof silhouette
// remain distinct even when the print is only a few dozen pixels high.
function bone(c,x,y,a,b,w,e,curve=0){
  const dx=a-x,dy=b-y,d=Math.hypot(dx,dy)||1
  const nx=dy/d,ny=-dx/d, mx=(x+a)*.5,my=(y+b)*.5
  c.beginPath()
  c.moveTo(x+nx*w,y+ny*w)
  c.quadraticCurveTo(mx+nx*((w+e)*.55+curve),my+ny*((w+e)*.55+curve),a+nx*e,b+ny*e)
  c.bezierCurveTo(a+nx*e-ny*e*1.25,b+ny*e+nx*e*1.25,a-nx*e-ny*e*1.25,b-ny*e+nx*e*1.25,a-nx*e,b-ny*e)
  c.quadraticCurveTo(mx-nx*((w+e)*.55-curve),my-ny*((w+e)*.55-curve),x-nx*w,y-ny*w)
  c.bezierCurveTo(x-nx*w+ny*w*1.25,y-ny*w-nx*w*1.25,x+nx*w+ny*w*1.25,y+ny*w-nx*w*1.25,x+nx*w,y+ny*w)
  c.fill()
}
function leg(c,r,f){
  const g=r.g, a=f.ax, b=hip(r,f.u),front=f.front?1:-1
  const dx=f.dx-1.1,dy=Math.max(4,f.y-b-4.5),dist=Math.hypot(dx,dy)
  // Shoulder → elbow → knee (or hip → stifle → hock) → fetlock.
  // Leave the first bend on the opposite side of the limb from the second.
  const thin=clamp(1-(g.pairs-2)*.058,.65,1),weight=thin*Math.sqrt(g.bulk)
  const l=6*g.bulk+10.3*g.legs
  const reach=Math.min(.97,dist/(g.H+4))
  const turn=(f.front ? .56:.7)*Math.sqrt(Math.max(.07,1-reach*reach))*1.45+.12
  const stifle=Math.atan2(dx,dy)-front*turn
  const elx=sin(stifle)*l,ely=cos(stifle)*l
  const x=dx-elx,y=dy-ely,d=Math.hypot(x,y)||.0001
  const sig=(f.front ? .49:.46),lower=(g.H+3-l)*.5
  const k=front*Math.sqrt(Math.max((f.front?2.2:3.5)**2,lower*lower-.25*d*d))
  const kx=a+elx+x*sig+y*k/d,ky=Math.min(-2.15,b+ely+y*sig-x*k/d)
  const fx=a+dx,fy=b+dy
  bone(c,a,b,a+elx,b+ely,(front>0?7.5:9.75)*weight,3.75*weight,-front*1)
  bone(c,a+elx,b+ely,kx,ky,3.25*weight,2.12*thin,-.6)
  bone(c,kx,ky,fx,fy,1.49*thin,1.29*thin,.22*front)
  c.save()
  c.translate(fx,fy)
  if(f.y<0)c.rotate(clamp(Math.atan2(kx-fx,fy-ky)*.66,-.8,1.3))
  c.scale(thin,1)
  c.beginPath()
  c.moveTo(-1.3,-.55)
  c.quadraticCurveTo(.1,-2.5,1.45,-.25)
  c.lineTo(2.1,1.45); c.lineTo(3.15,1.8)
  c.lineTo(4.5,4.05); c.lineTo(4.2,4.5)
  c.lineTo(-1.2,4.5); c.lineTo(-1.15,2.35)
  c.lineTo(-.4,1.8);c.closePath();c.fill()
  c.restore()
}
function tail(c,r){
  const g=r.g
  const y=hip(r,-1),dx=-g.half
  const wave=r.tail*.62+1.8*sin(tau*r.phase)
  c.save()
  c.translate(dx,y-6*g.bulk)
  c.rotate(-.018*r.tail)
  c.beginPath()
  c.moveTo(0,1)
  c.bezierCurveTo(-22,-11,-25,8+wave,-43,9+wave)
  c.bezierCurveTo(-36,11+wave,-27,6,-24,5)
  c.bezierCurveTo(-32,8,-36,16+wave,-45,12+wave)
  c.bezierCurveTo(-36,23+wave,-22,7,-17,10)
  c.bezierCurveTo(-27,12,-30,19+wave,-38,18+wave)
  c.bezierCurveTo(-27,21+wave,-19,11,-15,11)
  c.bezierCurveTo(-26,17,-22,22+wave,-34,23+wave)
  c.bezierCurveTo(-19,24+wave,-20,15,-10,13)
  c.lineTo(1,9)
  c.closePath();c.fill()
  c.beginPath()
  c.moveTo(-9,-1)
  c.bezierCurveTo(-26,-12,-28,8+wave,-41,4+wave)
  c.bezierCurveTo(-30,8+wave,-25,-2,-17,-2)
  c.quadraticCurveTo(-11,-2,-9,-1)
  c.fill()
  c.restore()
}
function body(c,r,ink){
  const g=r.g,L=g.half,w=g.bulk, B=hip(r,-1),F=hip(r,1)
  const C=2*hip(r,0)-.5*(B+F)
  const h=14.1*w
  c.fillStyle=ink
  c.beginPath()
  c.moveTo(-L,B-h)
  c.bezierCurveTo(-L-19*w,B-h,-L-17*w,B+h*.82,-L+1,B+h*.85)
  c.quadraticCurveTo(-L*.67,B+h*.62,-L*.42,hip(r,-.42)+h*.8)
  c.quadraticCurveTo(.18*L,mix(C,F,.22)+h*1.42,L,F+h)
  c.bezierCurveTo(L+16*w,F+h,L+18*w,F-h-5,L,F-h-2)
  c.quadraticCurveTo(.45*L,mix(C,F,.45)-h+1,0,hip(r,0)-h+2)
  c.bezierCurveTo(-.46*L,mix(C,B,.46)-h+2,-L*.57,B-h,-L,B-h)
  c.fill()
}
function saddle(c,r,ink,accent){
  if(ink!==accent) {
    const g=r.g,L=g.half,w=g.bulk,B=hip(r,-1),F=hip(r,1),h=14.1*w
    c.save()
    const x=L*.14
    c.translate(x,hip(r,.14)-h+2)
    c.rotate(Math.atan2((F-B)/2-.28*(g.curve+r.arch),L))
    const W=Math.min(11,L*.41),D=Math.min(h*1.04,13)
    c.fillStyle=accent
    c.beginPath();c.moveTo(-W,-1.4);c.lineTo(W,-1.4);c.lineTo(.86*W,D)
    c.quadraticCurveTo(0,D+4,-.86*W,D);c.fill()
    c.fillStyle=ink
    for(const k of [-1,1]) {
      c.beginPath();c.moveTo(k*W*.23,D*.13);c.lineTo((k*.23+.28)*W,D*.13)
      c.lineTo((k*.23-.06)*W,D*.92);c.lineTo((k*.23-.34)*W,D*.92);c.fill()
    }
    c.restore()
  }
}
function neck(c,r,j,ink,accent){
  const g=r.g
  const z=j-(g.heads-1)*.5
  const X=g.neck*18.5+Math.abs(z)*1.5+z*11+2
  const base=g.bulk,F=hip(r,1)
  const Y=Math.min(-g.Y+z*19-2*(g.heads-1)+r.head+r.fold*.76+z*1.8*sin(r.phase*tau),-F-15)
  const wave=1.1*sin(tau*r.phase+j)+r.head*.22
  c.save();c.translate(g.half,F)
  c.fillStyle=ink
  // Wind-cut mane. Individual locks trail with a slight delay.
  c.save()
  c.translate(X,Y)
  c.scale(clamp((X+g.half*.3)/28,.52,1.25),.90)
  c.translate(-X,-Y)
  c.beginPath()
  c.moveTo(X-2,Y-7)
  c.bezierCurveTo(X-13,Y-15,X-18,Y+2+wave,X-31,Y-3+wave)
  c.quadraticCurveTo(X-26,Y+3+wave,X-17,Y-.5)
  c.bezierCurveTo(X-24,Y+5,X-28,Y+4+wave,X-33,Y+2+wave)
  c.quadraticCurveTo(X-26,Y+9+wave,X-17,Y+4)
  c.quadraticCurveTo(X-24,Y+11+wave,X-33,Y+8+wave)
  c.quadraticCurveTo(X-26,Y+15+wave,X-17,Y+9)
  c.quadraticCurveTo(X-21,Y+14+wave,X-29,Y+14+wave)
  c.quadraticCurveTo(X-22,Y+18+wave,X-13,Y+12)
  c.lineTo(X+1,Y-3);c.fill();c.restore()
  // Neck and face share one contour. Cut the eye and nostril out of the print.
  c.beginPath()
  c.moveTo(-12*base,-9*base)
  c.bezierCurveTo(-2,-17*base,X-13,Y-13,X-2,Y-7.2)
  c.quadraticCurveTo(X-4,Y-10,X-3.9,Y-14.6)
  c.quadraticCurveTo(X-.1,Y-12,X+1,Y-7.5)
  c.lineTo(X+2.7,Y-7.7)
  c.quadraticCurveTo(X+3,Y-12.3,X+7,Y-14.8)
  c.lineTo(X+5.9,Y-7.6)
  c.quadraticCurveTo(X+9,Y-8.5,X+12.5,Y-5.5)
  c.lineTo(X+9.9,Y-5.65)
  c.bezierCurveTo(X+11.9,Y-1.5,X+17.2,Y+1.9,X+21.3,Y+4.1)
  c.quadraticCurveTo(X+24,Y+5.9,X+21.4,Y+9)
  c.quadraticCurveTo(X+20.7,Y+10.5,X+17,Y+8.9)
  c.lineTo(X+19.8,Y+11.1)
  c.bezierCurveTo(X+16.5,Y+12.4,X+13.5,Y+7.4,X+6.7,Y+7.65)
  c.quadraticCurveTo(X+3.8,Y+9.25,X+.2,Y+7.25)
  c.bezierCurveTo(X-5,Y+19,14.8*base,8*base,6.6*base,10*base)
  c.lineTo(-1,-4);c.closePath()
  c.moveTo(X+8.6,Y-.6);c.arc(X+6.85,Y-.6,1.75,0,tau)
  c.moveTo(X+20.6,Y+5.5);c.arc(X+19.6,Y+5.5,1,0,tau)
  c.fill('evenodd')
  c.beginPath();c.arc(X+7.5,Y-.85,.83,0,tau);c.fill()
  if(ink!==accent){
    c.beginPath();c.moveTo(X+10.8,Y+7.9);c.lineTo(X+16.3,Y+1.6)
    c.lineTo(X+18.5,Y+2.9);c.lineTo(X+13.5,Y+9.0)
    c.fillStyle=accent;c.fill()
    c.beginPath();c.moveTo(X-1.5,Y-8);c.lineTo(X+2,Y+8)
    c.lineTo(X+4,Y+8);c.lineTo(X+.4,Y-7.5);c.fill()
  }
  c.restore()
}
export function drawRunner(ctx,r,x,baseline,scale=1,ink='#161925',accent='#ef3522'){
  const c=ctx
  c.save();c.translate(x,baseline);c.scale(scale,scale);c.translate(r.g.ox,0)
  c.fillStyle=ink
  tail(c,r)
  for(const f of r.feet)leg(c,r,f)
  body(c,r,ink)
  for(let i=0;i<r.g.heads;i++)neck(c,r,i,ink,accent)
  saddle(c,r,ink,accent)
  c.restore()
}
