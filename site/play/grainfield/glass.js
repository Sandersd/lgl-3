import * as T from 'three/webgpu'
import {vec2,vec3,vec4,positionLocal,normalLocal,texture,smoothstep,mix,dot,
  abs,exp,max,pow,sin,cos,uniform,normalize,uv,length,fract} from 'three/tsl'
import {W,H,radius} from './jar.js'
import {clamp,randomStream} from './sim.js'

const TAU=Math.PI*2
function lathe(profile,material){
  const path=profile.map(([x,y])=>new T.Vector2(x,y))
  const obj=new T.Mesh(new T.LatheGeometry(path,136),material)
  obj.frustumCulled=false
  return obj
}
function band(x,center,sigma){
  const d=x.sub(center).div(sigma)
  return exp(d.mul(d).negate())
}
function glassMaterial(map,noise,t,glow){
  const mat=new T.MeshBasicNodeMaterial()
  const x=positionLocal.x,y=positionLocal.y,z=positionLocal.z
  const n=normalize(normalLocal),cx=x.div(length(positionLocal.xz).max(1))
  const height=y.negate().add(105)
  const u=x.div(W).mul(.963).add(.5).add(texture(noise,positionLocal.xy.mul(.016)).b.sub(.5).mul(.004))
  const v=height.div(H).add(texture(noise,positionLocal.xy.mul(.016)).a.sub(.5).mul(.004))
  const tex=texture(map,vec2(u,v))
  const pixel=texture(noise,positionLocal.xy.mul(.0081))
  const grit=texture(noise,positionLocal.xy.mul(.0136))
  const spec=pow(max(0,dot(n,normalize(vec3(-.51,.69,.62)))),41)
  const lit=band(cx,-.37,.65).mul(.55).add(.495)
  const rim=band(abs(cx),.884,.048)
  const grain=pixel.r.sub(.5).mul(.61).add(grit.b.sub(.5).mul(.57))
  const flash=pow(sin(pixel.b.mul(42).add(t.mul(3.4)).add(cx.mul(6))).mul(.5).add(.5),10)
  const glints=pow(pixel.g,14).mul(.58).add(pow(grit.r,19).mul(1.6)).mul(flash.mul(6.1).add(.27))
  const cover=smoothstep(.01,.118,tex.a)
  const shade=lit.add(grain).mul(tex.a.mul(.57).add(.656)).add(rim.mul(.34))
  const base=tex.rgb.mul(shade).add(mix(tex.rgb,vec3(1,.93,.75),.48).mul(glints))
  const hollow=vec3(.088,.067,.064).add(vec3(.104,.06,.025).mul(band(cx,0,.7)))
    .add(vec3(.129,.065,.024).mul(glow)).add(grain.mul(.037))
    .add(vec3(.56,.385,.206).mul(pow(pixel.a,36)).mul(flash))
  const right=band(cx,.907,.019).mul(.51).add(band(cx,.79,.066).mul(.066))
  const left=band(cx,-.87,.024).mul(.47).add(band(cx,-.81,.081).mul(.16))
  const edge=pow(abs(cx),39).mul(.39).add(band(abs(cx),.98,.007).mul(.42))
  const sweep=band(cx.add(y.mul(.00025)),-.614,.114).mul(.102)
    .add(band(cx.add(y.mul(.00025)),-.727,.005).mul(.144))
  const vertical=band(y,45,104).mul(.82).add(.23)
  const shoulder=max(0,n.y).mul(.13).add(band(n.y,.65,.051).mul(.14))
  const backlight=band(height,216,2).mul(.19).add(band(height,11,3.7).mul(.12))
  const border=smoothstep(.885,.998,abs(cx))
  const main=mix(hollow,base,cover).mul(border.mul(.66).oneMinus())
  const outer=vec3(.142,.095,.073).add(shoulder).add(backlight)
  const body=mix(outer,main,smoothstep(-1,1,height).mul(smoothstep(H-1,H+1,height).oneMinus()))
  const color=body.mul(band(abs(cx),.95,.036).mul(.48).oneMinus())
    .add(vec3(1,.87,.727).mul(left.add(right).add(sweep).mul(vertical).add(edge).add(shoulder)))
    .add(vec3(1,.93,.84).mul(spec.mul(.91)))
  const gauge=band(fract(y.add(104).div(11)),.5,.048)
    .mul(smoothstep(.624,.64,cx)).mul(smoothstep(.717,.728,cx).oneMinus())
    .mul(smoothstep(-92,-87,y)).mul(smoothstep(46,47,y).oneMinus())
  mat.fragmentNode=vec4(mix(color,vec3(1,.88,.661),gauge.mul(.495)),1)
  return mat
}
function bronze(noise){
  const mat=new T.MeshBasicNodeMaterial()
  const x=positionLocal.x,y=positionLocal.y,n=normalize(normalLocal)
  const u=x.div(64)
  const grain=texture(noise,positionLocal.xy.mul(.007)).r.sub(.5).mul(.12)
  const grooves=sin(u.mul(186)).mul(.21).add(sin(u.mul(372)).mul(.038))
    .mul(smoothstep(118,119,y)).mul(smoothstep(127,128,y).oneMinus())
  const sun=band(u,-.47,.16).mul(.78).add(band(u,.68,.13).mul(.522))
    .add(band(u,-.88,.045).mul(.76)).add(band(u,.94,.023).mul(.66))
    .add(band(u,.02,.37).mul(.22)).add(.131)
  const edge=band(n.y,.45,.32).mul(.74).add(band(n.y,-.63,.29).mul(.29))
  const line=band(y,115,.43).add(band(y,130,.46)).mul(.61)
  const value=sun.add(line).add(edge).mul(grooves.add(grain).add(.89)).mul(n.y.add(1.63).mul(.59))
  const bright=max(0,value.sub(.794))
  mat.fragmentNode=vec4(vec3(.051,.038,.031).add(vec3(.888,.564,.251).mul(value)).add(vec3(.45,.69,.89).mul(bright)),1)
  return mat
}
function ring(noise){
  const m=new T.MeshBasicNodeMaterial()
  const y=positionLocal.y
  const n=normalLocal
  const x=n.x
  const key=band(x,-.64,.167).mul(.65).add(band(x,.72,.12).mul(.43))
  const caustic=band(y,-118,1.17).mul(.48).add(band(y,-115,.65).mul(.157))
    .add(band(y,-121,.571).mul(.42)).add(band(y,107,.55).mul(.52))
    .add(band(y,98,1.4).mul(.24)).add(band(n.y,.61,.18).mul(.31))
  const line=texture(noise,positionLocal.xy.mul(.0019)).b.mul(.028)
  const rgb=vec3(.088,.069,.057).add(vec3(1,.765,.555).mul(caustic.add(line).mul(key.add(.42)).add(key.mul(.54))))
  m.fragmentNode=vec4(rgb,1)
  return m
}
function layout(w,h,sim,quiet){
  const mobile=w<=850&&h>520
  const bottom=h<=520?88:mobile?(h<=650?191:224):h<=650?132:185
  const top=h<=520?63:mobile?121:h<=650?72:96
  const room=h-bottom-top
  const a=sim.angle+(quiet?0:sim.rock)
  const scale=Math.min(room/274,w*.85/Math.max(198,Math.abs(Math.cos(a))*145+Math.abs(Math.sin(a))*277))
  const jolt=quiet?0:sim.jolt
  return {cx:w/2+scale*14*jolt,cy:top+room/2+scale*3.2*jolt,a,scale}
}

