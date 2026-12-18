// Each strike excites a set of short, inharmonic modes. Render once per
// context so a chain collision requires only a buffer voice and a panner.
const clamp = (n, lo = 0) => Math.max(lo, Math.min(1, Number(n) || 0))
const pitch = [1, .82, 1.17, .93, 1.32]
const cooldown = {pin:.025, clink:.036, pluck:.054, snap:.06, release:.06, pulse:.09, weld:.08, ui:.036}
const volume = {pin:.53, clink:.245, pluck:.48, snap:.84, release:.43, pulse:.64, weld:.48, ui:.22}

// [frequency, seconds to decay by 60 dB, weight]
const modes = {
  latch: [[166,.092,.83],[419,.058,.54],[934,.098,.61],[1711,.17,.41],[3240,.084,.38],[5273,.063,.24]],
  ring: [[575,.056,.39],[1342,.136,.94],[2126,.24,.69],[3638,.164,.64],[4910,.11,.43],[7065,.079,.18]],
  string: [[149,.69,.68],[303,.59,.53],[473,.54,.44],[688,.401,.36],[1057,.264,.31],[1731,.187,.26],[2961,.128,.19]],
  crack: [[121,.179,.92],[272,.097,.61],[633,.051,.52],[1770,.148,.71],[2933,.103,.56],[5421,.074,.46]],
  body: [[78,.42,1],[161,.272,.43],[268,.221,.34],[462,.244,.22],[850,.144,.17]],
  click: [[606,.034,1],[1159,.048,.67],[2857,.026,.26]]
}

