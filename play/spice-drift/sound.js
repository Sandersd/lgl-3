// All sound comes from the local audio graph. No samples or audio context at load.
export class Ambience {
  constructor() {
    this.enabled = false
    this.gust = 0
    this.revision = 0
  }

  async setEnabled(on) {
    const revision = ++this.revision
    clearTimeout(this.sleep)
    if (!on) {
      this.enabled = false
      clearTimeout(this.phrase)
      if (this.ctx && this.ctx.state !== 'closed') {
        this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.085)
        this.sleep = setTimeout(() => {
          if (revision === this.revision) this.ctx.suspend().catch(() => {})
        }, 1000)
      }
      return false
    }

    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Context) return false
        this.ctx = new Context()
        this._build()
      }
      const ctx = this.ctx
      if (ctx.state !== 'running') await ctx.resume()
      if (revision !== this.revision) return this.enabled
      if (ctx.state !== 'running') return false
      this.enabled = true
      this._wind()
      this.out.gain.setTargetAtTime(0.85, ctx.currentTime, 0.48)
      clearTimeout(this.phrase)
      this.phrase = setTimeout(() => this._ring(), 3700)
      return true
    } catch {
      if (revision === this.revision) {
        this.enabled = false
        this.ctx?.close().catch(() => {})
        this.ctx = null
      }
      return false
    }
  }

  setGust(amount) {
    this.gust = Math.max(0, Math.min(1, Number(amount) || 0))
    if (this.enabled && this.ctx.currentTime >= this.nextWind &&
        Math.abs(this.gust - this.lastGust) > 0.005) this._wind()
  }

  _wind() {
    const t = this.ctx.currentTime
    this.lastGust = this.gust
    this.nextWind = t + 0.04
    for (const { band, gain, center, level, rise } of this.layers) {
      band.frequency.setTargetAtTime(center + this.gust * rise, t, 0.28)
      gain.gain.setTargetAtTime(level * (1 + this.gust * 0.86), t, 0.22)
    }
  }

  _build() {
    const ctx = this.ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(ctx.destination)
    const stereo = (level, pan) => {
      const gain = ctx.createGain()
      const position = ctx.createStereoPanner()
      gain.gain.value = level
      position.pan.value = pan
      gain.connect(position).connect(this.out)
      return gain
    }
    this.stereo = stereo
    const wave = (target, hz, depth) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = hz
      gain.gain.value = depth
      osc.connect(gain).connect(target)
      osc.start()
    }

    // Offset playheads and slow, independent filter sweeps keep the wind moving.
    const noise = ctx.createBuffer(1, 11 * ctx.sampleRate, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    this.layers = [
      // center, Q, level, stereo, gust shift, cycle, playback rate
      [170, 0.74, 0.53, -0.52, 115, 0.077, 0.93],
      [285, 0.95, 0.37,  0.64, 185, 0.052, 1.02],
      [850, 1.32, 0.10, -0.24, 460, 0.108, 0.86],
      [3100, 0.66, 0.022, 0.28, 980, 0.159, 0.97]
    ].map(([center, q, level, pan, rise, rate, speed], index) => {
      const src = ctx.createBufferSource()
      src.buffer = noise
      src.loop = true
      src.playbackRate.value = speed
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = center
      band.Q.value = q
      const gain = stereo(level, pan)
      src.connect(band).connect(gain)
      wave(band.frequency, rate, center * 0.24)
      wave(gain.gain, rate * 0.79, level * 0.30)
      wave(gain.gain, rate * 2.47, level * 0.14)
      src.start(0, index * 2.62)
      return { band, gain, center, level, rise }
    })

    // Open fifth, with slowly beating upper harmonics.
    for (const [freq, level, pan, rate] of [
      [73.416, 0.061, 0, 0.038], [110.124, 0.032, 0.17, 0.062],
      [146.75, 0.013, -0.52, 0.043], [147.02, 0.010, 0.45, 0.071],
      [220.19, 0.006, -0.22, 0.029]
    ]) {
      const voice = stereo(level, pan)
      wave(voice, freq, 1)
      wave(voice.gain, rate, level * 0.59)
    }
  }

  _ring() {
    if (!this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const pitch = [440, 587.33, 659.25, 880, 1174.66][Math.floor(Math.random() * 5)]
    const pan = Math.random() * 1.4 - 0.7
    // A soft attack and slightly detuned partials let each note dissolve into air.
    for (const [ratio, level, attack, tail, side] of [
      [1, 0.012, 0.48, 9, pan], [1.002, 0.006, 0.98, 8, -pan],
      [2.008, 0.0028, 0.16, 5, pan], [3.01, 0.0011, 0.09, 3, -pan]
    ]) {
      const tone = ctx.createOscillator()
      const envelope = this.stereo(0, side)
      tone.frequency.value = pitch * ratio
      envelope.gain.setValueAtTime(0, t)
      envelope.gain.linearRampToValueAtTime(level, t + attack)
      envelope.gain.exponentialRampToValueAtTime(0.000001, t + tail)
      tone.connect(envelope)
      tone.start(t)
      tone.stop(t + tail)
      tone.onended = () => envelope.disconnect()
    }
    this.phrase = setTimeout(() => this._ring(), 8000 + Math.random() * 11200)
  }
}
