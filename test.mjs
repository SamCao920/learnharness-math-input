import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
import { groups } from './src/keys.js'
import katex from 'katex'

const root = process.env.LEARNHARNESS
const useRelease = process.env.RELEASE_MANAGER === '1'
const paths = {
  'answer-field': 'answer',
  'thinking-field': 'thinking',
  'practice-thinking-field': 'thinking',
  'reading-thinking-field': 'thinking',
  composer: 'message',
}
const host = await build({
  stdin: {
    contents: [
      useRelease
        ? 'import {PluginFrontendManager} from "./components/plugin-manager.ts";window.ReleaseManager=PluginFrontendManager;'
        : '',
      "import * as React from 'react'; import {createRoot} from 'react-dom/client';",
      root
        ? "import {PathInput} from './components/path-input.tsx'"
        : 'import {flushSync} from "react-dom"; function PathInput({value,onValueChange}){return <div role="textbox" data-file-path-input="" data-file-path-default="" contentEditable suppressContentEditableWarning onPaste={e=>{e.preventDefault();flushSync(()=>onValueChange(value+e.clipboardData.getData("text/plain")))}}>{value}</div>}',
      'function Host(){const [value,set] = React.useState("Start ");return <><PathInput defaultDropTarget={true} value={value} onValueChange={set}/><output>{value}</output></>}',
      'createRoot(document.querySelector("#draft")).render(<Host/>)',
    ].join('\n'),
    loader: 'tsx',
    resolveDir: resolve(root || '.'),
  },
  bundle: true,
  platform: 'browser',
  write: false,
  nodePaths: [resolve('node_modules')],
  plugins: [
    {
      name: 'fixture-dependencies',
      setup(b) {
        b.onResolve(
          { filter: /^(?:\.\.\/src\/core\/index\.ts|\.\/plugin-submission-runner\.ts)$/ },
          (args) => ({ path: args.path, namespace: 'manager-mocks' }),
        )
        b.onLoad({ filter: /.*/, namespace: 'manager-mocks' }, () => ({
          contents:
            'export {preparePluginShortcut} from "./src/core/plugin-shortcuts.ts";export const copyPluginSubmissionTarget=()=>{},preparePluginSubmissionInterceptor=()=>{},orderSubmissionInterceptors=x=>x',
          resolveDir: resolve(root || '.'),
        }))
        b.onResolve(
          { filter: /^(?:@\/src\/core|\.\.\/lib\/utils|\.\/(?:file-path|citation)-chip)$/ },
          (args) => ({ path: args.path, namespace: 'mocks' }),
        )
        b.onLoad({ filter: /.*/, namespace: 'mocks' }, () => ({
          contents:
            'export {parseComposerTokens} from "./src/core/composer-tokens.ts"; export {quoteFilePath} from "./src/core/file-paths.ts"; export const FilePathChip=()=>null,CitationChip=()=>null,cn=()=>"",actionForBinding=()=>null,eventBinding=()=>"",kbdEventForAction=()=>""',
          resolveDir: resolve(root || '.'),
        }))
      },
    },
  ],
})
const html =
  '<!doctype html><style>html{--background:#fcfcfe;--foreground:#21212b;--font-ui:ui-monospace,monospace;--font-prose:system-ui,sans-serif}html.dark{--background:#141414;--foreground:#e6e6e6;--card:#1c1c1c;--muted-foreground:#8d8d8d;--primary:#e6e6e6;--primary-foreground:#141414;--border:#434343;--accent:#2a2a2a;--lh-accent:#8d8d8d}body{margin:0;font-family:system-ui}aside{width:390px;height:810px;float:right}#draft{padding:24px;width:400px;white-space:pre-wrap}</style><aside></aside><div data-session-surface><div id="draft" data-testid="answer-field"></div></div><script src="/host.js"></script>'
