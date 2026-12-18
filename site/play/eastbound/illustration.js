export function illustrate(canvas){
const ctx=canvas.getContext('2d'),night={matches:true};let y=0,z=0;
const make=()=>{const a=document.createElement('canvas'); a.width=1800;a.height=864;return a};
const art=make(), paper=make(), backdrop=make();
let cached=false;
let state=1, rnd=()=>{state=(state*16807)%2147483647;return state/2147483647};
function grain(){
 const b=paper.getContext('2d'),noise=b.createImageData(1800,864); state=8464;
 for(let i=0;i<noise.data.length;i+=4){const shade=rnd()<.5?238:17;noise.data[i]=noise.data[i+1]=noise.data[i+2]=shade;noise.data[i+3]=rnd()*(night.matches?31:27)}
 b.putImageData(noise,0,0)
}
let c,ink,sk,cl;
function rect(a,b,w,h,p){c.fillStyle=p;c.fillRect(a,b,w,h)}
function poly(a,p,l,w=1,close=true){
 c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);
 if(close)c.closePath();
 if(p){c.fillStyle=p;c.fill()}
 if(l){c.lineWidth=w;c.strokeStyle=l;c.stroke()}
}
function line(a,p,w){poly(a,null,p,w,false)}
function dot(a,b,r,p){c.fillStyle=p;c.beginPath();c.arc(a,b,r,0,Math.PI*2);c.fill()}
function grad(a,b,...t){let g=c.createLinearGradient(0,a,0,b);t.forEach((k,i)=>g.addColorStop(i/(t.length-1),k));return g}
function arch(xt,base,w,top){
 const r=w/2; c.beginPath();c.moveTo(xt-r,base);c.lineTo(xt-r,top+r);c.arc(xt,top+r,r,Math.PI,2*Math.PI);c.lineTo(xt+r,base);c.closePath()
}
function sky(){
 const g=grad(0,342,...(sk?['#ebddbe','#f2e6cc']:cl?['#a3a5ae','#f7f5eb']:night.matches?['#303457','#b7646b','#ff9c63','#ffe59c']:['#50577a','#df7770','#ffb267','#ffeda2']));
 rect(0,0,1000,480,g);
 if(!cl){
  for(let i=0;i<108;i++){
   let sx=rnd()*1000,sy=rnd()*145,rad=rnd()*1.1;
   dot(sx,sy,rad,sk?'#5c47372b':'#fff3db99')
  }
  dot(247,157,62,sk?'#f9eed9':'#fff7c0');
  if(sk){c.strokeStyle=ink;c.lineWidth=1.4;c.stroke()}
  for(let i=0;i<38;i++){
   let ax=rnd()*1150-120,ay=55+rnd()*170,w=rnd()*170+20;
   poly([ax,ay,ax+w*.53,ay-rnd()*4,ax+w*.6,ay-1,ax+w,ay+1],sk?'#80684b3b':'#fff0ae52');
  }
  for(let [a,b,s] of [[300,125,8],[315,103,6],[350,117,5],[334,99,4],[370,88,3]]){
   poly([a-s,b-s*.4,a-.8,b-1,a+s,b-s*.6,a+2,b+1,a,b+3],ink)
  }
 }
}
function ridge(points,base,shade,facet,depth){
 let actual=[];
 for(let i=0;i<points.length-2;i+=2){
  let ax=points[i],ay=points[i+1],bx=points[i+2],by=points[i+3],n=cl?1:Math.max(1,Math.floor(Math.hypot(bx-ax,by-ay)/5));
  for(let j=0;j<n;j++){actual.push(ax+(bx-ax)*j/n+(j?rnd()*2:0),ay+(by-ay)*j/n+(j?rnd()*3-1.5:0))}
 }
 actual.push(...points.slice(-2));
 const shape=actual.concat([points[points.length-2],base,points[0],base]);
 poly(shape,shade,sk?ink:null,1.55);
 c.save();c.clip();
 for(let i=0;i<points.length-2;i+=2){
  let ax=points[i],ay=points[i+1],bx=points[i+2],by=points[i+3],w=bx-ax;
  if((by-ay)*(ax<500?1:-1)>6){
   poly([ax-1,ay-3,bx+1,by-2,bx+depth,by+56,ax+depth*.6,base],facet)
  }
  if(cl) continue;
  for(let j=0;j<w/4;j++){
   let t=rnd(),xx=ax+t*w,yy=ay+(by-ay)*t+10*rnd(),d=6+rnd()*65;
   line([xx,yy,xx+depth*d/118,yy+d],sk?'#332b2655':rnd()<.6?'#4218342d':'#ffe19042',.5+rnd()*1.2)
  }
 }
 if(!cl)for(let i=0;i<100;i++){
  let ax=rnd()*1020-10,ay=base-rnd()*260;
  line([ax,ay,ax+rnd()*80,ay-rnd()*3],sk?'#372d2042':'#180d2a36',rnd()*3.4)
 }
 c.restore()
}
function desert(){
 state=225;
 const light=sk?'#ede2c9':cl?'#deddd8':'#ee9759',mid=sk?'#d3bfa2':cl?'#b3b4b8':'#b64f39',dark=sk?'#a9947b':cl?'#84878f':'#582e40';
 ridge([-10,214,43,210,84,230,158,221,201,247,246,250,315,217,331,223,367,209,384,211,397,239,521,253,625,218,654,220,675,188,709,190,714,225,752,207,778,211,890,160,1020,169],358,light,sk?'#dfcfb3':cl?'#cacbd0':'#dd7950',6);
 ridge([-5,128,38,128,55,162,59,195,100,209,132,208,153,235,170,239,178,259,207,264,225,274,242,249,249,199,271,197,277,234,285,236,289,254,309,271,380,291,435,284,546,280,600,275,641,276,675,251,693,221,699,164,719,161,726,202,749,204,763,147,782,144,796,231,823,244,848,228,957,225,1020,199],355,mid,light,14);
 ridge([-10,34,23,42,45,109,51,148,71,152,79,173,113,177,130,182,139,243,148,248,153,268,214,298,321,324,432,316,589,323,706,293,756,275,795,235,804,208,823,202,832,98,852,92,860,111,900,118,911,163,939,163,959,79,985,77,1004,66],391,dark,mid,17);
 poly([0,291,145,320,243,327,323,312,530,298,770,310,911,294,1000,322,1000,480,0,480],sk?'#e7d9bd':cl?'#d9d6cd':grad(312,480,'#ffa350','#dd6841','#702c37'),sk?ink:null);
 poly([0,301,211,344,308,340,514,315,317,351,0,404],sk?'#bca78b':cl?'#acacaf':'#9a3f36');
 poly([618,324,855,282,1000,315,1000,401,799,333],sk?'#c7b296':cl?'#bab9b7':'#b64531');
 poly([0,396,207,359,252,357,399,326,240,365,204,365,0,409],light);
 if(!cl)for(let i=0;i<440;i++){
  let ax=rnd()*1000,ay=302+rnd()*165;
  line([ax,ay,ax+4+40*rnd(),ay+(ax-500)*.015*rnd()],sk?'#6c48382e':rnd()>.28?'#ffd78662':'#3118343d',.3+rnd())
 }
}
function city(dx){
 c.save();arch(500,351,242,79);c.clip();c.translate(500,276);c.scale(1+.125*z,1+.125*z);c.translate(-500,-276-24*y);
 rect(315,0,380,410,grad(80,285,'#100f32','#28295e','#705887','#fbae91'));
 state=579;
 for(let i=0;i<155;i++){let a=358+((rnd()*300-dx*1.15+300)%300),b=80+rnd()*155;dot(a,b,rnd()*.94,'#ecf9ffd6')}
 let mx=553-dx*1.15;dot(mx,145,16,'#fff8db');dot(mx-6,141,15,'#333064');
 for(let row=0;row<3;row++){
  state=119+row*139;
  let a=145-dx*(1.08-row*.19);
  while(a<820){
   let w=8+rnd()*17,h=(15+rnd()*85)*(1-.23*row),b=294-h;
   rect(a,b,w,h+4,['#615684','#312e5c','#19183b'][row]);
   rect(a+w*.24,b-rnd()*6,w*.43,7,['#615684','#312e5c','#19183b'][row]);
   for(let i=3;i<w-1;i+=4)for(let j=3;j<h;j+=5)if(rnd()>.56)rect(a+i,b+j,1.6,2.5,rnd()>.45?'#fed496':'#84dff3');
   a+=w+1
  }
  if(row===1){
   state=491;let a=500-dx;c.save();c.translate(a,0);
   poly([-23,296,-23,229,-19,229,-19,203,-15,203,-15,175,-11,175,-11,163,-6,163,-6,151,-2,144,0,114,2,144,6,151,6,163,11,163,11,175,15,175,15,203,19,203,19,229,23,229,23,296],'#141837','#e48972',1.3);
   for(let i=-12;i<=12;i+=4)for(let j=178;j<281;j+=5)if(rnd()<.81)rect(i,j,1.8,3,rnd()>.55?'#f8c483':'#a4e1ff');
   rect(-9,165,18,7,'#fa8d54');rect(-5,153,10,9,'#fffbc3');line([0,151,0,118],'#ffe594',1.6);dot(0,115,2,'#ffc769');c.restore();
  }
 }
 state=112;rect(311,294,389,130,grad(293,351,'#282d58','#0d1530'));
 for(let i=0;i<650;i++){
  let a=375+250*rnd(),h=rnd(),b=294+57*h;
  rect(a,b,1+9*rnd(),rnd()*1.4,(Math.abs(a-(500-dx))<16&&rnd()>.3)?'#ffbc6899':rnd()>.5?'#fab6a04a':'#81cefa66')
 }
 c.restore()
}
function doorway(){
 const shadow=sk?'#a08871':cl?'#83858c':'#321f36';
 poly([369,343,656,346,930,480,488,480],shadow);
 poly([389,347,620,347,840,480,525,480],sk?'#e6d8bc':cl?'#e9e6dc':grad(345,480,'#efa569','#b94d38'));
 arch(517,337,285,42);c.fillStyle=shadow;c.fill();if(sk){c.strokeStyle=ink;c.stroke()}
 arch(500,347,289,48);c.fillStyle=sk?'#dfcfaf':cl?'#f3f0e7':grad(46,350,'#ffcd76','#ff8b42','#d75e34');c.fill();
 c.save();c.clip();
 if(!cl){
  state=731;
  for(let i=0;i<170;i++){
   let a=rnd()*Math.PI;
   const b=500+Math.cos(a)*151,d=192-Math.sin(a)*151;
   line([b,d,b-Math.cos(a)*rnd()*38,d+Math.sin(a)*rnd()*36],sk?'#67524274':'#76263367',.6+rnd()*1.5)
  }
  for(let i=0;i<200;i++){let ax=355+rnd()*288,ay=188+rnd()*160;line([ax,ay,ax+rnd()*11-4,ay-rnd()*40],sk?'#67524274':'#7529414d',.5+rnd()*2)}
 }
 c.restore();arch(500,347,289,48);c.lineWidth=sk?2:2.2;c.strokeStyle=sk?ink:cl?'#c7c6c5':'#ffe29d';c.stroke();
 arch(500,348,253,67);c.fillStyle=shadow;c.fill();
 if(sk||cl){
  arch(500,349,233,80);c.fillStyle=sk?'#f5e9ce':grad(95,348,'#b4b7c1','#f4f1e8');c.fill();c.save();c.clip();
  state=713;for(let a=375;a<640;a+=16){let b=194+rnd()*80;rect(a,b,14,306-b,sk?'#b7a689':'#a1a4ae');rect(a,b,6,304-b,sk?'#d7c6a6':'#e2dfd9')}
  poly([484,302,484,186,491,186,491,164,497,164,500,116,503,164,509,164,509,186,516,186,516,302],sk?'#c1aa8b':'#9a9da6',sk?ink:null,1.4);
  rect(375,297,250,60,sk?'#e8d7b9':'#d3d3d0');c.restore();
 }else{
  state=917;
  for(let j=0;j<45;j++){const a=392+rnd()*221,b=350+Math.pow(rnd(),2)*45;rect(a+(b-350)*1.1,b,2+rnd()*24,1.3,'#ffdc9085')}
 }
 if(sk){
  line([500,19,500,392],'#7435298c',1);line([26,297,964,297],'#7435298c',1);
  for(let off of [342,360,380,620,640,660])line([off,404,off,123],'#7435296c',.8);
  for(let off of [-280,126,1000,1370])line([500,297,off,480],'#74352975',1.2)
 }
}
function ground(){
 state=973;let rock=sk?'#87755e':cl?'#787a80':'#211930',rim=sk?'#c2ab87':cl?'#bab8b1':'#893c36';
 for(let i=0;i<140;i++){
  let a=rnd()*1000,b=318+rnd()*159,r=(b-311)*.093*rnd()+1;
  if(Math.abs(a-500)<175&&b<358)continue;
  if(cl&&r<6)continue;
  poly([a-r,b,a,b-r*.52,a+r*.6,b-r*.31,a+r,b,a+3*r,b+.17*r],rock);
  poly([a-r,b,a,b-r*.52,a+r*.4,b-r*.4],rim)
 }
 poly([0,368,91,392,121,412,179,418,222,441,313,450,453,483,0,483],rock);
 poly([1000,346,947,368,923,389,844,403,817,426,791,425,750,450,612,480,1000,480],rock);
 if(!cl)for(let [a,b,r] of [[91,400,55],[134,421,22],[213,450,36],[327,467,17],[899,416,64],[910,421,32],[845,444,30],[744,463,14],[943,391,21]]){
  for(let i=0;i<17;i++){
   const angle=-1.3+2.6*rnd(),l=r*(.4+rnd()*.8);
   poly([a-4,b,a+Math.sin(angle)*l,b-l*Math.cos(angle),a+3,b],rock);
  }
 }
}

