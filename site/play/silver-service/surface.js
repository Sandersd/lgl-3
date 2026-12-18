import * as T from './lib/three.module.min.js';
import {triTable} from './lib/cubes.js';

// The sheet, the incoming strand and all spheres share one signed distance field.
// Rows that miss the fluid are skipped by the polygonizer.
const min=Math.min,max=Math.max,sqrt=Math.sqrt;
function join(a,b,k){
  const h=max(k-Math.abs(a-b),0);
  return min(a,b)-h*h*(0.25/k);
}
const cubeA=[0,1,3,0,4,5,7,4,0,1,2,3],cubeB=[1,2,2,3,5,6,6,7,4,5,6,7];
const order=new Int8Array(256*12), counts=new Int8Array(256);
for(let i=1;i<255;i++){
  for(let j=0;j<12;j++) if(((i>>cubeA[j])^(i>>cubeB[j]))&1)order[i*12+counts[i]++]=j;
}
const LIMIT=720000;
export class Surface{
  constructor(){
    this.geometry=new T.BufferGeometry();
    for(let name of ['position','normal']){
      const a=new T.BufferAttribute(new Float32Array(LIMIT),3);
      a.setUsage(T.DynamicDrawUsage);
      this.geometry.setAttribute(name,a);
    }
    this.temp=new Uint32Array(12);
    this.geometry.setIndex(new T.BufferAttribute(new Uint32Array(LIMIT),1).setUsage(T.DynamicDrawUsage));
  }
  size(width,depth,step){
    const h=step;
    this.step=h;
    this.nx=2*Math.ceil((width/2+1.1)/h)+1;
    this.nz=2*Math.ceil((depth/2+1.1)/h)+1;
    this.ny=Math.ceil(4.85/h)+2;
    const {nx,nz,ny}=this,n=nx*nz;
    this.ox=-(nx-1)*0.5*h;this.oz=-(nz-1)*0.5*h;this.oy=-2*h;
    this.sdf=new Float32Array(n*ny).fill(2);
    this.sheet=new Float32Array(n);
    this.shadow?.dispose();
    this.shadow=new T.DataTexture(new Uint8Array(n),nx,nz,T.RedFormat);
    this.shadow.magFilter=this.shadow.minFilter=T.LinearFilter;
    this.low=new Int32Array(nz*ny);this.high=new Int32Array(nz*ny);
    this.offsets=[0,1,1+nx,nx,n,n+1,n+1+nx,n+nx];
    // Cache the edges in two adjacent horizontal slices so each vertex
    // crosses the CPU/GPU boundary once, regardless of its triangle count.
    this.keys=new Int32Array(n*6);
    this.meshIDs=new Uint32Array(n*6);
  }
  build(drops,path,t,spot,amount,thread=[]){
    const {nx,nz,ny,step:h,ox,oz,oy,low,high,sheet,sdf}=this,n=nx*nz;
    const mask=this.shadow.image.data;
    for(let j=0;j<low.length;j++)if(high[j]>=low[j])sdf.fill(2,j*nx+low[j],j*nx+high[j]+1);
    low.fill(nx);high.fill(-1);
    sheet.fill(4);mask.fill(0);
    // Broad shallow lobes are combined in plan, then given a rounded contact edge.
    for(const p of drops){
      if(p.round>=.995)continue;
      const r=p.r*sqrt(1-p.round), range=r+.6;
      const x0=max(1,Math.floor((p.x-ox-range)/h)),x1=min(nx-2,Math.ceil((p.x-ox+range)/h));
      const z0=max(1,Math.floor((p.z-oz-range)/h)),z1=min(nz-2,Math.ceil((p.z-oz+range)/h));
      for(let z=z0;z<=z1;z++){
        let dz=z*h+oz-p.z;
        for(let x=x0;x<=x1;x++){
          const dx=x*h+ox-p.x, i=z*nx+x;
          sheet[i]=join(sheet[i],sqrt(dx*dx+dz*dz)-r,.52);
        }
      }
    }
    const topY=Math.ceil(.48/h)+2;
    for(let z=1;z<nz-1;z++){
      let left=nx,right=-1;
      const wz=z*h+oz;
      for(let x=1;x<nx-1;x++){
        const i=z*nx+x;
        if(sheet[i]>.52)continue;
        const wx=x*h+ox;
        let d=sheet[i]+.032*Math.sin(wx*4.1+wz*2.5+t*1.55)+.033*Math.sin(wz*4.5-wx*2.9-t*1.85);
        mask[i]=max(0,min(255,157-360*d));
        if(d>.24)continue;
        left=min(left,x);right=max(right,x);
        let depth=sqrt((wx-spot.x)**2+(wz-spot.z)**2);
        const wave=.016*Math.sin(wx*4.1+t)*Math.cos(wz*4-t*2)+.008*Math.cos(wz*3.5+wx*3-t*2.3)
          +amount*(.023*Math.sin(14*depth-8*t)/(1+depth*depth*2)+.064*Math.exp(-depth*depth*3));
        const top=.233+wave+.089*min(1,-d);
        const horizontal=d+.119;
        for(let y=0;y<=topY;y++){
          const vertical=Math.abs(y*h+oy-(top*.5-.014))-(top*.5+.014)+.121;
          let a=max(0,horizontal),b=max(0,vertical);
          sdf[i+y*n]=sqrt(a*a+b*b)+min(0,max(horizontal,vertical))-.125;
        }
      }
      if(right>=left)for(let y=0;y<=topY;y++){
        const i=y*nz+z;low[i]=left;high[i]=right;
      }
    }
    // Droplets and the arcing stream are soft-unioned into the volume.
    for(const p of drops){
      if(p.round<.006)continue;
      const r=p.r*(.61+.39*p.scale)*Math.cbrt(p.round);
      const cy=r*.94+p.lift;
      this.ball(p.x,cy,p.z,r,.135);
      const fall=Math.min(1,p.lift*1.6),spread=r+.32+fall*.22;
      const x0=max(1,Math.floor((p.x-ox-spread)/h)),x1=min(nx-2,Math.ceil((p.x-ox+spread)/h));
      const z0=max(1,Math.floor((p.z-oz-spread)/h)),z1=min(nz-2,Math.ceil((p.z-oz+spread)/h));
      for(let z=z0;z<=z1;z++){
        const dz=z*h+oz-p.z;
        for(let x=x0;x<=x1;x++){
          let j=z*nx+x,d=sqrt((x*h+ox-p.x)**2+dz*dz);
          mask[j]=max(mask[j],(1-.72*fall)*min(255,max(0,(1-d/spread)*315)));
        }
      }
    }
    for(const p of path)this.ball(p.x,p.y,p.z,p.r,.095);
    for(const p of thread)this.ball(p.x,p.y,p.z,p.r,.084);
    this.shadow.needsUpdate=true;
    this.march();
  }
  ball(bx,by,bz,r,k){
    const {nx,nz,ny,step:h,ox,oz,oy,low,high,sdf}=this;
    const range=r+k+.102;
    const left=max(1,Math.floor((bx-ox-range)/h)),right=min(nx-2,Math.ceil((bx-ox+range)/h));
    const rear=max(1,Math.floor((bz-oz-range)/h)),front=min(nz-2,Math.ceil((bz-oz+range)/h));
    const bottom=max(0,Math.floor((by-oy-range)/h)),top=min(ny-1,Math.ceil((by-oy+range)/h));
    for(let y=bottom;y<=top;y++){
      const dy=y*h+oy-by;
      for(let z=rear;z<=front;z++){
        const dz=z*h+oz-bz,j=y*nz+z,dd=dy*dy+dz*dz;
        if(dd>range*range)continue;
        low[j]=min(low[j],left);high[j]=max(high[j],right);
        for(let x=left;x<=right;x++){
          let dx=x*h+ox-bx,i=j*nx+x;
          sdf[i]=join(sdf[i],sqrt(dd+dx*dx)-r,k);
        }
      }
    }
  }
  march(){
    const {nx,nz,ny,sdf:f,step:h,ox,oz,oy,low,high,temp:v,offsets:delta}=this;
    const {position,normal}=this.geometry.attributes, pos=position.array,norm=normal.array,n=nx*nz;
    const {keys,meshIDs}=this,tri=this.geometry.index.array;
    keys.fill(-1);
    let index=0,vertex=0;
    // Standard cube corner order, with z as the second axis. Gradients give
    // continuous world normals even along the transition from jet to sheet.
    outer:for(let y=1;y<ny-2;y++)for(let z=1;z<nz-2;z++){
      const row=y*nz+z;
      const x0=max(1,min(low[row],low[row+1],low[row+nz],low[row+nz+1])-1);
      const x1=min(nx-3,max(high[row],high[row+1],high[row+nz],high[row+nz+1]));
      for(let x=x0,i=row*nx+x0;x<=x1;x++,i++){
        const code=(f[i]<0)|((f[i+1]<0)<<1)|((f[i+nx+1]<0)<<2)|((f[i+nx]<0)<<3)
          |((f[i+n]<0)<<4)|((f[i+n+1]<0)<<5)|((f[i+n+nx+1]<0)<<6)|((f[i+n+nx]<0)<<7);
        if(!code||code===255)continue;
        for(let a=0;a<counts[code];a++){
          const e=order[code*12+a],l=cubeA[e],r=cubeB[e],i1=i+delta[l],i2=i+delta[r];
          const slot=(i1%(2*n))*3+(e>=8?2:(e&1));
          if(keys[slot]===i1){v[e]=meshIDs[slot];continue}
          keys[slot]=i1;v[e]=meshIDs[slot]=vertex;
          const k=vertex++*3;
          const ratio=f[i1]/(f[i1]-f[i2]),b=1-ratio;
          pos[k]=ox+(x+((l^(l>>1))&1)*b+((r^(r>>1))&1)*ratio)*h;
          pos[k+1]=oy+(y+(l>>2)*b+(r>>2)*ratio)*h;
          pos[k+2]=oz+(z+((l>>1)&1)*b+((r>>1)&1)*ratio)*h;
          norm[k]=(f[i1+1]-f[i1-1])*b+(f[i2+1]-f[i2-1])*ratio;
          norm[k+1]=(f[i1+n]-f[i1-n])*b+(f[i2+n]-f[i2-n])*ratio;
          norm[k+2]=(f[i1+nx]-f[i1-nx])*b+(f[i2+nx]-f[i2-nx])*ratio;
        }
        for(let j=code*16;triTable[j]!==-1;j++){
          tri[index++]=v[triTable[j]];
        }
        if(index>=LIMIT-15||vertex*3>=LIMIT-36)break outer;
      }
    }
    for(const attribute of [position,normal,this.geometry.index]){
      attribute.clearUpdateRanges();
      if(index>0)attribute.addUpdateRange(0,attribute===this.geometry.index?index:vertex*3);
      attribute.needsUpdate=true;
    }
    this.geometry.setDrawRange(0,index);
  }
}
