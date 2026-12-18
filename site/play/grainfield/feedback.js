// [vibration pattern, minimum spacing] in milliseconds.
// Each gesture gets a brief texture. Nothing runs on a timer.
const pulses = {
  select: [7, 70],
  pour:   [5, 225],
  rake:   [[5, 26, 5], 150],
  vortex: [[8, 35, 14], 235],
  burst:  [[24, 28, 9], 230],
  magnet: [[5, 17, 10], 210],
  wind:   [10, 320],
  smooth: [4, 300],
  shake:  [[13, 31, 6], 155],
  flip:   [[9, 48, 17], 245],
  hit:    [16, 120]
}
const key = 'grainfield.haptics'

export class Haptics {
  constructor() {
    this.supported = typeof globalThis.navigator?.vibrate === 'function'
    let saved
    try { saved = globalThis.localStorage?.getItem(key) } catch {}
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    this.enabled = this.supported && (saved === '1' || (saved !== '0' && !reduced))
    this.next = 0
    this.repeat = Object.create(null)
  }

  toggle() {
    if (!this.supported) return false
    this.enabled = !this.enabled
    try { globalThis.localStorage?.setItem(key, this.enabled ? '1' : '0') } catch {}
    if (this.enabled) this.pulse('select')
    else this.stop()
    return this.enabled
  }

  pulse(kind) {
    if (!this.enabled || !Object.hasOwn(pulses, kind)) return false
    if (globalThis.document?.hidden || navigator.userActivation?.hasBeenActive === false) return false
    const now = performance.now()
    if (now < this.next || now < this.repeat[kind]) return false
    const [pattern, delay] = pulses[kind]
    this.next = now + 48
    this.repeat[kind] = now + delay
    try { return navigator.vibrate(pattern) } catch { return false }
  }

  stop() {
    if (!this.supported || !this.next) return
    this.next = 0
    this.repeat = Object.create(null)
    try { navigator.vibrate(0) } catch {}
  }
}