// D minor pentatonic. Sample two registers so little links ring with
// sufficient sustain while bass notes stay short enough for a rapid sweep.
const scale=[0,3,5,7,10]
const degrees=Array.from({length:14},(_,i)=>scale[i%5]+12*Math.floor(i/5))
const toneShapes=[
  // brightness, decay multiplier, inharmonic stretch
  [.72, 1.08, .003], [.55, .88, .002], [.87, 1.13, .001],
  [.48, 1.02, .005], [.9, 1.18, .009]
]
function samples(c) {
  const rate = Math.min(c.sampleRate, 32000)
  const bank = {}
  let seed = 72131
  const noise = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 2147483648 - 1)
  // A two-pole resonator gives an attack from rest, with no phase jump.
  function strike(out, offset, which, scale, weight, grit, decay = 1, attack = .00065) {
    const from = Math.floor(offset * rate)
    for (const [hz, tail, level] of typeof which==='string'?modes[which]:which) {
      const count = Math.min(out.length - from, Math.ceil(tail * decay * rate))
      const a = Math.PI * 2 * hz * scale / rate
      if (a > Math.PI * .94) continue
      const r = Math.exp(-6.908/(rate * tail * decay))
      const b = 2 * r * Math.cos(a), d = r*r
      let prev = 0, cur = Math.sin(a) * level * weight
      for (let i = 0; i < count; i++) {
        out[from+i] += cur * Math.min(1, i / (rate * attack))
        const next = b*cur - d*prev
        prev = cur
        cur = next
      }
    }
    let low = 0, amp = grit * weight
    const damp = Math.exp(-1/(.0043 * rate * decay))
    for (let i = from; i < out.length && amp > .001; i++) {
      const n = noise()
      low += (n-low) * .27
      out[i] += (n-low) * amp * Math.min(1,(i-from)/5)
      amp *= damp
    }
  }
  function voice(name, duration, render) {
    const buffer = c.createBuffer(1,Math.ceil(duration*rate),rate)
    const data = buffer.getChannelData(0)
    render((...args)=>strike(data,...args), data)
    let peak = .00001
    for (let i = 0; i < data.length; i++) peak = Math.max(peak,Math.abs(data[i]))
    for (let i = 0; i < data.length; i++) data[i] *= .91 / peak
    bank[name] = buffer
  }
  voice('ui',.055, hit => hit(0,'click',1,1,.25))
  voice('pin',.27, hit => {
    hit(0,'latch',1,1,.9)
    hit(.012,'ring',1.18,.4,.57)
    hit(.037,'latch',.94,.14,.44,.57)
  })
  voice('clink',.28, hit => {
    hit(0,'ring',1,1,.96)
    hit(.009,'ring',.92,.34,.47,.71)
  })
  voice('pluck',.72, hit => {
    hit(0,'string',1,1,.42)
    hit(.006,'ring',.73,.23,.64)
    hit(.029,'ring',1.19,.13,.73,.74)
  })
  voice('snap',.51, hit => {
    hit(0,'ring',1.15,.39,.8,.59)
    hit(.006,'crack',1,1,1.91,1.3)
    hit(.009,'body',1.26,.68,.3)
    hit(.017,'ring',.94,.84,1.38)
    hit(.049,'ring',1.16,.46,.87)
    hit(.094,'ring',.81,.27,.59)
    hit(.18,'latch',1.16,.09,.67)
  })
  voice('release',.41, hit => {
    hit(0,'latch',1.3,.92,.87)
    hit(.023,'ring',1.09,.66,.96)
    hit(.069,'ring',.89,.54,.73)
    hit(.138,'ring',.78,.22,.52)
  })
  voice('pulse',.55, hit => {
    hit(0,'body',1,1,.16,1.21)
    hit(.011,'crack',.82,.37,.68)
    hit(.036,'ring',.71,.21,.44)
    hit(.088,'ring',.94,.18,.52)
  })
  voice('weld',.47, hit => {
    for (let j=0; j<11; j++) hit(j*.011,'click',1.47+noise()*.42,.18+noise()*.08,1.63,.49)
    hit(.093,'latch',1.03,.82,.75)
    hit(.101,'ring',1.22,.63,.49,1.43)
  })
  // Irregular stick-slip grains. A gated loop has no per-frame allocations.
  voice('strain',1.21, (hit,data) => {
    for (let t=.004; t<1.14; t+=.017+.018*(noise()+1))
      hit(t,'ring',.46+noise()*.113,.55+noise()*.38,.87,.26)
    for (let i=0; i<data.length; i++) data[i] += .18*noise()*Math.min(1,i/50,(data.length-i)/50)
  })
  // A shallow struck metal bowl coupled to a string. Beating partials,
  // separately damped harmonics and a second, softer excitation carry the tail.
  for (const [tone,[bright,tail,warp]] of toneShapes.entries()) {
    for (const high of [0,1]) {
      const f=high?587.3295358:220
      const shape=[
        [1,1.85,1],[1.005+warp*.28,1.26,.2],
        [2+warp,1.08,.5*bright],[2.986+warp*2,.8,.28*bright],
        [4.07+warp*2,.34,.095*bright],[5.37+warp,.18,.076*bright],
        [7.22,.073,.065*bright]
      ]
      voice('key'+tone+high,2.27,(hit,data)=>{
        hit(0,shape,f,1,.035,tail,.0046)
        hit(.012,[[.50,.19,.32],[2.02,.39,.12],[3.01,.22,.075]],f,1,.012,1,.007)
        hit(.032,[[1,.84,.16],[1.999,.52,.1]],f,1,0,1,.009)
        for (let i=0; i<160; i++) data[data.length-1-i]*=i/160
      })
    }
  }
  voice('air',1.93,(_hit,data)=>{
    for (let i=0;i<data.length;i++) data[i]=noise()
  })
  // Small metal chamber, decorrelated reflections with a short diffuse tail.
  const ir = c.createBuffer(2,Math.ceil(.41*c.sampleRate),c.sampleRate)
  for (let ch=0; ch<2; ch++) {
    const channel=ir.getChannelData(ch)
    let lp=0
    for (let i=0; i<channel.length; i++) {
      const t = i/c.sampleRate-.012
      if (t<0) continue
      lp += .46*(noise()-lp)
      channel[i] = lp * Math.exp(-17*t)*Math.sqrt(145/c.sampleRate)
    }
    for (const [delay,level] of [[.008,.31],[.014,-.22],[.026,.19],[.04,-.12]])
      channel[Math.round(c.sampleRate*(delay+ch*.0013))] += level
  }
  return {bank,ir}
}

export class LinkAudio {
  constructor() {
    this.enabled=false
    this.generation=0
    this.live=new Set()
    // Refocusing the page never re-arms the hidden instrument by itself.
    this.onVisibility=()=>{
      if(!globalThis.document?.hidden)return
      const c=this.ctx
      void this.enable(false)
      this.ctx=null
      if(c&&c.state!=='closed')void c.close().catch(()=>{})
      this.live.clear()
      this.onMute?.()
    }
    globalThis.document?.addEventListener('visibilitychange',this.onVisibility)
  }

