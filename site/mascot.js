import * as T from './play/jelly-lab/lib/three.module.min.js'
import {Jelly,clamp,feels} from './spring.js?v=compact3'
import {surface} from './skin.js'
const {PI,sin,cos,sqrt,hypot,min,max,exp,abs}=Math
const V=T.Vector3

const vertex=`
varying vec3 P,N,Q;
attribute vec3 rest;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  Q=rest;
  N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fragment=`
varying vec3 P,N,Q;
uniform vec3 coat;

float sq(float x){return x*x;}
float box(vec3 r,vec3 d,vec2 size,float edge,float a){
  d=normalize(d);
  vec3 x=normalize(cross(d,vec3(0,1,0))),y=cross(d,x);
  float b=dot(r,d);
  vec2 p=vec2(dot(r,x),dot(r,y))/max(.001,b);
  p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  vec2 q=abs(p)-size+.035;
  float dist=min(max(q.x,q.y),0.)+length(max(q,0.))-.035;
  return (1.-smoothstep(-edge,edge,dist))*step(0.,b);
}
vec3 studio(vec3 r,vec3 n){
  float a=atan(r.z,r.x);
  float y=r.y+.156*r.x-.16*r.z+.045*sin(3.*a+.7);
  vec3 sky=mix(vec3(.26,.26,.32),vec3(.998,.987,1.),smoothstep(-.06,.87,y-.32*r.x));
  vec3 ground=mix(vec3(.136,.126,.172),vec3(.81,.757,.958),smoothstep(.11,.65,-y));
  ground*=.98-.36*exp(-sq((y+.94)*5.6));
  vec3 c=mix(ground,sky,smoothstep(-.12,.17,y));
  c+=vec3(.117,.083,.162)*sin(a*7.)*exp(-sq((y-.02)*5.));
  c=mix(c,vec3(.048,.044,.08),.96*exp(-sq((y-.055)*5.1))*(.71+.29*sin(4.*a)));
  c+=vec3(.66,.59,.59)*exp(-sq((y+.21)*13.))*smoothstep(.16,.6,r.x);
  c+=vec3(.97,.96,.98)*box(r,vec3(-.33,.8,.68),vec2(.83,.212),.046,-.15);
  c+=vec3(.93,.93,.98)*box(r,vec3(.14,.82,-.69),vec2(.83,.148),.058,-.21);
  c+=vec3(.88,.865,.822)*box(r,vec3(-.92,.14,.12),vec2(.081,.65),.033,.12);
  c+=vec3(.8,.86,1.)*box(r,vec3(.93,.26,.66),vec2(.088,.58),.056,.13);
  c+=vec3(.76,.78,.85)*box(r,vec3(.75,.38,-.35),vec2(.208,.73),.118,.16);
  c+=vec3(.45,.43,.38)*box(r,vec3(-.85,-.24,-.5),vec2(.22,.21),.038,-.055);
  c+=vec3(.46,.50,.55)*box(r,vec3(-.1,-.51,.76),vec2(.54,.032),.038,-.094);
  c+=vec3(.77,.72,.73)*box(r,vec3(.05,.21,.95),vec2(.28,.015),.016,.04);
  c*=1.-.88*box(r,vec3(-.62,.36,-.68),vec2(.194,.51),.15,.32);
  c*=1.-.87*box(r,vec3(.58,.45,.78),vec2(.18,.65),.085,-.39);
  c+=vec3(.61,.56,.56)*box(r,vec3(-.62,.52,.84),vec2(.04,.55),.032,.24);
  return c;
}
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  vec3 r=normalize(reflect(-v,n)-P*.062);
  float nv=clamp(dot(n,v),0.,1.),fr=pow(1.-nv,3.1);
  float lit=dot(n,normalize(vec3(-.56,.83,.61)));
  vec3 metal=studio(r,n);
  float g=0.5+0.5*lit;
  vec3 acid=mix(vec3(.53,.27,.012),vec3(1.,.89,.012),smoothstep(-.04,.53,g));
  acid=mix(acid,vec3(1.,1.,.41),smoothstep(.66,1.,g));
  vec3 pink=mix(vec3(.63,.005,.102),vec3(1.,.095,.4),smoothstep(-.09,.71,g));
  pink+=vec3(.09,.29,.27)*g*g;
  vec3 glaze=pow(max(vec3(.0),metal-.78),vec3(1.4));
  float skittles=coat.z/max(.001,coat.z+coat.y);
  vec3 plastic=mix(pink,acid,skittles)+.51*glaze+.26*fr;
  plastic+=vec3(.11,.013,.05)*pow(1.-nv,1.3)*(1.-skittles);
  vec3 col=coat.x*metal+(1.-coat.x)*plastic;
  float occ=exp(-9.*sq(length(vec3(abs(Q.x)-.235,Q.y-.105,Q.z-.51))));
  float smile=length(vec2(Q.x,Q.y-.075))-.4;
  float line=exp(-88.*sq(smile))*smoothstep(.15,.265,-Q.y)*step(0.,Q.z);
  col*=1.-.52*occ-.24*line;
  col+=fr*.135+vec3(.135,.144,.165)*pow(max(.0,dot(r,normalize(vec3(-.1,.95,.43)))),28.);
  col+=.008*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(col,1.);
}`
const eyeVertex=`
varying vec3 n,view;
void main(){
 n=normalize(normalMatrix*normal);
 vec4 pos=modelViewMatrix*vec4(position,1.);
 view=-pos.xyz;gl_Position=projectionMatrix*pos;
}`
const eyeFrag=`
varying vec3 n,view;
uniform vec2 gaze;
uniform float smile;
void main(){
 vec3 m=normalize(n);
 vec3 r=reflect(-normalize(view),m);
 float y=dot(m,normalize(vec3(-.46,.73,.55)));
 vec3 white=mix(vec3(.54,.495,.635),vec3(1.),smoothstep(-.92,.43,y));
 white*=1.-.17*pow(1.-max(.0,m.z),4.);
 float pupil=length((m.xy-gaze)*vec2(.96,1.12));
 float d=smoothstep(.534,.558,pupil);
 vec3 black=vec3(.043,.037,.054)+.077*max(0.,r.y)*smoothstep(.3,1.,m.y);
 vec3 color=mix(black,white,d*(1.-smile));
 color+=vec3(.075)*pow(max(0.,dot(r,normalize(vec3(-.56,.65,.66)))),10.);
 if(smile<.5){
   color+=1.-smoothstep(.084,.108,length(m.xy-gaze-vec2(-.142,.195)));
   color+=.94*(1.-smoothstep(.033,.05,length(m.xy-gaze-vec2(.058,.285))));
 }
 gl_FragColor=vec4(color,1.);
}`
export function build(canvas){
  const ctx=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(!ctx)return
  const renderer=new T.WebGLRenderer({canvas,context:ctx,alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.1,40)
  camera.position.z=7.52;camera.updateMatrixWorld()
  const root=new T.Group(),face=new T.Group(),skin=surface(),toy=new Jelly()
  scene.add(root);root.add(face)
  const shade=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{coat:{value:new V(1,0,0)}}})
  const mesh=new T.Mesh(skin.geo,shade)
  root.add(mesh);toy.step(0)
  const gaze=new T.Vector2(-.14,.014)
  const eyeMat=(smile=0)=>new T.ShaderMaterial({vertexShader:eyeVertex,fragmentShader:eyeFrag,uniforms:{gaze:{value:gaze},smile:{value:smile}}})
  const sphere=new T.SphereGeometry(1,56,44)
  const eyes=[]
  for(const d of [-1,1]){
    const m=new T.Mesh(sphere,eyeMat())
    m.position.set(.222*d,.146,.555)
    eyes.push(m);face.add(m)
  }
  const grin=new T.Group();face.add(grin)
  const lips=eyeMat(1),path=new T.CatmullRomCurve3(Array.from({length:25},(_,i)=>{
    const x=(i/24-.5)*.59,y=-.33+1.32*x*x
    return new V(x,y,.535*sqrt(1-(x*x+y*y)/.72**2)+.006)
  }))
  const mouth=new T.Mesh(new T.TubeGeometry(path,48,.041,14,false),lips)
  grin.add(mouth)
  for(const u of [0,1]){
    const tip=new T.Mesh(sphere,lips);tip.scale.setScalar(.041)
    tip.position.copy(path.getPoint(u));grin.add(tip)
  }
  const motion=matchMedia('(prefers-reduced-motion:reduce)')
  const ray=new T.Raycaster(),mouse=new T.Vector2(),look=new T.Vector2(),aim=new T.Vector2(-.16,.024)
  const mats=[new V(1,0,0),new V(0,1,0),new V(0,0,1)]
  const parent=canvas.closest('.portrait'),shadow=parent.querySelector('.shadow')
  const pad=1.42,half=7.52*Math.tan(29*PI/360)*pad
  camera.fov=Math.atan(half/7.52)*360/PI
  const catcher=parent.querySelector('.grip'),area=catcher.querySelector('path')
  const world=new T.Matrix4(),inv=new T.Quaternion(),stretch=new V(),project=new V()
  const follow=new T.Vector2(),coat=shade.uniforms.coat.value
  let visible=true,paused=false,contextLost=false,showing=0,raf=0,last=0,t=0,blink=2.5
  let hold=null,moving=true,quality=0,fade=0,wink=0,turn=0
  const narrow=matchMedia('(max-width:760px)')
  const compact=()=>narrow.matches&&document.documentElement.dataset.layout==='compact'
  let offsetX=0,offsetY=0
  const initial=canvas.getAttribute('aria-label')
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    renderer.setPixelRatio(min(1.8,window.devicePixelRatio||1,1632/w))
    renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.updateProjectionMatrix();invalidate()
  }
  function point(e){
    const b=canvas.getBoundingClientRect()
    mouse.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2)
    // Raycasting is relative to the moving canvas. Pointer deltas must stay
    // in the fixed frame of the header, including after a direction reversal.
    return [mouse.x*half+offsetX,mouse.y*half+offsetY]
  }
  function grip(x,y,time){
    // Map hits back to the resting skin. A near miss within the outside
    // stroke still grabs the edge instead of discarding the gesture.
    ray.setFromCamera(mouse,camera)
    const hit=ray.intersectObject(mesh,false)[0]
    let q
    if(hit){
      const {a,b,c}=hit.face
      q=new V().fromBufferAttribute(skin.coord,a).add(project.fromBufferAttribute(skin.coord,b)).add(project.fromBufferAttribute(skin.coord,c)).multiplyScalar(1/3)
    }else{
      q=root.worldToLocal(new V(x-offsetX,y-offsetY,0))
    }
    const len=hypot(q.x,q.y)
    skin.remember();fade=1
    toy.grab(x,y,time,len>.01?[q.x/len,q.y/len]:[0,1],len<(compact()?.63:.53),compact())
  }
  // Short, unlabelled bursts use the same four-point glints as the poster.
  function glints(x,y,n=5){
    if(motion.matches||!parent.animate)return
    const rect=parent.getBoundingClientRect()
    for(let j=0;j<n;j++){
      const el=document.createElement('span'),a=2*PI*j/n+.28+turn*.24
      const size=clamp(rect.width*.034,12,29)*(j%2?.69:1)
      el.className='fleck'
      el.style.cssText='left:'+(x-rect.left)+'px;top:'+(y-rect.top)+'px;width:'+size+'px;color:'+(j%2?'white':'var(--ink)')
      parent.append(el)
      const r=min(110,rect.width*.15)*(j%2?.73:1)
      const fly=m=>'translate(-50%,-50%) translate('+cos(a)*r*m+'px,'+sin(a)*r*m+'px) rotate('+m*125+'deg)'
      el.animate([{transform:fly(.15)+' scale(.02)'},{transform:fly(.62)+' scale(1.1)',offset:.28},{transform:fly(1)+' scale(0)'}],{duration:420+j*32,easing:'cubic-bezier(.2,.62,.35,1)'}).finished.then(()=>el.remove(),()=>el.remove())
    }
  }
  function end(e){
    if(!hold||e.pointerId!==hold.id)return
    const old=hold;hold=null
    const up=e.type==='pointerup'
    if(up){
      const [x,y]=point(e)
      if(x!==old.x||y!==old.y)toy.move(x,y,e.timeStamp)
      const d=toy.active.drag
      if(d<.033){turn++;wink=.31}
      if(d<.033||d>.25)glints(e.clientX,e.clientY,showing===2?8:5)
    }
    toy.drop(e.timeStamp,!up)
    if(area.hasPointerCapture(old.id))area.releasePointerCapture(old.id)
    parent.classList.remove('pulling');invalidate()
  }
  function cancel(){
    if(hold)end({pointerId:hold.id,timeStamp:performance.now(),type:'cancel'})
  }
  function down(e){
    if(hold||paused||contextLost||e.button!==0||e.isPrimary===false)return
    e.preventDefault()
    const [x,y]=point(e)
    area.setPointerCapture(e.pointerId);hold={id:e.pointerId,x,y}
    grip(x,y,e.timeStamp)
    parent.classList.add('pulling','tried')
    blink=.52;invalidate()
  }
  function watch(e){
    if(!visible||paused||hold&&e.pointerId!==hold.id)return
    const [x,y]=point(e)
    aim.set(x*.145,y*.13).clampLength(0,.23)
    look.set(clamp(x*.145,-.18,.21),clamp(-y*.115,-.18,.16))
    if(hold){hold.x=x;hold.y=y;toy.move(x,y,e.timeStamp)}
    invalidate()
  }
  function invalidate(){
    if(!raf&&visible&&!paused&&!contextLost&&!document.hidden)raf=requestAnimationFrame(draw)
  }
  function draw(now){
    raf=0
    if(!visible||paused||contextLost||document.hidden)return
    const dt=last?min(.075,(now-last)*.001):.017;last=now
    if(!motion.matches)t+=dt
    toy.step(dt)
    const changing=coat.distanceTo(mats[showing])>.0001
    if(changing){
      coat.lerp(mats[showing],motion.matches?1:1-exp(-dt*9.7))
      if(coat.distanceTo(mats[showing])<.0001)coat.copy(mats[showing])
    }
    const f=1-exp(-dt*6)
    if(!hold){follow.lerp(look,f)}
    gaze.lerp(aim,1-exp(-dt*13))
    const bob=sin(t*1.65)*.044,press=toy.press.x
    const angle=feels.reduce((sum,item,i)=>sum+item.turn*coat.getComponent(i),0)
    root.rotation.set(-.057+.073*sin(t*.8)+follow.y*.6,-.125+cos(t*.88)*.072+follow.x*.78,angle+.041*sin(t*1.18)+toy.twist.x)
    const bx=toy.body[0].x,by=toy.body[1].x
    // Slide the small drawing buffer with the body. The grip overlay follows
    // the same transform, leaving the full buffer available to the elastic edge.
    const mobile=compact()
    if(mobile||offsetX||offsetY){
      offsetX=mobile?bx:0;offsetY=mobile?by:0
      const dx=offsetX*50/half,dy=-offsetY*50/half
      const move=mobile?'translate('+dx+'%,'+dy+'%)':''
      canvas.style.transform=catcher.style.transform=move
    }
    root.position.set(.015+bx-offsetX,bob+.052+by-offsetY,0)
    root.scale.set(1+.16*press,1-.18*press,1)
    const active=toy.motion>1e-4||fade>0||changing
    if(moving||active||toy.active){
      // The pointer delta is in screen coordinates. Undo the mascot rotation
      // so even a diagonal pull lands underneath the original fingertip.
      stretch.set(toy.tip[0].x-bx,toy.tip[1].x-by,0)
      if(mobile)stretch.clampLength(0,1.02)
      stretch.applyQuaternion(inv.copy(root.quaternion).invert()).divide(root.scale)
      fade*=exp(-dt*21);if(fade<.0002)fade=0
      skin.deform(toy,coat,stretch,fade)
    }
    moving=active
    if(mobile)parent.classList.toggle('extended',!!hold||Math.abs(by)>.8)
    else parent.classList.remove('extended')
    const tension=min(1,stretch.length()),soft=1-coat.x
    face.position.set(0,0,.024*soft)
    grin.scale.x=1-.21*tension
    grin.position.y=-.017*tension
    blink-=dt;if(blink<0)blink=3.2+Math.random()*3
    wink=max(0,wink-dt)
    const lid=motion.matches?1:1-.948*max(0,1-abs(blink-.083)/.083)**1.32
    for(let i=0;i<2;i++){
      const closed=!motion.matches&&turn%2===i?min(1,wink*15,(.31-wink)*16):0
      eyes[i].scale.set(.229,.272*lid*(1-.95*closed)*(1+tension*.11),.195)
    }
    shadow.style.transform='translateX(calc(-50% + '+bx*26+'%)) scale('+clamp(1-bob-by*.29+press*.65,.7,1.25)+')'
    renderer.render(scene,camera)
    world.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(root.matrixWorld)
    area.setAttribute('d',skin.outline(world))
    if(!quality++){parent.classList.add('ready')}
    if(!motion.matches||moving||hold||gaze.distanceTo(aim)>.0004||!hold&&follow.distanceTo(look)>.0004)invalidate()
  }
  area.addEventListener('pointerdown',down)
  window.addEventListener('pointermove',watch,{passive:true})
  for(const event of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(event,end)
  area.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('keydown',e=>{
    if(e.key===' '||e.key==='Enter'){
      e.preventDefault()
      if(!e.repeat&&!hold){turn++;wink=.31;toy.pop(turn%2?1:-1);invalidate()}
    }
    if(e.key==='Escape')cancel()
  })
  window.addEventListener('blur',cancel)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();else invalidate()})
  motion.addEventListener('change',invalidate)
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)invalidate();else cancel()})
  io.observe(parent)
  new ResizeObserver(resize).observe(canvas);resize()
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();cancel();contextLost=true;parent.classList.remove('ready');parent.classList.add('flat')
  })
  canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;parent.classList.remove('flat');quality=0;resize()})
  return {
    finish(i){
      cancel()
      showing=i;toy.feel=feels[i]
      canvas.setAttribute('aria-label',i===0?initial:feels[i].name+(i===1?' heart':' star')+'. Drag to stretch or press Space to bounce.')
      if(!motion.matches)toy.pop(i===1?1:-1,.76)
      invalidate()
    },
    pause(is){paused=is;cancel();if(!is)invalidate()}
  }
}

