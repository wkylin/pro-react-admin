import { useImperativeHandle, type ComponentProps } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type PageFlipRenderer from './PageFlipRenderer'
import type { HardcoverScene } from './HardcoverScene'

let flipProps: ComponentProps<typeof PageFlipRenderer>
let meshProps: ComponentProps<typeof HardcoverScene>
let requestedPage = 0
const closeCalls = jest.fn()
const stopCalls = jest.fn()
let enginePageOverride: number | null = null

jest.mock('./PageFlipRenderer', () => ({
  __esModule: true,
  default: function MockPageFlipRenderer(props: ComponentProps<typeof PageFlipRenderer>) {
    flipProps = props
    useImperativeHandle(props.ref, () => ({
      next: () => props.onTurning(true),
      previous: () => props.onTurning(true),
      close: () => {
        closeCalls()
        requestedPage = 0
        props.onTurning(true)
      },
      stop: () => {
        stopCalls()
        props.onTurning(false)
      },
      goTo: (page: number, animate = true) => {
        requestedPage = page
        if (animate) props.onTurning(true)
        else {
          props.onFlip(page)
          props.onTurning(false)
        }
      },
      getPage: () => enginePageOverride ?? props.startPage,
    }))
    return null
  },
}))
jest.mock('./hardcoverEngine', () => ({
  loadHardcoverEngine: async () => ({
    HardcoverScene: (props: ComponentProps<typeof HardcoverScene>) => {
      meshProps = props
      return <div data-testid="hardcover" data-active={props.active} data-yaw={props.yaw} />
    },
  }),
}))
// jsdom has no text layout. Exercise the component/engine contract with one measured slice per source.
jest.mock('./bookPagination', () => {
  const actual = jest.requireActual('./bookPagination')
  return {
    ...actual,
    useBookPagination: (sources: Array<{ key: string; content: React.ReactNode }>) => ({
      parts: Object.fromEntries(
        sources.map((source) => [
          source.key,
          [{ start: 0, end: actual.createContentTree(source.content).end, content: source.content, scale: 1 }],
        ])
      ),
      measurement: null,
      ready: true,
    }),
  }
})
const InteractiveBook = require('./index').default
const pages = [
  { title: '第一章', content: <p>第一页</p>, backContent: <p>第二页</p> },
  { title: '第二章', content: <p>第三页</p>, backContent: <p>第四页</p> },
]

