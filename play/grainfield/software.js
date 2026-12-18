// Headless and unaccelerated browsers: rasterize the same Three.js geometry
// and particle attributes directly. Avoid a slow software GPU driver.
import {Matrix4} from 'three/webgpu'
import {randomStream} from './sim.js'
const {min,max,sqrt,floor,ceil,exp,abs}=Math
const saturate=v=>min(1,max(0,v))
const box=(x,y,z,a,b,c,p)=>max(0,(a*x+b*y+c*z)/sqrt(a*a+b*b+c*c))**p

export function software(canvas,scene,camera,sim){
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const transform=new Matrix4()
  const m=transform.elements
  const byOrder=n=>scene.children.find(child=>child.renderOrder===n).geometry
  const surface=byOrder(2),vessel=byOrder(1),grains=byOrder(4),dust=byOrder(5)
  const vertices=new Float32Array(6*surface.attributes.position.count)
  const random=randomStream(38498)
  let w,h,frame,rgb,base,depth,grain,glitter
  const glow=Float32Array.from({length:1024},(_,i)=>exp(-35*i/1024)+.153*exp(-6*i/1024))
  const soft=Float32Array.from({length:1024},(_,i)=>exp(-5.1*i/1024))

  function resize(width,height,dpr){
    const scale=min(dpr,1.5,sqrt(1580000/(width*height)))
    canvas.width=w=Math.round(width*scale);canvas.height=h=Math.round(height*scale)
    frame=ctx.createImageData(w,h)
    rgb=frame.data
    base=new Uint8ClampedArray(rgb.length)
    depth=new Float32Array(w*h)
    grain=new Float32Array(w*h)
    glitter=new Uint8Array(w*h)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=j*w+i,l=4*k
      const f=exp(-11.6*(((i/w-.479)*1.28)**2+((j/h-.445)*.91)**2))
      const n=(random()+random()-1)*6.7
      base[l]=10+46*f+n;base[l+1]=9+26*f+n;base[l+2]=10+12*f+n;base[l+3]=255
      grain[k]=.96+.34*(random()+random()-1)+random()**25*.63
      glitter[k]=random()>.975?1+random()*253:0
    }
  }

  function mesh(g,sand){
    const p=g.attributes.position.array,n=g.attributes.normal.array
    const pigment=g.attributes.pigment?.array,data=g.attributes.shading?.array
    const index=g.index.array,v=vertices,cam=camera.position,src=sim.source
    for(let i=0,j=0;i<p.length;i+=3,j+=6){
      const x=p[i],y=p[i+1],z=p[i+2]
      const inv=1/(m[3]*x+m[7]*y+m[11]*z+m[15])
      v[j]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])*inv)*w*.5
      v[j+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*inv)*h*.5
      v[j+2]=inv
      let red,green,blue
      if(sand){
        const l=i/3*4
        const ax=-data[l],az=-data[l+1],shadow=data[l+2]
        const len=1/sqrt(1+ax*ax+az*az)
        const facing=max(0,(-.786*ax+.47-.402*az)*len)
        const fill=max(0,(.67*ax+.34+.65*az)*len)
        const light=facing*shadow*1.24+.135+fill*.145
        const beam=exp(-23*((x-src.x)**2+(z-src.z)**2))*src.glow
        const bounce=(1-facing)*pigment[i]
        const edge=1-.44*saturate((sim.r2[l/4]-.88)*7.2)
        const cover=saturate(data[l+3]*200)
        red=.095*(1-cover)+cover*edge*(pigment[i]*(light+.26*beam)+bounce*.089)
        green=.072*(1-cover)+cover*edge*(pigment[i+1]*(light*.97+.194*beam)+bounce*.041)
        blue=.073*(1-cover)+cover*edge*(pigment[i+2]*(light*.93+.098*beam)+bounce*.028)
      }else{
        let ex=cam.x-x,ey=cam.y-y,ez=cam.z-z
        const mag=1/sqrt(ex*ex+ey*ey+ez*ez)
        ex*=mag;ey*=mag;ez*=mag
        const d=ex*n[i]+ey*n[i+1]+ez*n[i+2]
        const rx=2*d*n[i]-ex,ry=2*d*n[i+1]-ey,rz=2*d*n[i+2]-ez
        const wide=box(rx,ry,rz,-1,.19,.18,8)*.41+box(rx,ry,rz,1,.2,-.5,6)*.34
        const strip=box(rx,ry,rz,-.9,.27,.4,63)*1.32+box(rx,ry,rz,.93,.38,.28,80)*.66
        const overhead=box(rx,ry,rz,-.38,.8,-.73,14)*.89+box(rx,ry,rz,.56,.92,.4,55)*.7
        const lip=saturate((y-.094)/.022)
        const fine=exp(-1300*abs(y-.075))*.68+exp(-1000*abs(y-.061))*.49
        const metal=(wide+strip+overhead+.102)*(.69*lip+fine+.27)
        const light=strip*.23+(1-abs(d))**3*.15+lip*overhead*.39
        red=.91*metal+.043+light
        green=.575*metal+.032+.86*light
        blue=.296*metal+.031+.6*light
      }
      v[j+3]=red*255;v[j+4]=green*255;v[j+5]=blue*255
    }
    // Interpolate reciprocal depth and vertex illumination across the mesh.
    for(let i=0;i<index.length;i+=3){
      const a=index[i]*6,b=index[i+1]*6,c=index[i+2]*6
      // The underside and the interior disk are hidden at every camera angle.
      if(!sand){
        const ya=p[a/2+1],yb=p[b/2+1],yc=p[c/2+1]
        if(min(ya,yb,yc)<-.071||(ya<0&&ya===yb&&yb===yc))continue
      }
      const x=v[a],y=v[a+1],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1]
      const left=max(0,ceil(min(x,bx,cx))),right=min(w-1,floor(max(x,bx,cx)))
      const top=max(0,ceil(min(y,by,cy))),bottom=min(h-1,floor(max(y,by,cy)))
      const det=(bx-x)*(cy-y)-(by-y)*(cx-x)
      if(abs(det)<1e-5||left>right||top>bottom)continue
      const ux=(cy-y)/det,uy=(x-cx)/det,vx=(y-by)/det,vy=(bx-x)/det
      for(let row=top;row<=bottom;row++){
        let u=ux*(left-x)+uy*(row-y),q=vx*(left-x)+vy*(row-y)
        for(let col=left;col<=right;col++,u+=ux,q+=vx){
          const r=1-u-q
          if(u<-.00002||q<-.00002||r<-.00002)continue
          const k=row*w+col,z=v[a+2]*r+v[b+2]*u+v[c+2]*q
          if(z<depth[k])continue
          depth[k]=z
          const l=k*4,f=sand?grain[k]:.956+.044*grain[k]
          let hot=0
          if(sand&&glitter[k]&&v[a+3]>34){
            const glint=.5+.5*Math.sin(sim.clock*3.17+glitter[k])
            hot=glint**10*134
          }
          rgb[l]=(v[a+3]*r+v[b+3]*u+v[c+3]*q)*f+hot
          rgb[l+1]=(v[a+4]*r+v[b+4]*u+v[c+4]*q)*f+.77*hot
          rgb[l+2]=(v[a+5]*r+v[b+5]*u+v[c+5]*q)*f+.45*hot
        }
      }
    }
  }

  function sprites(g,add){
    const p=g.attributes.grain.array,e=g.attributes.energy.array
    const focal=camera.projectionMatrix.elements[5]*h*.5
    for(let i=0;i<g.instanceCount*4;i+=4){
      const x=p[i],y=p[i+1],z=p[i+2]
      const inv=1/(m[3]*x+m[7]*y+m[11]*z+m[15])
      if(inv<=0)continue
      const px=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])*inv)*w*.5
      const py=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*inv)*h*.5
      const radius=max(.51,abs(p[i+3])*inv*focal*(add?2.8:.63))
      const r2=1023/(radius*radius)
      const left=max(0,ceil(px-radius)),right=min(w-1,floor(px+radius))
      const start=max(0,ceil(py-radius)),end=min(h-1,floor(py+radius))
      const lut=p[i+3]<0?soft:glow
      const light=e[i+3]*255
      for(let row=start;row<=end;row++){
        const dy=(row-py)**2
        for(let col=left;col<=right;col++){
          const k=row*w+col
          if(depth[k]>inv+.00003)continue
          const u=(((col-px)**2+dy)*r2)|0
          if(u>=1024)continue
          const l=k*4
          if(add){
            const f=light*lut[u]
            rgb[l]+=e[i]*f;rgb[l+1]+=e[i+1]*f;rgb[l+2]+=e[i+2]*f
          }else{
            const a=.87*min(1,(1024-u)*.0015)
            const f=a*(110+light*.46)
            rgb[l]=rgb[l]*(1-a)+e[i]*f;rgb[l+1]=rgb[l+1]*(1-a)+e[i+1]*f;rgb[l+2]=rgb[l+2]*(1-a)+e[i+2]*f
          }
        }
      }
    }
  }
  return {
    resize,render(){
      transform.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      rgb.set(base)
      depth.fill(0)
      mesh(surface,true)
      mesh(vessel,false)
      sprites(grains,false)
      sprites(dust,true)
      ctx.putImageData(frame,0,0)
    }
  }
}
