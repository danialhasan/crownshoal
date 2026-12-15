import { hasContacts, hasPriority, hasRoster } from './unitRoles.ts'
import { roundLights, modes, housingCost, recoveryCost, type Settings } from './rules.ts'
import { eras } from './world.ts'

// The HUD, lobby, standings and guide share their objective and roster text.
export function goalText(s: Settings) {
  const w = s.sandbox
  if (roundLights(s)) return 'All houses score 1 light per beacon at round end. Once any house reaches ' +
    (w?.lights ?? 8) + ', most light wins. Ties use score, gold, then a seeded draw.' +
    (w ? ' The race ends after ' + w.rounds + ' rounds at the latest.' : '')
  if (!w) return modes[s.mode][1]
  return s.mode === 'beacon'
    ? 'First to ' + w.lights + ' light wins. After ' + w.rounds + ' rounds, most light wins.'
    : s.mode === 'conquest'
      ? 'Take every capital or control the most after ' + w.rounds + ' rounds.'
      : 'Highest score after ' + w.rounds + ' rounds wins.'
}
export function eraInfo(era: Settings['era'], unified=false) {
  if (unified) return era==='ready'
    ? 'Start with a Scout, all eight specialists, a factory and a harbor. All 20 units are unlocked.'
    : 'Start with a Scout and Engineer. Research skills and build factories to unlock all 20 units.'
  switch (era) {
    case 'ready':
      return 'Each capital starts with a factory. Every house starts with Sailing, Tactics, Drill and Steel.'
    case 'works':
      return 'Drill unlocks Tank destroyers and Steel unlocks Tanks. A factory adds Artillery and Planes. With Sailing, a coastal factory also adds Battleships.'
    case 'armor':
      return 'Drill unlocks Tank destroyers and Steel unlocks Tanks. This roster has no factories.'
    default:
      return 'The original roster has seven unit types. This game has no tanks or factories. Choose Build factories in a new game to add them.'
  }
}

