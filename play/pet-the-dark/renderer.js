import {folds,fluff,quadVS,quadFS,furVS,furFS} from './material.js'
import {clamp,smooth} from './field.js'
export function createRenderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',depth:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 function stage(type,source){
   const sh=gl.createShader(type);
   gl.shaderSource(sh,source);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
   return sh;
 }
 function link(v,f){
   const p=gl.createProgram(),a=stage(gl.VERTEX_SHADER,v),b=stage(gl.FRAGMENT_SHADER,f);
   gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   gl.deleteShader(a);gl.deleteShader(b);gl.useProgram(p);
   const u={p};
   for(let name of ['eye','size','grid','state','time','fleece','flow','noiseMap','focus','life','lamp','mood'])u[name]=gl.getUniformLocation(p,name);
   gl.uniform1i(u.fleece,0);gl.uniform1i(u.flow,1);gl.uniform1i(u.noiseMap,2);
   return u;
 }
 const quad=link(quadVS,quadFS),hair=link(furVS,furFS),textures=[];
 const T=gl.TEXTURE_2D;
 function tex(i,w,h,data){
   let tex=textures[i]??=gl.createTexture();
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(T,tex);
   gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(T,gl.TEXTURE_WRAP_S,i===2?gl.REPEAT:gl.CLAMP_TO_EDGE);
   gl.texParameteri(T,gl.TEXTURE_WRAP_T,i===2?gl.REPEAT:gl.CLAMP_TO_EDGE);
   gl.texImage2D(T,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 }
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 tex(2,256,256,fluff());
 let s=1,eyes=[],count=0,load=1,aspect=0,pending=false;
 function resolution(g){
   pending=false;
   const budget=1.6e6*load;
   s=Math.min(Math.sqrt(budget/(g.w*g.h)),window.devicePixelRatio||1,2.15);
   canvas.width=Math.max(1,Math.round(g.w*s));canvas.height=Math.max(1,Math.round(g.h*s));
   gl.viewport(0,0,canvas.width,canvas.height);
   count=Math.floor(Math.min(181000,canvas.width*canvas.height*(.124+.039*load)));
 }
 function layout(g){
   resolution(g);
   if(aspect!==g.w/g.h){
     const f=folds(g.w,g.h);
     tex(0,f.nx,f.ny,f.data);
     aspect=g.w/g.h;
   }
   tex(1,g.n,g.m,null);
   eyes=[...g.eyes].sort((a,b)=>a.y-b.y);
   draw(g);
 }
 function set(u,g,blink){
   gl.useProgram(u.p);
   gl.uniform2f(u.size,canvas.width,canvas.height);
   gl.uniform2f(u.grid,g.n,g.m);
   gl.uniform4f(u.focus,g.bloomX*s,g.bloomY*s,g.blanket*(g.reduced?.24:1),0);
   gl.uniform3f(u.life,blink,g.reduced?0:1,1);
   gl.uniform1f(u.time,g.time);
   gl.uniform3f(u.lamp,g.lamp.x,g.lamp.y,g.lamp.output);
 }
 function draw(g){
   // Resizing clears the WebGL buffer. Resize before painting so no empty
   // buffer is ever presented between quality levels.
   if(pending)resolution(g);
   const shock=g.surprise*(g.reduced?.25:1);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(T,textures[1]);
   gl.texSubImage2D(T,0,0,0,g.n,g.m,gl.RGBA,gl.UNSIGNED_BYTE,g.encode());
   set(quad,g,shock);
   gl.uniform4f(quad.eye,0,0,-1,0);gl.drawArrays(gl.TRIANGLE_FAN,0,4);
   set(hair,g,shock);
   gl.drawArrays(gl.POINTS,0,count);
   gl.useProgram(quad.p);
   for(let i=0;i<eyes.length+(g.dream?1:0);i++){
     const e=eyes[i]||g.dream;
     let f=e===g.dream?smooth(e.life):1;
     if(f<.01)continue;
     gl.uniform3f(quad.life,shock,g.reduced?0:1,f);
     gl.uniform4f(quad.eye,(e.x+e.sx)*s,(e.y+e.sy)*s,e.r*s*(.42+.58*f),e.rot);
     gl.uniform2f(quad.mood,e.irk||0,e.side||1);
     gl.uniform4f(quad.state,e.tx,e.ty,e.o,e.key);
     gl.drawArrays(gl.TRIANGLE_FAN,0,4);
   }
 }
 function adapt(g,fps){
   if(fps>33||load<=.42)return;
   let next=clamp(load*.73,.42,1);
   if(canvas.width*canvas.height>next*1.6e6+2000){load=next;pending=true}
 }
 return {layout,draw,adapt};
}
