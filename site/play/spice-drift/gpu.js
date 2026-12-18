import * as T from 'three/webgpu'
import {uv, vec2, vec3, vec4, uniform, texture, attribute, positionLocal, cameraProjectionMatrix, modelViewMatrix, smoothstep, abs, exp, dot, min, pow} from 'three/tsl'
import {traveler, makeRandom, spine} from './field.js'
import {bands, W, NX, NY, STRIDE, DX, xAt, depth} from './sand.js'

function noiseMap() {
  const size=512, pixels=new Uint8Array(size*size*4), random=makeRandom(964)
  const layer=new Float32Array(size*size)
  for(let ch=0;ch<3;ch++) {
    layer.fill(0)
    let amplitude=1
    for(let f=ch===0?8:ch===1?16:48;f<=512;f*=2){
      const a=Float32Array.from({length:f*f},()=>random()-.5)
      for(let y=0;y<size;y++){
        const v=y*f/size, iv=Math.floor(v), dv=v-iv, s=dv*dv*(3-2*dv)
        const b=iv*f, c=((iv+1)%f)*f
        for(let x=0;x<size;x++){
          const u=x*f/size, iu=Math.floor(u),u1=(iu+1)%f,du=u-iu,r=du*du*(3-2*du)
          const k=a[b+iu]*(1-r)+a[b+u1]*r
          const m=a[c+iu]*(1-r)+a[c+u1]*r
          layer[y*size+x]+=(k+(m-k)*s)*amplitude
        }
      }
      amplitude*=.61
    }
    for(let i=0;i<layer.length;i++)pixels[i*4+ch]=Math.min(255,Math.max(0,128+layer[i]*139))
  }
  for(let j=3;j<pixels.length;j+=4)pixels[j]=255
  const tex=new T.DataTexture(pixels,size,size)
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}
function map(img) {
  const tx=new T.Texture(img)
  tx.needsUpdate=true
  return tx
}

