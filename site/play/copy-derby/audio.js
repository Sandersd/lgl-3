// Copy Derby | Small mechanical orchestra
// All envelopes run on the audio clock. No samples, microphone or network.
const clamp = x => Number.isFinite(x) ? Math.max(0, Math.min(x, 1)) : 0
const jitter = spread => 1 + spread * (Math.random() * 2 - 1)
const periods = { hoof:.058, click:.038, grab:.05, drop:.052, scan:.15,
  gate:.11, print:.23, tear:.1, whinny:.75, beep:.11, go:.6, win:1.1,
  boost:.18, stumble:.23, stamp:.1 }

export class DerbyAudio {
  constructor() {
    this.on = false
    this.paused = true
    this.last = new Map()
    this.voices = new Set()
    this.beat = 0
    this.motor = null
  }

  _open() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return false
    const c = this.ctx = new Audio({latencyHint:'interactive'})
    this.master = c.createGain()
    this.master.gain.value = 0
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.knee.value = 9
    limiter.ratio.value = 5
    limiter.attack.value = .003
    limiter.release.value = .12
    this.master.connect(limiter).connect(c.destination)
    // Shared noise strip, played back at a different point on each strike.
    this.noise = c.createBuffer(1, Math.floor(c.sampleRate * 1.25), c.sampleRate)
    const strip = this.noise.getChannelData(0)
    for(let i=0;i<strip.length;i++) strip[i] = 2*Math.random()-1
    const coefs = new Float32Array([0,1,.66,.62,.46,.28,.21,.1,.06,.035,.02])
    this.brass = c.createPeriodicWave(new Float32Array(coefs.length), coefs)
    return true
  }

  toggle() {
    if (this.on) {
      this.on = false
      this.quiet()
      return false
    }
    try {
      if ((!this.ctx || this.ctx.state === 'closed') && !this._open()) return false
      this.on = true
      this.resume()
      this.fx('click')
      return true
    } catch {
      this.on = false
      this.ctx?.close?.().catch?.(()=>{})
      this.ctx = null
      return false
    }
  }

  quiet() {
    this.paused = true
    const c = this.ctx
    if (!c || c.state === 'closed') return
    clearTimeout(this.sleep)
    const now = c.currentTime
    const g = this.master.gain
    g.cancelScheduledValues(now)
    g.setTargetAtTime(0, now, .004)
    // Stop the future notes too, so an old finish sting never resumes mid-scan.
    this._stopMotor(now+.022)
    for (const src of this.voices) {
      try { src.stop(now+.022) } catch {}
    }
    this.voices.clear()
    this.last.clear()
    this.sleep = setTimeout(()=>{
      if (this.paused && c.state==='running') c.suspend().catch(()=>{})
    },40)
  }

  resume() {
    const c = this.ctx
    if (!this.on || !c || c.state === 'closed') return
    clearTimeout(this.sleep)
    if (c.state !== 'running') c.resume().catch(()=>{})
    this.paused = false
    const g = this.master.gain
    g.cancelScheduledValues(c.currentTime)
    g.setTargetAtTime(.77,c.currentTime,.004)
  }

  _noiseSource(hz, q) {
    const c=this.ctx, s=c.createBufferSource(), filter=c.createBiquadFilter()
    s.buffer=this.noise
    s.loop=true
    filter.type='bandpass'
    filter.Q.value=q
    filter.frequency.value=hz
    s.connect(filter)
    return [s,filter]
  }

  _stopMotor(at) {
    const m=this.motor
    if (!m) return
    clearTimeout(m.rest)
    m.output.gain.cancelScheduledValues(this.ctx.currentTime)
    m.output.gain.setTargetAtTime(0,this.ctx.currentTime,.004)
    for (const source of m.sources) source.stop(at)
    this.motor=null
  }

  // A rubber belt, two gears and the shush of the carriage on its rails.
  motion(speed) {
    if (!this.on || this.paused) return
    const v=clamp(speed), c=this.ctx, t=c.currentTime
    let m=this.motor
    if (!m) {
      if (v<=0) return
      const output=c.createGain()
      output.gain.value=0
      output.connect(this.master)
      const gear=(kind,level)=>{
        const o=c.createOscillator(), g=c.createGain()
        o.type=kind
        g.gain.value=level
        o.connect(g).connect(output)
        o.start(t)
        return o
      }
      const belt=gear('triangle',.068), wheel=gear('sine',.025)
      const [rails,filter]=this._noiseSource(780,.93)
      const breath=c.createGain()
      breath.gain.value=.105
      filter.connect(breath).connect(output)
      rails.start(t)
      m=this.motor={v:0,output,belt,wheel,filter,sources:[belt,wheel,rails]}
    }
    if (v===m.v || (v>0 && m.v>0 && Math.abs(v-m.v)<.012)) return
    const was=m.v
    m.v=v
    if (!was) clearTimeout(m.rest)
    const slide=(p,value,lag)=>{
      p.cancelScheduledValues(t)
      p.setTargetAtTime(value,t,lag)
    }
    slide(m.output.gain,v>0?.28+.72*v:0,.023)
    slide(m.belt.frequency,58+130*v,.043)
    slide(m.wheel.frequency,203+478*v,.059)
    slide(m.filter.frequency,650+2850*v,.051)
    // Keep the belt coasting through short reversals.
    if (!v) m.rest=setTimeout(()=>{
      if (this.motor===m && !m.v) this._stopMotor(c.currentTime+.025)
    },240)
  }

  fx(name,amount=1) {
    if (!this.on || this.paused || !Object.hasOwn(periods,name)) return
    const c=this.ctx, now=c.currentTime
    if (name==='print' || name==='gate') this.motion(0)
    if (now-(this.last.get(name)??-1)<periods[name]) return
    this.last.set(name,now)
    const a=clamp(amount), play=now+.003
    if (!a) return

    // Voice budget includes future notes. Spare headroom for the finish line.
    const cap=name==='hoof'?18:name==='win'?56:34
    const note=(kind,f,end,gain,dur,delay=0,attack=.002,q=1,curve=null)=>{
      if (this.voices.size>=cap) return
      const at=play+delay, e=c.createGain()
      let src, node
      if (kind==='air') [src,node]=this._noiseSource(f,q)
      else {
        node=src=c.createOscillator()
        if (kind==='brass') src.setPeriodicWave(this.brass)
        else src.type=kind
      }
      const pitch=node.frequency
      pitch.setValueAtTime(f,at)
      if (curve) {
        for (const [dt,hz] of curve) pitch.exponentialRampToValueAtTime(hz,at+dt)
      } else if (end!==f) pitch.exponentialRampToValueAtTime(end,at+dur)
      const vol=Math.max(.0002,gain*a)
      e.gain.setValueAtTime(0,at)
      e.gain.linearRampToValueAtTime(vol,at+attack)
      if (kind==='brass') e.gain.linearRampToValueAtTime(vol*.65,at+dur*.63)
      e.gain.exponentialRampToValueAtTime(.0001,at+dur)
      node.connect(e).connect(this.master)
      this.voices.add(src)
      src.onended=()=>{
        this.voices.delete(src)
        src.disconnect()
        if (node!==src) node.disconnect()
        e.disconnect()
      }
      if (kind==='air') src.start(at, Math.random())
      else src.start(at)
      src.stop(at+dur+.008)
    }
    const ping=(f,g,d,at=0)=>note('sine',f,f*.997,g,d,at)
    const air=(f,end,g,d,at=0,attack=.002,q=1)=>note('air',f,end,g,d,at,attack,q)
    const knock=(f,g,d,at=0)=>note('triangle',f,f*.5,g,d,at)
    const clack=(time,pitch=1,weight=1)=>{
      knock(640*pitch,.115*weight,.042,time)
      air(4100*pitch,1900,.157*weight,.028,time,.001,.62)
      knock(340*pitch,.074*weight,.049,time+.022)
    }
    const brass=(midi,delay,dur,g=.129)=>{
      const f=440*Math.pow(2,(midi-69)/12)
      note('brass',f*.93,f,g,dur,delay,.012,1,[[.018,f*1.01],[.055,f],[dur,f*.99]])
      ping(f*.5,g*.39,dur,delay+.009)
    }

    switch (name) {
      case 'click':
        clack(0,jitter(.05))
        break
      case 'grab':
        air(3600,680,.16,.082,0,.011)
        ping(895,.056,.11)
        ping(2050,.021,.09)
        break
      case 'drop':
        knock(225,.148,.118)
        air(2700,920,.14,.056)
        ping(807,.088,.2)
        ping(1942,.039,.11)
        if (a>.45) { knock(317,.055,.081,.073); ping(809,.044,.14,.074) }
        break
      case 'scan':
        clack(0,.8)
        note('triangle',64,341,.111,.338,.025,.078)
        air(450,2900,.115,.42,.03,.092)
        ping(1070,.047,.13,.038)
        break
      case 'gate':
        air(1320,2760,.17,.149,0,.01,.6)
        knock(192,.205,.118)
        clack(.06,.72)
        ping(1148,.093,.44,.075)
        ping(1792,.04,.3,.077)
        break
      case 'print':
        air(1050,4200,.213,.56,0,.135,.62)
        note('triangle',107,262,.089,.49,0,.11,1,[[.109,262],[.24,228],[.48,76]])
        for(let i=0;i<6;i++) knock(397-25*i,.052,.048,.061*i+.028)
        clack(.367,.65,.78)
        break
      case 'tear':
        air(1180,6600,.184,.214,0,.024,.49)
        for(let i=0;i<8;i++) air(2800*jitter(.41),1620,.155,.034,i*.016,.001,.71)
        knock(495,.055,.031,.128)
        break
      case 'stamp':
        knock(167,.279,.132)
        knock(380,.082,.08,.001)
        air(2500,820,.27,.056,.002,.002,.55)
        clack(.082,.84,.49)
        break
      case 'whinny': {
        const path=[[.095,920],[.14,843],[.166,958],[.21,730],[.25,843],
          [.29,590],[.33,700],[.37,480],[.41,556],[.49,304],[.54,367],[.6,220]]
        note('triangle',280,220,.12,.73,0,.116,1,path)
        note('brass',139,110,.073,.74,.01,.143,1,path.map(([t,f])=>[t,f*.502]))
        air(750,3880,.139,.326,0,.084)
        air(1900,450,.11,.155,.398,.022)
        break
      }
      case 'beep':
        ping(659,.103,.228)
        ping(1318,.034,.145)
        break
      case 'go':
        ping(1318,.1,.591)
        brass(69,.012,.113)
        brass(73,.111,.13)
        brass(76,.219,.27)
        knock(104,.19,.22)
        break
      case 'win':
        // Short swung call and response in A, ending on a sixth.
        for (const [m,t,d] of [[64,0,.143],[69,.143,.201],[73,.367,.121],
           [76,.476,.18],[74,.68,.102],[73,.779,.125],[69,.926,.54],
           [64,.93,.49],[78,.94,.46]]) brass(m,t,d,m===78?.066:.126)
        for(const t of [0,.48,.925]) knock(133,.15,.165,t)
        air(6200,3500,.094,.52,.925,.015,.69)
        break
      case 'hoof': {
        const n=this.beat++%4, base=[235,336,288,206][n]*jitter(.089)
        knock(base,.097,.076)
        ping(base*2.23,.023,.042)
        air(2600,1150,.074,.035,0,.001,.72)
        if (n===0 || n===2) {
          knock(base*1.28,.053,.047,.027)
          air(3400,1500,.039,.05,.026,.003)
        }
        break
      }
      case 'boost':
        air(460,4540,.148,.258,0,.059)
        note('triangle',234,1360,.067,.242,0,.063)
        ping(1109,.049,.171,.087)
        break
      case 'stumble':
        knock(186,.128,.128)
        air(4900,506,.19,.25,0,.014,.68)
        note('triangle',452,124,.096,.244,.011,.016)
        clack(.106,.78,.68)
        break
    }
  }
}