sk=false;cl=false;ink='#37243a';grain();c=backdrop.getContext('2d');c.setTransform(1.8,0,0,1.8,0,0);state=912;sky();desert();doorway();ground();
let seen='';
return {
resize(w,h,q){let dpr=Math.min(2,devicePixelRatio,Math.sqrt([1e6,2.5e6,5e6][q]/w/h));canvas.width=w*dpr;canvas.height=h*dpr;seen=''},
draw(x,yy,zz,t){
 const key=[x,yy,zz].map(p=>Math.round(p*900)).join();if(key===seen)return;seen=key;
 y=yy;z=zz;
 c=art.getContext('2d');c.setTransform(1.8,0,0,1.8,0,0);c.drawImage(backdrop,0,0,1000,480);
 city(-x*153);arch(500,348,242,79);c.lineWidth=3;c.strokeStyle='#fff1b3';c.stroke();
 c.save();c.globalAlpha=.82;c.drawImage(paper,0,0,1000,480);c.restore();
 const W=canvas.width,H=canvas.height,scale=Math.max(Math.min(W/350,H/480),W/1000);
 let base=(H-scale*480)*.5,offset=(W-scale*1000)*.5;
 ctx.drawImage(art,offset,base,1000*scale,480*scale);
 if(base>0){ctx.drawImage(art,0,0,1800,2,offset,0,1000*scale,base+.5);ctx.drawImage(art,0,862,1800,2,offset,H-base-.5,1000*scale,base+1)}
}}
}