// Grainfield. Distances use the inner radius of the dish as one unit.
// Airborne parcels have position, velocity and volume. At rest the same
// material is represented by columns, with a thin mobile pigment layer.
export const N=193, C=(N-1)/2, DX=1/C, SIZE=N*N, WALL=.101
export const MAX=16500
export const minerals=[
  {name:'Spice',color:[.98,.525,.151],gleam:[1,.737,.28]},
  {name:'Coral',color:[.987,.272,.315],gleam:[1,.45,.38]},
  {name:'Azurite',color:[.155,.664,.916],gleam:[.31,.87,1]},
  {name:'Amethyst',color:[.62,.354,.963],gleam:[.78,.57,1]},
  {name:'Jade',color:[.088,.871,.67],gleam:[.27,1,.788]},
  {name:'Rose',color:[1,.287,.619],gleam:[1,.581,.722]},
  {name:'Citrine',color:[1,.861,.292],gleam:[1,.948,.534]},
  {name:'Cobalt',color:[.22,.33,1],gleam:[.38,.51,1]},
  {name:'Frost',color:[.844,.933,1],gleam:[.9,.963,1]},
  {name:'Lava',color:[.989,.227,.055],gleam:[1,.407,.172]},
  {name:'Peridot',color:[.601,.888,.223],gleam:[.834,1,.397]},
  {name:'Obsidian',color:[.173,.144,.201],gleam:[.567,.51,.695]},
  {name:'Prism',color:[1,.5,.4],gleam:[1,.68,.61]},
  {name:'Custom',color:[.54,.875,1],gleam:[.71,.91,1]}
]
export const PRISM=12,CUSTOM=13
export function setPigment(index,rgb){
  const ore=minerals[index]
  ore.color=rgb
  ore.gleam=rgb.map(v=>.23+.77*v)
}
export function spectrum(t){
  setPigment(PRISM,[0,1,2].map(c=>.14+.86*clamp(.67+.75*cos(2.38*t-TAU*c/3),0,1)))
}
export function randomStream(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296}
}
const {min,max,hypot,exp,sin,cos,abs,floor,round,sqrt}=Math,TAU=Math.PI*2
export const clamp=(x,a,b)=>min(b,max(a,x))
const neighbors=[1,N,-1,-N,1+N,1-N,-1+N,-1-N]
const bell=x=>exp(-x*x)
export const cell=(x,z)=>round(z*C+C)*N+round(x*C+C)
export class SandTable{
  constructor(){
    this.h=new Float32Array(SIZE)
    this.red=new Float32Array(SIZE)
    this.green=new Float32Array(SIZE)
    this.blue=new Float32Array(SIZE)
    this.exists=new Uint8Array(SIZE)
    this.r2=new Float32Array(SIZE)
    this.cells=[]
    this.rim=[]
    this.index=new Int32Array(SIZE)
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const k=j*N+i,rr=((i-C)**2+(j-C)**2)/(C*C)
      this.r2[k]=rr
      if(rr<=1){
        this.exists[k]=1;this.cells.push(k)
        this.index[k]=k
        if(rr>.958)this.rim.push(k)
      }else{
        const f=(C-1)/C/sqrt(rr)
        this.index[k]=round((j-C)*f+C)*N+round((i-C)*f+C)
      }
    }
    this.cells=Int32Array.from(this.cells)
    this.rim=Int32Array.from(this.rim)
    this.p=new Float32Array(MAX*4) // xyz, optical diameter
    this.v=new Float32Array(MAX*4) // velocity and column volume
    this.tint=new Float32Array(MAX*4)
    this.swirl=new Float32Array(MAX)
    this.life=new Float32Array(MAX)
    this.rand=randomStream(527151)
    this.material=0
    this.version=0
    this.reset()
  }
  reset(empty=false){
    this.count=this.clock=this.frame=this.loss=this.inflow=0
    this.settling=0; this.source={x:-.09,z:-.09,y:.946,glow:0,mode:'pour'}
    this.brush=null
    this.wave=null
    this.rand=randomStream(527151)
    this.idle=!empty
    this.introTime=0
    this.h.fill(0)
    for(const k of this.cells){
      const x=(k%N-C)/C, z=(floor(k/N)-C)/C
      const a=x+.09,b=z+.09,angle=Math.atan2(b,a)
      const rho=hypot(a,b)
      const r=rho+.038*sin(3*angle+rho*5)*rho+.017*sin(x*7+z*5)
      const wave=TAU*(r*13.4)+angle*2
      const crest=.35-.689*rho+.027*sin(angle*3+.4)*rho
      const piles=.128*bell(hypot((x-.5)*.97,z+.09)/.277)+.096*bell(hypot(x+.52,(z-.092)*1.4)/.29)
      const envelope=clamp((rho-.255)*5.4,0,1)
      const ripples=(.0095*cos(wave)+.0021*cos(2*wave+.18))*envelope
      const h=.068+max(crest,piles+.036*cos(9*r-1.4)*envelope+.022)+ripples
      const border=clamp((1-sqrt(this.r2[k]))*8,0,1)
      this.h[k]=empty?0:max(.024,(.061+border*(h-.061)))
      const stratum=.85+.095*cos(wave*.5+.4)*envelope+.05*sin(9*x+3*z)+.067*this.rand()
      this.red[k]=.973*stratum
      this.green[k]=.52*stratum*(.96+.061*cos(wave*.5)*envelope)
      this.blue[k]=.155*stratum
    }
    this.transfers=0
    if(!empty){
      for(let n=0;n<5;n++)this.relax(n)
      this.source.glow=1
      // Start midstream so the first displayed frame contains the pour.
      for(let t=0;t<27;t++)this.advance(1/90)
    }
    this.version++
  }
  sample(x,z){
    if(x*x+z*z>1.015)return 0
    const u=clamp(x*C+C,0,N-1.0001),v=clamp(z*C+C,0,N-1.0001)
    const i=floor(u),j=floor(v),f=u-i,g=v-j,k=j*N+i
    const h=this.h,m=this.index
    return (h[m[k]]*(1-f)+h[m[k+1]]*f)*(1-g)+(h[m[k+N]]*(1-f)+h[m[k+N+1]]*f)*g
  }
  put(k,q,r,g,b){
    if(q<=0)return
    const f=q/(q+min(.012,this.h[k]))
    this.h[k]+=q
    this.red[k]+=(r-this.red[k])*f
    this.green[k]+=(g-this.green[k])*f
    this.blue[k]+=(b-this.blue[k])*f
  }
  land(k,q,r,g,b){
    const h=this.h
    // A rolling parcel runs out on the first stable slope. Random arrival
    // azimuth removes directional bias between similarly steep neighbors.
    for(let step=0;step<97;step++){
      let to=k,best=.73*DX
      const start=(this.rand()*8)|0
      for(let j=0;j<8;j++){
        const dir=(start+j)&7,n=k+neighbors[dir]
        if(!this.exists[n])continue
        const grad=(h[k]-h[n]+q*.12)*(dir>3?.7071:1)
        if(grad>best){best=grad;to=n}
      }
      if(to===k||this.r2[k]>.96)break
      k=to
    }
    this.put(k,q,r,g,b)
  }
  transfer(k,l,threshold){
    if(!this.exists[l])return
    const h=this.h
    let slope=h[k]-h[l]
    if(abs(slope)<threshold+.000015)return
    if(slope<0){const temp=k;k=l;l=temp;slope=-slope}
    const q=(slope-threshold)*.316
    h[k]-=q
    this.put(l,q,this.red[k],this.green[k],this.blue[k])
    this.transfers++
  }
  relax(n){
    // Alternating axial and diagonal sweeps. Only unstable slopes flow.
    const sign=(n&1)?-1:1
    const tg=.773*DX,diag=tg*Math.SQRT2
    const cells=this.cells
    for(let i=0;i<cells.length;i++){
      const k=cells[sign===1?i:cells.length-1-i]
      this.transfer(k,k+sign,tg)
      this.transfer(k,k+sign*N,tg)
      this.transfer(k,k+sign*(N+1),diag)
      this.transfer(k,k+sign*(N-1),diag)
    }
    for(const k of this.rim){
      const spill=this.h[k]-WALL
      if(spill>0){this.loss+=spill;this.h[k]=WALL}
    }
  }
  grain(x,y,z,vx,vy,vz,q,r,g,b,radius,light,swirl=0){
    if(this.count===MAX)return false
    const i=this.count++,j=i*4
    const p=this.p,v=this.v,t=this.tint
    p[j]=x;p[j+1]=y;p[j+2]=z;p[j+3]=radius
    v[j]=vx;v[j+1]=vy;v[j+2]=vz;v[j+3]=q
    t[j]=r;t[j+1]=g;t[j+2]=b;t[j+3]=light
    this.swirl[i]=swirl
    this.life[i]=0
    return true
  }
  remove(i){
    const end=--this.count
    if(end===i)return
    const j=i*4,last=end*4
    for(let k=0;k<4;k++){
      this.p[j+k]=this.p[last+k]
      this.v[j+k]=this.v[last+k]
      this.tint[j+k]=this.tint[last+k]
    }
    this.life[i]=this.life[end]
    this.swirl[i]=this.swirl[end]
  }
  pour(dt,auto){
    const src=this.source,col=minerals[this.material].color
    const rand=this.rand,rate=auto?4900:7600
    const q=auto?.00009+.0025*exp(-this.introTime*.75):.0195
    for(let i=0;i<rate*dt;i++){
      const angle=rand()*TAU,rad=rand()**1.65
      const flake=rand()<.077
      const spread=flake?.52:.105
      const radius=(.00115+.0033*rand()**1.7)*(flake?1.28:1)
      const k=cos(angle),m=sin(angle)
      if(this.grain(src.x+k*rad*.019,src.y-.009*rand(),src.z+m*rad*.019,
        k*rad*spread,-.23-.22*rand(),m*rad*spread,q,...col,radius,.67+rand()**4*1.55))this.inflow+=q
    }
  }
  eject(x,z,radius,amount,n,tool){
    const rand=this.rand,burst=tool==='burst',rake=tool==='rake'
    for(let a=0;a<n;a++){
      if(this.count>=MAX)break
      const angle=rand()*TAU,dist=radius*sqrt(rand())*(burst?.91:1)
      const c=cos(angle),s=sin(angle),px=x+dist*c,pz=z+dist*s
      if(px*px+pz*pz>.992)continue
      const k=cell(px,pz)
      const q=min(this.h[k],amount*(.53+.9*rand())*(1-dist/radius*.72))
      if(q<.000001)continue
      const y=this.h[k]+.005
      this.h[k]-=q
      const push=burst?(.33+1.92*rand())*(.75+.38*dist/radius):rake?.14+rand()*.29:.26*rand()
      const up=burst?.55+2.28*rand()*(1-.37*dist/radius):rake?.12+.46*rand():.53+1.28*rand()
      const tang=burst?.24*(rand()-.5):rake?0:1.2+rand()*.88
      this.grain(px,y,pz,c*push-s*tang*dist,sqrt(1.18)*up,s*push+c*tang*dist,q,
        this.red[k],this.green[k],this.blue[k],.0016+.004*rand()**1.45,.58+rand()**3*1.44,burst||rake?0:.32+.44*rand())
    }
  }
  // Local smoothing and rosette stamps move pigment with the displaced sand.
  smooth(x,z){
    const u=round(x*C+C),v=round(z*C+C)
    let volume=0,weight=0,r=0,g=0,b=0,removed=0
    const sweep=(action)=>{
      for(let i=max(0,u-19);i<=min(N-1,u+19);i++)for(let j=max(0,v-19);j<=min(N-1,v+19);j++){
        const k=j*N+i
        if(!this.exists[k])continue
        const w=1-((u-i)**2+(v-j)**2)/361
        if(w>0)action(k,w*w)
      }
    }
    sweep((k,w)=>{volume+=this.h[k]*w;weight+=w})
    const level=volume/weight
    sweep((k,w)=>{
      const q=(this.h[k]-level)*.48*w
      if(q<=0)return
      removed+=q;this.h[k]-=q
      r+=q*this.red[k];g+=q*this.green[k];b+=q*this.blue[k]
    })
    if(removed>0)sweep((k,w)=>{
      const q=(level-this.h[k])*.48*w
      if(q>0)this.put(k,q,r/removed,g/removed,b/removed)
    })
    this.settling=18
  }
  bloom(x,z){
    // Press a rosette with the chosen pigment into a level bed. Material
    // displaced from the grooves raises the lobes and the outer rim.
    const stamp=[],u=round(x*C+C),v=round(z*C+C)
    let volume=0,weight=0,profile=0
    for(let i=max(0,u-34);i<=min(N-1,u+34);i++)for(let j=max(0,v-34);j<=min(N-1,v+34);j++){
      const k=j*N+i
      if(!this.exists[k]||this.h[k]<.008)continue
      const a=(i-u)*DX,b=(j-v)*DX,r=hypot(a,b),phi=Math.atan2(b,a)
      if(r>.34)continue
      const w=clamp((.34-r)/.06,0,1)
      const lobe=Math.cos(phi*4)**2
      const edge=abs(r-.067-.175*lobe**.46)
      const petal=bell((r-.152)/.077)*lobe
      const carve=max(bell((r-.058)/.012),bell((r-.286)/.009),bell(edge/.018))
      const relief=.021*petal-.012*carve+.011*bell(r/.039)
      const ink=clamp(.16+.87*petal+bell(r/.04)-.34*carve,0,1)
      stamp.push({k,w,relief,ink,carve})
      volume+=w*this.h[k];weight+=w;profile+=w*relief
    }
    if(!weight)return
    const center=volume/weight,scale=clamp(center/.038,0,1)
    const [r,g,b]=minerals[this.material].color
    for(const {k,w,relief,ink,carve} of stamp){
      this.h[k]+=w*(.84*(center-this.h[k])+scale*(relief-profile/weight))
      const fade=1-carve*w*.57
      this.red[k]=(this.red[k]*(1-w*ink)+r*w*ink*1.42)*fade
      this.green[k]=(this.green[k]*(1-w*ink)+g*w*ink*1.5)*fade
      this.blue[k]=(this.blue[k]*(1-w*ink)+b*w*ink*1.63)*fade
    }
    this.eject(x,z,.26,.002,370,'rake')
    this.wave={x,z,start:this.clock}
    this.settling=40
  }
  field(b,dt){
    const magnet=b.tool==='magnet',start=this.count
    this.eject(b.x,b.z,magnet?.39:.25,magnet?.013:.019,Math.ceil(dt*(magnet?5000:6500)),b.tool)
    for(let i=start;i<this.count;i++){
      const k=i*4
      if(magnet){
        this.swirl[i]=-(.5+this.rand()*.49)
      }else{
        const impulse=.56+this.rand()*1.28
        this.v[k]=b.dirX*impulse+.25*(this.rand()-.5)
        this.v[k+1]=.16+this.rand()*.98
        this.v[k+2]=b.dirZ*impulse+.25*(this.rand()-.5)
        this.swirl[i]=0
      }
    }
    this.settling=22
  }
  blast(x,z){
    const before=this.count
    this.eject(x,z,.25,.065,3850,'burst')
    if(this.count>before)this.wave={x,z,start:this.clock}
    this.settling=80
    this.version++
  }
  rake(x,z,angle){
    const s=sin(angle),c=cos(angle),a=this.h
    for(let tine=-2;tine<=2;tine++){
      const qx=x-s*tine*.059,qz=z+c*tine*.059
      const i=round(qx*C+C),j=round(qz*C+C)
      for(let u=i-2;u<=i+2;u++)for(let v=j-2;v<=j+2;v++){
        const k=v*N+u
        if(u<0||u>=N||v<0||v>=N||!this.exists[k]||a[k]<=0)continue
        const dx=(u-C)/C-qx,dz=(v-C)/C-qz
        const w=max(0,1-(dx*dx+dz*dz)*2970)
        if(w<=0)continue
        const side=dx*(-s)+dz*c>0?1:-1
        const l=v+round(c*2.25*side),m=u-round(s*2.25*side),to=l*N+m
        if(l<0||l>=N||m<0||m>=N||!this.exists[to])continue
        const q=min(a[k],.0074*w)
        a[k]-=q
        this.put(to,q,this.red[k],this.green[k],this.blue[k])
      }
    }
    this.settling=30
  }
  begin(tool,x,z){
    this.idle=false
    this.brush={tool,x,z,angle:0,age:0,speed:0,dirX:1,dirZ:0}
    if(tool==='bloom')this.bloom(x,z)
    if(tool==='smooth')this.smooth(x,z)
    if(tool==='burst')this.blast(x,z)
    if(tool==='pour'){this.source.x=x;this.source.z=z;this.source.y=max(.88,this.sample(x,z)+.55)}
    if(tool==='rake'){this.rake(x,z,0);this.eject(x,z,.13,.002,80,tool)}
    if(tool==='vortex')this.eject(x,z,.21,.011,260,tool)
  }
  move(x,z){
    const b=this.brush
    if(!b)return
    const dx=x-b.x,dz=z-b.z,d=hypot(dx,dz)
    if(d<.001)return
    b.speed=min(1,b.speed+d*5)
    if(d>.003){
      b.dirX=dx/d
      b.dirZ=dz/d
    }
    if(b.tool==='smooth'){
      const steps=Math.ceil(d/.035)
      for(let i=1;i<=steps;i++)this.smooth(b.x+dx*i/steps,b.z+dz*i/steps)
    }
    if(b.tool==='rake'){
      const a=Math.atan2(dz,dx)
      const steps=max(1,Math.ceil(d/.009))
      for(let i=1;i<=steps;i++)this.rake(b.x+dx*i/steps,b.z+dz*i/steps,a)
      this.eject(x,z,.135,.001,min(65,steps*6),'rake')
      b.angle=a
    }
    b.x=x;b.z=z
  }
  release(){
    if(this.brush?.tool==='pour'&&this.brush.age<.12)this.pour(.12-this.brush.age,false)
    this.brush=null
  }
  fly(dt,b){
    const {p,v,tint,rand,swirl,life}=this
    for(let i=0;i<this.count;i++){
      const j=i*4
      let x=p[j],y=p[j+1],z=p[j+2]
      life[i]+=dt
      let vx=v[j],vy=v[j+1],vz=v[j+2],q=v[j+3]
      if(swirl[i]<0&&b?.tool==='magnet'){
        // Damped spring capture. Preserve velocity on release.
        const a=-swirl[i],phi=a*501+this.clock*(1.5+a*2),e=sin(a*327)
        const r=(.078+.114*a)*sqrt(1-e*e)
        const tx=b.x+r*cos(phi),tz=b.z+r*sin(phi),ty=this.sample(b.x,b.z)+.395+.157*e
        const drag=exp(-dt*10)
        vx=(vx+(tx-x)*104*dt)*drag
        vy=(vy+(ty-y)*104*dt)*drag
        vz=(vz+(tz-z)*104*dt)*drag
        life[i]=0
      }else if(swirl[i]>0&&b?.tool==='vortex'){
        const dx=x-b.x,dz=z-b.z,r=hypot(dx,dz)+.0001
        const w=min(1,dt*12),rt=.08+.23*max(0,y-this.sample(b.x,b.z))
        const pull=(rt-r)*6,spin=1.4+swirl[i]*2.1
        vx+=((pull*dx-spin*dz)/r-vx)*w
        vz+=((pull*dz+spin*dx)/r-vz)*w
        vy+=(1.12-vy)*w
        swirl[i]-=dt
      }else{
        vy-=6.36*dt
        const drag=1-.53*dt
        vx*=drag;vz*=drag
      }
      x+=vx*dt;y+=vy*dt;z+=vz*dt
      const r2=x*x+z*z
      if(y<-.5||life[i]>3.4||r2>3.7){
        this.loss+=q
        this.remove(i--);continue
      }
      if(r2<1&&vy<0){
        const k=cell(x,z)
        if(this.exists[k]&&y<=this.h[k]+.002){
          y=this.h[k]+.003
          if(vy<-.87&&rand()<.48){
            const angle=rand()*TAU
            const kick=rand()*.79+.12
            vx=vx*.3+cos(angle)*kick
            vz=vz*.3+sin(angle)*kick
            vy=-vy*(.09+rand()*.245)
            tint[j+3]*=.68
          }else{
            this.land(k,q,tint[j],tint[j+1],tint[j+2])
            this.settling=26
            this.remove(i--);continue
          }
        }
      }
      if(r2>1&&r2<1.13&&y<WALL+.012&&y>-.04){
        const r=sqrt(r2),dot=(vx*x+vz*z)/r
        if(dot>0){
          vx-=1.48*dot*x/r;vz-=1.48*dot*z/r
          x*=.991/r;z*=.991/r
        }
      }
      p[j]=x;p[j+1]=y;p[j+2]=z;v[j]=vx;v[j+1]=vy;v[j+2]=vz
    }
  }
  advance(dt){
    this.clock+=dt
    const b=this.brush,src=this.source
    if(b){b.age+=dt;b.speed*=exp(-dt*9)}
    if(this.idle||b?.tool==='pour'){
      if(this.idle)this.introTime+=dt
      const t=this.introTime
      const x=this.idle?-.09+.064*sin(.53*t)*sin(.82*t):b.x
      const z=this.idle?-.09+.056*sin(t*.41):b.z
      const speed=1-exp(-dt*(this.idle?5:31))
      src.x+=(x-src.x)*speed;src.z+=(z-src.z)*speed
      const top=min(1.16,max(.914,this.sample(src.x,src.z)+.40))
      src.y+=(top-src.y)*speed
      src.glow+=(1-src.glow)*(1-exp(-dt*13))
      this.pour(dt,this.idle)
    }else src.glow*=exp(-dt*6.7)
    if(b?.tool==='magnet'||b?.tool==='wind')this.field(b,dt)
    if(b?.tool==='smooth')this.smooth(b.x,b.z)
    if(b?.tool==='vortex'){
      this.eject(b.x,b.z,.284,.022,Math.ceil(6350*dt),'vortex')
      this.settling=25
    }
    if(this.count)this.fly(dt,b)
    if(this.settling>0){
      this.transfers=0
      this.relax(this.frame++)
      if(!this.idle&&this.transfers>80)this.relax(this.frame++)
      this.settling--
      this.version++
    }
  }
  volume(){
    let total=0
    for(const k of this.cells)total+=this.h[k]
    for(let i=0;i<this.count;i++)total+=this.v[4*i+3]
    return total*DX*DX
  }
}