export function createJarScene(sim,renderer,canvas,sky,noise,particles){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,1900)
  camera.position.z=900
  scene.add(sky.clone())
  const group=new T.Group(),body=new T.Group()
  group.add(body);body.position.y=-6;body.rotation.x=.062
  scene.add(group)
  const data=new Uint8Array(sim.cells.buffer)
  const map=new T.DataTexture(data,W,H,T.RGBAFormat)
  map.minFilter=map.magFilter=T.NearestFilter
  map.generateMipmaps=false
  map.needsUpdate=true
  const t=uniform(0),glow=uniform(0)
  const path=[[73,-114]]
  for(let i=H;i>=0;i--){
    if(i>51&&i<H-16)continue
    path.push([radius(i)+2,105-i])
  }
  body.add(lathe(path,glassMaterial(map,noise,t,glow)))
  const gold=bronze(noise),clear=ring(noise)
  body.add(lathe([[.01,-122],[74,-122],[80,-121],[84,-119],[85.5,-116],[86,-112],[86,-108],[85,-104],[84,-102],[81,-106],[69,-109]],clear))
  body.add(lathe([[55,94],[59,96],[60,98],[60,100],[56,102],[57,104],[61,105],[61.5,107],[61,109],[59,110],[59,114]],clear))
  body.add(lathe([[.01,108],[61,108],[63,109],[64,110],[64,113],[63.2,114],[64,115],[63,116],[63,118],
    [64,119],[64,127],[63,128],[64,129],[64,130],[63,131],[60,132],[.01,132]],gold))
  const shade=new T.MeshBasicNodeMaterial()
  shade.transparent=true;shade.depthWrite=false
  const d=uv().sub(.5),shadow=exp(dot(d,d).mul(-18))
  shade.fragmentNode=vec4(.015,.008,.006,shadow.mul(.94))
  const floor=new T.Mesh(new T.PlaneGeometry(295,38),shade)
  scene.add(floor)
  // Small glass caustics and moving glints on actual occupied cells.
  const sparks=particles(body,2190),rand=randomStream(43347)
  const seed=Float32Array.from({length:2100*5},rand)
  function light(time){
    const {shifting,cells}=sim
    for(let i=0;i<2100;i++){
      const start=i*5,phase=seed[start]*TAU,rate=seed[start+1],a=seed[start+2],b=seed[start+3],s=seed[start+4]
      const u=a*2-1
      let x=u*85,y=b*H
      const value=cells[Math.floor(y)*W+Math.floor(x+W*.5)]
      let flash=Math.max(0,Math.sin(phase+time*(1.33+rate*2.7)))**12
      let r,g,blue,size
      if(value){
        if(flash<.022)continue
        r=(value&255)/330+.41
        g=((value>>>8)&255)/330+.38
        blue=((value>>>16)&255)/330+.31
        size=.39+s*s*.96
        flash*=1.86+shifting*.6
      }else{
        if(i>480)continue
        x+=Math.sin(phase+time*1.05)*(2+shifting*7)
        y+=Math.sin(phase+time*rate)*5
        if(y<3||y>H-3)continue
        r=1;g=.73;blue=.42;size=.24+s*.77
        flash=(.22+.81*shifting)*(.4+.65*flash)*s
      }
      const radiusAtY=radius(y)+2
      if(Math.abs(x)>radiusAtY-3)continue
      const z=Math.sqrt(radiusAtY*radiusAtY-x*x)+1
      sparks.add(x,105-y,z,size,r,g,blue,flash)
    }
    sparks.finish()
  }
  const world=new T.Vector3()
  let config
  function draw(w,h,quiet){
    config=layout(w,h,sim,quiet)
    const {cx,cy,a,scale}=config
    camera.left=-w*.5;camera.right=w*.5;camera.top=h*.5;camera.bottom=-h*.5
    camera.updateProjectionMatrix()
    group.position.set(cx-w*.5,h*.5-cy,0)
    group.scale.setScalar(scale);group.rotation.z=-a
    floor.position.set(0,h*.5-cy-131*scale,-131*scale)
    floor.scale.setScalar(scale)
    t.value=sim.clock
    glow.value=sim.shifting
    if(renderer){
      light(sim.clock)
      map.needsUpdate=true
      renderer.render(scene,camera)
    }else paintJar(canvas,sim,config,w)
  }
  function hit(x,y){
    if(!config)return 0
    const {cx,cy,a,scale}=config
    const dx=x-cx,dy=y-cy
    world.set(dx*Math.cos(a)+dy*Math.sin(a),-dx*Math.sin(a)+dy*Math.cos(a),0)
    return clamp(world.x/(scale*84),-1,1)
  }
  return {draw,hit}
}

