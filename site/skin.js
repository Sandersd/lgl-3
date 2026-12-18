import * as T from './play/jelly-lab/lib/three.module.min.js'
import {clamp} from './spring.js'
const {PI,cos,sin,hypot,sqrt,abs,min,max}=Math
const arc=PI*2
const count=192,rows=96,stride=count+1
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
const halfturn=PI/2
// Polar radius of a closed, rounded heart. Sample cubic arcs once per column.
function heart(theta){
  const arcs=[
    [[0,.83],[.19,.83],[.27,1.204],[.77,1.204]],
    [[.77,1.204],[1.17,1.204],[1.45,.89],[1.45,.47]],
    [[1.45,.47],[1.45,-.22],[.70,-.798],[.25,-1.23]],
    [[.25,-1.23],[.147,-1.33],[.086,-1.365],[0,-1.365]]
  ]
  const x=abs(cos(theta)),y=sin(theta)
  let a=0,b=4,u,v
  for(let j=0;j<24;j++){
    const q=(a+b)*.5,n=Math.floor(q),t=q-n,s=1-t,p=arcs[n]
    const cubic=k=>s*s*s*p[0][k]+3*s*s*t*p[1][k]+3*s*t*t*p[2][k]+t*t*t*p[3][k]
    u=cubic(0);v=cubic(1)
    if(v*x-u*y>0)a=q;else b=q
  }
  return hypot(u,v)
}
function chrome(a,b,c,angle){
  const sector=Math.round((angle-halfturn)*3/PI)
  const x=cos(halfturn+sector*PI/3),y=sin(halfturn+sector*PI/3)
  const axis=a*x+b*y,perp=a*y-b*x
  let lo=.22,hi=1.52
  for(let j=0;j<19;j++){
    const m=(lo+hi)*.5,z=m*c
    const u=axis*m,v=perp*m
    let d=sqrt(u*u+v*v+z*z*1.82)-.72
    for(let i=-1;i<=1;i++){
      const s=i===0?1:.5,t=i*.866025404
      const w=u*s+v*t,q=u*t-v*s
      const offset=w-clamp(w,.36,1.006)
      const limb=sqrt(offset*offset+q*q+z*z*1.13)-.438
      const overlap=max(.208-abs(d-limb),0)
      d=min(d,limb)-overlap*overlap/.832
    }
    if(d<0)lo=m;else hi=m
  }
  return lo
}
// The three shapes share vertex IDs, front and back. Deform the rest
// surface itself so highlights, occlusion and the grab survive every morph.
export function surface(){
  const geo=new T.SphereGeometry(1,count,rows).rotateX(halfturn)
  const attr=geo.attributes.position
  const forms=Array.from({length:3},()=>new Float32Array(attr.count*3))
  for(let i=0;i<=count;i++){
    const theta=PI+i*arc/count,dx=cos(theta),dy=sin(theta)
    const rad=heart(theta),star=1.177+.26*cos(5*(theta-halfturn))+.046*cos(10*(theta-halfturn))
    for(let j=0;j<=rows;j++){
      const k=j*stride+i,p=k*3,s=sin(PI*j/rows),c=cos(PI*j/rows)
      const a=s*dx,b=s*dy,r=chrome(a,b,c,theta)
      forms[0].set([a*r,b*r,c*r+.036*ease((s*r-.43)/.92)*cos(3*theta+.81)],p)
      for(let n=1;n<3;n++){
        const edge=n===1?rad:star
        const R=s*(1+(edge-1)*s**1.8)
        const z=c*.547*(1-.18*s*s)+.019*s**3*sin(theta*3+.8)
        forms[n].set([dx*R,dy*R,z],p)
      }
    }
  }
  const rest=new T.BufferAttribute(forms[0].slice(),3)
  geo.setAttribute('rest',rest)
  attr.setUsage(T.DynamicDrawUsage)
  const saved=new Float32Array(attr.array.length)
  function remember(){
    for(let k=0;k<saved.length;k++)saved[k]=attr.array[k]-rest.array[k]
  }
  const normal=new T.Vector3(),tmp=new T.Vector3()
  const [flower,pink,sun]=forms
  function deform(toy,coat,vector,fade){
    const raw=rest.array,out=attr.array,dx=vector.x,dy=vector.y,dz=vector.z
    const [ux,uy]=toy.axis,dist=hypot(dx,dy)
    const along=dx*ux+dy*uy
    const limit=1/(1+max(-along,0)*1.68+abs(dx*uy-dy*ux)*.45)
    for(let k=0;k<raw.length;k+=3){
      for(let o=k;o<k+3;o++)raw[o]=flower[o]*coat.x+pink[o]*coat.y+sun[o]*coat.z
      const x=raw[k],y=raw[k+1],z=raw[k+2]
      const r2=x*x+y*y,u=x*ux+y*uy,v=x*uy-y*ux
      const boundary=ease((r2-.19)/.61)
      const grip=toy.center?.74*boundary:boundary*ease((u-.32)/.78)/(1+1.9*v*v)
      const w=grip*limit
      out[k]=x+dx*w+fade*saved[k]
      out[k+1]=y+dy*w+fade*saved[k+1]
      out[k+2]=z*(1-.21*w*dist)+dz*w+fade*saved[k+2]
    }
    attr.needsUpdate=rest.needsUpdate=true
    geo.computeVertexNormals()
    const n=geo.attributes.normal
    for(let j=0;j<=rows;j++){
      const a=j*stride,b=a+count
      normal.fromBufferAttribute(n,a).add(tmp.fromBufferAttribute(n,b)).normalize()
      n.setXYZ(a,normal.x,normal.y,normal.z);n.setXYZ(b,normal.x,normal.y,normal.z)
    }
    for(const k of [0,rows*stride])for(let i=0;i<stride;i++)n.setXYZ(k+i,0,0,k===0?1:-1)
    geo.computeBoundingSphere()
  }
  // The projected equator is a broad hit region with a touch halo. Empty
  // space around it is intentionally scrollable on phones.
  const p=new T.Vector3()
  function outline(mvp){
    let path=''
    for(let i=0;i<count;i+=3){
      p.fromBufferAttribute(attr,rows/2*stride+i).applyMatrix4(mvp)
      path+=(i?'L':'M')+Math.round(500*(1+p.x))+' '+Math.round(500*(1-p.y))
    }
    return path+'Z'
  }
  return {geo,coord:rest,deform,outline,remember}
}
