// Original short, procedural sounds. Samples are created lazily and cached.
// No file requests, game RNG or timers participate in sound playback.
import { MapMusic, type MusicLevel } from './music.ts'
import type { Clash, Kind } from './rules.ts'
import type { Hazard } from './disasters.ts'
export const mixes = { full: 'Full', soft: 'Quiet', retro: 'Classic', off: 'Off' }
export type Mix = keyof typeof mixes
type MenuTone = 'tap' | 'buy' | 'turn' | 'win'
type Voice = Kind | 'sail'
export type Cue =
  | MenuTone
  | Hazard
  | 'approach'
  | 'hit'
  | 'block'
  | 'chime'
  | 'heavy'
  | 'spark'
  | 'retro'
  | 'step'
  | `${Voice}-move`
  | `${Kind}-attack`
export type ActionSound =
  { type: 'clash'; clash: Clash; duration: number; pan: number } | { type: 'move'; kind: Voice; pan: number }

export const sampleRate = 24000
const pi2 = 2 * Math.PI
export function waveform(key: Cue) {
  const hz = sampleRate
  const samples = new Float32Array(hz * 1.1)
  let seed = 17
  for (const char of key) seed = Math.imul(seed, 31) + char.charCodeAt(0)
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648
  let size = 0
  function layer(
    start: number,
    life: number,
    amplitude: number,
    onset: number,
    fade: number,
    sample: (t: number, f: number) => number,
  ) {
    const from = Math.round(start * hz),
      n = Math.min(Math.floor(life * hz), samples.length - from)
    size = Math.max(size, from + n)
    for (let i = 0; i < n; i++) {
      const x = i / n,
        t = i / hz
      const env = Math.min(1, t / onset) * Math.exp(-fade * x) * Math.min(1, (n - i - 1) / 160)
      samples[from + i] += sample(t, x) * amplitude * env
    }
  }
  // Continuous phase sweeps with subtle overtones or a soft arcade triangle.
  const note = (
    at: number,
    len: number,
    lo: number,
    hi: number,
    volume: number,
    fade = 4,
    shape = 'round',
    onset = 0.003,
  ) => {
    let phase = 0
    layer(at, len, volume, onset, fade, (_, x) => {
      phase += (lo * Math.pow(hi / lo, x * (2 - x))) / hz
      const s = Math.sin(phase * pi2)
      if (shape === 'tri') return (Math.asin(s) * 2) / Math.PI
      if (shape === 'buzz')
        return (s + 0.38 * Math.sin(phase * pi2 * 2) + 0.18 * Math.sin(phase * pi2 * 3.01)) * 0.77
      if (shape === 'retro') return (phase % 1) * 2 - 1
      return s
    })
  }
  const air = (at: number, len: number, volume: number, bright: number, fade = 4, onset = 0.002) => {
    let low = 0,
      high = 0
    const pole = 1 - Math.exp((-pi2 * bright) / hz)
    const cut = 1 - Math.exp((-pi2 * bright * 0.18) / hz)
    layer(at, len, volume, onset, fade, () => {
      low += (rand() - low) * pole
      high += (low - high) * cut
      return (low - high) * Math.min(5.8, 1 / Math.sqrt(pole))
    })
  }
  function clink(at: number, f: number, v: number) {
    note(at, 0.102, f, f * 0.91, v, 5, 'tri')
    note(at, 0.077, f * 1.72, f * 1.49, v * 0.53, 5)
    air(at, 0.041, v * 0.59, 3650)
  }
  function rumble(at: number, pitch: number, v: number, tail: number) {
    air(at, 0.096, 0.54 * v, 4200, 6)
    air(at, 0.23, 0.43 * v, 1230, 5)
    air(at + 0.012, tail, 0.43 * v, 275, 4)
    note(at, 0.15, pitch * 3.4, pitch * 0.84, 0.52 * v, 5, 'buzz', 0.001)
    note(at + 0.009, tail, pitch, pitch * 0.52, 0.51 * v, 4, 'buzz')
    note(at + 0.034, tail * 0.78, pitch * 1.52, pitch * 0.78, 0.21 * v, 4)
    air(at + 0.091, tail * 0.87, 0.16 * v, 610, 5, 0.029)
  }
  function steps(speed: number, pitch: number, v: number, metal = false) {
    for (let n = 0; n < 3; n++) {
      const at = n * speed
      air(at, 0.084, v * (n === 1 ? 0.35 : 0.47), 1020 + 145 * n)
      note(at, 0.078, pitch * (n === 1 ? 0.86 : 1), pitch * 0.43, v * 0.62, 4, 'tri')
      if (metal) clink(at + 0.016, 610 + n * 57, 0.19 * v)
    }
  }
  function chant(notes: number[], spacing: number, v: number) {
    notes.forEach((f, n) => note(n * spacing, 0.194, f, f, v, 5, 'tri', 0.008))
  }
  if (key.endsWith('-move')) {
    switch (key) {
      case 'tank-move':
      case 'breaker-move':
      case 'artillery-move': {
        const gap = key === 'tank-move' ? 0.055 : key === 'breaker-move' ? 0.045 : 0.068
        for (let j = 0; j < 3; j++) {
          clink(j * gap, 530 + (j % 2) * 110, 0.058)
          air(j * gap, 0.057, 0.11, 970)
        }
        break
      }
      case 'plane-move':
      case 'battleship-move':
      case 'sail-move': {
        if (key === 'plane-move') {
          air(0, 0.45, 0.18, 930, 1.3, 0.13)
        } else {
          air(0, 0.42, 0.27, 780, 2, 0.057)
          air(0.11, 0.31, 0.17, 2600, 2, 0.049)
          if (key === 'sail-move') note(0, 0.41, 220, 86, 0.12, 2, 'tri', 0.064)
        }
        break
      }
      case 'mage-move':
        chant([589, 881, 1176], 0.063, 0.146)
        air(0, 0.31, 0.1, 2200, 3, 0.06)
        break
      case 'rider-move':
        steps(0.084, 270, 0.52)
        steps(0.081, 382, 0.31, true)
        break
      case 'titan-move':
        steps(0.142, 106, 0.71, true)
        break
      case 'guard-move':
        steps(0.113, 194, 0.49, true)
        break
      case 'ranger-move':
        steps(0.091, 375, 0.42)
        air(0.06, 0.18, 0.17, 2700, 3, 0.039)
        break
      case 'corsair-move':
        steps(0.078, 243, 0.47)
        clink(0.077, 918, 0.084)
        break
      default:
        steps(0.091, 275, 0.46)
    }
  } else
    switch (key) {
      case 'approach':
        air(0, 0.94, 0.14, 1040, 0.97, 0.49)
        note(0.01, 0.84, 375, 94, 0.11, 0.98, 'round', 0.32)
        break
      case 'wave':
        air(0, 1.08, 0.41, 1150, 2, 0.22)
        air(0.065, 0.89, 0.14, 4100, 1.9, 0.18)
        air(0.04, 0.78, 0.27, 269, 2.2, 0.11)
        break
      case 'asteroid':
        rumble(0, 77, 0.86, 1.02)
        air(0.09, 0.89, 0.18, 650, 3, 0.019)
        break
      case 'meteors':
        for (let i = 0; i < 4; i++) rumble(i * 0.214, 133 - i * 10, 0.49, 0.37)
        break
      case 'eruption':
        rumble(0, 88, 0.55, 0.84)
        air(0.04, 1, 0.3, 492, 1.45, 0.12)
        for (let i = 0; i < 13; i++) air(0.18 + 0.06 * i, 0.055, 0.155, 1900 + i * 115)
        break
      case 'artillery-attack':
        rumble(0, 92, 0.8, 0.67)
        air(0.098, 0.37, 0.17, 1430, 4, 0.078)
        note(0.045, 0.247, 935, 289, 0.099, 1.25, 'round', 0.039)
        air(0.146, 0.39, 0.134, 380, 3.2, 0.032)
        break
      case 'tank-attack':
        rumble(0, 121, 0.81, 0.43)
        clink(0.107, 420, 0.14)
        clink(0.171, 328, 0.1)
        break
      case 'battleship-attack':
        rumble(0, 83, 0.6, 0.57)
        rumble(0.128, 102, 0.53, 0.48)
        air(0.16, 0.46, 0.24, 1020, 3, 0.099)
        break
      case 'breaker-attack':
        rumble(0, 163, 0.67, 0.31)
        clink(0.041, 1249, 0.19)
        air(0.07, 0.2, 0.12, 1700, 3, 0.03)
        break
      case 'plane-attack':
        air(0, 0.379, 0.24, 1290, 1.8, 0.08)
        for (const t of [0.024, 0.084, 0.145]) {
          air(t, 0.067, 0.32, 3950)
          note(t, 0.07, 273, 101, 0.3, 3, 'tri')
        }
        break
      case 'mage-attack':
        note(0, 0.235, 232, 1150, 0.26, 1.8, 'tri', 0.023)
        air(0.018, 0.34, 0.27, 2300, 3, 0.059)
        ;[0, 1, 2].forEach((i) =>
          note(0.085 + i * 0.046, 0.38, [784, 1175, 1568][i], [784, 1175, 1568][i] * 1.011, 0.125, 5),
        )
        break
      case 'ranger-attack':
        note(0, 0.13, 581, 187, 0.29, 4, 'tri')
        air(0.034, 0.214, 0.32, 2460, 2.5, 0.065)
        note(0.036, 0.21, 1514, 642, 0.07, 3)
        break
      case 'titan-attack':
        air(0, 0.19, 0.34, 1230, 2, 0.066)
        note(0.063, 0.285, 225, 62, 0.46, 3, 'buzz')
        clink(0.115, 399, 0.23)
        break
      case 'guard-attack':
        air(0, 0.132, 0.28, 2310, 2, 0.039)
        clink(0.07, 898, 0.31)
        note(0.072, 0.189, 292, 125, 0.31, 4, 'buzz')
        break
      case 'rider-attack':
        steps(0.055, 215, 0.56)
        air(0.066, 0.182, 0.39, 1835, 2, 0.054)
        note(0.088, 0.116, 180, 70, 0.31, 3)
        break
      case 'corsair-attack':
        air(0, 0.13, 0.34, 3110, 2, 0.028)
        clink(0.052, 1323, 0.24)
        clink(0.108, 961, 0.22)
        break
      case 'scout-attack':
        air(0, 0.138, 0.41, 2210, 2, 0.032)
        note(0.046, 0.117, 465, 160, 0.26, 4, 'tri')
        break
      case 'heavy':
        rumble(0, 103, 0.58, 0.46)
        air(0.03, 0.4, 0.37, 1110, 4, 0.022)
        air(0.15, 0.27, 0.21, 322, 4, 0.039)
        clink(0.075, 508, 0.18)
        clink(0.146, 665, 0.096)
        break
      case 'spark':
        air(0, 0.195, 0.46, 1870, 4, 0.014)
        note(0.003, 0.245, 777, 388, 0.2, 5, 'tri')
        note(0.012, 0.287, 1168, 1160, 0.124, 4)
        note(0.047, 0.262, 1569, 1565, 0.115, 4)
        break
      case 'hit':
        air(0, 0.093, 0.49, 1500, 4)
        note(0, 0.147, 255, 71, 0.52, 4, 'buzz')
        break
      case 'block':
        clink(0, 995, 0.38)
        note(0, 0.171, 202, 113, 0.34, 4, 'tri')
        break
      case 'win':
        chant([392, 494, 587, 784, 988, 1175], 0.127, 0.24)
        break
      case 'turn':
        chant([392, 587, 784], 0.075, 0.205)
        break
      case 'buy':
        chant([659, 988], 0.072, 0.211)
        break
      case 'chime':
        chant([523, 659, 784], 0.051, 0.18)
        break
      case 'retro':
        ;[185, 110, 82].forEach((f, n) => note(0.075 * n, 0.195, f, f, 0.137, 6, 'retro', 0.009))
        break
      case 'step':
        chant([330, 440], 0.075, 0.21)
        break
      default:
        note(0, 0.074, 579, 476, 0.136, 5, 'tri')
    }
  for (let i = 0; i < size; i++) samples[i] = Math.tanh(samples[i] * 1.12) * 0.88
  return samples.slice(0, size)
}

