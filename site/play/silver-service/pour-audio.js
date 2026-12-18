// Short gestures: start pitch, glide ratio, decay, delay, relative pan.
const cues = {
  gather:    [[240, 1.95, .20, 0, -.30], [390, 1.5, .16, .065, 0]],
  burst:     [[480, .41, .15, 0, -.36], [1060, .48, .13, .026, .36]],
  palette:   [[740, 1.01, .16, 0, 0], [1110, 1.005, .19, .065, 0]],
  pourstart: [[176, 1.47, .17, 0, 0], [295, 1.23, .13, .052, 0]],
  pourstop:  [[342, .80, .13, 0, 0], [220, .80, .15, .062, 0]]
};
const clamp = (v, min = 0) => Math.max(min, Math.min(1, v));
const random = (lo, hi) => lo + Math.random() * (hi - lo);

export class PourAudio {
  constructor() {
    this.enabled = false;
    this.voices = new Set();
    document.addEventListener('visibilitychange', () => this.sync());
  }

  setEnabled(value) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (value && !this.ctx && Audio) {
      try {
        this.ctx = new Audio();
        this.setupStream();
      } catch {
        this.ctx?.close();
        this.ctx = null;
      }
    }
    this.enabled = Boolean(value && this.ctx);
    this.sync();
    return this.enabled;
  }

  setupStream() {
    const c = this.ctx;
    const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1);
    const source = c.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    this.splash = c.createBiquadFilter();
    this.splash.type = 'bandpass';
    this.splash.Q.value = 1.25;
    this.level = c.createGain();
    this.level.gain.value = 0;
    this.position = c.createStereoPanner();
    source.connect(this.splash).connect(this.level).connect(this.position).connect(c.destination);

    // A narrow, resonant band of the noise plus a very soft pitched undertone.
    this.drag = c.createBiquadFilter();
    this.drag.type = 'bandpass';
    this.drag.Q.value = 5;
    this.slide = c.createGain();
    this.stretch = c.createOscillator();
    this.hum = c.createGain();
    this.slide.gain.value = this.hum.gain.value = 0;
    this.dragPan = c.createStereoPanner();
    source.connect(this.drag).connect(this.slide).connect(this.dragPan);
    this.stretch.connect(this.hum).connect(this.dragPan);
    this.dragPan.connect(c.destination);
    this.stretch.start();
    source.start();
  }

  sync() {
    const c = this.ctx;
    if (!c) return;
    this.active = this.enabled && !document.hidden;
    if (this.active) {
      this.nextBubble = this.nextDrop = this.nextSnap = 0;
      c.resume().catch(() => {});
    } else {
      for (const param of [this.level.gain, this.slide.gain, this.hum.gain,
        this.position.pan, this.dragPan.pan]) {
        param.cancelScheduledValues(c.currentTime);
        param.setValueAtTime(0, c.currentTime);
      }
      this.dragging = false;
      for (const voice of this.voices) voice.disconnect();
      this.voices.clear();
      c.suspend().catch(() => {});
    }
  }

  touch(speed, tension, pan = 0) {
    if (!this.active || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const v = Math.sqrt(clamp(speed)), s = clamp(tension);
    if (!this.dragging && !v && !s) return;
    this.dragging = !!(v || s);
    const pitch = 124 + 134 * s + 73 * v;
    this.drag.frequency.setTargetAtTime(2.5 * pitch + 640 * v, t, .026);
    this.stretch.frequency.setTargetAtTime(pitch, t, .028);
    this.slide.gain.setTargetAtTime(.104 * v + .018 * s, t, .035);
    this.hum.gain.setTargetAtTime(.007 * s * (.32 + v), t, .038);
    this.dragPan.pan.setTargetAtTime(clamp(pan, -1) * .78, t, .03);
  }

  snap(strength, pan = 0) {
    if (!this.active || this.ctx.state !== 'running' || strength <= 0) return;
    const t = this.ctx.currentTime;
    if (t < this.nextSnap) return;
    this.nextSnap = t + .055;
    const s = clamp(strength), hz = random(540, 645) + 200 * s;
    this.ping(hz, .045 + .044 * s, pan, .13, .52, .30, 0);
    this.ping(hz * .44, .017 + .03 * s, pan, .16, 1.55, .08, .026);
  }

  cue(action, pan = 0) {
    if (!this.active || this.ctx.state !== 'running') return;
    const notes = cues[String(action).toLowerCase().replace(/[-_ ]/g, '')];
    if (!Array.isArray(notes)) return;
    for (const [hz, ratio, decay, delay, offset] of notes) {
      this.ping(hz, .044, pan + offset, decay, ratio, .19, delay);
    }
  }

  update(flow, pan = 0) {
    if (!this.active || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    flow = clamp(flow);
    const flutter = Math.sin(15 * t) + 0.6 * Math.sin(23.4 * t);
    this.level.gain.setTargetAtTime(flow * (0.095 + 0.011 * flutter), t, 0.04);
    this.splash.frequency.setTargetAtTime(850 + 620 * flow + 155 * flutter, t, 0.035);
    this.position.pan.setTargetAtTime(clamp(pan, -1) * 0.7, t, 0.04);
    if (flow < 0.04 || t < this.nextBubble) return;
    const deep = Math.random() < 0.18;
    this.ping(deep ? random(140, 240) : random(360, 900),
      (deep ? 0.05 : 0.024) * Math.sqrt(flow), pan + random(-0.12, 0.12),
      deep ? 0.14 : 0.065, 1.65, 0.08);
    this.nextBubble = t + random(0.05, 0.17) / (0.28 + flow);
  }

  drop(strength, pan = 0) {
    if (!this.active || this.ctx.state !== 'running' || strength <= 0) return;
    const t = this.ctx.currentTime;
    if (t < this.nextDrop) return;
    this.nextDrop = t + 0.04;
    const s = clamp(strength);
    this.ping(random(780, 1100) - 370 * s, 0.022 + 0.066 * s, pan,
      0.17 + 0.18 * s, 1.27, 0.27);
  }

  ping(hz, volume, pan, duration, rise, shimmer, cueDelay) {
    // Reserve a little room for intentional actions during dense collisions.
    if (this.voices.size >= (cueDelay == null ? 6 : 10)) return;
    const c = this.ctx, t = c.currentTime + (cueDelay || 0);
    const out = c.createStereoPanner();
    out.pan.value = clamp(pan, -1) * 0.8;
    out.connect(c.destination);
    this.voices.add(out);
    const tone = (start, end, peak, length) => {
      const osc = c.createOscillator(), env = c.createGain();
      osc.frequency.setValueAtTime(start, t);
      osc.frequency.exponentialRampToValueAtTime(end, t + length * 0.45);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.00001, t + length);
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + length);
      return osc;
    };
    tone(hz * 2.71, hz * 2.74, volume * shimmer, duration * 0.58);
    tone(hz, hz * rise, volume, duration).onended = () => {
      out.disconnect();
      this.voices.delete(out);
    };
  }
}
