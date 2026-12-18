// Kinetic studies in two dimensions. All coordinates are local to the canvas.
const {PI, sin,cos,exp,hypot,abs,min,max} = Math
const tau = PI*2
const unit = n => max(0,min(1,n))

function ramp(g,stops) {
  for(const [at,color] of stops) g.addColorStop(at,color)
  return g
}
function glow(c,x,y,w,h,color) {
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  c.fillStyle=ramp(c.createRadialGradient(0,0,0,0,0,1),[[0,color],[1,color.slice(0,7)+'00']])
  c.fillRect(-1,-1,2,2)
  c.restore()
}

// An extruded graph. Each slice changes phase across the fold.
function bullpen(c,w,h,t,x,y) {
  c.fillStyle=ramp(c.createLinearGradient(0,0,w,h),[[0,'#ebff11'],[.6,'#ceff1f'],[1,'#b5fa10']])
  c.fillRect(0,0,w,h)
  const corners=[[0,.7],[.17,.43],[.28,.56],[.42,.21],[.53,.46],[.61,.33],[.67,.41],[.84,.05],[1,.21]]
  glow(c,w*.43,h*.56,w*.54,h*.28,'#94db0899')
  c.lineJoin='round'
  const count=41
  const slices=[]
  let left=w,right=0,top=h,bottom=0
  for(let i=0;i<count;i++){
    const k=i/(count-1),a=t+k*3.1
    const point=(j,z=0)=>{
      const [px,py]=corners[j],f=sin(px*PI)
      return [
        w*(.066+.689*px+k*.175+(k-.5)*.114*sin(6*px+t)+f*.02*sin(a+px*5)+x*.04*(k-.5)),
        h*(.068+.766*py+k*.21+.079*sin(px*12+a*.8)+.093*f*cos(k*5-5*px)+.08*f*y+z)
      ]
    }
    const points=corners.map((_,j)=>point(j))
    slices.push(points)
    for(const [a,b] of points){
      left=min(left,a);right=max(right,a);top=min(top,b);bottom=max(bottom,b+h*.099)
    }
  }
  c.save()
  c.translate(w*.5,h*.5)
  c.scale(w*.85/(right-left),h*.825/(bottom-top))
  c.translate(-(left+right)*.5,-(top+bottom)*.5)
  const band=ramp(c.createLinearGradient(w*.07,h*.42,w*.91,h*.71),[
    [0,'#181d15'],[.32,'#040708'],[.52+.17*sin(t),'#222923'],[.87,'#040708'],[1,'#1f221a']])
  for(const points of slices){
    c.beginPath()
    for(const [a,b] of points) c.lineTo(a,b)
    for(let j=points.length-1;j>=0;j--) c.lineTo(points[j][0],points[j][1]+h*.099)
    c.closePath()
    c.fillStyle=band
    c.fill()
    c.strokeStyle='#ceff1f'
    c.lineWidth=h*.00232
    c.stroke()
  }
  c.restore()
}

