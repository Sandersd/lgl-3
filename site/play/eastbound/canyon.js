import {T,sky,seed,material,add,clock,tau,u,Batch,batchVS} from './common.js';

const sunset=`
uniform float width;
void main(){
 vec2 p=wp.xy*11.;
 float yy=p.y;
 float mobile=1.-smoothstep(7.6,11.6,width);
 vec2 s=vec2(-min(width*.303,5.35),1.28+2.48*mobile);
 float d=length(p-s);
 float rad=min(width*.073,.985);
 float glow=exp(-.53*max(d-rad,0.));
 vec3 top=vec3(.135,.16,.32),mid=vec3(.94,.41,.425),gold=vec3(1.,.711,.38);
 vec3 col=mix(mid,top,smoothstep(1.32,5.84,yy+.22*sin(p.x*.23)));
 col=mix(col,gold,(1.-smoothstep(-.53,2.55,yy))*.97);
 col+=glow*vec3(.34,.185,.071);
 vec2 st=p*vec2(.52,4.9)-vec2(t*.022,0.);
 float n=fbm(st+vec2(3.,sin(p.x*.78)));
 float vapor=smoothstep(.51,.71,n)*.62;
 float filament=smoothstep(.54,.69,fbm(st*vec2(1.5,5.8)-vec2(t*.012,0.)))*smoothstep(.39,.65,n);
 col+=vec3(.33,.12,.049)*vapor+vec3(.27,.18,.09)*filament;
 col=mix(col,vec3(1.,.979,.767)+vec3(0.,.02,.135)*smoothstep(-rad,rad,p.y-s.y),1.-smoothstep(rad-.008,rad+.013,d));
 col+=vec3(.18,.115,.04)*exp(-abs(d-rad)*9.);
 vec2 cell=p*10.;float star=hash(floor(cell));
 col+=step(.989,star)*smoothstep(1.47,4.3,yy)*(1.-smoothstep(.0,.086,length(fract(cell)-.5)))*(.37+.2*sin(star*66.+t));
 float gap=length(vec2(p.x,max(p.y-1.05,0.)))-2.84;
 col+=vec3(1.,.47,.126)*exp(-abs(gap)*5.)*.21;
 gl_FragColor=vec4(col+grain()*.045,1.);
}`;
const stratum=`
varying vec3 D;
void main(){
 vec3 norm=normalize(N);
 vec2 pt=vec2(wp.x+wp.z*.7,wp.y);
 float bend=.055*sin(pt.x*1.13)+.108*sin(pt.x*.31)+.019*noise2(pt*3.);
 float layer=pt.y+bend;
 float rock=fbm(vec2(pt.x*1.8,layer*12.));
 float marks=noise2(vec2(pt.x*2.7,layer*55.));
 float breaks=fbm(vec2(pt.x*8.,pt.y*.86));
 float crease=smoothstep(.61,.81,breaks);
 float light=smoothstep(-.43,.64,dot(normalize(vec3(-.84,.33,-.41)),norm)+.54*(breaks-.5));
 float bounce=max(0.,dot(norm,normalize(vec3(.8,.24,.48))));
 float value=clamp(D.y,0.,1.);
 vec3 base=mix(vec3(.145,.079,.152),vec3(.563,.16,.122),.14+.68*bounce);
 vec3 col=mix(base,vec3(.985,.36,.13),light*.89);
 col+=vec3(.12,.062,.019)*smoothstep(.0,.45,norm.y);
 col*=.92+.11*D.z+.36*(rock-.47)+.12*(marks-.5)+.15*(breaks-.5)-.17*crease;
 col*=.72+.34*smoothstep(-.05,.32,value);
 col+=vec3(.18,.05,.034)*(1.-value);
 float dist=-wp.z;
 vec3 mist=mix(vec3(.938,.318,.196),vec3(1.,.65,.38),smoothstep(9.,46.,dist));
 float fog=clamp(1.-exp(-max(dist+1.,0.)*.029),0.,.96);
 col=mix(col,mist,fog);
 col=mix(col,vec3(1.,.73,.34),pow(max(0.,dot(normalize(wp-cameraPosition),normalize(vec3(-.45,.127,-1.)))),38.)*.48*(.22+fog));
 gl_FragColor=vec4(col+grain()*.047,1.);
}`;
const sand=`
varying float height;
float angle(vec2 p){return length(vec2(p.x,max(0.,p.y-3.53)));}
void main(){
 vec2 xz=wp.xz;
 float d=length(cameraPosition-wp);
 vec3 norm=normalize(N);
 float drift=.52*noise2(xz*.8)+.73*noise2(xz*.24)+.19*sin(xz.x*3.+xz.y);
 float wave=sin(42.*(dot(xz,vec2(.28,.93))+.67*drift+.22*noise2(xz*.42)));
 float fine=fbm(xz*vec2(3.2,12.));
 float wind=sin(xz.x*1.84+xz.y*.68+t*.09);
 float dune=fbm(xz*vec2(.65,1.5)+wind*.03);
 float light=dot(norm,normalize(vec3(-.76,.36,-.61)));
 vec3 col=mix(vec3(.565,.189,.137),vec3(1.,.611,.258),smoothstep(-.13,.55,light));
 col+=vec3(.125,.111,.027)*smoothstep(.36,.76,light);
 col+=.14*(dune-.42)+.112*(fine-.5)+.041*wave*(1.-smoothstep(6.,14.,d));
 col+=min(0.,wp.y)*.23;
 float lit=exp(-abs(wp.x+4.7)*.46-abs(wp.z+2.)*.15);
 col+=vec3(.119,.14,.068)*lit;
 float side=smoothstep(3.2,9.,abs(wp.x-wp.z*.22)+wp.z*.72+dune*.57);
 col=mix(col,col*vec3(.44,.32,.57)+vec3(.07,.022,.05),side*.82);
 float near=smoothstep(2.4,8.7,wp.z);
 col=mix(col,vec3(.13,.052,.116)+(fine-.18)*.094,near*.85);
 // Shadow cast by the arch onto the sloping sand
 vec2 q=vec2(wp.x-wp.z*.74,wp.y+wp.z*.44);
 float rad=angle(q);
 float pen=.045+abs(wp.z)*.028;
 float shade=smoothstep(2.24-pen,2.36+pen,rad)*(1.-smoothstep(2.87-pen,2.93+pen,rad))*smoothstep(-.48,-.19,wp.z);
 col=mix(col,col*vec3(.31,.24,.52)+vec3(.07,.04,.097),shade*.93);
 col*=1.-.30*exp(-2.8*length(vec2(abs(wp.x)-2.62,wp.z)));
 float spill=exp(-max(0.,abs(wp.x)-2.24)*7.-abs(wp.z)*1.15);
 col=mix(col,vec3(.18,.17,.349),.69*spill);
 float rim=length(vec2(abs(wp.x)-2.4,wp.z));
 col+=vec3(.9,.42,.095)*exp(-rim*1.72);
 col+=vec3(.16,.22,.29)*exp(-abs(wp.z)*7.)*step(abs(wp.x),2.44);
 float fog=1.-exp(-max(0.,-wp.z)*.052);
 col=mix(col,vec3(.998,.652,.333),fog);
 col+=max(0.,grain()-.46)*vec3(1.8,1.45,.9);
 gl_FragColor=vec4(col+grain()*.075,1.);
}`;
function groundHeight(x,z){
 const k=Math.min(1,Math.max(0,(Math.abs(x)-2.0)*.43+Math.abs(z)*.20));
 const h=.103*Math.sin(.78*x-.71*z)+.126*Math.sin(1.74*z+.47*x+.59*Math.sin(x*1.24))+.045*Math.sin(.91*z+x*2.5);
 const bank= Math.max(0,Math.min(1,(Math.abs(x)-2.9+.57*z)*.29));
 return k*(h+.84*bank*(.8+.46*Math.sin(.78*x+z*.58))) -.022
}
function landscape(scene){
 const g=new T.PlaneGeometry(1,1,305,194),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=p.getX(i)*2,b=p.getY(i)+.5, x=11*a+61*a**5,z=9-14*b-74*b**5;
  p.setXYZ(i,x,groundHeight(x,z),z)
 }
 p.needsUpdate=true;g.computeVertexNormals();
 add(scene,g,material(sand,{}, {side:T.DoubleSide}));
 const R=seed(5263), batch=new Batch();
 // Projected ridge profiles, scaled back into world space
 function stack(x,z,width,peak,taper=.58,sides=19,aspect=1.06){
  const sc=(11-z)/11, cx=x*sc, w=width*sc, H=2.49+(peak-2.49)*sc, theta=R()*6.28,id=R();
  if(H<=.1)return;
  let row;
  const pts=Array.from({length:sides},(_,i)=>{
   const a=tau*i/sides+theta,s=.83+.3*R();
   return [Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.71*s,Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.71*s,R()*.055-.023]
  });
  const step=R()*.22+.23;
  for(const [j,[level,fac]] of [[-1.4/H,1.54],[.08,1.39],[step,1.04],[step+.033,.93],[.58,.92],[.60,.87],[.87,taper+.06],[.94,taper+.03],[.99,taper],[1.,taper*.73]].entries()){
    const nrow=pts.map(([a,b,t])=>[cx+w*(a*fac*.5+(R()-.5)*.031+level*.032),level*H+t*H,(z+b*fac*w*.35*aspect)]);
    for(let k=0;k<sides&&row;k++){
      const m=(k+1)%sides;
      batch.quad(row[k],nrow[k],nrow[m],row[m],[id,level,R()])
    }
    if(j===9) for(let k=0;k<sides;k++)batch.tri(nrow[k],[cx,H,z],nrow[(k+1)%sides],[id,1.,R()]);
    row=nrow
  }
 }
 for(const [z,peak,count] of [[-58,3.0,28],[-34,3.18,25],[-21,3,20],[-12,2.45,14]]){
  for(let i=0;i<count;i++){
   let x=-16+32*(i+R()*.6)/count;
   stack(x,z-R()*3,1+R()*3.2,peak+R()*.75-.28,.25+R()*.29,13,.66);
  }
 }
 for(const [x,z,width,h,f] of [
 [-7.6,-10,1.87,5.42,.72],[-6.47,-11,.68,4.48,.54],[-5.53,-10,.72,3.29,.4],[-4.42,-7,.83,3.02,.46],[-4.07,-8,.39,2.82,.47],[-3.25,-13,.52,3.61,.61],
 [5.35,-6.8,1.78,4.65,.65],[4.64,-7.2,.68,4.21,.71],[4.04,-8,.58,3.97,.66],[5.99,-7,.87,4.02,.65],[6.38,-6,.87,3.96,.6],[7.03,-5,1.08,3.05,.31],
 [-8.94,-1.42,2.68,5.66,.75],[-7.93,-1.07,1.84,5.04,.63],[-7.16,-1.61,.78,4.05,.67],[-6.99,-1.67,1.91,3.48,.78],[-6.22,-1.92,.57,2.64,.43],
 [8.74,-.92,3.36,6.13,.64],[8.07,-.63,1.39,5.21,.61],[7.58,-.94,1.38,3.77,.62],[7.08,-.85,.84,3.37,.36],
 [-11,-1.2,3.2,6.61,.76],[11,-1.2,3.1,6.6,.71],[-14,-2.3,5.8,7.12,.72],[14,-2.2,6.4,7.24,.69]
 ])stack(x,z,width,h,f,24);
 add(scene,batch.build(),material(stratum,{}, {vertexShader:batchVS,side:T.DoubleSide}));
}
function scatter(scene){
 const r=seed(8392),b=new Batch();
 function stone(x,z,s){
  const y=groundHeight(x,z),h=s*(.32+.62*r()),a=r()*6.28,k=r();
  const pts=[];
  for(let i=0;i<7;i++){
   let t=a+tau*i/7;const dx=Math.cos(t)*s*(.76+r()*.44),dz=Math.sin(t)*s*.85;
   pts.push([[x+dx,y-h*.42,z+dz],[x+dx*(.36+r()*.51),y+h*(.43+r()*.48),z+dz*.58]])
  }
  for(let i=0;i<7;i++){
   let [p,q]=pts[i],[m,n]=pts[(i+1)%7];
   b.quad(p,q,n,m,[0,k,0]);b.tri(q,[x,y+h*.93,z],n,[0,k,0])
  }
  if(s<.16)b.tri([x-s*.87,y+.022,z+s*.53],[x+s*.3,y+.022,z-s*.71],[x+s*2.37,y+.022,z+s*.73],[2,.25,0])
 }
 function agave(x,z,size){
  let y=groundHeight(x,z)-.038;
  for(let j=0;j<38;j++){
   const a=r()*tau,th=r(),w=size*(.02+.055*r())*(1.-th*.43),len=size*(.52+r()*.47),
     bend=(1.-th*.7)*len,dx=Math.cos(a)*bend,dz=Math.sin(a)*bend,h=(.27+.82*th)*len,
     pt=[x,y,z],left=[x+.37*dx+w*Math.sin(a),y+h*.59,z+.37*dz-w*Math.cos(a)],
     right=[x+.37*dx-w*Math.sin(a),y+h*.59,z+.37*dz+w*Math.cos(a)],
     tip=[x+dx,y+h,z+dz],mid=[x+dx*.28,y+h*.61,z+dz*.28];
   const k=r();b.tri(pt,left,mid,[1,k,0]);b.tri(mid,left,tip,[1,k,1]);
   b.tri(pt,mid,right,[1,k*.26,0]);b.tri(right,mid,tip,[1,k*.26,1])
  }
 }
 for(let i=0;i<1300;i++){
  const x=(r()-.5)*23,z=-7+r()*14;
  if(Math.abs(x)<2.7&&Math.abs(z)<.54)continue;
  const big=Math.abs(x)>.6*(11-z);
  stone(x,z,(.014+.079*r()**3)*(big?3.7:1));
  if(big&&r()<.15)agave(x,z,.17+r()*.38);
 }
 for(let [x,z,s] of [[-4.135,4.67,1.04],[4.42,4.21,1.04],[-3.31,4.92,.39],[3.21,5.43,.54],[3.88,4.92,.42],[-4.17,1.26,.44],[5.33,.52,.49],[-2.47,5.76,.21],[-5.53,2.65,.53]])agave(x,z,s);
 for(let [x,z,s] of [[-4.5,5.46,.56],[-4.25,5.31,.29],[-3.8,5.46,.35],[-3.43,5.41,.23],[4.32,5.35,.74],[3.5,5.44,.37],[2.91,5.84,.19],[-2.7,5.8,.135]])stone(x,z,s);
 const frag=`varying vec3 D;
 void main(){
 float sun=max(.0,dot(N,normalize(vec3(-.8,.45,-.45))));
 float near=smoothstep(.0,5.4,wp.z);
 vec3 col=mix(vec3(.257,.085,.101),vec3(.94,.397,.135),sun*.84+.17*D.y);
 if(abs(D.x-1.)<.1)col=mix(vec3(.07,.063,.135),vec3(.58,.198,.092),D.y*.63*D.z+sun*.25);
 if(abs(D.x-2.)<.1)col=vec3(.28,.093,.09);
 col=mix(col,vec3(.063,.041,.106)+vec3(.25,.067,.055)*(D.y*D.z*.42+.43*sun),near*.93);
 col=mix(col,vec3(.96,.495,.186),smoothstep(0.,10.,-wp.z)*.9);
 gl_FragColor=vec4(col+grain()*.043,1.);
 }`;
 add(scene,b.build(),material(frag,{},{vertexShader:batchVS,side:T.DoubleSide}));
}
export function canyon(scene){
 const width=u(18);
 sky(scene,sunset,{width});landscape(scene);scatter(scene);
 return width;
}
