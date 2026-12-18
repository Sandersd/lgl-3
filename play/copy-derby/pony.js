// Slab-built porcelain, swept in the same 42 units/metre plane as runners.js.
// Each pony is one indexed, vertex-coloured draw. Rings reuse their topology
// while the spine, knees, fetlocks, head and locks move independently.
import * as THREE from './lib/three.module.min.js'
const {sin,cos,PI,sqrt,atan2,hypot,min,max}=Math, TAU=PI*2
const clamp=(x,a,b)=>min(b,max(a,x))
const palette=new Map()
function circle(n){
  if(!palette.has(n))palette.set(n,Array.from({length:n},(_,i)=>[cos(i*TAU/n),sin(i*TAU/n)]))
  return palette.get(n)
}
function hip(r,u){
  const dy=r.y+(r.g.curve+r.arch)*(1-u*u)+r.pitch*u
  return r.g.H-min(dy+r.fold*(u-.24),38*r.g.legs-10)
}
const rgb=c=>new THREE.Color(c)
export function makePony(runner,color='#2651da'){
  const root=new THREE.Group()
  const coat=rgb(color), dark=coat.clone().multiplyScalar(.6),hair=coat.clone().lerp(rgb('#221137'),.45).multiplyScalar(.65),
    hoof=rgb('#241c32'), white=rgb('#fff8dd'),
    brass=rgb('#ffb334'), black=rgb('#130f20')
  const mat=new THREE.MeshPhongMaterial({vertexColors:true,specular:0xc0d0f3,shininess:84})
  // Two studio strips seen in the glaze. View-space reflection leaves a
  // moving highlight on even a small figure in a distant outside lane.
  mat.onBeforeCompile=program=>{
    program.fragmentShader=program.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeP=normalize(vViewPosition);
      vec3 room=reflect(-eyeP,normal);
      float strip=length((room.xy-vec2(-.24,.85))/vec2(.55,.142));
      float softbox=length((room.xy-vec2(.92,.14))/vec2(.095,.49));
      float glaze=.56*exp(-strip*strip*1.5)*smoothstep(-.2,.6,room.z)
        +.4*exp(-softbox*softbox*1.8)*smoothstep(-.2,.6,-room.z)
        +.24*pow(1.-clamp(dot(normal,eyeP),0.,1.),4.);
      outgoingLight+=vec3(.87,.96,1.)*glaze;
      #include <opaque_fragment>`)
  }
  const geo=new THREE.BufferGeometry(),mesh=new THREE.Mesh(geo,mat)
  mesh.castShadow=true
  mesh.name='Derby porcelain'
  mesh.scale.setScalar(1/42)
  root.add(mesh)
  const ringX=new Float64Array(64),ringY=new Float64Array(64)
  let pos=[],colors=[],indices=[],normals=[],n=0,building=true
  // Tube sections are [x, y, z, planar radius, depth radius, colour, tangent].
  function sweep(pts,c=coat,N=10,cloth=false){
    const ring=circle(N),last=pts.length-1
    for(let i=0;i<=last;i++){
      const p=pts[i],before=pts[max(0,i-1)],after=pts[min(last,i+1)]
      let dx=after[0]-before[0],dy=after[1]-before[1]
      if(p[6]!=null){dx=cos(p[6]);dy=sin(p[6])}
      const mult=p[3]/(sqrt(dx*dx+dy*dy)||1)
      ringX[i]=-dy*mult;ringY[i]=dx*mult
    }
    for(let i=0;i<=last;i++){
      const p=pts[i],before=pts[max(0,i-1)],after=pts[min(last,i+1)]
      const xx=ringX[i],yy=ringY[i],dZ=p[4]??p[3]
      const x=after[0]-before[0],y=after[1]-before[1],z=after[2]-before[2]
      const du=ringX[min(i+1,last)]-ringX[max(i-1,0)],dv=ringY[min(i+1,last)]-ringY[max(i-1,0)],dw=(after[4]??after[3])-(before[4]??before[3])
      const col=p[5]??c
      for(let j=0;j<N;j++){
        const co=cloth?cos((j/(N-1)-.5)*3.94):ring[j][0],si=cloth?sin((j/(N-1)-.5)*3.94):ring[j][1]
        const k=3*n
        pos[k]=p[0]+xx*co;pos[k+1]=p[1]+yy*co;pos[k+2]=p[2]+dZ*si
        // Cross the tangent along each lock with its ellipse tangent.
        const ax=x+du*co,ay=y+dv*co,az=z+dw*si
        let nx=-si*yy*az-co*dZ*ay,ny=co*dZ*ax+si*xx*az,nz=si*(yy*ax-xx*ay)
        if(p[3]<.001){const sign=i===0?-1:1;nx=x*sign;ny=y*sign;nz=z*sign}
        const inv=1/(sqrt(nx*nx+ny*ny+nz*nz)||1)
        normals[k]=nx*inv;normals[k+1]=ny*inv;normals[k+2]=nz*inv
        if(building){
          const paint=cloth&&(j===0||j===N-1)?brass:col
          colors.push(paint.r,paint.g,paint.b)
          if(i<last&&(!cloth||j<N-1)){
            const b=j===N-1?n-N+1:n+1
            indices.push(n,b,n+N,b,b+N,n+N)
          }
        }
        n++
      }
    }
  }
  function orb(x,y,z,rx,ry,rz,c,N=8,rot=0){
    const pts=[]
    for(let i=0;i<=6;i++){
      const t=PI*(i/6-.5),u=rx*sin(t),v=cos(t)
      pts.push([x+u*cos(rot),y+u*sin(rot),z,ry*v,rz*v,c,rot])
    }
    sweep(pts,c,N)
  }
  function leg(r,f){
    const g=r.g,x=f.ax,y=hip(r,f.u),front=f.front?1:-1,s=f.side?1:-1
    const thin=clamp(1-(g.pairs-2)*.06,.62,1), w=thin*sqrt(g.bulk)
    const z=s*(6.25*sqrt(g.bulk)+.38*sin(4*f.u+TAU*r.phase))
    const dx=f.dx-1,dy=max(4,y+f.y-4.5),dist=hypot(dx,dy)
    const l=6*g.bulk+10.3*g.legs, reach=min(.97,dist/(g.H+4))
    const turn=(f.front ? .55:.69)*sqrt(max(.07,1-reach*reach))*1.45+.1
    const stifle=atan2(dx,dy)-front*turn
    const a=sin(stifle)*l,b=cos(stifle)*l
    const q=dx-a,v=dy-b,D=hypot(q,v)||.0001
    const lower=(g.H+3-l)*.5
    const k=front*sqrt(max((f.front?2.2:3.5)**2,lower*lower-.25*D*D))
    const A=x+a,B=y-b,C=A+q*.49+v*k/D,E=max(4.8,B-v*.49+q*k/D)
    const F=x+dx,G=4.5-f.y, theta=atan2(G-E,F-C)
    const toe=clamp((F-C)*.14,-1.6,1.5)*clamp(-f.y*.18,0,1)
    const unit=sqrt(thin),sock=(f.side===0)===(f.front||g.pairs===1)?white:coat
    const t=atan2(-b,a),R=(f.front?8.6:9.8)*w,start=n
    sweep([[x,y+10*w,z*.48,0,0,coat,-PI/2],
      [x,y+8*w,z*.68,R*.63,4.65*w,coat,-PI/2],
      [x,y+5.3*w,z*.76,R*.92,5.47*w,coat,-PI/2],
      [x,y+1*w,z*.92,R,6.18*w,coat,-PI/2],
      [x+a*.23,y-b*.23,z*.97,R*.97,5.88*w,coat,t*.55-PI*.225],
      [x+a*.55,y-b*.55,z,R*.77,4.7*w],
      [A,B,z,4.1*w,3.4*w],
      [A*.76+C*.24,B*.76+E*.24,z,3.9*w,2.9*w],
      [A*.24+C*.76,B*.24+E*.76,z,2.3*unit,1.8*unit],
      [C,E,z,2.47*unit,2.2*unit],
      [C*.84+F*.16,E*.84+G*.16,z,1.67*unit,1.45*unit,coat,theta],
      [C*.45+F*.55,E*.45+G*.55,z,1.36*unit,1.35*unit,coat,theta],
      [C*.43+F*.57,E*.43+G*.57,z,1.38*unit,1.42*unit,sock,theta],
      [F,G+.6,z,1.94*unit,1.85*unit,sock],
      [F+.45+toe*.5,G-1.15,z,1.72*unit,1.65*unit,sock,-1.26],
      [F+1+toe,G-2.4,z,1.65*unit,1.68*unit,sock,-1.26]
     ],coat,12)
    // Match normals across the oval shoulder and croup where the thigh
    // grazes the barrel. The moving knee keeps its own rounded highlights.
    const span=1/(11*sqrt(g.bulk)),upper=1/(14*w)
    for(let k=3*start;k<3*start+6*12*3;k+=3){
      const rise=pos[k+1]-y,blend=clamp((rise+11*w)/(14*w),0,1)*.86
      const nx=normals[k]*(1-blend)+blend*clamp((pos[k]-clamp(pos[k],-g.half,g.half))*upper,-.77,.77)
      const ny=normals[k+1]*(1-blend)+blend*rise*upper
      const nz=normals[k+2]*(1-blend)+blend*pos[k+2]*span
      const inv=1/(sqrt(nx*nx+ny*ny+nz*nz)||1)
      normals[k]=nx*inv;normals[k+1]=ny*inv;normals[k+2]=nz*inv
    }
    sweep([[F+.55+toe,G-.96,z,0],[F+.72+toe,G-1.34,z,2.2*unit,2*unit],
      [F+1.45+toe,G-3.82,z,2.97*unit,2.29*unit,null,-PI/2],
      [F+1.4+toe,G-4.48,z,2.78*unit,2.21*unit,null,-PI/2],
      [F+1.4+toe,G-4.5,z,0,0,null,-PI/2]],hoof,10)
  }
  function head(r,j){
    const g=r.g,L=g.half,H=hip(r,1),a=j-(g.heads-1)*.5,w=g.bulk,p=r.phase*TAU
    const X=L+18.5*g.neck+2+a*8,Y=max(17,H+g.Y-a*15+2*(g.heads-1)-r.head-r.fold*.76-a*1.9*sin(p)),Z=a*13
    const d=X-L,h=Y-H, R=clamp(sqrt(w)*.95,.82,1.12)
    function at(f){return [L+d*f-4*sin(PI*f),H+h*f+3*sin(PI*f),Z*f]}
    if(g.heads>1)sweep([[L-2,H-7,0,1,1],
      [L,H,0,12*R,10.4*R],[...at(.18),12.8*R,10*R],
      [...at(.38),11.2*R,8.5*R],[...at(.6),9.15*R,6.9*R],
      [...at(.78),8.46*R,6.5*R],[...at(.94),7.9*R,6.3*R],[X+1,Y+1,Z,6,5.55],
      [X+4,Y,Z,2,2]],coat,16)
    // The head is built along its own yawed muzzle axis.
    const yaw=a*.27,theta=-.42-.023*r.head-.015*r.fold+.03*sin(p+.4)
    function ax(x,y=0,z=0){return [X+cos(theta)*x-sin(theta)*y,Y+sin(theta)*x+cos(theta)*y,Z+z+x*yaw]}
    const muzzle=[[-6.7,0,.1,.1],[-5,.2,4.9,4.4],[-2,0,7.3,6.1],[1,-.5,8.35,6.6],[4,-.83,8.05,6.34],[7,-.25,6.85,5.9],[10,.35,5.3,4.75],[14,.14,4.65,4.1],[17,-.28,4.75,4.1],[20,-.4,4.9,4.55],[22.2,-.25,4.48,4.22],[23.6,.12,3,3.68],[24.3,.33,.4,.5]]
    sweep(muzzle.map(([x,y,z,w])=>[...ax(x,y),z,w,coat,theta]),coat,16)
    for(const s of [-1,1]){
      sweep([[...ax(-1.6+s,4.7,3.3*s),1,1],[...ax(-1.7+s*1.5,7.8,4.45*s),2.22,1.73],
        [...ax(-2.35+s*2.8,11.6,5.35*s),1.95,1.6],[...ax(-2.35+s*3.54,13.45,5.95*s),1.11,.94],
        [...ax(-2.38+s*4.6,15.7,6.32*s),.03]],coat,10)
      orb(...ax(6.4,2.1,5.37*s),2.52,2.18,1.26,dark)
      orb(...ax(6.5,2.3,5.92*s),1.75,1.75,1.23,black,10)
      orb(...ax(7.26,3.02,6.83*s),.61,.58,.51,white)
      orb(...ax(21.45,1.18,4.13*s),1.29,.82,.49,black,8,-.25)
      sweep([[...ax(.1,7,2.5*s),.53],[...ax(1,4.4,5.65*s),.58],[...ax(2.77,.1,6.45*s),.57],[...ax(5,-3.7,5.76*s),.65],[...ax(14,-2,4.4*s),.55],[...ax(18,-1.6,4.26*s),.43]],hoof,6)
      orb(...ax(5,-3.7,6.04*s),1.06,1.07,.41,brass)
      orb(...ax(17,-1.9,4.43*s),1.1,1.08,.48,brass)
    }
    sweep([[...ax(15.1,-.16),5.03,4.32,hoof,theta],[...ax(15.42,-.16),5.15,4.5,brass,theta],[...ax(16.63,-.16),5.22,4.55,brass,theta],[...ax(17,-.16),5.12,4.34,hoof,theta]],brass,16)
    sweep([[...ax(2,7.2),.45,1.31],[...ax(7,6.42),.64,1.27],[...ax(10,5.57),.54,.95],[...ax(13,4.78),.21,.36]],white,8)
    sweep([[...ax(-1.5,6.92,1.7),1.6],[...ax(2.9,8.17,3),1.64],[...ax(5.4,7.69,3.82),1.33],[...ax(9.21,5.3,4),0]],hair,8)
    for(let k=0;k<5;k++){
      const t=.98-k*.122, [x,y,z]=at(t),points=[]
      for(let i=0;i<=10;i++){
        const a=i/10, u=sin(p+5*a-k*.31),q=sin(PI*2.4*a+.22*k)
        const size=3.38*(.43+.64*sin(a*PI))*(1-Math.pow(a,5))
        points.push([x-4-(23+3*sin(k))*a,y+5.1+1.1*sin(a*4)-k*.38+2.95*q+a*2*u,z+(k%2?1:-1)*1.4+a*u,size,size*1.36])
      }
      sweep(points,k%2?dark:hair,8)
    }
  }
  function pose(r){
    n=0
    const g=r.g,L=g.half,w=g.bulk,z=sqrt(w),H=hip(r,-1)
    const rib=[]
    const section=(u,y,ry,rz,x=0)=>rib.push([L*u+x*w,hip(r,u)+y*w,0,ry*w,rz*z,null,0])
    section(-1,-.6,0,0,-13);section(-1,.9,6.9,5.2,-11.6);section(-1,1.3,11.2,8.1,-8.2);section(-1,1.32,13.55,10.75,-4.4)
    const barrel=(u,d=0,col=coat)=>{
      const q=cos(u*PI),t=sin(u*PI)
      return [L*u,hip(r,u)+(-1.6*q-1.12*t)*w,0,(13.9-q+1.16*t)*w+d,(10.54+.46*q+.66*t)*z+d,col,0]
    }
    const end=g.heads===1 ? .6:1
    for(let i=0;i<=20;i++)rib.push(barrel((1+end)*i/20-1))
    if(g.heads===1){
      const shoulder=rib[rib.length-1],u=shoulder[0],v=shoulder[1],a=shoulder[3],h=hip(r,1)
      const X=L+18.5*g.neck+2,Y=max(17,h+g.Y-r.head-r.fold*.76)
      // Rails join withers to poll and chest to throat in one continuous skin.
      for(let j=1;j<=14;j++){
        const t=j/14,s=1-t,b0=s*s*s,b1=3*s*s*t,b2=3*s*t*t,b3=t*t*t
        const topX=b0*u+b1*(u+6*w)+b2*(X-13.8)+b3*X
        const lowX=b0*u+b1*(L+17*w)+b2*(L+8.5*w)+b3*(X+3.8)
        const topY=b0*(v+a)+b1*(v+a+1.5)+b2*(Y+6.8)+b3*(Y+6.8)
        const lowY=b0*(v-a)+b1*(v-a-.72)+b2*(h+3.1*w)+b3*(Y-6.6)
        const D=shoulder[4]*b0+z*11.3*b1+6.25*b2+5.2*b3
        rib.push([.5*(topX+lowX),.5*(topY+lowY),0,.5*hypot(topY-lowY,lowX-topX),D,coat,atan2(lowX-topX,topY-lowY)])
      }
      rib.push([X+3,Y,0,.01,.01])
    }else{
      section(1,1.32,14.38,9.98,4.25);section(1,1.3,12.1,8.4,8.6);section(1,1,7.2,5.8,11.8);section(1,1,0,0,13.32)
    }
    sweep(rib,coat,24)
    const span=min(.39,10.75/L),u=.035
    const flap=[]
    for(let i=0;i<=12;i++){
      const f=(i-6)/6
      flap.push(barrel(u+span*f,.78,Math.abs(i-6)===6?brass:hoof))
    }
    sweep(flap,hoof,20,true)
    for(const side of [-1,1]){
      // Hand-painted two-stripe racing silk.
      for(const sign of [-1,1]){
        const x=L*span*sign*.22
        const stripe=[]
        for(let i=0;i<=5;i++){
          const f=i/5,A=barrel((x+L*u+L*span*.33*(f-.5))/L)
          const t=1.65-.72*f
          stripe.push([A[0],A[1]+(A[3]+.78)*cos(t),side*(A[4]+.87)*sin(t),min(1.24,span*L*.138),.47])
        }
        sweep(stripe,white,7)
      }
    }
    for(const f of r.feet)leg(r,f)
    for(let i=0;i<g.heads;i++)head(r,i)
    for(let k=-2;k<=2;k++){
      const t=[]
      for(let i=0;i<=15;i++){
        const a=i/15, u=TAU*r.phase, q=sin(a*8-k*.51),size=(4-.45*Math.abs(k))*Math.pow(1-a,.49)
        const out=a*(41-Math.abs(k)*2.4)
        t.push([-L-6-out,H+7*w+5*q+a*(k*4.3-5-r.tail*.76)+a*3*sin(u-6*a), sin(a*4+u)*a+k*.8,size,size*1.1])
      }
      sweep(t,k%2?dark:hair,9)
    }
    if(!building){
      geo.attributes.position.needsUpdate=true
      geo.attributes.normal.needsUpdate=true
    }
  }
  pose(runner)
  pos=new Float32Array(pos)
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  normals=new Float32Array(normals)
  geo.setAttribute("normal",new THREE.BufferAttribute(normals,3))
  geo.attributes.normal.setUsage(THREE.DynamicDrawUsage)
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,54,0),194)
  colors=null;indices=null;building=false
  return {root,update(r,dt=0){pose(r)},dispose(){root.removeFromParent();geo.dispose();mat.dispose()}}
}
