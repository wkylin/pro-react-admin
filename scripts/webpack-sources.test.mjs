import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const webpackRequire = createRequire(require.resolve('webpack/package.json'))
const { RawSource } = webpackRequire('webpack-sources')

test('webpack can measure a buffer source after its cached copies are cleared', () => {
  const text = 'Webpack 源码缓存'
  const source = new RawSource(Buffer.from(text), true)
  assert.equal(source.source(), text)
  source.clearCache()
  assert.equal(source.size(), Buffer.byteLength(text))
  assert.equal(source.source(), text)
})

test('clearing cached source representations preserves non-UTF-8 bytes', () => {
  const bytes = Buffer.from([0xff, 0xfe, 0x61, 0x80])
  const source = new RawSource(bytes, true)
  source.source()
  source.clearCache()
  assert.equal(source.size(), bytes.length)
  assert.deepEqual(source.buffer(), bytes)
})
