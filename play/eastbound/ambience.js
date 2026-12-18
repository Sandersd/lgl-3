// Eastbound. All voices run on the local audio clock, behind one master fade.
export class Ambience {
  constructor() {
    this.on = false
    this.phrase = 0
    this.epoch = 0
  }

  async enable() {
    const ticket = ++this.epoch
    clearTimeout(this.suspendTimer)
    if (!this.ctx || this.ctx.state === 'closed') this.build()
    this.on = true
    try {
      await this.ctx.resume()
    } catch (error) {
      if (ticket !== this.epoch) return
      this.on = false
      throw error
    }
    if (ticket !== this.epoch) return
    this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.44)
    if (!this.noteTimer) this.scheduleChime(2.4)
  }

  disable() {
    if (!this.ctx || !this.on) return
    const ticket = ++this.epoch
    this.on = false
    clearTimeout(this.noteTimer)
    this.noteTimer = null
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06)
    this.suspendTimer = setTimeout(() => {
      if (ticket === this.epoch && this.ctx.state !== 'closed') {
        this.ctx.suspend().catch(() => {})
      }
    }, 620)
  }

  move(x = 0, y = 0, z = 0) {
    if (!this.on) return
    const t = this.ctx.currentTime
    if (this.lastMove !== undefined && t - this.lastMove < 0.05) return
    this.lastMove = t
    const limit = v => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0
    this.view.pan.setTargetAtTime(-0.24 * limit(x), t, 0.24)
    this.air.frequency.setTargetAtTime(460 + 115 * limit(y) + 110 * limit(z), t, 0.5)
    this.light.gain.setTargetAtTime(0.78 + 0.22 * limit(z), t, 0.3)
  }

  build() {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) throw new Error('Audio playback is unavailable in this browser.')
    const c = this.ctx = new Audio()
    const gain = (value, target) => {
      const node = c.createGain()
      node.gain.value = value
      node.connect(target)
      return node
    }
    const modulate = (rate, depth, param) => {
      const slow = c.createOscillator()
      slow.frequency.value = rate
      slow.connect(gain(depth, param))
      slow.start()
    }
    this.master = gain(0, c.destination)
    this.view = c.createStereoPanner()
    this.view.connect(this.master)
    this.light = gain(0.78, this.view)
    this.lastMove = undefined

    // Quiet open fifths and a ninth. Each voice breathes at a different rate.
    for (const [hz, level, pan, rate] of [
      [146.83, 0.042, -0.18, 0.037], [147.04, 0.022, 0.31, 0.061],
      [220.0, 0.031, 0.15, 0.023], [293.66, 0.015, -0.49, 0.049],
      [329.63, 0.013, 0.57, 0.033], [440.17, 0.006, -0.33, 0.017]
    ]) {
      const tone = c.createOscillator()
      const balance = c.createStereoPanner()
      balance.pan.value = pan
      balance.connect(hz > 250 ? this.light : this.master)
      const amp = gain(level * 0.68, balance)
      modulate(rate, level * 0.32, amp.gain)
      tone.frequency.value = hz
      tone.connect(amp)
      tone.start()
    }

    // Two independent channels of soft, band-limited canyon wind.
    const source = c.createBufferSource()
    const noise = c.createBuffer(2, c.sampleRate * 7, c.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = noise.getChannelData(channel)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    source.buffer = noise
    source.loop = true
    this.air = c.createBiquadFilter()
    this.air.type = 'bandpass'
    this.air.frequency.value = 460
    this.air.Q.value = 0.8
    const hush = c.createBiquadFilter()
    hush.type = 'lowpass'
    hush.frequency.value = 1050
    const breeze = gain(0.127, this.master)
    modulate(0.079, 0.047, breeze.gain)
    modulate(0.052, 86, this.air.frequency)
    source.connect(this.air).connect(hush).connect(breeze)
    source.start()
  }

  scheduleChime(delay) {
    this.noteTimer = setTimeout(() => {
      this.noteTimer = null
      if (!this.on) return
      const c = this.ctx
      const index = this.phrase++ % 8
      const fundamental = [440, 659.26, 587.33, 369.99, 493.88, 440, 293.66, 587.33][index]
      const start = c.currentTime + 0.04
      const pan = c.createStereoPanner()
      pan.pan.value = 0.52 * Math.cos(index * 2.34)
      pan.connect(this.light)
      // Slightly stretched overtones decay first, leaving the low glassy tail.
      for (const [multiple, level, tail] of [
        [1, 0.029, 8], [1.002, 0.011, 7], [2.008, 0.005, 4], [3.06, 0.002, 2.3]
      ]) {
        const bell = c.createOscillator()
        const amp = c.createGain()
        bell.frequency.value = fundamental * multiple
        amp.gain.setValueAtTime(0, start)
        amp.gain.linearRampToValueAtTime(level, start + 0.14)
        amp.gain.exponentialRampToValueAtTime(0.00001, start + tail)
        bell.connect(amp).connect(pan)
        bell.start(start)
        bell.stop(start + tail + 0.05)
      }
      this.scheduleChime(10 + Math.random() * 9)
    }, delay * 1000)
  }
}
