import * as T from './lib/three.module.min.js';
import {clamp} from './motion.js';
import {N} from './forms.js';
const V=T.Vector3,Q=T.Quaternion;
const smooth=(x)=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const identity=new Q();
const axis=new V(0,0,1);
const count=9;
const points=()=>Array.from({length:count+1},()=>new V());

// A two-ended elastic rig. Both the moving socket and the eyeball constrain
// the chain. Intermediate masses retain inertia on reversal and re-grab.
export class WiggleRig{
  constructor(){
    this.x=points();this.prev=points();this.target=points();this.reset=true;
    this.bones=this.x.map((_,i)=>{const b=new T.Bone();b.name='Optic '+i;return b});
    for(let i=1;i<=count;i++)this.bones[i-1].add(this.bones[i]);
    this.skeleton=new T.Skeleton(this.bones);
    this.pivot=new V();this.end=new V();this.amount=0;
  }
  solve(dt,root,tip,face,r,stiffness,instant=false){
    const x=this.x,prev=this.prev,goal=this.target,tmp=new V(),delta=new V();
    const stretch=tip.distanceTo(tmp.copy(root).addScaledVector(face,.42*r));
    const dist=tip.distanceTo(root);
    this.amount=smooth((stretch/r-.055)/1.15);
    const steps=Math.max(1,Math.ceil(Math.min(.13,dt)*180)),h=Math.min(.13,dt)/steps;
    if(this.reset||instant){
      this.pivot.copy(root);this.end.copy(tip);
      for(let i=0;i<=count;i++){x[i].lerpVectors(root,tip,i/count);prev[i].copy(x[i])}
      this.reset=false;
    }
    const bend=clamp(108+stiffness*2.2,108,390);
    for(let sub=1;sub<=steps;sub++){
      const a=goal[0].lerpVectors(this.pivot,root,sub/steps);
      const b=goal[count].lerpVectors(this.end,tip,sub/steps);
      const reach=a.distanceTo(b);
      // The base leaves along the local normal, then bends towards the grip.
      const lift=Math.min(reach*.47,r*1.53);
      x[0].copy(a);x[count].copy(b);
      for(let i=1;i<count;i++){
        const f=i/count;
        const target=goal[i].lerpVectors(a,b,f*f*(2-f)).addScaledVector(face,lift*5.6*f*(1-f)**3);
        const now=x[i];
        delta.subVectors(now,prev[i]).multiplyScalar(Math.exp(-h*9.8));
        prev[i].copy(now);
        now.add(delta).addScaledVector(tmp.subVectors(target,now),bend*h*h);
        now.y-=h*h*2.6*this.amount;
      }
      // Project neighbor distances, then solve curvature relative to the
      // relaxed arch. Allow more give at the middle than at the root.
      for(let it=0;it<5;it++){
        for(let j=1;j<=count;j++){
          const i=it%2?count+1-j:j;
          delta.subVectors(x[i],x[i-1]);const len=delta.length();
          const k=.78*(len-goal[i].distanceTo(goal[i-1]))/(len+.000001);
          const s=i===1||i===count?k:k*.5;
          if(i!==1)x[i-1].addScaledVector(delta,s);
          if(i!==count)x[i].addScaledVector(delta,-s);
        }
        for(let i=1;i<count;i++){
          tmp.copy(x[i-1]).sub(goal[i-1]).add(x[i+1]).sub(goal[i+1]).multiplyScalar(.5).add(goal[i]);
          x[i].lerp(tmp,.22);
          delta.subVectors(x[i],goal[i]).clampLength(0,Math.min(reach*.14,.2)*Math.sin(Math.PI*i/count));
          x[i].copy(goal[i]).add(delta);
        }
      }
    }
    this.pivot.copy(root);this.end.copy(tip);
    this.length=dist;
    // Put each joint in its parent's rotating reference frame. Skin binding
    // below samples these transforms, including the terminal joint.
    const parentInverse=new Q(),worldRotation=new Q();
    for(let i=0;i<=count;i++){
      const b=this.bones[i];
      tmp.subVectors(x[Math.min(i+1,count)],x[Math.max(0,i-1)]).normalize();
      if(tmp.lengthSq()<.5)tmp.copy(face);
      worldRotation.setFromUnitVectors(axis,tmp);
      if(i===0)b.position.copy(x[0]);
      else b.position.subVectors(x[i],x[i-1]).applyQuaternion(parentInverse);
      b.quaternion.multiplyQuaternions(parentInverse,worldRotation);
      parentInverse.copy(worldRotation).invert();
    }
    this.bones[0].updateMatrixWorld(true);
  }
}

