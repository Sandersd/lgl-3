// Granular Foley. The graph is built only on the first sound gesture.
const bound = (x, low = 0) => Math.min(1, Math.max(low, Number(x) || 0))
const random = () => 2 * Math.random() - 1
const profiles = {
  // body Hz, body level, grain Hz, grain level, playback rate, glints/s
  pour:   [1450, .14, 3450, .47, 1.12, 1.7],
  rake:   [ 570, .23, 1710, .54,  .74, .5],
  vortex: [ 260, .34, 1230, .22,  .91, 2.3],
  burst:  [ 420, .25, 2650, .34, 1.29, 2.1],
  magnet: [390,.23,2300,.24,.84,3.3],
  wind:   [610,.27,3070,.13,.97,.3],
  smooth: [780,.16,1590,.19,.61,.2],
  shake:  [960,.18,2940,.59,1.35,2.7],
  flip:   [530,.24,2090,.42,.95,1.4],
  idle:   [ 500,   0, 1800,   0,    1, 0]
}

export class Foley {
  constructor() {
    this.enabled = false
    this.revision = 0
  }

  async enable(on) {
    const ticket = ++this.revision
    clearTimeout(this.sleep)
    if (!on) {
      this.enabled = false
      const c = this.ctx
      if (c && c.state !== 'closed') {
        this.master.gain.setTargetAtTime(0, c.currentTime, .024)
        this.sleep = setTimeout(() => {
          if (ticket === this.revision) c.suspend().catch(() => {})
        }, 260)
      }
      return false
    }
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)()
        this._build(this.ctx)
      }
      const c = this.ctx
      if (c.state !== 'running') await c.resume()
      if (ticket !== this.revision) return this.enabled
      this.enabled = c.state === 'running'
      if (this.enabled) this.master.gain.setTargetAtTime(.76, c.currentTime, .04)
    } catch {
      if (ticket === this.revision) {
        this.enabled = false
        this.ctx?.close().catch(() => {})
        this.ctx = null
      }
    }
    return this.enabled
  }

  _build(c) {
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(c.destination)
    this.pan = c.createStereoPanner()
    this.pan.connect(this.master)
    this.nextHit = this.nextGlint = this.nextUpdate = 0
    const sr = c.sampleRate
    const buf = (seconds, sample) => {
      const b = c.createBuffer(1, Math.ceil(sr * seconds), sr)
      const d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = sample(i / sr)
      return b
    }
    const layer = buffer => {
      const src = c.createBufferSource(), band = c.createBiquadFilter(), level = c.createGain()
      src.buffer = buffer
      src.loop = true
      band.type = 'bandpass'
      band.Q.value = .82
      level.gain.value = 0
      src.connect(band).connect(level).connect(this.pan)
      src.start()
      return {src, band, level}
    }
    this.body = layer(buf(2.73, random))
    // Overlapping grain collisions, ranging from fine hiss to distinct ticks.
    let env = 0
    const decay = Math.exp(-1150 / sr)
    this.grain = layer(buf(3.59, () => {
      env *= decay
      if (Math.random() < 1060 / sr) env = Math.max(env, Math.random() ** 5)
      return random() * env
    }))
    let air = 0
    const {exp, sin, PI} = Math
    this.impact = buf(.84, t => {
      const w = 2 * PI * t
      air += .11 * (random() - air)
      const thud = sin(87*w + 5*(1-exp(-70*t))) * exp(-22*t)
      const ring = (sin(362*w) + .42*sin(854*w) + .17*sin(1512*w)) * exp(-8*t)
      return (1-exp(-1100*t)) * (.29*thud + .095*ring + .47*air*exp(-13*t))
    })
    this.glint = buf(.57, t => {
      const p = 2 * PI * 971 * t
      return (1-exp(-440*t)) * exp(-13*t) *
        (sin(p) + .31*sin(2.64*p)*exp(-14*t) + .24*sin(1.006*p))
    })
  }

  _strike(buffer, x, volume, rate) {
    const c = this.ctx, source = c.createBufferSource(), gain = c.createGain(), pan = c.createStereoPanner()
    source.buffer = buffer
    source.playbackRate.value = rate
    pan.pan.value = bound(x, -1) * .77
    gain.gain.value = volume
    source.connect(gain).connect(pan).connect(this.master)
    source.onended = () => { source.disconnect(); gain.disconnect(); pan.disconnect() }
    source.start()
  }

  hit(x, power = 1) {
    if (!this.enabled || this.ctx.currentTime < this.nextHit || !(power > 0)) return
    this.nextHit = this.ctx.currentTime + .085
    this._strike(this.impact, x, .79 * Math.sqrt(bound(power)), 1.09 - .2*bound(power) + random()*.035)
  }

  update(dt, tool, x, amount) {
    if (!this.enabled) return
    const now = this.ctx.currentTime
    const [hz, body, high, grain, speed, glints] = profiles[tool] || profiles.idle
    const a = bound(amount)
    if (now >= this.nextGlint && Math.random() < Math.min(.1, bound(dt))*a*glints) {
      this.nextGlint = now + .19
      const pitch = [0, 2, 7, 9, 12][Math.floor(Math.random()*5)]
      this._strike(this.glint, x+random()*.21, (.019+random()*.008)*a, 2**(pitch/12))
    }
    if (now < this.nextUpdate) return
    this.nextUpdate = now + .023
    this.pan.pan.setTargetAtTime(bound(x, -1)*.67, now, .059)
    const move = (layer, center, volume, rate) => {
      const g = layer.level.gain
      g.cancelScheduledValues(now)
      g.setTargetAtTime(volume*a, now, a > 0 && volume ? .04 : .089)
      // Let the sand fall quiet if the animation frame loop stops.
      g.setTargetAtTime(0, now+.24, .07)
      layer.band.frequency.setTargetAtTime(center*(.76+.34*a), now, .076)
      layer.src.playbackRate.setTargetAtTime(rate*(.85+.22*a), now, .073)
    }
    move(this.body, hz, body, 1)
    move(this.grain, high, grain, speed)
  }
}
