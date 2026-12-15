import { houses, level, random, type Cell, type Game, type Kind } from './rules.ts'
type C = CanvasRenderingContext2D
const ink = '#122846',
  ivory = '#ffefbf',
  gold = '#ffca41'
function painter(ctx: C) {
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const line = (x: number, y: number, u: number, v: number, c: string, n = 1) => {
    const k = Math.max(Math.abs(x - u), Math.abs(y - v))
    if (!k) rect(x, y, n, n, c)
    for (let i = 0; i <= k; i++)
      rect(Math.round(x + ((u - x) * i) / k), Math.round(y + ((v - y) * i) / k), n, n, c)
  }
  const ellipse = (x: number, y: number, w: number, h: number, color: string) => {
    for (let i = -h; i <= h; i++) {
      const half = Math.round(w * Math.sqrt(1 - (i * i) / (h + 0.5) ** 2))
      rect(x - half, y + i, 2 * half + 1, 1, color)
    }
  }
  return { r: rect, l: line, e: ellipse }
}
function pine(ctx: C, x: number, y: number, s: number) {
  const { r, l } = painter(ctx)
  r(x - 1, y - 4, 3, 5, '#744831')
  r(x - 4, y - 4, 8, 2, '#245a42')
  for (let i = 0; i < s; i++) {
    const w = Math.floor(((i % 5) + Math.floor(i / 5) * 2 + 1) / 2)
    r(x - w, y - s + i - 3, w * 2 + 1, 1, '#13534a')
    r(x - w, y - s + i - 3, w + 1, 1, i % 5 === 4 ? '#208254' : '#32ad56')
    if (i % 5 < 3) r(x - w, y - s + i - 3, 1, 1, '#a3dc56')
  }
  l(x, y - s - 5, x, y - s - 2, '#c9e74b')
}
function peak(ctx: C, x: number, y: number, height: number) {
  const { r } = painter(ctx)
  for (let i = 0; i <= height; i++) {
    const w = Math.floor(i * 0.76)
    const snow = i < height * 0.35
    r(x - w, y - height + i, w * 2 + 1, 1, snow ? '#a2bfd6' : '#445886')
    r(x - w, y - height + i, w + 1, 1, snow ? '#fffbe4' : i % 5 < 2 ? '#9e9a92' : '#b3ae9d')
    if (!snow) {
      r(x - w, y - height + i, 2, 1, '#e5cd9d')
      r(x + Math.floor(w / 2), y - height + i, Math.ceil(w / 4), 1, '#637891')
    }
  }
}
function cottage(ctx: C, x: number, y: number, color: string, shade: string) {
  const { r, l } = painter(ctx)
  r(x - 6, y - 7, 14, 9, ink)
  r(x - 5, y - 6, 8, 7, ivory)
  r(x + 3, y - 6, 4, 7, '#cb9876')
  for (let i = 0; i < 6; i++) {
    r(x - i - 2, y - 12 + i, 6 + i * 2, 1, shade)
    r(x - i - 2, y - 12 + i, 4 + i, 1, color)
  }
  r(x - 2, y - 4, 3, 5, '#663e36')
  r(x + 4, y - 5, 2, 3, '#663e36')
  l(x - 2, y - 12, x - 7, y - 7, '#ffca72')
}
function flag(ctx: C, x: number, y: number, c: string, s: string) {
  const { r } = painter(ctx)
  r(x - 1, y - 1, 2, 14, ink)
  r(x, y, 1, 12, ivory)
  r(x - 1, y - 1, 2, 2, gold)
  r(x + 1, y, 8, 6, ink)
  r(x + 8, y + 1, 5, 6, ink)
  r(x + 13, y + 1, 2, 1, ink)
  r(x + 1, y, 7, 5, c)
  r(x + 8, y + 2, 4, 4, s)
  r(x + 2, y + 1, 4, 1, ivory)
}
function town(ctx: C, c: Cell, color: string, shade: string) {
  const { r, l, e } = painter(ctx)
  const city = c.city!
  const fort = city.capital !== null || level(c) > 1
  e(0, 6, 22, 5, '#4d8249')
  if (!fort) {
    cottage(ctx, -4, -3, color, shade)
    cottage(ctx, 7, 5, color, shade)
    cottage(ctx, -9, 8, color, shade)
    if (c.owner !== null) flag(ctx, -3, -25, color, shade)
    return
  }
  const tower = (x: number, y: number, w: number, h: number) => {
    r(x - w - 1, y - h, w * 2 + 3, h + 1, ink)
    r(x - w, y - h, w * 2 + 1, h, ivory)
    r(x + 1, y - h, w, h, '#c8866c')
    r(x - w, y - h + 1, w * 2 + 1, 2, '#bd8862')
    r(x - 2, y - h + 4, 2, 4, ink)
    for (let i = 0; i < w + 4; i++) {
      const a = Math.floor((i * (w + 2)) / (w + 3))
      r(x - a - 1, y - h - w - 3 + i, a * 2 + 3, 1, ink)
      r(x - a, y - h - w - 3 + i, a * 2 + 1, 1, shade)
      r(x - a, y - h - w - 3 + i, a + 1, 1, color)
    }
    l(x, y - h - w - 3, x - w - 1, y - h - 1, '#ffdb87')
  }
  flag(ctx, 0, -36, color, shade)
  tower(0, 2, 6, 18)
  if (level(c) === 3) {
    tower(-14, -1, 4, 15)
    tower(14, -1, 4, 15)
  }
  r(-13, -7, 26, 15, ink)
  r(-12, -6, 24, 13, ivory)
  r(-12, 4, 24, 3, '#d5966c')
  for (let i = -12; i <= 12; i += 4) r(i, -9, 3, 4, ivory)
  tower(-11, 7, 4, 12)
  tower(11, 7, 4, 12)
  r(-4, 0, 9, 8, ink)
  r(-3, -2, 7, 3, ink)
  r(-2, 1, 5, 7, '#82483d')
  r(-2, -8, 5, 4, color)
  r(-1, -4, 3, 1, shade)
}
function lighthouse(ctx: C, color: string, shade: string) {
  const { e, r, l } = painter(ctx)
  e(0, 6, 12, 4, '#437457')
  e(0, 5, 9, 3, ink)
  for (let i = 0; i < 21; i++) {
    const w = 4 + Math.floor(i / 7)
    r(-w - 1, i - 15, 2 * w + 3, 1, ink)
    r(-w, i - 15, 2 * w + 1, 1, Math.floor(i / 5) % 2 ? color : '#fff6cc')
    r(2, i - 15, w - 1, 1, Math.floor(i / 5) % 2 ? shade : '#acb3c2')
  }
  r(-8, -16, 17, 3, ink)
  r(-5, -23, 11, 8, ink)
  r(-4, -23, 9, 7, '#ffb223')
  r(-2, -22, 5, 5, '#ffffb5')
  for (let i = 0; i < 6; i++) {
    r(-i - 1, -29 + i, 2 * i + 3, 1, ink)
    r(-i, -29 + i, i * 2 + 1, 1, color)
  }
  r(0, -32, 1, 4, gold)
  l(-8, -21, -12, -23, gold)
  l(8, -21, 12, -23, gold)
  r(-2, 1, 4, 5, ink)
}
function ship(ctx: C, color: string, shade: string, kind: Kind) {
  const { r, l, e } = painter(ctx)
  e(1, 9, 18, 3, '#84f6ee')
  e(3, 8, 17, 2, '#206694')
  r(-2, -23, 3, 26, ink)
  r(-1, -20, 1, 21, '#ffc078')
  flag(ctx, -1, -27, color, shade)
  for (let i = 0; i < 16; i++) {
    const w = Math.floor(i * 0.67) + 2
    r(-2 - w, -18 + i, w, 1, ink)
    r(-1 - w, -18 + i, w - 2, 1, i === 10 || i === 11 ? color : '#fff4c9')
    r(1, -18 + i, w, 1, ink)
    r(2, -18 + i, w - 2, 1, i === 10 || i === 11 ? shade : '#ead49a')
  }
  r(-16, -1, 33, 4, ink)
  r(-15, 0, 31, 2, '#f6bb44')
  for (let i = 0; i < 7; i++) {
    r(-16 + i, 2 + i, 33 - i * 2, 1, ink)
    if (i < 5) r(-14 + i, 2 + i, 29 - i * 2, 1, i < 2 ? '#a46637' : '#76412b')
  }
  for (let i = -9; i <= 9; i += 6) r(i, 3, 2, 2, ink)
  r(-3, 0, 7, 5, color)
  r(-2, 5, 5, 2, shade)
  l(-1, 1, 1, 3, ivory)
  if (kind === 'titan' || kind === 'mage') {
    r(11, -7, 3, 7, ink)
    r(10, -8, 5, 3, gold)
  }
}
function crew(ctx: C, color: string, shade: string, kind: Kind) {
  const { r, e, l } = painter(ctx)
  e(0, 9, 13, 3, '#23524f99')
  // Boots, cloak and small heraldic shield.
  r(-7, 5, 6, 5, ink)
  r(2, 5, 6, 5, ink)
  r(-6, 6, 4, 2, '#ab6843')
  r(3, 6, 4, 2, '#ab6843')
  r(-9, -5, 18, 11, ink)
  r(-7, -4, 14, 9, shade)
  r(-6, -3, 8, 6, color)
  r(-8, 1, 15, 2, '#633e38')
  r(-2, 1, 3, 2, gold)
  r(-10, -3, 4, 6, ink)
  r(-9, -2, 3, 4, ivory)
  if (kind === 'guard' || kind === 'titan') {
    r(1, -4, 11, 10, ink)
    r(3, 6, 7, 2, ink)
    r(2, -3, 9, 8, gold)
    r(3, -2, 7, 6, color)
    r(4, 4, 5, 2, shade)
    r(6, -1, 1, 5, ivory)
  }
  if (kind === 'mage' || kind === 'ranger') {
    r(-13, -12, 2, 20, ink)
    e(-12, -14, 3, 3, '#663f8a')
    e(-12, -15, 2, 2, '#ffed7a')
  }
  if (kind === 'rider') {
    e(-5, 1, 7, 6, '#864830')
    e(-10, -4, 6, 5, '#c98854')
    r(-13, -6, 2, 2, ink)
  }
  const hood = kind === 'scout' || kind === 'ranger' || kind === 'mage'
  e(0, -10, 10, 9, ink)
  e(0, -10, 9, 8, hood ? shade : '#7894b2')
  e(-2, -12, 7, 6, hood ? color : '#c2deee')
  r(-7, -12, 15, 9, ink)
  r(-5, -10, 11, 7, '#efac6d')
  r(-5, -10, 10, 5, '#ffd897')
  r(-3, -9, 2, 3, ink)
  r(3, -9, 2, 3, ink)
  r(-7, -13, 14, 2, shade)
  if (hood) {
    l(-7, -14, 1, -20, color, 3)
    l(1, -20, 6, -15, shade, 3)
    r(-7, -15, 13, 3, color)
    r(-8, -4, 15, 3, color)
    r(0, -3, 4, 3, shade)
    if (kind === 'mage') {
      for (let i = 0; i < 11; i++) r(-i, -24 + i, i * 2, 1, color)
      r(-10, -14, 21, 2, gold)
    }
    if (kind === 'scout') {
      l(4, -15, 10, -22, ink, 2)
      l(5, -16, 11, -22, ivory, 2)
      l(5, -15, 11, -20, gold)
    }
  } else {
    r(-9, -13, 19, 3, '#ecf8ff')
    r(-9, -10, 2, 6, '#b1c5df')
    r(7, -10, 2, 6, '#6781a3')
    r(-1, -11, 2, 6, '#a4bbd4')
    r(-8, -5, 17, 3, '#7b93ae')
    r(-2, -23, 5, 9, ink)
    r(0, -24, 8, 4, ink)
    r(-1, -22, 3, 8, color)
    r(1, -23, 6, 2, color)
    if (kind === 'titan') {
      l(-8, -14, -11, -20, gold, 3)
      l(7, -14, 11, -20, gold, 3)
    }
  }
}
function goods(ctx: C, c: Cell) {
  const { e, r, l } = painter(ctx)
  if (c.chest) {
    e(0, 5, 10, 3, '#1c5269aa')
    r(-8, -6, 17, 12, ink)
    r(-6, -8, 13, 2, ink)
    r(-7, -5, 15, 9, '#a75a31')
    r(-6, -7, 13, 3, '#f99932')
    r(-7, -2, 15, 2, gold)
    r(-5, -6, 2, 10, gold)
    r(4, -6, 2, 10, gold)
    r(-2, -2, 5, 4, ink)
    r(-1, -1, 3, 2, ivory)
    l(7, -8, 7, -14, ivory)
    l(5, -11, 9, -11, ivory)
  } else if (c.built !== undefined) {
    if (c.resource === 'fish') {
      for (let i = 0; i < 3; i++) {
        r(-6, -3 + i * 3, 15, 3, '#644333')
        r(-6, -3 + i * 3, 14, 2, '#ffb956')
      }
      r(-7, -6, 2, 12, ink)
      r(7, -6, 2, 12, ink)
      r(-5, -3, 10, 1, ivory)
    } else if (c.resource === 'fruit') {
      for (let i = 0; i < 5; i++) {
        l(-10 + i * 4, 0, -3 + i * 4, 6, '#b0652d', 3)
        l(-10 + i * 4, -1, -3 + i * 4, 5, '#ffdf59', 2)
      }
      cottage(ctx, 1, -1, '#e9502e', '#aa2937')
    } else cottage(ctx, 0, 4, '#f1a33d', '#98472a')
  } else if (c.resource === 'fruit') {
    for (const [x, y] of [
      [-5, 1],
      [2, -3],
      [5, 3],
    ]) {
      e(x, y, 4, 4, '#743d30')
      e(x, y - 1, 3, 3, '#f04727')
      r(x - 1, y - 2, 2, 2, '#ffdd67')
      r(x, y - 6, 2, 3, '#1d632b')
      r(x + 1, y - 6, 3, 2, '#5fa82d')
    }
  } else if (c.resource === 'fish') {
    for (const [x, y] of [
      [-3, -3],
      [4, 4],
    ]) {
      e(x, y, 5, 2, '#1177a1')
      e(x, y - 1, 4, 2, '#a5eee8')
      r(x - 2, y - 2, 2, 2, '#194f7b')
      l(x + 3, y - 1, x + 6, y - 3, '#fff7cb')
      l(x + 3, y - 1, x + 6, y + 1, '#fff7cb')
    }
  } else if (c.resource === 'ore' || c.resource === 'timber') {
    const log = c.resource === 'timber'
    for (const [x, y] of [
      [-4, 2],
      [3, 2],
      [0, -3],
    ]) {
      if (log) {
        l(x - 1, y, x + 4, y - 3, '#784028', 5)
        e(x, y + 2, 3, 3, '#603a24')
        e(x, y + 2, 2, 2, '#ffbf60')
      } else {
        e(x, y, 4, 3, ink)
        e(x, y - 1, 3, 2, '#ffae19')
        r(x - 2, y - 2, 3, 2, '#ffffa5')
      }
    }
  }
}
export function tileSprite(g: Game, c: Cell, mist: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 82
  canvas.height = 84
  const ctx = canvas.getContext('2d')!
  ctx.translate(41, 50)
  const { r, l, e } = painter(ctx),
    rng = random(c.id * 8135 + g.radius * 115)
  const water = c.terrain === 'sea',
    high = c.terrain === 'hill',
    h = water || mist ? 0 : high ? 11 : 7
  const diamond = (offset: number, col: string, left?: string, right?: string, shrink = 0) => {
    for (let y = -24 + shrink; y <= 24 - shrink; y++) {
      const w = Math.min(40 - shrink, Math.floor(((24.5 - shrink - Math.abs(y)) * 5) / 3))
      r(-w, y + offset, w * 2 + 1, 1, col)
      if (y >= 0 && left) {
        r(-w, y + offset, w, 1, left)
        r(0, y + offset, w + 1, 1, right!)
      }
    }
  }
  if (mist) {
    diamond(0, '#2f568f')
    diamond(-1, '#5188bd', undefined, undefined, 1)
    const offset = Math.floor(rng() * 9) - 4
    for (const [x, y, w, h] of [
      [-13, 3, 11, 7],
      [12, 2, 10, 7],
      [3, -3, 13, 9],
      [-5, 4, 9, 5],
    ]) {
      e(x + offset, y + 4, w, h, '#4079b0')
      e(x + offset, y + 1, w, h, '#74abdb')
      e(x + offset - 1, y - 1, w - 1, h - 1, '#8abde3')
      e(x + offset - 2, y - 3, w - 3, h - 3, '#a4d2ec')
    }
    r(-16 + offset, 10, 30, 1, '#77b4e1')
    r(-22 + offset, 12, 9, 1, '#6fadde')
    return canvas
  }
  if (water) {
    diamond(0, '#177ba6')
    diamond(-1, rng() > 0.55 ? '#1fadd1' : '#22b5d2', undefined, undefined, 1)
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(rng() * 50) - 25,
        y = Math.floor(rng() * 31) - 15
      if (Math.abs(x + 3) * 0.6 + Math.abs(y) > 19) continue
      r(x, y, Math.floor(rng() * 5) + 2, 1, rng() < 0.6 ? '#37c1d6' : '#169fc6')
    }
    l(-22, -10, -4, -21, '#64deeb')
  } else {
    diamond(3, '#a1ffef')
    for (let i = 2; i >= -h; i--)
      diamond(
        i,
        '#416243',
        i === 2 ? '#296d74' : i < -h + 3 ? '#658b33' : '#eca356',
        i === 2 ? '#154f70' : i < -h + 3 ? '#337340' : '#955541',
      )
    diamond(-h, '#4b943e')
    diamond(
      -h,
      high ? '#a4b357' : c.terrain === 'wood' ? '#79b94b' : rng() < 0.55 ? '#a9d94d' : '#9bd74b',
      undefined,
      undefined,
      1,
    )
    l(-36, -1 - h, 0, -23 - h, '#d9eb77')
    for (let i = 0; i < 32; i++) {
      const x = Math.floor(rng() * 50) - 25,
        y = Math.floor(rng() * 30) - 15 - h
      if (Math.abs(x) * 0.6 + Math.abs(y + h) > 20) continue
      r(x, y, 2, 1, rng() > 0.5 ? '#7abc3e' : '#c4e961')
      if (i % 7 === 0) r(x, y - 1, 1, 1, ivory)
    }
  }
  ctx.translate(0, -h)
  const house = c.owner === null ? null : houses[g.players[c.owner].house]
  if (c.city) town(ctx, c, house?.color || '#f78138', house?.shadow || '#a5402a')
  else if (c.beacon) lighthouse(ctx, house?.color || '#8d8d98', house?.shadow || '#484763')
  else if (c.terrain === 'wood') {
    for (const [x, y, s] of [
      [-7, -8, 14],
      [4, -5, 17],
      [14, 0, 12],
      [-14, 3, 13],
      [7, 9, 14],
      [-6, 7, 12],
    ])
      pine(ctx, x, y, s)
  } else if (high) {
    peak(ctx, -8, 4, 21)
    peak(ctx, 7, 8, 25)
  }
  if (c.chest || c.resource) {
    ctx.translate(0, c.chest || c.terrain === 'grass' || water ? 2 : 11)
    goods(ctx, c)
  }
  return canvas
}
export function unitSprite(house: number, kind: Kind, sailing: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 46
  canvas.height = 48
  const ctx = canvas.getContext('2d')!
  ctx.translate(23, 32)
  const h = houses[house]
  if (sailing) ship(ctx, h.color, h.shadow, kind)
  else crew(ctx, h.color, h.shadow, kind)
  return canvas
}