beforeEach(() => {
  closeCalls.mockClear()
  stopCalls.mockClear()
  enginePageOverride = null
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  window.matchMedia = jest
    .fn()
    .mockImplementation(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => jest.restoreAllMocks())

function finishFlip(page: number) {
  act(() => {
    flipProps.onFlip(page)
    flipProps.onTurning(false)
  })
}

test('a closed preview can delegate opening to a reader without opening in place', async () => {
  const onOpenRequest = jest.fn()
  render(<InteractiveBook coverImage="/cover.png" pages={pages} open={false} onOpenRequest={onOpenRequest} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.click(screen.getByRole('button', { name: /点击打开/ }))
  expect(onOpenRequest).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[data-book-open]')).toHaveAttribute('data-book-open', 'false')
})

test('an external close dismisses a reader already returned from the back to the front cover', async () => {
  const onClose = jest.fn()
  const props = { coverImage: '/cover.png', pages, onClose }
  const book = render(<InteractiveBook {...props} open />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.length - 1)
  act(() => meshProps.onReady?.())
  fireEvent.click(screen.getByRole('button', { name: '翻到封面' }))
  act(() => meshProps.onTurnComplete?.())
  act(() => {
    flipProps.onTurning(false)
    meshProps.onReady?.()
  })
  await waitFor(() => expect(document.querySelector('[data-book-view]')).toHaveAttribute('data-book-view', 'front'))
  expect(onClose).not.toHaveBeenCalled()
  book.rerender(<InteractiveBook {...props} open={false} />)
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(closeCalls).not.toHaveBeenCalled()
})

test('preview angle buttons can be hidden while the configured rotatable cover remains available', async () => {
  render(<InteractiveBook pages={pages} showViewControls={false} tilt={4} rotation={32} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  expect(screen.queryByRole('navigation', { name: '书本 3D 视角' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /拖动旋转封面/ })).toBeVisible()
  expect(meshProps.pitch).toBe(4)
  expect(meshProps.yaw).toBe(-32)
})

test('a controlled closed preview does not report closing on mount', async () => {
  const onClose = jest.fn()
  render(<InteractiveBook coverImage="/cover.png" pages={pages} open={false} onClose={onClose} />)
  await screen.findByTestId('hardcover')
  expect(onClose).not.toHaveBeenCalled()
})

test('a book without readable content does not remain busy preparing a preview', async () => {
  const { container } = render(<InteractiveBook />)
  expect(screen.getByText('暂无内容')).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  await waitFor(() => expect(container.querySelector('[data-interactive-book]')).toHaveAttribute('aria-busy', 'false'))
})

test('custom preparation feedback stays accessible until the complete preview is ready', async () => {
  const { container } = render(<InteractiveBook pages={pages} loadingContent={<p role="status">正在准备阅读器…</p>} />)
  await screen.findByTestId('hardcover')
  expect(screen.getByRole('status')).toHaveTextContent('正在准备阅读器…')
  expect(container.querySelector('[data-interactive-book]')).toHaveAttribute('aria-busy', 'true')
  act(() => meshProps.onReady?.())
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(container.querySelector('[data-interactive-book]')).toHaveAttribute('aria-busy', 'false')
})

test('closing stays at the prepared front pose without a second preview rotation', async () => {
  const onClose = jest.fn()
  render(<InteractiveBook coverImage="/cover.png" pages={pages} mode="double" defaultOpen onClose={onClose} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  finishFlip(1)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'false')
  expect(meshProps.yaw).toBe(0)

  fireEvent.click(screen.getByTitle('合上书籍'))
  act(() => meshProps.onReady?.())
  expect(requestedPage).toBe(0)
  finishFlip(0)
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'true')
  expect(meshProps.yaw).toBe(0)
  // The already prepared renderer remains ready through the handoff.
  expect(screen.getByRole('button', { name: /点击打开/ })).toBeInTheDocument()
  await waitFor(() => expect(meshProps.yaw).toBe(0))
  expect(meshProps.pitch).toBe(0)
})

test('repeated close requests do not cancel the active closing animation', async () => {
  render(<InteractiveBook coverImage="/cover.png" pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.click(screen.getByTitle('合上书籍'))
  act(() => meshProps.onReady?.())
  fireEvent.keyDown(window, { key: 'Escape' })
  fireEvent.keyDown(window, { key: 'Escape' })
  fireEvent.keyDown(window, { key: 'End' })
  expect(requestedPage).toBe(0)
  expect(closeCalls).toHaveBeenCalledTimes(1)
  expect(stopCalls).toHaveBeenCalledTimes(1)
})

test.each([false, true])('closing during opening reaches the front (controlled: %s)', async (controlled) => {
  const onClose = jest.fn()
  const props = { coverImage: '/cover.png', pages, onClose }
  const book = render(<InteractiveBook {...props} open={controlled ? false : undefined} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  enginePageOverride = 0
  if (controlled) book.rerender(<InteractiveBook {...props} open />)
  else fireEvent.click(screen.getByRole('button', { name: /点击打开/ }))
  if (controlled) book.rerender(<InteractiveBook {...props} open={false} />)
  else fireEvent.keyDown(window, { key: 'Escape' })
  expect(closeCalls).toHaveBeenCalledTimes(1)
  expect(stopCalls).not.toHaveBeenCalled()
  finishFlip(0)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('closing from the back requests a fresh front snapshot before turning', async () => {
  const props = { coverImage: '/cover.png', pages, mode: 'double' as const, defaultOpen: true }
  const book = render(<InteractiveBook {...props} />)
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  act(() => meshProps.onReady?.())
  finishFlip(back)
  book.rerender(<InteractiveBook {...props} bookTitle="更新封面" />)
  act(() => meshProps.onPending?.())
  act(() => meshProps.onReady?.())
  fireEvent.click(screen.getByTitle('合上书籍'))
  expect(meshProps.captureFrontCover).toBe(true)
  expect(meshProps.captureBackCover).toBe(false)
  expect(closeCalls).not.toHaveBeenCalled()
  const bleed = Math.ceil(Math.max(90, meshProps.height * 0.3))
  const snapshot = {
    src: 'data:image/png;base64,ZnJlc2g=',
    width: meshProps.viewportWidth,
    height: meshProps.height + 2 * bleed,
    left: (meshProps.width - meshProps.viewportWidth) / 2,
    top: -bleed,
  }
  act(() => meshProps.onReady?.(snapshot))
  expect(closeCalls).toHaveBeenCalledTimes(1)
  const face = render(flipProps.pages[0].content)
  expect(face.container.querySelector('[data-book-front-snapshot]')).toHaveAttribute('src', snapshot.src)
})

test('a book initially closed starts at its final angle without a flat-cover flash', async () => {
  render(<InteractiveBook coverImage="/cover.png" pages={pages} mode="double" />)
  await screen.findByTestId('hardcover')
  expect(meshProps.yaw).toBe(-24)
  expect(meshProps.pitch).toBe(4)
})

test('reopening the back cover immediately hides and retains the prepared 3D surface', async () => {
  render(<InteractiveBook coverImage="/cover.png" pages={pages} mode="double" defaultOpen />)
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  act(() => meshProps.onReady?.())
  finishFlip(back)
  expect(meshProps.yaw).toBe(180)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'true')

  fireEvent.click(screen.getByRole('button', { name: /点击返回.*末页/ }))
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'false')
  finishFlip(back - 2)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'false')
})

test('the turning back cover reuses its prepared 3D appearance through closing and reopening', async () => {
  render(<InteractiveBook coverImage="/cover.png" pages={pages} mode="double" defaultOpen />)
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  expect(meshProps.captureBackCover).toBe(true)
  const bleed = Math.ceil(Math.max(90, meshProps.height * 0.3))
  const snapshot = {
    src: 'data:image/png;base64,cHJldmlldw==',
    width: meshProps.viewportWidth,
    height: meshProps.height + 2 * bleed,
    left: (meshProps.width - meshProps.viewportWidth) / 2,
    top: -bleed,
  }
  act(() => meshProps.onReady?.(snapshot))
  const face = render(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
  finishFlip(back)
  face.rerender(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
  fireEvent.click(screen.getByRole('button', { name: /点击返回.*末页/ }))
  face.rerender(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
  finishFlip(back - 2)
  act(() => meshProps.onFailure?.())
  face.rerender(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).not.toBeInTheDocument()
  expect(face.container.querySelector('[data-book-cover-finish]')).toBeInTheDocument()
})

test('a closed back keeps preparing fresh snapshots before reopening after appearance changes', async () => {
  const book = render(<InteractiveBook coverImage="/cover.png" pages={pages} mode="double" defaultOpen />)
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  act(() => meshProps.onReady?.())
  finishFlip(back)
  book.rerender(
    <InteractiveBook coverImage="/cover.png" pages={pages} mode="double" defaultOpen backCoverColor="#851b25" />
  )
  expect(meshProps.captureBackCover).toBe(true)
  act(() => meshProps.onPending?.())
  expect(screen.queryByRole('button', { name: /点击返回.*末页/ })).not.toBeInTheDocument()
  const bleed = Math.ceil(Math.max(90, meshProps.height * 0.3))
  const snapshot = {
    src: 'data:image/png;base64,dXBkYXRlZA==',
    width: meshProps.viewportWidth,
    height: meshProps.height + 2 * bleed,
    left: (meshProps.width - meshProps.viewportWidth) / 2,
    top: -bleed,
  }
  act(() => meshProps.onReady?.(snapshot))
  fireEvent.click(screen.getByRole('button', { name: /点击返回.*末页/ }))
  const face = render(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
})

test('opens through the book preliminaries before contents and preserves chapter page targets', async () => {
  render(<InteractiveBook coverImage="/cover.png" bookTitle="山海之间" pages={pages} mode="double" defaultOpen />)
  await screen.findByTestId('hardcover')
  expect(flipProps.pages.slice(1, 8).map((page) => page.key)).toEqual([
    'inner-cover',
    'endpaper',
    'half-title',
    'frontispiece',
    'title',
    'copyright',
    'preface',
  ])
  expect(flipProps.startPage).toBe(1)
  expect(flipProps.pages[8].key).toBe('contents-0')
  expect(flipProps.pages[9].key).toBe('page-0')
  const contents = flipProps.pages.find((page) => page.key === 'contents-0')!
  render(contents.content)
  fireEvent.click(screen.getByRole('button', { name: '跳转至第 3 页：第二章' }))
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'page-2'))
  expect(flipProps.pages.findIndex((page) => page.key === 'page-0') % 2).toBe(1)
})

test('front and back matter do not report body-page changes', async () => {
  const onPageChange = jest.fn()
  render(<InteractiveBook coverImage="/cover.png" pages={pages} defaultOpen onPageChange={onPageChange} />)
  await screen.findByTestId('hardcover')
  finishFlip(3)
  expect(onPageChange).not.toHaveBeenCalled()
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'page-2'))
  expect(onPageChange).toHaveBeenLastCalledWith(1)
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'colophon'))
  expect(onPageChange).toHaveBeenCalledTimes(1)
})

test('publication pages reuse existing cover data and omit absent publication facts', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      bookTitle="山海之间"
      bookAuthor="林舟"
      coverPublisher="山海书局"
      pages={pages}
      defaultOpen
    />
  )
  await screen.findByTestId('hardcover')
  const copyright = within(render(flipProps.pages.find((page) => page.key === 'copyright')!.content).container)
  expect(copyright.getAllByText('山海之间').length).toBeGreaterThan(0)
  expect(copyright.getByText('林舟')).toBeInTheDocument()
  expect(copyright.getByText('山海书局')).toBeInTheDocument()
  expect(copyright.queryByText('ISBN')).not.toBeInTheDocument()
  expect(copyright.queryByText('出版日期')).not.toBeInTheDocument()
})

