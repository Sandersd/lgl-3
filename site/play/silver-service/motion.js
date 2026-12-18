// Keep temporal behavior independent of the incoming pointer and display rates.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const ease=(rate,dt)=>1-Math.exp(-rate*dt);
export class Spring {
  constructor(x=0){this.reset(x)}
  reset(x=0,v=0){this.x=x;this.v=v}
  step(goal,dt,omega=18,damping=.76){
    // Closed-form underdamped oscillator, safe even across a missed frame.
    const a=omega*clamp(damping,0,1),w=Math.sqrt(omega*omega-a*a);
    const x=this.x-goal,v=this.v,c=Math.cos(w*dt),s=w<1e-6?dt:Math.sin(w*dt)/w,k=Math.exp(-a*dt);
    this.x=goal+k*(x*c+(v+a*x)*s);
    this.v=k*(v*c-(a*v+omega*omega*x)*s);
    return this.x;
  }
}
export class Stroke{
  constructor(x,y,t){this.history=[];this.add(x,y,t)}
  add(x,y,t){
    const s=this.history;
    if(s.length&&t<=s.at(-1).t)s.pop();
    s.push({x,y,t});
    while(s.length>2&&s[1].t<t-76)s.shift();
  }
  velocity(now){
    const h=this.history,end=h.at(-1);
    if(h.length<2||now-end.t>100)return {x:0,y:0};
    const hold=clamp(1-(now-end.t-18)/82,0,1);
    let sx=0,sy=0,weight=0;
    for(let i=h.length-1;i>=1;i--){
      const a=h[i-1],b=h[i],dt=b.t-a.t;
      if(dt<=0)continue;
      const w=Math.min(48,dt)*Math.exp((b.t-end.t)/32);
      const gain=w*1000/Math.max(3,dt);
      sx+=(b.x-a.x)*gain;sy+=(b.y-a.y)*gain;weight+=w;
    }
    const k=hold/Math.max(.001,weight,Math.hypot(sx,sy)/24);
    return {x:sx*k,y:sy*k};
  }
}
// Orthographic orbit around the composition. Inverse projection on a plane at y.
export class View{
  constructor(){this.set(.465,0,1)}
  set(s,yaw,zoom){
    this.s=s;this.c=Math.sqrt(1-s*s);
    this.a=Math.cos(yaw);this.b=Math.sin(yaw);this.zoom=zoom;
  }
  table(x,v,y=0){
    const dep=(v/this.zoom+this.c*y)/this.s;
    return {x:this.a*x/this.zoom+this.b*dep,z:this.a*dep-this.b*x/this.zoom};
  }
  screen(x,z,y=0){
    return {x:(this.a*x-this.b*z)*this.zoom,v:(this.s*(this.b*x+this.a*z)-this.c*y)*this.zoom};
  }
}
