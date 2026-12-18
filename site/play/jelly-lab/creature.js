import * as T from './lib/three.module.min.js';
import {clamp,Spring,ease} from './motion.js';
import {WiggleRig} from './armature.js';
const Vec=T.Vector3;
const smoothEye=u=>clamp(u*1.35,0,1);
const sphere=new T.SphereGeometry(1,48,28);
const mini=new T.SphereGeometry(1,18,12);
export class Eye{
  constructor(scene,studio,i){
    this.index=i;
    this.uniform=studio.u['eye'+i].value;
    this.ball=new T.Mesh(sphere,studio.pupil());
    this.ball.userData.eye=this;
    this.ball.renderOrder=1;
    this.rig=new WiggleRig();
    scene.add(this.ball);
    this.springs=[new Spring(),new Spring(),new Spring()];
    this.socket=new Vec();this.goal=new Vec();
    this.gaze=new Vec(0,.3,1);
    this.size=new Spring();this.wink=0;this.held=null;
    this.hide();
  }
  hide(){
    this.ball.visible=false;this.rig.reset=true;this.rig.amount=0;this.uniform.w=0;
    this.held=null;this.size.reset(0);
  }
  kick(v){
    for(let j=0;j<3;j++)this.springs[j].v=clamp(this.springs[j].v*.25+v.getComponent(j),-11,11);
  }
  pose(dt,socket,radius,face,look,blink,pressure,stiffness,instant){
    const ball=this.ball,p=ball.position;
    this.socket.copy(socket);
    const rest=socket.clone().addScaledVector(face,radius*.42);
    const v=this.held;
    this.goal.copy(v?v.target:rest);
    if(v){
      const dist=this.goal.clone().sub(rest).dot(face);
      if(dist<0)this.goal.addScaledVector(face,-dist*.88);
      this.goal.y=Math.max(this.goal.y,radius*.8);
    }
    if(!ball.visible||instant){
      for(let k=0;k<3;k++)this.springs[k].reset(rest.getComponent(k));
      this.size.reset(instant?radius:.015);
      this.rig.reset=true;
    }
    ball.visible=true;
    for(let k=0;k<3;k++){
      const w=clamp(14+Math.sqrt(stiffness)*1.12,14,29);
      p.setComponent(k,this.springs[k].step(this.goal.getComponent(k),dt,v?45:w,v ? .83 : .44));
    }
    // Keep the eye tangent to its socket on impact, without fixing its sideways motion.
    const gap=p.clone().sub(socket).dot(face);
    if(gap<radius*.08){
      p.addScaledVector(face,radius*.08-gap);
      for(let k=0;k<3;k++)this.springs[k].x=p.getComponent(k);
    }
    p.y=Math.max(radius*.74,p.y);
    const stretch=p.distanceTo(rest);
    const r=this.size.step(radius,dt,18,.8);
    this.wink=Math.max(0,this.wink-dt);
    const lid=Math.max(this.wink>0?Math.sin(this.wink/.21*Math.PI):0,blink);
    const sy=1-.925*clamp(lid,0,1)*(1-smoothEye(stretch/radius));
    ball.scale.set(r*(1+.11*pressure),r*sy*(1-.28*pressure),r);
    this.uniform.set(p.x,p.y,p.z,r*1.62);
    const gaze=v?look.clone().lerp(new Vec(0,.35,1),.64):look;
    this.gaze.lerp(gaze,ease(14+this.index*3,dt)).normalize();
    ball.material.uniforms.gaze.value.copy(this.gaze);
    ball.material.uniforms.pupil.value=.574+pressure*.04-.17*clamp(stretch,0,1);
    this.rig.solve(dt,socket,p,face,Math.max(.01,radius),stiffness,instant);
    ball.updateMatrixWorld();
  }
}

