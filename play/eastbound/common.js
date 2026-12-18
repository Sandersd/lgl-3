import * as T from './vendor/three.module.min.js';
export { T };
export const tau = Math.PI*2;
export function seed(n) {return ()=> (n=n*16807%2147483647)/2147483647;}
export const rgb = s => new T.Vector3((s>>16)/255,((s>>8)&255)/255,(s&255)/255);
export const u = val=>({value:val});
export const clock=u(0);
export const noise = `
float hash(vec2 p) {
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise2(vec2 p) {
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p) {return noise2(p)*.56+noise2(p*2.03)*.26+noise2(p*4.11)*.13+noise2(p*8.34)*.05;}
float grain(){ return hash(gl_FragCoord.xy)-.5; }
`;
const vs = `varying vec3 wp;varying vec3 N;varying vec2 tex;void main(){
 vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;N=mat3(modelMatrix)*normal;tex=uv;
 gl_Position=projectionMatrix*viewMatrix*p;
}`;
export function material(frag, uniforms={}, options={}){
 return new T.ShaderMaterial({uniforms:{t:clock,...uniforms},vertexShader:vs,fragmentShader:`
 uniform float t;varying vec3 wp;varying vec3 N;varying vec2 tex;
 `+noise+frag,...options});
}
export function add(scene,geometry,mat){
 const obj=new T.Mesh(geometry,mat);scene.add(obj);return obj;
}
export function sky(scene,frag,uniforms={}){
 const m=material(frag,uniforms,{depthTest:false,depthWrite:false,
  vertexShader:`varying vec3 wp;varying vec3 N;varying vec2 tex;
  void main(){
    tex=uv;N=vec3(0.);
    vec2 h=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
    wp=vec3(h,-1.);
    gl_Position=vec4(position.xy,1.,1.);
  }`});
 const obj=add(scene,new T.PlaneGeometry(2,2),m);obj.frustumCulled=false;obj.renderOrder=-1000;
 return m;
}
export function offAxis(cam,l,r,b,top){
 const {x,y,z}=cam.position,k=cam.near/z;
 cam.projectionMatrix.makePerspective((l-x)*k,(r-x)*k,(top-y)*k,(b-y)*k,cam.near,cam.far);
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}
export class Batch{
 constructor(){this.v=[];this.uv=[];this.aux=[];}
 tri(a,b,c,d=[0,0,0],ua=[0,0],ub=[1,0],uc=[1,1]){
  this.v.push(...a,...b,...c);this.uv.push(...ua,...ub,...uc);this.aux.push(...d,...d,...d)
 }
 quad(a,b,c,d,attr,w=1,h=1){
  this.tri(a,b,c,attr,[0,0],[w,0],[w,h]);this.tri(a,c,d,attr,[0,0],[w,h],[0,h])
 }
 build(){
  const g=new T.BufferGeometry();
  for(const [k,list,n] of [['position',this.v,3],['uv',this.uv,2],['details',this.aux,3]])g.setAttribute(k,new T.Float32BufferAttribute(list,n));
  g.computeVertexNormals();return g;
 }
}
export const batchVS=`varying vec3 wp,N,D; varying vec2 tex;
attribute vec3 details;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;N=mat3(modelMatrix)*normal;tex=uv; D=details;
 gl_Position=projectionMatrix*viewMatrix*p;
}`;
