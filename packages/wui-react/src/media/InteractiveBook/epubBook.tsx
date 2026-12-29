import { createElement, Fragment, type ReactNode } from 'react'
import { sanitizeSvg } from '../../data-display/SvgPreview/sanitize'
import { readZip } from './bookZip'
import styles from './epubBook.module.less'

type Archive = Record<string, Uint8Array>
interface ManifestItem {
  path: string
  type: string
  fallback: string | null
  properties: string[]
}

const rasterTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'])
const svgType = 'image/svg+xml'
const htmlTypes = new Set(['application/xhtml+xml', 'text/html'])
const flowTags = new Set(
  'p div section article aside h1 h2 h3 h4 h5 h6 ol ul li dl dt dd blockquote strong b em i u s sub sup small span br hr pre code abbr cite q ruby rt rp figcaption table thead tbody tfoot tr th td'.split(
    ' '
  )
)
const omittedTags = new Set(
  'script style head title link meta base iframe object embed form audio video source track noscript'.split(' ')
)
const blockTags = new Set(
  'body article aside div figure section h1 h2 h3 h4 h5 h6 p ol ul li table blockquote pre'.split(' ')
)

// Resolve publication URLs against the *referring entry*, not the web application's URL.
function archivePath(from: string, href: string | null): string {
  if (!href) return ''
  const file = href.split(/[?#]/, 1)[0]
  if (!file || /^(?:[a-z][\w+.-]*:|\/)/i.test(file)) return ''
  const parts = from.split('/').slice(0, -1)
  for (const raw of file.split('/')) {
    let part: string
    try {
      part = decodeURIComponent(raw)
    } catch {
      return ''
    }
    if (/[\\/]/.test(part) || part.includes('\0')) return ''
    if (part === '..') {
      if (!parts.length) return ''
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

function textFile(files: Archive, path: string) {
  const data = files[path]
  if (!data) throw new Error(`EPUB 缺少文件：${path}`)
  const utf16le = (data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0x3c && data[1] === 0)
  const utf16be = (data[0] === 0xfe && data[1] === 0xff) || (data[0] === 0 && data[1] === 0x3c)
  return new TextDecoder(utf16le ? 'utf-16le' : utf16be ? 'utf-16be' : 'utf-8').decode(data)
}

function xml(source: string, path: string) {
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.getElementsByTagNameNS('*', 'parsererror').length) throw new Error(`EPUB 文档格式有误：${path}`)
  return doc
}

function chapterDocument(source: string): Document | DocumentFragment {
  const doc = new DOMParser().parseFromString(source, 'application/xhtml+xml')
  if (!doc.getElementsByTagNameNS('*', 'parsererror').length) return doc
  // Older books often use HTML entities or unclosed HTML tags. A template keeps
  // the fallback tree inert, including image requests, until we rebuild the flow.
  const template = document.createElement('template')
  template.innerHTML = source
  return template.content
}

function navigationLabels(files: Archive, item?: ManifestItem) {
  const labels = new Map<string, string>()
  if (!item || !files[item.path]) return labels
  const add = (href: string | null, text: string | null) => {
    const target = archivePath(item.path, href)
    if (target && text?.trim() && !labels.has(target)) labels.set(target, text.trim())
  }
  const source = textFile(files, item.path)
  if (item.type === 'application/x-dtbncx+xml') {
    const ncx = xml(source, item.path)
    for (const point of ncx.getElementsByTagNameNS('*', 'navPoint')) {
      add(
        point.querySelector('content')?.getAttribute('src') ?? null,
        point.querySelector('navLabel')?.textContent ?? null
      )
    }
  } else {
    const nav = Array.from(chapterDocument(source).querySelectorAll('nav')).find(
      (node) => node.getAttribute('epub:type')?.split(/\s+/).includes('toc') || node.getAttribute('role') === 'doc-toc'
    )
    for (const link of nav?.querySelectorAll('a[href]') ?? []) add(link.getAttribute('href'), link.textContent)
  }
  return labels
}

// The paginator treats a React component as a single unit. Its image and caption
// therefore move or scale together, even if there is only a line left on a page.
function EpubFigure({ children }: { children?: ReactNode }) {
  return <figure>{children}</figure>
}

function imageAttributes(node: Element) {
  const length = (name: string) => {
    const value = node.getAttribute(name)
    return value && /^\d+(\.\d+)?(?:px|%|em|rem)?$/.test(value) ? value : undefined
  }
  return {
    alt: node.getAttribute('alt') ?? node.querySelector('title')?.textContent ?? '',
    width: length('width'),
    height: length('height'),
  }
}

function svgImageHref(svg: Element) {
  // Fixed-layout EPUBs frequently wrap a single raster in a viewport-sized SVG.
  const images = svg.querySelectorAll('image')
  if (images.length !== 1 || svg.querySelector('text, path, rect, circle, polygon, line, use')) return null
  return images[0].getAttribute('href') ?? images[0].getAttribute('xlink:href')
}

function renderChapter(
  root: ParentNode,
  path: string,
  imageUrl: (path: string) => string | undefined,
  vectorUrl: (svg: string) => string | undefined
) {
  const image = (element: Element, href: string | null, key: number) => {
    const embedded = href && /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[\da-z+/=\s]+$/i.test(href)
    const src = embedded ? href : imageUrl(archivePath(path, href))
    const attrs = imageAttributes(element)
    return src ? <img key={key} {...attrs} src={src} /> : attrs.alt
  }
  const render = (node: Node, key: number): ReactNode => {
    if (node.nodeType === 3 || node.nodeType === 4) {
      const text = node.textContent
      // Source indentation around block elements takes no space in the browser.
      // Counting it as page content could produce a blank page before a tall figure.
      if (!text?.trim() && !node.parentElement?.closest('pre')) {
        const nextToBlock = [node.previousSibling, node.nextSibling].some((sibling) =>
          sibling instanceof Element
            ? blockTags.has(sibling.localName)
            : !sibling && blockTags.has(node.parentElement?.localName ?? '')
        )
        if (nextToBlock) return null
      }
      return text
    }
    if (node.nodeType !== 1) return null
    const el = node as Element
    const name = el.localName.toLowerCase()
    if (omittedTags.has(name) || el.hasAttribute('hidden')) return null
    if (name === 'img') return image(el, el.getAttribute('src'), key)
    if (name === 'svg') {
      const href = svgImageHref(el)
      if (href) return image(el, href, key)
      const src = vectorUrl(new XMLSerializer().serializeToString(el))
      return src ? <img key={key} src={src} alt={el.querySelector('title')?.textContent ?? ''} /> : null
    }
    const children = Array.from(el.childNodes, render)
    if (name === 'figure') return <EpubFigure key={key}>{children}</EpubFigure>
    if (!flowTags.has(name)) return <Fragment key={key}>{children}</Fragment>
    const lang = el.getAttribute('lang') ?? el.getAttribute('xml:lang') ?? undefined
    const direction = el.getAttribute('dir')
    const dir = direction && ['ltr', 'rtl', 'auto'].includes(direction) ? direction : undefined
    const props = { key, lang, dir }
    return name === 'br' || name === 'hr' ? createElement(name, props) : createElement(name, props, children)
  }
  const body = root instanceof Element ? root : null
  const lang = body?.getAttribute('lang') ?? body?.ownerDocument.documentElement.getAttribute('lang') ?? undefined
  const dir = body?.getAttribute('dir') ?? body?.ownerDocument.documentElement.getAttribute('dir')
  return (
    <div className={styles.chapter} lang={lang} dir={dir === 'rtl' || dir === 'ltr' ? dir : undefined}>
      {Array.from(root.childNodes, render)}
    </div>
  )
}

export async function readEpub(bytes: Uint8Array, signal?: AbortSignal) {
  const files = await readZip(bytes, signal)
  signal?.throwIfAborted()
  const container = xml(textFile(files, 'META-INF/container.xml'), 'META-INF/container.xml')
  const rootfiles = Array.from(container.getElementsByTagNameNS('*', 'rootfile'))
  const rootfile =
    rootfiles.find((el) => el.getAttribute('media-type') === 'application/oebps-package+xml') ?? rootfiles[0]
  const opfPath = archivePath('', rootfile?.getAttribute('full-path') ?? null)
  if (!opfPath) throw new Error('EPUB 缺少有效的包文档路径。')
  const opf = xml(textFile(files, opfPath), opfPath)
  const manifest = new Map<string, ManifestItem>()
  for (const el of opf.getElementsByTagNameNS('*', 'item')) {
    const id = el.getAttribute('id')
    if (id)
      manifest.set(id, {
        path: archivePath(opfPath, el.getAttribute('href')),
        type: el.getAttribute('media-type')?.toLowerCase() ?? '',
        fallback: el.getAttribute('fallback'),
        properties: (el.getAttribute('properties') ?? '').split(/\s+/),
      })
  }
  const spine = opf.getElementsByTagNameNS('*', 'spine')[0]
  if (!spine) throw new Error('EPUB 缺少阅读顺序（spine）。')
  const items = [...manifest.values()]
  const byPath = new Map(items.map((item) => [item.path, item]))
  const nav = items.find((item) => item.properties.includes('nav')) ?? manifest.get(spine.getAttribute('toc') ?? '')
  const labels = navigationLabels(files, nav)
  const encrypted = new Set<string>()
  if (files['META-INF/encryption.xml']) {
    const encryption = xml(textFile(files, 'META-INF/encryption.xml'), 'META-INF/encryption.xml')
    for (const ref of encryption.getElementsByTagNameNS('*', 'CipherReference'))
      encrypted.add(archivePath('', ref.getAttribute('URI')))
  }
  const checkReadable = (path: string) => {
    if (encrypted.has(path)) throw new Error('此 EPUB 的正文或插图已加密，无法读取。')
  }
  const urls = new Set<string>()
  const addBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob)
    urls.add(url)
    return url
  }
  const dispose = () => {
    for (const url of urls) URL.revokeObjectURL(url)
    urls.clear()
  }
  const vectorUrl = (source: string) => {
    const safe = sanitizeSvg(source)
    return safe ? addBlob(new Blob([safe], { type: svgType })) : undefined
  }
  const images = new Map<string, string>()
  const imageUrl = (path: string) => {
    checkReadable(path)
    const data = files[path]
    const type = byPath.get(path)?.type
    if (!data || !type) return undefined
    if (!images.has(path)) {
      let url: string | undefined
      if (type === svgType) {
        const source = textFile(files, path)
        const href = svgImageHref(xml(source, path).documentElement)
        const rasterPath = archivePath(path, href)
        // Browser SVG images cannot load sibling files from the archive.
        url = rasterTypes.has(byPath.get(rasterPath)?.type ?? '') ? imageUrl(rasterPath) : vectorUrl(source)
      } else if (rasterTypes.has(type)) {
        url = addBlob(new Blob([new Uint8Array(data)], { type }))
      }
      if (url) images.set(path, url)
    }
    return images.get(path)
  }
  try {
    const chapters: { title?: string; content: ReactNode }[] = []
    let started = performance.now()
    for (const ref of spine.getElementsByTagNameNS('*', 'itemref')) {
      if (performance.now() - started > 16) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
        signal?.throwIfAborted()
        started = performance.now()
      }
      if (ref.getAttribute('linear') === 'no') continue
      const id = ref.getAttribute('idref') ?? ''
      let item = manifest.get(id)
      const seen = new Set<ManifestItem>()
      while (item && !htmlTypes.has(item.type) && item.type !== svgType && !rasterTypes.has(item.type)) {
        seen.add(item)
        item = manifest.get(item.fallback ?? '')
        if (item && seen.has(item)) throw new Error(`EPUB 章节资源循环引用：${id}`)
      }
      if (!item?.path) throw new Error(`EPUB 章节资源缺失或格式不受支持：${id}`)
      checkReadable(item.path)
      if (!htmlTypes.has(item.type)) {
        const src = imageUrl(item.path)
        if (!src) throw new Error(`EPUB 插图无法读取：${item.path}`)
        chapters.push({
          title: labels.get(item.path),
          content: (
            <div className={styles.chapter}>
              <img src={src} alt="" />
            </div>
          ),
        })
        continue
      }
      const doc = chapterDocument(textFile(files, item.path))
      const body = doc.querySelector('body') ?? doc
      const title =
        labels.get(item.path) ??
        body.querySelector('h1, h2, h3')?.textContent?.trim() ??
        doc.querySelector('title')?.textContent?.trim()
      chapters.push({ title, content: renderChapter(body, item.path, imageUrl, vectorUrl) })
    }
    if (!chapters.length) throw new Error('EPUB 中没有可阅读的章节。')
    const metadata = opf.getElementsByTagNameNS('*', 'metadata')[0]
    const title = metadata?.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim()
    const author = metadata?.getElementsByTagNameNS('*', 'creator')[0]?.textContent?.trim()
    return { chapters, title, author, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
