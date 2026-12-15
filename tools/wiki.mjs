// Render from the same rules and costs used by a newly hosted game.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { troops, studies, resources, needsFactory, housingCost, recoveryCost } from '../release/src/rules.ts'
import { eraTitles, eraGate } from '../release/src/eraPlan.ts'
import { works, wallCost, wallTip } from '../release/src/works.ts'
import { hull, wing, unitNotes, surveyCost, takesLand } from '../release/src/unitRoles.ts'
import { vehicleTips } from '../release/src/world.ts'

const root = fileURLToPath(new URL('../wiki/', import.meta.url))
const check = process.argv.includes('--check')
const lines = (...items) => items.join('\n')
const table = (headers, rows) => lines(...[headers, headers.map(() => '---'), ...rows].map(row =>
  '| ' + row.map(v => String(v).replaceAll('|', '\\|')).join(' | ') + ' |'))
const write = (name, text) => {
  const path = join(root, name + '.md')
  const content = text.trim() + '\n\n[Back to the player wiki](Home.md)\n'
  if (check) assert.equal(readFileSync(path, 'utf8'), content, 'Run npm run wiki to update ' + name)
  else writeFileSync(path, content)
}
const tech = id => id ? studies[id][0] : 'None'
const entries = Object.entries(troops)
const notes = {
  scout:'An inexpensive way to explore and take a beacon.',
  guard:'Has more health than a Scout, but moves one tile less.',
  corsair:'Covers four tiles for three gold. Low health makes a long stay risky.',
  ranger:'Can act from two tiles away after moving.',
  rider:'Covers the same distance as a Corsair with twice its base health.',
  mage:'Move or attack. Star lore improves rest across your house.',
  titan:'Has two more base HP than a Tank. A Tank destroyer gets no bonus against a Titan.',
  ...vehicleTips, ...unitNotes,
}
const groups = [
  ['Ground', k => !hull(k) && !wing(k)],
  ['Air', wing],
  ['Sea', hull]
]
const list = groups.map(([title, match]) => {
  const group = entries.filter(([k]) => match(k))
  return lines('## ' + title, '',
    table(['Unit','Gold','HP','Move','Power','Range','Research','Factory'],
      group.map(([k,u]) => [u.name, u.cost, u.hp, u.move, u.power || '—', u.range || '—', tech(u.tech), needsFactory(k) ? 'Yes' : 'No'])),
    '', ...group.map(([k,u]) => {
      assert(notes[k], 'Missing role for '+k)
      return '- **' + u.name + '** · ' + notes[k]
    }))
}).join('\n\n')
assert(entries.every(([k])=>groups.filter(([,f])=>f(k)).length===1))
write('Units', lines(
  '# Units', '',
  'Choose **Units** on the map to find a piece you already own or see how to recruit one. The [illustrated unit guide](https://crownshoal.danialhasan.workers.dev/?units) also opens before you join a game.', '',
  'Compare the base stats of all ' + entries.length + ' units below. **Drill** adds 2 HP even to existing units, **Guilds** cuts training prices by 1 gold and **Sailing** adds movement at sea. The totals on your card include bonuses. A dash means the unit cannot attack.', '',
  '## What should I train?', '',
  '- **To take a town**, choose a ground unit. The ' + entries.filter(([k])=>!takesLand(k)&&!hull(k)&&!wing(k)).map(([,u])=>u.name).join(', ') + ' is the exception. Ships and aircraft cannot claim land.',
  '- **To see beyond the fog**, compare the Survey drone and AWACS. A question mark and an identified unit give you different choices. See [Visibility](Visibility.md).',
  '- **To train a ship**, pick a [factory city](Cities.md) with an open water tile beside it. The game looks for a connected body of water with at least two tiles. A Harbor handles income and supplies.',
  '- **To change the art**, choose **Game menu → Doctrine** during your turn through round 5. [Compare all three looks](https://crownshoal.danialhasan.workers.dev/doctrine.html). They share the same stats.', '',
  '![The same six pieces in Western, Eastern and European artwork](images/doctrines.png)', '',
  list, '',
  '## How matchups work','',
  'The Tank destroyer has 2 base power. It gets 4 extra against a Tank, but has only 5 base HP. The Skyguard reduces damage from aircraft by 1 on its tile and adjacent friendly tiles. Overlapping protection still deducts only 1. These bonuses change individual exchanges, so a higher price alone does not predict the winner.', '',
  'To match a Missile jet’s reach, select a ready **Skyguard** and choose **Upgrade to SAM** for 4 gold. It gains 2 power against aircraft and can reach them up to 6 tiles away with shared sight. A question mark alone is insufficient. Other targets and automatic replies stay at range 2.', '',
  'The Mage, Artillery and Railgun can move or attack on a turn. Other units with power can normally do both. An injured unit deals less damage. A survivor that can reach its opponent may reply. See [Shared sight and replies](Visibility.md) and [Research](Research.md).'))
