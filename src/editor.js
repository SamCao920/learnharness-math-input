import { MathfieldElement, convertLatexToMarkup } from 'mathlive'
import { findKeys, groups, matrix } from './keys.js'

MathfieldElement.soundsDirectory = null
MathfieldElement.fontsDirectory = null
const $ = (id) => document.getElementById(id)
const mf = $('math')
function focusField() {
  mf.focus()
  mf.shadowRoot?.querySelector('[part=keyboard-sink]')?.focus({ preventScroll: true })
}
const source = $('latex')
mf.menuItems = []
mf.smartFence = true
mf.mathVirtualKeyboardPolicy = 'manual'
let deliver
let target = ''
let sourceMode = false
const notify = (text) => {
  $('feedback').textContent = text
}
const bare = () =>
  (sourceMode ? source.value : mf.value)
    .trim()
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .trim()
function output() {
  const tex = bare()
  if (!tex) return ''
  if ($('format').value === 'display') return '$$\n' + tex + '\n$$'
  return $('format').value === 'inline' ? '$' + tex + '$' : tex
}
function refresh() {
  const tex = bare()
  const incomplete = /\\placeholder\b|#[0?@]/.test(tex)
  $('hint').hidden = !!tex
  $('copy').disabled = !tex || incomplete
  $('insert').disabled = !tex || incomplete || !target
  $('clear').disabled = !tex
  for (const btn of document.querySelectorAll('.tools [data-cmd]')) {
    btn.disabled = !sourceMode && !(btn.dataset.cmd === 'undo' ? mf.canUndo() : mf.canRedo())
  }
  notify(
    incomplete
      ? 'Fill the empty slots before inserting.'
      : deliver && !target
        ? 'Click a draft field or use Copy.'
        : '',
  )
}
function mode(on) {
  if (on && !sourceMode) source.value = mf.value
  sourceMode = on
  source.hidden = !on
  $('navigation').hidden = on
  $('visual').setAttribute('aria-pressed', String(!on))
  $('source').setAttribute('aria-pressed', String(on))
  if (on) source.focus()
  else focusField()
  refresh()
}
function add(tex) {
  if (sourceMode) mode(false)
  focusField()
  mf.insert(tex, { format: 'latex', selectionMode: 'placeholder', focus: true })
  refresh()
}
const query = $('query')
const results = $('results')
let currentTab = 0
let highlighted = 0

function highlight(index) {
  const options = results.children
  options[highlighted]?.setAttribute('aria-selected', 'false')
  if (!options.length) {
    query.removeAttribute('aria-activedescendant')
    return
  }
  highlighted = (index + options.length) % options.length
  const option = options[highlighted]
  option.setAttribute('aria-selected', 'true')
  query.setAttribute('aria-activedescendant', option.id)
  option.scrollIntoView({ block: 'nearest' })
}

const previews = new Map()
function search() {
  const keys = findKeys(query.value)
  $('empty').hidden = !!keys.length
  results.hidden = !keys.length
  results.replaceChildren(
    ...keys.map((k, i) => {
      const option = document.createElement('button')
      option.id = 'match-' + i
      option.tabIndex = -1
      option.setAttribute('role', 'option')
      option.setAttribute('aria-label', k.name)
      const preview = document.createElement('span')
      if (!previews.has(k.label))
        previews.set(k.label, convertLatexToMarkup(k.label, { defaultMode: 'inline-math' }))
      preview.innerHTML = previews.get(k.label)
      option.append(preview, k.name)
      option.onclick = () => {
        closeSearch()
        add(k.tex)
      }
      return option
    }),
  )
  results.scrollTop = 0
  highlight(0)
}

function openSearch() {
  $('find').setAttribute('aria-expanded', 'true')
  $('tabs').hidden = $('matrix').hidden = $('keys').hidden = true
  $('search').hidden = false
  query.value = ''
  query.focus()
  search()
}

function closeSearch() {
  $('find').setAttribute('aria-expanded', 'false')
  $('search').hidden = results.hidden = $('empty').hidden = true
  $('tabs').hidden = $('keys').hidden = false
  $('matrix').hidden = groups[currentTab][0] !== 'Matrix'
  if (sourceMode) source.focus()
  else focusField()
}

$('find').onclick = () => ($('search').hidden ? openSearch() : closeSearch())
$('cancel').onclick = closeSearch
query.oninput = search
query.onkeydown = (e) => {
  if (e.isComposing) return
  if (e.key === 'ArrowDown') highlight(highlighted + 1)
  else if (e.key === 'ArrowUp') highlight(highlighted - 1)
  else if (e.key === 'Enter') results.children[highlighted]?.click()
  else if (e.key === 'Escape') closeSearch()
  else return
  e.preventDefault()
  e.stopPropagation()
}

