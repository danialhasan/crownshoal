import type { Work } from './rules.ts'

type C = CanvasRenderingContext2D
const ink = '#122846', cream = '#ffefbf', gold = '#ffca41', wood = '#9b603e'

// All edges are stepped on the same one-pixel grid as the original island art.
function brush(ctx: C) {
  const r = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const l = (x: number, y: number, u: number, v: number, color: string, size = 1) => {
    const steps = Math.max(Math.abs(u - x), Math.abs(v - y), 1)
    for (let i = 0; i <= steps; i++) r(Math.round(x + (u - x) * i / steps), Math.round(y + (v - y) * i / steps), size, size, color)
  }
  const p = (points: number[][], color: string) => {
    const ys = points.map(pt => pt[1])
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const hits: number[] = []
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length]
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) hits.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
      }
      hits.sort((a, b) => a - b)
      for (let i = 0; i + 1 < hits.length; i += 2) r(Math.ceil(hits[i]), y, Math.floor(hits[i + 1]) - Math.ceil(hits[i]) + 1, 1, color)
    }
  }
  return { r, l, p }
}

function pennant(ctx: C, x: number, y: number, color: string, shadow: string) {
  const { r, p } = brush(ctx)
  r(x, y, 2, 14, ink)
  r(x, y, 1, 13, cream)
  r(x - 1, y - 1, 3, 2, gold)
  p([[x + 1, y], [x + 11, y + 1], [x + 8, y + 4], [x + 11, y + 7], [x + 1, y + 6]], ink)
  p([[x + 2, y + 1], [x + 9, y + 2], [x + 6, y + 4], [x + 9, y + 5], [x + 2, y + 5]], color)
  r(x + 2, y + 5, 6, 1, shadow)
  r(x + 2, y + 1, 4, 1, cream)
}