function meshFor(scene,geometry,order,blend=false){
  const material=new T.MeshBasicNodeMaterial()
  material.depthTest=material.depthWrite=false
  if(blend){
    material.transparent=true
    material.blending=T.AdditiveBlending
  }
  const obj=new T.Mesh(geometry,material)
  obj.frustumCulled=false
  obj.renderOrder=order
  scene.add(obj)
  return obj
}
function makeSlope(scene,band,img,gust){
  const geo=new T.PlaneGeometry(1,1,NX,NY)
  const pos=geo.attributes.position.setUsage(T.DynamicDrawUsage)
  const field=new T.BufferAttribute(new Float32Array(pos.count*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('relief',field)
  const dune=meshFor(scene,geo,band.index-3)
  const sand=texture(map(img),uv()).rgb
  const relief=attribute('relief','vec4')
  // Relight the newly formed slip face from its local gradient. The original
  // precision ripples and grain stay attached to the moving mesh.
  const tilt=relief.x.sub(relief.y.mul(.28))
  const shadow=smoothstep(.01,1.04,tilt)
  const amber=smoothstep(.02,.92,tilt.negate())
  const ambient=relief.z.mul(1.13).clamp(-.16,.21)
  const glint=relief.w.mul(.153).mul(smoothstep(.02,.44,abs(tilt)).oneMinus())
  const edge=uv().y.oneMinus().mul(-126).exp().mul(abs(relief.z).mul(5).clamp(0,1))
  const falloff=vec3(.42,.55,.37).mul(shadow)
  const diffuse=sand.mul(vec3(1,1,1).sub(falloff))
  const warm=vec3(.38,.19,.048).mul(amber).mul(sand.r.mul(-.55).add(1.12))
  const highlight=vec3(.8,.52,.18).mul(glint.add(edge.mul(.26)))
  const light=diffuse.add(warm).add(highlight).add(vec3(.44,.27,.06).mul(ambient))
  dune.material.fragmentNode=vec4(light.mul(vec3(1,1,1).sub(vec3(.054,.135,.099).mul(gust))),1)
  return (terrain,offset)=>{
    for(let j=0;j<=NY;j++){
      const d=j*band.step,z=1/depth(band.index,d)
      const p=j*STRIDE
      for(let i=0;i<=NX;i++){
        const k=p+i,n=band.offset+k, v=terrain.surface
        const left=i>0?1:0, right=i<NX?1:0, up=j>0?STRIDE:0, down=j<NY?STRIDE:0
        const gradZ=(v[n+down]-v[n-up])/(((up+down)/STRIDE)*band.step)
        const rise=(band.top[i+right]-band.top[i-left])/((left+right)*DX)
        const gradX=(v[n+right]-v[n-left])/((left+right)*DX)-gradZ*rise
        const curve=Math.min(1,Math.max(0,(v[n]*2-v[n+right]-v[n-left])*520))
        pos.setXYZ(k,(xAt(i)+offset)*z,(.5-band.top[i]-d+v[n])*z,-z)
        field.setXYZW(k,gradX,gradZ,v[n],curve)
      }
    }
    pos.needsUpdate=field.needsUpdate=true
  }
}
export async function createGPU(canvas,spice,nomad,forceWebGL,recover){
  const renderer=new T.WebGPURenderer({canvas,antialias:false,alpha:false,forceWebGL,powerPreference:'high-performance'})
  await renderer.init()
  if(recover)renderer.onDeviceLost=recover
  renderer.outputColorSpace=T.LinearSRGBColorSpace
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(52,1,.01,360)
  const flow=uniform(0), time=uniform(0), gust=uniform(0)
  const windTex=noiseMap()

  let slopes=[],sky,clouds,previous=-1,layoutKey,skyTex,shape
  const nx=160,ny=64
  function atmosphere(){
    const geometry=new T.PlaneGeometry(W,1.16,nx,ny)
    const puff=meshFor(scene,geometry,0,true)
    puff.position.z=-1
    const mask=new T.BufferAttribute(new Float32Array((nx+1)*(ny+1)*2),2).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('airflow',mask)
    const field=attribute('airflow','vec2')
    const x=uv().x.sub(.5).mul(W),y=uv().y.oneMinus().mul(1.16).sub(.08)
    // Domain-warped, advected density fields in the air and on the slip face.
    const warp=texture(windTex,vec2(x.mul(.94).add(flow.mul(.086)),y.mul(2.5).add(time.mul(.018))))
    const mid=texture(windTex,vec2(x.mul(.92).add(flow.mul(.14)).add(warp.r.mul(.09)),
      y.mul(7.6).add(x.mul(.41)).add(warp.r.mul(.43)).add(warp.g.mul(.13)).add(flow.mul(.052))))
    const grains=texture(windTex,vec2(x.mul(2.8).add(flow.mul(.56)),y.mul(26).add(warp.r.mul(.69)).add(mid.r.mul(.31)).add(x.mul(1.95)).add(flow.mul(.079))))
    const billow=smoothstep(.22,1.19,warp.g.mul(.58).add(mid.r.mul(.58)).add(mid.g.mul(.24)).add(grains.r.mul(.15)))
    // Low laminar layers break into turbulent ribbons above the ridge.
    const filament=texture(windTex,vec2(x.mul(1.7).add(flow.mul(.31)),y.mul(43)
      .add(warp.r.mul(1.03)).add(x.mul(2.9)).add(flow.mul(.21)).add(mid.g.mul(.16))))
    const strand=smoothstep(.47,.91,filament.r.mul(.58).add(grains.g.mul(.32)).add(warp.g.mul(.35)))
    const air=field.r.mul(.69).add(field.g.mul(.5))
    const trail=air.mul(pow(strand,2)).mul(billow).mul(gust.mul(.33).add(.15))
    const fly=field.r.mul(billow).mul(gust.mul(.29).add(.196))
    const run=field.g.mul(mid.g.mul(.7).add(grains.r.mul(.39))).mul(smoothstep(.36,.92,warp.g)).mul(gust.mul(.47).add(.17))
    const shine=field.g.mul(pow(grains.b,4)).mul(.053)
    const haze=fly.add(run).add(shine).add(trail)

    puff.material.fragmentNode=vec4(vec3(.95,.635,.33).mul(haze),1)
    return (terrain,offset)=>{
      for(let i=0;i<=nx;i++){
        const x=(i/nx-.5)*W-offset
        const a=terrain.rim(1,x), c=terrain.rim(0,x), f=terrain.rim(2,x)
        const fall=.25+.75*Math.exp(-(((x+.33)/.35)**2))
        for(let j=0;j<=ny;j++){
          const y=1.16*j/ny-.08,da=y-a,dc=y-c,df=y-f
          const air=fall*Math.exp(-(((da+.004)/(.041+.027*fall))**2))*.83+
            (da<.01?.48:0)*Math.exp(-(((dc+.011)/.047)**2))+
            .44*Math.exp(-(((df+.012)/.056)**2))
          const horizontal=x-spine(y+terrain.height(1,x,Math.max(0,da)))
          const drift=(da>-.02&&df<.02?.73:0)*Math.exp(-(((horizontal+.05)/(.085+.28*Math.max(0,y-.49)))**2))+
            .37*Math.exp(-(((da-.055)/.089)**2))+.29*Math.exp(-(((df-.046)/.087)**2))
          mask.setXY(j*(nx+1)+i,air,drift)
        }
      }
      mask.needsUpdate=true
    }
  }
  function setDunes(frame,images) {
    if(!slopes.length){
      slopes=bands.map((b,i)=>makeSlope(scene,b,images.layers[i],gust))
      clouds=atmosphere()
    }
    if(sky){
      scene.remove(sky)
      sky.geometry.dispose()
      sky.material.dispose()
      skyTex.dispose()
    }
    const width=frame.width
    sky=meshFor(scene,new T.PlaneGeometry(width*30,1.16*30),-4)
    sky.position.z=-30
    skyTex=map(images.sky)
    const x=uv().x.sub(.5).mul(width),y=uv().y.oneMinus().mul(1.16).sub(.08)
    const heat=texture(windTex,vec2(x.mul(5.2),y.mul(3.65).add(time.mul(.089)))).b.sub(.5)
    const shimmer=heat.mul(smoothstep(.009,.105,abs(y.sub(.415))).oneMinus()).mul(.0016)
    const albedo=texture(skyTex,uv().add(vec2(0,shimmer))).rgb
    sky.material.fragmentNode=vec4(albedo.mul(vec3(1,1,1).sub(vec3(.03,.08,.067).mul(gust))),1)
    layoutKey=frame.tall
    previous=-1
  }
  function updateDunes(){
    if(previous===shape.version)return
    previous=shape.version
    const off=layoutKey?.145:0
    for(const slope of slopes)slope(shape,off)
    clouds(shape,off)
    walker.position.set((traveler.x+off)/traveler.depth,(.5-traveler.y)/traveler.depth,-1/traveler.depth)
  }
  // Anchored figure with two independently flowing cloth ends.
  const clothTex=map(nomad.canvas)
  const cloth=new T.MeshBasicNodeMaterial()
  cloth.fragmentNode=texture(clothTex,uv())
  cloth.transparent=true
  cloth.depthWrite=false
  cloth.depthTest=false
  const h=traveler.height*1.28/traveler.depth
  const walker=new T.Mesh(new T.PlaneGeometry(2*h,h),cloth)
  walker.geometry.translate(-.53125*h,.375*h,0)
  walker.renderOrder=1
  scene.add(walker)
  const quad=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
  const location=new T.InstancedBufferAttribute(spice.pos,4).setUsage(T.DynamicDrawUsage)
  const energy=new T.InstancedBufferAttribute(spice.style,4).setUsage(T.DynamicDrawUsage)
  quad.setAttribute('particle',location)
  quad.setAttribute('energy',energy)
  const mat=new T.MeshBasicNodeMaterial()
  const center=attribute('particle','vec4'), p=attribute('energy','vec4')
  const extent=positionLocal.xy.mul(vec2(p.z,1)).mul(center.w).mul(6.6)
  const point=center.xyz.add(vec3(extent.x,extent.y.add(extent.x.mul(.083)),0))
  mat.vertexNode=cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(point,1)))
  const v=uv().sub(.5).mul(2)
  const radius=dot(v,v)
  const core=exp(radius.mul(-42))
  const soft=exp(radius.mul(-5.3)).mul(.117)
  const rays=exp(min(abs(v.x),abs(v.y)).mul(-24)).mul(exp(radius.mul(-3.8))).mul(p.w).mul(.87)
  const flux=core.add(soft).add(rays).mul(p.x)
  const gold=vec3(1.3,p.y.mul(.52).add(.47),p.y.mul(.68).add(.055))
  mat.fragmentNode=vec4(gold.mul(flux),1)
  mat.blending=T.AdditiveBlending
  mat.transparent=true
  mat.depthTest=false
  mat.depthWrite=false
  const storm=new T.Mesh(quad,mat)
  storm.frustumCulled=false
  storm.renderOrder=2
  scene.add(storm)
  return {
    mode:renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2',
    resize(frame,images,dpr){
      shape=images.terrain
      if(frame.tall!==layoutKey)setDunes(frame,images)
      updateDunes()
      renderer.setPixelRatio(dpr)
      renderer.setSize(frame.w,frame.h,false)
      camera.aspect=frame.aspect/frame.stretch
      camera.fov=2*Math.atan(.5/frame.scale)*180/Math.PI
      camera.updateProjectionMatrix()
    },
    draw(s){
      updateDunes()
      camera.position.set(s.dx,s.dy,0)
      camera.zoom=s.zoom
      camera.updateProjectionMatrix()
      flow.value=s.flow
      time.value=s.time
      gust.value=s.gust
      clothTex.needsUpdate=true
      quad.instanceCount=spice.active
      location.needsUpdate=true
      energy.needsUpdate=true
      renderer.render(scene,camera)
    },
    dispose(){renderer.dispose()}
  }
}
