// Canvas path for displays without hardware GL. Cache the directional nap and its
// shading, then bend individual fibers with the surface pressure field.
import {folds} from './material.js'
import {clamp,rand32,smooth} from './field.js'

const TAU=2*Math.PI;
function sheet(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
function linen(g,W,H){
 const {data,nx,ny}=folds(g.w,g.h),rnd=rand32(1831);
 const tile=sheet(W,H),b=tile.getContext('2d'),image=b.createImageData(W,H),light=image.data;
 const tufts=new Float32Array(W*H);
 for(let y=0,k=0;y<H;y++){
   let row=y*(ny-1.001)/H,j=row|0,v=row-j;
   for(let x=0;x<W;x++,k++){
      let col=x*(nx-1.001)/W,i=col|0,u=col-i;
      const a=4*(j*nx+i),c=a+4*nx,h0=(1-u)*(1-v),h1=u*(1-v),h2=(1-u)*v,h3=u*v;
      let dx=(data[a]*h0+data[a+4]*h1+data[c]*h2+data[c+4]*h3)/127.5-1,
          dy=(data[a+1]*h0+data[a+5]*h1+data[c+1]*h2+data[c+5]*h3)/127.5-1,
          nz=(data[a+3]*h0+data[a+7]*h1+data[c+3]*h2+data[c+7]*h3)/255,
          z=(data[a+2]*h0+data[a+6]*h1+data[c+2]*h2+data[c+6]*h3)/127.5-1;
      let diff=Math.max(0,-.51*dx-.588*dy+.626*nz),bright=clamp(.59+z*.55+diff*.33,0,1),
          sheen=Math.max(0,1-Math.abs(.76*dy+.65*nz))**3.5,
          rim=clamp(1.12-nz,0,1)**2.3;
      let fibre=tufts[k]=(rnd()-.5)*.69+(y>0?tufts[k-W+(x>0&&rnd()<.4?-1:0)]*.54:0);
      let f=(.11+.38*diff+.24*rim+.24*sheen)*(.55+.55*bright),
          q=f*f*Math.max(0,bright-.28),r=sheen*(.54+.48*bright),
          gloss=(1+fibre*.42+(rnd()-.5)*.072)*255;
      light[k*4]=(.063+f*.646+q*.36+r*.336)*gloss;
      light[k*4+1]=(.003+f*.041+q*.149+r*.162)*gloss;
      light[k*4+2]=(.021+f*.143+q*.147+r*.177)*gloss;
      light[k*4+3]=255;
   }
 }
 // Soften silhouette discontinuities before laying fibers across them.
 // Reuse the tuft buffer for two short separable binomial filters.
 const tmp=new Uint8ClampedArray(tufts.buffer);
 if(W>4 && H>4){
   tmp.set(light);
   for(let y=0;y<H;y++)for(let x=2;x<W-2;x++){
     for(let i=4*(x+y*W),end=i+3;i<end;i++)
       tmp[i]=(light[i-8]+light[i+8]+4*(light[i-4]+light[i+4])+6*light[i])/16;
   }
   const n=W*4;
   for(let i=2*n;i<tmp.length-2*n;i++){
     const blur=(tmp[i-2*n]+tmp[i+2*n]+4*(tmp[i-n]+tmp[i+n])+6*tmp[i])/16;
     light[i]=.84*blur+.16*light[i]
   }
 }
 // Lay down tapered filaments with fractional coverage across each row.
 const stride=clamp(Math.min(W,H)*.011,3,10);
 for(let i=0;i<W*H*.183;i++){
   const x=rnd()*W,y=(rnd()*H)|0,root=(y*W+(x|0))*4;
   const lean=rnd()*.7-.27,len=stride*(.37+rnd()),spark=rnd()**4*30;
   const r=light[root],green=light[root+1],blue=light[root+2];
   for(let j=1;j<len&&j<=y;j++){
     const pos=x+lean*j,ix=Math.floor(pos),t=j/len;
     if(ix<0||ix+1>=W)break;
     const taper=.53*(1-t*t),shine=.82+.42*t;
     for(let k=0;k<2;k++){
       const a=((y-j)*W+ix+k)*4,weight=taper*(k?pos-ix:1-(pos-ix));
       light[a]+=(r*shine+spark-light[a])*weight;
       light[a+1]+=(green*shine+spark*.32-light[a+1])*weight;
       light[a+2]+=(blue*shine+spark*.44-light[a+2])*weight;
     }
   }
 }
 b.putImageData(image,0,0);
 return {image,tile}
}

export function quiet(canvas){
 const c=canvas.getContext('2d',{alpha:false});
 let cloth,paint,frame,dirty=false,nap,first,last;
 function layout(g){
   const scale=Math.min(window.devicePixelRatio||1,1.85,1470/Math.max(g.w,g.h),Math.sqrt(1.23e6/(g.w*g.h)));
   const W=canvas.width=Math.max(1,Math.round(g.w*scale)),H=canvas.height=Math.max(1,Math.round(g.h*scale));
   c.setTransform(W/g.w,0,0,H/g.h,0,0);
   first=new Int16Array(g.m);last=new Int16Array(g.m);
   const {tile,image}=linen(g,W,H);
   cloth=image.data;nap=tile;paint=nap.getContext('2d');frame=paint.createImageData(W,H);
   dirty=false;
 }
 function comb(g){
   const {n,m,z,tr,px,py}=g,W=nap.width,H=nap.height;
   let top=m,bottom=-1;first.fill(n);last.fill(-1);
   for(let k=0;k<n*m;k++){
     if(Math.abs(z[k])+Math.abs(px[k])+Math.abs(py[k])+tr[k]<.008)continue;
     const x=k%n,y=(k/n)|0;
     first[y]=Math.min(first[y],x);last[y]=x;top=Math.min(top,y);bottom=y
   }
   if(top>bottom&&!dirty)return;
   // Reuse the pristine cloth between strokes. Active texels displace actual
   // fiber roots, then alter their specular response as the hand changes course.
   const dst=frame.data;dst.set(cloth);
   dirty=top<=bottom;
   if(dirty){
     const strideX=n/W,strideY=m/H,ox=.5,oy=.5;
     const y0=Math.max(0,Math.floor((top-1+oy)/strideY)),y1=Math.min(H,Math.ceil((bottom+1+oy)/strideY));
     const move=Math.min(H,W)*(g.reduced?.004:.019);
     for(let y=y0;y<y1;y++){
       const sy=clamp((y+.5)*strideY-oy,0,m-1.001),j=sy|0,t=sy-j;
       const left=Math.min(first[j],first[j+1]),right=Math.max(last[j],last[j+1]);
       if(right<left)continue;
       const x0=Math.max(0,Math.floor((left-1+ox)/strideX)),x1=Math.min(W,Math.ceil((right+1+ox)/strideX));
       for(let x=x0;x<x1;x++){
         const sx=clamp((x+.5)*strideX-ox,0,n-1.001),i=sx|0,l=sx-i,a=j*n+i,b=a+n;
         const f0=(1-l)*(1-t),f1=l*(1-t),f2=(1-l)*t,f3=l*t;
         const dx=px[a]*f0+px[a+1]*f1+px[b]*f2+px[b+1]*f3,
         dy=py[a]*f0+py[a+1]*f1+py[b]*f2+py[b+1]*f3,
         dent=z[a]*f0+z[a+1]*f1+z[b]*f2+z[b+1]*f3,
         trace=tr[a]*f0+tr[a+1]*f1+tr[b]*f2+tr[b+1]*f3;
         if(trace+Math.abs(dx)+Math.abs(dy)+Math.abs(dent)<.004)continue;
         // Interpolate at the displaced fiber position to avoid pixel jumps.
         const u=clamp(x-dx*move,0,W-1),v=clamp(y-(dy+dent*.74)*move,0,H-1);
         const ix=u|0,iy=v|0,fx=u-ix,fy=v-iy;
         const k=(y*W+x)*4,s=(iy*W+ix)*4,ss=ix<W-1?s+4:s;
         const row=iy<H-1?W*4:0;
         const slope=(z[b]-z[a])*(1-l)+(z[b+1]-z[a+1])*l;
         const f=clamp(1+dx*.24-dy*.33+trace*.23+dent*.22+slope*.61,.54,1.58);
         let value=f;
         for(let h=0;h<3;h++){
           const above=cloth[s+h]*(1-fx)+cloth[ss+h]*fx;
           const below=cloth[s+row+h]*(1-fx)+cloth[ss+row+h]*fx;
           const color=above*(1-fy)+below*fy;
           if(h===0 && color*f>205){
             const peak=color*f-205;
             value=(205+peak/(1+peak/45))/color
           }
           dst[k+h]=color*value+trace*(h===0?4:1);
         }
       }
     }
   }
   paint.putImageData(frame,0,0)
 }
 // The same elliptical Gaussian as pool() in material.js.
 function pool(x,y,light){
   const dy=y-light.y,axis=x-light.x+(.34-.44*(light.x-.5))*dy;
   return Math.exp(-5.85*axis*axis-1.24*dy*dy)
 }
 function pendulum(g){
   const light=g.lamp,slant=.34-.44*(light.x-.5);
   c.save();
   c.translate(g.w*light.x,g.h*light.y);
   c.transform(g.w/Math.sqrt(5.85),0,-g.w*slant/Math.sqrt(1.24),g.h/Math.sqrt(1.24),0,0);
   const gradient=c.createRadialGradient(0,0,0,0,0,3);
   for(let i=0;i<=24;i++){
     const hit=Math.exp(-((i/8)**2)),amount=(.29+.53*hit)*light.output;
     gradient.addColorStop(i/24,'rgba(3,0,7,'+(1-amount)+')')
   }
   c.fillStyle=gradient;c.fillRect(-5,-5,10,10);c.restore();
 }
 function eye(e,g){
   let r=e.r*(e.life===undefined?1:smooth(e.life));if(r<1)return;
   const o=e.o,irk=e.irk||0;
   const lids=()=>{c.beginPath();c.moveTo(-1,0);c.quadraticCurveTo(0,.4-o*1.84,1,0);c.quadraticCurveTo(0,.4+o*1.17,-1,0)};
   const hit=pool((e.x+e.sx)/g.w,(e.y+e.sy)/g.h,g.lamp);
   const glow=smooth((.48-hit)/.42)*smooth((o-.08)/.68);
   c.save();c.translate(e.x+e.sx,e.y+e.sy);c.rotate(e.rot-irk*(e.side||1)*.17);c.scale(r,r);
   c.beginPath();c.ellipse(0,0,1.4,1.4,0,0,TAU);
   const lid=c.createRadialGradient(0,0,.18,0,0,1.4);lid.addColorStop(0,'#18020a');lid.addColorStop(.49,'#4206198c');lid.addColorStop(.73,'#23020f80');lid.addColorStop(1,'#41031c00');c.fillStyle=lid;c.fill();
   if(glow>0){
     c.save();c.scale(1,.51+.34*o);c.globalAlpha=glow;
     const aura=c.createRadialGradient(0,.05,.38,0,.05,1.38);
     aura.addColorStop(0,'#b1e9e72a');aura.addColorStop(.53,'#97dad817');aura.addColorStop(1,'#84d9ec00');
     c.fillStyle=aura;c.fillRect(-1.5,-1.5,3,3);c.restore()
   }
   lids();
   c.lineWidth=.095;c.strokeStyle='#200312';c.stroke();
   if(o<.018){c.restore();return}
   c.clip();
   const opal=c.createRadialGradient(-.25,-.26,.14,0,0,1);
   opal.addColorStop(0,'#ffcfc2');opal.addColorStop(.38,'#a8d8d7');opal.addColorStop(.65,'#af98b5');opal.addColorStop(.87,'#624f66');opal.addColorStop(1,'#170d13');
   c.fillStyle=opal;c.fillRect(-1,-1,2,2);
   c.save();c.translate(.36*e.tx,.31*e.ty);
   const iris=c.createRadialGradient(0,0,.1,0,0,.596);
   iris.addColorStop(0,'#483346');iris.addColorStop(.5,'#d1baa1');iris.addColorStop(.79,e.key>.42?'#7fa7a6':'#a27891');iris.addColorStop(1,'#241625');
   const disk=(x,y,a,b,fill)=>{c.beginPath();c.ellipse(x,y,a,b,0,0,TAU);c.fillStyle=fill;c.fill()};
   disk(0,0,.59,.59,iris);
   const seed=rand32(e.i);
   for(let i=0;i<113;i++){
      let l=TAU*seed(),x=Math.cos(l),y=Math.sin(l);
      c.beginPath();c.lineWidth=seed()*.026;c.strokeStyle=seed()<.5?'#fff7ef4a':'#18071d52';c.moveTo(.263*x,.263*y);c.lineTo(.56*x,.56*y);c.stroke();
   }
   if(glow>0){
     c.globalAlpha=glow;
     const gleam=c.createRadialGradient(0,0,.14,0,0,.58);
     gleam.addColorStop(0,'#ecfffa00');gleam.addColorStop(.56,'#b1fff581');gleam.addColorStop(1,'#a6ecff00');
     disk(0,0,.58,.58,gleam);c.globalAlpha=1
   }
   disk(0,0,.268*(1-.38*irk),.41*(1-.38*irk),'#0e0a17');c.restore();
   c.globalAlpha=clamp(1-(.75+.25*hit)*(.29+.71*g.lamp.output),0,1);
   c.fillStyle='#12051e';c.fillRect(-1.3,-1.3,2.6,2.6);
   // Shade the rim where the lids meet the wet surface.
   c.globalAlpha=1;
   lids();
   for(let j=5;j>0;j--){
     c.strokeStyle='rgba(22,2,17,'+(.43/j)+')';c.lineWidth=.047*j;c.stroke()
   }
   c.globalAlpha=(.75+.25*hit)*g.lamp.output;
   const sx=.73*(g.lamp.x-.44)-.154*(e.x/g.w-.5),sy=.65*(g.lamp.y-.33)-.154*(e.y/g.h-.5);
   disk(-.27+sx,-.335+sy,.15,.083,'#fff7e3cf');disk(.11+sx,-.23+sy,.045,.045,'#fff');
   c.restore();
 }
 function draw(g){
   comb(g);
   c.drawImage(nap,0,0,g.w,g.h);pendulum(g);
   for(const a of g.eyes)eye(a,g);
   if(g.dream)eye(g.dream,g)
 }
 return {layout,draw,adapt:()=>{}}
}
