import {traveler,makeRandom} from './field.js'
import {bands, W, depth} from './sand.js'
// This pass also paints the first frame while the GPU initializes.
function sprite(hue,shine){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const ctx=c.getContext('2d')
  const g=ctx.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#fffbe6')
  g.addColorStop(.12,hue)
  g.addColorStop(.23,'#ffb04d56')
  g.addColorStop(.5,'#ff961620')
  g.addColorStop(1,'#ff830000')
  ctx.fillStyle=g
  ctx.fillRect(0,0,64,64)
  if(shine){
    ctx.fillStyle='#ffcc8055'
    ctx.fillRect(5,30.8,54,2.4)
    ctx.fillRect(30.8,5,2.4,54)
  }
  return c
}
function plume(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const rnd=makeRandom(1234),ctx=canvas.getContext('2d')
  for(let j=0;j<350;j++){
    const r=5+rnd()**3*78, x=(rnd()+rnd()+rnd())*126+62, y=(rnd()+rnd()+rnd())*55+45
    const glow=ctx.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,'#ffb46623')
    glow.addColorStop(1,'#ffb46600')
    ctx.fillStyle=glow
    ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  return canvas
}
export function createSimple(canvas,spice,nomad) {
  const ctx=canvas.getContext('2d',{alpha:false})
  const dim=sprite('#ffb751',false),shine=sprite('#ffeaa4',true)
  const cloud=plume()
  let img,f,dpr,layers,terrain
  // Reproject narrow strips of the same editable slopes on devices without a GPU.
  function drawSlope(b,u,s){
    const image=layers[b.index], width=image.width
    const step=Math.max(1,Math.ceil(f.w/620))/u
    const start=-f.aspect/(2*f.scale*s.zoom*f.stretch)-f.offset
    const end=-start-2*f.offset
    const segments=terrain.version?7:1
    for(let x=start-.04;x<end+.04;x+=step){
      const tx=(x/W+.5)*width
      const dx=(x+f.offset-s.dx*b.z)*u
      const rim=b.edge(x)
      let y=(rim-.5+s.dy*b.z-terrain.height(b.index,x))*u
      for(let j=0;j<segments;j++){
        const d=(j+1)*b.span/segments
        const y2=(rim-.5+d+s.dy*depth(b.index,d)-terrain.height(b.index,x,d))*u
        if(y2>-u*.57 && y<u*.57)
          ctx.drawImage(image,tx,j*image.height/segments,width*step/W,image.height/segments,dx,y,step*u+1.3,y2-y+1.1)
        y=y2
      }
    }
  }
  return {
    mode:'Canvas',
    resize(frame,images,ratio){
      f=frame
      img=images.sky
      terrain=images.terrain
      layers=images.layers
      dpr=ratio
      canvas.width=f.w*dpr
      canvas.height=f.h*dpr
    },
    draw(s){
      const u=f.unit*s.zoom
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.translate(f.w*.5,f.h*.5)
      ctx.scale(f.stretch,1)
      ctx.globalCompositeOperation='source-over'
      ctx.globalAlpha=1
      ctx.drawImage(img,(-f.width*.5-s.dx/30)*u,(-.58+s.dy/30)*u,f.width*u,1.16*u)
      for(const band of bands)drawSlope(band,u,s)
      ctx.globalCompositeOperation='lighter'
      for(let j=0;j<195;j++){
        const ph=(s.flow*(.065+.012*Math.sin(j*73))+j*.713)%1
        const group=j%5
        const origin=group===0?.77:group===1?1.08:group===2?.15:-.13
        const x=origin-ph*(group===1?1.56:1.22)+.13*Math.sin(12.8*j)
        const y=(group===0?terrain.rim(0,x):group===1?terrain.rim(2,x):group===2?terrain.rim(1,x)+.085:terrain.rim(1,x+.04))+
          .038*Math.sin(j*16.83+ph*6)-s.gust*ph*.11
        if(Math.abs(x+f.offset)>.38+f.aspect*.5||group===0&&y>terrain.rim(1,x))continue
        const width=.21+.18*(1+Math.sin(j*11.33))
        const height=(.056+.042*Math.sin(j*5.7))*(1+.55*s.gust)
        ctx.globalAlpha=(.029+.048*s.gust)*Math.sin(ph*Math.PI)*(group===2?.58:1)
        ctx.drawImage(cloud,(x+f.offset-width*.5)*u,(y-.5-height*.5)*u,width*u,height*u)
      }
      ctx.globalCompositeOperation='source-over'
      ctx.globalAlpha=1
      const uh=traveler.height*u
      ctx.drawImage(nomad.canvas,(traveler.x+f.offset-s.dx*traveler.depth)*u-1.96*uh,(traveler.y-.5+s.dy*traveler.depth)*u-1.12*uh,uh*2.56,uh*1.28)
      ctx.globalCompositeOperation='lighter'
      const {pos,style,active}=spice
      for(let j=0;j<active*4;j+=4) {
        const h=-u/pos[j+2]
        const w=h*pos[j+3]*6.6
        const x=(pos[j]-s.dx)*h, y=(s.dy-pos[j+1])*h
        const tr=style[j+2]
        ctx.globalAlpha=Math.min(1,style[j]*1.31)
        ctx.drawImage(style[j+3]>.32?shine:dim,x-w*tr*.5,y-w*.5,w*tr,w)
      }
    }
  }
}
