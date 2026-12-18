import * as T from './lib/three.module.min.js';
import {clamp} from './motion.js';

const {sin,cos,atan2,pow,abs,sqrt,hypot,max,min}=Math;
// Each pair indexes a fixed vertex of the front face. A socket, the gel and
// its air bubbles travel through the same spring interpolation and morph.
export const species=[
 {name:'Jelly cube',eyes:[[-.36,.22,.26],[.36,.22,.26]]},
 {name:'Space pudding',eyes:[[-.63,-.05,.2],[0,.52,.211],[.63,-.05,.2]]},
 {name:'Sea star',eyes:[[0,.15,.398]]},
 {name:'Long ears',eyes:[[-.42,.06,.233],[.42,.06,.233]]},
 {name:'Moon puff',eyes:[[-.40,.48,.205],[.47,.38,.242],[.08,-.36,.18]]}
];
export const N=40;
export function skin(body){
  const g=new T.BoxGeometry(2,2,2,N,N,N),a=g.attributes.position;
  const verts=[],ids=[],map=new Map(),idx=[];
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    const key=[x,y,z].map(v=>Math.round(v*N)).join('/');
    if(!map.has(key)){map.set(key,verts.length/3);verts.push(x,y,z)}
    ids.push(map.get(key));
  }
  for(const v of g.index.array)idx.push(ids[v]);
  g.dispose();
  const geometry=new T.BufferGeometry();
  const cage=new Float32Array(verts);
  geometry.setIndex(idx);
  geometry.setAttribute('cell',new T.BufferAttribute(cage,3));
  const pos=new T.BufferAttribute(cage.slice(),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  const binding=body.weights(cage);
  const rest=cage.slice(),goal=cage.slice();
  let last=-1,round=-1,amount=0;
  const anchors=species.map(m=>m.eyes.map(([x,y,r])=>{
    const coord=[x,y,1].map(v=>Math.round((v+1)*N/2)*2-N);
    const id=map.get(coord.join('/'));
    return {id,r,point:verts.slice(id*3,id*3+3)};
  }));
  function change(form,rad){
    round=rad;
    for(let i=0;i<cage.length;i+=3){
      const x=cage[i],y=cage[i+1],z=cage[i+2];
      // Equal-area-ish cube mapping. No polar pinch when morphing forms.
      const sx=x*sqrt(1-y*y/2-z*z/2+y*y*z*z/3);
      const sy=y*sqrt(1-x*x/2-z*z/2+x*x*z*z/3);
      const sz=z*sqrt(1-x*x/2-y*y/2+x*x*y*y/3);
      let X,Y,Z;
      if(form===0){
        const r=clamp(rad,.03,.48),a=1-r;
        const u=clamp(x,-a,a),v=clamp(y,-a,a),w=clamp(z,-a,a);
        const k=r/hypot(x-u,y-v,z-w);
        X=u+(x-u)*k;Y=v+(y-v)*k;Z=w+(z-w)*k;
        const belly=.048+.13*r;
        X+=Math.sign(X)*belly*pow(abs(X),5)*(1-y*y)*(1-z*z);
        Z+=Math.sign(Z)*belly*pow(abs(Z),5)*(1-y*y)*(1-x*x);
        Y+=max(0,Y)**5*belly*(1-x*x)*(1-z*z);
        const taper=1.02-.045*y;
        X*=taper;Z*=taper;
      }else if(form===1){
        const h=hypot(sx,sz),theta=atan2(sx,sz);
        const amp=1.15*(1-.21*sy)*(1+(.117-rad*.08)*cos(theta*10)*min(1,h*h*3));
        const a=amp/pow(h**6+sy**6,1/6);
        X=sx*a;Z=sz*a;
        Y=.95*sy/pow(h**6+sy**6,1/6)-.05;
      }else if(form===2){
        const d=hypot(sx,sy),w=atan2(sx,sy);
        const amp=1.06+( .42-.35*rad)*cos(5*w)*d*d*d;
        X=sx*amp*1.03;Y=sy*amp;Z=sz*.84*(1+.09*cos(5*w)*d*d*d);
      }else if(form===3){
        // Raise two patches of the crown into soft, floppy antennae.
        const u=pow(abs(sx)**3+abs(sy)**3+abs(sz)**3,-1/3);
        const ear=Math.exp(-((abs(sx)-.44)**2*20+sz*sz*4))*max(0,sy)**1.4;
        X=sx*(u+.28*ear);Y=sy*u*.79-.21+ear*(1.65-rad*.58);Z=sz*u*.93;
      }else{
        const d=hypot(sx,sz),lobe=cos(6*atan2(sx,sz)+sy*2)*d*d;
        const a=1.16+(.27-.2*rad)*lobe+.105*sin(8*sy)*d;
        X=a*sx;Z=a*sz;Y=sy*1.08+.15*lobe+.08;
      }
      goal[i]=X;goal[i+1]=Y;goal[i+2]=Z;
    }
    if(last<0)rest.set(goal);
    last=form;amount=1;
  }
  function update(dt,form,rad){
    if(last!==form||rad!==round)change(form,rad);
    if(amount>0){
      const k=1-Math.exp(-dt*13);
      for(let i=0;i<rest.length;i++)rest[i]+=(goal[i]-rest[i])*k;
      amount*=1-k;if(amount<.0001){amount=0;rest.set(goal)}
    }
    body.deform(rest,pos.array,binding);
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  }
  return {geometry,update,anchors,cage,pos,rest};
}

