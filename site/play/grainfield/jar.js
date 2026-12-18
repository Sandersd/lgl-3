import {minerals,clamp,randomStream} from './sim.js'

// Local axes follow the glass. Each occupied cell stores the original RGB
// of one grain and a persistent facet brightness, even for custom pigments.
export const W=176,H=218
export function radius(y){
  if(y<0||y>H)return 0
  if(y<14)return 55
  if(y<50){
    const u=(y-14)/36
    return 55+31*u*u*(3-2*u)
  }
  if(y>H-15)return 71+Math.sqrt(Math.max(0,225-(y-H+15)**2))
  return 86
}
const {abs,min,max,round,sin,cos,PI}=Math
export class Jar {
  constructor(){
    this.cells=new Uint32Array(W*H)
    this.shape=new Uint8Array(W*H)
    this.lo=new Uint16Array(H)
    this.hi=new Uint16Array(H)
    this.capacity=0
    for(let y=0;y<H;y++){
      const x=Math.ceil(W*.5-radius(y+.5))
      this.lo[y]=y*W+x
      this.hi[y]=y*W+W-x-1
      this.shape.fill(1,this.lo[y],this.hi[y]+1)
      this.capacity+=W-2*x
    }
    this.ceiling=new Int32Array(W).fill(-1)
    this.floor=new Int32Array(W).fill(-1)
    this.free=new Int32Array(H)
    this.level=new Int32Array(H)
    for(let i=0;i<this.shape.length;i++){
      if(!this.shape[i])continue
      const x=i%W
      if(this.ceiling[x]<0)this.ceiling[x]=i
      this.floor[x]=i
    }
    this.reset()
  }
  grain(index){
    const [r,g,b]=minerals[index].color
    return ((r*255+.5)|0)|(((g*255+.5)|0)<<8)|(((b*255+.5)|0)<<16)|((42+this.rand()*213)<<24)
  }
  reset(clear=false){
    this.rand=randomStream(87368)
    this.cells.fill(0)
    this.count=this.clock=this.acc=this.angle=this.target=this.kick=this.jolt=this.rock=0
    this.velocity=this.shifting=this.flux=this.timeHeld=this.tail=this.frame=0
    this.held=null;this.cursor=0;this.source=0
    this.awake=80
    if(clear)return
    for(let y=0;y<H;y++)for(let i=this.lo[y];i<=this.hi[y];i++){
      const x=i%W-W*.5
      const l=y+9*sin(x*.037-.6)+4*sin(x*.059+2)+.8*this.rand()
      const q=l+9*sin(y*.058+x*.026)
      const k=l<96?-1:l<115?0:q<124?6:q<127?8:q<148?4:q<166?2:q<171?8:q<193?3:q<201?1:0
      if(k>=0){this.cells[i]=this.grain(k);this.count++}
    }
  }
  get percent(){return Math.round(100*this.count/this.capacity)}
  begin(mode,x){
    this.held=mode;this.cursor=x;this.timeHeld=this.tail=0
    this.awake=150
  }
  end(){
    if(this.held&&this.timeHeld<.16)this.tail=.16-this.timeHeld
    else this.held=null
  }
  cancel(){this.held=null;this.tail=0}
  shake(){
    this.cancel()
    this.kick=1.03
    this.awake=240
  }
  flip(){
    this.cancel()
    this.target=round(this.target/PI)*PI+PI
    this.awake=280
  }
  // Add at the inlet. If the column backs up, spread along the free surface.
  edit(index){
    const remove=this.held==='drain',m=this.cells
    if((remove&&!this.count)||(!remove&&this.count===this.capacity))return
    const p=round(W*.5+this.cursor*(remove?84:52))
    this.source=p
    const invert=cos(this.angle)<0
    const width=remove?24:11
    let scan=(this.rand()*m.length)|0
    for(let n=0;n<width;n++){
      const x=clamp(p+round((this.rand()+this.rand()-1)*width*1.1),2,W-3)
      let i=x+(invert?W*(H-1):0),d=invert?-W:W,found=-1
      for(let j=0;j<H;j++,i+=d){
        if(this.shape[i]&&(remove?m[i]:!m[i])){found=i;break}
      }
      // Search another column at low or high fill.
      if(found<0){
        let i=scan
        for(let a=0;a<m.length;a++,i=(i+307)%m.length){
          if(this.shape[i]&&(remove?m[i]:!m[i])){found=i;scan=(i+307)%m.length;break}
        }
      }
      if(found<0)break
      m[found]=remove?0:this.grain(index)
      this.count+=remove?-1:1
      if(!this.count||this.count===this.capacity)break
    }
  }
  // Roll the exposed skin of each packed column in the downhill direction.
  // The slope criterion is measured relative to gravity, not to the grid.
  slump(vertical,down,bias){
    const m=this.cells,mask=this.shape,free=this.free,level=this.level
    const count=vertical?W:H
    const wall=vertical?(down>0?this.floor:this.ceiling):(down>0?this.hi:this.lo)
    const sign=down>0?1:-1
    for(let a=0;a<count;a++){
      let k=wall[a]
      if(k<0){free[a]=-1;continue}
      while(m[k])k-=down
      free[a]=k
      level[a]=sign*(vertical?Math.floor(k/W):k-a*W)
    }
    const friction=.28
    const gap=7+((this.rand()*13)|0)
    const right=gap*(friction-bias)/(1+friction*bias)
    const left=gap*(friction+bias)/(1-friction*bias)
    let moves=0
    const reverse=this.rand()<.5
    for(let n=0;n<count-gap;n++){
      const i=reverse?count-gap-1-n:n,j=i+gap
      if(wall[i]<0||wall[j]<0)continue
      const diff=level[j]-level[i]
      let from,to,surplus
      if(diff>right+1){from=i;to=j;surplus=diff-right}
      else if(-diff>left+1){from=j;to=i;surplus=-diff-left}
      else continue
      const lim=min(3,Math.floor(surplus*.5))
      for(let l=0;l<lim;l++){
        const a=free[from]+down,b=free[to]
        if(!mask[a]||!m[a]||!mask[b]||m[b])break
        m[b]=m[a];m[a]=0;moves++
        free[from]+=down;level[from]++
        free[to]-=down;level[to]--
      }
    }
    return moves
  }
  // Sweep from downhill to uphill, so each parcel moves at most one row.
  // Lateral slippage needs a free step below the adjacent grain.
  settle(gx,gy,energy){
    const vertical=abs(gy)>=abs(gx),m=this.cells,r=this.rand
    const down=vertical?(gy>=0?W:-W):(gx>=0?1:-1)
    const side=vertical?1:W
    const bias=vertical?gx/abs(gy):gy/abs(gx)
    const preferred=bias<0?-side:side,skew=abs(bias)
    const reverse=down>0
    const end=reverse?-1:m.length
    const step=reverse?-1:1
    let moved=0
    for(let i=reverse?m.length-1:0;i!==end;i+=step){
      if(!m[i])continue
      const j=i+down
      let to=0
      if(this.shape[j]&&!m[j]){
        to=j
        if(skew>.01||energy>.01){
          const lateral=energy>.1&&r()<.49?(r()<.5?-side:side):r()<skew?preferred:0
          if(lateral&&this.shape[j+lateral]&&!m[j+lateral])to=j+lateral
        }
      }else{
        const a=preferred,b=-preferred
        const left=this.shape[j+a]&&!m[j+a]
        const right=this.shape[j+b]&&!m[j+b]
        if(left||right){
          const s=left&&right?(r()<.5+.5*skew?a:b):left?a:b
          if(s===preferred||skew<.48||energy>.1){
            if(!this.shape[j+s*2]||!m[j+s*2]||!m[j+down+s]||skew>.34||energy>.1)to=j+s
          }
        }
        if(!to&&skew>.49&&this.shape[i+a]&&!m[i+a]&&r()<skew)to=i+a
      }
      if(to){m[to]=m[i];m[i]=0;moved++}
    }
    if(energy>.01){
      // Collisions during shaking break up bands without changing grain count.
      for(let i=0;i<930*energy;i++){
        const k=(r()*m.length)|0,j=k+(r()<.5?W:1)
        if(!m[k]||!m[j])continue
        const t=m[k];m[k]=m[j];m[j]=t
      }
    }
    if(!energy&&this.count>0&&this.count<this.capacity&&!(this.frame++%2))moved+=this.slump(vertical,down,bias)
    return moved
  }
  advance(dt,index){
    this.acc+=min(dt,.12)
    let total=0,steps=0
    const step=1/360
    while(this.acc>=step){
      this.acc-=step;this.clock+=step
      const delta=this.target-this.angle
      this.velocity+=(delta*156-this.velocity*21)*step
      this.angle+=this.velocity*step
      if(abs(this.velocity)>.018)this.awake=140
      this.kick=max(0,this.kick-step)
      const energy=min(1,this.kick*1.85)
      const phase=this.kick*27
      this.jolt=energy*sin(phase)
      this.rock=energy*.145*sin(phase+.85)
      const theta=this.angle+this.rock
      const gx=sin(theta)+energy*(sin(phase)*3.8+sin(phase*.53))
      const gy=cos(theta)+energy*3.4*cos(phase*.68)
      if(this.held){
        this.timeHeld+=step
        this.edit(index)
        this.awake=140
        if(this.tail>0){this.tail-=step;if(this.tail<=0)this.cancel()}
      }
      if(this.awake>0||this.kick>0){
        const moved=this.settle(gx,gy,energy)
        total+=moved
        if(moved<2)this.awake--
        else this.awake=38
      }
      steps++
    }
    this.flux=total/max(1,steps)
    this.shifting+=(min(1,this.flux/1850)-this.shifting)*(1-Math.exp(-dt*12))
  }
}