export function contact(kind: Kind): Cue {
  return kind === 'mage'
    ? 'spark'
    : kind === 'artillery' || kind === 'tank' || kind === 'battleship'
      ? 'heavy'
      : 'hit'
}
export class Soundtrack {
  private ctx?: AudioContext
  private score = new MapMusic()
  music(level: MusicLevel) {
    try {
      if (this.ctx && this.enabled && level !== 'off' && !document.hidden && document.hasFocus())
        this.score.play(this.ctx,level)
      else this.score.stop()
    } catch { this.score.stop() }
  }
  private buffers = new Map<Cue, AudioBuffer>()
  private voices = new Set<AudioBufferSourceNode>()
  private lastCue = -Infinity
  private lastMove = -Infinity
  private enabled = true
  private mix: Mix = 'full'
  configure(enabled: boolean, mix: Mix) {
    this.hush()
    if (!enabled) this.score.stop()
    this.enabled = enabled
    this.mix = mix
  }
  hush() {
    for (const v of this.voices)
      try {
        v.stop()
      } catch {}
    this.voices.clear()
    this.lastMove = this.lastCue = -Infinity
  }
  unlock() {
    if (!this.enabled || typeof window === 'undefined' || !window.AudioContext) return
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'interactive' })
      if (this.ctx.state === 'suspended' || String(this.ctx.state) === 'interrupted')
        void this.ctx.resume().catch(() => {})
    } catch {}
  }
  private sound(key: Cue, volume: number, delay = 0, pan = 0) {
    if (!this.enabled || document.hidden || this.voices.size >= 12) return
    try {
      const ctx = this.ctx
      if (!ctx || ctx.state === 'closed') return
      const source = ctx.createBufferSource(),
        level = ctx.createGain()
      let buffer = this.buffers.get(key)
      if (!buffer) {
        const data = waveform(key)
        buffer = ctx.createBuffer(1, data.length, sampleRate)
        buffer.getChannelData(0).set(data)
        this.buffers.set(key, buffer)
      }
      source.buffer = buffer
      level.gain.value = volume
      source.connect(level)
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner()
        p.pan.value = Math.max(-0.45, Math.min(0.45, pan * 0.38))
        level.connect(p).connect(ctx.destination)
      } else level.connect(ctx.destination)
      this.voices.add(source)
      source.onended = () => {
        this.voices.delete(source)
        source.disconnect()
        level.disconnect()
      }
      source.start(ctx.currentTime + delay)
    } catch {
      /* Sound is optional on embedded browsers. */
    }
  }
  ring(tone: MenuTone = 'tap') {
    if (!this.enabled) return
    if (!this.ctx && navigator.userActivation?.isActive) this.unlock()
    this.sound(tone, tone === 'tap' ? 0.48 : 0.55)
  }
  weather(beat: Hazard | 'approach') {
    if (!this.enabled || this.mix === 'off' || document.hidden || this.ctx?.state !== 'running') return
    if (this.mix === 'retro') {
      if (beat !== 'approach') this.sound('retro', 0.28)
      return
    }
    this.sound(beat, this.mix === 'soft' ? 0.19 : 0.46)
  }
  sample(kind: Kind) {
    if (!this.enabled || this.mix === 'off') return
    this.unlock()
    this.sound(this.mix === 'retro' ? 'retro' : `${kind}-attack`, this.mix === 'soft' ? 0.21 : 0.55)
    if (this.mix !== 'retro') this.sound(contact(kind), this.mix === 'soft' ? 0.12 : 0.32, 0.278)
  }
  action(a: ActionSound, fast = false) {
    if (!this.enabled || this.mix === 'off' || document.hidden || !this.ctx || this.ctx.state !== 'running')
      return
    const now = performance.now(),
      gain = (this.mix === 'soft' ? 0.38 : 1) * (fast ? 0.37 : 1)
    if (a.type === 'move') {
      if (fast || now - this.lastMove < 125 || now - this.lastCue < 150) return
      this.lastMove = now
      this.sound(this.mix === 'retro' ? 'step' : `${a.kind}-move`, 0.43 * gain, 0, a.pan)
      return
    }
    if (fast && now - this.lastCue < 780) return
    this.lastCue = now
    const { clash: c, pan, duration } = a
    const legacy = this.mix === 'retro'
    const part = (kind: Kind, after: number, side: number, v: number, shield: boolean, length: number) => {
      this.sound(legacy ? 'retro' : `${kind}-attack`, v * gain, after, side)
      if (!legacy && !fast)
        this.sound(shield ? 'block' : contact(kind), v * gain * 0.59, after + length * 0.5, -side)
    }
    const d = duration / 1000
    part(c.attacker, 0, pan, 0.55, c.guard, d * 0.53)
    if (c.back && !fast) part(c.defender, 0.53 * d, -pan, 0.4, false, d * 0.47)
  }
}
