import * as T from './lib/three.module.min.js';
const v=value=>({value});
const vertex=`
varying vec3 P,N,Q;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=normalize(mat3(modelMatrix)*normal);
  Q=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const common=`
varying vec3 P,N,Q;
uniform vec3 dye,paper;
uniform float time,key,fill,exposure,showGrid,rough,coat,transmission,ior,thickness,metal;
uniform vec4 eye0,eye1,eye2;
uniform vec4 footprint;
uniform float turn;
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float grain(){return hash(gl_FragCoord.xy)-.5;}
float grid(vec2 p){
  vec2 st=mat2(.9613,.2756,-.2756,.9613)*p/.515;
  vec2 fw=max(vec2(.001),fwidth(st));
  vec2 a=abs(fract(st-.5)-.5);
  vec2 l=1.-smoothstep(vec2(.0),fw*1.06+.002,a);
  return max(l.x,l.y)*showGrid;
}
float card(vec3 ray, vec3 spot, vec2 halfSize, float blur){
  vec3 z=normalize(spot),x=normalize(cross(z,vec3(0,1,0))),y=cross(x,z);
  float v=dot(ray,z);
  vec2 p=abs(vec2(dot(ray,x),dot(ray,y))/max(.01,v))-halfSize;
  float d=length(max(p,0.))+min(max(p.x,p.y),0.);
  return (1.-smoothstep(-blur,blur,d))*step(.0,v);
}
vec3 lights(vec3 r,float blur){
  float a=card(r,vec3(-.7,1.,.6),vec2(.47,.173),blur);
  float b=card(r,vec3(-.94,.27,-.17),vec2(.065,.58),blur);
  float c=card(r,vec3(.87,.67,-.54),vec2(.188,.64),blur);
  float d=card(r,vec3(.13,.89,-.85),vec2(.6,.058),blur);
  float e=card(r,vec3(.66,.23,.81),vec2(.049,.27),blur);
  return vec3(1.,.96,.91)*(a+1.22*b+.73*d)+vec3(.84,.92,1.)*(.86*c+.4*e);
}
`;
const floor=common+`
uniform sampler2D contact;
void main(){
  vec2 p=(P.xz-footprint.xy)/footprint.z;
  float h=footprint.w;
  float d=length(p);
  vec2 foot=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p;
  float base=pow(pow(abs(foot.x),4.2)+pow(abs(foot.y),4.2),.238);
  float diffuse=exp(-.75*dot(p-vec2(.38,-.18),p-vec2(.38,-.18)));
  vec2 drop=(p-vec2(.79+.42*h,-.4-.24*h))*vec2(.72,1.);
  float shade=exp(-1.03*pow(dot(drop,drop),1.37));
  float cusp=length(drop+vec2(.04*sin(9.*drop.y),.063*sin(7.*drop.x+time*1.6)));
  float film=exp(-2.1*h);
  float ambient=exp(-6.*max(.0,base-.91));
  float caustic=(.38*exp(-sq((cusp-.72)*5.))+.32*shade+.24*exp(-sq((cusp-.55)*9.)))*smoothstep(.33,1.68,p.x)*film;
  float shine=exp(-5.*sq(p.x-.06)-.9*sq(p.y-1.01))*film;
  vec3 col=paper*(1.-.041*smoothstep(1.,10.,length(P.xz)));
  col*=1.-grid(P.xz)*.115*(1.-smoothstep(4.,14.,d));
  col=mix(col,col*vec3(.36,.28,.35),(.25*diffuse+.245*shade)/(1.+h));
  col=mix(col,dye*(.91+caustic*.55),(.29*shade+.43*caustic+.26*shine)*transmission);
  col*=1.-ambient*.28*film;
  vec2 uv=P.xz/5.+.5;
  float touch=texture2D(contact,uv).r*.44;
  for(int j=0;j<6;j++){float a=float(j)*1.0472;touch+=.093*texture2D(contact,uv+vec2(cos(a),sin(a))*.013).r;}
  col*=1.-vec3(.65,.86,.87)*touch;
  col+=grain()*.018;
  gl_FragColor=vec4(col,1.);
}`;
const jelly=common+`
uniform float strand;
#ifdef ELASTIC
 varying float pull;
#else
 const float pull=0.;
