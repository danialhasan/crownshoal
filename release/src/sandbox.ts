import { startingArmies } from './unitRoles.ts'
import { eraInfo } from './guide.ts'
import { lineupValue, rivalPicker } from './rivalPicker.ts'
import { houses, defaults, type Game, type Settings } from './rules.ts'
import {
  initialWorld,
  normalizeWorld,
  eventInfo,
  eventKeys,
  rateKeys,
  type Rates,
  type World,
} from './world.ts'
import { hazards, isHazard } from './disasters.ts'
import { sceneOptions, scenePreference } from './sky.ts'
import { icon } from './art.ts'
import type { View, Order } from './protocol.ts'
import './sandbox.css'
import { atlasRadius, atlasNotes, atlasSettings, landscapes, defaultAtlas, type Landform } from './atlas.ts'
import { previewMap } from './chart.ts'

type Launch = Extract<Order, { op: 'create' }>
export type SandboxConfig = Settings & { sandbox: World }
export function sandboxDefaults(): SandboxConfig {
  return {
    ...defaults,
    strongholds: true, roster:true,
    atlas: defaultAtlas,
    era: 'works',
    mode: 'conquest',
    raids: 'on',
    sandbox: { ...initialWorld },
  }
}
const field = (k: string, label: string, options: Record<string, string>, val: string | number) =>
  `<label class="field">${label}<select name="${k}" id="lab-${k}">${Object.entries(options)
    .map(([a, b]) => `<option value="${a}" ${String(val) === a ? 'selected' : ''}>${b}</option>`)
    .join('')}</select></label>`