const server = createServer((req, res) => {
  if (req.url === '/main.js' || req.url === '/host.js') {
    res.setHeader('content-type', 'text/javascript')
    res.end(req.url === '/host.js' ? host.outputFiles[0].text : readFileSync('dist/main.js'))
  } else res.end(html)
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage({
    viewport: { width: 990, height: 840 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  p.setDefaultTimeout(3500)
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 140))
  })
  p.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:')) errors.push(req.url().slice(0, 80))
  })
  await p.goto('http://127.0.0.1:' + server.address().port)
  const draft = p.locator('[data-file-path-input]')
  await draft.focus()
  await p.keyboard.press('End')
  if (useRelease) {
    await p.evaluate(
      async (manifest) => {
        window.testPath = '/chat/math-session'
        const manager = (window.manager = new window.ReleaseManager({
          pathname: () => window.testPath,
          importModule: () => import('/main.js'),
          fetch: window.fetch,
          navigate: () => {},
        }))
        manager.reconcile([
          { id: manifest.id, manifest, revision: 'test', enabled: true, status: 'active' },
        ])
      },
      JSON.parse(readFileSync('dist/manifest.json')),
    )
    await p.waitForFunction(() => manager.getSnapshot().plugins[0]?.phase !== 'loading')
    await p.evaluate(async () => {
      const pl = manager.getSnapshot().plugins[0]
      if (pl.phase !== 'active') throw Error(pl.error || pl.phase)
      if (
        pl.placements[0]?.location !== 'top-bar' ||
        !pl.placements[0]?.sessions?.includes('practice')
      )
        throw Error('Missing placement')
      window.openMath = () =>
        manager.runAction(pl.info.id, pl.actions[0], {
          placement: 'top-bar',
          surface: 'session',
          sessionId: 'math-session',
          kind: 'teaching',
          surfaceTarget: {},
        })
      await openMath()
      if (manager.getSnapshot().plugins[0].error)
        throw Error(manager.getSnapshot().plugins[0].error)
    })
    console.log('PASS LearnHarness v0.8.0 PluginFrontendManager activation and session action')
  } else
    await p.evaluate(async () => {
      const api = await import('/main.js')
      window.controller = new AbortController()
      const ctx = {
        registerSidePanel(panel) {
          return {
            open(target) {
              if (target !== ctx) throw Error('wrong context')
              window.dispose = panel.mount(document.querySelector('aside'), {
                surface: 'session',
                signal: controller.signal,
              })
            },
          }
        },
        registerAction(a) {
          ctx.action = a
        },
        placeAction(a) {
          if (
            !a.sessions.includes('practice') ||
            !a.sessions.includes('teaching') ||
            a.actionId !== ctx.action.id
          )
            throw Error('placement')
        },
      }
      window.deactivate = api.activate(ctx)
      ctx.action.run({ surface: 'session', surfaceTarget: ctx })
    })
  const f = p.frameLocator('iframe')
  const click = (name) => f.getByRole('button', { name, exact: true }).click()
  const val = () => f.locator('#math').evaluate((m) => m.value)
  const result = () => p.locator('output').textContent()
  const snap = async (file) => {
    if (process.env.SHOTS) {
      await p.waitForTimeout(120)
      await p.locator('iframe').screenshot({ path: file + '.png' })
    }
  }
  if (root) {
    await f.locator('#math').waitFor()
    await p.waitForTimeout(150)
    await p.locator('#draft').evaluate((el) => (el.dataset.testid = 'practice-thinking-field'))
    await draft.focus()
    await p.keyboard.press('End')
    const inline = draft.locator('math-field')
    const rendered = draft.locator('[data-math-equation] .katex-html')
    await p.keyboard.type('$x/2')
    await inline.waitFor()
    assert.equal(await inline.evaluate((el) => el.value), '\\frac{x}{2}')
    await p.keyboard.press('Enter')
    await rendered.waitFor()
    assert.equal(await result(), 'Start $\\frac{x}{2}$')
    await p.keyboard.press('Control+z')
    assert.equal(await result(), 'Start ')
    await p.keyboard.press('Control+Shift+z')
    assert.equal(await result(), 'Start $\\frac{x}{2}$')
    await p.keyboard.type(' and $y^2$')
    assert.equal(await result(), 'Start $\\frac{x}{2}$ and $y^2$')
    await rendered.first().click()
    await inline.waitFor()
    await p.keyboard.type('+1')
    await p.keyboard.press('Escape')
    assert.equal(await result(), 'Start $\\frac{x}{2}$ and $y^2$')
    await rendered.last().click()
    await inline.waitFor()
    await p.keyboard.type('+1')
    await p.keyboard.press('Enter')
    assert.equal(await result(), 'Start $\\frac{x}{2}$ and $y^2+1$')
    await p.keyboard.press('Control+a')
    const example = String.raw`$z\left(2\right)=\begin{pmatrix}3e^2\\-2e^2\end{pmatrix}$ and`
    await p.evaluate((text) => navigator.clipboard.writeText(text), example)
    await p.keyboard.press('Control+v')
    await rendered.waitFor()
    assert.equal(await result(), example)
    await p.keyboard.type(' $x/2')
    await inline.waitFor()
    await p.waitForTimeout(130)
    if (process.env.SHOTS) {
      const card = await p.addStyleTag({
        content: `
        #draft { background:#1d1d1d;color:#e6e6e6;border:1px solid #454545;border-radius:12px;margin:16px;width:430px;padding:15px 18px 22px;font-size:19px}
        #draft output {display:none}
        #draft:before {content:'YOUR THINKING';display:block;font:12px monospace;letter-spacing:.06em;color:#a3a3a3;margin-bottom:12px}
        #draft [role=textbox] {outline:none}
      `,
      })
      await p.mouse.move(0, 0)
      await p.locator('#draft').screenshot({ path: 'docs/inline.png', omitBackground: true })
      await card.evaluate((el) => el.remove())
    }
    await p.keyboard.press('Escape')
    await p.keyboard.press('Backspace')
    assert.equal(await result(), example)
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Control+c')
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), example)
    await p.evaluate(() => navigator.clipboard.writeText('Start '))
    await p.keyboard.press('Control+v')
    assert.equal(await result(), 'Start ')
    await p.locator('#draft').evaluate((el) => (el.dataset.testid = 'answer-field'))
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Backspace')
    await p.keyboard.type('$a^2$')
    assert.equal(await result(), '$a^2$')
    await p.keyboard.press('Backspace')
    assert.equal(await result(), '')
    await p.keyboard.type('Start $x')
    await p
      .locator('output')
      .evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    assert.equal(await result(), 'Start $x$')
    await draft.focus()
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Control+v')
    assert.equal(await result(), 'Start ')
    const plain = 'Start \\frac{a}{b} end'
    await p.keyboard.type('\\frac{a}{b} end')
    assert.equal(await result(), plain)
    const selectTex = () =>
      draft.evaluate((el) => {
        const text = el.firstChild
        document.getSelection().setBaseAndExtent(text, 17, text, 6)
      })
    await selectTex()
    await p.keyboard.type('$')
    await inline.waitFor()
    assert.equal(await result(), plain)
    await p.keyboard.type('+1')
    await p.keyboard.press('Escape')
    assert.equal(await result(), plain)
    assert.equal(await p.evaluate(() => getSelection().toString()), '\\frac{a}{b}')
    await p.keyboard.type('$')
    await p.keyboard.press('Enter')
    const wrapped = 'Start $\\frac{a}{b}$ end'
    assert.equal(await result(), wrapped)
    await p.keyboard.press('Control+z')
    assert.equal(await result(), plain)
    await p.keyboard.press('Control+Shift+z')
    assert.equal(await result(), wrapped)
    await p.keyboard.press('F2')
    await inline.waitFor()
    await p.keyboard.press('Shift+Enter')
    assert.equal(await result(), 'Start $$\\frac{a}{b}$$ end')
    await draft.locator('[data-display]').waitFor()
    await p.keyboard.press('F2')
    await p.keyboard.press('Shift+Enter')
    assert.equal(await result(), wrapped)
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Control+v')
    assert.equal(await result(), 'Start ')
    console.log('PASS selection conversion, cancel, undo, F2 editing and display toggle')
    console.log(
      'PASS inline typing, prose, editing, cancel, undo, redo, matrix, copy, deletion, click away',
    )
  }
  const query = f.locator('#query')
  const current = f.locator('#results [aria-selected="true"]')
  await click('Matrix')
  await click('Find a symbol')
  await query.fill('integral')
  assert.equal(await current.getAttribute('aria-label'), 'Integral')
  if (process.env.SHOTS) await snap('docs/search')
  await p.keyboard.press('ArrowDown')
  assert.equal(await current.getAttribute('aria-label'), 'Definite integral')
  await query.fill('no such command')
  assert.ok(await f.locator('#empty').isVisible())
  await p.keyboard.press('Enter')
  assert.equal(await val(), '')
  await p.keyboard.press('Escape')
  assert.ok(await f.locator('#matrix').isVisible())
  await p.keyboard.press('Control+f')
  await query.fill('π')
  await p.keyboard.press('Enter')
  assert.equal(await val(), '\\pi')
  await click('Find a symbol')
  await query.fill('less equal')
  await current.click()
  assert.match(await val(), /^\\pi\\leq?$/)
  await click('Clear expression')
  await click('Find a symbol')
  await query.fill('\\frac')
  assert.equal(await f.locator('#results [aria-label="Fraction"]').count(), 1)
  await p.keyboard.press('Enter')
  assert.ok(await f.locator('#insert').isDisabled())
  await p.keyboard.type('1')
  await p.keyboard.press('Tab')
  await p.keyboard.type('2')
  assert.equal(await val(), '\\frac12')
  await click('Clear expression')
  await click('Basic')
  assert.equal(await result(), 'Start ')
  console.log('PASS search by command, name, alias and glyph, keyboard, cancel, slots')
  await click('Fraction')
  assert.ok(await f.locator('#insert').isDisabled())
  await p.keyboard.type('x+1')
  await p.keyboard.press('Tab')
  await p.keyboard.type('2')
  assert.equal(await val(), '\\frac{x+1}{2}')
  await snap('panel')
  if (useRelease) {
    const panel = p.locator('[data-math-input-panel]')
    const drag = async (edge, x, y) => {
      const grip = await panel.locator('[data-resize="' + edge + '"]').boundingBox()
      await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
      await p.mouse.down()
      await p.mouse.move(grip.x + grip.width / 2 + x, grip.y + grip.height / 2 + y, { steps: 5 })
      await p.mouse.up()
    }
    const before = await panel.boundingBox()
    await drag('sw', -226, 72)
    const wider = await panel.boundingBox()
    assert.equal(wider.width, before.width + 226)
    assert.equal(wider.height, before.height + 72)
    assert.equal(
      await f
        .locator('#keys')
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
      6,
    )
    await drag('w', 300, 0)
    await drag('s', 0, -420)
    const small = await panel.boundingBox()
    assert.equal(small.width, 292)
    assert.equal(small.height, 400)
    assert.equal(await f.locator('body').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
    assert.ok(await f.locator('#insert').isVisible())
    await panel.locator('[data-resize="se"]').dblclick()
    assert.equal((await panel.boundingBox()).width, before.width)
    assert.equal((await panel.boundingBox()).height, before.height)
    await p.setViewportSize({ width: 340, height: 560 })
    await p.waitForFunction(() => document.querySelector('iframe').offsetWidth < 340)
    const smaller = await panel.boundingBox()
    assert.ok(
      smaller.x >= 0 &&
        smaller.y >= 0 &&
        smaller.width + smaller.x <= 340 &&
        smaller.height + smaller.y <= 560,
    )
    await p.setViewportSize({ width: 990, height: 840 })
    await p.waitForFunction(() => document.querySelector('iframe').offsetWidth === 354)
    assert.equal(await val(), '\\frac{x+1}{2}')
    console.log('PASS resize edges, corner, reset, window clamp, reflow and draft retention')
  }
  const sizes = await f
    .locator('body')
    .evaluate((el) =>
      ['#visual', '#insert', '#hint'].map((s) => getComputedStyle(el.querySelector(s)).fontSize),
    )
  assert.deepEqual(sizes, ['11px', '12.5px', '16px'])
  await p.evaluate(() => {
    document.documentElement.style.cssText =
      '--lh-prose-size:19px;--lh-accent:#ffbb33;--card:#123456'
  })
  await p.waitForFunction(
    () =>
      getComputedStyle(document.querySelector('iframe').contentDocument.querySelector('#hint'))
        .fontSize === '19px',
  )
  assert.equal(
    await f.locator('#workspace').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(18, 52, 86)',
  )
  await p.evaluate(() => document.documentElement.removeAttribute('style'))
  console.log('PASS live font sizes and palette')

  await click('Insert into answer')
  assert.equal(await result(), 'Start $\\frac{x+1}{2}$')
  assert.equal(await f.locator('#feedback').textContent(), 'Inserted into answer.')
  if (root) {
    await draft.focus()
    await p.keyboard.press('Control+z')
    assert.equal(await result(), 'Start ')
    await p.keyboard.press('Home')
    await p.keyboard.press('Shift+ArrowRight')
    await p.waitForTimeout(60)
    await click('Insert into answer')
    assert.equal(await result(), '$\\frac{x+1}{2}$tart ')
  }
  console.log('PASS fraction, insertion' + (root ? ', real PathInput undo and selection' : ''))
  await click('Clear expression')
  await click('Undo')
  assert.equal(await val(), '\\frac{x+1}{2}')
  await click('Redo')
  assert.equal(await val(), '')
  await p.keyboard.type('x/2')
  assert.equal(await val(), '\\frac{x}{2}')
  await click('Clear expression')
  await p.keyboard.type('sqrt')
  await p.keyboard.type('9')
  assert.equal(await val(), '\\sqrt9')
  await click('Clear expression')
  await click('Functions')
  await click('Cube root')
  await p.keyboard.type('27')
  assert.equal(await val(), '\\sqrt[3]{27}')
  await click('Clear expression')
  await click('Basic')
  await click('x')
  await click('Power')
  await click('2')
  assert.equal(await val(), 'x^2')
  await click('Clear expression')
  await click('Definite integral')
  for (const value of ['0', '1', 'x', 'x']) {
    await p.keyboard.type(value)
    if ((await val()).includes('placeholder')) await click('Next slot')
  }
  assert.equal(await val(), '\\int_0^1x\\,\\mathrm{dx}')
  await click('Clear expression')
  await click('Matrix')
  await click('Add matrix')
  for (const digit of '1234') {
    await p.keyboard.type(digit)
    if (digit !== '4') await p.keyboard.press('Tab')
  }
  const matrix = await val()
  assert.equal(matrix.replace(/\s/g, ''), '\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}')
  katex.renderToString(matrix)
  await click('Copy')
  await f.getByText('Copied to clipboard.').waitFor()
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '$' + matrix + '$')
  console.log('PASS editor undo, redo, matrix keyboard, clipboard')
  await click('LaTeX')
  await f.locator('#latex').fill('$$y=e_3^{-2t}$$')
  await click('Visual')
  assert.equal(await val(), 'y=e_3^{-2t}')
  await f.locator('#format').selectOption('display')
  await click('Copy')
  await f.getByText('Copied to clipboard.').waitFor()
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '$$\ny=e_3^{-2t}\n$$')
  await f.locator('#format').selectOption('bare')
  await click('Calculus')
  const prior = await result()
  await f.locator('#math').focus()
  await p.keyboard.press('Control+Enter')
  assert.equal((await result()).length, prior.length + 'y=e_3^{-2t}'.length)
  console.log('PASS Ctrl+Enter insertion')
  await p.evaluate(() => {
    document.documentElement.className = 'dark'
    ;(
      document.querySelector('[data-math-input-panel]') || document.querySelector('aside')
    ).style.width = '320px'
  })
  await snap('dark')
  for (const [id, name] of Object.entries(paths)) {
    await p.locator('#draft').evaluate((d, id) => (d.dataset.testid = id), id)
    await draft.focus()
    await p.keyboard.press('End')
    await p.waitForTimeout(40)
    const old = await result()
    await click('Insert into ' + name)
    assert.equal(await result(), old + 'y=e_3^{-2t}')
  }
  console.log('PASS LaTeX, display, raw, all destination selectors')
  await p.locator('#draft').evaluate((d) => (d.hidden = true))
  await p.waitForTimeout(710)
  assert.ok(await f.locator('#insert').isDisabled())
  for (const [name, , keys] of groups) {
    await click(name)
    const count = await f.locator('#keys button').count()
    assert.equal(count, keys.length)
    const overflow = await f.locator('body').evaluate((b) => b.scrollWidth - b.clientWidth)
    assert.equal(overflow, 0)
    for (let i = 0; i < count; i++) {
      const res = await f
        .locator('#keys button')
        .nth(i)
        .evaluate((b) => {
          const field = document.querySelector('#math')
          field.setValue('')
          b.click()
          return { value: field.value, errors: field.errors, wide: b.scrollWidth - b.clientWidth }
        })
      assert.ok(res.value, name + ' ' + keys[i].name)
      const tex = res.value.replaceAll('\\placeholder{}', '{x}')
      try {
        katex.renderToString(tex)
      } catch (e) {
        throw Error(name + ' ' + keys[i].name + ' ' + tex + ': ' + e.message)
      }
      assert.equal(res.errors.length, 0, keys[i].name)
      assert.ok(res.wide <= 3, keys[i].name)
    }
  }
  console.log(
    'PASS narrow layout and KaTeX parsing for ' +
      groups.reduce((n, g) => n + g[2].length, 0) +
      ' keypad buttons',
  )
  if (useRelease) {
    await p.getByRole('button', { name: 'Minimize Math Input' }).click()
    assert.ok(await p.locator('iframe').isHidden())
    await p.evaluate(() => openMath())
    assert.ok(await p.locator('iframe').isVisible())
    assert.equal(await p.locator('iframe').count(), 1)
    const header = p.locator('[data-math-input-panel] > div').first()
    const rect = await header.boundingBox()
    await p.mouse.move(rect.x + 45, rect.y + 20)
    await p.mouse.down()
    await p.mouse.move(100, 45, { steps: 5 })
    await p.mouse.up()
    assert.ok((await header.boundingBox()).x < 100)
    await p.getByRole('button', { name: 'Close Math Input' }).click()
    assert.equal(await p.locator('iframe').count(), 0)
    await p.evaluate(() => openMath())
    await f.locator('#math').waitFor()
    await p.evaluate(() => {
      window.testPath = '/chat/another-session'
    })
    await p.locator('iframe').waitFor({ state: 'detached' })
    await p.evaluate(() => openMath())
    await f.locator('#math').waitFor()
    await p.evaluate(() => manager.dispose())
    console.log('PASS minimize, single instance, drag, close, route change and plugin disable')
  } else
    await p.evaluate(() => {
      window.deactivate()
      controller.abort()
      window.dispose()
    })
  assert.equal(await p.locator('iframe').count(), 0)
  assert.equal(await draft.locator('[data-math-equation]').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS cleanup, no console errors or external requests')
} finally {
  await browser.close()
  server.close()
}
