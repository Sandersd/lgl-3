// The sound of the fabric is generated locally. No recordings or microphone.
export class Nocturne {
 constructor(){this.on=false;this.muted=false}
 async toggle(){
   const AC=window.AudioContext||window.webkitAudioContext;
   if(!AC)return false;
   if(!this.ac){
      const a=this.ac=new AC();
      const gain=(to,value)=>{const n=a.createGain();n.gain.value=value;n.connect(to);return n};
      this.master=gain(a.destination,0);
      this.pan=a.createStereoPanner?a.createStereoPanner():gain(this.master,1);
      if(this.pan.pan)this.pan.connect(this.master);
      this.fur=gain(this.pan,0);this.hum=gain(this.pan,0);
      const noise=a.createBuffer(1,Math.floor(a.sampleRate*2),a.sampleRate);
      const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1;
      const src=a.createBufferSource();src.buffer=noise;src.loop=true;
      this.felt=a.createBiquadFilter();this.felt.type='bandpass';this.felt.frequency.value=610;this.felt.Q.value=.72;
      src.connect(this.felt);this.felt.connect(this.fur);src.start();
      const breath=a.createBiquadFilter();breath.type='lowpass';breath.frequency.value=145;
      const soft=gain(this.hum,.64);src.connect(breath);breath.connect(soft);
      const pulse=gain(this.hum,.54),engine=a.createOscillator();
      const mod=gain(pulse.gain,.29);engine.frequency.value=22;engine.connect(mod);engine.start();
      for(let f of [64,64.6,128.3,193.2]){
        let o=a.createOscillator();o.frequency.value=f;o.connect(gain(pulse,f<100?.28:.054));o.start();
      }
   }
   await this.ac.resume();this.on=!this.on;this.gate(false);return this.on;
 }
 gate(hidden){
   if(!this.ac)return;
   this.muted=hidden;
   if(this.on&&!hidden&&this.ac.state==='suspended')this.ac.resume().catch(()=>{});
   const now=this.ac.currentTime;
   this.master.gain.setTargetAtTime(this.on&&!hidden?.71:0,now,.05);
   clearTimeout(this.timer);
   if(!this.on||hidden)this.timer=setTimeout(()=>{if(!this.on||this.muted)this.ac.suspend()},350);
 }
 update(g){
   if(!this.on||this.muted)return;
   let t=this.ac.currentTime,p=g.pointer;
   if(t<(this.next||0))return;
   this.next=t+.032;
   const moving=p.on?Math.min(1,p.speed):0, target=p.on?(p.down?.46:.15)+g.blanket*.39:0;
   this.fur.gain.setTargetAtTime(.26*moving,t,.066);
   this.felt.frequency.setTargetAtTime(370+1260*moving+230*g.surprise,t,.073);
   this.hum.gain.setTargetAtTime(target,t,.33);
   this.pan.pan?.setTargetAtTime(p.on?(p.x/g.w-.5)*1.25:0,t,.135);
 }
 poke(irk,size){
   if(!this.on||this.muted)return;
   const ac=this.ac,t=ac.currentTime;
   if(t<(this.after||0))return;
   this.after=t+.095;
   const f=(225-92*size)*(1+.11*irk),length=.135+.11*size;
   for(const h of [1,2]){
      const o=ac.createOscillator(),env=ac.createGain(),hz=f*h;
      o.connect(env);env.connect(this.pan);
      o.frequency.setValueAtTime(hz*.94,t);
      o.frequency.exponentialRampToValueAtTime(hz*(1.04+.28*irk),t+length*.21);
      o.frequency.exponentialRampToValueAtTime(hz*(.76-.23*irk),t+length);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(.083/(h*h),t+.015);
      env.gain.exponentialRampToValueAtTime(.0001,t+length);
      o.start(t);o.stop(t+length+.025);
   }
 }
 tone(awake){
   if(!this.on||this.muted)return;
   const ac=this.ac;
   for(let i=0;i<3;i++){
     let o=ac.createOscillator(),a=ac.createGain(),t=ac.currentTime+i*.061;
     o.connect(a);a.connect(this.pan);
     const f=(awake?[195,147,260]:[260,391,587])[i];
     o.frequency.setValueAtTime(awake?f*1.76:f*.995,t);
     o.frequency.exponentialRampToValueAtTime(f,t+.29);
     a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(awake?.043:.03,t+.027);
     a.gain.exponentialRampToValueAtTime(.0001,t+(awake?.38:1.88));
     o.start(t);o.stop(t+2);
   }
 }
}
