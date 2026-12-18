export const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
export const neutral={pairs:2,length:1,legs:1,neck:1,bulk:1,bend:0,heads:1}
export const bounds={pairs:[1,8,1,'Leg pairs'],length:[.55,3.6,.05,'Stretch'],legs:[.52,1.7,.02,'Stilts'],neck:[.55,1.85,.05,'Neck'],bulk:[.65,1.65,.05,'Girth'],bend:[-1,1,.05,'Spine'],heads:[1,3,1,'Heads']}
export function scrub(d){
 const res={...d}
 for(const [k,[l,h,s]] of Object.entries(bounds)){
  const val=clamp(Number.isFinite(d[k])?d[k]:neutral[k],l,h)
  res[k]=s===1?Math.round(val):val
 }
 return res
}
export function spring(o,target,dt,k=17,z=.59){
 const x=o.x-target,v=o.v,h=k*Math.sqrt(1-z*z),f=Math.exp(-z*k*dt),c=Math.cos(h*dt),s=Math.sin(h*dt)/h
 o.x=target+f*(x*c+(v+z*k*x)*s);o.v=f*(v*c-(z*k*v+k*k*x)*s)
}
