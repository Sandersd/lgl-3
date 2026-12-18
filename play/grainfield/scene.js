import {createJarScene} from './glass.js'
import * as T from 'three/webgpu'
import {vec2,vec3,vec4,float,attribute,positionLocal,positionWorld,normalWorld,uniform,
  texture,uv,cameraPosition,modelViewMatrix,cameraProjectionMatrix,reflect,exp,pow,
  dot,abs,max,min,mix,smoothstep,sin,cos,fract,normalize,length} from 'three/tsl'
import {N,C,DX,MAX,SIZE,minerals,randomStream,clamp} from './sim.js'

const TAU=Math.PI*2, {sqrt,sin:sn,cos:cs,exp:ex}=Math
const make=(n,count)=>new T.BufferAttribute(new Float32Array(n*count),count).setUsage(T.DynamicDrawUsage)
const ramp=v=>clamp(v,0,1)
function noiseTexture(){
  const data=new Uint8Array(512*512*4),random=randomStream(93012)
  for(let i=0;i<data.length;i++)data[i]=random()*256
  const tx=new T.DataTexture(data,512,512)
  tx.wrapS=tx.wrapT=T.RepeatWrapping
  tx.minFilter=tx.magFilter=T.LinearFilter
  tx.needsUpdate=true
  return tx
}

function pigmentSurface(sim,scene,t,noise,focus,fire){
  const geo=new T.PlaneGeometry(2,2,N-1,N-1)
  geo.rotateX(-Math.PI/2)
  const pos=geo.attributes.position.setUsage(T.DynamicDrawUsage)
  const pigment=make(SIZE,3),shading=make(SIZE,4)
  geo.setAttribute('pigment',pigment);geo.setAttribute('shading',shading)
  const index=[]
  for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){
    const a=j*N+i
    if(sim.r2[a]>1.04)continue
    index.push(a,a+N,a+1,a+N,a+N+1,a+1)
  }
  geo.setIndex(index)
  const mat=new T.MeshBasicNodeMaterial()
  const data=attribute('shading','vec4'),tint=attribute('pigment','vec3')
  const xz=positionWorld.xz
  const sample=texture(noise,xz.mul(1.124)),small=texture(noise,xz.mul(2.29))
  const grain=sample.r.sub(.5).mul(.53).add(small.b.sub(.5).mul(.43))
  const normal=normalize(vec3(data.x.negate(),1,data.y.negate()))
  const eye=normalize(cameraPosition.sub(positionWorld))
  const diffuse=max(0,dot(normal,vec3(-.786,.47,-.402)))
  const skyLight=max(0,dot(normal,vec3(.67,.34,.65)))
  const exposure=diffuse.mul(data.z).mul(1.24).add(.135).add(skyLight.mul(.145))
  const edge=length(xz)
  const darken=smoothstep(.938,1.008,edge).mul(.44).oneMinus()
  const under=vec3(.095,.072,.073).add(vec3(.025,.017,.01).mul(grain))
  const hotDist=dot(xz.sub(focus),xz.sub(focus))
  const beam=exp(hotDist.mul(-23)).mul(fire)
  const warmth=vec3(1.0,.97,.93).mul(exposure).add(vec3(.26,.194,.098).mul(beam))
  const bounce=vec3(.089,.041,.028).mul(diffuse.oneMinus()).mul(tint.r)
  const glancing=pow(max(0,dot(eye,reflect(vec3(.786,-.47,.402),normal))),14).mul(.34)
  const flecks=pow(sample.g,15).mul(.5).add(pow(small.r,18).mul(.8))
  const twinkle=pow(sin(t.mul(2.8).add(sample.b.mul(47)).add(xz.x.mul(9))).mul(.5).add(.5),8)
  const glints=flecks.mul(twinkle.mul(6.9).add(.72)).mul(data.z.mul(.79).add(.42))
  const sand=tint.mul(warmth.add(grain.mul(.56).mul(exposure.add(.19)))).add(bounce)
    .add(mix(tint,vec3(1,.94,.76),.45).mul(glints.add(glancing.mul(data.z)))).mul(darken)
  const cover=smoothstep(.0001,.005,data.w)
  const rgb=mix(under,sand,cover)
  mat.fragmentNode=vec4(rgb,1)
  const bed=new T.Mesh(geo,mat)
  bed.frustumCulled=false;bed.renderOrder=2
  scene.add(bed)
  const horizon=new Float32Array(SIZE),lowSun=new Float32Array(SIZE)
  let version=-1
  return ()=>{
    if(version===sim.version)return
    version=sim.version
    const {h,index,red,green,blue}=sim
    // Two broad ray sweeps from the studio key make ridges cast penumbrae
    // onto the sand behind them. Recomputed only on material motion.
    for(let i=0;i<N;i++){
      for(let j=0;j<N;j++){
        const a=j*N+i,k=index[a],y=h[k]
        if(!sim.exists[a]){horizon[a]=lowSun[a]=0}
        else if(!i||!j){horizon[a]=lowSun[a]=y}
        else{
          horizon[a]=Math.max(y,horizon[a-1]*.61+horizon[a-N-1]*.39-DX*.425)
          lowSun[a]=Math.max(y,lowSun[a-1]*.44+lowSun[a-N-1]*.56-DX*.26)
        }
      }
    }
    for(let a=0;a<SIZE;a++){
      if(sim.r2[a]>1.081)continue
      const k=index[a],y=h[k],l=h[index[k-1]??k],r=h[index[k+1]??k]
      const u=h[index[k-N]??k],d=h[index[k+N]??k]
      const sx=(r-l)*C*.5,sz=(d-u)*C*.5
      const shadow=.13+.58*ex(-48*(horizon[k]-y))+.29*ex(-29*(lowSun[k]-y))
      const contact=1-ramp((r+l+u+d-4*y)*22)*.36
      const height=sim.r2[a]>1.004?Math.min(.092,y):y
      pos.setY(a,height)
      shading.setXYZW(a,sx,sz,shadow*contact,y)
      pigment.setXYZ(a,red[k],green[k],blue[k])
    }
    pos.needsUpdate=pigment.needsUpdate=shading.needsUpdate=true
  }
}

