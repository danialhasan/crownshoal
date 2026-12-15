// Hand-lettered title. Integer outlines keep the facets crisp at any scale.
const letters: Record<string, string[]> = {
  C: [
    '01111111',
    '11111111',
    '11100111',
    '11100001',
    '11100000',
    '11100000',
    '11100000',
    '11100001',
    '11100111',
    '11111111',
    '01111110',
  ],
  R: [
    '111111110',
    '111111111',
    '011100111',
    '011100111',
    '011100111',
    '011111110',
    '011111100',
    '011101110',
    '011100111',
    '111100111',
    '111100111',
  ],
  W: [
    '11100000111',
    '11100000111',
    '11100000111',
    '11100000111',
    '11100100111',
    '11101110111',
    '11101110111',
    '11111111111',
    '11111111111',
    '01111011110',
    '01110001110',
  ],
  N: [
    '111000111',
    '111100111',
    '111100111',
    '111110111',
    '111110111',
    '111111111',
    '111011111',
    '111011111',
    '111001111',
    '111001111',
    '111000111',
  ],
  S: [
    '01111111',
    '11111111',
    '11100111',
    '11100000',
    '11110000',
    '01111110',
    '00001111',
    '00000111',
    '11100111',
    '11111111',
    '11111110',
  ],
  A: [
    '001111100',
    '011111110',
    '011101110',
    '111000111',
    '111000111',
    '111000111',
    '111111111',
    '111111111',
    '111000111',
    '111000111',
    '111000111',
  ],
  H: [
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11111111',
    '11111111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
  ],
  O: [
    '01111110',
    '11111111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11100111',
    '11111111',
    '01111110',
  ],
  L: [
    '11111000',
    '11111000',
    '01110000',
    '01110000',
    '01110000',
    '01110000',
    '01110001',
    '01110001',
    '01110011',
    '11111111',
    '11111111',
  ],
}
export function wordmark() {
  let x = 0
  const paths = [...'CROWNSHOAL']
    .map((l, j) => {
      const rows = letters[l],
        sx = x,
        cap = j === 0 || j === 9 ? 1.13 : 1
      x += rows[0].length + 1
      const d = rows
        .map((row, y) =>
          Array.from(
            row.matchAll(/1+/g),
            (m) => 'M' + (sx + m.index!) + ' ' + y + 'h' + m[0].length + 'v1h-' + m[0].length + 'Z',
          ).join(''),
        )
        .join('')
      return '<path transform="translate(0 ' + -5.5 * (cap - 1) + ') scale(1 ' + cap + ')" d="' + d + '"/>'
    })
    .join('')
  return `<svg class="logo" role="img" aria-label="Crownshoal" viewBox="-3 -11 ${x + 5} 30" shape-rendering="crispEdges">
  <defs>
  <linearGradient id="ivory" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".48" stop-color="#fff9dc"/><stop offset=".49" stop-color="#ffe8a2"/><stop offset=".88" stop-color="#ffda73"/><stop offset=".89" stop-color="#efa547"/></linearGradient>
  <g id="type">${paths}</g>
  <g id="wing"><path d="M-7 0h-8v-1h-4v-1h8v1h4ZM-9 2h-5v-1h5Z"/><path d="M-22 -3h1v1h1v1h-1v1h-1v-1h-1v-1h1Z"/></g>
  </defs>
  <g transform="translate(${(x - 1) / 2} -5.7)">
    <g fill="#fff1a3" stroke="#0a3566" stroke-width=".72" paint-order="stroke"><use href="#wing"/><use href="#wing" transform="scale(-1 1)"/></g>
    <path fill="#102851" stroke="#102851" stroke-width="1.3" d="M-5 3V1H-6V-3H-5L-2 0 0-4 2 0 5-3H6V1H5V3Z"/>
    <path fill="#ffb52f" d="M-5 3V1H-6V-3H-5L-2 0 0-4 2 0 5-3H6V1H5V3Z"/>
    <path fill="#ffe56c" d="M-5 1V-2L-2 0 0-4 2 0 5-2V1ZM-5 2H5V2.55H-5Z"/>
    <path fill="#fff7c9" d="M-6-3h1v1h-1ZM5-3h1v1H5ZM-.5-4h1v1h-1Z"/>
    <path fill="#e3423f" d="M0-1 1 .3 0 1.6-1 .3Z"/>
  </g>
  <use href="#type" transform="translate(0 1.5)" stroke="#061d42" stroke-width="1.8" fill="#061d42"/>
  <use href="#type" stroke="#061d42" stroke-width="1.6" fill="#061d42"/>
  <use href="#type" transform="translate(0 .8)" fill="#bb6235"/>
  <use href="#type" fill="url(#ivory)"/>
  <g transform="translate(${(x - 1) / 2} 16.1)" fill="#ffd961" stroke="#102653" stroke-width=".6" paint-order="stroke">
    <path d="M-2.5-.3H-23L-17 .45H-2.5ZM2.5-.3H23L17 .45H2.5ZM0-1.7 1.7 0 0 1.7-1.7 0Z"/>
    <path fill="#fff5bf" d="M0-1 1 0H-1Z" stroke="none"/>
  </g></svg>`
}
const colors: Record<string, string> = {
  k: '#081e41',
  K: '#05152f',
  d: '#365082',
  b: '#4ca6ed',
  B: '#195da7',
  t: '#6ff8ed',
  y: '#ffd152',
  o: '#e58928',
  w: '#fffce2',
  s: '#c9def0',
  r: '#ed4f3f',
  R: '#a52d3b',
  a: '#be6a3e',
  A: '#7a3e36',
  g: '#63cd65',
  G: '#248370',
  p: '#b792ff',
  x: '#718dae',
  l: '#fff1a2',
}
const sprites: Record<string, string[]> = {
  castle: [
    '       kkkkkk',
    '       krrrrk',
    '       krrkk',
    '       kkrkk',
    '      kyk',
    '  k k kwk k k',
    ' kwkwkwwwkwkwk',
    ' kwwwkwkwkwwwk',
    ' kssskwkwksssk',
    '  kwkwwwwwkwk',
    '  kwkwkkkwkwk',
    '  kwskkaakssk',
    '  ksxkaAakxxk',
    ' kwwskAAAskssk',
    ' kkkkkkkkkkkkk',
  ],
  ship: [
    '       kkkkkk',
    '       krrrk',
    '       krkk',
    '      kkk',
    '     kwkkk',
    '    kwwkkwk',
    '   kwwwkkwwk',
    '   kwwwkkwwk',
    '  kwwwwkkwwwk',
    ' kssssskkssssk',
    ' kkkkkkykkkkkkk',
    '  kyaaaaaaayyk',
    '   koAAooAAok',
    '    kkkkkkkk',
    '  ttbbttbbttbb',
  ],
  helm: [
    '      kkkkkk',
    '    kkrrrrrrk',
    '   krrrkkkrrrk',
    '   krkk   krrk',
    '  kkkkkk   krk',
    ' kwwsssxk   kk',
    'kwwsssssSk',
    'kwssxxxddk',
    'ksskkkkkkk',
    'kwsskskssk',
    'kwsskskssk',
    'kwsskskssk',
    ' kssksksk',
    '  kxkxkk',
    '   kkk',
  ],
  book: [
    ' kkkkk   kkkkk',
    'kwlllwkkkwlllwk',
    'kwssslwkwlssswk',
    'kwllslwkwlsllwk',
    'kwssslwkwlssswk',
    'kwllslwkwlsllwk',
    'kwssslwkwlssswk',
    'kwllslwkwlsllwk',
    'kwllslwkwlsllwk',
    'kaaaaasksaAaAak',
    'kkkkkkayakkkkkk',
    '      kkk',
  ],
  coin: [
    '   kkkkkk',
    '  kyyyyyyk',
    ' kywlllyyok',
    'kywyyyyyyook',
    'klyyyoyyyyok',
    'klyyolltyyok',
    'klyyoollyyok',
    'kyyyooyyyyok',
    'koyyyyyyyyok',
    ' koyyyyyyok',
    '  kooooook',
    '   kkkkkk',
  ],
  beacon: [
    '     y',
    '  y  w  y',
    '   ylly',
    '  kkkkkk',
    '  kwyywk',
    '  klyylk',
    ' kkkkkkkk',
    '  krrRk',
    '  kwwsk',
    '  kwssk',
    ' krrrRRk',
    ' krrrRRk',
    ' kwwssxk',
    ' kwwkxxk',
    'ksskkxxdk',
    'kkkkkkkkk',
  ],
  spark: [
    '     w',
    '     w',
    '    wlw',
    '    wlw',
    '   wlylw',
    'wwwlyyylwww',
    '   wlylw',
    '    wlw',
    '    wlw',
    '     w',
    '     w',
  ],
  star: [
    '      k',
    '     kyk',
    '     kyk',
    '    klyyk',
    'kkkkwlyyykkkk',
    ' kylyyyyyyyk',
    '  kyyyyyyok',
    '   kyyyyok',
    '   kyyyyok',
    '  kyyyoyyok',
    '  kyykkkyok',
    '  kk     kk',
  ],
  heart: [
    '  kkk   kkk',
    ' krrrk krrrk',
    'krwwrrkrrrrrk',
    'krwrrrrrrrrrk',
    'krrrrrrrrrrRk',
    'krrrrrrrrrRRk',
    ' krrrrrrrRRk',
    '  krrrrrRRk',
    '   krrrRRk',
    '    krRRk',
    '     kRk',
    '      k',
  ],
  chest: [
    '  kkkkkkkkk',
    ' kayaayaayak',
    'kaayAaaaaayak',
    'kyyyyyyyyyyyk',
    'kAAAAkkkAAAAk',
    'kyyyykykyyyyk',
    'kaAaykkkyaAak',
    'kaAayAAAyaAak',
    'kyyyyyyyyyyyk',
    'kkkkkkkkkkkkk',
  ],
}
const paths: Record<string, string> = {
  next: 'M5 2h3v2h2v2h2v4h-2v2H8v2H5v-3h2V9h2V7H7V5H5Z',
  back: 'M11 2H8v2H6v2H4v4h2v2h2v2h3v-3H9V9H7V7h2V5h2Z',
  close: 'M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2Z',
  sound: 'M1 6h3V4h2V2h2v12H6v-2H4v-2H1ZM10 5h1v1h1v4h-1v1h-1ZM12 2h1v1h1v2h1v6h-1v2h-1v1h-1v-2h1V4h-1Z',
  mute: 'M1 6h3V4h2V2h2v12H6v-2H4v-2H1ZM10 5h2v2h1V5h2v2h-1v2h1v2h-2V9h-1v2h-2V9h1V7h-1Z',
  full: 'M1 1h6v2H3v4H1ZM9 1h6v6h-2V3H9ZM1 9h2v4h4v2H1ZM13 9h2v6H9v-2h4Z',
  exit: 'M5 1h2v6H1V5h4ZM9 1h2v4h4v2H9ZM1 9h6v6H5v-4H1ZM9 9h6v2h-4v4H9Z',
  plus: 'M7 2h2v5h5v2H9v5H7V9H2V7h5Z',
  minus: 'M2 7h12v2H2Z',
  check: 'M1 7h2v2h2v2h2V9h2V7h2V5h2V3h2v4h-2v2h-2v2H9v2H7v2H5v-2H3v-2H1Z',
  help: 'M4 1h8v2h2v5h-2v2H9v1H6V8h4V7h1V4H5v2H2V3h2ZM6 13h3v3H6Z',
  copy: 'M1 1h10v2H3v8H1ZM5 5h10v10H5ZM7 7v6h6V7Z',
  menu: 'M1 2h14v2H1ZM1 7h14v2H1ZM1 12h14v2H1Z',
  center: 'M7 0h2v2h4v1h1v4h2v2h-2v4h-1v1H9v2H7v-2H3v-1H2V9H0V7h2V3h1V2h4ZM4 4v8h8V4ZM6 6h4v4H6Z',
  group: 'M1 2h5v5H1ZM10 2h5v5h-5ZM0 10h1V9h5v1h1v4H0ZM9 10h1V9h5v1h1v4H9Z',
  sun: 'M6 0h4v3H6ZM6 13h4v3H6ZM0 6h3v4H0ZM13 6h3v4h-3ZM4 5h1V4h6v1h1v6h-1v1H5v-1H4ZM1 1h2v2H1ZM13 1h2v2h-2ZM13 13h2v2h-2ZM1 13h2v2H1Z',
  tree: 'M7 0h2v2h2v2h2v2h-2v1h2v2h2v2h-3v1H9v4H7v-4H4v-1H1V9h2V7h2V6H3V4h2V2h2Z',
  moon: 'M5 1h6v1H8v2H6v5h2v2h5V9h2v3h-2v2h-2v1H5v-1H3v-2H1V5h2V3h2ZM12 2h1v2h2v1h-2v2h-1V5h-2V4h2Z',
  wave: 'M0 6h3V4h2V2h5v2h2v2h-2v2H8V6H6v3h4v1h3V8h3v4h-2v2H9v-2H6v2H1v-2H0Z',
  groupBox: 'M0 1h5v2H2v3H0ZM11 1h5v5h-2V3h-3ZM0 10h2v3h3v2H0ZM14 10h2v5h-5v-2h3ZM5 5h2v3H5ZM9 5h2v3H9ZM4 9h3v2H4ZM9 9h3v2H9Z',
  flag: 'M2 1h2v1h5v1h5v7H9V9H4v6H2Z',
  play: 'M3 1h2v1h2v2h2v1h2v1h2v1h2v2h-2v1h-2v1H9v1H7v2H5v1H3Z',
}
const icons = new Map<string, string>()
export function icon(kind: string) {
  const cached = icons.get(kind)
  if (cached) return cached
  const img = sprites[kind]
  let svg: string
  if (!img)
    svg = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" fill-rule="evenodd" d="${paths[kind] || ''}"/></svg>`
  else {
    const w = Math.max(...img.map((r) => r.length))
    const paths = new Map<string, string>()
    for (const [y, line] of img.entries()) {
      for (let x = 0; x < line.length;) {
        const ch = line[x]
        let end = x + 1
        while (end < line.length && line[end] === ch) end++
        if (ch !== ' ') {
          const fill = colors[ch] || colors.s
          paths.set(fill, (paths.get(fill) ?? '') + `M${x} ${y}h${end - x}v1H${x}Z`)
        }
        x = end
      }
    }
    svg = `<svg class="icon pixel" viewBox="0 0 ${w} ${img.length}" aria-hidden="true" shape-rendering="crispEdges">${[...paths].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('')}</svg>`
  }
  icons.set(kind, svg)
  return svg
}
