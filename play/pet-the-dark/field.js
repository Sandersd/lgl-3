// Positions use CSS pixels. The coarse tissue is integrated at 120 Hz by the host.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t));
export const rand32=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const wide=[
 [.47,.48,.106],[.106,.405,.081],[.72,.33,.067],[.974,.565,.100],[.304,.738,.066],[.81,.744,.07],[.615,.851,.048],[.09,.866,.119],
 [.291,.289,.052],[.533,.19,.037],[.597,.355,.032],[.688,.606,.049],[.885,.226,.046],[.231,.535,.041],[.13,.181,.035],[.399,.122,.026],[.664,.123,.028],[.022,.626,.038],[.992,.313,.031],[.386,.916,.032],[.785,.955,.106],[.55,.68,.035],
 [.248,.118,.020],[.803,.151,.014],[.47,.253,.019]
];
const narrow=[
 [.49,.429,.144],[.037,.268,.089],[.925,.6,.104],[.196,.637,.102],[.812,.271,.087],[.51,.797,.115],
 [.35,.19,.051],[.617,.59,.039],[.08,.451,.051],[.902,.838,.068],[.23,.843,.061],[.715,.695,.042],[.837,.435,.04],[.576,.278,.036],[.435,.573,.024],[.087,.746,.03],[.947,.162,.034],[.67,.132,.029]
];
export class Garden {
 constructor(w,h,reduced=false){
   this.reduced=reduced;this.time=0;this.pointer={x:0,y:0,on:false,down:false,speed:0};
   this.surprise=this.linger=this.heat=this.blanket=this.shock=0;this.dream=null;this.nextShock=0;
   this.layout(w,h);
 }
 layout(w,h){
   this.w=Math.max(w,1);this.h=Math.max(h,1);
   this.unit=Math.min(this.w,this.h);this.size=Math.min(this.w,this.h*1.47);
   let random=rand32(2192);
   this.spawn=(x,y,r,i)=>({x,y,r,i,rot:(random()-.5)*.55,key:random(),o:i%7===5?.1:.84+random()*.16,vo:0,dx:0,dy:0,tx:0,ty:0,pulse:0,
     sx:0,sy:0,bvx:0,bvy:0,rest:i%7===5?.01:i%4===2?.42+random()*.22:i===0?.96:.68+random()*.32,blink:2+random()*9,next:random()*6.2,shy:0,delay:0,smile:0});
   this.eyes=[];
   let layout=w/h<.97?narrow:wide;
   for(let [i,[u,v,r]] of layout.entries()){
     let scale=this.size*(w/h>2.05?1.12:w/h<.97?1.18:1);
     r*=scale*(i===0?.89:.79);
     if(this.eyes.some(b=>Math.hypot((b.x-u*w)*.87,b.y-v*h)<(b.r+r)*1.12))continue;
     this.eyes.push(this.spawn(u*w,v*h,r,i));
   }
   this.drop();this.dream=null;this.blanket=0;this.bloomX=this.bloomY=0;
   let g=clamp(this.unit/74,5,18);this.n=Math.min(220,Math.ceil(this.w/g));this.m=Math.min(168,Math.ceil(this.h/g));
   this.n=Math.max(5,this.n);this.m=Math.max(5,this.m);
   for(let key of ['px','py','z','v','tr','press'])this[key]=new Float32Array(this.n*this.m);
   this.data=new Uint8Array(this.n*this.m*4);this.radius=clamp(this.unit*.12,48,135);
 }
 drop(){this.pointer.on=this.pointer.down=false;this.pointer.speed=0;this.linger=0;this.heat=0;this.immobile=false}
 move(x,y,now,down=false){
   const p=this.pointer,R=this.radius;
   x=clamp(x,0,this.w);y=clamp(y,0,this.h);
   let dx=p.on?x-p.x:0,dy=p.on?y-p.y:0,d=Math.hypot(dx,dy);
   let sec=clamp((now-(p.stamp??now))*.001,1/180,.09),normal=d/this.unit;
   if(!p.on||d>R*6){dx=dy=0;d=normal=0;p.speed=0}
   const speed=normal/sec;
   if(d>.025)p.speed+=(clamp(speed,0,6)-p.speed)*(1-Math.exp(-sec*36));
   if(!p.on||Math.hypot(x-p.stillX,y-p.stillY)>R*.105){
     this.linger=0;this.immobile=false;p.stillX=x;p.stillY=y;
   }
   if(p.speed>1.47&&d>2)this.heat+=normal*clamp((p.speed-1.47)*1.6,0,1.4);
   if(this.heat>.38&&this.time>this.nextShock){
     this.shock=1;this.heat=0;this.nextShock=this.time+1.35;
     for(const e of this.eyes)e.delay=Math.hypot(x-e.x,y-e.y)/this.unit*.105;
   }
   p.x=x;p.y=y;p.on=true;p.down=down;p.stamp=now;
   if(d||down)this.comb(x,y,dx,dy,d,down);
 }
 comb(x,y,dx,dy,d,down){
   const {n,m,w,h,px,py,tr,press}=this,rad=this.radius*(down?1.28:1);
   let i0=Math.max(1,Math.floor((Math.min(x,x-dx)-rad)/w*n)),j0=Math.max(1,Math.floor((Math.min(y,y-dy)-rad)/h*m)),
   i1=Math.min(n-2,Math.ceil((Math.max(x,x-dx)+rad)/w*n)),j1=Math.min(m-2,Math.ceil((Math.max(y,y-dy)+rad)/h*m));
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     let k=i+j*n,s=(i+.5)*w/n-x,t=(j+.5)*h/m-y,
       q=d===0?0:clamp(-(s*dx+t*dy)/(d*d),0,1),ux=s+dx*q,uy=t+dy*q;
     let d2=(ux*ux+uy*uy)/(rad*rad);if(d2>=1)continue;
     let fall=(1-d2)**3, force=fall*(down?1:.61);
     if(d>0){
       const inv=1/d,f=1-Math.exp(-fall*d*12/rad);
       px[k]+=(dx*inv-px[k])*f;py[k]+=(dy*inv-py[k])*f;
       tr[k]=Math.min(1,tr[k]+force*d*4/rad);
     }
     press[k]=Math.max(press[k],force);
   }
 }
 step(dt){
   const t=this.time+=dt,p=this.pointer,{w,h,n,m,z,px,py,v,tr,press}=this;
   p.speed*=Math.exp(-dt*9);this.heat=Math.max(0,this.heat-dt*.98);
   const response=this.reduced?.33:1;
   if(p.on)this.linger+=dt;
   const grow=smooth((this.linger-1.15)/1.45);
   if(grow>0){this.bloomX=p.stillX;this.bloomY=p.stillY}
   this.blanket+=(grow-this.blanket)*(1-Math.exp(-dt*10));
   if(this.linger>2.15&&!this.immobile){
     this.immobile=true;
     let near=null,margin=Infinity;
     for(const e of this.eyes){
       let gap=Math.hypot(p.x-e.x,p.y-e.y)-e.r*1.11;
       if(gap<margin){margin=gap;near=e}
     }
     if(margin>this.size*.022){
       if(!this.dream||this.dream.life<.2||Math.hypot(p.x-this.dream.x,p.y-this.dream.y)>this.radius){
         const eye=this.spawn(p.x,p.y,Math.min(this.size*.067,margin*.8),77);
         eye.life=0;eye.o=.025;eye.rest=1;this.dream=eye;
       }
       this.dream.until=t+4.5;this.dream.peek=1;
     }else near.peek=1;
     this.onBloom?.();
   }
   if(this.dream){
      const a=this.dream;if(this.linger>1.4&&Math.hypot(a.x-p.x,a.y-p.y)<this.radius*.55)a.until=t+4.5;
      a.life=clamp(a.life+dt*(t<a.until?2.4:-1.55),0,1);if(!a.life)this.dream=null;
   }
   if(p.down)this.comb(p.x,p.y,0,0,0,true);
   let alt=Math.exp(-dt*12),uncomb=Math.exp(-dt*.235),fade=Math.exp(-dt*.42);
   for(let j=1;j<m-1;j++)for(let i=1;i<n-1;i++){
     const k=i+j*n;
     const lap=z[k-1]+z[k+1]+z[k-n]+z[k+n]-4*z[k];
     v[k]+=dt*(lap*2900-20*v[k]-430*(z[k]+press[k]));
     press[k]*=alt;px[k]*=uncomb;py[k]*=uncomb;tr[k]*=fade;
   }
   for(let k=n;k<n*(m-1);k++)z[k]+=v[k]*dt;
   if(this.shock===1)this.onShock?.();
   this.shock=Math.max(0,this.shock-dt*1.5);
   this.surprise+=(this.shock-this.surprise)*(1-Math.exp(-dt*14));
   for(let i=0;i<this.eyes.length+(this.dream?1:0);i++){
      const e=this.eyes[i]||this.dream;
      const x=p.x-e.x,y=p.y-e.y,d=Math.hypot(x,y),R=e.r;
      const contact=p.on?smooth((R*1.4+this.radius*.68-d)/(R*.8+this.radius*.38)):0;
      const attention=p.on?smooth(1-d/(this.unit*.7+R*2)):0;
      if(contact>.08&&p.speed<1.98&&e!==this.dream)e.shy=Math.max(e.shy,contact);
      e.shy=Math.max(0,e.shy-dt*.83);
      if(this.shock>0&&this.shock<1-e.delay*1.45&&this.shock>.57){e.pulse=1;e.shy=0}
      e.pulse=Math.max(0,e.pulse-dt*.88);e.peek=Math.max(0,(e.peek||0)-dt*.46);
      // A little lag at the back. Every individual has its own resting tension.
      const pace=.5+.5*Math.cos(t*.88+e.next);
      if(t>e.blink+.23)e.blink=t+3.8+4.5*Math.abs(Math.sin(e.next+e.blink));
      const blink=this.reduced?0:smooth(1-Math.abs(t-e.blink)/.135);
      let rest=e.rest+(1-e.rest)*attention*.80;
      let closure=e===this.dream?0:e.shy;
      let target=rest*(1-.09*pace*response)*(1-blink)*(1-closure);
      target+=(1-target)*smooth(e.peek*2);
      target+=(1.23-target)*smooth(e.pulse*1.55);
      if(e.reaction)target=e.reaction.respond(e,t,target);
      if(e===this.dream)target*=smooth(e.life);
      let k=e.pulse>.74?36:target<e.o?28:14;
      if(e.reaction&&t-e.reaction.at<(e.reaction.chorus?.62:.27))k=42;
      e.vo+=dt*((target-e.o)*k*k-1.75*k*e.vo);e.o=clamp(e.o+e.vo*dt,0,1.28);
      const gaze=attention/(d+R*.56),s=(1-attention)*.115*response;
      e.tx+=(x*gaze+s*Math.sin(t*.89+e.next)-e.tx)*(1-Math.exp(-dt*13));
      e.ty+=(y*gaze+s*Math.cos(t*.74+e.next)-e.ty)*(1-Math.exp(-dt*13));
      if(e.look){
         const f=e.look*(1-Math.exp(-dt*65));
         e.tx+=(e.gx-e.tx)*f;e.ty+=(e.gy-e.ty)*f;
      }
      const atten=contact*.085*response;
      e.bvx+=dt*((clamp(-x,-R,R)*atten-e.sx)*180-e.bvx*21);
      e.bvy+=dt*((clamp(-y,-R,R)*atten+R*.022*Math.sin(t+e.next)*response-e.sy)*150-e.bvy*16);
      e.sx+=e.bvx*dt;e.sy+=e.bvy*dt;
   }
 }
 encode(){
   const a=this.data;
   for(let i=0,q=0;i<this.z.length;i++){
      a[q++]=128+this.px[i]*126;a[q++]=128+this.py[i]*126;
      a[q++]=clamp(128+this.z[i]*94,0,255);a[q++]=this.tr[i]*255;
   }return a;
 }
}
