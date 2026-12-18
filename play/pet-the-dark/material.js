import {clamp,rand32} from './field.js';
export function fluff(){
  const data=new Uint8Array(256*256*4),rnd=rand32(874622);
  for(let k=0;k<data.length;k++)data[k]=Math.round(rnd()*255);
  return data;
}
// A shallow sheet of crumpled fabric projected along the pile. Depth order
// preserves overlapping lips and hidden valleys rather than painting stripes.
export function folds(width,height){
 const ratio=width/height, ny=clamp(Math.round(535/Math.sqrt(ratio)),64,692),nx=clamp(Math.round(ny*ratio),64,1072);
 const rnd=rand32(33051),n=new Float32Array(256*256);
 for(let k=0;k<n.length;k++)n[k]=rnd()*2-1;
 function noise(x,y){
   const i=Math.floor(x),j=Math.floor(y);
   let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
   const a=i&255,b=(i+1)&255,c=(j&255)<<8,d=((j+1)&255)<<8;
   return (n[a+c]*(1-u)+n[b+c]*u)*(1-v)+(n[a+d]*(1-u)+n[b+d]*u)*v;
 }
 const h=ny*2,pad=Math.ceil(ny*.4),rows=h+2*pad;
 const z=new Float32Array(nx*rows),data=new Uint8Array(nx*ny*4);
 const scale=1/Math.min(1,ratio*1.45);
 // The height field has a much lower frequency than its projected edges.
 // Reconstruct intermediate heights before clipping and integrating below.
 const mid=(a,b,c,d)=>(9*(b+c)-a-d)/16;
 for(let j=0;j<rows;j+=2){
   let f=(j-pad)/h,depth=1.45+f*.56,y=Math.log(depth/1.45)*2.88*scale;
   for(let i=0;i<nx;i+=2){
     let u=(i/nx-.5)*scale*ratio*1.66/depth;
     let dx=noise(u*3.8+3,y*4.1),dy=noise(u*2.8,y*2.92+3.72);
     let x=u+.065*dx,Y=y+.090*dy+.024*noise(u*8.2+5,y*8.4+.57);
     let crinkle=noise(x*12+2,Y*8.3),wave=Y*3.15+x*.58+dx*.136+.10*crinkle;
     let a=Math.sin(wave*6.283),b=noise(x*4.83-6,Y*4.95+3.2);
     let h0=.69*a*(.65+.44*b)+.88*b+.46*noise(Y*2.6,3.1*x+1)+.12*crinkle;
     h0+=.082*noise(u*16,f*20)+.028*noise(u*28,f*40);
     z[j*nx+i]=h0*.061*depth/scale;
   }
   const offset=j*nx;
   for(let i=1;i<nx;i+=2){
     const k=offset+i;
     if(i+1===nx){z[k]=2*z[k-1]-z[k-3];continue}
     const a=i>1?z[k-3]:2*z[k-1]-z[k+1],d=i+3<nx?z[k+3]:2*z[k+1]-z[k-1];
     z[k]=mid(a,z[k-1],z[k+1],d);
   }
 }
 for(let j=1;j<rows;j+=2){
   const a=Math.max(0,j-3)*nx,b=(j-1)*nx,c=Math.min(rows-2,j+1)*nx,d=Math.min(rows-2,j+3)*nx;
   for(let i=0;i<nx;i++)z[j*nx+i]=mid(z[a+i],z[b+i],z[c+i],z[d+i]);
 }
 // Walk the projected sheet from front to back. Integrate the fraction
 // of each texel covered by a fold, including two folds sharing one row.
 const area=new Float32Array(data.length);
 for(let i=0;i<nx;i++){
   let lip=ny;
   const left=+(i>0),right=+(i<nx-1),scaleX=nx/ratio/(left+right);
   for(let j=rows-2;j>0&&lip>0;j--){
     const k=j*nx+i,Z=z[k],top=(j-pad)*.5-Z*ny*.69;
     if(top>=lip)continue;
     const bottom=(j+1-pad)*.5-z[k+nx]*ny*.69;
     const span=bottom-top;
     if(span<=0)continue;
     const dx=(z[k+right]-z[k-left])*scaleX,dy=(z[k+nx]-z[k-nx])*.5*h;
     const dx1=(z[k+nx+right]-z[k+nx-left])*scaleX;
     const dy1=j===rows-2?dy:(z[k+2*nx]-Z)*.5*h;
     for(let row=Math.max(0,Math.floor(top));row<lip;row++){
       const start=Math.max(row,top),end=Math.min(row+1,lip);
       const cover=end-start,t=clamp(((end+start)*.5-top)/span,0,1);
       const u=dx+(dx1-dx)*t,v=dy+(dy1-dy)*t;
       const inv=cover/Math.sqrt(1+u*u+v*v),m=4*(row*nx+i);
       area[m]+=128*cover-127*u*inv;area[m+1]+=128*cover-127*v*inv;
       area[m+2]+=cover*(127+clamp((Z+t*(z[k+nx]-Z))*scale*546,-126,128));
       area[m+3]+=255*inv;
     }
     lip=top;
   }
 }
 // Filter the material normals before shading. The cut pile, irises, and
 // eyelids are evaluated later at screen resolution and stay in focus.
 const pass=new Float32Array(area.length),pitch=nx*4;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const k=j*pitch+i*4;
   const l=k-(i>0?4:0),r=k+(i+1<nx?4:0),l2=i>1?k-8:l,r2=i+2<nx?k+8:r;
   for(let c=0;c<4;c++)pass[k+c]=(area[l2+c]+4*area[l+c]+6*area[k+c]+4*area[r+c]+area[r2+c])/16;
 }
 for(let j=0;j<ny;j++){
   const u=Math.max(0,j-1)*pitch,d=Math.min(ny-1,j+1)*pitch;
   const u2=Math.max(0,j-2)*pitch,d2=Math.min(ny-1,j+2)*pitch;
   for(let c=0,k=j*pitch;c<pitch;c++,k++)
     data[k]=Math.round((pass[u2+c]+4*pass[u+c]+6*pass[k]+4*pass[d+c]+pass[d2+c])/16);
 }
 return {data,nx,ny};
}
export const quadVS=`#version 300 es
precision highp float;
uniform vec2 size;
uniform vec4 eye;
out vec2 uv;
out vec2 local;
void main(){
  vec2 q=vec2(float((gl_VertexID+1)%4<2),float(gl_VertexID<2))*2.-1.;
  // corners (+,+), (-,+), (-,-), (+,-) in a fan
  if(eye.z<0.){uv=q*.5+.5;local=vec2(0.);}
  else{
    local=q*vec2(1.78,1.49);
    float c=cos(eye.w),s=sin(eye.w);
    uv=(eye.xy+mat2(c,s,-s,c)*local*eye.z)/size;
  }
  gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
export const uniforms=`
uniform vec2 size;
uniform vec2 grid;
uniform vec3 lamp;  // pendulum position and intensity
uniform vec2 mood;  // irritation and direction of the squint
uniform vec4 eye;
uniform vec4 state; // gaze, lid openness, seed
uniform vec4 focus; // pet point, blanket, motion
uniform vec3 life; // startle, reduced amplitude, growth
uniform float time;
uniform sampler2D fleece;
uniform sampler2D flow;
uniform sampler2D noiseMap;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
// A cubic B-spline reconstructs the sparse brush grid without hard
// corners when a stroke compresses a fold. Four bilinear samples per hit.
vec4 tissue(vec2 t){
 vec2 a=t*grid-.5;
 vec2 f=fract(a),b=1.-f;
 vec2 w0=b*b*b/6.,w3=f*f*f/6.;
 vec2 w1=(4.-6.*f*f+3.*f*f*f)/6.;
 vec2 w2=(4.-6.*b*b+3.*b*b*b)/6.;
 vec2 base=floor(a)+.5,left=w0+w1,right=w2+w3;
 vec2 lo=(base-w0/left)/grid,hi=(base+1.+w3/right)/grid;
 vec4 c=mix(mix(textureLod(flow,lo,0.),textureLod(flow,vec2(hi.x,lo.y),0.),right.x),
            mix(textureLod(flow,vec2(lo.x,hi.y),0.),textureLod(flow,hi,0.),right.x),right.y);
 return vec4((c.rg-128./255.)*2.02,(c.b-128./255.)*2.71,c.a);
}
vec4 swatch(vec2 t){return textureLod(fleece,t,0.);}
vec3 slope(vec4 c){return vec3(c.rg*2.-1.,c.a);}
vec2 warp(vec2 t,vec4 w){
 vec2 p=(t*size-focus.xy)/min(size.x,size.y);
 float l=dot(p,p);
 vec2 swirl=(vec2(-p.y,p.x)*1.19-p*.43)*exp(-l*94.)*focus.z;
 return t+(-.025*w.xy+vec2(.0,-.016)*w.z+swirl)*min(size.x,size.y)/size;
}
// The grazing light crosses the folds at an angle. A cool fill on the
// unlit side preserves their silhouettes, even at the end of the swing.
float pool(vec2 p){
 vec2 d=p-lamp.xy;
 float a=d.x+(.34-.44*(lamp.x-.5))*d.y;
 return exp(-5.85*a*a-1.24*d.y*d.y);
}
vec3 spill(vec3 c,float amount){
 vec3 low=vec3(.285,.269,.435),high=vec3(1.039,1.063,.969);
 vec3 lit=c*mix(low,high,amount*(.83+.17*amount))*lamp.z;
 lit+=vec3(.013,.004,.008)*amount*lamp.z;
 return lit/(1.+max(vec3(.0),lit-.78)*.78);
}
vec3 lightVelour(vec3 n,float depth,float comb,float loft){
 float sx=lamp.x-.44,sy=lamp.y-.33;
 float lam=dot(n,normalize(vec3(-.51+1.62*sx,-.588+.88*sy,.626)));
 float lum=sat(.59+depth*.55+sat(lam)*.33);
 float crease=max(.0,1.-abs(n.y*.76+n.z*(.65-.54*sy)+.33*sx*n.x));
 float edge=pow(crease,3.45);
 float rim=pow(sat(1.12-n.z),2.3);
 float nap=clamp(comb*.25,-.2,.39);
 float intensity=(.11+sat(lam)*.38+rim*.24+edge*.24+nap)*(.55+.55*lum);
 vec3 c=vec3(.063,.003,.021)+vec3(.646,.041,.143)*intensity;
 c+=vec3(.36,.149,.147)*sq(sat(intensity))*max(0.,lum-.28);
 c+=vec3(.336,.162,.177)*edge*(.54+.48*lum)+vec3(.23,.14,.084)*loft;
 return c;
}
`;
export const quadFS=`#version 300 es
precision highp float;
in vec2 uv;
in vec2 local;
out vec4 frag;
`+uniforms+`
vec4 random4(vec2 t){return textureLod(noiseMap,t/256.,0.);}
float cloud(vec2 p){
 return (random4(p).r*.56+random4(p*2.11).g*.26+random4(p*4.454).a*.18);
}
// Polished nacre, with an extended highlight reflected by the cornea.
vec3 gem(vec2 q,vec2 gaze,float open,float key,float floorY,float crownY,float aa,float hit,float glow){
 float rr=dot(q,q);
 vec3 normal=normalize(vec3(q,sqrt(max(.01,1.-rr))));
 vec2 v=q-gaze*vec2(.39,.35)-vec2(-.04,-.046);
 vec2 ir=mat2(1.,-.026,.026,1.)*v;
 float d=length(ir);
 float ang=atan(ir.y,ir.x);
 vec2 feld=normal.xy/(.25+normal.z*.78);
 vec4 pear=random4(feld*3.7+key*45.);
 float swirl=cloud(feld*4.+pear.xy*.66+key*52.);
 float crook=cloud(feld*13.+key*11.);
 float welch=swirl*2.1+pear.g*.97+crook*.73+normal.z*2.3+key*.9;
 vec3 film=cos(vec3(0.,2.11,4.2)+3.4*welch)*.5+.5;
 vec3 nacre=mix(vec3(.54,.638,.746),vec3(.926,.86,.75),smoothstep(.16,.8,crook));
 nacre+=film*vec3(.18,.217,.237)-.139;
 vec2 pol=vec2(ang*20.37,d*6.);
 float streak=random4(pol).x+random4(pol*vec2(2.,.5)).y*.5;
 vec3 irid=mix(vec3(.19,.221,.33),vec3(.813,.72,.56),smoothstep(.15,1.2,streak));
 irid*=.73+film*.42;irid+=vec3(.04,.052,.047)*sin(d*42.+swirl*3.);
 float fd=d+.028*(pear.r-.5);
 irid*=1.-.83*smoothstep(.485,.575,fd);
 vec3 c=mix(irid,nacre,smoothstep(.55,.65,fd));
 vec2 swing=lamp.xy-vec2(.44,.33);
 float lens=sat(dot(normal,normalize(vec3(vec2(-.42,-.47)+swing*.79,.776))));
 c*=.19+normal.z*.68+lens*.265;
 c+=vec3(.089,.083,.11)*sat(dot(normal,vec3(.6,.66,.2)));
 c*=1.-.51*smoothstep(.55,1.,rr);
 float pd=length(ir/((1.-.38*mood.x)*vec2(.272-.12*life.x+.033*sin(time*1.4+key*12.)*life.y,.41-.082*life.x)));
 vec3 pupil=vec3(.012,.006,.018)+vec3(.05,.046,.097)*(1.-smoothstep(-.5,-.12,v.y));
 c=mix(pupil,c,smoothstep(.96-aa,1.01+aa,pd));
 float above=q.y-crownY,below=floorY-q.y;
 c*=.16+.84*smoothstep(-.035,.38,above);
 c*=.24+.76*smoothstep(-.04,.22,below);
 c+=vec3(.184,.058,.025)*bell((below-.07)*34.)*sat(above*7.);
 // Velvet falls into shadow faster than the glass. Let the iris return
 // a little light through its own fibres, keeping the pupil inky black.
 vec3 tint=mix(vec3(.51,.94,.94),vec3(.92,.79,.64),key*.57+.18*film.b);
 float fibers=smoothstep(.89,1.11,pd)*(1.-smoothstep(.51,.65,d));
 float exposed=smoothstep(.0,.22,min(above,below));
 vec3 inner=tint*glow*exposed*fibers*(.093+.104*streak+.081*bell((d-.443)*11.));
 float night=glow*exposed*(1.-smoothstep(.62,.97,rr));
 inner+=tint*.052*night*smoothstep(.8,1.1,pd);
 // Broad dark studio bands, a window and two hard white pin glints.
 // Offset each window reflection according to its position on the hill.
 vec2 shift=swing*vec2(.73,.65)-.154*(eye.xy/size-.5);
 vec2 a=normal.xy+gaze*.07-shift;
 vec2 b=vec2(a.x*.901+a.y*.433,a.y*.901-a.x*.433);
 float bar=bell((b.y+.24)*6.3);
 c=mix(c,vec3(.51,.555,.73),bar*.34);
 c+=vec3(.21,.213,.24)*bell((b.y+.46)*15.)*(1.-smoothstep(.22,.85,abs(b.x)));
 vec2 r=normal.xy+vec2(.266,.338)-shift;
 float wind=1.-smoothstep(.028,.083,max(abs(r.x+r.y*.4)*.49,abs(r.y-r.x*.28)));
 c+=vec3(1.,.956,.878)*wind*smoothstep(.018,.031,abs(r.x-.04));
 c+=vec3(1.,.98,.9)*(1.-smoothstep(.028,.047,length(a-vec2(.105,-.227))));
 c+=vec3(.59,.8,.98)*(1.-smoothstep(.017,.03,length(a-vec2(.209,-.166))));
 c+=vec3(.48,.32,.20)*bell((d-.932)*34.)*sat(q.y+.27);
 vec3 direct=c*mix(vec3(.664,.679,.794),vec3(1.036,1.016,1.01),hit)*(.32+.68*lamp.z);
 return direct+inner;
}
void main(){
 vec4 w=tissue(uv);
 vec2 p=warp(uv,w);
 vec4 fold=swatch(p);
 vec3 n=slope(fold);
 vec2 fw=vec2(1./grid.x,0.),fh=vec2(0.,1./grid.y);
 vec2 press=2.71*vec2(textureLod(flow,uv-fw,0.).b-textureLod(flow,uv+fw,0.).b,
                       textureLod(flow,uv-fh,0.).b-textureLod(flow,uv+fh,0.).b);
 n=normalize(n+vec3(press*2.35+w.xy*.32,.0)+vec3(.0,.0,.01));
 float channel=(fold.b-.5)*2.+w.z*.4;
 vec2 pix=uv*size;
 float pit=length(pix-focus.xy)/min(size.x,size.y);
 float rim=bell((pit-.086)*41.)*focus.z;
 vec2 tang=vec2(.61,-.79);
 float direction=dot(tang,w.xy);
 // Directional cut pile. Fibers bend with the conformation of the folds.
 vec2 g=p*size;
 vec2 flowDir=normalize(vec2(.43,-1.)-n.xy*.63+w.xy*2.+.16*random4(g*.033).xy+.095*(random4(g*.077).zw-.5));
 vec4 grain=random4(g*.916);
 vec4 flock=(random4(g*.71)+random4((g+flowDir*1.82)*.71)+random4((g+flowDir*3.74)*.71))*.333;
 float textureNap=flock.x*1.05+flock.y*.61+grain.y*.39+grain.w*.25-1.15;
 float pile=textureNap*.84*(1.-w.a*.25);
 vec3 c=lightVelour(n,channel,direction+.45*w.a,pile*.17);
 c*=1.+pile*.58;
 c+=vec3(.212,.058,.081)*w.a*(.52+direction*.60+.28*grain.x);
 c+=vec3(.23,.12,.124)*smoothstep(.41,.74,pile);
 c+=vec3(.026,.018,.021)*life.x;
 c*=1.+rim*.29*(.95+pile)-focus.z*bell(pit*19.)*.72;
 float light=pool(uv);
 c=spill(c,light);
 if(eye.z>0.){
    vec2 q=local;
    float aa=clamp(.74/eye.z,.004,.064);
    float open=state.z;
    float x=q.x,y=q.y;
    float x2=x*x;
    float s=sqrt(max(0.,1.-x2));
    float tilt=mood.x*mood.y*x*s;
    float mid=(.178-.108*mood.x)*(1.-x2)-.054*x-.215*tilt;
    float top=mid-.964*open*s-.18*tilt*open;
    float bot=mid+.493*open*s;
    float span=1.-smoothstep(.8,1.32,abs(x));
    float below=y-bot,above=top-y;
    float arc=max(max(above,below),abs(x)-.995);
    float rim=length(vec2(x/1.38,(y-.1)/1.12));
    float hill=(1.-smoothstep(.46,1.19,rim));
    float halo=bell((rim-.83)*4.6);
    c*=1.-.49*halo+.19*hill;
    float hh=top-y;

    float near=(1.-smoothstep(.937,1.1,abs(x)));
    float well=(1.-smoothstep(.00,.54,abs(below)))*span;
    vec3 raised=vec3(.28,.007,.064)+vec3(.22,.052,.093)*sat(.84-.61*x);
    raised=spill(raised,light);
    vec3 cover=raised*(.22+.78*sat(hh*3.9)+.10*bell((hh-.11)*40.));
    cover*=.96+pile*.45;
    cover+=vec3(.102,.038,.047)*bell((hh-.155)*10.)*(.56+.44*light);
    float eyeBall=(1.-smoothstep(.87,1.17,length(vec2(x,y-.02))));
    float upper=(1.-smoothstep(.025,.67,hh))*smoothstep(-aa,.02,hh);
    float lid=max(upper*span,eyeBall*(1.-smoothstep(.89,1.15,open))*(1.-step(.0,-hh)));
    c=mix(c,cover,sat(lid*.95));
    float crease=bell((hh-.42-.03*x)*18.);
    c*=1.-.30*crease*near;
    c=mix(c,raised*(.13+.72*sat(below*4.)+.20*bell((below-.148)*8.))*(1.+pile*.55),well*.91);
    c+=vec3(.29,.105,.115)*bell((below-.094)*19.)*near*(.46+.54*light);
    c*=1.-.70*bell(below*19.)*near;
    float hit=pool(eye.xy/size);
    float glow=(1.-smoothstep(.10,.66,hit*lamp.z))*smoothstep(.06,.7,open);
    if(arc<aa&&open>.004){
       vec3 opal=gem(q,state.xy,open,state.w,bot,top,aa,hit,glow);
       c=mix(c,opal,(1.-smoothstep(-aa,aa,arc))*smoothstep(0.,.043,open));
    }
    // A soft, firmly rooted lash line with individually curled tips.
    float lidBand=bell(hh*18.);
    c=mix(c,vec3(.059,.004,.018),lidBand*near*.94);
    float flick=y-top;
    float x0=x-.37*x*abs(flick)-.13*flick-.72*x*sq(flick);
    float units=floor(13.+eye.z*.077);
    float u=x0*units+state.w*12.+.28*sin(x0*21.);
    float k=floor(u);
    float rand=fract(sin(k*302.771)*257.991);
    float seg=.08+.17*rand;
    float angle=clamp((open-.23)*2.,0.,1.);
    float fan=abs(flick);
    float strand=1.-smoothstep(.048,.136+aa*units*.72,abs(fract(u)-.5));
    float falloff=smoothstep(-aa*2.,aa,fan)*(1.-smoothstep(.04,seg,fan));
    float lashes=strand*falloff*mix(angle,1.-angle,step(.0,flick))*(1.-smoothstep(.72,1.,abs(x0)));
    c=mix(c,vec3(.045,.003,.014),lashes*.83);
    // The faint bounced light hugs each lid with no circular billboard.
    float outside=max(0.,arc);
    float haze=bell(outside*4.)*.45+bell(outside*1.98)*.55;
    float fall=smoothstep(-.18,.04,arc)*(1.-smoothstep(.58,1.24,abs(x)));
    vec2 aim=vec2(x,y)-state.xy*vec2(.35,.29);
    float under=bell(length(aim*vec2(1.27,1.04))*.88);
    c+=vec3(.067,.096,.102)*glow*haze*fall*under*(.94+pile*.36);
    float alpha=(1.-smoothstep(.84,1.20,rim))*life.z;
    c*=1.+.04*(grain.g-.5);
    float dEdge=distance(uv,vec2(.51,.5));
    c*=1.-.36*smoothstep(.34,.78,dEdge);
    frag=vec4(c,alpha);return;
 }
 float edge=distance(uv,vec2(.51,.5));
 c*=1.-.36*smoothstep(.34,.78,edge);
 frag=vec4(c,1.);
}
`;
export const furVS=`#version 300 es
precision highp float;
precision highp int;
`+uniforms+`
out vec4 fiber;
out vec4 tangent;
out vec2 shape;
uint hash(uint x) {
 x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;
}
void main(){
 uint j=uint(gl_VertexID);
 vec2 pos=vec2(hash(j),hash(114753u+j))*2.32830643654e-10;
 vec4 w=tissue(pos);
 vec2 uv=warp(pos,w);
 vec4 base=swatch(uv);
 vec3 n=slope(base);
 vec4 tip=textureLod(noiseMap,pos*4.,0.);
 // One small point sprite bounds a soft, slightly curled strand. Its
 // length is independent of fragment coverage, even on a low-DPI display.
 float guard=smoothstep(.82,.98,tip.z);
 float h=(.49+.53*tip.w+.13*guard)*(1.+life.x*.53)*(1.-.39*w.a);
 vec2 nap=vec2(.08,-.84)+.27*n.xy+(.68*tip.xy-.34)+(1.04+.28*tip.x)*w.xy;
 nap+=vec2(.42,.24)*(textureLod(noiseMap,pos*size*.000383,0.).x-.5);
 vec2 plume=(pos*size-focus.xy)/min(size.x,size.y);
 float shelter=exp(-dot(plume,plume)*96.)*focus.z;
 nap=mix(nap,-plume*21.+vec2(-plume.y,plume.x)*13.+.45*(tip.xy-.5),shelter);
 float len=clamp(min(size.x,size.y)*.0089,3.1,8.4)*(1.+shelter*.65);
 float mag=max(.001,length(nap));
 vec2 axis=nap/mag;
 float extent=min(13.,len*h*mag*inversesqrt(1.+.34*mag*mag));
 vec2 mid=pos+.5*axis*extent/size;
 float box=ceil(max(abs(axis.x),abs(axis.y))*extent+3.);
 gl_PointSize=box;
 gl_Position=vec4(mid*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
 tangent=vec4(axis,extent,box);
 shape=vec2((tip.w-.5)*min(1.55,extent*.21),.65+.24*tip.x);
 float brushed=dot(w.xy,vec2(.61,-.79));
 vec3 c=lightVelour(n,(base.b-.5)*2.,brushed+.35*w.a,0.);
 c+=vec3(.144,.040,.064)*w.a*(.58+brushed*.6+.27*tip.w);
 float glisten=pow(tip.r,4.);
 c*=.66+.61*tip.y;
 float light=pool(pos);
 float skim=sat(.42+.51*light+(.44-lamp.x)*nap.x);
 c+=vec3(.22,.122,.122)*(glisten*(.44+.8*skim)+.55*guard*light*skim);
 c=spill(c,light);
 fiber=vec4(c*(1.-.36*smoothstep(.34,.78,distance(pos,vec2(.51,.5)))),.32+.23*tip.y);
}`;
export const furFS=`#version 300 es
precision highp float;
in vec4 fiber;
in vec4 tangent;
in vec2 shape;
out vec4 frag;
void main(){
 vec2 p=(gl_PointCoord-.5)*tangent.w;
 float len=tangent.z;
 float t=dot(p,tangent.xy)+.5*len;
 float u=clamp(t/max(.01,len),0.,1.);
 float bend=4.*u*(1.-u)*shape.x;
 float d=abs(dot(p,vec2(-tangent.y,tangent.x))-bend);
 float width=shape.y*(1.-.48*u);
 float side=1.-smoothstep(.0,width+.54,d);
 float tip=smoothstep(-.48,.32+.22*len,t)*(1.-smoothstep(.38*len,len+.45,t));
 frag=vec4(fiber.rgb*(.76+.48*u),fiber.a*side*tip);
}`;
