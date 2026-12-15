// Sprites occupy the same 46 × 48 cell as the crews. All edges are rasterized
// on the pixel grid, once per house palette, before the board caches the piece.
export function industrialArt(
  ctx: CanvasRenderingContext2D,
  paint: string,
  dark: string,
  kind: string,
  heading = 7,
  baseOnly = false,
) {
  const ink = '#0a1d39',
    shadow = '#263a57',
    iron = '#4b6380',
    steel = '#8ca8ba',
    shine = '#d1eff3',
    ivory = '#fff1c1',
    bright = '#fffbe4',
    gold = '#ffbe33',
    amber = '#cf6826',
    glass = '#19aadc',
    sky = '#99f6ff',
    light = '#fffbc063',
    glaze = '#faffff38'
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function line(c: string, x: number, y: number, a: number, b: number, n = 1) {
    const steps = Math.max(1, Math.abs(a - x), Math.abs(b - y))
    for (let i = 0; i <= steps; i++)
      r(Math.round(x + ((a - x) * i) / steps), Math.round(y + ((b - y) * i) / steps), n, n, c)
  }
  // Integer scanline fill. A closed shape can share facets without fractional seams.
  function shape(c: string, ...v: number[]) {
    let lo = 99,
      hi = -99
    for (let i = 1; i < v.length; i += 2) {
      lo = Math.min(lo, v[i])
      hi = Math.max(hi, v[i])
    }
    for (let y = lo; y < hi; y++) {
      const xx: number[] = []
      for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) {
        const a = v[i + 1],
          b = v[j + 1]
        if (a <= y === b <= y) continue
        xx.push(Math.round(v[i] + ((y + 0.5 - a) * (v[j] - v[i])) / (b - a)))
      }
      xx.sort((a, b) => a - b)
      for (let i = 0; i < xx.length; i += 2) r(xx[i], y, xx[i + 1] - xx[i], 1, c)
    }
  }
  function oval(x: number, y: number, w: number, h: number, c: string) {
    for (let i = -h; i <= h; i++) {
      const half = Math.round(w * Math.sqrt(1 - (i * i) / ((h + 0.35) * (h + 0.35))))
      r(x - half, y + i, 2 * half + 1, 1, c)
    }
  }
  const p = paint,
    d = dark
  ctx.save()
  ctx.translate(-23, -32)
  // The common contact shadow is short enough to clear the health strip.
  if (kind !== 'battleship') {
    oval(22, 40, 20, 3, '#09204450')
    oval(21, 39, 16, 2, '#07172f58')
  }
  // Land and sea pieces stay upright. The screen-facing and receding views
  // use their own perspective, so the tracks and decks stay on the ground.
  const forward = heading === 2
  if (kind !== 'plane' && (heading === 2 || heading === 6)) {
    if (kind === 'artillery') {
      for (const x of [9, 36]) {
        oval(x, 32, 6, 10, ink)
        oval(x, 32, 4, 8, iron)
        for (let y = 26; y <= 38; y += 4) r(x - 3, y, 7, 1, steel)
        r(x - 1, 25, 3, 15, shadow)
        r(x - 1, 30, 3, 5, gold)
      }
      r(10, 23, 26, 13, ink)
      r(12, 25, 22, 8, d)
      r(12, 25, 22, 4, p)
      shape(ink, 12, 30, 16, 15, 30, 15, 34, 30)
      shape(p, 14, 28, 17, 17, 29, 17, 32, 28)
      r(13, 27, 19, 2, ivory)
      if (forward) {
        oval(23, 19, 10, 11, ink)
        oval(23, 19, 8, 9, iron)
        oval(23, 21, 10, 9, ink)
        oval(23, 21, 8, 7, p)
        oval(23, 21, 7, 6, gold)
        oval(23, 22, 6, 5, ink)
        line(iron, 20, 19, 25, 19)
        r(19, 20, 2, 2, shadow)
        r(19, 35, 8, 4, ink)
        r(21, 36, 4, 2, steel)
      } else {
        shape(ink, 14, 4, 32, 4, 30, 23, 27, 29, 19, 29, 16, 23)
        r(17, 7, 12, 14, steel)
        r(19, 7, 5, 14, shine)
        r(26, 8, 3, 13, iron)
        r(14, 3, 18, 8, ink)
        r(16, 5, 14, 4, p)
        r(16, 8, 14, 2, gold)
        r(16, 16, 14, 3, ink)
        r(17, 16, 12, 2, d)
        oval(23, 24, 7, 6, ink)
        oval(23, 24, 5, 4, iron)
        r(21, 22, 4, 4, gold)
        line(ink, 18, 32, 12, 39, 4)
        line(ink, 25, 32, 31, 39, 4)
      }
    } else if (kind === 'battleship') {
      oval(23, 39, 19, 4, '#6cecff')
      line('#f2fff7', 2, 35, 13, 42, 2)
      line('#f2fff7', 43, 35, 32, 42, 2)
      shape(ink, 4, 21, 23, forward ? 17 : 8, 42, 21, 37, 36, 23, forward ? 44 : 40, 9, 36)
      shape(d, 7, 22, 23, forward ? 19 : 11, 39, 22, 35, 35, 23, forward ? 42 : 38, 11, 35)
      shape(p, 7, 22, 23, 20, 23, forward ? 42 : 38, 11, 35)
      if (forward) {
        line(ivory, 8, 26, 22, 33, 2)
        line(ivory, 23, 33, 37, 26, 2)
      } else {
        r(9, 29, 28, 3, ivory)
        r(14, 34, 18, 1, steel)
      }
      r(22, 1, 2, 16, ink)
      r(23, 2, 10, 6, ink)
      r(24, 3, 8, 3, p)
      r(9, 16, 28, 9, ink)
      r(11, 18, 24, 4, steel)
      r(13, 10, 20, 12, ink)
      r(15, 12, 16, 8, shine)
      r(14, 14, 18, 4, ink)
      for (let x = 15; x < 31; x += 4) r(x, 15, 3, 2, sky)
      if (forward) {
        r(16, 21, 14, 7, ink)
        r(18, 22, 10, 4, p)
        for (const x of [19, 24]) {
          r(x, 24, 4, 8, ink)
          r(x + 1, 25, 2, 5, steel)
        }
      } else
        for (const x of [13, 24]) {
          r(x, 15, 9, 14, ink)
          r(x + 2, 17, 5, 10, p)
          r(x + 2, 19, 5, 2, ivory)
        }
    } else {
      const tank = kind === 'tank'
      for (const x of [5, 30]) {
        r(x, 20, 11, 21, ink)
        r(x + 2, 22, 7, 17, iron)
        for (let y = 24; y < 39; y += 4) r(x + 2, y, 7, 2, shadow)
        r(x + 3, 21, 5, 2, steel)
      }
      shape(ink, 3, 27, 9, 16, 36, 16, 43, 27, 42, 33, 32, 36, 14, 36, 3, 33)
      shape(d, 5, 27, 11, 18, 35, 18, 41, 27, 40, 32, 6, 32)
      shape(p, 5, 26, 11, 18, 35, 18, 40, 26, 33, 29, 12, 29)
      r(7, 26, 32, 2, light)
      r(7, 28, 5, 3, ink)
      r(34, 28, 5, 3, ink)
      r(8, 28, 3, 2, forward ? bright : '#fe664c')
      r(35, 28, 3, 2, forward ? bright : '#fe664c')
      if (tank) {
        r(10, 4, 2, 16, ink)
        r(11, 4, 9, 5, ink)
        r(12, 5, 7, 2, p)
      }
      if (tank && baseOnly) {ctx.restore(); return}
      if (!forward) {
        r(20, 1, 6, 16, ink)
        r(21, 3, 3, 13, steel)
        r(21, 3, 1, 12, shine)
        r(19, 1, 8, 6, ink)
        r(20, 2, 6, 3, gold)
      }
      if (tank) {
        shape(ink, 10, 18, 14, 11, 31, 11, 36, 18, 34, 24, 12, 24)
        shape(d, 12, 18, 16, 13, 30, 13, 34, 18, 33, 22, 13, 22)
        shape(p, 12, 18, 16, 13, 30, 13, 33, 17, 27, 20, 13, 20)
        r(14, 15, 15, 2, light)
        r(16, 10, 13, 4, ink)
        r(17, 11, 10, 2, steel)
      } else {
        shape(ink, 8, 24, 13, 14, 23, 10, 33, 14, 38, 24, 23, 28)
        shape(p, 11, 22, 14, 16, 23, 12, 32, 16, 35, 22, 23, 25)
        line(gold, 13, 18, 21, 22, 2)
        line(gold, 31, 18, 23, 22, 2)
      }
      if (forward) {
        r(18, 18, 10, 7, ink)
        r(20, 19, 6, 6, iron)
        const end = tank ? 32 : 39
        r(19, 20, 8, end - 20, ink)
        r(21, 20, 4, end - 21, steel)
        r(21, 20, 2, end - 21, shine)
        if (!tank) r(20, 29, 6, 2, gold)
        r(18, end - 5, 10, 7, ink)
        r(19, end - 4, 8, 3, gold)
        r(21, end - 2, 4, 3, ink)
      } else {
        r(14, 25, 18, 7, ink)
        for (let x = 16; x < 31; x += 3) r(x, 26, 2, 4, iron)
        r(20, 17, 6, 4, ivory)
        r(22, 17, 2, 4, gold)
      }
    }
    ctx.restore()
    return
  }
  if (kind !== 'plane' && heading >= 3 && heading <= 5) {
    ctx.translate(46, 0)
    ctx.scale(-1, 1)
  }
  const down = heading === 1 || heading === 3
  const side = heading === 0 || heading === 4
  if (kind === 'plane' && heading % 2 === 0) {
    // Cardinal poses have their own snapped pixels. Avoid a blurred 45 degree resample.
    ctx.translate(23, 22)
    ctx.rotate((heading * Math.PI) / 4)
    ctx.translate(-23, -22)
    shape(ink, 12, 21, 16, 3, 23, 1, 26, 3, 31, 20, 31, 25, 25, 42, 18, 42, 15, 39, 12, 25)
    shape(p, 14, 21, 18, 4, 24, 3, 29, 20, 29, 24, 24, 40, 18, 40, 16, 37, 14, 25)
    shape(d, 14, 20, 18, 4, 20, 4, 19, 19, 19, 30, 20, 40, 18, 39)
    shape(ivory, 17, 8, 26, 8, 27, 12, 16, 12)
    shape(ivory, 16, 31, 27, 31, 26, 35, 17, 35)
    line(light, 24, 4, 28, 18, 2)
    line(light, 28, 26, 24, 38, 2)
    r(20, 3, 3, 2, sky)
    r(20, 38, 3, 2, bright)
    shape(ink, 2, 10, 7, 10, 14, 20, 13, 24, 7, 34, 2, 34, 4, 22)
    shape(p, 4, 12, 6, 12, 12, 20, 11, 24, 6, 32, 4, 32, 6, 22)
    r(4, 13, 4, 2, gold)
    r(4, 29, 4, 2, gold)
    shape(ink, 1, 22, 6, 19, 24, 15, 35, 15, 43, 20, 43, 25, 36, 29, 25, 29, 5, 25)
    shape(d, 4, 22, 23, 17, 35, 17, 41, 21, 41, 24, 35, 27, 23, 27, 5, 24)
    shape(p, 6, 22, 23, 17, 35, 17, 40, 21, 37, 24, 21, 24, 6, 23)
    line(light, 10, 20, 24, 17, 2)
    r(13, 20, 3, 5, ivory)
    r(5, 21, 6, 2, gold)
    shape(ink, 18, 22, 24, 18, 31, 18, 34, 21, 34, 24, 30, 26, 22, 25)
    shape(glass, 21, 22, 25, 20, 30, 20, 32, 22, 30, 24, 24, 24)
    r(24, 20, 5, 2, sky)
    r(28, 19, 1, 6, ink)
    r(35, 17, 3, 10, gold)
    r(35, 17, 3, 4, ivory)
    r(40, 11, 3, 22, ink)
    r(41, 12, 1, 20, shine)
    r(40, 19, 5, 6, ink)
    r(40, 20, 4, 3, gold)
    r(40, 20, 2, 2, bright)
    ctx.restore()
    return
  }
  if (kind === 'plane') {
    // Banked toward the upper right. The far wing, tail and near wing have
    // different values so that the diagonal fuselage reads above the map.
    oval(20, 39, 11, 2, '#08203b54')
    if (heading !== 7) {
      ctx.translate(23, 22)
      ctx.rotate(((heading + 1) * Math.PI) / 4)
      ctx.translate(-23, -22)
    }
    shape(ink, 3, 7, 10, 5, 28, 14, 31, 20, 20, 24, 4, 12)
    shape(p, 5, 8, 10, 7, 27, 15, 20, 21, 5, 11)
    shape(d, 5, 10, 19, 16, 20, 21, 5, 11)
    shape(ivory, 10, 7, 14, 9, 11, 15, 8, 13)
    line(light, 6, 8, 10, 7)
    // Low tailplane and fin
    shape(ink, 1, 25, 6, 23, 16, 26, 21, 40, 16, 43, 10, 34, 1, 30)
    shape(p, 3, 26, 6, 25, 15, 28, 18, 39, 16, 40, 11, 32, 3, 29)
    shape(gold, 4, 26, 7, 26, 8, 30, 5, 29)
    shape(ink, 19, 22, 27, 16, 34, 20, 35, 40, 28, 42)
    shape(p, 21, 23, 28, 18, 32, 21, 33, 38, 29, 40)
    shape(d, 21, 23, 26, 23, 31, 39, 29, 40)
    shape(ivory, 26, 32, 33, 29, 33, 33, 27, 36)
    shape(light, 29, 19, 32, 21, 33, 29, 31, 30)
    // A single silhouette, broad nose and a blue framed canopy.
    shape(ink, 5, 35, 9, 29, 17, 20, 26, 11, 34, 7, 39, 7, 43, 12, 41, 17, 35, 22, 14, 34, 7, 37)
    shape(d, 8, 34, 15, 24, 28, 13, 36, 9, 39, 10, 40, 15, 34, 20, 15, 32)
    shape(p, 9, 32, 18, 21, 28, 12, 35, 9, 39, 10, 35, 16, 21, 26)
    line(light, 14, 26, 27, 13, 2)
    shape(ivory, 15, 25, 18, 22, 23, 27, 20, 29)
    shape(ink, 20, 20, 26, 14, 31, 13, 34, 17, 31, 21, 24, 24, 21, 23)
    shape(glass, 22, 20, 27, 15, 30, 15, 32, 17, 29, 20, 24, 22)
    line(sky, 23, 19, 27, 15, 2)
    r(26, 16, 3, 1, bright)
    line(ink, 27, 16, 29, 19)
    shape(ink, 6, 34, 6, 22, 10, 21, 15, 29, 11, 33)
    shape(p, 8, 32, 8, 23, 10, 23, 13, 29)
    r(8, 24, 3, 2, gold)
    shape(ink, 32, 9, 37, 6, 41, 7, 44, 11, 43, 15, 39, 17)
    shape(gold, 34, 9, 37, 8, 41, 10, 41, 14, 39, 15)
    r(36, 9, 3, 2, ivory)
    line(ink, 34, 2, 44, 13, 2)
    line(shine, 35, 2, 44, 12)
    oval(40, 8, 2, 2, ink)
    r(39, 7, 3, 2, bright)
    r(3, 8, 2, 2, sky)
    r(31, 38, 2, 2, bright)
  } else if (kind === 'battleship') {
    // Three-quarter bow, foam, stepped bridge and a twin funnel skyline.
    shape('#258eb8', 0, 34, 11, 28, 44, 33, 40, 41, 23, 44, 4, 41)
    line('#e4fff7', 0, 35, 12, 40, 2)
    line('#83f6ff', 8, 41, 34, 42)
    line('#f8ffef', 34, 41, 44, 38, 2)
    shape(ink, 1, 24, 16, 21, 39, 25, 46, 27, 40, 37, 32, 42, 9, 38)
    shape(d, 4, 27, 32, 31, 44, 28, 38, 36, 32, 40, 10, 36)
    shape(p, 4, 26, 34, 30, 32, 38, 9, 35)
    shape(iron, 9, 35, 32, 38, 39, 35, 32, 40, 11, 37)
    line(ivory, 6, 29, 32, 33)
    line(gold, 34, 33, 41, 30)
    for (let x = 10; x <= 28; x += 4) r(x, 31 + Math.floor((x - 8) / 7), 2, 2, ink)
    shape(ink, 1, 25, 9, 19, 30, 21, 46, 27, 34, 32, 5, 28)
    shape(steel, 4, 25, 10, 21, 28, 22, 42, 27, 34, 30)
    line(shine, 6, 25, 33, 29)
    r(11, 4, 2, 17, ink)
    shape(ink, 11, 2, 23, 4, 20, 7, 23, 10, 11, 8)
    shape(p, 13, 4, 21, 5, 18, 7, 13, 6)
    r(13, 4, 2, 3, ivory)
    for (const [x, y] of [
      [6, 13],
      [13, 11],
    ]) {
      r(x, y, 7, 12, ink)
      r(x + 1, y + 2, 5, 7, d)
      r(x + 1, y + 2, 3, 7, p)
      r(x + 1, y + 3, 5, 2, ivory)
    }
    r(23, 4, 2, 14, ink)
    r(20, 7, 8, 2, ink)
    r(23, 3, 2, 2, gold)
    shape(ink, 13, 25, 14, 17, 17, 17, 17, 11, 29, 11, 29, 19, 32, 20, 32, 28)
    r(16, 19, 12, 6, steel)
    r(18, 12, 10, 8, shine)
    r(25, 13, 3, 7, steel)
    r(16, 12, 14, 2, ivory)
    r(17, 15, 12, 3, ink)
    for (let x = 18; x < 28; x += 4) r(x, 15, 2, 2, sky)
    r(19, 20, 5, 5, p)
    r(25, 21, 3, 4, d)
    for (const [x, y] of [
      [9, 23],
      [32, 25],
    ]) {
      r(x - 4, y - 3, 10, 7, ink)
      r(x - 2, y - 4, 6, 2, ink)
      r(x - 2, y - 2, 6, 4, d)
      r(x - 2, y - 2, 6, 2, p)
      const tip = y + (down ? 5 : side ? -2 : -6)
      line(ink, x + 2, y - 2, x + 10, tip, 3)
      line(steel, x + 2, y - 2, x + 10, tip)
    }
    r(36, 30, 2, 3, bright)
  } else if (kind === 'artillery') {
    // Open carriage and two large, separated wheels under a tall slanted silhouette.
    shape(ink, 1, 38, 16, 28, 24, 28, 28, 34, 7, 42, 1, 42)
    shape(iron, 3, 39, 18, 30, 24, 32, 6, 40)
    line(shine, 6, 37, 15, 32)
    oval(30, 31, 8, 9, ink)
    oval(30, 31, 6, 7, iron)
    oval(30, 31, 4, 5, shadow)
    oval(30, 31, 2, 3, gold)
    shape(ink, 10, 20, 17, 16, 30, 25, 29, 34, 20, 37, 10, 33)
    shape(d, 12, 21, 17, 18, 28, 26, 27, 32, 20, 35, 12, 32)
    shape(p, 12, 21, 17, 18, 27, 25, 22, 30, 12, 27)
    // A flared striped mouth and an uninterrupted dark contour even on snow.
    if (side || down) {
      const x = down ? 33 : 38,
        y = down ? 25 : 14
      line(ink, 13, 17, x - 6, y - 6, 13)
      line(iron, 14, 18, x - 4, y - 5, 10)
      line(steel, 15, 18, x - 3, y - 5, 6)
      line(shine, 15, 18, x - 3, y - 5, 2)
      oval(x, y, down ? 9 : 7, 9, ink)
      oval(x, y, down ? 7 : 5, 7, p)
      oval(x + 2, y, down ? 6 : 4, 6, gold)
      oval(x + 3, y, down ? 5 : 3, 5, ink)
      line(iron, x + 1, y - 3, x + 4, y - 3)
    } else {
      shape(ink, 12, 23, 29, 5, 38, 11, 23, 32, 17, 31)
      shape(iron, 14, 23, 30, 7, 36, 11, 22, 29, 18, 28)
      shape(steel, 14, 23, 30, 7, 33, 10, 18, 26)
      line(shine, 16, 21, 30, 7, 2)
      shape(ink, 19, 15, 22, 12, 32, 20, 29, 24)
      shape(p, 20, 15, 22, 13, 31, 20, 29, 22)
      shape(ink, 24, 8, 30, 1, 35, 1, 43, 8, 43, 12, 37, 18)
      shape(d, 26, 8, 31, 3, 35, 3, 41, 9, 41, 11, 37, 16)
      shape(p, 26, 8, 31, 3, 35, 3, 40, 9, 37, 14)
      line(gold, 28, 7, 37, 14, 2)
      shape(ink, 31, 4, 34, 3, 41, 8, 41, 12, 38, 12, 31, 7)
      line(iron, 34, 5, 39, 9)
    }
    shape(ink, 7, 25, 10, 18, 17, 18, 24, 24, 24, 34, 8, 33)
    shape(p, 9, 25, 11, 20, 16, 20, 22, 25, 22, 30, 9, 29)
    line(light, 11, 20, 16, 20, 2)
    r(16, 23, 3, 3, ivory)
    oval(16, 33, 10, 9, ink)
    oval(16, 33, 8, 7, iron)
    oval(15, 33, 7, 7, steel)
    oval(15, 33, 6, 6, ink)
    for (const [x, y] of [
      [9, 33],
      [21, 33],
      [12, 28],
      [18, 28],
      [12, 38],
      [18, 38],
    ])
      line(iron, 15, 33, x, y, 2)
    oval(15, 33, 4, 4, ink)
    oval(15, 33, 3, 3, amber)
    oval(15, 32, 2, 2, gold)
    r(14, 31, 2, 2, ivory)
  } else {
    const tank = kind === 'tank'
    // The near tread rises at the front, the far tread sits one step higher.
    shape(ink, 7, 26, 41, 24, 44, 28, 42, 36, 35, 39, 10, 37)
    shape(iron, 26, 31, 42, 28, 40, 35, 35, 37, 26, 36)
    for (let y = 30; y < 36; y += 2) line(shadow, 35, y + 1, 41, y - 1)
    shape(ink, 1, 28, 9, 22, 34, 23, 42, 28, 40, 33, 28, 38, 9, 37)
    shape(d, 6, 27, 12, 23, 33, 25, 40, 28, 30, 35, 10, 34)
    shape(p, 6, 27, 12, 23, 33, 24, 40, 28, 30, 31)
    line(light, 8, 26, 32, 28, 2)
    line(ivory, 32, 28, 38, 26)
    shape(ink, 1, 28, 7, 26, 30, 29, 35, 32, 34, 37, 29, 43, 8, 41, 1, 36)
    shape(iron, 3, 29, 8, 28, 29, 31, 33, 33, 32, 37, 28, 41, 9, 39, 3, 35)
    shape(shadow, 5, 31, 28, 32, 31, 34, 28, 39, 10, 38, 5, 35)
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 6,
        y = 33 + i
      oval(x, y, 3, 3, ink)
      oval(x, y, 2, 2, iron)
      r(x - 1, y - 1, 2, 2, steel)
    }
    for (let j = 0; j < 5; j++) r(9 + j * 4, 39 + Math.floor(j / 2), 2, 1, steel)
    if (tank) {
      // Tall rounded turret with a compact pennant, on a broad colored hull.
      r(6, 6, 2, 17, ink)
      shape(ink, 6, 4, 17, 6, 15, 9, 17, 11, 6, 10)
      shape(p, 8, 6, 15, 7, 13, 9, 8, 8)
      shape(ink, 3, 22, 10, 18, 30, 18, 42, 24, 42, 30, 34, 34, 1, 29)
      shape(d, 4, 23, 12, 20, 30, 20, 40, 25, 39, 29, 33, 32, 3, 28)
      shape(p, 5, 22, 11, 19, 30, 20, 39, 25, 31, 28, 4, 25)
      line(light, 5, 23, 29, 26, 2)
      line(ink, 31, 27, 39, 24, 2)
      r(32, 28, 3, 2, bright)
      r(38, 26, 2, 2, bright)
      if (baseOnly) {ctx.restore(); return}
      shape(ink, 7, 21, 8, 15, 13, 10, 25, 10, 31, 15, 31, 21, 24, 25, 13, 24)
      shape(d, 9, 20, 10, 15, 15, 12, 25, 12, 29, 16, 29, 20, 24, 23, 13, 22)
      shape(p, 9, 20, 10, 15, 15, 12, 24, 12, 25, 16, 22, 22, 13, 21)
      shape(light, 10, 16, 14, 12, 24, 12, 26, 15, 16, 15)
      r(14, 9, 10, 4, ink)
      r(15, 10, 8, 2, steel)
      r(16, 10, 4, 1, shine)
      r(14, 16, 5, 4, ivory)
      r(15, 15, 3, 6, ivory)
      r(16, 17, 2, 2, gold)
      if (side || down) {
        const tip = down ? 23 : 15
        line(ink, 22, 15, 39, tip, 7)
        line(iron, 24, 16, 40, tip + 1, 4)
        line(shine, 25, 16, 40, tip + 1, 2)
        r(39, tip - 1, 7, 9, ink)
        r(40, tip, 4, 5, gold)
        r(42, tip + 2, 3, 4, ink)
      } else {
        shape(ink, 22, 15, 26, 14, 44, 10, 46, 16, 27, 22, 23, 21)
        shape(iron, 25, 16, 43, 12, 44, 15, 27, 20)
        line(shine, 27, 16, 41, 12, 2)
        shape(ink, 38, 10, 44, 9, 46, 15, 40, 17)
        line(gold, 40, 12, 43, 11, 2)
        r(41, 14, 3, 1, amber)
      }
    } else {
      // A flatter, swept wedge with a dorsal stripe and asymmetric fins.
      shape(ink, 2, 24, 4, 12, 11, 16, 18, 13, 29, 17, 41, 25, 36, 32, 1, 29)
      shape(d, 4, 23, 5, 15, 12, 19, 19, 15, 29, 19, 39, 26, 35, 30, 3, 27)
      shape(p, 4, 23, 5, 15, 11, 18, 18, 15, 28, 19, 34, 27, 18, 25, 4, 26)
      shape(light, 8, 20, 18, 15, 28, 19, 23, 21)
      if (side || down) {
        const tip = down ? 25 : 11
        line(ink, 14, 12, 40, tip, 6)
        line(steel, 15, 13, 41, tip + 1, 3)
        line(shine, 16, 13, 39, tip + 1)
        r(39, tip - 1, 7, 7, ink)
        r(40, tip, 4, 4, gold)
        line(gold, 35, down ? 22 : 12, 34, down ? 26 : 15, 2)
      } else {
        shape(ink, 14, 11, 43, 3, 46, 8, 20, 21, 13, 20)
        shape(iron, 17, 13, 43, 5, 44, 7, 20, 18)
        line(shine, 19, 13, 42, 5)
        line(gold, 35, 7, 36, 10, 2)
        line(gold, 39, 6, 40, 9, 2)
      }
      shape(ink, 6, 14, 18, 9, 24, 14, 24, 22, 16, 26, 7, 24)
      shape(p, 8, 15, 18, 11, 22, 15, 22, 21, 16, 24, 8, 22)
      shape(d, 15, 13, 18, 11, 22, 15, 22, 21, 16, 24)
      shape(gold, 9, 15, 17, 13, 14, 17, 18, 16, 10, 23, 13, 19, 9, 20)
      shape(ink, 26, 21, 32, 21, 37, 24, 29, 25)
      r(29, 22, 4, 1, sky)
      shape(ink, 2, 24, 10, 23, 33, 26, 44, 29, 38, 35, 24, 32, 2, 29)
      shape(p, 4, 25, 16, 25, 41, 30, 37, 33, 4, 28)
      line(gold, 4, 25, 34, 28, 2)
      line(ivory, 5, 26, 9, 26)
      line(ink, 11, 29, 13, 26, 2)
      line(ink, 16, 30, 18, 27, 2)
    }
  }
  ctx.restore()
}
