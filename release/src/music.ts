// "Skylight Shoal" · 6/8, dotted quarter = 54. Each row is one bar.
// Bass, three inner voices, then six melody slots. Zero lets the last note ring.
export const musicLevels = { off: 'Off', soft: 'Soft', full: 'Full' }
export type MusicLevel = keyof typeof musicLevels
const score = [
  [38,54,57,64, 69,0,73,74,0,76], [33,52,57,61, 73,0,0,69,0,64],
  [35,54,57,62, 66,0,69,71,0,0], [31,50,59,62, 69,0,0,0,66,64],
  [38,54,57,64, 62,0,66,69,0,73], [40,55,59,62, 71,0,67,64,0,0],
  [31,50,57,59, 62,0,64,66,0,62], [33,52,57,62, 64,0,0,61,0,0],
  [35,50,54,57, 62,0,66,71,0,73], [30,49,57,64, 69,0,0,66,0,0],
  [31,50,57,59, 67,0,69,71,0,74], [38,54,57,64, 76,0,0,74,0,69],
  [28,52,55,62, 71,0,0,67,0,64], [35,50,54,61, 66,0,64,62,0,0],
  [31,50,57,59, 0,0,62,64,0,67], [33,52,57,61, 69,0,0,0,0,0],
  [43,54,59,62, 78,0,76,74,0,71], [42,52,57,62, 69,0,0,0,0,66],
  [40,55,59,62, 67,0,71,74,0,76], [33,52,57,61, 73,0,0,69,0,0],
  [35,54,57,62, 0,0,69,71,0,74], [30,52,57,61, 76,0,73,69,0,0],
  [31,50,54,59, 71,0,69,66,0,64], [33,52,57,62, 62,0,0,64,0,0],
  [38,54,57,64, 66,0,69,74,0,0], [37,52,57,61, 0,73,71,69,0,64],
  [35,50,54,57, 66,0,0,0,62,64], [31,50,57,59, 67,0,0,0,0,0],
  [28,52,55,62, 64,0,67,71,0,0], [33,52,57,61, 69,0,64,61,0,0],
  [38,52,54,57, 62,0,0,0,0,0], [38,50,57,64, 0,0,0,0,0,0],
]
const beat = 60 / 54 / 3, bar = beat * 6
const level = {soft: .50, full: .94}
export class MapMusic {
  private stopTrack?: () => void
  private bus?: GainNode
  private position = 0
  stop() {
    this.stopTrack?.()
    this.stopTrack = undefined
    this.bus = undefined
  }
  play(ctx: AudioContext, mix: MusicLevel) {
    if (mix === 'off') return this.stop()
    if (this.bus) {
      this.bus.gain.setTargetAtTime(level[mix], ctx.currentTime, .06)
      return
    }
    const master = ctx.createGain(), dry = ctx.createGain()
    const wave = (partials: number[]) => ctx.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials))
    const felt = wave([0,1,.32,.12,.08,.017,.01])
    const silk = wave([0,1,.24,.065,.025])
    const harp = wave([0,1,.44,.26,.055,.07,.03])
    const pan = (x: number) => {
      const p = ctx.createStereoPanner()
      p.pan.value = x
      p.connect(dry)
      return p
    }
    const center = pan(0), left = pan(-.38), right = pan(.38)
    dry.connect(master)
    // Two dark, offset reflections. No feedback loop survives a mute or tab change.
    for (const side of [-1,1]) {
      const echo = ctx.createDelay(1), filter = ctx.createBiquadFilter()
      const send = ctx.createGain(), p = ctx.createStereoPanner()
      filter.frequency.value = 1500
      echo.delayTime.value = side < 0 ? beat * .75 : beat * 1.5
      send.gain.value = side < 0 ? .18 : .12
      p.pan.value = side * .72
      dry.connect(echo).connect(filter).connect(send).connect(p).connect(master)
    }
    const voices = new Set<OscillatorNode>()
    const note = (to: AudioNode, voice: PeriodicWave, midi: number, at: number,
                  gain: number, attack: number, duration: number, cents = 0) => {
      const o = ctx.createOscillator(), amp = ctx.createGain()
      o.setPeriodicWave(voice)
      o.frequency.value = 440 * 2 ** ((midi - 69 + cents/100) / 12)
      amp.gain.setValueAtTime(0,at)
      amp.gain.linearRampToValueAtTime(gain,at+attack)
      amp.gain.exponentialRampToValueAtTime(gain*.002,at+duration)
      o.connect(amp).connect(to)
      voices.add(o)
      o.onended = () => { voices.delete(o); o.disconnect(); amp.disconnect() }
      o.start(at)
      o.stop(at+duration)
    }
    let start = ctx.currentTime + .04
    const schedule = () => {
      if (start < ctx.currentTime) start = ctx.currentTime + .02
      if (start > ctx.currentTime + .65) return
      const i = this.position % score.length, row = score[i]
      const reprise = this.position >= score.length
      const quiet = (reprise && (i < 8 || i >= 24)) || i === 31
      const swell = i >= 8 && i < 24
      note(center,silk,row[0],start,.064,.105,bar*1.64)
      for(let k=1;k<=3;k++) {
        note(k===1?left:right,silk,row[k],start+.035*k,swell?.029:.021,.59,bar*1.84,k*3-5)
      }
      const pattern = reprise ? [1,3,2,1,2,3] : [1,2,3,2,1,3]
      for (let j=0;j<6;j++) {
        const time = start+j*beat+(j%3===1?.013:0)
        if (j===0 || j===3 || (swell && j!==5) || (quiet && j%2===0))
          note(j%2?right:left,harp,row[pattern[j]]+(quiet?12:0),time+.016,j%3?.024:.039,.014,1.6)
        const key = row[4+j]
        if (key && !quiet)
          note(center,felt,key,time,j%3?.056:.084,.024,2.45)
        if (j===3 && swell) note(center,silk,row[0]+12,time,.034,.055,1.24)
      }
      start += bar
      this.position = (this.position + 1) % (2*score.length)
    }
    master.gain.value = 0
    master.gain.setTargetAtTime(level[mix],ctx.currentTime,.14)
    master.connect(ctx.destination)
    this.bus = master
    const timer = window.setInterval(schedule,350)
    this.stopTrack = () => {
      clearInterval(timer)
      const now = ctx.currentTime
      master.gain.setTargetAtTime(0,now,.008)
      for (const o of voices) o.stop(now+.05)
      window.setTimeout(() => master.disconnect(),70)
    }
    schedule()
  }
}
