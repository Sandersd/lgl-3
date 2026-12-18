// A shallow cohesive particle sheet, with ballistic beads above it.
// Each particle has a blend between a flat lobe (0) and a round drop (1).
import {clamp,ease} from './motion.js';
const {sin,cos,PI,max,min,sqrt,hypot,random}=Math;
export function radius(p){return p.r*(.61+.39*p.scale)}
export function height(p){return p.lift+.94*radius(p)*p.round+.13*(1-p.round)}
export class Fluid{
  constructor(ping,snap=()=>{}){
    this.snap=snap;
    this.ping=ping;
    this.drops=[];
    this.time=0;
    this.poolTimer=0;
  }
  add(x,z,r,round=1,lift=0,vx=0,vz=0,vy=0){
    if(this.drops.length>=56){
      const expendable=p=>p!==this.drag?.part&&p!==this.thread?.root&&p!==this.thread?.tip;
      const candidate=this.drops.findIndex(p=>expendable(p)&&p.r<.35);
      this.drops.splice(candidate<0?this.drops.findIndex(expendable):candidate,1);
    }
    const d={x,z,r,round,lift,vx,vz,vy,scale:1,cool:0,target:round,seed:random()*2*PI};
    this.drops.push(d);
    return d;
  }
  reset(tall){
    this.drops.length=0;
    this.drag=this.thread=null;this.tension=0;
    this.burstTime=this.gatherTime=this.poolTimer=0;
    this.fresh=true;
    this.tall=tall;
    if(!tall){
      // A loose continuous S surrounded by separate beads.
      for(let [x,z,r] of [
        [-1.78,1.73,.77],[-1.08,1.56,.92],[-1.,2.2,.75],[-.32,2.12,.67],
        [.41,1.89,.59],[1.06,1.96,.66],[1.68,2.51,.81],[2.25,2.26,.75],
        [2.05,1.49,.67],[1.29,1.04,.78],[1.27,.34,.71],[1.79,-.18,.73],
        [2.46,-.46,.62],[3.17,-.36,.51],[3.43,-.14,.37]
      ])this.add(x,z,r,0);
      for(let [x,z,r] of [[-3.97,2.98,.46],[-3.17,2.35,.159],[4.32,2.63,.571],[3.8,3.31,.125],
        [4.55,-1.23,.33],[2.09,-2.07,.377],[.49,-.54,.283],[-.16,-1.73,.112],[3.23,-2.86,.128]])
          this.add(x,z,r);
    }else{
      for(let [x,z,r] of [
        [-1.8,.44,.59],[-1.25,.08,.76],[-.54,.55,.62],[-.06,1.26,.71],
        [.63,1.38,.76],[1.34,.97,.67],[1.85,.61,.51],[1.23,2.1,.64],
        [.97,2.93,.66],[.23,3.29,.66],[-.6,3.38,.54],[-1.22,3.09,.45]
      ])this.add(x,z,r,0);
      for(let [x,z,r] of [[-2.1,3.14,.4],[-1.56,4.4,.165],[2.15,3.72,.46],
        [1.94,-1.46,.4],[1.4,-2.1,.13],[.81,-.52,.22],[.12,4.86,.16]])this.add(x,z,r);
    }
  }
  splash(x,z){
    this.cancel();
    this.gatherTime=0; this.burstTime=1.35;this.fresh=false;
    let n=0;
    for(const p of this.drops){
      let dx=p.x-x,dz=p.z-z,d=hypot(dx,dz);
      if(d>4.7&&p.target)continue;
      const a=Math.atan2(dz,dx)+(random()-.5)*.85;
      let v=(3.6+random()*5.6)/(1+d*.32);
      p.vx=cos(a)*v;p.vz=sin(a)*v;p.vy=(1.3+random()*4.4)/(1+.23*d);
      p.target=1;p.scale=min(p.scale,.31);n++;
    }
    for(let i=0;i<min(10,n+3);i++){
      const a=i*2.4,v=3+random()*5;
      this.add(x,z,.09+random()*.09,1,.13,v*cos(a),v*sin(a),2.2+random()*3.4);
    }
    this.ping(1,x,z);
  }
  collect(){
    this.cancel();
    this.fresh=false;this.burstTime=0;this.gatherTime=1.18;
    this.poolTimer=0;
    this.ping(.76,0,1.2);
  }
  choose(x,v,view,pad=.14){
    let result=null,best=Infinity;
    for(const p of this.drops){
      const r=radius(p),h=height(p);
      const center=view.screen(p.x,p.z,h);
      const dx=x-center.x,dy=v-center.v;
      const rx=r*view.zoom,ry=rx*(view.s+(1-view.s)*p.round);
      if(hypot(dx/(rx+pad),dy/(ry+pad))>1)continue;
      // Prefer a visible center, with a bias toward the frontmost moving bead.
      const depth=view.c*(p.z*view.a+p.x*view.b)+view.s*h;
      const score=hypot(dx,dy*1.23)-.12*depth-.08*p.round;
      if(score<best){result=p;best=score}
    }
    return result;
  }
  cancel(){
    this.drag=this.thread=null;this.tension=0;
  }
  grab(p,x,z){
    const previous=this.thread,added=!p;
    this.cancel();
    this.gatherTime=0;this.fresh=false;
    if(!p){
      p=this.add(x,z,.29+random()*.075,1,.13);
      this.ping(.36,x,z);
    }else if(previous?.tip===p){
      this.thread=previous;
      previous.returning=false;
    }else if(!p.target&&p.round<.35){
      let root=null,best=Infinity;
      for(const q of this.drops){
        if(q===p||q.target||q.round>.36)continue;
        const len=hypot(p.x-q.x,p.z-q.z);
        if(len<1.2*(p.r+q.r)&&len<best){best=len;root=q}
      }
      if(root)this.thread={root,tip:p,returning:false,lagX:0,lagZ:0};
    }
    this.drag={part:p,x,z,offX:p.x-x,offZ:p.z-z,h:added?0:height(p),magnet:false};
    p.vy=0;
  }
  attract(){
    if(!this.drag)return;
    this.drag.magnet=true;this.burstTime=0;
    this.thread=null;this.tension=0;
    this.drag.part.target=0;
  }
  breakThread(strength){
    if(!this.thread)return;
    const {tip:p,root:q}=this.thread;
    this.thread=null;this.tension=0;
    const dx=p.x-q.x,dz=p.z-q.z,len=max(.01,hypot(dx,dz));
    const x=(p.x+q.x)*.5,z=(p.z+q.z)*.5;
    q.vx-=dx*1.65/len;q.vz-=dz*1.65/len;
    p.target=1;p.scale=min(.52,p.scale);p.cool=.32;
    const n=2+Math.floor(strength*2);
    for(let j=0;j<n;j++){
      const a=(j/(n-1)-.5)*.56,v=(random()-.5)*2.3;
      const bead=this.add(x+dx*a,z+dz*a,.085+random()*.063,1,.15,
        (dx*a*6+dz*v)/len,(dz*a*6-dx*v)/len,1.3+2.1*random());
      bead.cool=.2;
    }
    this.snap(strength,x,z);
  }
  filament(){
    if(!this.thread)return [];
    const {root:a,tip:b,lagX,lagZ}=this.thread;
    const dx=b.x-a.x,dz=b.z-a.z,len=hypot(dx,dz);
    if(len<(a.r+b.r)*.74)return [];
    const count=Math.ceil(len/.064),out=[];
    for(let i=1;i<count;i++){
      const u=i/count,m=4*u*(1-u);
      const r=.078+.28*(1-m)+.107*(1-this.tension);
      out.push({x:a.x+u*dx+lagX*m,z:a.z+u*dz+lagZ*m,
        y:.107+m*(.08+.18*this.tension)+b.lift*u,r:min(r,.3)});
    }
    return out;
  }
  release(vx=0,vz=0){
    const d=this.drag;
    if(!d)return;
    const p=d.part,speed=hypot(vx,vz);
    if(d.magnet){
      // A moving magnetic field imparts its momentum to the whole cluster.
      for(const q of this.drops){
        const gain=.46*Math.exp(-.48*hypot(q.x-p.x,q.z-p.z));
        q.vx+=gain*vx;q.vz+=gain*vz;
      }
    }else{
      if(this.thread){
        if(speed>4.6)this.breakThread(min(1,speed/12));
        else this.thread.returning=true;
      }
      // Let go at the simulated position, preserving some spring momentum.
      const gain=min(.63,10/max(.01,speed));
      p.vx=clamp(.16*p.vx+vx*gain,-12,12);
      p.vz=clamp(.16*p.vz+vz*gain,-12,12);
      if(speed>1.6&&!this.thread){
        p.vy=min(4,.18*speed);p.target=1;p.cool=.23;
        p.scale=min(.65,p.scale);this.ping(.55,p.x,p.z);
      }
    }
    this.drag=null;
  }
  stretch(dt){
    if(!this.thread)return;
    const t=this.thread,p=t.tip,q=t.root;
    const dx=p.x-q.x,dz=p.z-q.z,len=max(.01,hypot(dx,dz)),span=p.r+q.r;
    const tension=clamp((len-span*.78)/1.78,0,1);
    this.tension=tension;
    const lag=ease(12,dt);
    t.lagX+=lag*(clamp(-p.vx*.045,-.36,.36)-t.lagX);
    t.lagZ+=lag*(clamp(-p.vz*.045,-.36,.36)-t.lagZ);
    if(t.returning){
      const k=dt*min(100,100*max(0,1-span*.5/len));
      p.vx-=dx*k+dt*10*p.vx;p.vz-=dz*k+dt*10*p.vz;
      if(len<span*.79){this.thread=null;this.tension=0;this.ping(.38,p.x,p.z)}
    }else if(tension>=1){
      this.breakThread(.43+.57*min(1,hypot(p.vx,p.vz)/10));
    }else{
      q.vx+=dx*dt*tension*2.2;q.vz+=dz*dt*tension*2.2;
    }
  }
  update(dt,spot,flow){
    if(!dt)return;
    const steps=Math.ceil(dt*100);
    for(let s=0;s<steps;s++)this.step(dt/steps,spot,flow);
  }
  step(dt,spot,flow){
    this.time+=dt;
    this.burstTime=max(0,this.burstTime-dt);
    this.gatherTime=max(0,this.gatherTime-dt);
    this.poolTimer-=dt;
    this.stretch(dt);
    const parts=this.drops,grab=this.drag?.part;
    let closest=100;
    for(let i=0;i<parts.length;i++){
      const p=parts[i];
      p.cool=max(0,p.cool-dt);
      if(p.lift<.06){
        const d=hypot(p.x-spot.x,p.z-spot.z);
        closest=min(closest,d-p.r*.68);
        if(p!==grab&&!p.cool&&flow>.5&&d<.52&&this.gatherTime<=0&&!this.burstTime){
          p.target=0;
          p.r=min(.9,p.r+dt*max(0,.61-p.r)*1.5);
        }
      }
      for(let j=i+1;j<parts.length;j++){
        const q=parts[j],dx=p.x-q.x,dz=p.z-q.z;
        let span=p.r*(1-p.round*.39*(1-p.scale))+q.r*(1-q.round*.39*(1-q.scale));
        if(Math.abs(dx)>span+.32||Math.abs(dz)>span+.32||Math.abs(p.lift-q.lift)>.21)continue;
        let d=max(.001,sqrt(dx*dx+dz*dz));
        let bind=(p.target===0&&q.target===0);
        if(!bind&&p!==grab&&q!==grab&&!p.cool&&!q.cool&&!this.gatherTime&&!this.burstTime&&d<span*.86&&max(p.lift,q.lift)<.03){
          // Positive only when the separation is shrinking.
          const contact=((q.vx-p.vx)*dx+(q.vz-p.vz)*dz)/d;
          if(contact>1.35)this.ping(contact*.1,p.x,p.z);
          if(d<.71*span||!p.target||!q.target||contact>.7){
            p.target=q.target=0;
            bind=true;
          }
        }
        if(p===grab||q===grab)continue;
        // Compress overlapping fluid, and pull on the perimeter of the sheet.
        let f=0;
        if(bind&&!this.fresh){
          f=clamp((span*.67-d)*12,-1.32,10)*clamp((span+.14-d)*3,0,1);
          if(!this.gatherTime)f*=min(1,Math.abs(p.vx)+Math.abs(p.vz)+Math.abs(q.vx)+Math.abs(q.vz));
          if(d<span*.53)f+=(span*.53-d)*29;
        }else if(d<span*.98&&p.round>.45&&q.round>.45){
          f=(span*.98-d)*(this.burstTime?49:16);
        }
        const fx=f*dt*dx/d,fz=f*dt*dz/d;
        p.vx+=fx;p.vz+=fz;q.vx-=fx;q.vz-=fz;
      }
    }
    // Feeding the pool deposits a continuous trail. Cap the feed at rest.
    if(!this.drag?.magnet&&flow>.45&&this.poolTimer<0&&closest>.168&&this.gatherTime<=0&&!this.burstTime){
      this.poolTimer=.058;this.fresh=false;
      const p=this.add(spot.x,spot.z,.34,0);p.grow=true;
    }
    for(let p of parts){
      if(p.grow){
        p.r+=dt*.64;
        if(p.r>.53)p.grow=false;
      }
      p.round+=(p.target-p.round)*(1-Math.exp(-12*dt));
      if(Math.abs(p.target-p.round)<.003)p.round=p.target;
      if(p===grab){p.vy=0;p.lift*=Math.exp(-10*dt)}
      else {p.vy-=18*dt;p.lift+=p.vy*dt}
      if(p.lift<=0){
        if(p.vy<-1.45)this.ping(min(1,-p.vy*.1),p.x,p.z);
        p.lift=0;
        p.vy=p.vy<-1.35?-p.vy*.35:0;
      }
      if(grab===p){
        const d=this.drag;
        const dh=(height(p)-d.h)*(this.rise||0);
        const dx=d.x+d.offX-p.x+dh*(this.yawSin||0);
        const dz=d.z+d.offZ-p.z+dh*(this.yawCos||1);
        const w=34;
        p.vx=clamp(p.vx+dt*(dx*w*w-1.54*w*p.vx),-32,32);
        p.vz=clamp(p.vz+dt*(dz*w*w-1.54*w*p.vz),-32,32);
      }else if(this.drag?.magnet){
        const dx=p.x-grab.x,dz=p.z-grab.z,d=hypot(dx,dz);
        const k=dt*min(1,2.75/max(d,.01));
        p.vx+=(-dx*24+dz*10)*k-p.vx*dt*6.1;
        p.vz+=(-dz*24-dx*10)*k-p.vz*dt*6.1;
        if(d<1.45)p.target=0;
      }else if(this.gatherTime>0){
        const dx=p.x-.3,dz=p.z-1.35;
        p.vx+=(-dx*33-dz*13-p.vx*7.3)*dt;
        p.vz+=(-dz*33+dx*13-p.vz*7.3)*dt;
        p.lift*=.96;
        if(this.gatherTime<.68)p.target=0;
      }else if(this.thread&&!this.thread.returning&&p!==this.thread.root){
        let dx=grab.x-p.x,dz=grab.z-p.z,dd=dx*dx+dz*dz;
        if(dd<2.65){
          const pull=Math.exp(-dd*.95)*dt;
          p.vx+=(5*dx+(grab.vx-p.vx)*1.4)*pull;
          p.vz+=(5*dz+(grab.vz-p.vz)*1.4)*pull;
        }
      }
      if(!this.fresh&&p.target===0&&p!==grab){
        p.vx+=.053*sin(this.time*1.47+p.seed)*dt;
        p.vz+=.061*cos(this.time*1.57+p.seed)*dt;
      }
      p.x+=p.vx*dt;p.z+=p.vz*dt;
      const friction=Math.exp(-dt*(p.lift>.01?.65:((p.target ? 0 : 3.8)+2.25)));
      p.vx*=friction;p.vz*=friction;
      let r=p.r*(.63+.37*p.scale);
      if(this.constrain)this.constrain(p,r,dt);
      const bx=this.bx-r,bz=this.bz-r;
      if(Math.abs(p.x)>bx){p.x=Math.sign(p.x)*bx;p.vx*=-.68}
      if(Math.abs(p.z)>bz){p.z=Math.sign(p.z)*bz;p.vz*=-.68}
    }
  }
}
