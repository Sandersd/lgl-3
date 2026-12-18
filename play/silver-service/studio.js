import * as T from './lib/three.module.min.js';

// The environment is procedural. The same cloth function is seen by the camera
// and by reflected rays on the bowl, the strand and each moving droplet.
const vert=`
varying vec3 N,P;
void main(){
  N=mat3(modelMatrix)*normal;
  P=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const base=`
varying vec3 N,P;
uniform vec3 bright,dark,eyeDir,bowl,wake;
uniform vec2 extent,offset;
uniform float time;
uniform sampler2D occlusion;
float sq(float n){return n*n;}
float grain(vec2 frag){
  vec3 p=fract(vec3(frag.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z)-.5;
}
vec2 grid(vec2 p) {
  float t=time*.33;
  vec2 f=p*.625;
  float w=smoothstep(-4.,3.,-p.y);
  f.x+=.38*sin(f.y*.99+t*.36)+.13*sin(f.x*1.92-f.y*1.33+t*.48)
       +.42*w*sin(f.x*1.33+f.y*.51+t*.35)+.06*f.x*w;
  f.y+=.22*sin(p.x*1.24+p.y*.23+t*.37)+.18*sin(p.y*1.16-p.x*.27+t*.39)+.12*w*cos(p.x*2.5+t);
  f.x+=.24;f.y+=.7;
  return f;
}
vec3 cloth(vec2 p,float blur){
  vec2 f=grid(p);
  float b=sin(3.141593*f.x)*sin(3.141593*f.y);
  float aa=clamp(fwidth(b)*.61+blur,.002,.72);
  vec3 base=mix(dark,bright,smoothstep(-aa,aa,b));
  float lights=sin(p.x*1.22-p.y*.48+.2*time)*sin(p.y*1.28+p.x*.42+.24*time);
  base*=.97+.071*lights+.04*sin(p.x*1.9+p.y*.72);
  base+=vec3(.085,.061,.087)*pow(.5+.5*lights,6.);
  return base;
}
float occ(vec2 uv){return texture2D(occlusion,uv).r;}
`;
const ground=base+`
uniform vec2 viewSize;
void main(){
  vec2 p=P.xz;
  vec2 st=(p-offset)/extent;
  vec2 stride=1./extent;
  float a=occ(st);
  float b=occ(st+vec2(-.04,.105)*stride);
  float c=0.;
  for(int i=0;i<8;i++){
    float theta=float(i)*2.39996;
    vec2 off=vec2(cos(theta),sin(theta))*(.072+.044*float(i));
    c+=occ(st+(vec2(-.06,.17)+off)*stride);
  }
  vec2 v=(p-bowl.xz-vec2(.19,-.27))*vec2(.76,.92);
  float pitcher=exp(-dot(v,v)*.92);
  float d=length(p-wake.xy);
  float wave=sin(d*10.+time*8.);
  vec2 pull=(wake.xy-p)*wake.z*exp(-.68*d);
  vec3 col=cloth(p+pull*(.61+.11*wave),.001);
  col+=wake.z*vec3(.26,.31,.28)*pow(.5+.5*wave,7.)*exp(-.78*d);
  float contact=clamp(.50*a+.26*b+.36*c/8.,0.,.93);
  col*=1.-vec3(.78,.95,.84)*contact;
  col*=vec3(1.)-vec3(.53,.73,.55)*pitcher;
  vec2 q=gl_FragCoord.xy/viewSize-.5;
  col*=1.06-.39*dot(q,q)-.105*q.y;
  col+=.028*grain(gl_FragCoord.xy);
  gl_FragColor=vec4(col,1.);
}`;
const metal=base+`
uniform float type;
uniform vec3 hit;
uniform vec3 ring;
float card(vec3 ray, vec3 center, vec2 size, float feather){
  vec3 l=normalize(center),rt=normalize(cross(l,vec3(0,1,0))),up=cross(rt,l);
  float facing=dot(l,ray);
  vec2 p=vec2(dot(ray,rt),dot(ray,up))/max(.001,facing);
  vec2 d=abs(p)-size;
  return (1.-smoothstep(-feather,feather,max(d.x,d.y)))*step(.02,facing);
}
vec3 studio(vec3 r,vec3 p){
  r=normalize(r-vec3(.025,.027,.022)*p);
  float h=r.y;
  float sky=smoothstep(-.1,.49,h);
  float phase=atan(r.x,r.z);
  float vertical=.13*sin(phase*5.1+.4)+.075*sin(phase*12.)+.056*cos(phase*16.);
  vec3 low=vec3(.118,.088,.125)+vec3(.4,.27,.21)*(vertical+.16);
  vec3 high=mix(vec3(.245,.265,.385),vec3(.78,.765,.82),smoothstep(-.75,.88,.66*r.y-.76*r.x+.19*r.z));
  high*=.6+.28*abs(r.x)+.21*pow(abs(r.y),2.);
  vec3 col=mix(low,high,sky);
  col+=vec3(.19,.145,.125)*exp(-27.*sq(h-.12))*(.58+.42*sin(phase*12.));
  col+=vec3(.273,.269,.29)*exp(-7.*sq(h-.48))*smoothstep(.23,.88,-r.z);
  col*=1.-.28*exp(-18.*sq(h-.7))*smoothstep(.08,.52,r.x);
  // White diffusion panels, black flags and a warm strip at the back.
  col+=vec3(.58,.56,.6)*card(r,vec3(-.46,.81,.6),vec2(.48,.243),.057);
  col+=vec3(.56,.55,.62)*card(r,vec3(.96,.78,.18),vec2(.27,.36),.062);
  col+=vec3(.81,.73,.76)*card(r,vec3(.0,.91,-.61),vec2(.54,.16),.065);
  col+=vec3(.9,.67,.57)*card(r,vec3(-1.,.28,-.41),vec2(.046,.38),.018);
  col+=vec3(.77,.84,.96)*card(r,vec3(-.86,.27,.45),vec2(.094,.41),.031);
  col+=vec3(.78,.69,.64)*card(r,vec3(.78,.13,-.68),vec2(.42,.058),.022);
  col+=vec3(.72,.75,.82)*card(r,vec3(.22,.21,1.),vec2(.27,.044),.029);
  col+=vec3(.65,.5,.47)*card(r,vec3(-.3,.14,1.),vec2(.038,.158),.015);
  col*=1.-vec3(.52,.48,.43)*card(r,vec3(.76,.52,.52),vec2(.118,.58),.125);
  col+=vec3(1.,.88,.68)*card(r,vec3(.47,.27,.97),vec2(.026,.17),.016);
  col+=vec3(1.,.83,.63)*card(r,vec3(-.86,.15,-.12),vec2(.021,.22),.022);
  col+=vec3(.47,.46,.53)*card(r,vec3(1.,.08,-.19),vec2(.031,.34),.02);
  col+=vec3(.4,.41,.48)*card(r,vec3(.33,.034,-1.),vec2(.19,.032),.018);
  col*=1.-.32*card(r,vec3(-.45,.23,.65),vec2(.07,.18),.052);
  col+=.13*pow(max(0.,dot(r,normalize(vec3(-.5,.87,.35)))),12.);
  // The floor occupies the lower hemisphere. Blur rapidly towards the horizon.
  float distanceToTable=min(14.,max(.0,p.y)/max(.065,-h));
  vec2 groundHit=p.xz+r.xz*distanceToTable;
  vec3 bounced=cloth(groundHit,.035+.026*distanceToTable);
  bounced*=.52+.43*abs(h);
  bounced+=vec3(.071,.046,.077);
  bounced=mix(bounced,vec3(.54,.43,.49),.65*occ((groundHit-offset)/extent));
  bounced*=.78+.23*smoothstep(.0,.5,-h);
  bounced+=vec3(.19,.15,.14)*card(r,vec3(.1,-.42,1.),vec2(.55,.019),.027);
  col=mix(col,bounced,1.-smoothstep(-.34,-.075,h));
  return col;
}
void main(){
  vec3 n=normalize(N);
  if(type<.5){
    vec2 w=P.xz;
    float d=length(w-ring.xy);
    float rip=sin(21.*d-11.*time)*.048*ring.z*exp(-1.77*d);
    float tap=length(w-hit.xy),tt=time-hit.z;
    float tapWave=.115*exp(-5.*sq(tap-tt*2.9))*sin(16.*tap-tt*25.)*(1.-smoothstep(.0,1.22,tt));
    n.xz+=(w-ring.xy)/(d+.01)*rip+(w-hit.xy)/(tap+.01)*tapWave;
    n.xz+=.008*vec2(sin(w.x*6.2+w.y*5.+time*3.),cos(w.x*5.-w.y*3.8+time*2.6));
    n=normalize(n);
  }
  vec3 viewer=normalize(eyeDir*15.-P);
  vec3 r=reflect(-viewer,n);
  vec3 col=studio(r,P);
  if(type<.5 && P.y>.28){
    float front=pow(max(.0,n.z),7.);
    float strip=smoothstep(.24,.83,P.y)*front;
    col=mix(col,col*.51+vec3(.4,.39,.436),strip*.83);
  }
  if(type<.5){
    // Approximate the reflected pitcher in liquid using its curved belly.
    vec3 q=bowl-P;
    float t=dot(q,r);
    vec3 dif=t*r-q;
    float disc=1.07-dot(dif,dif);
    if(t>0.&&disc>0.){
      vec3 normal=normalize(dif-sqrt(disc)*r);
      col=mix(col,.84*studio(reflect(r,normal),bowl+normal),smoothstep(0.,.093,disc));
    }
    col*=.64+.36*smoothstep(0.,.147,P.y);
  }
  if(type>1.5&&type<2.5){
    col=mix(col,vec3(.21,.194,.22),smoothstep(-.42,.2,-r.y)*.83);
    col*=.53+.21*smoothstep(.5,1.,n.y);
  }
  if(type>2.5)col=col*vec3(.88,.84,.93)+vec3(.019,.012,.02);
  float fres=pow(1.-clamp(abs(dot(n,viewer)),.0,1.),4.);
  col+=fres*.094;
  gl_FragColor=vec4(col+.014*grain(gl_FragCoord.xy),1.);
}`;

export function studio(){
  const val=value=>({value});
  let u={bright:val(new T.Vector3(1.,.38,.649)),dark:val(new T.Vector3(.858,.053,.185)),
    wake:val(new T.Vector3()),eyeDir:val(new T.Vector3()),bowl:val(new T.Vector3()),time:val(0),ring:val(new T.Vector3()),
    extent:val(new T.Vector2()),offset:val(new T.Vector2()),occlusion:val(null),
    hit:val(new T.Vector3(0,0,-20)),viewSize:val(new T.Vector2())};
  const material=type=>new T.ShaderMaterial({vertexShader:vert,fragmentShader:metal,
    side:T.DoubleSide,uniforms:{...u,type:val(type)}});
  return {u,chrome:material(1),liquid:material(0),inside:material(2),well:material(3),
    cloth:new T.ShaderMaterial({uniforms:u,vertexShader:vert,fragmentShader:ground})};
}