test('the colophon displays supplied edition data and offers a return to contents', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={pages}
      defaultOpen
      publication={{ edition: '修订版', date: '2026 年 10 月' }}
    />
  )
  await screen.findByTestId('hardcover')
  const colophon = render(flipProps.pages.find((page) => page.key === 'colophon')!.content)
  expect(within(colophon.container).getByText('修订版')).toBeInTheDocument()
  expect(within(colophon.container).getByText('2026 年 10 月')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '返回目录' }))
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'contents-0'))
})

test('generated matter can be disabled for books that already include it', async () => {
  render(<InteractiveBook coverImage="/cover.png" pages={pages} defaultOpen frontMatter={false} backMatter={false} />)
  await screen.findByTestId('hardcover')
  expect(flipProps.pages[1].key).toBe('contents-0')
  expect(flipProps.pages.some((page) => page.key === 'title' || page.key === 'afterword')).toBe(false)
  expect(flipProps.pages.at(-2)?.key).toBe('end')
})

test('single-page reading includes the meaningful inside cover before its matching endpaper', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      bookTitle="山海之间"
      bookAuthor="林舟"
      pages={pages}
      mode="single"
      defaultOpen
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages[1].key).toBe('inner-cover')
  const inside = within(render(flipProps.pages[1].content).container)
  expect(inside.getByRole('region', { name: '封面内页' })).toBeInTheDocument()
  expect(inside.getByText('藏书票')).toBeInTheDocument()
  expect(inside.getByText('山海之间')).toBeInTheDocument()
  expect(inside.getByText('林舟')).toBeInTheDocument()
  expect(flipProps.pages[2].key).toBe('endpaper')
  const endpaper = render(flipProps.pages[2].content)
  expect(within(endpaper.container).getByRole('button', { name: '进入目录' })).toBeInTheDocument()
})

