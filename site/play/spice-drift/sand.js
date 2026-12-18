// Three independent fields in (crosswind position, distance down the slope).
// Each vertex keeps its material coordinates. Positive displacement is up.
import {ridge,near,crest,traveler,clamp,makeRandom} from './field.js'
export const W=8/3, NX=320, NY=48, STRIDE=NX+1, DX=W/NX, LEN=STRIDE*(NY+1)
const SIZE=3*LEN
const {floor,abs,exp,min,max,sin,cos}=Math
const mix=(a,b,t)=>a+(b-a)*t
const bound=(x,a,b)=>max(a,min(b,x))
const bell=x=>exp(-x*x)
const defaultKey='spice-drift/sculpture-v2'
const slices=[
  {edge:crest,span:.76,z:.128,dz:.114,limit:.193},
  {edge:ridge,span:.84,z:.223,dz:.367,limit:.247},
  {edge:near,span:.58,z:.585,dz:.53,limit:.332}
]
export const xAt=i=>(i-NX*.5)*DX
export const column=x=>bound(x/DX+NX*.5,0,NX-.0001)
export function depth(b,d){return slices[b].z+slices[b].dz*d}
export const bands=slices.map((b,index)=>{
  const top=Float32Array.from({length:STRIDE},(_,i)=>b.edge(xAt(i)))
  const step=b.span/NY
  return {...b,index,top,step,offset:index*LEN}
})
const readX=(arr,k,x)=>mix(arr[k+floor(x)],arr[k+floor(x)+1],x-floor(x))
function get(data,b,x,d){
  const t=column(x),r=bound(d/b.step,0,NY-.0001),i=floor(r),j=b.offset+i*STRIDE
  return mix(readX(data,j,t),readX(data,j+STRIDE,t),r-i)
}
// Relax over-steep cells in both directions. Positive depth stays ordered,
// keeping the sand continuous even after repeated cuts in one spot.
function settle(data,b,softness=.14){
  const spanX=DX*1.28, spanY=b.step*.76
  for(let j=0;j<=NY;j++){
    const row=b.offset+j*STRIDE
    data[row]=data[row+NX]=0
    let old=data[row]
    for(let i=1;i<NX;i++){
      const n=row+i, h=data[n]
      const filtered=h+(old+data[n+1]-2*h)*softness
      old=h
      const tallest=min(b.limit,b.top[i]+j*b.step-(b.index===2?.405:.245))
      const border=clamp(min(i,NX-i)*spanX/b.limit)
      data[n]=bound(filtered,-.169*border,tallest*border)
    }
    for(let i=1;i<=NX;i++){
      const k=row+i
      data[k]=bound(data[k],data[k-1]-spanX,data[k-1]+spanX)
    }
    for(let i=NX-1;i>=0;i--){
      const k=row+i
      data[k]=bound(data[k],data[k+1]-spanX,data[k+1]+spanX)
    }
  }
  for(let i=0;i<=NX;i++){
    let k=b.offset+i
    for(let j=1;j<=NY;j++){
      k+=STRIDE
      data[k]=bound(data[k],data[k-STRIDE]-spanY,data[k-STRIDE]+spanY)
    }
    // Bottom of the mesh always extends beyond the viewport.
    data[k]=0
    for(let j=NY-1;j>=0;j--){
      k-=STRIDE
      data[k]=bound(data[k],data[k+STRIDE]-spanY,data[k+STRIDE]+spanY)
    }
  }
  // Round hard ridges left by the slope limits without flattening the crest.
  for(let pass=0;pass<3;pass++){
    for(let j=0;j<=NY;j++){
      const row=b.offset+j*STRIDE
      let previous=data[row]
      for(let i=1;i<NX;i++){
        const k=row+i,current=data[k]
        data[k]=current+.23*(previous+data[k+1]-2*current)
        previous=current
      }
    }
  }
}
export class Sand {
  constructor(){
    this.surface=new Float32Array(SIZE)
    this.desired=new Float32Array(SIZE)
    this.undoStack=[]
    this.redoStack=[]
    this.version=0
    this.moving=false
    this.stroke=null
    this.ease=13
  }
  height(index,x,d=0){return get(this.surface,bands[index],x,d)}
  rim(index,x){return bands[index].edge(x)-this.height(index,x)}
  pick(x,y,dx=0,dy=0){
    // Test front to back. The brush stays attached to this band for the stroke.
    let nearest=null, gap=1
    for(let i=2;i>=0;i--){
      const b=bands[i]
      const q=x+dx*b.z
      const edge=this.rim(i,q)+dy*b.z
      const dif=y-edge
      if(dif<-.012){
        if(-dif<gap){nearest={index:i,x:q,d:0};gap=-dif}
        continue
      }
      let a=0,c=b.span
      for(let j=0;j<8;j++){
        const d=(a+c)*.5
        if(b.edge(q)+d-this.height(i,q,d)+dy*depth(i,d)<y)a=d
        else c=d
      }
      const d=dif<.047?0:(a+c)*.5
      return {index:i,x:x+dx*depth(i,d),d}
    }
    return y>.426 || gap<.04?nearest:null
  }
  get edited(){return this.desired.some(x=>abs(x)>.00008)}
  remember(){
    this.undoStack.push(this.desired.slice())
    if(this.undoStack.length>20)this.undoStack.shift()
    this.redoStack.length=0
  }
  change(speed=13){
    this.ease=speed
    this.moving=true
  }
  begin(hit,x,y,wind=false){
    this.remember()
    this.stroke={wind,hit,x,y,points:[{x,y}],age:0,original:this.desired.slice()}
    if(!wind)this.drag(x,y)
  }
  drag(x,y){
    const s=this.stroke
    if(!s||s.wind)return
    const b=bands[s.hit.index]
    const from=s.points[s.points.length-1]
    // Resample the path in horizontal distance. Vertical movement controls
    // relief continuously, even if the user reverses a drag before release.
    if(abs(x-from.x)>.024){
      const steps=Math.ceil(abs(x-from.x)/.021)
      for(let k=1;k<=steps;k++)s.points.push({x:mix(from.x,x,k/steps),y:mix(from.y,y,k/steps)})
    }else if(s.points.length>1){
      const prev=s.points.at(-2)
      if(abs(x-prev.x)<.026)s.points[s.points.length-1]={x,y}
      else s.points.push({x,y})
    }else if(abs(x-s.x)>.014)s.points.push({x,y})
    else s.points[0]={x,y}
    if(s.points.length>150)s.points.splice(0,s.points.length-150)
    const d0=s.hit.d
    const values=this.desired
    // Blend the stroke with a smooth asymmetric brush. Deposit a little loose
    // sand with a tap, lift a longer spine with a sweep, and cut by pulling down.
    const extent=abs(y-s.y)
    const deposit=.071*bell(extent/.045)
    const control=s.points.map(p=>({
      x:p.x+s.hit.x-s.x, h:bound((s.y-p.y)*1.03+deposit,-.19,.31)
    }))
    const end=control.at(-1)
    let left=Infinity,right=-Infinity
    for(const p of control){left=min(left,p.x);right=max(right,p.x)}
    const broad=clamp((right-left-.077)/.162)
    const pathWeight=broad*broad*(3-2*broad)
    for(let i=0;i<=NX;i++){
      const world=xAt(i)
      const query=bound(world,left,right)
      // Continue the sampled end of the stroke out along each flank. Keeping
      // the kernel normalized removes creases at the end of diagonal strokes.
      let sum=0,total=0
      for(const p of control){
        const w=bell((query-p.x)*10.8)
        total+=w
        sum+=p.h*w
      }
      const tail=bell((query-end.x)*9.3)*2
      const h=mix(end.h,(sum+tail*end.h)/max(1e-9,total+tail),pathWeight)
      const spread=.162+abs(h)*.79+(b.index===2?.034:0)
      const radius=.181+abs(h)*.87
      for(let j=0;j<=NY;j++){
        const k=b.offset+j*STRIDE+i
        const d=j*b.step
        const curl=(d-d0)*(.22+.21*sin(world*5+2))+sin((d-d0)*13)*.024
        const rx=world-curl
        const lateral=rx<left?(rx-left)/spread:rx>right?(rx-right)/(spread*.9):0
        const vertical=(d-d0)/(d<d0?radius*.8:radius)
        const weight=exp(-lateral*lateral-vertical*vertical)
        values[k]=s.original[k]+h*weight
      }
    }
    settle(values,b,.28)
    this.change(24)
  }
  blow(dt,x){
    const s=this.stroke
    if(!s?.wind)return
    s.age+=dt
    const power=1-exp(-s.age*1.62)
    for(const b of bands){
      for(let i=0;i<=NX;i++){
        const at=xAt(i)
        const travel=(.061+.048*b.index)*power*(.51+.68*bell((at-x)/.5))
        const dx=travel*(1+.12*sin(1.73*s.age+at*4))
        const src=column(at+dx)
        const delta=b.top[i]-readX(b.top,0,src)
        for(let j=0;j<=NY;j++){
          const row=b.offset+j*STRIDE,k=row+i
          const d=j*b.step
          const shift=exp(-d*d*8)
          const swept=readX(s.original,row,src)
          const gentleWave=power*.029*sin(at*6.9+b.index*3.9+s.age*.95)
          this.desired[k]=mix(s.original[k],swept*(1-power*.094)+delta*.72+gentleWave,shift)
        }
      }
      settle(this.desired,b,.23)
    }
    this.change(10)
  }
  finish(){
    if(!this.stroke)return
    this.stroke=null
    this.ease=10
    this.save()
  }
  swap(back=true){
    const from=back?this.undoStack:this.redoStack
    if(!from.length)return
    const into=back?this.redoStack:this.undoStack
    into.push(this.desired.slice())
    this.desired.set(from.pop())
    this.change(9)
    this.save()
  }
  reset(){
    if(!this.edited)return
    this.remember()
    this.desired.fill(0)
    this.change(6)
    this.save()
  }
  generate(seed){
    this.remember()
    const rand=makeRandom(seed)
    for(const b of bands){
      const a=rand()*6.28,phase=rand()*6.28
      const freq=4.55+rand()*2.7
      const height=[.087,.126,.144][b.index]
      const summit=.058+.042*rand()
      for(let i=0;i<=NX;i++){
        const pos=xAt(i)
        for(let j=0;j<=NY;j++){
          const d=j*b.step
          const x=pos+.065*sin(d*6.3+a)
          const rolling=.84*sin(x*freq+phase)+.26*sin(x*10.5+a)+.116*cos(x*14+phase)
          const scoop=.022*sin(d*12+x*7+phase)
          let lift=(rolling*height+scoop)*bell(d/.43)
          if(b.index===1){
            // A stable saddle under the traveler keeps distant ridges legible.
            const peak=bell((pos+.235)/.177)*bell(d/.4)
            lift=lift*(1-peak*.77)+summit*peak
          }
          this.desired[b.offset+j*STRIDE+i]=lift
        }
      }
      settle(this.desired,b,.28)
    }
    this.change(4.1)
    this.save()
  }
  tick(dt,snap=false){
    if(!this.moving)return false
    const t=snap?1:1-exp(-dt*this.ease)
    let largest=0
    for(let i=0;i<SIZE;i++){
      const d=this.desired[i]-this.surface[i]
      this.surface[i]+=d*t
      largest=max(largest,abs(d))
    }
    if(snap||largest<.00012){
      this.surface.set(this.desired)
      this.moving=false
    }
    traveler.y=.4822-this.height(1,traveler.x)
    this.version++
    return true
  }
  save(){
    try{
      if(!this.edited){localStorage.removeItem(defaultKey);return}
      const packed=Int16Array.from(this.desired,h=>Math.round(h*32767))
      const bytes=new Uint8Array(packed.buffer)
      let binary=''
      for(let i=0;i<bytes.length;i+=2048)binary+=String.fromCharCode(...bytes.subarray(i,i+2048))
      localStorage.setItem(defaultKey,btoa(binary))
    }catch{/* Sculpting also works with browser storage disabled. */}
  }
  restore(){
    try{
      const raw=atob(localStorage.getItem(defaultKey)||'')
      if(raw.length!==SIZE*2)return
      const packed=new Int16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
      for(let i=0;i<SIZE;i++)this.desired[i]=packed[i]/32767
      this.change()
      this.tick(0,true)
    }catch{/* A new field starts at rest. */}
  }
}