function vessel(scene,noise){
  // A lathed, blackened bronze dish with rolled lip and fine turned bands.
  const profile=[[.002,-.077],[.88,-.077],[.93,-.073],[.964,-.062],[.998,-.04],[1.024,-.011],
    [1.036,.016],[1.042,.036],[1.044,.061],[1.043,.067],[1.041,.071],[1.044,.076],[1.044,.091],
    [1.043,.1],[1.04,.108],[1.035,.113],[1.025,.116],[1.016,.116],[1.009,.113],[1.004,.109],
    [1.001,.101],[.999,.084],[.995,-.004],[.98,-.019],[.002,-.019]]
  const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),320)
  const m=new T.MeshBasicNodeMaterial()
  m.side=T.DoubleSide
  const n=normalize(normalWorld),eye=normalize(cameraPosition.sub(positionWorld))
  const r=reflect(eye.negate(),n)
  const y=positionWorld.y,xz=positionWorld.xz
  const softbox=(x,y,z,sharp)=>pow(max(0,dot(r,normalize(vec3(x,y,z)))),sharp)
  const wide=softbox(-1,.19,.18,8).mul(.41).add(softbox(1,.2,-.5,6).mul(.34))
  const strip=softbox(-.9,.27,.4,63).mul(1.32).add(softbox(.93,.38,.28,80).mul(.66))
  const overhead=softbox(-.38,.8,-.73,14).mul(.89).add(softbox(.56,.92,.4,55).mul(.7))
  const lip=smoothstep(.094,.116,y)
  const fine=exp(abs(y.sub(.075)).mul(-1300)).mul(.83).add(exp(abs(y.sub(.061)).mul(-1000)).mul(.59))
  const turned=sin(y.mul(3700)).mul(.038)
  const grit=texture(noise,xz.mul(3.02)).r.sub(.5).mul(.09)
  const fresnel=pow(dot(n,eye).abs().oneMinus().max(0),3)
  const metal=wide.add(strip).add(overhead).add(.095).add(turned).add(grit)
  const gold=lip.mul(.69).add(fine).add(.27)
  const reflected=vec3(.91,.575,.296).mul(metal.mul(gold)).add(vec3(.046,.035,.037))
  const bright=vec3(1,.86,.6).mul(strip.mul(.23).add(fresnel.mul(.16)).add(lip.mul(overhead).mul(.36)))
  m.fragmentNode=vec4(reflected.add(bright),1)
  const dish=new T.Mesh(g,m);dish.renderOrder=1
  scene.add(dish)
  const base=new T.Mesh(new T.CircleGeometry(1,192),new T.MeshBasicMaterial({color:0x110d0b}))
  base.rotation.x=-Math.PI/2
  base.position.y=-.01
  scene.add(base)
  const shadow=new T.MeshBasicNodeMaterial()
  shadow.transparent=true;shadow.depthWrite=false
  const dist=length(uv().sub(.5)).mul(2)
  const smudge=smoothstep(.48,.98,dist).oneMinus().mul(.62).add(smoothstep(.605,.72,dist).oneMinus().mul(.32))
  shadow.fragmentNode=vec4(.011,.005,.004,smudge)
  const sh=new T.Mesh(new T.PlaneGeometry(3.17,3.17),shadow)
  sh.position.set(.027,-.084,.018)
  sh.rotation.x=-Math.PI/2
  sh.renderOrder=0;scene.add(sh)
}