// Release a litter of tiny jellies. Their impact speed drives squash and sound.
// Each follows a ballistic arc, bounces, then hops back into the parent.
export class Litter{
  constructor(scene,studio,land){
    this.items=[];this.land=land;
    const white=new T.MeshBasicMaterial({color:0xfff9ee}),ink=new T.MeshBasicMaterial({color:0x170d13});
    const shadow=new T.MeshBasicMaterial({color:0x5b2421,transparent:true,opacity:.2,depthWrite:false});
    const pad=new T.CircleGeometry(1,20);
    for(let i=0;i<14;i++){
      const group=new T.Group();
      const blob=new T.Mesh(mini,studio.tendon);group.add(blob);
      for(let side of [-1,1]){
        const eye=new T.Mesh(mini,white),dot=new T.Mesh(mini,ink);
        eye.position.set(.33*side,.24,.89);eye.scale.setScalar(.283);
        dot.position.set(.33*side,.296,1.13);dot.scale.setScalar(.144);
        group.add(eye,dot);
      }
      const spot=new T.Mesh(pad,shadow.clone());spot.rotation.x=-Math.PI/2;
      scene.add(group,spot);group.visible=spot.visible=false;
      const item={group,spot,vel:new Vec(),squeeze:new Spring(),age:0,held:null};
      for(const mesh of group.children)mesh.userData.mini=item;
      this.items.push(item);
    }
  }
  clear(){
    for(const m of this.items){m.group.visible=m.spot.visible=false;m.held=null}
  }
  hold(m,h){
    m.held=h;m.age=0;m.life=2.5;m.leap=null;
    m.vel.set(0,0,0);m.squeeze.reset(.35,-1);
  }
  drop(m,velocity){
    m.held=null;m.vel.copy(velocity).multiplyScalar(.7).clampLength(0,7.5);
    m.vel.y=Math.max(m.vel.y,.15);m.squeeze.reset(-.23,1);
  }
  scatter(from,dir,strength,room){
    const n=2+Math.floor(4*strength);
    for(let i=0;i<n;i++){
      const m=this.items.find(m=>!m.group.visible);if(!m)return;
      m.age=0;m.life=2.05+Math.random()*1.35;
      m.r=.086+.093*Math.random();m.group.visible=m.spot.visible=true;
      m.group.position.copy(from);m.group.position.z=Math.max(.5,from.z);
      m.group.position.y=Math.max(.51,from.y);
      m.vel.set((i%2?1:-1)*(1.14+Math.random()*1.97)+dir.x*.09,1.6+Math.random()*2.67,Math.random()*1.5+.2);
      m.squeeze.reset();m.room=room;
    }
  }
  animate(dt,room,front){
    for(const m of this.items){
      if(!m.group.visible)continue;
      if(!m.held)m.age+=dt;
      const p=m.group.position,vel=m.vel,left=m.life-m.age,r=m.r;
      if(left<=0){m.group.visible=m.spot.visible=false;continue}
      if(m.held){
        p.lerp(m.held.target,ease(33,dt));
        p.x=clamp(p.x,-room+r,room-r);p.y=Math.max(p.y,r);
      }else if(left<.44){
        if(!m.leap)m.leap=p.clone();
        const t=1-left/.44;
        p.copy(m.leap).lerp(new Vec(0,.68,0),t*t);p.y+=Math.sin(t*Math.PI)*.83;
      }else{
        m.leap=null;
        vel.y-=14*dt;p.addScaledVector(vel,dt);
        if(p.y<r){
          p.y=r;
          if(vel.y<-1.35){this.land(-vel.y*.045,p.x);m.squeeze.reset(.46,-1)}
          vel.y=vel.y<-.73?-vel.y*.52:0;
          vel.x*=.87;vel.z*=.87;
        }
        const maxX=Math.max(.78,room-r);
        if(Math.abs(p.x)>maxX){p.x=clamp(p.x,-maxX,maxX);vel.x*=-.57}
        if(p.z>front){p.z=front;vel.z*=-.42}
        if(p.y>2.77){p.y=2.77;vel.y=-Math.abs(vel.y)*.38}
      }
      const k=m.squeeze.step(0,dt,25,.41);
      m.group.rotation.set(-.27,Math.sin(m.age*3)*.38,vel.x*-.15);
      m.group.scale.set(r*(1+.58*k),r*(1-k),r);
      m.spot.position.set(p.x,.003,p.z);m.spot.scale.setScalar(r*(1.33+p.y*.4));m.spot.material.opacity=.32/(1+p.y*5);
    }
  }
}