test('front binding pages accept independent bookplate and endpaper content', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={pages}
      mode="double"
      defaultOpen
      frontMatter={{
        insideCover: {
          label: '私人藏书',
          title: '山海书房',
          content: <p>藏书人：林舟</p>,
          footer: '收藏于二〇二六年',
          image: '/bookplate.png',
          imageAlt: '山海书房藏书印',
          backgroundColor: '#e9eee8',
          accentColor: '#32574d',
          pattern: 'grid',
        },
        endpaper: { label: '开卷', title: '山海之间', content: <p>山海有信，纸上相逢。</p>, pattern: 'plain' },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const inside = within(render(flipProps.pages.find((page) => page.key === 'inner-cover')!.content).container)
  expect(inside.getByRole('heading', { name: '山海书房' })).toBeInTheDocument()
  expect(inside.getByText('藏书人：林舟')).toBeInTheDocument()
  expect(inside.getByText('收藏于二〇二六年')).toBeInTheDocument()
  expect(inside.getByRole('img', { name: '山海书房藏书印' })).toHaveAttribute('src', '/bookplate.png')
  const endpaper = within(render(flipProps.pages.find((page) => page.key === 'endpaper')!.content).container)
  expect(endpaper.getByText('开卷')).toBeInTheDocument()
  expect(endpaper.getByText('山海有信，纸上相逢。')).toBeInTheDocument()
})

test.each([1, 2, 3])('rear endpaper and inside back cover form the last spread with %i image faces', async (count) => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={[]}
      pageImages={Array.from({ length: count }, (_, index) => `/image-${index}.png`)}
      mode="double"
      defaultOpen
      bookTitle="山海之间"
      bookAuthor="林舟"
      coverPublisher="山海书局"
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages.slice(-5).map((page) => page.key)).toEqual([
    'afterword',
    'colophon',
    'back-endpaper',
    'back-inner-cover',
    'back-cover',
  ])
  const rear = flipProps.pages.findIndex((page) => page.key === 'back-endpaper')
  expect(rear % 2).toBe(1)
  const inside = within(render(flipProps.pages[rear + 1].content).container)
  expect(inside.getByRole('region', { name: '封底内页' })).toBeInTheDocument()
  expect(inside.getByText('出版者印记')).toBeInTheDocument()
  expect(inside.getByRole('heading', { name: '山海书局' })).toBeInTheDocument()
  fireEvent.click(inside.getByRole('button', { name: '返回目录' }))
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'contents-0'))
})