// Billboard triangles carry a sharp lit center and a broad optical halo.
// Depth testing buries sparks behind the actual sand relief and rim.
function particles(scene,capacity,add=true){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
  const loc=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  const col=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('grain',loc);g.setAttribute('energy',col)
  const mat=new T.MeshBasicNodeMaterial()
  const particle=attribute('grain','vec4'),shade=attribute('energy','vec4')
  const center=modelViewMatrix.mul(vec4(particle.xyz,1))
  const size=abs(particle.w)
  const delta=positionLocal.xy.mul(size).mul(add?5.6:1.34)
  mat.vertexNode=cameraProjectionMatrix.mul(center.add(vec4(delta,0,0)))
  const q=uv().sub(.5).mul(2),r2=dot(q,q)
  if(add){
    const flare=exp(r2.mul(-35)).add(exp(r2.mul(-6)).mul(.153))
    const rays=exp(min(abs(q.x),abs(q.y)).mul(-32)).mul(exp(r2.mul(-4))).mul(.28)
    const core=flare.add(rays.mul(smoothstep(1,2,shade.w)))
    const soft=exp(r2.mul(-5.1))
    const img=mix(soft,core,smoothstep(-.00004,.00004,particle.w))
    mat.fragmentNode=vec4(shade.rgb.mul(img).mul(shade.w),1)
    mat.blending=T.AdditiveBlending
  }else{
    const alpha=smoothstep(.26,.88,r2).oneMinus().mul(.94)
    const side=shade.w.mul(.46).add(.43).add(q.y.sub(q.x).mul(.27))
    mat.fragmentNode=vec4(shade.rgb.mul(side),alpha)
  }
  mat.transparent=true;mat.depthWrite=false
  const dust=new T.Mesh(g,mat)
  dust.frustumCulled=false;dust.renderOrder=add?5:4
  scene.add(dust)
  let count=0
  return {
    add(x,y,z,r,red,green,blue,a){
      if(count>=capacity)return
      loc.setXYZW(count,x,y,z,r)
      col.setXYZW(count,red,green,blue,a)
      count++
    },
    copy(spice){
      loc.array.set(spice.p.subarray(0,spice.count*4))
      col.array.set(spice.tint.subarray(0,spice.count*4))
      count=spice.count
    },
    finish(){
      g.instanceCount=count
      loc.clearUpdateRanges();col.clearUpdateRanges()
      if(count){loc.addUpdateRange(0,count*4);col.addUpdateRange(0,count*4)}
      loc.needsUpdate=col.needsUpdate=true
      count=0
    }
  }
}
function glitter(scene,sim){
  const solid=particles(scene,MAX,false),dust=particles(scene,MAX+18500)
  const random=randomStream(1434)
  const seeds=Float32Array.from({length:15500*6},random)
  return (t,camera)=>{
    const {p,tint,h,source:src,brush,material}=sim
    const gl=minerals[material].gleam
    solid.copy(sim);solid.finish()
    for(let i=0;i<sim.count;i++){
      const k=i*4
      const r=tint[k],g=tint[k+1],b=tint[k+2]
      let hot=(.67+.33*sn(t*9+i*.056))*tint[k+3]
      if(brush?.tool==='vortex'&&sim.swirl[i]>0){
        // Highlights travel up both sides of the rotating column.
        const angle=Math.atan2(p[k+2]-brush.z,p[k]-brush.x)
        const band=.5+.5*cs(2*angle+10*p[k+1]-t*13)
        hot*=.63+2.64*band**5
      }
      dust.add(p[k],p[k+1],p[k+2],p[k+3]*(.87+.22*hot),r+.14,g+.11,b+.052,hot*.76)
    }
    // The feed is a luminous spiral converging on the physical emitter.
    if(src.glow>.005){
      for(let i=0;i<6100;i++){
        const k=6*i,a=seeds[k],b=seeds[k+1],c=seeds[k+2],d=seeds[k+3],e=seeds[k+4],f=seeds[k+5]
        const progress=(a+t*(.395+.029*d))%1,w=1-progress
        const fringe=i<1450
        const spread=fringe?.112:.026
        const arm=(i%3)*TAU/3
        const phi=arm+t*1.26+progress*6.1+(c-.5)*(.55+progress*1.3)
        const radius=.011+.395*w*w+(b-.5)*spread*(1.1+w)+.012*sn(t*1.6+phi*2)*w
        const y=src.y+w*.217+(e-.5)*(.026+spread)*(w+.2)+.04*w*sn(phi+.5)
        const bright=(fringe?.39:.8)*src.glow*(.56+d*.75)*Math.min(1,progress*4)*(.35+.74*sn(t*1.8+e*31)**2)
        const size=.00145+.0032*f**2+(d>.982?.004:0)
        dust.add(src.x+cs(phi)*radius,y,src.z+sn(phi)*radius,size,gl[0],gl[1],gl[2],bright)
      }
      for(let i=0;i<10;i++){
        const u=i/10
        dust.add(src.x,src.y-u*(src.y-sim.sample(src.x,src.z)),src.z,-(.046+.024*u),gl[0],gl[1]*.76,gl[2]*.56,.075*src.glow)
      }
      dust.add(src.x,sim.sample(src.x,src.z)+.035,src.z,-.118,...gl,.136*src.glow)
    }
    // Grazing light flashes along the outgoing wave and follows the relief.
    if(sim.wave){
      const {x,z,start}=sim.wave,age=t-start
      if(age<.48){
        const r=.045+age*(2.4-age*1.85)
        const power=1.54*(1-age/.48)**1.8
        for(let i=0;i<1650;i++){
          const j=i*6,angle=TAU*seeds[j]
          const rad=r+(seeds[j+1]-.5)*(.043+age*.12)
          const u=x+cs(angle)*rad,v=z+sn(angle)*rad
          if(u*u+v*v>.982)continue
          const y=sim.sample(u,v)
          if(y<.004)continue
          const n=Math.round(u*C+C)+N*Math.round(v*C+C)
          dust.add(u,y+.006+seeds[j+3]**3*.015,v,.0025+.006*seeds[j+2]**3,sim.red[n]+.21,sim.green[n]+.19,sim.blue[n]+.15,power)
        }
      }
    }
    // Facets fixed to the material flash as the view and light change.
    for(let i=6100;i<14700;i++){
      const k=i*6,a=seeds[k],b=seeds[k+1],c=seeds[k+2],d=seeds[k+3],e=seeds[k+4],f=seeds[k+5]
      const phase=sn((t*.86+camera*.97)*(1.3+d*3.7)+f*TAU)
      if(phase<.36&&e<.77)continue
      const rad=.991*sqrt(b),x=cs(TAU*a)*rad,z=sn(TAU*a)*rad
      const j=clamp(Math.round(z*C+C)*N+Math.round(x*C+C),0,SIZE-1)
      if(h[j]<.004)continue
      const flash=Math.max(0,phase)**12
      const strength=(.13+flash*1.54)*(.37+c*.93)
      const size=(.00126+.00285*e*e)*(1+flash*.55)+(c>.986?.004*flash:0)
      dust.add(x,sim.sample(x,z)+.0022,z,size,sim.red[j]+.14,sim.green[j]+.18,sim.blue[j]+.16,strength)
    }
    for(let i=14700;i<15500;i++){
      const k=i*6,a=seeds[k],b=seeds[k+1],c=seeds[k+2],d=seeds[k+3],e=seeds[k+4],f=seeds[k+5]
      const y=.12+((a+t*(.009+d*.024))%1)*1.44
      const phi=c*TAU+t*.041
      const rad=sqrt(b)*1.34
      dust.add(rad*cs(phi)+.046*sn(t*.4+f*32),y,rad*sn(phi),.0012+.0035*e**3,...gl,(.075+f**4*.54)*ramp(1.56-y)*(.53+.46*sn(t*1.5+e*12)))
    }
    dust.finish()
  }
}
export async function createScene(canvas,sim,onLost){
  let adapter
  try{adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})}catch{}
  let renderer
  const hardware=adapter||canvas.getContext('webgl2',{failIfMajorPerformanceCaveat:true,alpha:false,antialias:false})
  if(hardware){
    renderer=new T.WebGPURenderer({canvas,alpha:false,antialias:!!adapter,powerPreference:'high-performance',forceWebGL:!adapter})
    await renderer.init()
    renderer.outputColorSpace=T.LinearSRGBColorSpace
    renderer.setClearColor(0x000000,1)
    if(onLost)renderer.onDeviceLost=onLost
  }
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(36,1,.08,30)
  const time=uniform(0),focus=uniform(new T.Vector2()),fire=uniform(0)
  const noise=noiseTexture()
  // Keep the backdrop in the same framebuffer as the additive particles.
  const backdrop=new T.MeshBasicNodeMaterial()
  backdrop.vertexNode=vec4(positionLocal.xy,.999,1)
  backdrop.depthWrite=false
  backdrop.depthTest=false
  const vignette=length(uv().sub(vec2(.479,.555)).mul(vec2(1.28,.91)))
  const grain=texture(noise,uv().mul(vec2(2.39,1.43))).g.sub(.5).mul(.044)
  const bg=mix(vec3(.04,.036,.038),vec3(.222,.136,.084),exp(vignette.mul(vignette).mul(-11.6)))
  backdrop.fragmentNode=vec4(bg.add(grain),1)
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),backdrop)
  sky.frustumCulled=false
  sky.renderOrder=-5
  scene.add(sky)
  const terrain=pigmentSurface(sim,scene,time,noise,focus,fire)
  vessel(scene,noise)
  const grains=glitter(scene,sim)
  const cpu=renderer?null:(await import('./software.js')).software(canvas,scene,camera,sim)
  const ray=new T.Raycaster(),coords=new T.Vector2(),at=new T.Vector3()
  const lookAt=new T.Vector3()
  let width,height,aspect,fit=1,azimuth=0
  return {
    jar:sim=>createJarScene(sim,renderer,canvas,sky,noise,particles),
    mode:cpu?'Software':renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2',
    resize(w,h,pixelRatio){
      width=w;height=h;aspect=w/h
      if(cpu)cpu.resize(w,h,pixelRatio)
      else{
        renderer.setPixelRatio(pixelRatio)
        renderer.setSize(w,h,false)
      }
      camera.aspect=aspect
      const portrait=w<=850&&h>520
      const free=h<=520?72:portrait?(h<=650?169:197):h<=650?114:168
      const floor=1-free/h
      const top=portrait?110/h:Math.max(.045,48/h)
      fit=Math.min((floor-top)*.54,aspect*(portrait?.462:.429))
      const offset=(.5-(top+floor)*.5-.021)*h
      camera.setViewOffset(w,h,0,offset,w,h)
      camera.fov=2*Math.atan(1/(2*fit*3.48))*180/Math.PI
      camera.updateProjectionMatrix()
    },
    pose(yaw,tilt,zoom,shake=0){
      azimuth=yaw
      const d=3.63*(1+.108*ramp((tilt-.57)*2.3))/zoom
      const lift=.274-.154*ramp((tilt-.5)*2.9)
      const x=sn(yaw)*cs(tilt)*d,z=cs(yaw)*cs(tilt)*d
      lookAt.set(0,lift,0)
      camera.position.set(x+shake,sn(tilt)*d+lift,z)
      camera.lookAt(lookAt)
      camera.updateMatrixWorld()
    },
    hit(px,py,lock=false){
      coords.set(2*px/width-1,1-2*py/height)
      ray.setFromCamera(coords,camera)
      const {origin,direction}=ray.ray
      if(direction.y>=-.0001)return null
      let start=Math.max(0,(.97-origin.y)/direction.y),end=(0-origin.y)/direction.y
      for(let t=start;t<=end+.011;t+=.012){
        ray.ray.at(t,at)
        if(at.x*at.x+at.z*at.z>1)continue
        if(at.y<=sim.sample(at.x,at.z)+.008){
          const q=clamp(.976/Math.max(.01,Math.hypot(at.x,at.z)),0,1)
          return {x:at.x*q,z:at.z*q}
        }
      }
      ray.ray.at((.10-origin.y)/direction.y,at)
      const r=Math.hypot(at.x,at.z)
      if(!lock&&r>1.09)return null
      const f=.974/Math.max(.974,r)
      return {x:at.x*f,z:at.z*f}
    },
    draw(){
      const {clock:t,source:src}=sim
      time.value=t
      focus.value.set(src.x,src.z)
      fire.value=src.glow
      terrain();grains(t,azimuth)
      if(cpu)cpu.render()
      else renderer.render(scene,camera)
    }
  }
}
