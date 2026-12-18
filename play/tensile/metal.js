import * as T from 'three/webgpu'
import {attribute,normalWorld,positionWorld,cameraPosition,normalize,reflect,dot,vec3,vec4,vec2,
  float,texture,mix,smoothstep,abs,max,min,pow,atan,asin,sin,cos} from 'three/tsl'
import {clamp} from './physics.js'
const {PI,sin:sn,cos:cs,sqrt}=Math,TAU=2*PI
export const finishes=[
  {name:'Chrome',rgb:[.844,.887,.969]},
  {name:'Ember',rgb:[1,.236,.039]},
  {name:'Gold',rgb:[1,.702,.288]},
  {name:'Cobalt',rgb:[.085,.343,.979]},
  {name:'Iridescent',rgb:[.63,.389,.973]}
]
const v=()=>new T.Vector3()
function geometry(){
  const positions=[],normals=[],base=[],index=[]
  return {
    vertex(x,y,z,nx,ny,nz,r,g,b,ao=1){
      positions.push(x,y,z);normals.push(nx,ny,nz)
      base.push(r,g,b,ao)
    },
    count(){return positions.length/3},
    quad(a,b,c,d){index.push(a,b,c,c,d,a)},
    build(){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
      g.setAttribute('finish',new T.Float32BufferAttribute(base,4))
      g.setIndex(index)
      return g
    }
  }
}
// The long axis is +x. A ring is swept around two rounded ends. Center
// spacing equals the inner length, so adjacent links touch inside each eye.
function ring(){
  const g=geometry(),rad=.361,rod=.135,straight=.5-rad+rod,n=18,m=18
  for(let j=0;j<2*(n+1);j++){
    const end=j<=n,phi=(j%(n+1))*PI/n+(end?-.5:.5)*PI
    const dx=cs(phi),dy=sn(phi)
    const k=(j+1)%(2*(n+1))
    for(let i=0;i<m;i++){
      const beta=TAU*i/m,a=cs(beta),b=sn(beta)
      const ao=1-.44*Math.max(0,-a)**2*Math.abs(dx)**1.5-.072*(1-b*b)
      g.vertex((end?straight:-straight)+(rad+rod*a)*dx,(rad+rod*a)*dy,rod*b,dx*a,dy*a,b,1,1,1,ao)
      const v=(i+1)%m
      g.quad(j*m+i,k*m+i,k*m+v,j*m+v)
    }
  }
  return g.build()
}
function fastener(){
  const g=geometry(),carbon=[.061,.067,.078],steel=[.739,.766,.826],smoke=[.224,.236,.261],orange=[1,.263,.029]
  function lathe(profile,count=52,smooth=true){
    for(let i=1;i<profile.length;i++){
      const [a,h]=profile[i-1],[b,y,c,f=1]=profile[i]
      const start=g.count()
      const n=Math.hypot(b-a,y-h)||1,nr=(y-h)/n,nz=(a-b)/n
      for(let j=0;j<count;j++){
        const angle=j*TAU/count+PI/6,next=(j+1)*TAU/count+PI/6
        for(const t of [angle,next]){
          const s=smooth?t:(angle+next)/2
          g.vertex(a*cs(t),a*sn(t),h,nr*cs(s),nr*sn(s),nz,...c,f)
          g.vertex(b*cs(t),b*sn(t),y,nr*cs(s),nr*sn(s),nz,...c,f)
        }
        const k=start+j*4
        g.quad(k,k+2,k+3,k+1)
      }
    }
  }
  lathe([[.005,-.32],[.264,-.32,carbon],[.31,-.29,smoke],[.31,-.06,steel],[.566,-.06,carbon],[.628,-.022,smoke],[.628,.014,carbon],[.599,.052,steel],[.56,.061,smoke],[.507,.061,carbon],[.497,.044,smoke],[.462,.057,steel],[.443,.056,carbon]])
  lathe([[.005,.046],[.429,.046,carbon],[.449,.071,orange],[.45,.103,orange],[.429,.147,orange],[.408,.155,orange],[.21,.155,orange],[.18,.149,orange],[.15,.144,orange],[.005,.144,orange]])
  lathe([[.178,.151],[.139,.168,steel],[.112,.154,smoke],[.112,.11,carbon],[.001,.11,carbon,.45]],6,false)
  return g.build()
}
// A procedurally lit room for reflections. Channels carry radiance in
// display space divided by three, retaining headroom for polished edges.
function environment(){
  const w=896,h=448,data=new Uint8Array(w*h*4)
  const band=(a,r,s)=>clamp(.5+(r-Math.abs(a))/s,0,1)
  for(let i=0;i<w*h;i++){
    const u=i%w/w*TAU-PI,t=(Math.floor(i/w)/h-.5)*PI
    const x=cs(t)*cs(u),y=sn(t),z=cs(t)*sn(u)
    const wall=.048+.29*Math.max(0,y+.21)+.122*cs(t*4-.57)**4
    const a=y+.29*x-.085*z
    const soft=band(a-.58,.118,.063)*(.62+.46*cs(u-.8))
    const light=band(a-.78,.037,.015)*1.75+band(y-.94,.034,.05)*.73
    const rail=band(y-.22*z+.63,.041,.033)*1.18+band(y+.91,.014,.02)*.8
    const left=band(z+.41*y-.1,.24,.075)*Math.max(0,-x)*1.1
    const right=band(z-.13*y+.42,.085,.042)*Math.max(0,x)*1.95
    const bounce=band(z+.15*y-.43,.23,.17)*Math.max(0,-x)*.78
    const dark=band(a+.13,.156,.11)
    const value=(wall+soft+light+rail+left+right)*(1-dark*.77)
    const hue=bounce+.066*Math.max(0,-y)
    data[4*i]=clamp(value*.968+hue,0,3)*85
    data[4*i+1]=clamp(value*.988+hue*.55+right*.047,0,3)*85
    data[4*i+2]=clamp(value*1.105+hue*.36+left*.155+right*.22,0,3)*85
    data[4*i+3]=255
  }
  const map=new T.DataTexture(data,w,h)
  map.wrapS=T.RepeatWrapping;map.magFilter=T.LinearFilter
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}
function metal(env,fast=false){
  const m=new T.MeshBasicNodeMaterial()
  const coat=attribute('finish','vec4'),paint=attribute('paint','vec4')
  const n=normalize(normalWorld),eye=normalize(cameraPosition.sub(positionWorld))
  const r=reflect(eye.negate(),n)
  const st=vec2(atan(r.z,r.x).div(TAU).add(.5),asin(r.y.clamp(-1,1)).div(PI).add(.5))
  const reflection=texture(env,st).rgb.mul(3)
  const nl=dot(n,vec3(-.46,.786,.41)).max(0)
  const fresnel=pow(dot(n,eye).abs().oneMinus().max(0),3)
  const depth=smoothstep(1,14,positionWorld.z.negate())
  const color=paint.rgb.mul(coat.rgb)
  const oil=cos(vec3(0,2.094,4.188).add(n.y.mul(2.25).add(n.x.mul(1.24)).add(positionWorld.x.mul(.39))).add(3.6))
    .mul(.366).add(.63)
  const albedo=mix(color,oil,smoothstep(1.5,2,paint.a))
  const heat=paint.a.sub(smoothstep(1.5,1.95,paint.a).mul(2)).clamp(0,1)
  const sat=albedo.r.sub(albedo.b).abs().add(albedo.r.sub(albedo.g).abs()).min(1)
  const enamel=albedo.mul(nl.mul(.28).add(.365)).mul(sat)
  const rim=mix(albedo,vec3(.97,.96,.96),fresnel.mul(.57))
  const raw=rim.mul(reflection).mul(sat.mul(-.53).add(1)).add(enamel)
    .add(reflection.sub(.75).max(0).mul(.545).mul(sat))
    .add(albedo.mul(nl.mul(.071).add(.069))).add(fresnel.mul(.105))
  const shaded=raw.mul(coat.a).mul(depth.mul(-.31).add(1))
  const warm=mix(shaded,shaded.mul(vec3(1,.53,.21)).add(vec3(1.15,.265,.041)),heat)
  m.fragmentNode=vec4(warm,1)
  return m
}
function batch(scene,geo,mat,capacity){
  const paint=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('paint',paint)
  const mesh=new T.InstancedMesh(geo,mat,capacity)
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  let count=0
  return {
    add(matrix,c,load){
      if(count>=capacity)return
      mesh.setMatrixAt(count,matrix)
      paint.setXYZW(count,c[0],c[1],c[2],load);count++
    },
    end(){
      mesh.count=count;mesh.visible=!!count
      for(const a of [paint,mesh.instanceMatrix]){
        a.clearUpdateRanges()
        if(count){a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true}
      }
      count=0
    }
  }
}
export async function studio(canvas){
  let adapter
  try{adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})}catch{}
  const renderer=new T.WebGPURenderer({canvas,alpha:true,antialias:true,forceWebGL:!adapter,powerPreference:'high-performance'})
  await renderer.init()
  renderer.outputColorSpace=T.LinearSRGBColorSpace
  renderer.setClearColor(0,0)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.05,220)
  const env=environment(),links=batch(scene,ring(),metal(env),820),pins=batch(scene,fastener(),metal(env,true),128)
  const tangent=v(),side=v(),up=v(),cross=v(),aim=v(),axis=v(),pos=v(),mat=new T.Matrix4()
  const white=[1,1,1]
  // Project the last link's transverse direction onto the next tangent
  // plane. Parallel transport prevents abrupt 180-degree flips in a swing.
  function chain(c,now){
    const points=c.nodes,n=points.length
    const size=c.debris?clamp(c.debris*2.4,0,1):1
    for(let j=0;j<n;j++){
      const p=points[j],a=points[Math.max(0,j-1)],b=points[Math.min(n-1,j+1)]
      pos.set(p.x,-p.y,-p.z)
      tangent.set(b.x-a.x,a.y-b.y,a.z-b.z)
      if(tangent.lengthSq()<.00001)tangent.set(1,0,0)
      tangent.normalize()
      if(j===0){
        aim.copy(camera.position).sub(pos).normalize()
        up.crossVectors(aim,tangent)
        if(up.lengthSq()<.003)up.set(0,1,0)
        if(c.axis){
          cross.copy(c.axis).addScaledVector(tangent,-c.axis.dot(tangent))
          if(cross.lengthSq()>.03){
            cross.normalize()
            if(up.dot(cross)<0)up.negate()
            up.lerp(cross,.94)
          }
        }
      }
      up.addScaledVector(tangent,-up.dot(tangent))
      if(up.lengthSq()<.00001)up.crossVectors(tangent,axis.set(1,.1,0))
      up.normalize()
      if(j===0){c.axis??=v();c.axis.copy(up)}
      const twist=(j%2)*PI*.5+.36+.132*sn(j*.34+now*.68)+.073*cs(j*.76+now*1.15)
      side.copy(up).applyAxisAngle(tangent,twist)
      cross.crossVectors(tangent,side)
      mat.makeBasis(tangent,side,cross).scale(axis.set(size,size,size)).setPosition(pos)
      // The two end eyes seat inside the pin housing. Compress their
      // hidden depth to keep the front cap clear at steep angles.
      if(!c.debris&&(j===0||(j===n-1&&c.closed&&!c.attach))){
        const e=mat.elements
        e[2]*=.33;e[6]*=.33;e[10]*=.33
      }
      const hot=Math.min(1,Math.max(p.heat,c.load**1.5*(.45+.55*sn(PI*j/(n-1||1)))))
      links.add(mat,finishes[p.tone].rgb,hot+(p.tone===4?2:0))
    }
    if(!c.debris){
      const stud=p=>{mat.makeTranslation(p.x,-p.y,0);pins.add(mat,white,c.load*.44)}
      stud(points[0]);if(c.closed)stud(c.attach||points[n-1])
    }
  }
  return {
    mode: renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2',
    resize(w,h,dpr){
      renderer.setPixelRatio(dpr);renderer.setSize(w,h,false)
    },
    draw(world,rig){
      const {w,h,ex,ey,d}=rig
      camera.position.set(ex,-ey,d)
      camera.fov=2*Math.atan(h/(2*d))*180/PI
      camera.setViewOffset(w,h,w*.5-ex,h*.5-ey,w,h)
      camera.updateProjectionMatrix();camera.updateMatrixWorld()
      for(const c of world.chains)chain(c,world.time)
      links.end();pins.end()
      renderer.render(scene,camera)
    }
  }
}