export function paintWork(ctx: C, kind: Work, color: string, shadow: string): void {
  const { r, l, p } = brush(ctx)
  p([[-22, 3], [-2, -6], [23, 4], [2, 13]], '#234b4c66')
  if (kind === 'mill') {
    p([[-13, 5], [-9, -19], [4, -24], [11, 6], [0, 11]], ink)
    p([[-11, 4], [-7, -18], [0, -20], [0, 9]], cream)
    p([[1, -20], [3, -21], [9, 5], [1, 9]], '#c29170')
    for (let y = -13; y < 5; y += 6) l(-8, y, -1, y + 2, '#dfbc89')
    p([[-12, -19], [-3, -30], [8, -23], [8, -19], [0, -16]], ink)
    p([[-10, -20], [-3, -28], [0, -18]], color)
    p([[-2, -28], [6, -23], [6, -20], [1, -18]], shadow)
    r(-5, 1, 5, 7, ink)
    r(-4, 2, 3, 5, wood)
    // Cream lattice sails around a dark bronze axle.
    for (const [dx, dy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
      l(-2 + dx * 2, -15 + dy * 2, -2 + dx * 15, -15 + dy * 15, ink, 3)
      l(-2 + dx * 3, -15 + dy * 3, -2 + dx * 14, -15 + dy * 14, '#c18d55', 2)
      for (let i = 5; i <= 13; i += 2) {
        l(-2 + dx * i, -15 + dy * i, -2 + dx * i - dy * 4, -15 + dy * i + dx * 4, cream, 2)
      }
    }
    r(-5, -18, 6, 6, ink); r(-4, -17, 4, 4, gold); r(-3, -16, 2, 2, '#976045')
    r(10, 3, 7, 5, wood); r(11, 2, 5, 5, '#f7cf71'); r(13, 2, 1, 5, '#ba8845')
  } else if (kind === 'harbor') {
    // A proper timber pier, an enamel anchor sign and one tall two-sail cutter.
    p([[-25,0],[-4,-11],[26,0],[4,13]], '#176b98')
    l(-24,1,-4,10,'#71dfec'); l(8,10,24,3,'#c4fff3')
    p([[-24,-3],[-10,-10],[7,-3],[-8,5]],ink)
    p([[-23,-3],[-10,-9],[5,-3],[-8,3]],'#d79554')
    for(let i=0;i<5;i++) {
      l(-22+i*3,-3-i,-8+i*3,3-i,wood)
      l(-21+i*3,-3-i,-7+i*3,3-i,'#fadd96')
    }
    for(const [x,y] of [[-23,-5],[-9,2],[0,-4]]) {
      r(x,y,4,8,ink); r(x+1,y+1,2,5,wood); r(x+1,y,2,2,cream)
    }
    r(-16,-22,4,20,ink); r(-15,-23,2,20,'#dba257')
    r(-23,-24,19,17,ink); r(-22,-25,17,19,ink)
    r(-22,-23,17,15,'#1262a9'); r(-21,-24,15,17,'#197ec2')
    r(-21,-24,15,1,'#8ae4ff'); r(-21,-8,15,1,'#074684')
    r(-16,-22,5,5,cream); r(-15,-21,3,2,'#176397')
    r(-14,-18,2,9,cream); r(-18,-17,10,2,cream)
    l(-19,-13,-14,-10,cream,2); l(-13,-10,-9,-13,cream,2)
    r(-20,-14,3,3,cream); r(-10,-14,3,3,cream)
    // Dark blue keel with a bright gunwale cuts through the surf.
    p([[-5,0],[26,0],[20,9],[5,10]],ink)
    p([[-2,2],[23,2],[19,7],[5,7]],'#b86334')
    l(1,3,21,3,'#ffdf70',2); l(6,7,18,7,'#793f32')
    r(9,-30,3,33,ink); r(10,-29,1,30,wood)
    p([[10,-31],[23,-28],[10,-24]],ink)
    p([[11,-30],[20,-28],[11,-26]],color)
    p([[9,-26],[9,1],[-4,1],[-3,-7],[0,-14]],ink)
    p([[8,-22],[8,-1],[-2,-1],[0,-10]],'#fff8d5')
    p([[8,-18],[8,-1],[5,-1]],'#b5d0d5')
    p([[11,-24],[20,-14],[25,0],[11,0]],ink)
    p([[12,-20],[19,-12],[23,-2],[12,-2]],'#eef5ef')
    p([[12,-17],[15,-13],[16,-2],[12,-2]],'#9dbdce')
    l(13,-6,20,-6,color,2); r(13,-4,8,1,shadow)
    r(-2,7,5,1,'#afefff'); r(0,9,6,1,'#4bc5e6'); r(14,10,5,1,cream)
  } else if (kind === 'library') {
    // A tall octagonal observatory with an indigo dome and two scroll finials.
    p([[-14, -13], [-6, -19], [8, -19], [16, -12], [16, 3], [7, 9], [-7, 9], [-14, 3]], ink)
    p([[-13, -12], [-6, -16], [-6, 7], [-13, 2]], '#dcc8a4')
    r(-5, -16, 12, 24, cream)
    p([[8, -16], [15, -12], [15, 2], [8, 7]], '#b5958b')
    r(-4, -13, 10, 3, color); r(8, -12, 6, 3, shadow)
    // The stepped dome stays violet across houses; faction color is its frieze.
    for (let i = 0; i < 12; i++) {
      const w = [2, 4, 6, 8, 10, 12, 13, 14, 15, 16, 16, 16][i]
      r(-w, -31 + i, w * 2 + 1, 1, ink)
      r(-w + 1, -31 + i, w, 1, i < 7 ? '#afa4df' : '#8279ba')
      r(1, -31 + i, w - 1, 1, '#514f88')
      if (i > 2 && i < 10) r(-Math.floor(w / 2), -31 + i, 1, 1, '#d3b9e6')
    }
    r(-17, -20, 35, 3, ink); r(-16, -20, 33, 1, gold); r(-14, -18, 29, 1, '#bb8753')
    r(0, -34, 2, 4, gold); r(-1, -35, 4, 2, cream)
    // Tall arched windows flank an open illuminated book over the entrance.
    for (const x of [-11, 10]) {
      r(x, -6, 3, 7, ink); r(x + 1, -7, 1, 1, ink)
      r(x + 1, -5, 1, 5, '#83d8e0')
    }
    r(-2, 0, 5, 8, ink); r(-1, 1, 3, 6, wood)
    // One open illuminated volume spans the entrance. The pages fan away
    // from a deep spine. A vermilion ribbon breaks the silhouette below.
    p([[-15,-15],[-11,-15],[-10,-18],[-5,-18],[0,-15],[5,-18],[11,-18],[12,-15],[15,-15],[15,0],[6,0],[0,3],[-6,0],[-15,0]], ink)
    p([[-14,-13],[0,-10],[14,-13],[14,-2],[5,-2],[0,1],[-5,-2],[-14,-2]], '#b56036')
    p([[-13,-14],[-9,-14],[-6,-16],[-1,-13],[-1,-1],[-6,-3],[-13,-3]], '#e6b964')
    p([[1,-13],[6,-16],[10,-14],[13,-14],[13,-3],[5,-3],[1,-1]], gold)
    p([[-12,-15],[-10,-16],[-6,-16],[-2,-14],[-1,-13],[-1,-3],[-6,-5],[-12,-4]], '#fffbe9')
    p([[1,-13],[5,-16],[10,-16],[12,-15],[12,-4],[6,-5],[1,-3]], cream)
    r(0,-14,1,15,ink)
    for (const y of [-13,-10,-7]) {
      r(-10,y,y === -7 ? 5 : 7,1,'#866553')
      r(4,y,y === -7 ? 4 : 7,1,'#91684d')
    }
    r(4,-5,5,8,ink); r(5,-5,3,8,'#dc3541'); r(5,-5,1,8,'#ff7661')
    r(6,2,1,2,ink); r(4,3,2,1,ink); r(7,3,2,1,ink)
    for (const [x, y] of [[-20, 3], [20, 3]]) {
      r(x - 2, y - 17, 5, 18, ink); r(x - 1, y - 16, 3, 16, '#e9d9b2')
      r(x - 3, y - 18, 7, 3, ink); r(x - 2, y - 18, 5, 2, '#b4a7db')
      r(x - 1, y - 13, 1, 8, '#a88c7c'); r(x - 2, y, 5, 2, '#b5958b')
    }
  } else if (kind === 'barracks') {
    // A long low timber range and an open drill yard, with brick-red roof tiles.
    p([[-23, 0], [3, -9], [24, 1], [0, 13]], ink)
    p([[-21, 0], [3, -7], [22, 1], [0, 11]], '#c6a06b')
    p([[-20, -15], [5, -22], [21, -15], [21, -3], [-4, 6], [-20, -2]], ink)
    p([[-19, -14], [4, -20], [4, -2], [-4, 4], [-19, -3]], '#c78c58')
    p([[5, -20], [20, -14], [20, -4], [5, 1]], '#84543d')
    for (const y of [-11, -7, -3]) l(-18, y, 3, y - 6, '#8d573c')
    p([[-23, -15], [-5, -24], [24, -17], [5, -8]], ink)
    p([[-21, -15], [-5, -22], [5, -10]], '#e3a173')
    p([[-4, -22], [22, -17], [6, -10]], '#ae5b4e')
    l(-19, -14, 4, -8, '#efbd86'); l(6, -9, 22, -16, '#6b4140')
    for (const x of [-14, -6]) { r(x, -9, 4, 7, ink); r(x + 1, -8, 2, 5, '#56464b') }
    r(9, -11, 6, 9, ink); r(10, -10, 4, 7, '#513b3c')
    // Low crenellated training wall crosses the foreground, with a clear entry.
    for (const [x, y] of [[-20, 2], [-15, 4], [-10, 6], [9, 6], [14, 4], [19, 2]]) {
      r(x, y - 5, 4, 8, ink); r(x + 1, y - 4, 2, 6, '#d4b187')
      r(x, y - 5, 4, 2, '#f2d2a0')
    }
    l(-19, 2, -7, 7, wood, 2); l(10, 7, 21, 2, wood, 2)
    pennant(ctx, -20, -31, color, shadow)
    pennant(ctx, 16, -28, color, shadow)
    // Large heraldic shield distinguishes the yard even when its roof is tiny.
    p([[-8, -14], [8, -14], [8, -4], [5, 0], [0, 4], [-5, 0], [-8, -4]], ink)
    p([[-7, -13], [7, -13], [7, -4], [4, 0], [0, 2], [-4, 0], [-7, -4]], gold)
    p([[-5, -11], [5, -11], [5, -4], [0, 0], [-5, -4]], '#b24f3e')
    p([[-4, -10], [0, -10], [0, -2], [-4, -5]], '#eb8460')
    r(-1, -9, 2, 7, cream)
  } else if (kind === 'infirmary') {
    // A low mint-and-ivory field pavilion, wide enough to remain unlike a tower.
    p([[-24, 3], [-4, -5], [24, 4], [4, 13]], ink)
    p([[-22, 3], [-4, -3], [22, 4], [4, 11]], '#d3b590')
    for (const [x, y] of [[-20, -5], [-3, 2], [20, -5]]) {
      r(x, y, 2, 12, ink); r(x, y, 1, 11, cream)
    }
    p([[-23, -6], [-8, -20], [10, -20], [24, -5], [4, 3]], ink)
    p([[-21, -6], [-8, -18], [0, -17], [3, 1]], cream)
    p([[1, -17], [9, -18], [22, -5], [5, 1]], '#78c5a2')
    l(-21, -5, 3, 3, '#e8cda1', 2); l(5, 2, 22, -5, '#377a71', 2)
    p([[-18, -4], [-5, 0], [-5, 8], [-18, 3]], '#e3dfba')
    p([[7, 2], [18, -2], [18, 5], [7, 9]], '#acd3b3')
    r(-4, 2, 10, 7, '#284d50'); r(-2, 3, 6, 5, '#446c64')
    // A white medical plus on coral backing remains legible at board scale.
    r(-9, -24, 19, 18, ink); r(-8, -23, 17, 16, '#c95753')
    r(-7, -22, 15, 14, '#e87b6b')
    r(-2, -21, 5, 12, '#fff9e5'); r(-6, -17, 13, 4, '#fff9e5')
    pennant(ctx, 14, -26, color, shadow)
    r(-23, 3, 8, 5, wood); r(-22, 2, 6, 3, '#dbaa74')
    for (const [x, y] of [[-21, 0], [-18, -2], [-16, 1]]) { r(x, y, 2, 4, '#356c59'); r(x - 1, y - 1, 3, 2, '#92d88c') }
  } else if (kind === 'fob') {
    // Canvas shelter, signal mast and layered sandbags keep the base distinct.
    p([[-18, 3], [-7, -21], [5, -24], [21, 2], [5, 10]], ink)
    p([[-16, 2], [-7, -19], [4, 7]], '#efd8a1')
    p([[-6, -20], [4, -22], [19, 2], [5, 8]], color)
    p([[5, -19], [17, 2], [7, 6]], shadow)
    p([[-11, 2], [-7, -11], [0, 5]], ink)
    l(-7, -19, 5, 7, cream)
    l(-7, -20, -21, 5, '#e6bd84'); r(-22, 4, 2, 4, wood)
    l(5, -23, 24, 3, '#e6bd84'); r(23, 2, 2, 4, wood)
    pennant(ctx, -18, -32, color, shadow)
    r(-17, -23, 6, 4, cream); r(-14, -23, 3, 4, gold)
    for (const [x, y] of [[-17, 5], [-10, 8], [8, 8], [15, 5], [-13, 3], [12, 3]]) {
      r(x - 1, y, 9, 4, ink); r(x, y - 1, 7, 4, '#b99062'); r(x + 1, y - 1, 5, 1, '#f0cf90'); r(x + 5, y, 1, 2, wood)
    }
  }
}

/** Back and front passes enclose the existing city without replacing its art. */
export function paintPalisade(ctx: C, front: boolean, color: string, shadow: string): void {
  const { r, l, p } = brush(ctx)
  const segments = front
    ? [[-26, 4, -6, 14], [6, 14, 26, 4]]
    : [[-26, 2, 0, -11], [0, -11, 26, 2]]
  for (const [x, y, u, v] of segments) {
    l(x, y - 5, u, v - 5, ink, 3)
    l(x, y - 4, u, v - 4, wood, 2)
    const count = Math.floor((u - x) / 4)
    for (let i = 0; i <= count; i++) {
      const px = Math.round(x + (u - x) * i / count), py = Math.round(y + (v - y) * i / count)
      r(px - 1, py - 8, 4, 10, ink)
      r(px, py - 9, 2, 10, '#c79458')
      r(px, py - 8, 1, 8, '#f0c77b')
      r(px + 1, py - 7, 1, 8, '#9c603b')
    }
  }
  if (front) {
    r(-7, 3, 3, 13, ink); r(5, 3, 3, 13, ink)
    r(-6, 4, 2, 11, '#e3b273'); r(5, 4, 2, 11, wood)
    r(-7, 2, 15, 4, ink); r(-6, 3, 13, 2, '#e3b273')
    p([[-3, 3], [4, 3], [4, 8], [0, 10], [-3, 8]], shadow)
    r(-2, 3, 5, 4, color); r(0, 4, 1, 3, gold)
  }
}

/** x,y is the pennant's top-left anchor. The mark occupies 10×13 pixels. */
export function commanderMark(ctx: C, x: number, y: number, color: string, shadow: string): void {
  const { r, p } = brush(ctx)
  r(x, y, 2, 13, ink); r(x + 1, y + 1, 1, 11, gold)
  p([[x + 2, y], [x + 9, y], [x + 9, y + 10], [x + 5, y + 8], [x + 2, y + 10]], ink)
  p([[x + 2, y + 1], [x + 8, y + 1], [x + 8, y + 8], [x + 5, y + 6], [x + 2, y + 8]], gold)
  r(x + 3, y + 2, 4, 4, color); r(x + 5, y + 2, 2, 4, shadow)
  r(x + 4, y + 3, 2, 2, cream)
}

export function workIcon(kind: Work | 'wall' | 'command', color = '#53b8d6', shadow = '#28617f'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 56; canvas.height = 48
  const ctx = canvas.getContext('2d')!
  ctx.translate(kind === 'wall' ? 27 : 28, kind === 'wall' ? 32 : kind === 'library' ? 36 : 34)
  if (kind === 'wall') {
    paintPalisade(ctx, false, color, shadow)
    paintPalisade(ctx, true, color, shadow)
  } else if (kind === 'command') {
    ctx.scale(2, 2)
    commanderMark(ctx, -5, -12, color, shadow)
  } else paintWork(ctx, kind, color, shadow)
  return canvas
}

/** A native-pixel, 15×15 badge centered on x,y; callers control zoom compensation. */
export function workMark(ctx: C, x: number, y: number, kind: Work): void {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  const { r, l, p } = brush(ctx)
  const back: Record<Work, string> = {
    mill: '#e6b45b', harbor: '#48a7c8', library: '#8980bd',
    barracks: '#be7150', infirmary: '#e87b6b', fob: '#729e6e',
  }
  r(-6, -7, 13, 15, ink); r(-7, -6, 15, 13, ink)
  r(-5, -6, 11, 13, back[kind]); r(-6, -5, 13, 11, back[kind])
  if (kind === 'infirmary') {
    r(-1, -5, 3, 11, '#fff9e5'); r(-5, -1, 11, 3, '#fff9e5')
  } else if (kind === 'library') {
    p([[-5, -4], [-1, -5], [0, -3], [2, -5], [6, -4], [6, 4], [1, 6], [0, 4], [-5, 4]], ink)
    p([[-4, -3], [-1, -4], [-1, 4], [-4, 3]], '#fff9e5')
    p([[1, -3], [3, -4], [5, -3], [5, 3], [1, 4]], '#fff9e5')
    r(-3, -1, 2, 1, '#927258'); r(2, -1, 2, 1, '#927258')
    r(2, 2, 2, 4, '#ec4652')
  } else if (kind === 'barracks') {
    p([[-5, -5], [6, -5], [6, 1], [3, 5], [0, 7], [-3, 5], [-5, 1]], ink)
    p([[-4, -4], [5, -4], [5, 1], [0, 5], [-4, 1]], gold)
    p([[-2, -2], [3, -2], [3, 1], [0, 3], [-2, 1]], '#963f3f')
    r(0, -2, 1, 4, cream)
  } else if (kind === 'harbor') {
    r(-1, -5, 3, 3, ink); r(0, -4, 1, 9, cream)
    r(-3, -2, 7, 2, cream)
    l(-5, 1, -4, 4, cream, 2); l(4, 4, 5, 1, cream, 2)
    l(-4, 4, 0, 5, cream); l(0, 5, 5, 3, cream)
  } else if (kind === 'mill') {
    l(-4, -4, 4, 4, ink, 3); l(-4, 4, 4, -4, ink, 3)
    l(-4, -4, 4, 4, cream, 2); l(-4, 4, 4, -4, cream, 2)
    r(-1, -1, 3, 3, '#895037'); r(0, 0, 1, 1, gold)
  } else {
    p([[-6, 5], [0, -5], [6, 5]], ink)
    p([[-4, 4], [0, -3], [4, 4]], cream)
    p([[-1, 4], [0, 0], [2, 4]], ink)
    r(2, -5, 1, 6, ink); r(3, -5, 3, 3, gold)
  }
  ctx.restore()
}

// Each symbol has one palette and silhouette. Reuse the six tiny bitmaps while panning.
const stamps = new Map<Work, HTMLCanvasElement>()
export function workBadge(kind: Work) {
  let glyph = stamps.get(kind)
  if (!glyph) {
    glyph = document.createElement('canvas')
    glyph.width = glyph.height = 15
    workMark(glyph.getContext('2d')!, 7, 7, kind)
    stamps.set(kind, glyph)
  }
  return glyph
}
export const badgePixels = (zoom: number) => Math.min(15, Math.max(9, Math.round(zoom * 40)))

