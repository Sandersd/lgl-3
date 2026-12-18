import * as T from './lib/three.module.min.js'
const tau=Math.PI*2,cream='#fff4dc',dark='#202743',red='#f23f26',gold='#ffb832'
export function texture(w,h,paint) {
  const c=document.createElement('canvas');c.width=w;c.height=h
  paint(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export function glow(){
  return texture(64,64,g=>{
    const f=g.createRadialGradient(32,32,0,32,32,32)
    f.addColorStop(0,'white');f.addColorStop(.45,'#ffffff94');f.addColorStop(1,'#ffffff00')
    g.fillStyle=f;g.fillRect(0,0,64,64)
  })
}
export function stadium(scene,n,lane,kind,sheen){
  const moon=kind==='moon',pop=kind==='spring',edge=lane*n/2
  let seed=840
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=a=>a[Math.floor(r()*a.length)]
  const grass=moon?'#8573d5':pop?'#46bf96':'#85bf4c',pine=moon?'#413b77':pop?'#1c8784':'#268965'
  const roof=moon?'#5351ba':pop?'#f23a76':red
  const batch=[[],[],[],[]],pad=[],lamps=[]
  const add=i=>(x,y,z,sx,sy,sz,color,pitch=0,yaw=0,roll=0)=>batch[i].push([x,y,z,sx,sy,sz,color,pitch,yaw,roll])
  const box=add(0),ball=add(1),rod=add(2),cone=add(3)
  const sky=texture(4,512,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,h*.58)
    sky.addColorStop(0,moon?'#171543':pop?'#63d6e8':'#65d1dd')
    sky.addColorStop(.6,moon?'#8c77ce':pop?'#ffddc5':'#ffedc1')
    sky.addColorStop(1,grass);g.fillStyle=sky;g.fillRect(0,0,w,h)
  })
  scene.background=sky
  function floor(map,width,depth,x,y,z,lit=false) {
    const a=new T.Mesh(new T.PlaneGeometry(width,depth),lit?new T.MeshLambertMaterial({map}):new T.MeshBasicMaterial({map}))
    a.position.set(x,y,z);a.rotation.x=-Math.PI*.5;a.receiveShadow=lit
    scene.add(a);return a
  }
  const dirt=texture(1024,n*352,(g,w,h)=>{
    for(let i=0;i<n;i++){
      const y=i*352
      const fill=g.createLinearGradient(0,y,0,y+352)
      const tones=moon?['#9394cb','#c9d1fb','#d3d5ef']:pop?['#e98477','#ffbaa7','#ffceb5']:['#c78849','#f4bf72','#ffd38c']
      fill.addColorStop(0,tones[0]);fill.addColorStop(.13,tones[1]);fill.addColorStop(.81,tones[2]);fill.addColorStop(1,tones[1])
      g.fillStyle=fill;g.fillRect(0,y,w,352)
      for(let j=0;j<22000;j++){
        g.fillStyle=r()<.48?'#5923301b':'#fffcea50';g.fillRect(r()*w,y+r()*352,r()*4+1,r()*2+1)
      }
      for(let j=0;j<70;j++){
        g.fillStyle=r()<.45?'#6d30300f':'#fffdef39';g.fillRect(r()*w,y+r()*352,r()*83+16,r()*3+1)
      }
      if(moon)for(let j=0;j<5;j++){
        let x=60+880*r(),v=y+60+r()*243,s=r()*18+9
        for(let k=1;k>=0;k--){
          g.fillStyle=k?'#ffffff91':'#61599634'
          g.beginPath();g.ellipse(x,v+k*4,s*1.2,s,0,0,tau);g.fill()
        }
      }
      g.fillStyle='#fff6de';g.fillRect(0,y,w,6)
      g.fillStyle='#653f3422';g.fillRect(0,y+6,w,4)
      for(let j=0;j<8;j++) {
        g.fillStyle='#fff5d667';g.fillRect(128*j,y+17,55,4)
        g.fillStyle='#74211b25';g.fillRect(128*j,y+332,66,2)
      }
    }
  })
  dirt.wrapS=T.RepeatWrapping;dirt.repeat.x=13
  const strip=floor(dirt,208,2*edge,48,0,0,true)
  strip.material.color.setScalar(moon?.70:.64)
  box(47,-.34,0,224,.58,edge*2+17,grass)
  const left=-43,right=147
  for(const side of [-1,1]){
    const z=(edge+.7)*side
    const railBegin=batch.map(list=>list.length)
    for(let x=left;x<right;x+=2){
      box(x,.44,z,.115,1.02,.14,cream)
      box(x,.9,z,2,.18,.18,((x+48)%4)===1?red:cream)
      box(x,.48,z,2,.10,.10,cream)
      box(x,.78,z,.14,.07,.16,dark)
      box(x,-.034,z-side*.47,2,.10,.41,((x+48)%4)===1?cream:roof)
      if(side===1){
        ball(x,.24,z+.86,2.7,.85,1.3,pine)
        for(let i=0;i<4;i++)ball(x+r()*2,.58+r()*.23,z+.96,.70,.64,.76,pop?pick(['#fba4bf','#e73962',cream]):grass)
      }
    }
    if(side===1){
      for(let b=0;b<batch.length;b++)for(const v of batch[b].slice(railBegin[b])){
        const trim=.61+.39*Math.min(1,Math.abs(v[0])/10)
        v[1]*=trim;v[4]*=trim
      }
    }
  }
  // Raked grandstands with turned columns, scalloped awnings and striped gables.
  // Miniaturise the city beyond the rear rail, preserving the toy scene
  // in close two-horse shots without changing the racers’ physical scale.
  const begin=batch.map(list=>list.length)
  const gz=-edge-3.35
  function pennant(x,y,z,c) {
    rod(x,y-.73,z,.045,1.61,.045,dark)
    ball(x,y+.06,z,.13,.13,.13,gold)
    cone(x-.56,y-.25,z,.52,1.11,.12,c,0,0,Math.PI/2)
  }
  for(let x=-30;x<145;x+=18){
    box(x,.18,gz,11,.89,3.7,dark)
    for(let j=0;j<3;j++) {
      const y=1+j*.42,z=gz+1.1-j*.79
      box(x,y-.36,z,11,.63,.84,j===0?cream:pine)
      for(let i=0;i<20;i++){
        let a=x-5.2+i*.54, h=y+r()*.15
        if(r()<.09)continue
        const hat=pick([red,gold,cream,dark,grass])
        ball(a,h+.03,z,.43,.65,.38,pick([red,cream,gold,pine,dark,'#308ad4']))
        ball(a,h+.38,z,.32,.35,.32,pick(['#ffc78c','#e48759','#914631']))
        if(r()>.25){
          rod(a,h+.54,z,.45,.05,.45,hat)
          ball(a,h+.56,z,.34,.24,.34,hat)
        }
        if(i%4===1)box(a+.17,h+.25,z,.079,.59,.095,cream,0,0,-.6)
      }
    }
    for(let j=-2;j<=2;j++){
      box(x+j*2.65,2.05,gz+1.56,.122,2.64,.12,cream)
      box(x+j*2.65,2.4,gz-1.38,.12,2.45,.12,dark)
    }
    for(let j=0;j<22;j++){
      let a=x-5.55+j*.53
      const color=j%2===0?roof:cream
      box(a,3.64,gz,.537,.20,4.8,color,.205)
      ball(a,3.04,gz+2.29,.55,.5,.22,color)
    }
    box(x,3.14,gz+2.3,11.75,.16,.17,dark)
    for(let j=-1;j<=1;j++)pennant(x+j*5,5.42,gz-1.4,j?roof:gold)
    // Hand-painted clock turret.
    box(x,3.8,gz+1.63,1.56,1.41,1.39,cream)
    cone(x,4.92,gz+1.64,2.28,1.07,2.2,dark)
    ball(x,5.51,gz+1.64,.19,.22,.19,gold)
    rod(x,3.88,gz+2.4,1.31,.17,1.31,dark,Math.PI/2)
    rod(x,3.88,gz+2.51,1.11,.04,1.11,cream,Math.PI/2)
    box(x-.102,3.99,gz+2.57,.057,.40,.06,dark,0,0,.7)
    box(x+.10,3.96,gz+2.58,.068,.29,.055,dark,0,0,-.9)
    for(let k=0;k<4;k++){
      let a=x+6.6+k*1.27
      rod(a,1.53,gz,.15,3.3,.15,'#a46142')
      const col=moon?pick([pine,grass]):pop?pick(['#ff9398','#f64882','#ffd2bb']):pick([pine,grass,'#4da455'])
      ball(a,2.16,gz,1.80,2.4+r()*3,1.8,col)
      ball(a,1.0,gz+1,2.1,1.4,1.4,pine)
    }
    for(let i=0;i<9;i++){
      const a=x+5.9+i*.74, y=3.92-Math.sin(i*Math.PI/8)*.59
      cone(a,y,gz+1.55,.68,.81,.082,[gold,cream,red,dark][i%4],0,0,Math.PI)
    }
    for(let j=0;j<3;j++){
      const a=x+j*6-8,z=gz-5-r()*3
      ball(a,-.56,z,13,7+r()*5,9,moon?'#7868bd':pop?'#80d5ae':'#81bb74')
      ball(a+1,4.35+r()*2,z-2,6,1.2+r(),2.1,moon?'#b8a9ee':cream)
    }
    if(pop||moon){
      const c=pick([gold,red,'#4dcce1','#ff995b'])
      ball(x-8,4.33,gz,1.6,1.8,1.6,c)
      if(moon)rod(x-8,4.33,gz,2.84,.061,2.84,cream,.23,0,.34)
      else rod(x-8,2.33,gz,.03,3,.03,cream)
    }
  }
  const trim=n===2?.60:n===3?.78:.91
  for(let i=0;i<4;i++)for(const v of batch[i].slice(begin[i])){
    v[1]*=trim; v[2]=-(edge+.85)+(v[2]+edge+.85)*trim
    v[4]*=trim; v[5]*=trim
    if(i===1&&v[3]<3)v[3]*=Math.sqrt(trim)
    if(i===2&&v[3]<2)v[3]*=trim
  }
  function label(msg,x,y,z,w,h,bg){
    const map=texture(512,160,(g,W,H)=>{
      g.fillStyle=bg;g.fillRect(0,0,W,H);g.lineWidth=5;g.strokeStyle=cream;g.strokeRect(9,9,W-18,H-18)
      g.font='italic 900 104px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=cream
      g.fillText(msg,W*.5,H*.54,460)
    })
    const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
    sign.position.set(x,y,z);scene.add(sign)
    box(x,y,z-.10,w+.1,h+.1,.18,dark)
  }
  for(let x=0;x<=100;x+=20){
    const z=-edge+.023, major=x===100||x===0
    label(x===100?'FINISH':x===0?'START':x+' m',x,major?2.05:1.49,z,major?3.37:2.43,major?1.19:.86,x===100?red:dark)
    box(x,.84,z-.21,.15,1.72,.15,cream)
    if(major) {
      box(x-.05,.011,0,.11,.019,edge*2,cream)
      if(x===100) {
        const tiles=Math.round(2*edge/.33),s=2*edge/tiles
        for(let j=0;j<3;j++)for(let i=0;i<tiles;i++)box(x+s*(j+.5),.012,-edge+s*(i+.5),s+.005,.02,s+.005,(i+j)%2?cream:dark)
        for(let a of [-1,1])pennant(x+1.63*a,3.33,z-.2,red)
      } else for(let j=0;j<3;j++) {
        const lamp=new T.Mesh(new T.SphereGeometry(.21,12,8),new T.MeshBasicMaterial({color:red}))
        lamp.position.set(-.69+j*.69,3.06,z-.17);scene.add(lamp)
        box(-.69+j*.69,3.06,z-.4,.62,.61,.21,dark)
        const halo=new T.Sprite(new T.SpriteMaterial({map:sheen,blending:T.AdditiveBlending,depthWrite:false}))
        halo.position.copy(lamp.position);halo.position.z+=.25;halo.scale.setScalar(1.33);scene.add(halo)
        lamps.push([lamp,halo])
      }
    }
  }
  if(pop)for(let m=18;m<100;m+=24)for(let i=0;i<n;i++){
    const z=(i+.5)*lane-edge
    box(m,.026,z,1.52,.05,lane*.73,red)
    const mesh=new T.Mesh(new T.BoxGeometry(1.26,.07,lane*.69),new T.MeshPhongMaterial({color:gold}))
    mesh.position.set(m,.078,z);scene.add(mesh);pad.push([mesh,i,m])
    for(let k=-1;k<=1;k+=2)box(m,.128,z+.52*k,.24,.015,1.28,cream,0,-.55*k)
  }
  const mat=new T.MeshPhongMaterial({color:0xdddce0,shininess:24,specular:0x0a0b10})
  const geos=[new T.BoxGeometry(),new T.SphereGeometry(.5,10,7),new T.CylinderGeometry(.5,.5,1,10),new T.ConeGeometry(.5,1,10)]
  const t=new T.Object3D(), c=new T.Color()
  for(let idx=0;idx<batch.length;idx++){
    // Divide long course props into sections that Three can frustum cull.
    const segments=new Map()
    for(const v of batch[idx]){
      const k=v[3]>24?999:Math.floor(v[0]/20)
      if(!segments.has(k))segments.set(k,[])
      segments.get(k).push(v)
    }
    for(const rows of segments.values()){
      const mesh=new T.InstancedMesh(geos[idx],mat,rows.length)
      rows.forEach(([x,y,z,w,h,d,color,a,b,e],j)=>{
        t.position.set(x,y,z);t.scale.set(w,h,d);t.rotation.set(a,b,e);t.updateMatrix()
        mesh.setMatrixAt(j,t.matrix);mesh.setColorAt(j,c.set(color))
      })
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  return {
    sky,
    animate(clock,group){
      for(let i=0;i<lamps.length;i++){
        const [lamp,halo]=lamps[i]
        lamp.material.color.set(clock>=0?'#72ff61':clock>=-2.43+i*.81?'#ff4429':'#401e1b')
        halo.material.color.copy(lamp.material.color)
      }
      for(const [m,i,x] of pad) {
        const gap=group[i].runner.x-x
        m.scale.y=gap>=0&&gap<3?1+7*Math.sin(Math.PI*gap/3):1
        m.position.y=.043+.035*m.scale.y
      }
    }
  }
}
