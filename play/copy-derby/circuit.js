// The Derby camera tracks each runner’s timing point at the muzzle. The local
// race stays in metres. The camera compresses large gaps beyond the pack.
import * as T from './lib/three.module.min.js'
import {makePony} from './pony.js'
import {stadium,glow,texture} from './stadium.js'

const {sin,cos,abs,min,max,exp}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const V=T.Vector3
const cream='#fff6d8'
const ink='#231e39'

export function createCircuit(canvas,group,kind,inks,quiet=false){
  const moon=kind==='moon',pop=kind==='spring',n=group.length
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-10,10,10,-10,.5,180)
  const lane=moon?6.1:pop?5.9:5.55
  const mat=glow()
  const track=stadium(scene,n,lane,kind,mat)
  const sun=new T.DirectionalLight(moon?'#d5e7ff':'#ffeac8',moon?1.89:2.05)
  const rim=new T.DirectionalLight(moon?'#ffbb80':'#caeaff',moon?2.42:2)
  scene.add(new T.HemisphereLight(moon?'#b4c8ff':'#fffaf4',moon?'#e2b8f2':'#f4d8dd',moon?1.64:1.8),sun,sun.target,rim,rim.target)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.025
  sun.shadow.bias=-.00043
  sun.shadow.intensity=.65
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:16,bottom:-16,near:.2,far:72})
  sun.shadow.camera.updateProjectionMatrix()
  const photos=group.map((a,i)=>{
    const col=inks[a.index]||'#2255de',r=a.runner,g=r.g
    const pony=makePony(r,col)
    const scale=min(1.13,2.96*42/g.h,6.43*42/g.w)
    pony.root.scale.setScalar(scale)
    const width=(g.w+7)*scale/42,height=g.h*scale/42
    const nose=scale*(g.half+18.5*g.neck+23+4*(g.heads-1))/42
    const z=(i-.5*(n-1))*lane
    const shadow=new T.Mesh(new T.PlaneGeometry(width*1.02,1.65),
      new T.MeshBasicMaterial({map:mat,transparent:true,depthWrite:false,color:'#452742'}))
    shadow.rotation.x=-Math.PI*.5
    const tag=texture(128,128,(ctx,w,h)=>{
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='italic 900 77px sans-serif'
      for(const [c,radius] of [[ink,63],[cream,58],[col,51]]){
        ctx.fillStyle=c;ctx.beginPath();ctx.arc(w/2,h/2,radius,0,2*Math.PI);ctx.fill()
      }
      ctx.fillStyle=cream;ctx.fillText(String(a.index+1),w/2-1,h/2+5)
    })
    const badge=new T.Sprite(new T.SpriteMaterial({map:tag,depthTest:false,depthWrite:false,transparent:true}))
    badge.renderOrder=12
    scene.add(pony.root,shadow,badge)
    return {a,pony,shadow,badge,width,height,nose,z,scale,u:0,v:0,rx:0,ry:0}
  })
  const widest=max(...photos.map(p=>p.width))
  const white=new T.Color(cream)
  const spark=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial(),group.length*18+142)
  spark.frustumCulled=false;spark.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(spark)
  const unit=new T.Object3D(),scratch=new V(),color=new T.Color()
  const palette=['#f94530','#2b7fee','#ffcc15','#ff6ca0','#27c68b',cream].map(c=>new T.Color(c))
  let sparks=0
  function particle(x,y,z,w,h,d,th,c){
    unit.position.set(x,y,z);unit.scale.set(w,h,d);unit.rotation.set(th,th*.6,-th*.8)
    unit.updateMatrix();spark.setMatrixAt(sparks,unit.matrix);spark.setColorAt(sparks++,c)
  }
  let width=1,height=1,dpr=0,disposed=false,winning=-1,frameX,slow=0,cap=1.55
  const at=new V()
  function render(clock,dt,availableBottom=.78){
    if(disposed)return
    let w=canvas.clientWidth,h=canvas.clientHeight
    if(!(w&&h))return
    // Drop resolution only on sustained slow devices. Never switch mid-finish.
    if(dt>0&&dt<.22&&clock<7&&cap>.87){
      slow=clamp(slow+dt*(dt>.044?1:-.60),0,1)
      if(slow>.77){cap=cap>1.1?1.08:.86;slow=0}
    }
    const density=min(cap,globalThis.devicePixelRatio||1,Math.sqrt(1850000/(w*h)))
    if(w!==width||h!==height||density!==dpr){
      width=w;height=h;dpr=density
      renderer.setPixelRatio(dpr)
      renderer.setSize(w,h,false)
    }
    const bottom=clamp(availableBottom,.48,.88)
    let lead=0,last=100
    for(const a of group){
      lead=max(lead,min(100,a.runner.x));last=min(last,a.runner.x)
      if(a.time&&winning<0)winning=a.time
    }
    const aspect=w/h,mobile=clamp((1.18-aspect)/.72,0,1)
    const intro=quiet?0:1-smooth((clock+2.42)/3.71),end=smooth((lead-75)/24)
    const ride=quiet?0:sin(max(0,clock)*.77+.23)
    const yaw=(.19+.79*intro-.225*ride)*(1-.82*end)*(1-.68*mobile)
    const boom=quiet?0:(1-smooth((clock+2.12)/2.51))*(1-.75*mobile)
    const pitch=.52+.145*mobile-(n===2?.39:.325)*boom+.048*ride+.086*end
    const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch)
    const span=(n-1)*lane,top=.211+.014*mobile,center=(top+bottom)/2+.079*boom
    // Symmetric vertical frustum with a shifted optical centre for both HUDs.
    const usable=bottom-top
    const viewH=(span*(sp*cy+boom*.175)+2.84+abs(sy)*1.64+boom*.82+(moon||pop?.47:0))/usable
    const minW=widest*1.37+abs(sy)*span+2.59
    const viewW=max(minW,viewH*aspect)
    const cameraH=viewW/aspect
    const slack=max(1.48,(viewW*.865-abs(sy)*span)/cy-widest)
    const runout=smooth((lead-93)/7)
    const room=slack*(1-.27*runout)
    // Keep a linear near field where noses contest. Compress only remote gaps.
    const gap=d=>{
      const split=min(room*.46,3.1)
      return d<split?d:split+(room-split)*(1-exp(-(d-split)/(room-split)))
    }
    const spread=gap(lead-last)
    const coasting=slack-room
    const centerX=lead-.5*spread-.5*widest+.5*coasting
    const lookAhead=(slack-spread-coasting)*(.17+.13*intro)*(1-.7*end)
    const newX=centerX+lookAhead
    if(frameX==null)frameX=newX
    frameX=clamp(frameX+(newX-frameX)*(1-exp(-max(0,dt)*13)),newX-.38,newX+.38)
    at.set(frameX,1.11,0)
    camera.position.set(frameX+66*sy*cp,at.y+66*sp,66*cy*cp)
    camera.lookAt(at)
    camera.left=-viewW*.5;camera.right=viewW*.5
    camera.top=cameraH*center;camera.bottom=camera.top-cameraH
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    sun.position.set(frameX+12,27,12)
    rim.position.set(frameX-12,18,-15)
    sun.target.position.set(frameX,0,0);rim.target.position.set(frameX,0,0)
    track.animate(clock,group)
    const factor=w/viewW
    sparks=0
    for (const p of photos) {
      const {a,pony,height,width,nose,z,badge,shadow}=p,r=a.runner
      const ahead=r.x-lead>0?coasting*(1-exp((lead-r.x)/max(.41,coasting))):-gap(lead-r.x)
      const x=lead+ahead-nose
      const jump=a.hop*lane*.67
      p.worldX=x
      pony.root.position.set(x,jump,z)
      pony.root.rotation.z=clamp(a.up*.047,-.128,.133)
      pony.update(r,dt)
      shadow.position.set(x,.034,z)
      shadow.material.opacity=.52/(1+jump*1.52)
      shadow.scale.y=1+jump*.28
      const tagSize=clamp(factor*.64,17,34)/factor
      badge.scale.setScalar(tagSize)
      // Lane medallions sit on the track behind their racers.
      const badgeX=x-width*.47-tagSize*.31
      badge.position.set(badgeX,.33+jump*.35,z)
      scratch.set(x,jump+height*.45,z).project(camera)
      p.u=(scratch.x*.5+.5)*w;p.v=(.5-scratch.y*.5)*h
      p.rx=max(29,width*factor*.53);p.ry=max(23,height*factor*.51)
      if(!quiet&&clock>0&&r.v>1){
        const reach=r.g.half*p.scale/42
        const boost=a.kick
        const hue=color.set(inks[a.index]).lerp(white,.47)
        for(let j=0;j<14;j++){
          const u=(clock*(1.7+j%4*.18)+j*.387)%1
          const flip=j%2?1:-1
          if(jump>.07&&!boost&&!moon)continue
          const size=(1-u)*(.04+boost*.09)*(1+j%3*.37)
          particle(x-reach-.08-u*(1.77+boost*2.4),.065+sin(Math.PI*u)*(.13+.123*(j%4)+boost*.7)+jump*(1-u),
            z+flip*(.19+u*.58),size*(1+.85*boost),size,size,7*u,
            boost>.09?j%2?hue:palette[2]:moon?palette[5]:pop?palette[3]:palette[5])
        }
      }
    }
    if(!quiet&&winning>=0){
      const life=clock-winning
      for(let i=0;i<142;i++){
        const t=life-(i%19)*.044
        if(t<0||t>1.97)continue
        const side=i%2?1:-1
        const y=.9+t*(6+i%8)-6.2*t*t
        if(y<0)continue
        particle(100+sin(i*9.1)*t*5.3,y,side*(lane*n*.48-(2+i%9)*t),.12,.062,.024,9*t+i,palette[i%6])
      }
    }
    spark.count=sparks
    if(sparks){spark.instanceMatrix.needsUpdate=true;spark.instanceColor.needsUpdate=true}
    renderer.render(scene,camera)
  }
  const ray=new T.Raycaster(),ground=new T.Plane(new V(0,1,0),0)
  function pick(clientX,clientY){
    if(disposed||frameX==null)return -1
    const rect=canvas.getBoundingClientRect()
    const x=clientX-rect.left,y=clientY-rect.top
    if(x<0||x>rect.width||y<0||y>rect.height)return -1
    let candidate=-1,score=1.12
    for(const p of photos){
      const dist=((p.u-x)/p.rx)**2+((p.v-y)/p.ry)**2
      if(dist<score){score=dist;candidate=p.a.index}
    }
    if(candidate>=0)return candidate
    ray.setFromCamera({x:x/rect.width*2-1,y:1-y/rect.height*2},camera)
    if(!ray.ray.intersectPlane(ground,scratch))return -1
    const index=Math.floor(scratch.z/lane+n*.5)
    return index>=0&&index<n?index:-1
  }
  function dispose(){
    if(disposed)return
    disposed=true
    for(const p of photos)p.pony.dispose()
    const resources=new Set([track.sky,mat])
    scene.traverse(o=>{
      if(o.geometry&&!o.isSprite)resources.add(o.geometry)
      if(o.material)for(const m of [o.material].flat()){
        resources.add(m);if(m.map)resources.add(m.map)
      }
      if(o.isInstancedMesh)o.dispose()
    })
    resources.forEach(r=>r.dispose())
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {render,pick,dispose}
}
