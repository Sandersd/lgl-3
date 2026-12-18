// A tiny voice box. Each note bends through three frequencies relative to a root.
// Rows hold delay, attack pitch, crest, tail, duration, level, and breath.
const notes = {
  poke:    [[0, .67, 1.81, .74, .145, .135, .10], [.046, 1, 2.3, 1.14, .09, .044, 0]],
  squash:  [[0, 1.21, .64, .31, .24, .153, .24], [.066, .85, 1.53, .55, .13, .06, .08]],
  pull:    [[0, .65, 1.06, 1.32, .115, .085, .12]],
  release: [[0, 1.6, .56, .38, .21, .142, .14], [.049, .94, 1.5, 1.24, .185, .087, 0]],
  land:    [[0, .9, .44, .27, .185, .175, .24], [.023, .63, 1.32, .61, .117, .062, .12]],
  jiggle:  [[0, .72, 1.5, 1, .16, .12, .09], [.085, 1, 1.78, 1.48, .19, .083, 0]],
  mutate:  [[0, .51, 1, .87, .19, .121, .13], [.08, .87, 1.5, 1.33, .19, .096, .08],
            [.16, 1.3, 2.1, 1.96, .29, .084, 0]],
  blink:   [[0, 1.38, 2.15, 1.67, .067, .036, 0]],
  switch:  [[0, .85, 1.33, 1.25, .12, .088, .085], [.065, 1.2, 1.72, 1.5, .136, .062, 0]]
};
const roots = [220, 164.81, 246.94, 293.66, 196];
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : 0));

export class JellyAudio {
  constructor() {
    this.enabled = this.active = this.singing = false;
    this.voices = new Set();
    this.next = new Map();
    this.root = roots[0];
    this.visibility = () => this.sync();
    globalThis.document?.addEventListener('visibilitychange', this.visibility);
  }

  toggle(on = !this.enabled) {
    if (on && !this.ctx) {
      try {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        this.ctx = new Audio({latencyHint:'interactive'});
        this.build();
      } catch {
        this.ctx?.close().catch(() => {});
        this.ctx = null;
      }
    }
    this.enabled = !!(on && this.ctx);
    this.sync();
    return this.enabled;
  }

  build() {
    const c = this.ctx;
    this.out = c.createDynamicsCompressor();
    this.out.threshold.value = -14;
    this.out.knee.value = 9;
    this.out.ratio.value = 5;
    this.out.connect(c.destination);

    // Gently voiced vowels and filtered breath share a single looping noise bed.
    this.vowel = c.createPeriodicWave(new Float32Array(5), new Float32Array([0,1,.24,.14,.04]));
    this.noise = c.createBufferSource();
    this.noise.buffer = c.createBuffer(1, 2*c.sampleRate, c.sampleRate);
    const samples = this.noise.buffer.getChannelData(0);
    for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;
    this.noise.loop = true;
    this.throat = c.createOscillator();
    this.throat.setPeriodicWave(this.vowel);
    this.formant = c.createBiquadFilter();
    this.formant.type = 'bandpass';
    this.formant.Q.value = 3.7;
    this.hum = c.createGain();
    this.air = c.createGain();
    this.hum.gain.value = this.air.gain.value = 0;
    this.pan = c.createStereoPanner();
    this.throat.connect(this.hum).connect(this.pan);
    this.noise.connect(this.formant).connect(this.air).connect(this.pan);
    this.pan.connect(this.out);
    this.noise.start();
    this.throat.start();
  }

  sync() {
    const c = this.ctx;
    if (!c) return;
    this.active = this.enabled && !globalThis.document?.hidden;
    if (this.active) {
      this.next.clear();
      c.resume().catch(() => {});
    } else {
      for (const a of [this.hum.gain, this.air.gain]) {
        a.cancelScheduledValues(c.currentTime);
        a.setValueAtTime(0, c.currentTime);
      }
      this.singing = false;
      for (const voice of [...this.voices]) voice.stop();
      c.suspend().catch(() => {});
    }
  }

  touch(tension, speed, pan=0) {
    if (!this.active) return;
    const t = this.ctx.currentTime, s = clamp(tension), v = Math.sqrt(clamp(speed));
    if (!this.singing && !s && !v) return;
    this.singing = !!(s || v);
    const pitch = this.root*(.54 + s*1.23 + v*.21) * (1 + s*.019*Math.sin(t*33));
    this.throat.frequency.setTargetAtTime(pitch, t, .027);
    this.formant.frequency.setTargetAtTime(400 + 2*pitch + v*410, t, .025);
    this.hum.gain.setTargetAtTime(.043*s + .016*v, t, .025);
    this.air.gain.setTargetAtTime(.096*v, t, .024);
    this.pan.pan.setTargetAtTime(clamp(pan,-1)*.69, t, .032);
  }

  play(event, force=.65, pan=0, flavor=0) {
    if (!this.active || !Object.hasOwn(notes,event)) return;
    const t = this.ctx.currentTime, f = Math.sqrt(clamp(force));
    if (!f || t < (this.next.get(event) || 0)) return;
    this.next.set(event, t + (event==='land' ? .072 : .038));
    this.root = roots[Math.round(clamp(flavor,0,4))];
    const root = this.root*(.89 + f*.15 + Math.random()*.055);
    const pitch = event==='release' ? root*(.84 + .43*f) : root;
    for (const row of notes[event]) this.note(t, row, pitch, f, pan);
    // An excited chirrup follows hard launches.
    if (event==='release' && f>.83) this.note(t,[.145,1.2,2.02,1.78,.218,.057,0],root,f,pan);
  }

  note(time, [delay, start, peak, end, duration, gain, breath], root, force, pan) {
    if (this.voices.size>=18) return;
    const c = this.ctx, t = time + delay;
    const osc = c.createOscillator(), env = c.createGain(), pos = c.createStereoPanner();
    const bend = osc.frequency, level = env.gain;
    osc.setPeriodicWave(this.vowel);
    bend.setValueAtTime(start*root, t);
    bend.exponentialRampToValueAtTime(peak*root, t + duration*.25);
    bend.exponentialRampToValueAtTime(end*root, t + duration*.92);
    level.value = 0;
    level.setValueAtTime(0, t);
    level.linearRampToValueAtTime(gain*force, t+.006);
    level.exponentialRampToValueAtTime(gain*force*.42, t+duration*.48);
    level.exponentialRampToValueAtTime(.00001, t+duration);
    pos.pan.value = clamp(pan,-1)*.74;
    osc.connect(env).connect(pos).connect(this.out);
    const hiss = breath ? c.createGain() : null;
    if (hiss) {
      hiss.gain.value = breath*4;
      this.formant.connect(hiss).connect(env);
    }
    const cleanup = () => {
      if (!this.voices.delete(voice)) return;
      if (hiss) { this.formant.disconnect(hiss); hiss.disconnect(); }
      osc.disconnect(); env.disconnect(); pos.disconnect();
    };
    const voice = {stop: () => {osc.stop(); cleanup();}};
    this.voices.add(voice);
    osc.onended = cleanup;
    osc.start(t);
    osc.stop(t+duration+.005);
  }

  dispose() {
    globalThis.document?.removeEventListener('visibilitychange', this.visibility);
    this.toggle(false);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