// Trefoil centerline. Orient its cross section in the normal plane.
function knot(a,yaw,tilt) {
  const x=sin(a)+2*sin(2*a),u=cos(a)-2*cos(2*a),v=1.3*sin(3*a)
  const y=u*cos(tilt)-v*sin(tilt),z=u*sin(tilt)+v*cos(tilt)
  return [x*cos(yaw)+z*sin(yaw),y,z*cos(yaw)-x*sin(yaw)]
}
function norm(x,y,z){
  const k=1/(hypot(x,y,z)||1)
  return [x*k,y*k,z*k]
}
function predicate(c,w,h,t,x,y){
  c.fillStyle=ramp(c.createLinearGradient(0,0,w,h),[[0,'#1b50ff'],[.57,'#1926ec'],[1,'#110ec6']])
  c.fillRect(0,0,w,h)
  glow(c,.57*w,h*.55,.6*w,h*.43,'#13005cbb')
  const yaw=.12+.31*x+.11*sin(t*.57),tilt=.39+.315*y+.16*cos(t*.73),roll=-.525+.135*sin(t*.6)
  const path=a=>knot(a,yaw,tilt)
  const rings=[],n=214
  let left=w,right=0,top=h,bottom=0
  const scale=min(w*.12,h*.139)
  const project=(x,y,z)=>{
    const k=scale*14/(14-z)
    return [w*.5+(x*cos(roll)-y*sin(roll))*k,h*.48+(y*cos(roll)+x*sin(roll))*k]
  }
  for(let i=0;i<n;i++){
    const u=(i+t*.27)*tau/n
    const a=path(u),b=path(u+.001)
    const [tx,ty,tz]=norm(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const [nx,ny]=norm(ty,-tx,0)
    const bx=-tz*ny,by=tz*nx,bz=tx*ny-ty*nx
    const r=.706+.051*cos(u*5+t)
    const p=project(...a)
    const edge=project(a[0]+nx*r,a[1]+ny*r,a[2])
    const side=project(a[0]+bx*r,a[1]+by*r,a[2]+bz*r)
    const q=edge[0]-p[0],d=edge[1]-p[1],j=side[0]-p[0],l=side[1]-p[1]
    const ex=hypot(q,j),ey=hypot(d,l)
    left=min(left,p[0]-ex);right=max(right,p[0]+ex)
    top=min(top,p[1]-ey);bottom=max(bottom,p[1]+ey)
    rings.push({p,q,d,j,l,z:a[2],r:scale*r})
  }
  c.save()
  c.translate(w*.5,h*.5)
  const fit=min(w*.72/(right-left),h*.819/(bottom-top))
  c.scale(min(w*.845/(right-left),fit*1.26),fit*1.014)
  c.translate(-(left+right)*.5,-(top+bottom)*.5)
  rings.sort((a,b)=>a.z-b.z)
  for(const {p,q,d,j,l,z,r} of rings){
    const light=unit(.4+z*.19)
    const x=p[0],y=p[1]
    c.beginPath()
    c.save()
    c.transform(q,d,j,l,x,y)
    c.arc(0,0,1,0,tau)
    c.restore()
    c.fillStyle='#10085f70';c.fill()
    c.strokeStyle='#12095072';c.lineWidth=scale*.066;c.stroke()
    c.strokeStyle=ramp(c.createLinearGradient(x-r*.45,y-r*.75,x+r*.45,y+r*.75),[
      [0,'#fdffff'],[.18,'#d7ebff'],[.28,'#ffffff'],[.48,'#828fff'],[.52,'#4145bd'],[.69,'#86bdff'],[.73,'#ffffff'],[.93,'#a6adff'],[1,'#cfdfff']])
    c.globalAlpha=.62+.38*light
    c.lineWidth=scale*.043*(.9+light*.5)
    c.stroke()
    c.globalAlpha=1
  }
  c.restore()
}

export function plate(canvas,slug){
  const shape=slug==='bullpen'?bullpen:predicate
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)return ()=>{}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let on=false,visible=true,playing=0,prev=0,t=0,dtSpeed=0
  let w,h,x=0,y=0,u=0,v=0
  function draw(){
    if(w&&h) shape(ctx,w,h,t,x,y)
  }
  function frame(now) {
    playing=0
    if(document.hidden||!visible||reduced.matches)return
    if(prev&&now-prev<1000/48){sync();return}
    const dt=prev?min(.08,(now-prev)*.001):.016
    prev=now
    const a=1-exp(-dt*8)
    x+=(u-x)*a
    y+=(v-y)*a
    dtSpeed+=((on?.72:0)-dtSpeed)*a
    t+=dt*dtSpeed
    draw()
    sync()
  }
  function sync(){
    const active=visible&&!document.hidden&&!reduced.matches&&(on||dtSpeed+abs(x)+abs(y)>.001)
    if(active&&!playing)playing=requestAnimationFrame(frame)
    if(!active){
      if(playing)cancelAnimationFrame(playing)
      playing=prev=0
      if(reduced.matches&&t+x*x+y*y>0) {x=y=t=dtSpeed=0;draw()}
    }
  }
  function size(){
    const rect=canvas.getBoundingClientRect()
    const dpr=min(2,devicePixelRatio||1,1600/max(1,rect.width,rect.height))
    const nw=Math.round(rect.width*dpr),nh=Math.round(rect.height*dpr)
    if(nw===w&&nh===h)return
    w=canvas.width=nw
    h=canvas.height=nh
    draw()
  }
  function move(e){
    if(reduced.matches||(e.pointerType==='touch'&&host!==canvas)) return
    const box=canvas.getBoundingClientRect()
    u=unit((e.clientX-box.left)/box.width)*2-1
    v=unit((e.clientY-box.top)/box.height)*2-1
    on=true
    sync()
  }
  function leave(){
    u=v=0
    on=false
    sync()
  }
  function lift(e){if(e.pointerType==='touch')leave()}
  const watch=new ResizeObserver(size)
  watch.observe(canvas)
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()})
  io.observe(canvas)
  const host=canvas.closest('a,button')||canvas
  host.addEventListener('pointerup',lift)
  host.addEventListener('pointerenter',move)
  host.addEventListener('pointermove',move)
  host.addEventListener('pointerleave',leave)
  host.addEventListener('pointercancel',leave)
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',sync)
  size()
  return ()=>{
    watch.disconnect();io.disconnect()
    host.removeEventListener('pointerup',lift)
    host.removeEventListener('pointerenter',move)
    host.removeEventListener('pointermove',move)
    host.removeEventListener('pointerleave',leave)
    host.removeEventListener('pointercancel',leave)
    document.removeEventListener('visibilitychange',sync)
    reduced.removeEventListener('change',sync)
    if(playing)cancelAnimationFrame(playing)
  }
}

