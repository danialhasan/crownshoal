import type { Action } from './rules.ts'

// A request changes only the status and the control that started it. Never
// replace a pressed button, move its hit target, or send a synthetic click.
const labels: Record<Action['type'], string> = {
  eraDirection: 'Saving era plan…',
  found: 'Founding city…',
  sam: 'Upgrading Skyguard…',
  doctrine: 'Saving unit style…',
  survey:'Surveying sector…',
  field: 'Building minefield…', clearField: 'Clearing minefield…',
  approvePlan: 'Applying plan…', standDown: 'Updating availability…',
  move: 'Moving…', attack: 'Attacking…', end: 'Ending turn…', gift: 'Sending gold…',
  factory: 'Building…', housing: 'Building…', district: 'Building…', build: 'Building…',
  train: 'Training…', research: 'Researching…', recover: 'Recovering…', upgrade: 'Upgrading…',
  enqueue: 'Adding order…', queue: 'Updating queue…', construct: 'Building…', wall: 'Raising walls…', promote: 'Refresh required', retire: 'Refresh required', disband: 'Refresh required',
  priority: 'Updating priority…', division: 'Updating division…', reinforce: 'Adding units…',
  engagement: 'Setting engagement rules…', groupOrder: 'Saving group…', dispatchGroup: 'Sending group…', releaseGroup: 'Releasing units…',
  dispatch: 'Refresh required', assign: 'Refresh required', command: 'Refresh required', muster: 'Refresh required',
  peace: 'Offering truce…', cancel: 'Updating truce…', resign: 'Resigning…',
}
export function showPending(action: Action, button?: HTMLButtonElement) {
  const status = document.createElement('div')
  status.id = 'saving'
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.textContent = labels[action.type]
  const source = button?.isConnected ? button : action.type === 'move' || action.type === 'end'
    ? document.querySelector<HTMLButtonElement>('[data-do="' + action.type + '"]') : undefined
  source?.setAttribute('aria-busy', 'true')
  document.body.append(status)
  // If connectivity is poor, make it clear that the same action needn't be
  // repeated. Keep other controls and server messages accessible throughout.
  const later = setTimeout(() => { status.textContent = 'Waiting for server…' }, 1000)
  return () => {
    clearTimeout(later)
    source?.removeAttribute('aria-busy')
    status.remove()
  }
}
