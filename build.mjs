import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, lstatSync, rmSync } from 'node:fs'
const read = (p) => readFileSync(p, 'utf8')
const ml = 'node_modules/mathlive/'
const embed = (name) =>
  read(ml + name).replace(
    /url\(fonts\/([\w-]+\.woff2)\)/g,
    (_, file) =>
      'url(data:font/woff2;base64,' + readFileSync(ml + 'fonts/' + file).toString('base64') + ')',
  )
const css = embed('mathlive-static.css')
const editor = await build({
  entryPoints: ['src/editor.js'],
  bundle: true,
  write: false,
  minify: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
})
const page = read('src/editor.html')
  .replace('/*STYLES*/', () => css + '\n' + read('src/editor.css'))
  .replace('/*EDITOR*/', () => editor.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
const license =
  read('LICENSE') +
  '\n\nMathLive\n' +
  read(ml + 'LICENSE.txt') +
  '\nKaTeX fonts\n' +
  read('node_modules/katex/LICENSE')
const main = (
  await build({
    entryPoints: ['src/main.js'],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    write: false,
    target: 'es2022',
    minify: true,
    legalComments: 'inline',
    define: {
      MATH_INPUT_DOCUMENT: JSON.stringify(page),
      MATH_FONTS: JSON.stringify(embed('mathlive-fonts.css')),
      MATH_STYLES: JSON.stringify(
        read('node_modules/katex/dist/katex.min.css').replace(/@font-face\{[^}]*\}/g, '') +
          read('src/inline.css'),
      ),
    },
  })
).outputFiles[0].text
if (
  lstatSync('dist', { throwIfNoEntry: false })?.isSymbolicLink() ||
  lstatSync('dist/data', { throwIfNoEntry: false })
)
  throw Error('Unsafe dist path')
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist')
writeFileSync('dist/manifest.json', read('src/manifest.json'))
writeFileSync('dist/main.js', '/*\n' + license + '*/\n' + main)
if (process.argv.includes('--preview'))
  writeFileSync(
    'Math-Input.html',
    '<!doctype html>\n<!--\n' + license + '-->\n' + page.replace('<!doctype html>', ''),
  )