function topic(label: string, ...paras: string[]) {
  return (
    '<details class="guide-topic"><summary>' +
    label +
    '</summary>' +
    paras
      .filter(Boolean)
      .map((t) => '<p>' + t + '</p>')
      .join('') +
    '</details>'
  )
}
export function guide(s: Settings | undefined, portable: boolean, solo = false) {
  const sandbox = s?.sandbox,
    watch = !!sandbox?.watch
  const strong = !s || s.strongholds,
    works = !s || s.era === 'works' || s.era === 'ready'
  const heading = s
    ? (s.strongholds ? 'Strongholds' : 'Frontiers') + ' · ' + eras[s.era ?? 'classic']
    : 'Start at your capital'
  const welcome = watch
    ? 'Open the rankings to follow a house, or select a unit and follow its journey. Intervene changes this world.'
    : s?.trainingGround || s?.trial
      ? 'Select a crew, then a glowing tile. Choose Move to confirm. By default you can also tap the tile twice. Right-click or press Esc to cancel.'
      : 'Use <strong>Select Scout</strong> or tap your unit. Tap a blue dot to preview a move, then choose <strong>Move</strong> or <strong>Cancel</strong>. Choose <strong>End turn</strong> when you’re done. You can change <strong>Turn tips</strong> in the game menu.'
  const intro =
    '<div class="subtle"><h3>' +
    heading +
    '</h3>' +
    (s ? '<p><strong>' + modes[s.mode][0] + '</strong> · ' + goalText(s) + '</p>' : '') +
    '<p>' +
    welcome +
    '</p></div>'
  const groups =
    strong && !watch
      ? [
          topic(
            'Map controls',
            '<strong>WASD</strong> pans the map. <strong>HQ (H)</strong> opens Headquarters for divisions, towns and build queues. On your turn, <strong>Select (G)</strong> starts a group. When you have orders, the button reads <strong>Orders</strong>. Open it and choose Select to start another group.',
            '<strong>View (L)</strong> opens Map display for borders, army counts and sound. <strong>In</strong> and <strong>Out</strong> change the zoom. <strong>Fit</strong> stops following a unit and shows the whole map.',
          ),
          topic(
            'Group orders and engagement',
            '<strong>Right-drag</strong> around your units to select them. Shift-drag also starts a selection or adds to it. In Select mode, tap your units to add or remove them, or drag a new box to replace the selection. To pan in Select mode, hold Space and drag or use two fingers on a phone.',
            'Choose <strong>Route</strong> on a unit or <strong>Move</strong> for a group. Pick a tile, even in fog. <strong>+ Stop</strong> queues up to six destinations. Press <strong>G</strong> to review orders. Tap a numbered stop to find, reorder, replace or remove it. Gold marks the route and aqua shows this turn’s move. A route into fog is an estimate and updates each turn.',
            '<strong>Move</strong> gathers the group at each stop, then holds the last one. <strong>Capture</strong> visits up to six explored sites in order, then defends the last one. <strong>Defend</strong> guards an area. <strong>Control</strong> also claims known towns and beacons inside it.',
            '<strong>At will</strong> allows safe attacks on the way. <strong>Near target</strong> limits attacks to the marked radius. <strong>Return only</strong> lets the enemy act first. Normal defensive counters still apply.',
            'Review shows what each ready unit would do now. Choose Map next to a unit and use the arrows to inspect one route at a time. <strong>Send now</strong> acts immediately. <strong>At turn end</strong> waits until you finish the turn. Both orders repeat each turn unless you switch a division to Review or Pause. The group uses the position at dispatch, so an earlier move can change the plan.',
            'Orders apply to the exact selection. Open HQ to find a group, change its mission or release members. Released units keep their personal settings and spent actions.',
            'Open <strong>Orders → ROE &amp; settings</strong> on a division to set one rule for all its members, including future recruits. Personal limits return when a unit leaves the division.',
            '<strong>ROE</strong> means rules of engagement. Choose it on a unit or selection. Auto-engage lets unused units outside a group take a safe attack in reach at turn end. They do not chase. A close victory may move a unit onto the tile. A personal Return only order blocks automatic attacks unless you choose a division override. You can still order an attack yourself.',
          ),
          topic(
            'Divisions and recruits',
            'Save a group order, then choose <strong>Division</strong> on the group or <strong>Form division</strong> in the list. Give it a name and link cities to send their new recruits there. You still control city spending.',
            '<strong>Auto</strong> sends ready units at turn end. <strong>Review</strong> waits for Send now. <strong>Pause</strong> suspends orders and keeps recruitment running. You can always move a unit yourself.',
            'Each city can supply one division. If you lose the city, link it again after recapture. Add units brings in existing free troops. Release division ends its orders and frees its members.',
            'For a quieter map, open <strong>Map display</strong> and set Zoomed-out units to <strong>Army counts</strong>. Tap a count to zoom in.',
          ),
        ]
      : []
  const endRules = s
    ? [
        s.mode === 'conquest'
          ? 'Every capital counts, including one added by a late arrival. Collecting light still adds to your score.'
          : '',
        s.mode === 'beacon'
          ? 'Each lighthouse is a beacon. Claim it by entering its tile. It keeps earning light after you move away until someone takes it.'
          : '',
      ]
    : [modes.beacon[1], modes.score[1], modes.conquest[1]]
  return [
    intro,
    ...groups,
    topic(
      'Victory and score',
      ...endRules,
      'Each town is worth 10 points, plus 8 for a capital and 4 per population. Skills and beacons are worth 5 each, units 2 each and light 1 each.',
      (!s || s.sandbox || s.mode !== 'beacon'
        ? 'At the round limit, ties go to the higher score, then more gold, then the earlier seat. '
        : 'This race has no round limit. ') + 'In every mode the last house with cities wins.',
    ),
    topic(
      'Explore the map',
      'Move in eight directions. Drag or use WASD to pan. Pinch or scroll to zoom. Mist hides unexplored tiles. Dimmed towns show their last known owner. The lighthouses mark beacons. ' +
        (s && roundLights(s) ? 'Each beacon earns 1 light for its owner when the whole round ends.' : 'Each beacon earns 1 light at the start of each turn you own it.'),
      hasRoster(s) ? 'A Survey drone or town with Radar marks unseen rivals within five tiles. A Space Force survey marks one region for a turn. Only a friendly sighting identifies a contact.' :
      s?.trial?.airCover ? 'Radar marks nearby rivals with a question mark. Move a friendly unit closer to identify them.' :
      hasContacts(s) ? 'A Scout marks nearby rivals one tile beyond sight with a question mark. Only its location is known. Move closer to identify it. The marker vanishes when coverage ends.' : '',
      hasPriority(s) ? 'In Orders, open a division and choose Priority. Choose an identified rival for this turn. The division keeps its mission and rules. Send now or let an Auto division act at turn end.' : '',
      'Crews board automatically. Deep water costs 2 moves until Sailing. Woods and hills cost 2 until Trailcraft. A crew with just one move can still cross one traversable tile. Treasure gives 3 gold, or 5 with Salvage.',
    ),
    topic(
      'Industry and vehicles',
      hasRoster(s) ? 'Open Units to see every crew and its research. Find selects a crew, and Recruit takes you to an eligible town. Build up starts with one factory at your capital.' : '',
      s ? eraInfo(s.era,hasRoster(s)) : 'Build up or choose Fully equipped. Both starts include all 20 unit types.',
      works
        ? 'Build a factory in a secured city for 6 gold without research. It earns 1 gold per turn and lets that city train Artillery and Planes. Sailing adds Battleships if there is an open berth. Planes cannot claim cities or beacons. Artillery can move or attack each turn.'
        : '',
    ),
    s?.minefields
      ? topic(
          'Minefields',
          'Open Manage city → Buildings → Minefield. Each city can spend 4 gold on one empty land tile. Enemy vehicles on the ground end their turn on entry without losing HP. Other crews pass freely. Select the marker to spend one ready ground unit’s turn removing it for free from this tile or a neighboring one. The field also disappears if the city changes hands.',
        )
      : '',
    topic(
      'Cities and population',
      'Hold a city until your next turn to capture it. A palisade adds one turn. You can train there after it finishes securing on your following turn. Move the occupying unit out first to train immediately.',
      'Plan tiles stays open until Done or Escape. If two of your towns can use a resource, choose which gets the population. Quick builds go to the town you are managing. Orchards, Sawmills and Fisheries give 1 population each. Mines give 2. With no available growth site, buy Housing for ' +
        housingCost +
        ' gold to gain 1 population.',
      'At 2 population borders grow to two tiles and you choose income or sight. At 5 population your city reaches level 3. Every level adds 1 income and 1 unit slot. Capitals earn 2 extra gold.',
      'In roster matches, move a ready Engineer onto empty land at least 3 tiles from every city. Choose Found city to settle for 6 gold. The Engineer becomes the town. Grassland starts with 1 population, woodland costs only 4 gold and hills grant a palisade. Settle once per turn and train there next turn.',
      'In those matches, secured cities at 5 population grow by 1 each turn, or 2 with a windmill and a developed orchard or fishery. At 8, 12 and 17 population the skyline changes and another neighborhood can appear on open land. Streets cost 1 move and resting at home in a neighborhood restores 1 extra HP. You can build over them.',
    ),
    strong
      ? topic(
          'Buildings and production',
          'Choose Buildings to place a project or queue it. Each town tries its next order after income arrives. Repeat trains your chosen unit whenever one-time orders are finished and there is enough gold and capacity. A blocked order waits. At 5 population completed growth orders leave the queue.',
          'A friendly crew in town lets queued recruits assemble on open nearby land belonging to the city. Ships still need a berth. New units act next turn. Production waits if an enemy occupies the city or it is still securing.',
          'Barracks add two unit slots. Libraries discount research. Infirmaries heal after action. Move a ground unit onto clear land two to four tiles from a town to build a forward base.',
        )
      : '',
    topic(
      'Districts and raids',
      'A market or watchtower costs 4 gold and a tile. A market earns 1 gold plus 1 per neighboring harvest for the same city, up to 3. Occupation or a nearby enemy with Blockade stops that income. A watchtower reveals tiles up to 3 away and protects crews within 1 tile. Planning allows both districts at level 3.',
      s && s.raids !== 'on'
        ? 'Raids are off in this game.'
        : 'Every ' +
            (sandbox?.raidEvery ?? 4) +
            ' rounds, raiders may appear beside an undefended level 2 or 3 city. Remove the raider, station a crew within 1 tile of town or cover it with a watchtower before the next round to save up to ' +
            3 * (sandbox?.intensity ?? 1) +
            ' gold.',
    ),
    topic(
      'Combat and healing',
      hasRoster(s) ? 'BVR means beyond visual range. A Missile jet, Missile destroyer or Railgun can reach a rival seen by your side beyond its own sight. A question mark alone is never enough. The preview shows the observer. Skyguards protect neighboring allies from aircraft. Select a ready Skyguard and choose Upgrade to SAM for 4 gold. It gains 2 power against visible aircraft and can reach them up to 6 tiles away.' : '',
      'Most crews can move and then attack. Mages can move or attack and can hit from 3 tiles away. Surviving enemies strike back if in range. Injured units hit for less. Forests reduce damage by 1. Defensive bonuses do not stack.',
      'An idle unit regains 2 HP when you end the turn. Star lore adds 2 to rest across your house. Granaries add 2 on or beside a friendly city. Mages do not heal other units.' +
        (strong ? ' An Infirmary heals first, even after an action. Healing stops at maximum HP.' : ''),
      'City recovery costs ' +
        recoveryCost +
        ' gold per injured crew on or next to the secured city. Each can regain up to 2 HP this way once per round.',
    ),
    topic(
      'Research and diplomacy',
      'Follow the paths in Research. Each extra city adds 1 gold to costs.' +
        (strong ? ' Each Library subtracts 1, down to 2 gold per discovery.' : '') +
        ' Cultivation discounts harvests at zero population.',
      'Under Players, offer peace or give gold. A truce blocks attacks and entry into each other’s cities and beacons until the listed round.',
    ),
    !portable && !solo && !s?.sandbox
      ? topic(
          'Playing online',
          'While waiting, Plan ahead lets you try moves, construction, training and research privately. Check the live position before sending orders on your turn.',
          'If everyone goes away, the first returning player advances one overdue turn. The next player gets a full turn. Under Players, the host can propose a timer change. Every active human must approve before it starts next round.',
          'If an eliminated host goes away, an active human can take over in Players after a minute, or 24 hours in a daily game. After a match, a returning player can also take over in Results. Taking over keeps everyone’s seat.',
        )
      : '',
    portable && (!s || sandbox)
      ? topic(
          'Sandbox and God mode',
          'Play against up to 64 bots or watch all houses. Follow a house or unit, adjust playback, or use Intervene. Tune the odds of individual events and disasters in Events.',
          'Disasters play on the affected tiles. Stay here keeps the camera at the site. Skip returns to your previous view. World events can replay the impact on the current board. Starting the same seed again does not repeat interventions.',
        )
      : '',
    topic(
      'Map and sound',
      'Use Map display or press L for colors, house numbers, sound and movement confirmation.' +
        (!watch
          ? ' Crew chatter shows brief exchanges on the board. Choose Occasional, Chatty or Off.'
          : '') +
        ' Use Tab to reach controls and Esc to close them. Your browser remembers your seat at the same address.',
    ),
  ].join('')
}
