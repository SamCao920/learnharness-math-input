import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const path = process.env.LEARNHARNESS
if (!path || !process.argv[2]) throw Error('Set LEARNHARNESS to the checkout and pass the ZIP path.')
const load = (relative) => import(pathToFileURL(resolve(path, relative)))
const { readCommunityPluginZip } = await load('src/server/community-plugin-zip.ts')
const { parsePluginManifest } = await load('src/core/plugins.ts')
const files = readCommunityPluginZip(readFileSync(process.argv[2]), 'math-input')
const manifest = parsePluginManifest(
  JSON.parse(files.get('manifest.json').toString()),
  'math-input',
  '0.8.0',
)
assert.equal(manifest.version, JSON.parse(readFileSync('package.json')).version)
assert.deepEqual(files.get(manifest.main), readFileSync('dist/main.js'))
console.log('PASS package and manifest', manifest.version)
