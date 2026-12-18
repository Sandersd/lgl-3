// Frame space is measured in units of view height. World z is negative.
const {sin, cos, floor, pow, PI, abs, min, max} = Math
export const clamp = a => min(1, max(0, a))
export function makeRandom(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0
    return seed / 4294967296
  }
}
const knots = [
 [-1.40,.68,0],[-1,.642,.06],[-.75,.66,0],[-.51,.613,-.37],[-.34,.528,-.54],[-.235,.481,0],[-.135,.525,.58],[.07,.634,.42],[.28,.701,.17],[.58,.698,-.12],[1.35,.72,0]
]
const far = [[-1.35,.66,0],[-.7,.546,.08],[-.02,.625,.18],[.17,.626,-.127],[.38,.576,-.334],[.652,.49,0],[.92,.56,.32],[1.36,.65,0]]
const line = [[.461,-.219,-.73],[.481,-.235,-.77],[.531,-.254,0],[.654,-.15,1.04],[.767,-.081,0],[.892,-.203,-1.98],[1.14,-1.07,-3.8]]
const leading = [[-1.4,1.13,0],[-.38,1.03,-.18],[.03,.888,-.53],[.338,.788,-.21],[.60,.74,-.23],[.98,.608,-.31],[1.38,.596,0]]
export function arc(p,x) {
  let i=0
  while(i<p.length-2 && x>p[i+1][0]) i++
  const a=p[i],b=p[i+1],l=b[0]-a[0],t=clamp((x-a[0])/l)
  return a[1]+(b[1]-a[1])*t*t*(3-2*t) + l*t*(t-1)*(a[2]*(t-1)+b[2]*t)
}
export const ridge=x=>arc(knots,x)
export const spine=y=>arc(line,y)
export const near=x=>arc(leading,x)
export const crest=x=>arc(far,x)
export const traveler = { x:-.235, y:.4818, depth:.223, height:.055 }
export function layout(w,h){
  const aspect=w/h
  const tall=aspect<.94
  const width=tall?1.2:8/3
  const scale=Math.max(.91,Math.min(1.028, (width-.11)/aspect))
  const stretch=Math.max(1,aspect/(scale*(width-.11)))
  return {tall,width,stretch,offset:tall?.145:0,aspect,scale,w,h,unit:h*scale}
}
// Airborne saltation, a lee plume, two sheets of suspended flakes,
// a sunlit ripple band and a rotating eddy centered at the user's hand.
export class Spindrift {
  constructor(count) {
    this.count=count
    this.traceX=new Float32Array(48)
    this.traceY=new Float32Array(48)
    this.traceIndex=0
    this.traceClock=0
    this.seed=new Float32Array(count*8)
    this.pos=new Float32Array(count*4)
    this.style=new Float32Array(count*4)
    const rand=makeRandom(119243)
    for(let i=0;i<this.seed.length;i++) this.seed[i]=rand()
  }
  resetTrail({px,py,time}){
    this.traceX.fill(px)
    this.traceY.fill(py)
    this.traceClock=time
  }
  update(state,frame) {
    const {time:t,flow,gust:g,px,py,terrain,brush=0}=state
    // Keep older grains at their actual emission point during a drag.
    if(t-this.traceClock>1)this.resetTrail(state)
    while(t-this.traceClock>1/60){
      this.traceIndex=(this.traceIndex+1)%48
      this.traceX[this.traceIndex]=px
      this.traceY[this.traceIndex]=py
      this.traceClock+=1/60
    }
    const {offset,scale,aspect}=frame
    const {seed,pos,style,count}=this
    const vx=aspect/(2*scale), vy=.5/scale
    let active=0
    for(let i=0;i<count;i++){
      const n=i*8
      const a=seed[n],b=seed[n+1],c=seed[n+2],e=seed[n+3],f=seed[n+4],l=seed[n+5],m=seed[n+6],kind=seed[n+7]
      let x,y,z,s,intensity,shade,streak=1
      const q=a+flow*(.058+.085*e)
      const phase=q-floor(q)
      const arcH=4*phase*(1-phase)
      const sway=sin(phase*8+f*31+t*.7)
      const wide=(c-.5)*(f+.06)
      if(kind<.27) {
        // Clouds leave the illuminated rim at progressively different depths.
        const origin=-.236+(b-.5)*(.30+.73*f)
        x=origin-phase*(.22+.52*e+g*.18)
        y=terrain.rim(1,origin)-arcH*(.008+pow(c,3)*.067+g*.068)+.069*phase*phase
          +.024*wide+.009*phase*sway+.019*phase*sin(11*x+flow*.79)
        z=.22+.105*phase+.04*f
        s=.00042+.00112*m*m
        intensity=arcH*(.51+.66*g)
        shade=.2
      } else if(kind<.46) {
        // Curved swarms following the steep slip face.
        y=.473+.53*b
        x=spine(y)-phase*(.55*e+.22)+wide*.09
        const speed=flow*.65
        y+=phase*(.027+.046*sin(b*7+speed)*(.5+f)+.021*sway)-arcH*(.022+g*.12)
        x+=.014*sin(y*30+flow*1.24)
        y-=terrain.height(1,x,Math.max(0,y-ridge(x)))
        z=.25+b*.62+.056*e
        intensity=arcH*(.54+.73*g)
        s=.00048+.00185*m*m
        shade=.33
      } else if(kind<.67) {
        // Broader arcs of suspended mineral dust over the foreground.
        const u=a+flow*(.048+.039*b)
        const age=u-floor(u)
        x=1.29-2.58*age
        const h=sin(x*6.1+flow*.81+e*.8)
        y=terrain.rim(2,x)-.043+.033*h-.039*sin(x*3.8-.5)+.158*wide+.012*sway
          +.008*sin(x*25+.92*flow+f*3)-g*(.105+.075*e)
        z=.58+.39*b
        s=.00060+.00202*m*m
        intensity=clamp((1.28-abs(x))*2)*(.76+.76*g)
        shade=.45
      } else if(kind<.76) {
        x=.96-phase*1.93
        y=terrain.rim(0,x)+.011-.035*pow(c,2)+.031*wide+.011*sin(10*x+flow*.73+b*.58)-g*.08
        if(y>=terrain.rim(1,x))continue
        z=.166+.025*f
        s=.00048+.00095*m
        intensity=arcH*.59
        shade=.24
      } else if(kind<.887) {
        // Air close to the camera. A few grains go out of focus.
        const u=a+flow*(.024+b*b*.073)
        x=1.28-2.56*(u-floor(u))
        y=.08+.99*c+.055*sin(6*b+flow*.44+x*4)*e-.23*g*e
        z=.24+1.27*b*b
        s=.00044+.00225*m*m+(b>.935?.0046*e:0)
        intensity=(.38+.42*e)*(.41+.6*y)*(b>.935?.18:1)
        shade=.56
      } else {
        if(g<.002&&brush<.002)continue
        // Dust ejected from a vortex at the touch point.
        const age=(a+flow*(.114+.105*e)+t*(.88+e*.39))%1
        const ang=6.28318*b-4.5*age+f*.75
        const r=age*(.067+.258*f)
        const past=age*39,k=(this.traceIndex-floor(past)+48)%48,prev=(k+47)%48
        const u=past-floor(past)
        const handX=this.traceX[k]*(1-u)+this.traceX[prev]*u
        const handY=this.traceY[k]*(1-u)+this.traceY[prev]*u
        if(brush>g){
          // Loose grains detach, arc above the forming ridge and slip back down.
          const sweep=1.9*b-.986
          x=handX-offset+sweep*(.016+age*.13*f)-.044*age*age+.014*wide
          y=handY+.10*age*age-.112*age*c+.012*wide
          intensity=sin(age*PI)*brush*(.63+f*.68)
          s=.00039+.00143*m*m
          shade=.5
        }else{
          x=handX-offset+cos(ang)*r-.53*age*age+.03*wide
          y=handY+sin(ang)*r*.56-.15*age+.018*wide
          intensity=sin(age*PI)*g*1.57
          s=.00041+.00212*m*m
          shade=.62
        }
        z=.35+.87*age
      }
      x+=offset
      if(x>vx+.075||x<-.075-vx||abs(y-.5)>vy+.07)continue
      if(kind<.887){
        const centerX=x-offset+.235
        const centerY=y-traveler.y+.024
        intensity*=.22+.78*clamp((centerX*centerX+centerY*centerY)*820)
      }
      const sparkle=.5+.5*sin(22.7*l+timeCycle(t,l,b)+x*6)
      const flash=pow(sparkle,16)*pow(l,3.5)
      const glow=(.4+.56*f+2.13*flash)*intensity/(1+.67*g)
      s*=(1+.74*flash)*(1+.04*g)
      streak+=g*(.56+e*1.51)
      const j=active*4
      pos[j]=x/z
      pos[j+1]=(.5-y)/z
      pos[j+2]=-1/z
      pos[j+3]=s/z
      style[j]=glow
      style[j+1]=shade+.26*flash
      style[j+2]=streak
      style[j+3]=flash
      active++
    }
    this.active=active
  }
}
function timeCycle(t,l,b){return t*(1.65+3.23*b+3.11*l)}
