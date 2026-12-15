import { houses, type Game } from './rules.ts'
export const mapOptions = {
  layers: { auto: 'Auto on zoom', political: 'Territories', borders: 'Borders', terrain: 'Terrain' },
  colors: { natural: 'House colors', bright: 'High contrast', safe: 'Blue & amber' },
  badges: { auto: 'Auto', all: 'All pieces', cities: 'Cities only', off: 'Off' },
  names: { auto: 'Auto', number: 'Numbers', name: 'Names', off: 'Off' },
  fade: { yes: 'Dim other houses', no: 'Keep full color' },
}
export type Style = { [K in keyof typeof mapOptions]: keyof (typeof mapOptions)[K] }
export const style: Style = { layers: 'auto', colors: 'natural', badges: 'auto', names: 'auto', fade: 'yes' }
export function readStyle(pref?: Storage) {
  try {
    const s = JSON.parse(pref?.getItem('crown-map') || 'null')
    for (const k of Object.keys(mapOptions) as (keyof Style)[])
      if (s && Object.hasOwn(mapOptions[k], s[k])) Object.assign(style, { [k]: s[k] })
  } catch {
    /* Unsupported or damaged preferences keep the default view. */
  }
}
const contrast = [
  '#ff554a',
  '#65deff',
  '#ffff62',
  '#d488ff',
  '#43e899',
  '#ff9a31',
  '#6695ff',
  '#ff86be',
  '#c8ff7d',
  '#faf3e2',
  '#fb7857',
  '#38e4d1',
]
const cool = ['#64d9ff', '#ffba31', '#3d89ff', '#ffe485', '#a6f8f3', '#eb7c17', '#bbadff', '#dcb23f']
// These palettes are fixed. Convert each shade once instead of allocating and
// formatting the same RGB shadow for every owned tile and animation frame.
const paletteTints = (palette: string[]) => palette.map((color) => {
  const n = parseInt(color.slice(1), 16)
  const shadow = '#' + [n >> 16, (n >> 8) & 255, n & 255]
    .map((c) => Math.round(c * 0.48).toString(16).padStart(2, '0')).join('')
  return Object.freeze({ color, shadow })
})
const contrastTints = paletteTints(contrast), coolTints = paletteTints(cool)
const neutralTint = Object.freeze({ color: '#d1c5ac', shadow: '#684768' })
export const numberOf = (id: number) => String(id + 1).padStart(2, '0')
export function colorFor(g: Game, id: number) {
  const p = g.players[id]
  if (!p) return neutralTint
  // Natural colors belong to the current projected game and may change.
  if (style.colors === 'natural') return p.tint ?? houses[p.house]
  const palette = style.colors === 'bright' ? contrastTints : coolTints
  return palette[(id + 5 * Math.floor(id / palette.length)) % palette.length]
}
export function overview(zoom: number) {
  return style.layers === 'political'
    ? 1
    : style.layers === 'auto'
      ? Math.min(1, Math.max(0, (0.76 - zoom) / 0.24))
      : 0
}
export const numbers = (g: Game) =>
  style.badges === 'all' || (style.badges === 'auto' && (g.players.length > 4 || (!g.settings.sandbox && !!g.players[0]?.tint) || style.colors !== 'natural'))
export const showCityNumber = (g: Game) => numbers(g) || style.badges === 'cities'