const techRows = Object.entries(studies).map(([id,[name,gold,parent,detail]]) => {
  const unlocks = entries.filter(([,u])=>u.tech===id).map(([,u])=>u.name)
  if (id==='planning') unlocks.push('Space Force survey')
  return [name, gold, tech(parent), unlocks.join(', ')||'—', detail]
})
write('Research',lines(
  '# Research', '',
  'Open **Research** and select a discovery to see its prerequisite and current price. Each city after your first adds 1 gold to the base cost. Each Library subtracts 1. The final price cannot fall below 2 gold.', '',
  'For example, with three cities and one Library, **Drill** costs ' + (studies.drill[1] + 2 - 1) + ' gold. Learn **Tactics** first. When Drill finishes, your existing [units](Units.md) get the health bonus too.', '',
  '## Choose an era plan', '',
  'New solo and multiplayer matches grant projects at the start of your turn. Choose **Adapt** for automatic picks, **Build** to improve towns and restore crews, or **Explore** for travel, sight and recruits. Your plan belongs to your seat. Open **Research**, expand the plan and change it for future eras. Projects cost no gold and leave your 18 studies in place.', '',
  'In Build up Conquest, learn the listed studies by the start of the indicated round. Buying your fourth study during round 8 starts Industry on your next turn. If you have fewer studies, the automatic round still grants the project.', '',
  table(['Era','Earliest round','Studies','Automatic round','Build','Explore'], eraTitles.map((title, i) => {
    const gate = eraGate({ era: 'works', mode: 'conquest' }, i)
    return [title,gate.earliest,gate.studies,gate.automatic,
      ['Add a resident','Earn 2 gold with two secure towns','Add a factory','Heal a crew','Grow a small town','Found a coastal town'][i],
      ['Extend Scout movement and sight','Train a Scout','Move farther near towns','Extend sight','Replace a lost crew','Extend land movement'][i]]
  })), '',
  'Fully equipped starts at Flight. Beacon race and High score run faster. Research shows the schedule for your match. A free recruit uses a training slot after queued units train. For a free replacement, a loss before Orbit counts. Keep a crew slot free and leave an eligible town empty without a training order.', '',
  'In Conquest, New Shores can help once in rounds 30–32 and once in rounds 36–38. Build brings a town within two residents of its next level up to that level. Explore gives up to two ready land crews one extra move. A movement renewal counts only when a crew uses the extra distance.', '',
  '## All ' + techRows.length + ' discoveries', '',
  table(['Discovery','Gold','Requires','Unlocks','Effect'], techRows), '',
  'Some units also need a factory. Check the [unit table](Units.md) before spending your last gold. Planning lets you spend ' + surveyCost + ' gold on a [region survey](Visibility.md) once a turn.', '',
  '## City projects', '',
  table(['Project','Gold','Effect'], [...Object.values(works).map(w=>[w.name,w.cost,w.tip]), ['Palisade',wallCost,wallTip],['Housing',housingCost,'Adds one population if no growth sites remain.'],['City recovery',recoveryCost,'Restores up to 2 HP to one eligible injured crew on or beside the city, once per round per crew.']]), '',
  '## Growth tiles', '', table(['Improvement','Gold','Population','Requires'], Object.values(resources).map(([n,g,p,r])=>[n,g,p,tech(r)])), '',
  'Cultivation reduces the cost of a harvest in a city with zero population. [Cities](Cities.md) explains which town gets the growth and when a new recruit can move.'))
if (check) {
  const pages = readdirSync(root).filter(p=>p.endsWith('.md'))
  const reachable = new Set(['Home.md'])
  for(const name of reachable) {
    const body = readFileSync(join(root, name),'utf8')
    for(const [,href] of body.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https:\/\//.test(href)||href.startsWith('#')) continue
      const target = href.split('#')[0]
      assert(existsSync(resolve(dirname(join(root,name)),target)),name+' links to missing '+target)
      if(pages.includes(target)) reachable.add(target)
    }
  }
  assert.deepEqual([...reachable].sort(), pages.sort(), 'A page cannot be reached from Home')
  console.log('Verified '+pages.length+' linked pages, '+entries.length+' units, '+techRows.length+' discoveries.')
}