function eventControls(w: World, editing = false) {
  const slider = (k: keyof World, label: string, min: number, max: number, suffix: string) =>
    `<label class="lab-range"><span>${label}</span><input name="${k}" id="lab-${k}" type="range" min="${min}" max="${max}" value="${w[k]}"><output data-for="${k}">${w[k]}${suffix}</output></label>`
  return ` <section id="lab-events" ${editing ? '' : 'hidden'}>
 <div class="lab-presets">${['Off', 'Breezy', 'Wild', 'Mayhem'].map((v, i) => `<button type="button" data-preset="${i}">${v}</button>`).join('')}</div>
 <small>Each event rolls separately at the start of a round.</small>
 <div class="lab-event-type"><button type="button" data-group="world" aria-pressed="true">World events</button><button type="button" data-group="disasters" aria-pressed="false">Natural disasters</button></div>
 <div id="lab-world-rates" class="lab-rates">${eventKeys
   .filter((k) => !isHazard(k))
   .map((k) => slider(k, eventInfo[k][0], 0, 100, '%'))
   .join('')}
 ${slider('raidEvery', 'Raid interval', 0, 12, '')}</div>
 <div id="lab-hazard-rates" class="lab-rates" hidden>${hazards.map((k) => slider(k, eventInfo[k][0], 0, 100, '%')).join('')}
 ${field('scenes', 'Disaster cutscenes', sceneOptions, scenePreference())}</div>
 ${slider('intensity', 'Strength', 1, 5, '×')}
 <small id="lab-event-tip"></small></section>`
}
function bindRates(form: HTMLFormElement) {
  const el = (key: string) => form.querySelector<HTMLInputElement>('#lab-' + key)!
  const buttons = (key: string) => form.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
  const presets = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    [15, 5, 10, 15, 5, 4, 1, 1, 2, 1, 8],
    [45, 35, 20, 55, 25, 12, 3, 5, 7, 2, 4],
    [100, 100, 100, 100, 100, 100, 100, 100, 100, 5, 1],
  ]
  const keys = rateKeys
  const update = () => {
    buttons('preset').forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        String(keys.every((k, i) => Number(el(k).value) === presets[Number(b.dataset.preset)][i])),
      ),
    )
    for (const k of keys) {
      const v = el(k).value
      form.querySelector<HTMLOutputElement>('[data-for="' + k + '"]')!.value =
        k === 'raidEvery' ? (v === '0' ? 'Off' : v + 'r') : v + (k === 'intensity' ? '×' : '%')
    }
    const r = Number(el('raidEvery').value),
      a = Number(el('intensity').value)
    el('event-tip').textContent = !el('hazard-rates').hidden
      ? 'A stronger event affects more ground. Crews always keep at least 1 HP. Replay scenes from World events.'
      : (r === 0 ? 'Raids are off.' : r === 1 ? 'Raids every round.' : 'Raids every ' + r + ' rounds.') +
        ' Gold rush gives ' +
        4 * a +
        ' gold. A squall takes up to ' +
        3 * a +
        '.'
  }
  form.addEventListener('input', update)
  form.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    if (b.dataset.group) {
      buttons('group').forEach((k) => k.setAttribute('aria-pressed', String(k === b)))
      el('world-rates').hidden = b.dataset.group !== 'world'
      el('hazard-rates').hidden = b.dataset.group !== 'disasters'
    }
    if (b.dataset.preset) keys.forEach((k, i) => (el(k).value = String(presets[Number(b.dataset.preset)][i])))
    update()
  })
  update()
}
export function rateForm(w: World) {
  return `<form id="rate-editor" class="stack">
 <small>New odds start next round. Turning raids off dismisses pending raiders immediately. Your map, houses and progress stay in place. Replaying the original seed restores its starting rules.</small>
 ${eventControls(normalizeWorld(w), true)}
 <button class="btn gold" type="submit" id="save-rates">Apply to this world</button></form>`
}
export function bindRateForm(form: HTMLFormElement, save: (rates: Rates) => void) {
  bindRates(form)
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const values = new FormData(form)
    save(Object.fromEntries(rateKeys.map((k) => [k, Number(values.get(k))])) as Rates)
  })
}
export function sandboxForm(s: SandboxConfig, house: number, localSupply = false) {
  const w = s.sandbox
  const num = (k: keyof World, label: string, min: number, max: number) =>
    `<label class="field">${label}<input id="lab-${k}" name="${k}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${w[k]}" required></label>`
  return `<form id="laboratory"><div class="lab-options">
 <div class="lab-toggle">
 <label><input type="radio" name="role" value="watch" ${w.watch ? 'checked' : ''}><span>${icon('star')} God mode</span></label>
 <label><input type="radio" name="role" value="play" ${w.watch ? '' : 'checked'}><span>${icon('helm')} Play as a house</span></label></div>
 <small id="lab-hint"></small>
 <div id="lab-player" class="lab-grid" ${w.watch ? 'hidden' : ''}>
 <label class="field">Your name<input id="lab-name" name="player" autocomplete="off" maxlength="18" placeholder="Captain"></label>
 ${field('house', 'House', Object.fromEntries(houses.map((h, i) => [i, h.name])), house)}</div>
 <div class="lab-bots">
 ${num('bots', 'Bots', w.watch ? 2 : 1, 64)}
 <div><input type="range" id="lab-count" min="${w.watch ? 2 : 1}" max="64" value="${w.bots}" aria-label="Bot count">
 <div class="lab-presets">${[4, 12, 25, 50, 64].map((n) => `<button type="button" data-bots="${n}">${n}</button>`).join('')}</div></div></div>
 <div class="lab-tabs"><button data-tab="map" type="button" aria-pressed="true">${icon('castle')} World</button><button type="button" data-tab="land" aria-pressed="false">Terrain</button><button data-tab="events" type="button" aria-pressed="false">${icon('spark')} Events</button></div>
 <section id="lab-map" class="lab-grid">
 ${rivalPicker(s.rivals ?? 'mixed')}
 ${field('mode', 'Victory', { conquest: 'Conquest', beacon: 'Beacon race', score: 'High score' }, s.mode)}
 ${field('era', 'Starting units', startingArmies, s.era==='ready' ? 'ready' : 'works')}
 ${field('minefields', 'Minefields', { off:'Off', on:'On · Stop vehicles' }, s.minefields ? 'on' : 'off')}
 ${field('difficulty', 'Bot level', { easy: 'Easy', normal: 'Normal', hard: 'Hard' }, s.difficulty)}
 ${num('rounds', 'Round limit', 5, 150)}
 ${num('gold', 'Starting gold', 0, 100)}
 ${localSupply ? field('logistics', 'Supply lines', { off: 'Off', on: 'Automatic' }, s.logistics ? 'on' : 'off') : ''}
 ${localSupply ? '<small id="lab-supply-tip" hidden style="grid-column:1/-1">Cities, bases and harbors supply your crews. Rest restores just 1 HP outside the network.</small>' : ''}
 <small id="lab-era-hint" style="grid-column:1/-1"></small>
 <div id="lab-light">${num('lights', 'Light to win', 3, 100)}</div>
 </section>
 ${eventControls(w)}
 </div>
 <section id="lab-land">
 <div class="lab-grid">
 ${field('terrain', 'Terrain', landscapes, s.terrain)}
 ${field('size', 'Map size', { small: 'Small', normal: 'Medium', large: 'Large', vast: 'Vast' }, s.size)}
 </div>
 <div class="map-sample"><canvas id="lab-chart" role="img" width="780" height="462"></canvas><small id="lab-share"></small></div>
 <small id="lab-description"></small>
 <div class="lab-grid">
 ${field('water', 'Sea level', { '-12': 'Low', '0': 'Normal', '12': 'High' }, s.atlas?.water ?? 0)}
 ${field('relief', 'Mountains', { '-1': 'Gentle', '0': 'Mixed', '1': 'Rugged' }, s.atlas?.relief ?? 0)}
 </div>
 <div class="lab-seed">${num('seed', 'Map seed', 0, 4294967295)}<button type="button" id="lab-roll" aria-label="New random seed" title="New random seed">${icon('spark')} Reroll</button></div>
 </section>
 <footer><small id="lab-world"></small><button class="btn gold" id="lab-launch" type="submit">Start</button></footer>
 </form>`
}
export function bindSandbox(form: HTMLFormElement, name: string, launch: (order: Launch) => void) {
  const el = (key: string) => form.querySelector<HTMLInputElement>('#lab-' + key)!
  const watch = () => form.querySelector<HTMLInputElement>('input[name=role]:checked')!.value === 'watch'
  const buttons = (key: string) => form.querySelectorAll<HTMLButtonElement>('button[data-' + key + ']')
  let active = 'map'
  const wide = matchMedia('(min-width: 860px)')
  const tab = (key: string) => {
    active = key
    form.dataset.tab = key
    buttons('tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === key)))
    for (const k of ['map', 'events']) el(k).hidden = k !== key
  }
  const resize = () => {
    if (!form.isConnected) {
      wide.removeEventListener('change', resize)
      return
    }
    if (wide.matches && active === 'land') tab('map')
  }
  wide.addEventListener('change', resize)
  tab('map')
  let last = '',
    frame = 0
  const atlas = () => atlasSettings(Number(el('water').value), Number(el('relief').value))
  bindRates(form)
  el('name').value = name
  const update = () => {
    const god = watch(),
      bots = Number(el('bots').value)
    el('player').hidden = god
    el('bots').min = el('count').min = god ? '2' : '1'
    el('count').value = String(bots)
    if (el('logistics')) {
      const supported = !god
      el('logistics').closest('label')!.hidden = !supported
      el('supply-tip').hidden = !supported || el('logistics').value !== 'on'
    }
    const equipped=el('era').value==='ready'
    el('era-hint').textContent = eraInfo(equipped?'ready':'works',true)
    el('light').hidden = el('mode').value !== 'beacon'
    el('hint').textContent = god
      ? 'Watch every house, control time and change the world.'
      : 'Take the first turn. The rest of the map starts hidden.'
    el('launch').textContent = god ? 'Watch ' + bots + ' bots' : 'Play against ' + bots
    const n = Math.min(65, Math.max(2, Math.round(bots) + Number(!god))),
      size = el('size').value as Settings['size'],
      side = atlasRadius(n, size, true, equipped) * 2 + 1
    const terrain = el('terrain').value as Landform,
      seed = Number(el('seed').value) >>> 0,
      options = atlas()
    const key = [n, size, terrain, god, seed, equipped, options.water, options.relief].join('-')
    if (key !== last) {
      last = key
      el('description').textContent = atlasNotes[terrain]
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!form.isConnected) return
        const info = previewMap(form.querySelector('canvas')!, n, terrain, size, seed, options, god, equipped)
        el('share').textContent = info.wet + '% water · ' + info.lights + ' beacons'
      })
    }
    el('world').textContent = n + ' houses · ' + side + ' × ' + side + ' tiles'
    buttons('bots').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.bots) === bots)))
  }
  form.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement
    if (target === el('count')) el('bots').value = target.value
    if (target.name === 'role' && watch() && Number(el('bots').value) < 2) el('bots').value = '2'
    update()
  })
  form.addEventListener(
    'invalid',
    (e) => {
      if ((e.target as HTMLElement).closest('#lab-map')) tab('map')
      else if (!wide.matches && (e.target as HTMLElement).closest('#lab-land')) tab('land')
    },
    true,
  )
  form.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    if (b.dataset.tab) tab(b.dataset.tab)
    if (b.dataset.bots) el('bots').value = b.dataset.bots
    if (b.id === 'lab-roll') el('seed').value = String(crypto.getRandomValues(new Uint32Array(1))[0])
    update()
  })
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const w = normalizeWorld({
      ...Object.fromEntries(
        Object.keys(initialWorld)
          .filter((k) => k !== 'watch')
          .map((k) => [k, Number(el(k).value)]),
      ),
      watch: watch(),
    })
    const settings = {
      ...defaults,
      strongholds: true, roster:true,
      ...(!w.watch && el('logistics')?.value === 'on' ? { logistics: true } : {}),
      ...(el('era').value !== 'classic' && el('minefields').value === 'on' ? { minefields:true } : {}),
      atlas: atlas(),
      rivals: lineupValue(form),
      ...Object.fromEntries(['mode', 'size', 'terrain', 'difficulty', 'era'].map((k) => [k, el(k).value])),
      sandbox: w,
      raids: w.raidEvery ? 'on' : 'off',
    } as SandboxConfig
    launch({
      op: 'create',
      settings,
      name: el('name').value.trim() || 'Captain',
      house: Number(el('house').value),
      solo: true,
      opponents: w.bots,
    })
  })
  update()
}
export function standing(r: View) {
  const g = r.game!,
    mode = g.settings.mode,
    cap = new Uint16Array(g.players.length)
  for (const c of g.cells) if (c.owner !== null && c.city && c.city.capital !== null) cap[c.owner]++
  return g.players
    .map((p) => ({
      p,
      points: r.scores![p.id],
      cities: r.counts![p.id],
      value: mode === 'beacon' ? p.light : mode === 'conquest' ? cap[p.id] : r.scores![p.id],
    }))
    .sort(
      (a, b) =>
        Number(a.p.out) - Number(b.p.out) ||
        b.value - a.value ||
        b.points - a.points ||
        b.p.gold - a.p.gold ||
        a.p.id - b.p.id,
    )
}
export const standingsUnit = (g: Game) =>
  g.settings.mode === 'beacon' ? 'light' : g.settings.mode === 'conquest' ? 'caps' : 'pts'