function showKeys(index) {
  currentTab = index
  Array.from($('tabs').children).forEach((b, i) =>
    b.setAttribute('aria-pressed', String(i === index)),
  )
  const [name, , keys] = groups[index]
  $('matrix').hidden = name !== 'Matrix'
  $('keys').replaceChildren(
    ...keys.map((k) => {
      const b = document.createElement('button')
      b.title = k.name
      b.setAttribute('aria-label', k.name)
      b.className = k.style + (k.dense ? ' dense' : '')
      b.innerHTML = convertLatexToMarkup(k.label, { defaultMode: 'inline-math' })
      b.onclick = () => add(k.tex)
      return b
    }),
  )
}
groups.forEach(([name, icon], i) => {
  const b = document.createElement('button')
  const span = document.createElement('span')
  span.textContent = icon
  span.setAttribute('aria-hidden', 'true')
  b.title = name
  b.setAttribute('aria-label', name)
  b.append(span, name)
  b.onclick = () => showKeys(i)
  $('tabs').append(b)
})
for (const el of [$('rows'), $('cols')]) {
  for (let i = 1; i <= 6; i++) el.add(new Option(i, i, false, i === 2))
}
$('create').onclick = () => add(matrix($('rows').value, $('cols').value, $('brackets').value))
$('source').onclick = () => mode(true)
$('visual').onclick = () => mode(false)
$('paper').onclick = () => (sourceMode ? mode(false) : focusField())
$('clear').onclick = () => {
  if (sourceMode) {
    source.focus()
    source.select()
    document.execCommand('delete')
  } else {
    focusField()
    mf.executeCommand('selectAll')
    mf.insert('', { format: 'latex' })
  }
  refresh()
}
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('button')) e.preventDefault()
})
for (const btn of document.querySelectorAll('[data-cmd]')) {
  btn.onclick = () => {
    if (sourceMode) {
      source.focus()
      document.execCommand(btn.dataset.cmd)
    } else {
      focusField()
      mf.executeCommand(btn.dataset.cmd)
    }
    refresh()
  }
}
source.addEventListener('input', () => {
  mf.setValue(bare(), { silenceNotifications: true })
  refresh()
})
mf.addEventListener('input', () => {
  if (sourceMode) mode(false)
  refresh()
})
mf.addEventListener('undo-state-change', refresh)
$('format').onchange = refresh
$('copy').onclick = async () => {
  const text = output()
  try {
    await navigator.clipboard.writeText(text)
    notify('Copied to clipboard.')
  } catch {
    const temp = document.createElement('textarea')
    temp.value = text
    document.body.append(temp)
    temp.select()
    const ok = document.execCommand('copy')
    temp.remove()
    if (ok) notify('Copied to clipboard.')
    else {
      mode(true)
      source.select()
      notify('Copy the selected LaTeX manually.')
    }
  }
}
$('insert').onclick = () => {
  try {
    if (deliver(output())) {
      notify('Inserted into ' + target + '.')
      return
    }
  } catch {}
  notify('Couldn’t insert. Check the draft and use Copy.')
}
document.addEventListener(
  'keydown',
  (e) => {
    if (e.isComposing || !(e.ctrlKey || e.metaKey) || e.altKey) return
    if (e.key.toLowerCase() === 'f' && !e.shiftKey) {
      e.preventDefault()
      e.stopPropagation()
      openSearch()
      return
    }
    if (e.key !== 'Enter' || e.target === query) return
    e.preventDefault()
    e.stopPropagation()
    $(deliver ? 'insert' : 'copy').click()
  },
  true,
)
window.mathInput = {
  focus() {
    if (sourceMode) source.focus()
    else focusField()
  },
  connect(fn) {
    deliver = fn
    $('insert').hidden = false
    $('verb').textContent = 'Insert'
    refresh()
    focusField()
  },
  setTarget(name) {
    if (name === target) return
    target = name
    $('insert').title = target ? 'Insert into ' + target : 'Insert'
    $('insert').setAttribute('aria-label', $('insert').title)
    refresh()
  },
  setTheme(tokens, dark) {
    const root = document.documentElement
    for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
    root.style.colorScheme = dark ? 'dark' : 'light'
    mf.setAttribute('theme', dark ? 'dark' : 'light')
  },
}
showKeys(0)
refresh()