// Retessellate only the face carrying the sockets. Reuse every outer edge
// index and every original cage vertex. No cap, separate tube or open edge.
const D=4,S=N*D;
function cubic(u){
  return [-.5*u*(1-u)**2,1-2.5*u*u+1.5*u**3,u*(.5+2*u-1.5*u*u),-.5*u*u*(1-u)];
}
export class LivingSkin{
  constructor(skin){
    this.skin=skin;
    const {cage,geometry}=skin;
    const front=new Uint32Array((N+1)**2),grid=new Uint32Array((S+1)**2);
    const indices=[],points=Array.from(cage),bindings=[],parent=Array.from(cage,(_,i)=>i).slice(0,cage.length/3);
    for(let i=0;i<cage.length;i+=3)if(cage[i+2]===1){
      front[Math.round((cage[i]+1)*N/2)+Math.round((cage[i+1]+1)*N/2)*(N+1)]=i/3;
    }
    const at=(x,y)=>front[clamp(x,0,N)+clamp(y,0,N)*(N+1)];
    for(let i=0;i<geometry.index.count;i+=3){
      const a=geometry.index.array[i],b=geometry.index.array[i+1],c=geometry.index.array[i+2];
      if(cage[3*a+2]+cage[3*b+2]+cage[3*c+2]<3)indices.push(a,b,c);
    }
    const triangle=(a,b,c)=>{if(a!==b&&b!==c&&c!==a)indices.push(a,b,c)};
    for(let y=0;y<=S;y++)for(let x=0;x<=S;x++){
      const ix=x/D,iy=y/D,k=y*(S+1)+x,orig=at(Math.round(ix),Math.round(iy));
      if(!x||!y||x===S||y===S||(!(x%D)&&!(y%D)))grid[k]=orig;
      else{
        const id=points.length/3;
        grid[k]=id;parent.push(orig);points.push(2*x/S-1,2*y/S-1,1);
        const wx=cubic(ix%1),wy=cubic(iy%1);
        for(let j=0;j<4;j++)for(let i=0;i<4;i++){
          bindings.push(at(Math.floor(ix)+i-1,Math.floor(iy)+j-1)*3,wx[i]*wy[j]);
        }
      }
      if(x&&y){const a=grid[k-S-2],b=grid[k-S-1],c=grid[k],d=grid[k-1];triangle(a,b,c);triangle(a,c,d)}
    }
    this.grid=grid;this.parent=parent;this.cage=new Float32Array(points);
    this.bind=new Float32Array(bindings);
    this.geometry=new T.BufferGeometry();
    this.geometry.setIndex(indices);
    this.pos=new T.BufferAttribute(this.cage.slice(),3).setUsage(T.DynamicDrawUsage);
    this.geometry.setAttribute('position',this.pos);
    this.strain=new T.BufferAttribute(new Float32Array(this.pos.count),1).setUsage(T.DynamicDrawUsage);
    this.geometry.setAttribute('strain',this.strain);
  }
  update(eyes,anchors,model){
    const dst=this.pos.array,src=this.skin.pos.array,b=this.bind;
    dst.set(src);this.strain.array.fill(0);this.strain.needsUpdate=true;
    for(let i=src.length,j=0;i<dst.length;i+=3){
      let x=0,y=0,z=0;
      for(let m=0;m<16;m++){
        const k=b[j++],w=b[j++];x+=src[k]*w;y+=src[k+1]*w;z+=src[k+2]*w;
      }
      dst[i]=x;dst[i+1]=y;dst[i+2]=z;
    }
    const inv=model.clone().invert();
    for(const eye of eyes){
      if(eye.ball.visible&&eye.rig.amount>.0001)this.bindSocket(eye,anchors[eye.index],inv);
    }
    this.pos.needsUpdate=true;
    this.geometry.computeVertexNormals();this.geometry.computeBoundingSphere();
  }
  bindSocket(eye,anchor,inv){
    const rig=eye.rig,src=this.pos.array;
    const radius=anchor.r,reach=Math.min(.63,radius*2.34);
    const [cx,cy]=anchor.point;
    const frames=rig.bones.map(b=>new V().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv));
    // Continuous cubic centerline, with a parallel-transported ring frame.
    const line=new T.CatmullRomCurve3(frames,false,'catmullrom',.5);
    const samples=[],rot=new Q(),v=new V(),p=new V(),n=new V();
    const max=64;
    for(let j=0;j<=max;j++){
      const u=j/max,t=u*u*(1.60-.60*u);
      const c=line.getPoint(t),dir=line.getTangent(t);
      const previous=j?samples[j-1]:{dir:axis,q:new Q()};
      const q=new Q().setFromUnitVectors(previous.dir,dir).multiply(previous.q);
      samples.push({c,q,dir});
    }
    const kx=(cx+1)*S/2,ky=(cy+1)*S/2,r=Math.ceil(reach*S/2);
    const tension=clamp(rig.length/(radius*6),0,1);
    for(let y=Math.max(1,Math.floor(ky-r));y<=Math.min(S-1,ky+r);y++)
      for(let x=Math.max(1,Math.floor(kx-r));x<=Math.min(S-1,kx+r);x++){
        const dx=(x-kx)*2/S,dy=(y-ky)*2/S,d=Math.hypot(dx,dy);
        if(d>=reach)continue;
        const f=1-d/reach,a=smooth(f/.64),j=Math.min(max-1,Math.floor(max*f));
        const index=this.grid[x+y*(S+1)]*3;
        v.fromArray(src,index);
        const u=max*f-j;
        p.lerpVectors(samples[j].c,samples[j+1].c,u);
        rot.slerpQuaternions(samples[j].q,samples[j+1].q,u);
        const mid=radius*(.68-.28*tension);
        const width=(mid+(reach-mid)*(1-f)**3+.30*radius*smooth((f-.53)/.39))*smooth((1-f)/.13);
        rot.slerp(identity,1-smooth((f-.17)/.48));
        n.set(dx,dy,0).normalize().applyQuaternion(rot).multiplyScalar(width);
        const w=rig.amount;
        this.strain.array[index/3]=Math.max(this.strain.array[index/3],smooth(f/.23)*w);
        // At the root the displacement and its first derivative both die
        // away. The tip terminates inside the white of the eye at all times.
        p.sub(frames[0]).addScaledVector(n,a);
        p.addScaledVector(n.copy(frames[0]).sub(v),a);
        v.addScaledVector(p,w).toArray(src,index);
      }
  }
}
