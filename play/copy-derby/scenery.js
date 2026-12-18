// Lithographic racecourse. Each horizontal plate is painted once, then rolled.
const inks={
  classic:['#68c9d8','#f8e2ad','#fff9df','#80b397','#277766','#104134','#b8d343','#e64b2f','#1a4380','#fbbf32','#f5bf7e','#ffda98','#e5a063','#bd753b'],
  spring:['#94dfce','#ffddbf','#fff9e7','#aece82','#267967','#15573d','#d5ed5b','#f04d62','#187267','#ffb936','#ffc497','#ffdbac','#f5b38e','#c3786c'],
  moon:['#152052','#915b9f','#f7eccc','#634687','#383671','#1b2156','#958ce6','#f25154','#282e80','#ffd264','#c2c1ed','#e4d8fb','#abaadb','#7976ba']
}
const tau=Math.PI*2
let cache
function plate(ctx,width,height,dpr,paint){
  const a=Math.ceil(width*dpr),b=Math.ceil(height*dpr)
  const img=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(a,b):
    typeof document!=='undefined'?document.createElement('canvas'):new ctx.canvas.constructor(a,b)
  if(img.width!==a)img.width=a
  if(img.height!==b)img.height=b
  const g=img.getContext('2d')
  g.scale(a/width,b/height)
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  function oval(x,y,rx,ry,c,phi=0){
    g.beginPath();g.ellipse(x,y,rx,ry,phi,0,tau);g.fillStyle=c;g.fill()
  }
  function mark(c,...p){
    g.fillStyle=c;g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()
  }
  function line(x,y,u,v,c,t=1){
    g.strokeStyle=c;g.lineWidth=t;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  const wash=(y,h,...colors)=>{
    const f=g.createLinearGradient(0,y,0,y+h)
    colors.forEach((c,i)=>f.addColorStop(i/(colors.length-1),c))
    rect(0,y,width,h,f)
  }
  let seed=1337139
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=arr=>arr[Math.floor(r()*arr.length)]
  paint({g,r,rect,oval,line,mark,pick,wash,W:width,H:height})
  return img
}
function build(ctx,kind,depth,lanes,footer,dpr){
  const moon=kind==='moon', spring=kind==='spring'
  const [sky,haze,milk,hill,leaf,pine,grass,red,navy,gold,sand,light,mid,shade]=inks[kind]||inks.classic
  const white='#fff7df', ink='#1a2335'
  const distant=plate(ctx,840,180,dpr,({oval,r,rect,line,mark,pick,wash,W})=>{
    wash(0,170,sky,sky,haze)
    if(moon){
      for(let i=0;i<130;i++){
        let x=r()*W,y=r()*112,s=r()*.9+.28
        oval(x,y,s,s,milk)
        if(i%13===0){rect(x-.44,y-3,1,6,milk);rect(x-3,y-.5,6,1,milk)}
      }
      for(const [x,y,s] of [[110,71,39],[590,36,21]]){
        oval(x,y,s,s,'#ffa787')
        oval(x+s*.12,y-s*.1,s*.88,s*.88,'#ffda95')
        for(let j=-2;j<=2;j++)line(x-s*1.5,y+s*.38+j,x+s*1.5,y-s*.38+j,milk,.95)
        oval(x-s*.08,y-s*.42,s*.19,s*.09,'#ffae87',-.25)
      }
    } else {
      oval(115,75,38,38,'#ffe88f')
      for (let i=0;i<8;i++){
        const x=102*i+35,y=40+46*r(),u=.5+r()*.7
        for(let j=0;j<5;j++)oval(x+13*u*j,y-3*u*j, (14+10*r())*u, (7+10*r())*u,'#fff7dc')
        oval(x+33*u,y+2*u,70*u,4*u,'#fff7dc')
        rect(x+66*u,y-9,24*u,2,milk)
      }
      for (let j=0;j<8;j++){
        let x=275+j*17,y=45+Math.sin(j*.53)*10+r()*8
        mark(navy,x-5,y-1,x,y+1,x+4,y-2,x,y+2.6)
      }
    }
    // Distant valley and hatched slopes.
    for(let k=0;k<2;k++){
      let prev=117
      for(let x=0;x<W;x+=70){
        const y=x===W-70?117:85+k*23+r()*36
        mark(k?leaf:hill,x,prev,x+70,y,x+70,180,x,180)
        if(y<prev)mark('#ffffff29',x,prev,x+70,y,x+38,y+31)
        prev=y
      }
    }
    if(moon){
      for(let i=0;i<9;i++){
        let x=85*i+32,y=128-33*r()
        mark(pine,x-47,156,x-12,y,x+8,y-4,x+33,156)
        mark(leaf,x+8,y-4,x-6,156,x+33,156)
      }
    } else {
      for(let i=0;i<52;i++){
        const x=11+i*16,y=132-r()*22,s=9+15*r()
        oval(x,y,5,s,pine);oval(x-2,y-4,3,s*.75,leaf)
      }
    }
  })
  const terrace=plate(ctx,840,180,dpr,({g,r,rect,oval,mark,line,pick,W})=>{
    rect(0,135,W,45,pine)
    for(let i=0;i<96;i++){
      const x=8.7*i,y=140+9*r(),s=r()*19+6
      oval(x,y,s,s,pine)
      oval(x-s*.2,y-s*.22,s*.82,s*.88,spring?pick(['#ef7f83','#fa958b','#e8697b']):leaf)
      oval(x-s*.35,y-s*.71,s*.56,s*.42,spring?'#ffb5a1':grass)
    }
    function flag(x,y,size,c){
      rect(x-.8,y,1.6,137-y,white)
      oval(x,y,2,2,gold)
      mark(c,x,y+2,x+size,y+6,x,y+size*.53)
      mark('#ffffff80',x,y+2,x+size*.73,y+5,x,y+5)
    }
    function stand(cx,wide,y){
      const L=cx-wide/2,R=cx+wide/2
      rect(L,y,wide,149-y,navy)
      for(let x=L+6;x<R;x+=14)rect(x,y+5,7,144-y,ink)
      for(let j=0;j<4;j++){
        const by=139-j*9
        rect(L,by,wide,3,'#ffffff59')
        for(let i=L+4;i<R-4;i+=5.2){
          if(r()<.11)continue
          const x=i+r()*2,sy=by-5+r()*3
          const hair=pick([ink,red,white,gold])
          oval(x,sy,2.8,3.4,pick([milk,red,navy,grass,gold,'#eeb29a',ink]))
          oval(x,sy-3.3,1.8,2.1,pick(['#bd6948','#ed995e','#ffdaa1']))
          rect(x-1.65,sy-5.35,3.65,1.5,hair)
          if(i%3<1){line(x,sy,x-3,sy-7,white,1.2);rect(x-6.5,sy-5,6,1,hair)}
        }
      }
      for(let x=L;x<=R;x+=wide/5){
        rect(x-2,y,4,148-y,white)
        line(x,y+14,x+10,y+3,white,2)
        line(x,y+14,x-10,y+3,white,2)
      }
      for(let i=0;i<20;i++){
        let a=L-10+(wide+20)*i/20,b=L+10+(wide-20)*i/20
        mark(i%2?red:white,a,y,b,y-12,b+(wide-20)/20,y-12,a+(wide+20)/20,y)
      }
      rect(L-11,y,wide+22,4,navy)
      rect(L-12,y-1,wide+24,2,white)
      flag(L+10,y-35,23,red);flag(R-10,y-35,23,navy)
      rect(cx-16,y-20,32,29,white)
      mark(navy,cx-25,y-17,cx,y-35,cx+25,y-17)
      line(cx-25,y-17,cx,y-35,white,2)
      line(cx,y-35,cx+25,y-17,white,2)
      for(let i=0;i<3;i++)rect(cx-12+i*9,y-14,6,18,navy)
      oval(cx,y-5,13,13,navy);oval(cx,y-5,11,11,gold);oval(cx,y-5,9,9,white)
      line(cx,y-5,cx-4,y-10,ink,1.6);line(cx,y-5,cx+5,y-8,ink,1.6)
      flag(cx,y-55,25,red)
      rect(L,138,wide,10,white)
      for(let x=L;x<R-7;x+=8)rect(x+2,139,5,7,navy)
    }
    stand(174,245,93);stand(567,325,90)
    for(let i=0;i<4;i++){
      const x=[20,333,376,790][i]
      flag(x,81+6*i,30,i%2?red:gold)
    }
    // Sagging pennants, draped between spectator stalls.
    for(let k=0;k<5;k++){
      const x=k*168
      const curve=i=>123+Math.sin(i*Math.PI/12)*12
      for(let i=0;i<12;i++){
        const px=x+i*14,a=curve(i),b=curve(i+1)
        line(px,a,px+14,b,ink,1.3)
        mark([red,white,gold,navy][i%4],px+1,a,px+13,b,px+4,b+10)
      }
    }
    rect(0,149,W,31,grass)
    for(let i=0;i<200;i++){
      let x=r()*W,y=157+r()*22
      rect(x,y,3+r()*14,1.4,pick([leaf,'#fff9cb7a']))
    }
    for(let x=0;x<W;x+=42){
      mark('#2f403f66',x+4,179,x+32,169,x+37,169,x+10,179)
      rect(x,153,5,26,white);rect(x+4,153,2,26,navy)
    }
    rect(0,162,W,4,white)
    rect(0,151,W,3,navy);rect(0,145,W,7,white)
    for(let x=0;x<W;x+=60)rect(x,145,30,7,red)
    rect(0,145,W,1,'#ffffffa3')
    rect(0,177,W,3,leaf)
  })
  const lanesImg=plate(ctx,420,depth,dpr,({rect,line,mark,r,oval,pick,W})=>{
    const step=depth/lanes
    for(let i=0;i<lanes;i++){
      let y=step*i
      rect(0,y-.5,W,step+1,i%2?sand:light)
      rect(0,y,W,step*.16,'#b3695912')
      rect(0,y+step*.79,W,step*.21,'#fff8d31c')
      for(let j=0;j<step*1.43;j++){
        let x=r()*W,v=y+step*r()
        rect(x,v,r()*9+.5,.6+r()*1.2,r()>.64?'#fff8db90':'#61313822')
      }
      for(let j=0;j<12;j++){
        const x=r()*W,v=y+step*r()
        rect(x,v,r()*38+14,1.6,j%2?'#82505f18':'#fffaf042')
        if(j%3===0)rect(x-15,v+4,14,1,'#fffcd080')
      }
      if(moon)for(let j=0;j<3;j++){
        const x=30+j*140+r()*45, v=y+step*(.12+.72*r())
        oval(x,v,19,4,'#fff9ed52');oval(x+3,v-1,17,3,'#4a407425')
      }
      if(spring)for(let j=0;j<3;j++){
        const x=19+j*140, v=y+step*.88
        for(let k=0;k<3;k++)line(x-8,v+k*3,x,v-5+k*3,'#df6b611f',2)
        for(let k=0;k<3;k++)line(x,v-5+k*3,x+8,v+k*3,'#df6b611f',2)
      }
      if(i) {
        rect(0,y-1.2,W,2.4,shade+'69')
        for(let x=0;x<W;x+=42)rect(x,y-1,30,2.2,white)
      }
    }
    rect(0,0,W,5,shade+'6b')
    for(let x=0;x<W;x+=70)mark(shade+'44',x,0,x+9,0,x-19,12,x-28,12)
  })
  const border=plate(ctx,420,footer,dpr,({rect,line,mark,r,oval,pick,W,H})=>{
    rect(0,0,W,H,leaf)
    rect(0,0,W,H*.4,grass)
    for(let j=0;j<300;j++)rect(W*r(),r()*H,4+27*r(),1.8,r()<.5?'#ffffff29':'#00000023')
    for(let i=0;i<94;i++){
      const xp=i*W/94, y=40+r()*Math.max(10,H-42),s=r()*13+13
      const flower=pick([red,milk,'#ffa5ba'])
      for(const x of [xp-W,xp,xp+W]){
        if(x<-30 || x>W+30)continue
        oval(x,y,s,s,pine)
        oval(x-3,y-6,s*.93,s*.86,spring?'#ce546d':leaf)
        oval(x-5,y-14,s*.63,s*.48,spring?'#fc8396':grass)
        if(spring){
          for(let k=0;k<5;k++)oval(x+2+3.5*Math.cos(tau*k/5),y-17+3.5*Math.sin(tau*k/5),3,3,flower)
          oval(x+2,y-17,1.6,1.6,gold)
        }
      }
    }
    for(let x=0;x<W;x+=84){
      rect(x+1,8,10,32,navy)
      rect(x,6,8,31,white)
    }
    rect(0,21,W,4,white);rect(0,11,W,4,navy)
    rect(0,0,W,11,white)
    for(let x=0;x<W;x+=84)rect(x,0,42,11,red)
    rect(0,0,W,2,'#ffffff8a')
    rect(0,9,W,3,'#1b2c3c42')
  })
  return {distant,terrace,lanesImg,border}
}

export function paintCourse(ctx,w,h,meters,top,bottom,count,kind,time) {
  if (!(w>0 && top>0 && bottom>top && h>=bottom)) return
  const u=Math.max(.54,Math.min(1.6,top/180))
  const depth=Math.round((bottom-top)/u), footer=Math.max(1,Math.round((h-bottom)/u))
  const dpr=Math.max(1,Math.min(2,Math.ceil((ctx.getTransform?.().a||1)*u)))
  const id=[depth,footer,count,kind,dpr].join('/')
  if(cache?.id!==id)cache={id,...build(ctx,kind,depth,count,footer,dpr)}
  const dx=meters*Math.max(w*.028,13)
  function roll(img,period,y,H,distance) {
    const width=Math.max(1,Math.round(period*u)), shift=Math.round(distance)%width
    for(let x=-shift;x<w;x+=width)ctx.drawImage(img,x,y,width+.32,H)
  }
  ctx.save()
  roll(cache.distant,840,0,top+1,dx*.095)
  roll(cache.terrace,840,0,top+1,dx*.43)
  roll(cache.lanesImg,420,top,bottom-top+1,dx)
  if(h>bottom)roll(cache.border,420,bottom,h-bottom,dx*1.18)
  if(kind==='spring'||kind==='moon'){
    for(let j=0;j<Math.min(w/19,68);j++){
      const t=time||0,x=((j*133.8-dx*.34-17*t)%(w+20)+w+20)%(w+20)-10
      const y=(j*61+t*21)%(top+26)
      if(kind==='spring') {
        ctx.fillStyle=j%2?'#fff5dc':'#f5818b'
        ctx.beginPath();ctx.ellipse(x,y,4*u,2*u,j+t*2,0,tau);ctx.fill()
      }else {
        ctx.fillStyle='#fff5da'
        ctx.globalAlpha=.5+.4*Math.sin(j+t*3)
        ctx.fillRect(x,y,1.75*u,1.75*u)
      }
    }
  }
  ctx.restore()
}
