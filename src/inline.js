import katex from 'katex'
import { MathfieldElement } from 'mathlive'

const source = 'data-file-path-source'
const marker = '[data-math-equation]'
const formulas = /(?<!\\)\$\$([^$]+?)\$\$|(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$/g

function saveSelection(root) {
  const sel = document.getSelection()
  if (
    document.activeElement !== root ||
    !root.contains(sel.anchorNode) ||
    !root.contains(sel.focusNode)
  )
    return
  function offset(node, pos) {
    const range = document.createRange()
    range.setStart(root, 0)
    range.setEnd(node, pos)
    return range.toString().length
  }
  const a = offset(sel.anchorNode, sel.anchorOffset),
    b = offset(sel.focusNode, sel.focusOffset)
  function point(n) {
    for (const [i, child] of [...root.childNodes].entries()) {
      const length = child.textContent.length
      if (n <= length) return child.nodeType === 3 ? [child, n] : [root, i + Number(n > length / 2)]
      n -= length
    }
    return [root, root.childNodes.length]
  }
  return () => sel.setBaseAndExtent(...point(a), ...point(b))
}

export function installInline(selector, destination) {
  const controller = new AbortController()
  const listen = (name, fn) =>
    document.addEventListener(name, fn, { capture: true, signal: controller.signal })
  const fonts = document.createElement('style')
  fonts.textContent = MATH_FONTS
  document.head.append(fonts)
  const styles = new CSSStyleSheet()
  styles.replaceSync(MATH_STYLES)
  const composing = new WeakSet()
  const previews = new Map()
  let active
  const Field = customElements.get('math-field') || MathfieldElement
  Field.fontsDirectory = null
  Field.soundsDirectory = null

  function token(raw, display) {
    const node = document.createElement('span')
    node.contentEditable = 'false'
    node.setAttribute(source, raw)
    node.dataset.mathEquation = ''
    node.toggleAttribute('data-display', !!display)
    node.textContent = raw
    node.attachShadow({ mode: 'open' }).adoptedStyleSheets = [styles]
    return node
  }

  function paint(root) {
    if (
      controller.signal.aborted ||
      composing.has(root) ||
      active?.root === root ||
      !destination(root)
    )
      return
    let restore
    for (const child of [...root.childNodes]) {
      if (child.nodeType !== 3 || !child.data.includes('$')) continue
      const parts = []
      let end = 0
      for (const match of child.data.matchAll(formulas)) {
        const [raw, block, inline] = match
        const tex = (block || inline).trim()
        if (!tex || tex.length > 8192) continue
        let output = previews.get(raw)
        if (!output) {
          output = document.createElement('span')
          output.className = 'formula'
          try {
            katex.render(tex, output, {
              displayMode: !!block,
              trust: false,
              strict: 'ignore',
              maxSize: 20,
              maxExpand: 500,
            })
          } catch {
            continue
          }
          if (previews.size >= 32) previews.delete(previews.keys().next().value)
          previews.set(raw, output)
        }
        const node = token(raw, !!block)
        node.title = 'Click to edit, or press F2 beside the equation'
        node.shadowRoot.append(output.cloneNode(true))
        parts.push(child.data.slice(end, match.index), node)
        end = match.index + raw.length
      }
      if (!parts.length) continue
      restore ||= saveSelection(root)
      child.replaceWith(...parts, child.data.slice(end))
    }
    restore?.()
  }

  function edit(root, previous) {
    const selection = document.getSelection()
    let selected = ''
    let restore
    if (!previous) {
      if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return false
      const range = selection.getRangeAt(0)
      if (!range.collapsed) {
        // Never reinterpret file chips, citations or mixed prose and equations as LaTeX.
        selected = range.toString()
        if (
          !selected.trim() ||
          selected.length > 8192 ||
          /[$\r\n]/.test(selected) ||
          range.cloneContents().querySelector('*') ||
          range.startContainer.parentElement?.closest('[' + source + ']') ||
          range.endContainer.parentElement?.closest('[' + source + ']')
        )
          return false
        restore = saveSelection(root)
      }
    }
    const original = previous?.getAttribute(source) || selected
    const display = !!previous?.hasAttribute('data-display')
    const width = display ? 2 : 1
    const tex = (selected || original.slice(width, -width)).trim()
    const node = token(original, display)
    const shadow = node.shadowRoot
    const field = new Field()
    field.setAttribute(
      'aria-label',
      'Equation. Enter to finish, Shift+Enter to switch format and finish, Escape to cancel.',
    )
    field.mathVirtualKeyboardPolicy = 'manual'
    field.smartFence = true
    const empty = root.dataset.empty
    if (previous) previous.replaceWith(node)
    else {
      const range = selection.getRangeAt(0)
      if (selected) range.deleteContents()
      range.insertNode(node)
    }
    root.dataset.empty = 'false'
    const session = (active = { root, node, finish })
    for (const name of [
      'keydown',
      'keyup',
      'keypress',
      'beforeinput',
      'input',
      'paste',
      'copy',
      'cut',
      'compositionstart',
      'compositionend',
      'change',
    ]) {
      shadow.addEventListener(name, (e) => e.stopPropagation())
    }
    shadow.addEventListener(
      'keydown',
      (e) => {
        if (e.isComposing || !['Enter', '$', 'Escape'].includes(e.key)) return
        e.preventDefault()
        e.stopImmediatePropagation()
        finish(e.key === 'Escape', true, e.key === '$', e.key === 'Enter' && e.shiftKey)
      },
      true,
    )
    shadow.addEventListener(
      'beforeinput',
      (e) => {
        if (e.data !== '$' || e.isComposing) return
        e.preventDefault()
        e.stopImmediatePropagation()
        finish(false, true, true)
      },
      true,
    )
    shadow.append(field)
    field.menuItems = []
    field.setValue(tex)
    const initial = field.value
    function finish(cancel = false, focus = false, dollar = false, toggle = false) {
      if (active !== session) return
      active = null
      if (!node.isConnected) return
      const unchanged = field.value === initial
      const value = unchanged ? tex : field.value.trim()
      const delimiter = display !== toggle ? '$$' : '$'
      let raw = original
      if (!cancel && (selected || !unchanged || toggle || (dollar && !original))) {
        if (value) {
          const wrapped = delimiter + value + delimiter
          raw = selected ? selected.replace(tex, () => wrapped) : wrapped
        } else raw = dollar && !original ? '$' : ''
      }
      const text = document.createTextNode(raw)
      node.replaceWith(text)
      if (empty !== undefined) root.dataset.empty = empty
      if (focus) root.focus({ preventScroll: true })
      if (cancel && restore) restore()
      else if (focus || raw !== original) document.getSelection().collapse(text, raw.length)
      if (raw !== original)
        root.dispatchEvent(
          new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: raw }),
        )
      paint(root)
    }
    field.addEventListener('blur', () => finish(), { once: true })
    field.focus()
    // MathLive normally delays keyboard focus, which can drop the first fast keystroke.
    field.shadowRoot?.querySelector('[part=keyboard-sink]')?.focus({ preventScroll: true })
    field.position = field.lastOffset
    return true
  }

  function adjacentEquation(root, backward) {
    const sel = document.getSelection()
    if (!sel.isCollapsed || !root.contains(sel.anchorNode)) return
    const anchor = sel.anchorNode
    const offset = sel.anchorOffset
    if (anchor !== root && (anchor.nodeType !== 3 || offset !== (backward ? 0 : anchor.length)))
      return
    let adjacent =
      anchor === root
        ? root.childNodes[offset - Number(backward)]
        : backward
          ? anchor.previousSibling
          : anchor.nextSibling
    while (adjacent?.nodeType === 3 && !adjacent.length)
      adjacent = backward ? adjacent.previousSibling : adjacent.nextSibling
    if (adjacent?.matches?.(marker)) return adjacent
  }

  listen('keydown', (e) => {
    if (
      e.key !== 'F2' ||
      e.defaultPrevented ||
      e.isComposing ||
      active ||
      e.altKey ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey ||
      !destination(e.target)
    )
      return
    const node = adjacentEquation(e.target, true) || adjacentEquation(e.target, false)
    if (!node) return
    e.preventDefault()
    e.stopImmediatePropagation()
    edit(e.target, node)
  })

  // Chromium can treat a leading noneditable equation as the end of a line.
  listen('keydown', (e) => {
    if (
      e.key !== 'End' ||
      e.altKey ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.isComposing ||
      !destination(e.target)
    )
      return
    const root = e.target,
      sel = document.getSelection()
    const first = root.firstElementChild
    if (!first?.matches(marker) || first.hasAttribute('data-display') || !sel.isCollapsed) return
    const index = [...root.childNodes].indexOf(first)
    const atStart =
      sel.anchorNode === root
        ? sel.anchorOffset <= index
        : sel.anchorNode === root.firstChild && sel.anchorOffset === 0
    if (atStart && !first.previousSibling?.textContent) sel.collapse(root, index + 1)
  })
  listen('beforeinput', (e) => {
    if (!e.cancelable || e.isComposing || active || !destination(e.target)) return
    if (['deleteContentBackward', 'deleteContentForward'].includes(e.inputType)) {
      const root = e.target
      const adjacent = adjacentEquation(root, e.inputType === 'deleteContentBackward')
      if (!adjacent) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const caret = document.createTextNode('')
      adjacent.replaceWith(caret)
      document.getSelection().collapse(caret, 0)
      root.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: e.inputType }))
      return
    }
    if (e.inputType !== 'insertText' || e.data !== '$') return
    if (edit(e.target)) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  })
  listen('pointerdown', (e) => {
    const target = e.target.closest?.(marker)
    if (e.button !== 0 || (active && active.node === target)) return
    if (!target) {
      active?.finish()
      return
    }
    const root = target.parentElement
    if (!destination(root)) return
    e.preventDefault()
    const before = [...root.querySelectorAll(marker)]
    const index = before.indexOf(target)
    const prior = before.indexOf(active?.node)
    active?.finish()
    const after = root.querySelectorAll(marker)
    const current =
      prior >= 0 && prior < index ? after[index + after.length - before.length] : after[index]
    if (current) edit(root, current)
  })
  listen('compositionstart', (e) => composing.add(e.target))
  listen('compositionend', (e) => {
    composing.delete(e.target)
    if (e.target.matches?.(selector)) queueMicrotask(() => paint(e.target))
  })
  listen('focusin', (e) => {
    if (e.target.matches?.(selector)) queueMicrotask(() => paint(e.target))
  })
  const watch = new MutationObserver((records) => {
    if (active && !active.node.isConnected) active = null
    const roots = new Set()
    for (const r of records) {
      const node = r.target.nodeType === 3 ? r.target.parentElement : r.target
      if (node?.matches?.(selector)) roots.add(node)
      else
        for (const added of r.addedNodes) {
          if (added.nodeType !== 1) continue
          if (added.matches(selector)) roots.add(added)
          added.querySelectorAll(selector).forEach((root) => roots.add(root))
        }
    }
    roots.forEach(paint)
  })
  watch.observe(document.body, { subtree: true, childList: true, characterData: true })
  document.querySelectorAll(selector).forEach(paint)
  return () => {
    controller.abort()
    watch.disconnect()
    active?.finish()
    document.querySelectorAll(marker).forEach((node) => node.replaceWith(node.getAttribute(source)))
    previews.clear()
    fonts.remove()
  }
}
