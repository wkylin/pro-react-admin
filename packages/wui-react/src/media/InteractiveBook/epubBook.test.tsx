import { render } from '@testing-library/react'
import { strToU8, zipSync } from 'fflate'
import { createContentTree, sliceContent } from './bookPagination'
import { readEpub } from './epubBook'

const container = '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>'
const chapter = (body: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>正文</title></head><body>${body}</body></html>`
const mixed = chapter(
  '<p>日出时<strong>出发</strong>。</p><figure><img alt="航图" src="../art/tide%20chart.png"/><figcaption>图一：潮汐</figcaption></figure><p>日落返航。</p>'
)
const picture = '<item id="img" href="art/tide%20chart.png" media-type="image/png"/>'
const items =
  '<item id="one" href="ch/one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="ch/two.xhtml" media-type="application/xhtml+xml"/>'
function publication(extraItems: string, body: string, resources: Record<string, string> = {}, spineAttributes = '') {
  const opf = `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>潮汐</dc:title><dc:creator>阿潮</dc:creator></metadata><manifest>${items}${picture}${extraItems}</manifest><spine ${spineAttributes}>${body}</spine></package>`
  const files = {
    'META-INF/container.xml': container,
    'OPS/book.opf': opf,
    'OPS/ch/one.xhtml': mixed,
    'OPS/ch/two.xhtml': chapter('<h2>后记</h2>'),
    'OPS/art/tide chart.png': 'image bytes',
    ...resources,
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strToU8(data)])))
}

const createURL = jest.fn<string, [Blob]>()
const revokeURL = jest.fn()
beforeEach(() => {
  createURL.mockReset().mockImplementation(() => `blob:illustration-${createURL.mock.calls.length}`)
  revokeURL.mockReset()
  Object.defineProperties(URL, {
    createObjectURL: { configurable: true, value: createURL },
    revokeObjectURL: { configurable: true, value: revokeURL },
  })
})

test('follows the EPUB 3 spine, resolves relative artwork, and keeps mixed text, illustration and caption in order', async () => {
  const nav =
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="../ch/one.xhtml#opening">启航</a></li></ol></nav></body></html>'
  const epub = await readEpub(
    publication(
      '<item id="nav" properties="nav" media-type="application/xhtml+xml" href="toc/nav.xhtml"/>',
      '<itemref idref="two"/><itemref idref="one"/><itemref idref="nav" linear="no"/>',
      { 'OPS/toc/nav.xhtml': nav }
    )
  )
  expect([epub.title, epub.author]).toEqual(['潮汐', '阿潮'])
  expect(epub.chapters.map((c) => c.title)).toEqual(['后记', '启航'])
  const { container } = render(epub.chapters[1].content)
  const blocks = Array.from(container.firstElementChild!.children)
  expect(blocks.map((el) => el.tagName)).toEqual(['P', 'FIGURE', 'P'])
  expect(blocks[0].querySelector('strong')).toHaveTextContent('出发')
  expect(blocks[1].querySelector('img')).toHaveAttribute('src', 'blob:illustration-1')
  expect(blocks[1].querySelector('figcaption')).toHaveTextContent('图一：潮汐')
  expect(blocks[2]).toHaveTextContent('日落返航')
  expect(createURL.mock.calls[0][0].type).toBe('image/png')

  // A page break before the figure should put the complete figure in one slice.
  const tree = createContentTree(epub.chapters[1].content)
  const start = Array.from('日出时出发。').length
  const { container: slice } = render(sliceContent(tree, start, start + 1))
  expect(slice.querySelector('figure img')).toHaveAttribute('alt', '航图')
  expect(slice.querySelector('figcaption')).toHaveTextContent('图一：潮汐')
  epub.dispose()
  epub.dispose()
  expect(revokeURL.mock.calls).toEqual([['blob:illustration-1']])
})

test('reads EPUB 2 NCX chapter names and older HTML markup while exposing only static flow', async () => {
  const nav =
    '<ncx><navMap><navPoint><navLabel><text>章节一</text></navLabel><content src="ch/one.xhtml#part"/></navPoint></navMap></ncx>'
  const html = chapter(
    '<p dir="rtl">A&nbsp;B <em>note</em><img src="https://example.com/image.png" alt="远程插图"><img src="../art/tide%20chart.png"><img src="../art/tide%20chart.png"></p><script>inactive</script><style>body{color:red}</style>'
  )
  const epub = await readEpub(
    publication(
      '<item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
      '<itemref idref="one"/>',
      { 'OPS/ch/one.xhtml': html, 'OPS/toc.ncx': nav },
      'toc="toc"'
    )
  )
  const { container } = render(epub.chapters[0].content)
  expect(epub.chapters[0].title).toBe('章节一')
  expect(container.querySelector('p')).toHaveAttribute('dir', 'rtl')
  expect(container.querySelector('p')).toHaveTextContent('A B note远程插图')
  expect(container.querySelectorAll('img')).toHaveLength(2)
  expect(createURL).toHaveBeenCalledTimes(1)
  expect(container.querySelector('script,style')).toBeNull()
  epub.dispose()
})

test('cleans up extracted images when a later spine item cannot be loaded', async () => {
  await expect(readEpub(publication('', '<itemref idref="one"/><itemref idref="missing"/>'))).rejects.toThrow('missing')
  expect(revokeURL.mock.calls).toEqual([['blob:illustration-1']])
})

test('resolves a full-page SVG raster wrapper into its local illustration', async () => {
  const epub = await readEpub(
    publication('<item id="cover" href="images/cover.svg" media-type="image/svg+xml"/>', '<itemref idref="cover"/>', {
      'OPS/images/cover.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="../art/tide%20chart.png"/></svg>',
    })
  )
  const { container } = render(epub.chapters[0].content)
  expect(container.querySelector('img')).toHaveAttribute('src', 'blob:illustration-1')
  expect(createURL.mock.calls[0][0].type).toBe('image/png')
  epub.dispose()
})

test('leaves obfuscated fonts alone and reports encrypted chapter content', async () => {
  const encrypted = (path: string) =>
    `<encryption><EncryptedData><CipherData><CipherReference URI="${path}"/></CipherData></EncryptedData></encryption>`
  const source = (path: string) =>
    publication('', '<itemref idref="one"/>', { 'META-INF/encryption.xml': encrypted(path) })
  const epub = await readEpub(source('OPS/fonts/body.ttf'))
  epub.dispose()
  await expect(readEpub(source('OPS/ch/one.xhtml'))).rejects.toThrow('已加密')
})

test('rejects unreadable or cancelled archives', async () => {
  await expect(readEpub(zipSync({ mimetype: strToU8('application/epub+zip') }))).rejects.toThrow('container.xml')
  const controller = new AbortController()
  controller.abort()
  await expect(readEpub(new Uint8Array(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
