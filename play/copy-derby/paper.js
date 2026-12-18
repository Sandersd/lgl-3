import {makeRunner,measureRunner,drawRunner,stepRunner} from './runners.js'
const ink='#201f21'
export function saveCard(item){
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350
 const c=canvas.getContext('2d'),d=item.dna
 const box=(x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(x,y,w,h)}
 const txt=(text,x,y,size,type='Race',align='center',max=858,color=ink)=>{
  c.textAlign=align;c.fillStyle=color;c.font=(type==='Mono'?'':'700 ')+size+'px '+type
  c.fillText(text,x,y,max)
 }
 box(0,0,1080,1350,'#ffbd18')
 for(let j=0;j<25;j++)for(let i=0;i<20;i++)if(!((i+j)%2))box(i*54,j*54,54,54,'#ffcf35')
 c.save();c.translate(540,675);c.rotate(-.045)
 c.shadowColor='#71260f88';c.shadowOffsetY=17;c.shadowBlur=26
 box(-462,-589,924,1178,'#fff9e9');c.shadowColor='transparent'
 for(let i=0;i<18;i++)for(let j=0;j<3;j++)if((i+j)%2)for(let side of [-414,198])box(side+i*12,j*12-523,12,12,ink)
 txt('LOOKS GOOD LABS',0,-497,32,'Mono')
 c.save();c.transform(1,0,-.16,1,0,0);txt('COPY DERBY',-55,-329,172);c.restore()
 const dim=measureRunner(d),scale=Math.min(835/dim.w,437/dim.h)
 drawRunner(c,makeRunner(d),0,-70+dim.h*scale*.5,scale,ink,'#e73922')
 txt(item.name.toUpperCase(),0,252,113)
 c.lineWidth=3;c.strokeStyle=ink;c.setLineDash([14,9])
 for(let y of [292,429]){c.beginPath();c.moveTo(-410,y);c.lineTo(410,y);c.stroke()}
 for(let [x,val,k] of [[-280,d.pairs*2,'LEGS'],[0,d.heads,d.heads>1?'HEADS':'HEAD'],[280,d.length.toFixed(1)+'×','BODY']]){
  txt(val,x,365,65);txt(k,x,402,25,'Mono')
 }
 let l=-409;while(l< -72){const z=2+Math.abs(Math.sin(l*d.seed))**3*11;box(l,465,z,58,ink);l+=z+4+Math.sin(l*.2)*3}
 txt('CD-'+String(item.id).padStart(4,'0'),-45,505,30,'Mono','left')
 txt(item.wins+' W / '+item.starts+' RACES',408,505,25,'Mono','right',232)
 c.restore()
 const a=document.createElement('a')
 a.href=canvas.toDataURL('image/png');a.download='Copy-Derby-'+(item.name.replace(/[^a-z0-9]+/gi,'-')||'print')+'-'+item.id+'.png';a.click()
}
export function escapePaper(h,from,to){
 const el=document.createElement('canvas'),c=el.getContext('2d'),runner=makeRunner(h.dna),dim=measureRunner(h.dna)
 const W=Math.max(108,Math.min(235,from.width)),H=W*.72
 el.width=W*2;el.height=H*2;el.setAttribute('aria-hidden','true')
 el.style.cssText='position:fixed;left:0;top:0;z-index:8;pointer-events:none;filter:drop-shadow(0px 2px 1px #fdf7de);width:'+W+'px;height:'+H+'px'
 document.body.append(el)
 const start=performance.now(),x0=from.x+from.width*.5,y0=from.top+from.height*.55,x1=to.x+to.width*.5,y1=to.y+to.height*.39
 let last=start
 function leap(t){
 const q=Math.max(0,(t-start)/940)
 if(q>=1||document.hidden){el.remove();return}
 let a=q*q*(3-2*q),z=1-.94*Math.pow(q,3),s=Math.min(W*.91/dim.w,H*.8/dim.h)
 stepRunner(runner,Math.min(.12,(t-last)/1000)*1.35,1);last=t
 c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,W,H);c.translate(W*.5,H*.5);c.scale(x1<x0?-1:1,1)
 drawRunner(c,runner,0,dim.h*s*.45,s,ink,'#e73922')
 el.style.transform='translate('+(x0+(x1-x0)*a-W/2)+'px,'+(y0+(y1-y0)*a-H/2-Math.sin(Math.PI*q)*Math.min(138,innerHeight*.21))+'px) scale('+z+')';requestAnimationFrame(leap)
 }
 requestAnimationFrame(leap)
}