  async enable(on) {
    const ticket=++this.generation
    clearTimeout(this.sleep)
    if (!on || globalThis.document?.hidden) {
      this.enabled=false
      const c=this.ctx
      if (c && c.state!=='closed' && this.output) {
        const t=c.currentTime
        this.output.gain.setTargetAtTime(0,t,.006)
        this.fieldGain?.gain.cancelScheduledValues(t)
        this.fieldGain?.gain.setTargetAtTime(0,t,.006)
        this.singing=false
        this.strain.gain.cancelScheduledValues(t)
        this.strain.gain.setTargetAtTime(0,t,.005)
        for (const source of this.live) source.stop(t+.035)
        this.sleep=setTimeout(()=>{
          if (ticket===this.generation && c.state==='running') c.suspend().catch(()=>{})
        },520)
      }
      return false
    }
    try {
      if (!this.ctx || this.ctx.state==='closed') {
        const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
        if (!Audio) return false
        this.ctx=new Audio({latencyHint:'interactive'})
        this._init(this.ctx)
      }
      const c=this.ctx
      if (c.state!=='running') await c.resume()
      if (ticket!==this.generation) return this.enabled
      this.enabled=c.state==='running'
      if (this.enabled) this.output.gain.setTargetAtTime(.87,c.currentTime,.009)
    } catch {
      if (ticket===this.generation) {
        this.enabled=false
        this.ctx?.close().catch(()=>{})
        this.ctx=null
      }
    }
    return this.enabled
  }

  _init(c) {
    const {bank,ir}=samples(c)
    this.bank=bank
    this.next=Object.create(null)
    this.nextStrain=0
    this.live.clear()
    this.bus=c.createGain()
    this.output=c.createGain()
    this.output.gain.value=0
    const room=c.createConvolver(), wet=c.createGain()
    room.normalize=false
    room.buffer=ir
    wet.gain.value=.19
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-9
    limiter.knee.value=6
    limiter.ratio.value=6
    limiter.attack.value=.003
    limiter.release.value=.105
    this.bus.connect(room).connect(wet).connect(limiter)
    this.bus.connect(limiter).connect(this.output).connect(c.destination)
    this.rub=c.createBufferSource()
    this.rub.buffer=bank.strain
    this.rub.loop=true
    this.strain=c.createGain()
    this.strain.gain.value=0
    this.pan=c.createStereoPanner()
    this.rub.connect(this.strain).connect(this.pan).connect(this.bus)
    this.rub.start()
    this.nextKey=[]
    this.noteBus=c.createGain()
    this.noteBus.connect(this.bus)
    // Filtered, offset taps create width without a feedback loop.
    for(const [delay,amp,side] of [[.146,.149,-.38],[.303,.071,.44]]){
      const tap=c.createDelay(.35), level=c.createGain(),pan=c.createStereoPanner()
      const soft=c.createBiquadFilter()
      soft.type='lowpass'
      soft.frequency.value=1920
      soft.Q.value=.54
      tap.delayTime.value=delay
      level.gain.value=amp
      pan.pan.value=side
      this.noteBus.connect(tap).connect(soft).connect(level).connect(pan).connect(this.bus)
    }
    // Magnetic field. The beating pair and the resonant wind share one
    // smoothed envelope. The gesture drives phase drift, pitch and bandwidth.
    this.singing=false
    this.nextField=0
    this.fieldGain=c.createGain()
    this.fieldGain.gain.value=0
    this.fieldPan=c.createStereoPanner()
    this.fieldGain.connect(this.fieldPan).connect(this.bus)
    this.breeze=c.createBiquadFilter()
    this.breeze.type='bandpass'
    this.breeze.frequency.value=490
    this.breeze.Q.value=2.1
    const air=c.createBufferSource()
    air.buffer=bank.air
    air.loop=true
    air.connect(this.breeze).connect(this.fieldGain)
    air.start()
    this.magnets=[.119,.082,.041].map(weight=>{
      const osc=c.createOscillator(), gain=c.createGain()
      gain.gain.value=weight
      osc.type='sine'
      osc.frequency.value=110
      osc.connect(gain).connect(this.fieldGain)
      osc.start()
      return osc
    })
  }

