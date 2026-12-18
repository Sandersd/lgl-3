import {T,sky,seed,material,add,offAxis,Batch,batchVS,u} from './common.js';

const night=`
uniform vec2 moon;
void main(){
 vec2 pos=tex*vec2(4.84,5.96);
 float y=clamp((pos.y-1.24)/4.7,0.,1.);
 vec3 col=mix(vec3(.079,.09,.25),vec3(.016,.044,.135),smoothstep(.32,.96,y));
 col=mix(col,vec3(.18,.34,.59),1.-smoothstep(.06,.57,y));
 col=mix(col,vec3(.99,.48,.48),(1.-smoothstep(.0,.33,y))*.78);
 float haze=fbm(pos*vec2(1.8,7.)-vec2(t*.024,0.));
 col+=vec3(.28,.14,.19)*smoothstep(.4,.78,haze)*(1.-smoothstep(.0,.85,y));
 vec2 cp=pos*29.;vec2 pid=floor(cp);
 vec2 a=fract(cp)-vec2(.1+hash(pid+6.)*.8,.1+hash(pid)*.8);
 float h=hash(pid+18.);
 float star=(1.-smoothstep(.008,.06+.085*pow(h,16.),length(a)))*step(.84,h);
 col+=star*(.55+.27*sin(h*671.+t*(1.+h*2.)))*vec3(.9,.92,1.);
 vec2 q=pos-moon;
 float d=length(q);
 float outer=1.-smoothstep(.249,.258,d);
 float inner=smoothstep(.223,.231,length(q-vec2(-.092,.053)));
 col+=vec3(.20,.36,.43)*exp(-d*4.);
 col=mix(col,vec3(1.,.98,.80),outer*inner);
 gl_FragColor=vec4(col+.034*grain(),1.);
}`;
const facade=`
varying vec3 D;
void main(){
 float k=floor(D.z+.5);
 vec2 grid=(k==0. && wp.z> -17.5)?tex*vec2(2.,1.65):tex;
 vec2 cell=floor(grid);
 vec2 uvv=fract(grid);
 float rnd=hash(cell+vec2(D.x,3.));
 float v=hash(vec2(cell.x,D.x)),h=hash(vec2(D.x,cell.y));
 float a=abs(N.x);
 vec3 wall=mix(vec3(.024,.044,.11),vec3(.13,.195,.32),fract(D.x)*.60+a*.37+.13*h);
 vec3 blue=vec3(.34,.707,1.);
 vec3 gold=vec3(1.,.70,.34);
 vec3 windowColor=mix(blue,gold,smoothstep(.32,.72,hash(cell+D.x+7.)+fract(D.x)*.16));
 float mask=smoothstep(.07,.21,uvv.x)*(1.-smoothstep(.74,.9,uvv.x))*(1.-smoothstep(.64,.82,uvv.y))*smoothstep(.04,.13,uvv.y);
 float light=step(.546,rnd*.74+h*.16+v*.18);
 if(k==1.){
  wall=vec3(.058,.095,.19)+.07*a;
  wall+=vec3(.12,.077,.05)*smoothstep(.91,.96,uvv.x);
  windowColor=mix(vec3(1.,.63,.27),vec3(.78,.88,1.),v*.91);
  light=step(.37,rnd*.56+h*.19+v*.25);
 }
 vec3 col=wall+mask*light*windowColor*(.25+.77*rnd)*(.88+.12*sin(t*1.22+72.*rnd));
 col+=vec3(.08,.07,.04)*step(.89,h)*step(.33,rnd);
 if(k==2.) col=vec3(.99,.65,.27)*(.83+.38*uvv.x)+vec3(.07,.10,.14)*step(.3,uvv.x);
 if(k==3.) col=vec3(.65,.87,1.)*mix(.6,1.,step(.2,uvv.x));
 if(k==4.) col=vec3(1.,.98,.78);
 if(k==5.) col=vec3(1.,.20,.1)*(.68+.3*sin(3.*t));
 if(k==6.) col=vec3(.024,.038,.086);
 if(k==7.) col=vec3(.96,.59,.27)*step(.64,fract(tex.x));
 col+=vec3(.052,.086,.11)*mask*(1.-light)*(.18+v);
 col*=.92+.08*sin(wp.y*.9);
 float mist=smoothstep(15.,86.,-wp.z);
 col=mix(col,vec3(.27,.35,.61)+vec3(.21,.1,.04)*exp(-wp.y*.34),mist*.85);
 col+=vec3(.24,.11,.09)*exp(-max(wp.y,0.)*.55)*(.4+.7*mist);
 gl_FragColor=vec4(col+grain()*.025,1.);
}`;
function buildings(scene){
 const b=new Batch(), rnd=seed(97);
 function box(x,y,z,w,h,d,kind=0,stepX=.19,stepY=.225){
  const info=[rnd()*97,h,kind],a=x-w/2,r=x+w/2,l=z-d/2,f=z+d/2,j=y+h;
  const nx=Math.max(1,Math.round(w/stepX)),ny=Math.max(1,Math.round(h/stepY)),nz=Math.max(1,Math.round(d/stepX));
  b.quad([a,y,f],[r,y,f],[r,j,f],[a,j,f],info,nx,ny);
  b.quad([r,y,f],[r,y,l],[r,j,l],[r,j,f],info,nz,ny);
  b.quad([a,y,l],[a,y,f],[a,j,f],[a,j,l],info,nz,ny);
  b.quad([a,j,f],[r,j,f],[r,j,l],[a,j,l],[info[0],1,6])
 }
 for(const [z,span] of [[-72,83],[-53,60],[-38,50],[-29,40],[-17,35],[-11,27],[-7,18]]){
  let x=-span;
  while(x<span){
   const w=.42+rnd()*(.57-z*.029),d=.55+rnd()*1.3;
   const peak=rnd()**2;
   const h=(.32+.047*(-z))*(1.3+peak*2.35+rnd()*.7);
   const zz=z+rnd()*1.25;
   if((z===-17||z===-11)&&Math.abs(x)<1.6){x+=w;continue}
   box(x,-.15,zz,w,h,d);
   if(rnd()<.57)box(x,h-.15,zz,w*.64,.14+rnd()*.34,d*.64);
   if(rnd()<.41)box(x-.095,h-.15,zz,.035,rnd()*.66+.23,.035,6);
   if(rnd()<.24)box(x+w*.47,h-.5,zz+d*.5,.043,.4,.044,2);
   x+=w+.04+rnd()*.3;
  }
 }
 // Stepped limestone tower and beacon
 let y=0;
 for(const [w,h,k] of [[3.55,3,1],[2.83,2.7,1],[2.24,1.23,1],[1.82,2.81,1],[1.69,.13,2],[1.43,.62,1],[1.32,.14,2],[1.14,.62,2],[.92,.14,6],[.75,.47,3],[.58,.17,2],[.29,.54,3],[.2,.34,2],[.072,1.09,4],[.1,.13,5]]){
   box(0,y,-19,w,h,w*.84,k,.155,.192);
   if(k===1)for(let i of [-1,1])box(w*.437*i,y,-19+w*.423,.044,h,.041,2);
   y+=h;
 }
 // One World Trade Center at the western edge
 box(-8,0,-24,1.99,10,1.8,0,.21,.19);
 box(-8,10,-24,1.99,.12,1.8,3);box(-8,10,-24,.065,2,.065,4);
 // A low, continuous esplanade behind the smaller, staggered towers.
 b.quad([-65,.23,-4.8],[65,.23,-4.8],[65,.23,-104],[-65,.23,-104],[1,1,6]);
 for(let j=-32;j<33;j++){
  box(j*.7,-.32,-9.35,.75,.93+.94*rnd(),.68,0,.128,.131);
 }
 // Waterside lamps
 box(0,-1,-4.75,28,1.46,.6,6);
 for(let i=-120;i<=120;i++)box(i*.123,.47,-4.4,.037,.048,.031,i%4?2:4);
 box(0,.375,-4.38,32,.045,.06,7);
 // Bridge on the east side
 for(const x of [4.18,8.4]){
  for(const s of [-1,1])box(x+s*.218,0,-5.35,.137,2.6,.32,6);
  for(const h of [1.37,2.27,2.48])box(x,h,-5.35,.58,.13,.32,6);
  box(x,2.63,-5.35,.05,.05,.08,2)
 }
 box(6.9,1.21,-5.4,12,.10,.1,6);
 for(let i=0;i<125;i++){
  const x=.96+i*.089,dy=(x-4.18)/4.22,ag=Math.abs(dy-Math.round(dy)),h=1.32+1.17*(1.-2*ag)**2;
  box(x,1.28,-5.35,.012,h-1.28,.02,6);
  box(x,h,-5.35,.055,.032,.05,2)
 }
 const obj=add(scene,b.build(),material(facade,{}, {vertexShader:batchVS,side:T.DoubleSide}));
 obj.frustumCulled=false;
}
const water=`
uniform sampler2D skyline;uniform float level;
void main(){
 vec2 pos=vec2(wp.x/4.84+.5,wp.y/5.96);
 vec3 col;
 if(pos.y>=level)col=texture2D(skyline,pos).rgb;
 else{
   float d=(level-pos.y)/level;
   vec2 st=vec2(pos.x*27.,(pos.y*245.)/(d+.42));
   float rip=noise2(st+vec2(t*.6,-t*1.3))-.5;
   float eddy=noise2(st*vec2(.55,.37)+vec2(-t*.9,t*.85))-.5;
   vec2 q=vec2(pos.x+(rip*.079+eddy*.046)*(.19+d),level+pow(d,1.32)*(.45+rip*.27+eddy*.18)+.008);
   vec3 ref=texture2D(skyline,q).rgb;
   ref+=texture2D(skyline,q+vec2(.003,.012)).rgb*.36;
   ref+=texture2D(skyline,q-vec2(.002,.007)).rgb*.26;
   col=mix(vec3(.02,.08,.165),vec3(.15,.30,.47),smoothstep(.02,.64,rip+eddy)*.69);
   col+=ref*vec3(.54,.52,.49)*(1.-.49*d);
   col+=vec3(.19,.24,.29)*smoothstep(.4,.59,rip+eddy)*(.55+.45*sin(st.y));
 }
 float a=atan(wp.x,wp.y-3.53);
 float r=length(vec2(wp.x,max(wp.y-3.53,0.)));
 float dist=max(.0,2.42-r);
 col+=vec3(1.,.67,.39)*(.4*exp(-dist*24.)+.12*exp(-dist*6.)+.35*exp(-wp.y*25.));
 gl_FragColor=vec4(col+.023*grain(),1.);
}`;
export function portal(world){
 const city=new T.Scene(),cam=new T.PerspectiveCamera(50,1,.1,160);
 const rt=new T.WebGLRenderTarget(768,920,{depthBuffer:true});
 const moon=u(new T.Vector2()),level=u(.2);
 sky(city,night,{moon});buildings(city);
 const p=new T.Shape();p.moveTo(-2.42,0);p.lineTo(2.42,0);p.lineTo(2.42,3.53);p.absarc(0,3.53,2.42,0,Math.PI,false);p.closePath();
 const obj=add(world,new T.ShapeGeometry(p,96),material(water,{skyline:u(rt.texture),level}));
 obj.position.z=-.04;
 return {
  resize(px){const w=Math.max(480,Math.min(1350,Math.ceil(4.84*px*1.15)));rt.setSize(w,Math.round(w*5.96/4.84))},
  draw(renderer,x,y,z){
   cam.position.set(x*3.97,1.47+y*.73,8.72-z*1.36);
   offAxis(cam,-2.42,2.42,0,5.96);
   level.value=(cam.position.y*4.42/(4.42+cam.position.z)+.215)/5.96;
   moon.value.set(3.43+x*3.37,4.56+y*.65+z*.19);
   renderer.setRenderTarget(rt);renderer.render(city,cam);renderer.setRenderTarget(null)
  }
 }
}
