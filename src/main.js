import { installInline } from './inline.js'
const page = MATH_INPUT_DOCUMENT
const sessions = ['teaching', 'practice']
const fields = [
  ['answer-field', 'answer'],
  ['practice-thinking-field', 'thinking'],
  ['thinking-field', 'thinking'],
  ['reading-thinking-field', 'thinking'],
  ['composer', 'message'],
  ['other-option', 'other answer'],
]
const selector = '[contenteditable="true"][data-file-path-input][role="textbox"]'

function destination(el) {
  if (
    !el?.matches?.(selector) ||
    !el.isConnected ||
    !el.getClientRects().length ||
    el.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]') ||
    getComputedStyle(el).visibility !== 'visible'
  )
    return
  for (const [id, name] of fields) {
    if (
      el.closest('[data-testid="' + id + '"]') &&
      (id !== 'composer' || el.hasAttribute('data-file-path-default'))
    )
      return name
  }
}

function mount(container, context) {
  if (context.surface !== 'session' || context.signal.aborted) return
  const doc = container.ownerDocument
  const frame = doc.createElement('iframe')
  frame.title = 'Math Input'
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;min-height:240px'
  let target = destination(doc.activeElement) ? doc.activeElement : null
  let shown
  let lastTheme
  function resolve() {
    if (destination(target)) return target
    const matches = [...doc.querySelectorAll(selector)].filter(
      (el) => destination(el) && destination(el) !== 'other answer',
    )
    if (matches.length === 1) return matches[0]
  }
  function update() {
    if (!frame.isConnected) return
    const editor = frame.contentWindow?.mathInput
    if (!editor) return
    const el = resolve()
    shown = el
    editor.setTarget(el ? destination(el) : '')
    const style = getComputedStyle(container)
    const tokens = {}
    for (const name of [
      'background',
      'foreground',
      'border',
      'muted-foreground',
      'accent',
      'lh-accent',
      'primary',
      'primary-foreground',
      'card',
      'font-prose',
      'font-ui',
      'text-xs',
      'text-sm',
      'lh-prose-size',
    ]) {
      tokens['--' + name] = style.getPropertyValue('--' + name).trim()
    }
    tokens['--font-ui'] ||= style.fontFamily
    const dark = doc.documentElement.classList.contains('dark') || style.colorScheme === 'dark'
    const signature = JSON.stringify([dark, tokens])
    if (signature !== lastTheme) {
      editor.setTheme(tokens, dark)
      lastTheme = signature
    }
    const families = (tokens['--font-prose'] + ',' + tokens['--font-ui'])
      .replace(/['"]/g, '')
      .toLowerCase()
      .split(',')
      .map((x) => x.trim())
    const fonts = frame.contentDocument.fonts
    for (const face of doc.fonts) {
      if (
        face.status === 'loaded' &&
        families.includes(face.family.replace(/['"]/g, '').toLowerCase()) &&
        !fonts.has(face)
      ) {
        fonts.add(face)
      }
    }
  }
  function insert(text) {
    if (context.signal.aborted || !frame.isConnected || context.valid?.() === false) return false
    const el = resolve()
    if (!el || el !== shown) {
      update()
      return false
    }
    if (el.getAttribute('aria-multiline') === 'false') text = text.replace(/[\r\n]+/g, ' ')
    const transfer = new DataTransfer()
    transfer.setData('text/plain', text)
    const event = new ClipboardEvent('paste', {
      clipboardData: transfer,
      cancelable: true,
      bubbles: true,
    })
    // PathInput saves the selection on blur. Pasting before refocusing retains it.
    el.dispatchEvent(event)
    if (!event.defaultPrevented || !el.textContent.includes(text)) return false
    return true
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  doc.addEventListener(
    'focusin',
    (e) => {
      if (destination(e.target)) {
        target = e.target
        update()
      }
    },
    options,
  )
  frame.addEventListener(
    'load',
    () => {
      const editor = frame.contentWindow?.mathInput
      if (!editor) return
      lastTheme = null
      editor.connect(insert)
      update()
    },
    options,
  )
  frame.srcdoc = page
  container.append(frame)
  const theme = new MutationObserver(update)
  theme.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'data-theme'],
  })
  const refresh = setInterval(() => {
    if (frame.getClientRects().length && !frame.closest('[hidden],[inert]')) update()
  }, 600)
  function dispose() {
    events.abort()
    clearInterval(refresh)
    theme.disconnect()
    frame.remove()
  }
  context.signal.addEventListener('abort', dispose, { once: true })
  return dispose
}

// LearnHarness v0.8.0 exposes session actions but does not yet expose side panels.
function floatingPanel(ctx) {
  const defaults = { w: 356, h: 652 }
  let preferred = { ...defaults }
  let current
  function close() {
    if (!current) return
    current.abort()
    current = undefined
  }
  ctx.signal?.addEventListener('abort', close, { once: true })
  return {
    dispose: close,
    open(context) {
      const path = ctx.app.pathname()
      if (current?.valid() && current.sessionId === context.sessionId) {
        current.focus()
        return
      }
      close()
      const controller = new AbortController()
      const { signal } = controller
      const owner = document.querySelector('[data-session-surface]') || document.body
      const panel = document.createElement('section')
      panel.setAttribute('aria-label', 'Math Input')
      panel.dataset.mathInputPanel = ''
      panel.style.cssText =
        'position:fixed;z-index:45;box-sizing:border-box;background:var(--background,Canvas);color:var(--foreground,CanvasText);border:1px solid var(--border,#8b859d66);border-radius:16px;box-shadow:0 8px 32px #0002;overflow:hidden;display:flex;flex-direction:column;-webkit-app-region:no-drag'
      const bar = document.createElement('div')
      bar.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex:none;height:39px;padding:0 8px 0 16px;cursor:grab;user-select:none;touch-action:none;font-size:var(--text-xs,11px);font-weight:500;text-transform:uppercase;letter-spacing:.05em;font-family:var(--font-ui,inherit);color:var(--muted-foreground,#888);border-bottom:1px solid var(--border,#8b859d44)'
      bar.textContent = '∑  Math Input'
      const controls = document.createElement('div')
      controls.style.cssText = 'display:flex;gap:4px'
      const body = document.createElement('div')
      body.style.cssText = 'min-height:0;flex:1;overflow:auto'
      function control(label, icon, callback) {
        const b = document.createElement('button')
        b.type = 'button'
        b.title = label
        b.setAttribute('aria-label', label)
        b.style.cssText =
          'width:29px;height:29px;color:inherit;background:transparent;cursor:pointer;font:16px/1 system-ui;border:0;border-radius:6px'
        b.textContent = icon
        b.onclick = callback
        controls.append(b)
        return b
      }
      const dimensions = () => ({
        w: Math.min(preferred.w, Math.max(1, innerWidth - 16)),
        h: Math.min(preferred.h, Math.max(1, innerHeight - 16)),
      })
      let box = { ...dimensions() }
      box.x = innerWidth - box.w - 12
      box.y = Math.min(64, innerHeight - box.h - 12)
      function layout() {
        const height = body.hidden ? 41 : box.h
        box.x = Math.max(0, Math.min(innerWidth - box.w, box.x))
        box.y = Math.max(0, Math.min(innerHeight - height, box.y))
        Object.assign(panel.style, {
          left: box.x + 'px',
          top: box.y + 'px',
          width: box.w + 'px',
          height: height + 'px',
        })
      }
      function fit() {
        Object.assign(box, dimensions())
        layout()
      }
      function fold(hidden) {
        body.hidden = hidden
        collapse.textContent = hidden ? '+' : '−'
        collapse.title = hidden ? 'Restore Math Input' : 'Minimize Math Input'
        collapse.setAttribute('aria-label', collapse.title)
        collapse.setAttribute('aria-expanded', String(!hidden))
        for (const grip of grips) grip.hidden = hidden
        fit()
      }
      const collapse = control('Minimize Math Input', '−', () => fold(!body.hidden))
      control('Close Math Input', '×', close)
      bar.append(controls)
      panel.append(bar, body)
      owner.append(panel)
      const browserPath = location.pathname
      const valid = () =>
        !signal.aborted &&
        panel.isConnected &&
        ctx.app.pathname() === path &&
        location.pathname === browserPath
      current = {
        sessionId: context.sessionId,
        valid,
        abort: () => controller.abort(),
        focus() {
          fold(false)
          body.querySelector('iframe')?.contentWindow?.mathInput?.focus()
        },
      }
      function bindDrag(handle, edge) {
        let drag
        handle.onpointerdown = (e) => {
          if (e.button !== 0 || !e.isPrimary || controls.contains(e.target)) return
          e.preventDefault()
          drag = { ...box, px: e.clientX, py: e.clientY }
          handle.setPointerCapture(e.pointerId)
          if (!edge) bar.style.cursor = 'grabbing'
          body.style.pointerEvents = 'none'
        }
        handle.onpointermove = (e) => {
          if (!drag || !handle.hasPointerCapture(e.pointerId)) return
          const dx = e.clientX - drag.px,
            dy = e.clientY - drag.py
          if (!edge) {
            box.x = drag.x + dx
            box.y = drag.y + dy
          } else {
            const right = drag.x + drag.w,
              bottom = drag.y + drag.h
            if (edge.includes('w')) {
              box.w = Math.min(right, Math.max(292, drag.w - dx))
              box.x = right - box.w
            }
            if (edge.includes('e'))
              box.w = Math.min(innerWidth - drag.x, Math.max(292, drag.w + dx))
            if (edge.includes('n')) {
              box.h = Math.min(bottom, Math.max(400, drag.h - dy))
              box.y = bottom - box.h
            }
            if (edge.includes('s'))
              box.h = Math.min(innerHeight - drag.y, Math.max(400, drag.h + dy))
            preferred = { w: box.w, h: box.h }
          }
          layout()
        }
        handle.onlostpointercapture = () => {
          drag = null
          bar.style.cursor = 'grab'
          body.style.pointerEvents = ''
        }
      }
      bindDrag(bar, '')
      const grips = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((edge) => {
        const grip = document.createElement('div')
        grip.dataset.resize = edge
        const corner = edge.length === 2
        const vertical = edge === 'e' || edge === 'w'
        const side = corner ? '16px' : '7px'
        Object.assign(grip.style, {
          position: 'absolute',
          touchAction: 'none',
          cursor: edge + '-resize',
          top: edge.includes('n') ? '0' : edge.includes('s') ? 'auto' : '16px',
          bottom: edge.includes('s') ? '0' : edge.includes('n') ? 'auto' : '16px',
          left: edge.includes('w') ? '0' : edge.includes('e') ? 'auto' : '16px',
          right: edge.includes('e') ? '0' : edge.includes('w') ? 'auto' : '16px',
          width: corner || vertical ? side : 'auto',
          height: corner || !vertical ? side : 'auto',
        })
        if (edge === 'se') {
          grip.title = 'Drag an edge or corner to resize. Double-click to reset.'
          grip.style.background =
            'linear-gradient(135deg,transparent 38%,var(--muted-foreground,#888) 39% 44%,transparent 45% 56%,var(--muted-foreground,#888) 57% 62%,transparent 63%)'
        }
        grip.ondblclick = () => {
          preferred = { ...defaults }
          fit()
        }
        panel.append(grip)
        bindDrag(grip, edge)
        return grip
      })
      fit()
      window.addEventListener('resize', fit, { signal })
      const watch = setInterval(() => {
        if (!valid()) close()
      }, 300)
      signal.addEventListener(
        'abort',
        () => {
          clearInterval(watch)
          panel.remove()
        },
        { once: true },
      )
      mount(body, { surface: 'session', signal, valid })
    },
  }
}

export function activate(ctx) {
  const native = typeof ctx.registerSidePanel === 'function'
  const panel = native
    ? ctx.registerSidePanel({ id: 'equations', title: 'Math Input', mount })
    : floatingPanel(ctx)
  ctx.registerAction({
    id: 'open',
    name: 'Math Input',
    icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V4H5l8 8-8 8h14v-3"/></svg>',
    shortcut: { scope: { sessions }, defaultBinding: 'mod+shift+m' },
    run(context) {
      if (context.surface === 'session') panel.open(native ? context.surfaceTarget : context)
    },
  })
  ctx.placeAction({ id: 'math-button', actionId: 'open', location: 'top-bar', sessions })
  const removeInline = installInline(selector, destination)
  return () => {
    removeInline()
    if (!native) panel.dispose()
  }
}
