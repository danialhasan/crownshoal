// Deliberately independent of room state, saves, routing and the command queue.
const screens = {
  home: 'Home', setup: 'Setup', lobby: 'Lobby', match: 'Match', results: 'Results',
  sandbox: 'Sandbox', starwake: 'Starwake', notes: 'Release notes',
}
type Screen = keyof typeof screens
export function feedbackButton(screen: Screen, style: string, shortcut = false) {
  return `<button type="button" data-feedback="${screen}" aria-haspopup="dialog" class="${style}">Feedback${shortcut ? '<kbd aria-hidden="true">F2</kbd>' : ''}</button>`
}

export function installPlayerFeedback(version: string, onMap?: () => Screen | undefined,
                                      clockRuns: () => boolean = () => false) {
  const dialog = document.createElement('dialog')
  dialog.id = 'player-feedback'
  dialog.setAttribute('aria-labelledby', 'pf-title')
  dialog.innerHTML = `<div class="pf-body">
    <div class="pf-row"><h2 id="pf-title">Feedback</h2><span id="pf-context"></span></div>
    <p id="pf-clock" hidden>The multiplayer clock keeps running.</p>
    <div id="pf-draft">
      <label class="pf-row">Topic<select id="pf-topic">
        <option value="bug">Bug</option><option value="idea">Idea</option>
        <option value="balance">Balance</option><option value="other" selected>Other</option>
      </select></label>
      <label for="pf-message" class="pf-row">Message <span id="pf-count"></span></label>
      <textarea id="pf-message" autofocus maxlength="1200" rows="4" autocomplete="off" aria-describedby="pf-privacy pf-count" placeholder="What happened or what would you change?"></textarea>
      <p id="pf-privacy">This goes privately to the game team. Leave out names, links and room codes. We include the screen, version and a random receipt ID. Reports expire after 30 days.</p>
    </div>
    <p id="pf-status" role="status" aria-live="polite" tabindex="-1"></p>
    <div class="pf-actions">
      <button type="button" id="pf-close">Cancel</button>
      <button type="button" id="pf-copy" hidden>Copy text</button>
      <button type="button" id="pf-send" disabled>Send</button>
    </div>
  </div>`
  document.body.append(dialog)
  const get = <T extends HTMLElement = HTMLElement>(id: string) => dialog.querySelector<T>('#pf-' + id)!
  const message = get<HTMLTextAreaElement>('message'), topic = get<HTMLSelectElement>('topic')
  const send = get<HTMLButtonElement>('send'), copy = get<HTMLButtonElement>('copy')
  const close = get<HTMLButtonElement>('close'), status = get('status')
  // A draft stays in this document only. A failed retry keeps the original screen and ID.
  let screen: Screen, id = '', pending = false, sent = false
  let opener: HTMLElement | null = null
  function edit() {
    if (pending) return
    id = ''
    status.textContent = ''
    copy.hidden = true
    send.textContent = 'Send'
    send.disabled = !message.value.trim()
    get('count').textContent = message.value.length + ' / 1200'
  }
  function open(source: Screen, from: HTMLElement | null) {
    if (dialog.open) return
    opener = from
    if (!id) screen = source
    get('context').textContent = screens[screen] + ' · v' + version
    get('clock').hidden = !clockRuns()
    dialog.showModal()
    if (sent) close.focus()
    else {
      message.focus()
      // WebKit can retain the last button after the success view was hidden.
      requestAnimationFrame(() => {
        if (dialog.open && !sent && document.activeElement === close) message.focus()
      })
    }
  }
  function dismiss() {
    dialog.close()
    opener?.focus({ preventScroll: true })
    if (sent) {
      sent = false
      get('draft').hidden = send.hidden = false
      close.textContent = 'Cancel'
      edit()
    }
  }
  function failure(text: string) {
    status.textContent = text
    copy.hidden = false
    send.textContent = 'Retry'
    if (dialog.open) message.focus()
  }
  async function submit() {
    const text = message.value.trim()
    if (sent || pending || !text || text.length > 1200) return
    pending = message.readOnly = topic.disabled = send.disabled = copy.hidden = true
    close.textContent = 'Close'
    status.textContent = 'Sending…'
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 12000)
    try {
      id ||= crypto.randomUUID()
      // Use the inherited URL inside a Starwake srcdoc frame. CORS mode keeps Origin on WebKit without sending the referrer.
      const response = await fetch('/feedback', {
        method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ id, category: topic.value, message: text, screen, version }),
      })
      if (response.status === 422) return failure('Remove private details, links or codes before you retry.')
      if (response.status === 429) return failure('Busy right now. Try again later or copy your text.')
      if (response.status !== 200 && response.status !== 201) throw Error()
      const result = await response.json()
      if (result?.ok !== true || result.receipt !== id.slice(0, 8)) throw Error()
      sent = get('draft').hidden = send.hidden = true
      message.value = ''
      topic.value = 'other'
      status.textContent = 'Feedback sent. Thank you! Receipt ' + result.receipt
      close.textContent = 'Done'
      if (dialog.open) close.focus()
    } catch {
      failure(navigator.onLine ? 'Delivery unconfirmed. Retry or copy your text.' : 'Offline. Copy your text or retry when connected.')
    } finally {
      clearTimeout(timeout)
      pending = message.readOnly = topic.disabled = send.disabled = false
      if (!sent) close.textContent = 'Cancel'
    }
  }
  copy.onclick = async () => {
    const draft = message.value
    try {
      await navigator.clipboard.writeText(draft)
      if (draft === message.value && !copy.hidden) status.textContent = 'Text copied. You can still retry.'
    } catch {
      if (draft !== message.value || copy.hidden || !dialog.open) return
      message.focus()
      message.select()
      status.textContent = 'Text selected. Use your device’s Copy command.'
    }
  }
  message.oninput = topic.onchange = edit
  send.onclick = submit
  close.onclick = dismiss
  dialog.oncancel = event => { event.preventDefault(); dismiss() }
  for (const type of ['input', 'change', 'pointerup', 'click', 'submit'])
    dialog.addEventListener(type, event => event.stopPropagation())
  document.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLElement>('[data-feedback]')
    const source = button?.dataset.feedback
    if (button && source && Object.hasOwn(screens, source)) {
      event.preventDefault()
      open(source as Screen, button)
    }
  })
  // Native modal inertness blocks the map. Capture also isolates document and window shortcuts.
  window.addEventListener('keydown', event => {
    if (dialog.open) {
      event.stopImmediatePropagation()
      if (event.key === 'Tab' && !event.isComposing) {
        event.preventDefault()
        const fields = [topic, message, close, copy, send].filter(el => !el.disabled && el.getClientRects().length)
        const index = fields.findIndex(el => el === document.activeElement)
        fields[(index + (event.shiftKey ? -1 : 1) + fields.length) % fields.length]?.focus()
      }
      return
    }
    if (!onMap || event.key !== 'F2' || event.repeat || event.defaultPrevented || event.isComposing ||
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        (event.target as Element).closest?.('input,select,textarea,[contenteditable],[role="textbox"]')) return
    // A pointer captured by a canvas must finish its drag before a keyboard modal opens.
    if (document.querySelector('canvas:active')) return
    const source = onMap()
    if (!source) return
    event.preventDefault()
    event.stopImmediatePropagation()
    open(source, document.activeElement as HTMLElement)
  }, true)
  window.addEventListener('keyup', event => { if (dialog.open) event.stopImmediatePropagation() }, true)
  edit()
}