test('rear binding pages retain independent custom content after returning from the back cover', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={pages}
      mode="single"
      defaultOpen
      backMatter={{
        endpaper: { title: '读书记', content: <p>记下每一次重读的发现。</p>, pattern: 'grid' },
        insideCover: { label: '出版留印', title: '山海书局', content: <p>以书为伴，常读常新。</p>, footer: '山海文库' },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  finishFlip(flipProps.pages.length - 1)
  fireEvent.click(screen.getByRole('button', { name: /点击返回.*末页/ }))
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'back-inner-cover'))
  expect(screen.getByRole('group', { name: '书籍阅读控制' })).toHaveTextContent('封底内页')
  const endpaper = within(render(flipProps.pages.find((page) => page.key === 'back-endpaper')!.content).container)
  expect(endpaper.getByText('记下每一次重读的发现。')).toBeInTheDocument()
  const inside = within(render(flipProps.pages.find((page) => page.key === 'back-inner-cover')!.content).container)
  expect(inside.getByText('以书为伴，常读常新。')).toBeInTheDocument()
  expect(inside.getByText('山海文库')).toBeInTheDocument()
  fireEvent.click(inside.getByRole('button', { name: '从头阅读' }))
  expect(requestedPage).toBe(1)
})

test('binding copy can be explicitly hidden without restoring default metadata', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={pages}
      mode="single"
      bookTitle="山海之间"
      defaultOpen
      frontMatter={{ insideCover: { label: null, title: null, content: null, footer: null, pattern: 'plain' } }}
    />
  )
  await screen.findByTestId('hardcover')
  const inside = within(render(flipProps.pages.find((page) => page.key === 'inner-cover')!.content).container)
  expect(inside.queryByText('藏书票')).not.toBeInTheDocument()
  expect(inside.queryByText('山海之间')).not.toBeInTheDocument()
  expect(inside.queryByText('藏书人')).not.toBeInTheDocument()
  expect(inside.queryByRole('heading')).not.toBeInTheDocument()
})

test('switching from a single endpaper to a double spread keeps the first spread selected', async () => {
  const props = { coverImage: '/cover.png', pages, defaultOpen: true }
  const book = render(<InteractiveBook {...props} mode="single" />)
  await screen.findByTestId('hardcover')
  finishFlip(1)
  book.rerender(<InteractiveBook {...props} mode="double" />)
  expect(flipProps.startPage).toBe(1)
  expect(screen.getByRole('button', { name: '上一页' })).toBeDisabled()
  expect(screen.getByRole('group', { name: '书籍阅读控制' })).toHaveTextContent('封面内页')
})

test('body position survives contents repagination and a switch to single-page reading', async () => {
  const bookProps = { coverImage: '/cover.png', pages: [...pages, ...pages], defaultOpen: true }
  const { rerender } = render(<InteractiveBook {...bookProps} mode="double" />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'page-2'))
  rerender(<InteractiveBook {...bookProps} mode="single" contentsPerPage={1} />)
  expect(flipProps.startPage).toBe(flipProps.pages.findIndex((page) => page.key === 'page-2'))
})

test('an odd number of image pages keeps image numbering and the final spread intact', async () => {
  render(
    <InteractiveBook
      coverImage="/cover.png"
      pages={[]}
      pageImages={['/1.png', '/2.png', '/3.png']}
      mode="double"
      defaultOpen
    />
  )
  await screen.findByTestId('hardcover')
  const first = flipProps.pages.findIndex((page) => page.key === 'page-0')
  expect(flipProps.pages[first + 2].key).toBe('page-2')
  expect(flipProps.pages.findIndex((page) => page.key === 'afterword') % 2).toBe(1)
  render(flipProps.pages[first].content)
  expect(screen.getByAltText('第 1 页')).toBeInTheDocument()
})

test('contents repagination keeps a single-page reader in the afterword', async () => {
  const bookProps = { coverImage: '/cover.png', pages: [...pages, ...pages], mode: 'single', defaultOpen: true }
  const { rerender } = render(<InteractiveBook {...bookProps} />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'afterword'))
  rerender(<InteractiveBook {...bookProps} contentsPerPage={1} />)
  expect(flipProps.startPage).toBe(flipProps.pages.findIndex((page) => page.key === 'afterword'))
})
