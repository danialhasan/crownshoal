// Rolling, in-memory timings for this room only. No names, commands, map data
// or addresses are retained. These timings are never written or transmitted.
class Samples {
  private times: number[] = []
  private index = 0
  constructor(private limit: number) {}
  add(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) return
    this.times[this.index] = ms
    this.index = (this.index + 1) % this.limit
  }
  read() {
    const ordered = this.times.slice().sort((a,b) => a-b)
    const at = (p: number) => ordered[Math.ceil(p * ordered.length) - 1]
    return { count: ordered.length, median: at(.5), p95: at(.95) }
  }
}
export class RoomTimings {
  readonly replies = new Samples(30)
  readonly draws = new Samples(240)
  reconnects = 0
  panel(connection: 'Live' | 'Polling' | 'Reconnecting' | 'Connecting') {
    const replies = this.replies.read(), frames = this.draws.read()
    function values(s: ReturnType<Samples['read']>, noun: string) {
      if (!s.count) return 'No samples yet'
      const ms = (n: number) => n < 1 ? '&lt;1 ms' : Math.round(n) + ' ms'
      return ms(s.median) + ' median' + (s.count >= 20 ? ' · ' + ms(s.p95) + ' p95' : '') +
        ' · ' + s.count + ' ' + noun + (s.count === 1 ? '' : 's')
    }
    return `<details class="timings"><summary>Performance · ${connection}</summary>
      <div class="stack tight"><small><b>Server reply</b> · ${values(replies,'order')}</small>
      <small><b>Map draw</b> · ${values(frames,'frame')}</small>
      <small>Live feed interruptions · ${this.reconnects}</small>
      <small>Server time includes the network. Drawing measures browser work before display. 95% of samples finish within the p95 time. These numbers stay in this tab.</small></div></details>`
  }
}
