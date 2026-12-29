import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import { loadComic } from '../packages/wui-react/src/media/InteractiveBook/comicArchive.ts'

const bookRequire = createRequire(new URL('../packages/wui-react/package.json', import.meta.url))
const { strToU8, zipSync } = bookRequire('fflate')

const fixtureDir = new URL('../apps/showcase/src/assets/books/', import.meta.url)

test('compressed RAR5 and ZIP comics render the same three original PNG pages in natural order', async () => {
  const cbz = await readFile(new URL('tide-log.cbz', fixtureDir))
  const cbr = await readFile(new URL('tide-log.cbr', fixtureDir))
  const [zipPages, rarPages] = await Promise.all([loadComic(cbz, 'cbz'), loadComic(cbr, 'cbr')])
  assert.equal(zipPages.length, 3)
  assert.equal(rarPages.length, 3)
  for (const [i, image] of rarPages.entries()) {
    assert.equal(image.type, 'image/png')
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), new Uint8Array(await zipPages[i].arrayBuffer()))
  }
})

test('comic pages follow natural filename order and ignore hidden files and metadata', async () => {
  const archive = zipSync({
    'pages/10.JPEG': strToU8('ten'),
    'pages/.notes.png': strToU8('hidden'),
    'pages/2.png': strToU8('two'),
    '__MACOSX/pages/._1.png': strToU8('junk'),
    'ComicInfo.xml': strToU8('metadata'),
    'pages/1.webp': strToU8('one'),
  })
  const pages = await loadComic(archive, 'cbz')
  assert.deepEqual(await Promise.all(pages.map((page) => page.text())), ['one', 'two', 'ten'])
  assert.deepEqual(
    pages.map((page) => page.type),
    ['image/webp', 'image/png', 'image/jpeg']
  )
})

test('empty, invalid or cancelled comics do not become an empty book', async () => {
  await assert.rejects(loadComic(zipSync({ 'ComicInfo.xml': strToU8('metadata') }), 'cbz'), /图片/)
  await assert.rejects(loadComic(strToU8('not an archive'), 'cbr'), /RAR/i)
  const abort = new AbortController()
  abort.abort()
  await assert.rejects(loadComic(new Uint8Array(), 'cbr', abort.signal), { name: 'AbortError' })
})