#endif
uniform vec4 touch;
float socket(vec4 eye){return exp(-2.6*sq(length(P-eye.xyz)/max(eye.w,.001)))*step(.001,eye.w);}
void main(){
  vec3 v=normalize(cameraPosition-P);
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  float t=dot(P-touch.xyz,P-touch.xyz);
  vec3 rip=(P-touch.xyz)*sin(23.*sqrt(t)-touch.w*24.)*exp(-t*.84-touch.w*3.1);
  n=normalize(n+.14*rip+.013*vec3(sin(6.*Q.z+5.*Q.y+time),cos(6.*Q.x+4.*Q.z+time),sin(5.*Q.x-5.*Q.y-time)));
  vec3 r=reflect(-v,n),inside=refract(-v,n,1./max(1.,ior));
  float facing=clamp(dot(n,v),0.,1.);
  float fres=pow(1.-facing,3.);
  vec3 L=normalize(vec3(-.76,1.,.53));
  float lambert=.5+.5*dot(n,L);
  float y=clamp(Q.y*.5+.5,0.,1.);
  float side=clamp(.5+.5*n.x,0.,1.);
  float band=sin(8.*inside.x+3.*inside.z+3.*Q.y+time*.22)*sin(6.*inside.y+3.*inside.x);
  vec2 floorHit=P.xz+inside.xz*min(4.,max(.0,P.y)/max(.2,-inside.y));
  vec2 g=abs(fract((mat2(.9613,.2756,-.2756,.9613)*floorHit)/.515-.5)-.5);
  float lines=(1.-smoothstep(.0,.048+.061*rough,min(g.x,g.y)))*showGrid*(1.-pull);
  vec3 hue=dye/max(.01,max(max(dye.r,dye.g),dye.b));
  vec3 gel=mix(pow(max(hue,vec3(.001)),vec3(2.5)),hue,.24);
  float optical=clamp((thickness-.2)/3.3,0.,1.);
  float depth=clamp(.3+.53*side+.26*optical-.4*lambert+.10*band,0.,1.);
  vec3 tint=mix(dye,gel,transmission*.8);
  vec3 col=tint*(.2+.78*lambert+.12*y+.045*band);
  vec3 scattering=mix(vec3(1.,.39,.032),hue,.35);
  if(hue.r<hue.g||hue.r<hue.b)scattering=mix(sqrt(hue),vec3(.28,1.,.87),.32);
  float core=smoothstep(.03,.55,facing)*(.36+.64*lambert);
  vec3 wine=mix(gel*.33,vec3(.34,.004,.052),smoothstep(.25,.7,hue.r-hue.g)*.82);
  vec3 syrup=mix(wine,hue,clamp(.98-depth*.99,0.,1.));
  syrup+=scattering*(.21*core+.088*max(0.,band));
  syrup+=scattering*(.72*exp(-sq((Q.y+.73+.039*band+.09*n.x)*6.))+.28*exp(-sq((facing-.4)*6.)));
  syrup*=1.-.1*lines*(1.-rough)*smoothstep(.14,.48,facing);
  float edge=exp(-sq((facing-.276)*7.))*(1.-.84*pull);
  syrup=mix(syrup,wine,.68*edge);
  float rim=smoothstep(.79,1.,abs(Q.x))*(1.-smoothstep(.38,.94,abs(n.y)));
  syrup=mix(syrup,wine,.28*rim);
  syrup+=scattering*.33*exp(-sq((Q.y+.85+band*.036)*23.));
  syrup+=vec3(.49,.31,.18)*exp(-sq((Q.y-.86+.047*band)*12.))*smoothstep(.1,.82,facing);
  syrup+=vec3(.25,.11,.11)*max(0.,n.y)*y;
  syrup=mix(syrup,paper*(.92-.19*lines),clamp((transmission-.83)*3.7,0.,.65));
  col=mix(col,syrup,transmission);
  float smoothness=1.-rough;
  vec3 studio=lights(r,.016+rough*.39);
  vec3 backlight=lights(inside,.097+rough*.34);
  vec3 spec=studio*(.26+.74*smoothness)*(.1+.86*coat);
  float hot=pow(max(.0,dot(r,L)),mix(7.,120.,smoothness));
  float halo=pow(max(.0,dot(r,L)),8.);
  vec3 steel=vec3(.13)+vec3(.78,.75,.78)*smoothstep(-.04,.12,r.y)+vec3(.38)*(1.-smoothstep(-.52,-.13,r.y));
  steel*=.51+.39*cos(6.*r.y+.8*r.x);
  steel+=.2*paper*(1.-.36*lines);
  col=mix(col,steel*mix(vec3(1.),hue,.5),metal);
  col*=.13+.39*fill+.48*key;
  col+=vec3(1.,.95,.98)*(.21*halo+.65*hot)*key*(.13+.87*coat);
  col+=spec*key*(.43+.7*fres+.22*max(0.,n.y));
  col+=vec3(1.,.92,.91)*card(r,vec3(.2,.42,-.66),vec2(.47,.09),.025+rough*.23)*.47*coat;
  col+=vec3(.96,.55,.47)*card(r,vec3(-.86,.5,.01),vec2(.17,.61),.32)*.24*coat;
  col+=backlight*hue*.21*transmission;
  col+=fres*(vec3(.39)+.48*paper)*(.15+.85*coat);
  col*=1.-.66*exp(-max(.0,P.y)*7.);
  float ao=max(socket(eye0),max(socket(eye1),socket(eye2)));
  col*=1.-ao*(1.-strand)*.86;
  col*=1.-.16*(1.-facing);
  col=col*exposure+grain()*.016;
  gl_FragColor=vec4(col,1.);
}`;
const eye=common+`
uniform vec3 gaze;
uniform float pupil;
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
  vec3 l=normalize(vec3(-.6,.87,.55));
  float bright=dot(n,l);
  float f=clamp(dot(n,v),.0,1.);
  float d=length(n-normalize(gaze));
  float mask=1.-smoothstep(pupil-.013,pupil+.013,d);
  vec3 col=mix(vec3(.71,.49,.45)*.52+.24*dye,vec3(1.,.988,.926),smoothstep(-.84,.42,bright));
  col=mix(col,vec3(1.,.98,.91),f*.43);
  col*=.66+.34*smoothstep(-.21,.36,n.z);
  vec3 dark=vec3(.019,.014,.025)+vec3(.096,.083,.125)*max(.0,n.y);
  col=mix(col,dark,mask);
  float glint=pow(max(.0,dot(r,normalize(vec3(-.43,.74,.86)))),68.);
  float dot2=pow(max(.0,dot(r,normalize(vec3(.02,.79,.93)))),220.);
  col+=vec3(1.)*(glint*2.6+dot2*1.65)+lights(r,.062)*(.085+.08*mask);
  col+=.09*pow(1.-f,2.);
  gl_FragColor=vec4(col,1.);
}`;
export function studio(){
  const u={dye:v(new T.Vector3()),paper:v(new T.Vector3()),time:v(0),
    key:v(1),fill:v(1),exposure:v(1),showGrid:v(1),rough:v(.09),coat:v(1),transmission:v(.85),ior:v(1.42),thickness:v(1.8),metal:v(0),
    turn:v(0),contact:v(null),footprint:v(new T.Vector4(0,0,1,0)),touch:v(new T.Vector4(0,0,0,10)),
    eye0:v(new T.Vector4(0,0,0,0)),eye1:v(new T.Vector4(0,0,0,0)),eye2:v(new T.Vector4(0,0,0,0))};
  const mat=(fragmentShader,extra={})=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader,uniforms:{...u,...extra}});
  const shell=mat(jelly,{strand:v(0)}),tendon=mat(jelly,{strand:v(1)});
  tendon.side=T.DoubleSide;
  shell.defines={ELASTIC:1};
  shell.vertexShader='attribute float strain; varying float pull;\n'+vertex.replace('Q=position;', 'Q=position;pull=strain;');
  const table=mat(floor);
  const rgb=c=>new T.Color(c).convertLinearToSRGB();
  const pupil=()=>mat(eye,{gaze:v(new T.Vector3(0,0,1)),pupil:v(.55)});
  function sync(c){
    u.dye.value.set(...rgb(c.color).toArray());
    u.paper.value.set(...rgb(c.background).toArray());
    u.key.value=c.light/3.5;u.fill.value=c.fill/2;u.exposure.value=c.exposure/1.15;
    u.showGrid.value=+c.grid;u.rough.value=c.roughness;u.coat.value=c.clearcoat;
    u.transmission.value=c.transmission;u.ior.value=c.ior;u.thickness.value=c.thickness;
    u.metal.value=c.metalness;shell.wireframe=c.wireframe;
  }
  return {u,shell,tendon,pupil,table,sync};
}

// Microbubbles sampled once in material space. They travel with their own
// patches of skin. Tangential bubbles fade before crossing the silhouette.
export function bubbles(mesh,skin,u){
  const g=new T.BufferGeometry(),count=780,positions=new Float32Array(count*3);
  const radii=new Float32Array(count),ids=[];
  let seed=74;
  function next(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let i=0;i<count;i++){
    ids.push(Math.floor(next()*skin.pos.count));
    radii[i]=.006+.009*next()+.038*next()**7;
  }
  const xyz=new T.BufferAttribute(positions,3);
  g.setAttribute('position',xyz);g.setAttribute('size',new T.BufferAttribute(radii,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{...u,px:v(1)},
    vertexShader:`
    attribute float size;uniform float px;
    varying float weight;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*normal);
      weight=smoothstep(.16,.58,dot(n,normalize(-p.xyz)));
      gl_Position=projectionMatrix*p;
      gl_Position.z-=.00012*gl_Position.w;
      gl_PointSize=max(1.2,size*px);
    }`,
    fragmentShader:`
    varying float weight;
    uniform float transmission;
    void main(){
      vec2 q=2.*gl_PointCoord-1.;
      float d=length(q);
      if(d>1.)discard;
      float spark=exp(-14.*dot(q+vec2(.32,.48),q+vec2(.32,.48)));
      float lens=exp(-5.*dot(q-vec2(.12,.56),q-vec2(.12,.56)));
      float edge=smoothstep(.48,.89,d);
      vec3 col=mix(vec3(.22,.03,.04),vec3(1.,.95,.86),min(1.,1.8*spark+1.4*lens));
      gl_FragColor=vec4(col,(.062+.43*edge+.81*spark+.58*lens)*weight*transmission*(1.-smoothstep(.73,1.,d)));
    }`});
  const points=new T.Points(g,m);
  points.renderOrder=2;points.frustumCulled=false;
  mesh.add(points);
  const normals=new T.BufferAttribute(new Float32Array(count*3),3);g.setAttribute('normal',normals);
  return pixels=>{
    points.visible=u.transmission.value>.1&&!mesh.material.wireframe;
    if(!points.visible)return;
    m.uniforms.px.value=pixels;
    const n=skin.geometry.attributes.normal;
    for(let i=0;i<count;i++){
      const j=ids[i];
      xyz.setXYZ(i,skin.pos.getX(j),skin.pos.getY(j),skin.pos.getZ(j));
      normals.setXYZ(i,n.getX(j),n.getY(j),n.getZ(j));
    }
    xyz.needsUpdate=normals.needsUpdate=true;
  };
}

// Splat the lower skin into a small, filtered floor-contact map. Unlike the
// broad light falloff this responds to individual ears, feet and local dents.
export function contacts(mesh,skin,uniforms){
  const n=112,span=5,data=new Uint8Array(n*n);
  const map=new T.DataTexture(data,n,n,T.RedFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  uniforms.contact.value=map;
  const radial=[];
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
    if(i*i+j*j<11)radial.push([i+j*n,Math.exp(-.19*(i*i+j*j))]);
  }
  return ()=>{
    const v=skin.pos.array,m=mesh.matrixWorld.elements;
    data.fill(0);
    for(let i=0;i<v.length;i+=3){
      const x=v[i],y=v[i+1],z=v[i+2];
      const h=x*m[1]+y*m[5]+z*m[9]+m[13];
      if(h>.58)continue;
      const u=Math.floor((.5+(x*m[0]+y*m[4]+z*m[8]+m[12])/span)*n);
      const w=Math.floor((.5+(x*m[2]+y*m[6]+z*m[10]+m[14])/span)*n);
      if(u<4||w<4||u>=n-4||w>=n-4)continue;
      const k=u+w*n,a=Math.exp(-h*7.8)*255;
      for(let j=0;j<radial.length;j++){
        const index=k+radial[j][0];
        data[index]=Math.max(data[index],a*radial[j][1]);
      }
    }
    map.needsUpdate=true;
  };
}