  event(name, strength=1, pan=0, tone=0) {
    if (!this.enabled || this.ctx.state!=='running' || !Object.hasOwn(cooldown,name)) return
    const c=this.ctx, t=c.currentTime, a=clamp(strength)
    if (!a || t<(this.next[name]||0) || this.live.size>=18) return
    this.next[name]=t+cooldown[name]
    const src=c.createBufferSource(), gain=c.createGain(), p=c.createStereoPanner()
    src.buffer=this.bank[name]
    const base=name==='ui'?1:(pitch[tone|0]||1)
    src.playbackRate.value=base*(.939+.104*Math.random()+a*.031)
    gain.gain.value=volume[name]*Math.sqrt(a)
    p.pan.value=clamp(pan,-1)*.87
    src.connect(gain).connect(p).connect(this.bus)
    this.live.add(src)
    src.onended=()=>{
      this.live.delete(src)
      src.disconnect()
      gain.disconnect()
      p.disconnect()
    }
    src.start(t)
  }

  note(degree=0,power=.65,pan=0,tone=0) {
    const c=this.ctx
    if(!this.enabled||c?.state!=='running')return
    const t=c.currentTime, a=clamp(power)
    const i=Math.round(clamp(degree/13)*13), metal=Math.round(clamp(tone/4)*4)
    // Retrigger by key and finish, allowing several pitches on the same tick.
    const id=metal*14+i
    if(!a||this.live.size>=18||t<(this.nextKey[id]||0))return
    this.nextKey[id]=t+.071
    const halfsteps=degrees[i], high=halfsteps>=16?1:0
    const src=c.createBufferSource(),gain=c.createGain(),p=c.createStereoPanner()
    const filter=c.createBiquadFilter()
    src.buffer=this.bank['key'+metal+high]
    src.playbackRate.value=2**((halfsteps-(high?24:7))/12)*(.999+Math.random()*.002)
    filter.type='lowpass'
    filter.Q.value=.52
    filter.frequency.value=1170+3960*a+halfsteps*13
    gain.gain.value=(.37-.003*halfsteps)*Math.sqrt(a)*(.97+Math.random()*.06)
    p.pan.value=clamp(pan,-1)*.9
    src.connect(filter).connect(gain).connect(p).connect(this.noteBus)
    this.live.add(src)
    src.onended=()=>{
      this.live.delete(src)
      src.disconnect();filter.disconnect();gain.disconnect();p.disconnect()
    }
    src.start(t)
  }

  field(amount=0,twist=0,pan=0) {
    const c=this.ctx
    if(!this.enabled||c?.state!=='running')return
    const t=c.currentTime,a=clamp(amount),g=this.fieldGain.gain
    if(!a){
      if(!this.singing)return
      this.singing=false
      g.cancelScheduledValues(t)
      g.setTargetAtTime(0,t,.032)
      return
    }
    if(this.singing&&t<this.nextField)return
    this.singing=true
    this.nextField=t+.015
    const d=clamp(twist,-1),w=Math.abs(d)
    const f=73.4162*2**(.92*a+.28*d)
    this.magnets[0].frequency.setTargetAtTime(f,t,.037)
    this.magnets[1].frequency.setTargetAtTime(f+1.6+6.5*w,t,.043)
    this.magnets[2].frequency.setTargetAtTime(f*2.997,t,.051)
    this.breeze.frequency.setTargetAtTime(340+540*a+935*w,t,.036)
    this.breeze.Q.setTargetAtTime(2.8+4*w,t,.041)
    this.fieldPan.pan.setTargetAtTime(.8*clamp(pan,-1),t,.037)
    g.cancelScheduledValues(t)
    g.setTargetAtTime((.22+.09*w)*Math.sqrt(a),t,.028)
    g.setTargetAtTime(0,t+.155,.058)
  }

  dispose() {
    globalThis.document?.removeEventListener('visibilitychange',this.onVisibility)
    this.generation++
    clearTimeout(this.sleep)
    this.enabled=false
    if(this.ctx&&this.ctx.state!=='closed')void this.ctx.close().catch(()=>{})
    this.ctx=null
    this.live.clear()
  }

  tension(amount,pan=0) {
    if (!this.enabled || this.ctx.state!=='running') return
    const t=this.ctx.currentTime
    if (t<this.nextStrain) return
    this.nextStrain=t+.023
    const a=clamp((amount-.18)/.82)
    this.rub.playbackRate.setTargetAtTime(.61+a*.86,t,.049)
    this.pan.pan.setTargetAtTime(clamp(pan,-1)*.77,t,.036)
    const g=this.strain.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(.145*a*a,t,.027)
    g.setTargetAtTime(0,t+.092,.046)
  }
}
