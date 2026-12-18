import * as T from './lib/three.module.min.js'
import {makePony} from './pony.js'

export function studio(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'})
 if(!gl)throw Error('Canvas mode')
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
 const scene=new T.Scene()
 renderer.setClearColor(0,0)
 const light=(x,y,z,color,power)=>{
    const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);return l
 }
 scene.add(new T.HemisphereLight(0xd9edff,0x485380,1.42))
 light(-3,5,4,0xfff7e8,2.22);light(3,3,-4,0xeeffff,2.9)
 const stripe=light(1,.5,1,0xcefaff,.47)
 light(-2,-2,.3,0x5ae5ff,.55)
 let partKey,horse,w0=0,h0=0
 function draw(r,w,h,m,time,j,press,quiet){
    if(w!==w0||h!==h0){
      renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
      renderer.setSize(w,h,false)
      w0=w;h0=h
    }
    const rebuild=partKey!==r.g.pairs*10+r.g.heads
    const t=quiet?0:time
    r.phase=.038*Math.sin(t*2.37);r.tail=1.9*Math.sin(t*2.25)+j*10
    r.head=1.2*Math.sin(t*2.25+.5)+j*7+press*1.4
    r.arch+=Math.sin(t*2.25)*.8+j*3.9
    if(rebuild){
       horse?.dispose();partKey=r.g.pairs*10+r.g.heads
       horse=makePony(r,'#143fc9');scene.add(horse.root)
    }else horse.update(r)
    const zoom=42*m.k
    camera.left=-m.ox/zoom;camera.right=(w-m.ox)/zoom
    camera.top=m.oy/zoom;camera.bottom=(m.oy-h)/zoom
    camera.position.set(-2.18+Math.sin(.82*t)*.55,1.55,14)
    camera.lookAt(0,0,0);camera.updateProjectionMatrix()
    stripe.position.x=3*Math.sin(t*1.5)
    horse.root.rotation.z=.045+.009*Math.sin(t*1.63)-j*.049
    horse.root.position.set(0,.025*Math.sin(t*2.28)-press*.016,0)
    horse.root.scale.setScalar(1+press*.016+j*.034)
    renderer.render(scene,camera)
 }
 return {draw,dispose(){horse?.dispose();renderer.dispose()}}
}
