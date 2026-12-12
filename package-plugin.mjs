import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { crc32, deflateRawSync } from 'node:zlib'
import assert from 'node:assert/strict'

const manifest = JSON.parse(readFileSync('dist/manifest.json'))
assert.equal(manifest.id, 'math-input')
assert.equal(manifest.version, JSON.parse(readFileSync('package.json')).version)
assert.equal(manifest.main, 'main.js')
assert.match(manifest.version, /^\d+\.\d+\.\d+$/)
const entries = [],
  directory = []
let offset = 0
for (const file of ['manifest.json', manifest.main]) {
  const name = Buffer.from(manifest.id + '/dist/' + file)
  const data = readFileSync('dist/' + file)
  const compressed = deflateRawSync(data, { level: 9 })
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(8, 8)
  local.writeUInt16LE(33, 12)
  local.writeUInt32LE(crc32(data), 14)
  local.writeUInt32LE(compressed.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50)
  central.writeUInt16LE(20, 4)
  local.copy(central, 6, 4)
  central.writeUInt32LE(offset, 42)
  directory.push(Buffer.concat([central, name]))
  entries.push(local, name, compressed)
  offset += local.length + name.length + compressed.length
}
const listing = Buffer.concat(directory)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50)
end.writeUInt16LE(directory.length, 8)
end.writeUInt16LE(directory.length, 10)
end.writeUInt32LE(listing.length, 12)
end.writeUInt32LE(offset, 16)
const zip = Buffer.concat([...entries, listing, end])
const filename = manifest.id + '-' + manifest.version + '.zip'
mkdirSync('releases', { recursive: true })
writeFileSync('releases/' + filename, zip)
const digest = createHash('sha256').update(zip).digest('hex')
writeFileSync('releases/' + filename + '.sha256', digest + '  ' + filename + '\n')
console.log(filename, digest)