// A software path for browsers without an accelerated rendering context.
let buffer,grainImage
function paintJar(canvas,sim,config,width){
  const ctx=canvas.getContext('2d'),ratio=canvas.width/width
  if(!buffer){
    buffer=document.createElement('canvas')
    buffer.width=W;buffer.height=H
    grainImage=buffer.getContext('2d').createImageData(W,H)
  }
  const pixels=grainImage.data,src=new Uint8Array(sim.cells.buffer)
  for(let i=0;i<src.length;i+=4){
    const k=i/4
    const shade=.64+src[i+3]/470+.18*Math.sin(k%W*.034+.4)
    const spark=src[i+3]>242?180*Math.max(0,Math.sin(k+sim.clock*2.9))**12:0
    pixels[i]=src[i]*shade+spark;pixels[i+1]=src[i+1]*shade+spark;pixels[i+2]=src[i+2]*shade+spark
    pixels[i+3]=src[i+3]?255:0
  }
  buffer.getContext('2d').putImageData(grainImage,0,0)
  ctx.save()
  const {cx,cy,a,scale}=config
  const bg=ctx.createRadialGradient(cx*ratio,cy*ratio,0,cx*ratio,cy*ratio,canvas.height*.66)
  bg.addColorStop(0,'#422619');bg.addColorStop(1,'#0c0b0b')
  ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.translate(cx*ratio,cy*ratio);ctx.rotate(a);ctx.scale(ratio*scale,ratio*scale);ctx.translate(0,-99)
  ctx.beginPath()
  for(let y=0;y<=H;y++)ctx.lineTo(-radius(y)-2,y)
  for(let y=H;y>=0;y--)ctx.lineTo(radius(y)+2,y)
  ctx.closePath()
  ctx.fillStyle='#211712';ctx.fill()
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(buffer,-W*.5,0)
  const shine=ctx.createLinearGradient(-88,0,88,0)
  for(const [u,v] of [[0,.43],[.03,.09],[.06,.39],[.14,.027],[.19,.19],[.26,0],[.87,.026],[.936,.33],[.96,.03],[1,.49]])shine.addColorStop(u,'rgba(255,238,213,'+v+')')
  ctx.fillStyle=shine;ctx.fill()
  ctx.lineWidth=1.4;ctx.strokeStyle='#e8bd8a8c';ctx.stroke()
  const cap=ctx.createLinearGradient(-66,0,66,0)
  for(const [u,v] of [[0,'#492716'],[.12,'#ffc577'],[.27,'#965324'],[.56,'#30180b'],[.85,'#f7b565'],[1,'#633717']])cap.addColorStop(u,v)
  ctx.fillStyle=cap;ctx.beginPath();ctx.roundRect(-64,-28,128,28,5);ctx.fill()
  ctx.fillStyle='#3e221590'
  for(let x=-62;x<64;x+=2)ctx.fillRect(x,-23,.65,13)
  ctx.fillStyle='#fcc48487';ctx.fillRect(-63,-7,126,.9);ctx.fillRect(-61,-26,122,.85)
  ctx.restore()
}
