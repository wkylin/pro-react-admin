import { createRef, useImperativeHandle, useState, type ComponentProps } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type PageFlipRenderer from './PageFlipRenderer'
import type { HardcoverScene } from './HardcoverScene'
import type { InteractiveBookHandle } from './index'
let flipProps: ComponentProps<typeof PageFlipRenderer>
let meshProps: ComponentProps<typeof HardcoverScene>
let requestedPage = 0
let mockBodySliceLength = Infinity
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
// jsdom has no text layout. Tests can set a body slice length to model a smaller page.
jest.mock('./bookPagination', () => {
  const actual = jest.requireActual('./bookPagination')
  return {
    ...actual,
    useBookPagination: (
      sources: Array<{
        key: string
        content: React.ReactNode
      }>
    ) => ({
      parts: Object.fromEntries(
        sources.map((source) => {
          const tree = actual.createContentTree(source.content)
          if (source.key.startsWith('body-') && tree.end > mockBodySliceLength) {
            const ranges = actual.paginateContent(
              tree,
              (start: number, end: number) => end - start <= mockBodySliceLength
            )
            return [
              source.key,
              ranges.map(([start, end]: [number, number]) => ({
                start,
                end,
                content: actual.sliceContent(tree, start, end),
                scale: 1,
              })),
            ]
          }
          return [source.key, [{ start: 0, end: tree.end, content: source.content, scale: 1 }]]
        })
      ),
      measurement: null,
      ready: true,
    }),
  }
})
const InteractiveBook = require('./index').default
const pages = [
  {
    title: '第一章',
    content: <p>第一页</p>,
    backContent: <p>第二页</p>,
  },
  {
    title: '第二章',
    content: <p>第三页</p>,
    backContent: <p>第四页</p>,
  },
]
beforeEach(() => {
  mockBodySliceLength = Infinity
  closeCalls.mockClear()
  stopCalls.mockClear()
  enginePageOverride = null
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  window.matchMedia = jest.fn().mockImplementation(() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(() => jest.restoreAllMocks())
function finishFlip(page: number) {
  act(() => {
    flipProps.onFlip(page)
    flipProps.onTurning(false)
  })
}
function renderInnerPages() {
  return render(
    <>
      {flipProps.pages.slice(1, -1).map(({ key, content }) => (
        <div key={key}>{content}</div>
      ))}
    </>
  )
}
test('a closed preview can delegate opening to a reader without opening in place', async () => {
  const onOpenRequest = jest.fn()
  render(
    <InteractiveBook
      pages={pages}
      open={false}
      onOpenRequest={onOpenRequest}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.click(
    screen.getByRole('button', {
      name: /点击打开/,
    })
  )
  expect(onOpenRequest).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[data-book-open]')).toHaveAttribute('data-book-open', 'false')
})
test('an external close dismisses a reader already returned from the back to the front cover', async () => {
  const onClose = jest.fn()
  const props = {
    pages,
    onClose,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
  const book = render(<InteractiveBook {...props} open />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.length - 1)
  act(() => meshProps.onReady?.())
  fireEvent.click(
    screen.getByRole('button', {
      name: '封面',
    })
  )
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
test.each(['book-pending', 'book-ready', 'other-ready'] as const)(
  'returning to the front preserves focus correctly: %s',
  async (scenario) => {
    const onKeyDown = jest.fn()
    const { container } = render(
      <div role="dialog" onKeyDown={onKeyDown}>
        <button type="button">Other action</button>
        <InteractiveBook pages={pages} open />
      </div>
    )
    await screen.findByTestId('hardcover')
    finishFlip(flipProps.pages.length - 1)
    act(() => meshProps.onReady?.())
    const trigger = screen.getByRole('button', { name: '封面' })
    trigger.focus()
    fireEvent.click(trigger)
    const book = container.querySelector<HTMLElement>('[data-interactive-book]')!
    expect(book).toHaveFocus()

    const frames: FrameRequestCallback[] = []
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })
    if (scenario === 'other-ready') screen.getByRole('button', { name: 'Other action' }).focus()
    act(() => {
      if (scenario === 'book-pending') meshProps.onPending?.()
      meshProps.onTurnComplete?.()
    })
    for (let index = 0; index < 3; index += 1) {
      act(() => frames.shift()?.(0))
    }
    const expectedFocus =
      scenario === 'book-pending'
        ? book
        : scenario === 'book-ready'
          ? screen.getByRole('button', { name: /点击打开/ })
          : screen.getByRole('button', { name: 'Other action' })
    expect(document.activeElement).toBe(expectedFocus)
    if (scenario === 'book-pending') {
      fireEvent.keyDown(book, { key: 'Escape' })
      expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
    }
  }
)
test('a single open book still handles shortcuts while a host region keeps focus', async () => {
  render(
    <>
      <div role="region" aria-label="书页" tabIndex={0}>
        Pages
      </div>
      <InteractiveBook pages={pages} defaultOpen />
    </>
  )
  await screen.findByTestId('hardcover')
  const host = screen.getByRole('region', { name: '书页' })
  expect(screen.getByTitle('下一页')).toBeEnabled()
  host.focus()
  fireEvent.keyDown(host, { key: 'ArrowRight' })
  expect(screen.getByTitle('下一页')).toBeDisabled()
})

test('only the focused book handles navigation shortcuts', async () => {
  const { container } = render(
    <>
      <button>Host control</button>
      <InteractiveBook pages={pages} defaultOpen />
      <InteractiveBook pages={pages} defaultOpen />
    </>
  )
  await screen.findAllByTestId('hardcover')
  const books = container.querySelectorAll<HTMLElement>('[data-interactive-book]')
  const host = screen.getByRole('button', { name: 'Host control' })
  host.focus()
  fireEvent.keyDown(host, { key: 'Home' })
  expect(stopCalls).not.toHaveBeenCalled()
  books[0].focus()
  fireEvent.keyDown(books[0], { key: 'ArrowRight' })
  expect(within(books[0]).getByTitle('下一页')).toBeDisabled()
  expect(within(books[1]).getByTitle('下一页')).toBeEnabled()
  books[1].focus()
  fireEvent.keyDown(books[1], { key: 'ArrowRight' })
  expect(within(books[1]).getByTitle('下一页')).toBeDisabled()
})

test('opening places focus in the book and closing returns it to the cover', async () => {
  const { container } = render(<InteractiveBook pages={pages} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  const book = container.querySelector<HTMLElement>('[data-interactive-book]')!
  const cover = screen.getByRole('button', { name: /点击打开/ })
  cover.focus()
  fireEvent.click(cover)
  expect(book).toHaveFocus()
  finishFlip(1)
  fireEvent.keyDown(book, { key: 'Home' })
  act(() => meshProps.onReady?.())
  finishFlip(0)
  expect(screen.getByRole('button', { name: /点击打开/ })).toHaveFocus()
})

test('an animated turn holds and restores focus to the page button', async () => {
  const { container } = render(<InteractiveBook pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  const next = screen.getByTitle('下一页')
  next.focus()
  fireEvent.click(next)
  expect(container.querySelector('[data-interactive-book]')).toHaveFocus()
  finishFlip(3)
  expect(next).toHaveFocus()
})

test('an instant return to the first spread leaves focus in the book when Previous becomes disabled', async () => {
  const { container } = render(<InteractiveBook pages={pages} defaultOpen reducedMotion />)
  await screen.findByTestId('hardcover')
  finishFlip(3)
  const previous = screen.getByTitle('上一页')
  previous.focus()
  finishFlip(1)
  expect(previous).toBeDisabled()
  expect(container.querySelector('[data-interactive-book]')).toHaveFocus()
})

test('settings return to their host trigger on dismissal, while outside focus stays put', async () => {
  const ref = createRef<InteractiveBookHandle>()
  render(
    <>
      <button onClick={() => ref.current?.openReadingSettings()}>Host settings</button>
      <button>Other action</button>
      <InteractiveBook ref={ref} pages={pages} defaultOpen />
    </>
  )
  await screen.findByTestId('hardcover')
  const host = screen.getByRole('button', { name: 'Host settings' })
  host.focus()
  fireEvent.click(host)
  fireEvent.keyDown(screen.getByRole('button', { name: '关闭阅读设置' }), { key: 'Escape' })
  expect(host).toHaveFocus()
  fireEvent.click(host)
  act(() => ref.current?.closeReadingSettings())
  expect(host).toHaveFocus()
  fireEvent.click(host)
  const other = screen.getByRole('button', { name: 'Other action' })
  act(() => other.focus())
  expect(screen.queryByRole('dialog', { name: '阅读设置' })).not.toBeInTheDocument()
  expect(other).toHaveFocus()
})

test('settings can return to an explicit opener after a pointer click without browser focus', async () => {
  const ref = createRef<InteractiveBookHandle>()
  render(
    <>
      <button onClick={(event) => ref.current?.openReadingSettings(event.currentTarget)}>Host settings</button>
      <InteractiveBook ref={ref} pages={pages} defaultOpen />
    </>
  )
  await screen.findByTestId('hardcover')
  const host = screen.getByRole('button', { name: 'Host settings' })
  fireEvent.click(host)
  fireEvent.click(screen.getByRole('button', { name: '关闭阅读设置' }))
  expect(host).toHaveFocus()
})

test('preview angle buttons can be hidden while the configured rotatable cover remains available', async () => {
  render(<InteractiveBook pages={pages} showViewControls={false} tilt={4} rotation={32} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  expect(
    screen.queryByRole('navigation', {
      name: '书本 3D 视角',
    })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', {
      name: /拖动旋转封面/,
    })
  ).toBeVisible()
  expect(meshProps.pitch).toBe(4)
  expect(meshProps.yaw).toBe(-32)
})
test('an upright closed preview still yaws when dragged sideways', async () => {
  render(<InteractiveBook pages={pages} tilt={4} rotation={24} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  const cover = screen.getByRole('button', { name: /拖动旋转封面/ })
  cover.setPointerCapture = jest.fn()
  cover.hasPointerCapture = jest.fn().mockReturnValue(true)
  cover.releasePointerCapture = jest.fn()
  const pointer = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } })
    act(() => cover.dispatchEvent(event))
  }
  pointer('pointerdown', 100, 100)
  pointer('pointermove', 180, 100)
  expect(meshProps.yaw).toBeCloseTo(-24 + 80 * 0.75)
  expect(meshProps.pitch).toBe(4)
  expect(meshProps.roll ?? 0).toBe(0)
  pointer('pointerup', 180, 100)
})
test('a flat closed preview rolls clockwise or counterclockwise when dragged sideways', async () => {
  render(<InteractiveBook pages={pages} tilt={-90} rotation={0} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  expect(meshProps.pitch).toBe(-90)
  expect(meshProps.roll ?? 0).toBe(0)
  const cover = screen.getByRole('button', { name: /拖动旋转封面/ })
  cover.setPointerCapture = jest.fn()
  cover.hasPointerCapture = jest.fn().mockReturnValue(true)
  cover.releasePointerCapture = jest.fn()
  const pointer = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } })
    act(() => cover.dispatchEvent(event))
  }
  pointer('pointerdown', 100, 100)
  pointer('pointermove', 180, 100)
  expect(meshProps.yaw).toBe(0)
  expect(meshProps.roll).toBeCloseTo(-60)
  pointer('pointermove', 40, 100)
  expect(meshProps.roll).toBeCloseTo(45)
  pointer('pointerup', 40, 100)
})
test('closed preview accepts arbitrary initial angles and dragging continues past a full turn', async () => {
  const { rerender } = render(<InteractiveBook pages={pages} tilt={90} rotation={-450} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  expect(meshProps.pitch).toBe(90)
  expect(meshProps.yaw).toBe(450)

  const cover = screen.getByRole('button', { name: /拖动旋转封面/ })
  cover.setPointerCapture = jest.fn()
  cover.hasPointerCapture = jest.fn().mockReturnValue(true)
  cover.releasePointerCapture = jest.fn()
  const pointer = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } })
    act(() => cover.dispatchEvent(event))
  }
  pointer('pointerdown', 100, 100)
  pointer('pointermove', 600, 300)
  expect(meshProps.yaw).toBe(450)
  expect(meshProps.roll).toBeCloseTo(375)
  expect(meshProps.pitch).toBeCloseTo(200)
  pointer('pointerup', 600, 300)

  rerender(<InteractiveBook pages={pages} tilt={-120} rotation={725} />)
  expect(meshProps.pitch).toBe(-120)
  expect(meshProps.yaw).toBe(-725)
  rerender(<InteractiveBook pages={pages} tilt={Number.NaN} rotation={Infinity} />)
  expect(meshProps.pitch).toBe(4)
  expect(meshProps.yaw).toBe(-24)
})
test('touch on a cover with hidden controls distinguishes a tap from a vertical drag or pinch', async () => {
  const onOpen = jest.fn()
  render(<InteractiveBook pages={pages} showViewControls={false} onOpenRequest={onOpen} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  const cover = screen.getByRole('button', { name: /拖动旋转封面/ })
  const yaw = meshProps.yaw
  const pitch = meshProps.pitch
  const touch = (type: string, x: number, y: number, id = 1) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
    Object.defineProperties(event, {
      pointerId: { value: id },
      pointerType: { value: 'touch' },
      isPrimary: { value: id === 1 },
    })
    fireEvent(cover, event)
  }
  touch('pointerdown', 10, 10)
  touch('pointermove', 10, 24)
  touch('pointermove', 80, 35)
  touch('pointerup', 80, 35)
  fireEvent.click(cover, { detail: 1 })
  expect(onOpen).not.toHaveBeenCalled()
  touch('pointerdown', 10, 10)
  touch('pointerdown', 30, 10, 2)
  touch('pointermove', 60, 10)
  touch('pointercancel', 60, 10)
  expect(meshProps.yaw).toBe(yaw)
  expect(meshProps.pitch).toBe(pitch)
  touch('pointerdown', 10, 10)
  touch('pointermove', 16, 11)
  touch('pointerup', 16, 11)
  fireEvent.click(cover, { detail: 1 })
  expect(onOpen).toHaveBeenCalledTimes(1)
})
test('a controlled closed preview does not report closing on mount', async () => {
  const onClose = jest.fn()
  render(
    <InteractiveBook
      pages={pages}
      open={false}
      onClose={onClose}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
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
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      onClose={onClose}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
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
  expect(
    screen.getByRole('button', {
      name: /点击打开/,
    })
  ).toBeInTheDocument()
  await waitFor(() => expect(meshProps.yaw).toBe(0))
  expect(meshProps.pitch).toBe(0)
})
test('closing keeps the prepared cover on screen while the closed size recaptures', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  finishFlip(1)
  fireEvent.click(screen.getByTitle('合上书籍'))
  act(() => meshProps.onReady?.())
  finishFlip(0)
  const root = document.querySelector<HTMLElement>('[data-interactive-book]')!
  expect(root).not.toHaveAttribute('data-book-loading')
  expect(root).not.toHaveAttribute('data-book-preview-pending')
  act(() => meshProps.onPending?.())
  expect(root).not.toHaveAttribute('data-book-loading')
  expect(root).not.toHaveAttribute('data-book-preview-pending')
  expect(root.querySelector('[data-book-preview-surface]')).toHaveAttribute('data-book-preview-mesh-ready', 'true')
  expect(screen.getByRole('status', { hidden: true }).closest('[aria-hidden="true"]')).not.toBeNull()
})
test('repeated close requests do not cancel the active closing animation', async () => {
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.click(screen.getByTitle('合上书籍'))
  act(() => meshProps.onReady?.())
  const book = document.querySelector<HTMLElement>('[data-interactive-book]')!
  book.focus()
  fireEvent.keyDown(book, {
    key: 'Escape',
  })
  fireEvent.keyDown(book, {
    key: 'Escape',
  })
  fireEvent.keyDown(book, {
    key: 'End',
  })
  expect(requestedPage).toBe(0)
  expect(closeCalls).toHaveBeenCalledTimes(1)
  expect(stopCalls).toHaveBeenCalledTimes(1)
})
test.each([false, true])('closing during opening reaches the front (controlled: %s)', async (controlled) => {
  const onClose = jest.fn()
  const props = {
    pages,
    onClose,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
  const book = render(<InteractiveBook {...props} open={controlled ? false : undefined} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  enginePageOverride = 0
  if (controlled) book.rerender(<InteractiveBook {...props} open />)
  else
    fireEvent.click(
      screen.getByRole('button', {
        name: /点击打开/,
      })
    )
  if (controlled) book.rerender(<InteractiveBook {...props} open={false} />)
  else fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  expect(closeCalls).toHaveBeenCalledTimes(1)
  expect(stopCalls).not.toHaveBeenCalled()
  finishFlip(0)
  expect(onClose).toHaveBeenCalledTimes(1)
})
test('closing from the back requests a fresh front snapshot before turning', async () => {
  const props = {
    pages,
    mode: 'double' as const,
    defaultOpen: true,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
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
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(meshProps.yaw).toBe(-24)
  expect(meshProps.pitch).toBe(4)
})
test('reopening the back cover immediately hides and retains the prepared 3D surface', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  act(() => meshProps.onReady?.())
  finishFlip(back)
  expect(meshProps.yaw).toBe(180)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'true')
  fireEvent.click(
    screen.getByRole('button', {
      name: /点击返回.*末页/,
    })
  )
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'false')
  finishFlip(back - 2)
  expect(screen.getByTestId('hardcover')).toHaveAttribute('data-active', 'false')
})
test('the turning back cover reuses its prepared 3D appearance through closing and reopening', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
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
  fireEvent.click(
    screen.getByRole('button', {
      name: /点击返回.*末页/,
    })
  )
  face.rerender(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
  finishFlip(back - 2)
  act(() => meshProps.onFailure?.())
  face.rerender(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).not.toBeInTheDocument()
  expect(face.container.querySelector('[data-book-cover-finish]')).toBeInTheDocument()
})
test('a closed back keeps preparing fresh snapshots before reopening after appearance changes', async () => {
  const book = render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const back = flipProps.pages.length - 1
  finishFlip(back - 2)
  act(() => meshProps.onReady?.())
  finishFlip(back)
  book.rerender(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
        backCover: {
          color: '#851b25',
        },
      }}
    />
  )
  expect(meshProps.captureBackCover).toBe(true)
  act(() => meshProps.onPending?.())
  expect(
    screen.queryByRole('button', {
      name: /点击返回.*末页/,
    })
  ).not.toBeInTheDocument()
  const bleed = Math.ceil(Math.max(90, meshProps.height * 0.3))
  const snapshot = {
    src: 'data:image/png;base64,dXBkYXRlZA==',
    width: meshProps.viewportWidth,
    height: meshProps.height + 2 * bleed,
    left: (meshProps.width - meshProps.viewportWidth) / 2,
    top: -bleed,
  }
  act(() => meshProps.onReady?.(snapshot))
  fireEvent.click(
    screen.getByRole('button', {
      name: /点击返回.*末页/,
    })
  )
  const face = render(flipProps.pages[back].content)
  expect(face.container.querySelector('[data-book-back-snapshot]')).toHaveAttribute('src', snapshot.src)
})
test('opens through the book preliminaries before contents and preserves chapter page targets', async () => {
  render(
    <InteractiveBook
      bookTitle="山海之间"
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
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
  fireEvent.click(
    screen.getByRole('button', {
      name: '跳转至第 3 页：第二章',
    })
  )
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'page-2'))
  expect(flipProps.pages.findIndex((page) => page.key === 'page-0') % 2).toBe(1)
})
test('front and back matter do not report body-page changes', async () => {
  const onPageChange = jest.fn()
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      onPageChange={onPageChange}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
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
      bookTitle="山海之间"
      bookAuthor="林舟"
      pages={pages}
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
          publisher: '山海书局',
        },
      }}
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
      pages={pages}
      defaultOpen
      publication={{
        edition: '修订版',
        date: '2026 年 10 月',
      }}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const colophon = render(flipProps.pages.find((page) => page.key === 'colophon')!.content)
  expect(within(colophon.container).getByText('修订版')).toBeInTheDocument()
  expect(within(colophon.container).getByText('2026 年 10 月')).toBeInTheDocument()
  fireEvent.click(
    screen.getByRole('button', {
      name: '返回目录',
    })
  )
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'contents-0'))
})
test('generated matter can be disabled for books that already include it', async () => {
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
        frontMatter: false,
        backMatter: false,
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages[1].key).toBe('contents-0')
  expect(flipProps.pages.some((page) => page.key === 'title' || page.key === 'afterword')).toBe(false)
  expect(flipProps.pages.at(-2)?.key).toBe('end')
})
test.each(['single', 'double'] as const)(
  'original content opens directly and reaches the back cover in %s mode',
  async (mode) => {
    render(
      <InteractiveBook
        pageImages={['/cover-of-original.png', '/title-of-original.png', '/last-page.png']}
        mode={mode}
        defaultOpen
        design={{ generatedPages: false }}
      />
    )
    await screen.findByTestId('hardcover')
    const keys = flipProps.pages.map((page) => page.key)
    expect(keys.slice(0, 4)).toEqual(['cover', 'page-0', 'page-1', 'page-2'])
    expect(keys.at(-1)).toBe('back-cover')
    expect(flipProps.startPage).toBe(1)
    if (mode === 'single') {
      expect(keys).toHaveLength(5)
    } else {
      // An odd number of faces leaves the right side of the last spread empty.
      expect(keys).toHaveLength(6)
      const filler = render(flipProps.pages[4].content).container
      expect(filler.textContent).toBe('')
      expect(filler.querySelector('[data-book-matter], button')).toBeNull()
    }
    finishFlip(keys.length - 1)
    expect(document.querySelector('[data-book-view]')).toHaveAttribute('data-book-view', 'back')
  }
)
test('independent binding and section choices remove unselected pages and links to a disabled contents page', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="single"
      defaultOpen
      design={{
        contents: false,
        bindingPages: { frontInsideCover: false, backEndpaper: false },
        frontMatter: { sections: ['copyright'] },
        backMatter: { sections: ['back-title', 'colophon'] },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const keys = flipProps.pages.map((page) => page.key)
  expect(keys.slice(0, 4)).toEqual(['cover', 'endpaper', 'copyright', 'page-0'])
  expect(keys).toEqual(expect.arrayContaining(['colophon', 'back-title']))
  expect(keys.at(-2)).toBe('back-inner-cover')
  expect(keys).not.toContain('back-endpaper')
  expect(keys).not.toContain('afterword')
  expect(keys).not.toContain('contents-end')
  expect(keys).not.toContain('contents-0')
  const sheets = renderInnerPages()
  expect(sheets.getByRole('region', { name: '后扉页' })).toBeVisible()
  expect(sheets.queryByRole('button', { name: /进入目录|返回目录/ })).not.toBeInTheDocument()
  expect(sheets.getAllByRole('button', { name: '从头阅读' }).length).toBeGreaterThan(0)
})
test('hiding the other binding faces preserves the selected pastedown, back endpaper and chapter targets', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        bindingPages: { frontEndpaper: false, backInsideCover: false },
        frontMatter: { sections: [] },
        backMatter: { sections: [] },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const keys = flipProps.pages.map((page) => page.key)
  expect(keys.slice(0, 3)).toEqual(['cover', 'inner-cover', 'contents-0'])
  expect(keys).toContain('back-endpaper')
  expect(keys).not.toContain('back-inner-cover')
  expect(keys).not.toContain('afterword')
  expect(keys).not.toContain('colophon')
  expect(keys).not.toContain('back-title')
  expect((keys.length - 1) % 2).toBe(1)
  const contents = render(flipProps.pages[2].content)
  fireEvent.click(contents.getByRole('button', { name: '跳转至第 3 页：第二章' }))
  expect(requestedPage).toBe(keys.indexOf('page-2'))
})
test('a source entry that starts on the right side of a spread reports the index requested by flipTo', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onPageChange = jest.fn()
  render(
    <InteractiveBook
      ref={ref}
      pages={pages}
      mode="double"
      defaultOpen
      onPageChange={onPageChange}
      design={{
        contents: false,
        frontMatter: { sections: ['title'] },
        bindingPages: { frontInsideCover: false, frontEndpaper: false },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const keys = flipProps.pages.map((page) => page.key)
  expect(keys.slice(1, 5)).toEqual(['title', 'page-0', 'page-1', 'page-2'])
  finishFlip(1)
  expect(onPageChange).toHaveBeenLastCalledWith(0)
  act(() => ref.current!.flipTo(1))
  expect(requestedPage).toBe(4)
  // The engine reports the left face of the landed spread, even when targeting the right face.
  finishFlip(3)
  expect(onPageChange.mock.calls).toEqual([[0], [1]])
})
test.each([true, false])(
  'a required double-page filler uses the selected text-end treatment: %s',
  async (showTextEnd) => {
    render(
      <InteractiveBook
        pageImages={['/solo.png']}
        mode="double"
        defaultOpen
        design={{ backMatter: { sections: showTextEnd ? ['text-end'] : [] } }}
      />
    )
    await screen.findByTestId('hardcover')
    const body = flipProps.pages.findIndex((page) => page.key === 'page-0')
    const filler = render(flipProps.pages[body + 1].content)
    if (showTextEnd) {
      expect(filler.getByRole('region', { name: '终卷' })).toBeVisible()
    } else {
      expect(filler.container.textContent).toBe('')
    }
    expect(flipProps.pages[body + 2].key).toBe('back-endpaper')
  }
)
test.each([true, false])('in-page actions can be hidden with front matter enabled: %s', async (frontMatter) => {
  render(
    <InteractiveBook
      pageImages={['/first.png', '/second.png']}
      mode="single"
      defaultOpen
      design={{
        frontMatter: frontMatter ? undefined : false,
        backMatter: frontMatter ? undefined : false,
        actions: { startReading: false, contents: false, restart: false },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const sheets = renderInnerPages()
  expect(sheets.container.querySelector('[data-book-contents-page]')).not.toBeNull()
  expect(within(sheets.container).queryByRole('button', { name: /开始阅读|进入目录|返回目录|从头阅读/ })).toBeNull()
  expect(screen.getByRole('button', { name: '下一页' })).toBeEnabled()
})
test('selected preliminaries follow book order while paired endpapers and chapter links remain intact', async () => {
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      mode="double"
      design={{
        frontMatter: {
          sections: ['preface', 'title', 'title', 'copyright'],
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages.slice(0, 8).map((page) => page.key)).toEqual([
    'cover',
    'inner-cover',
    'endpaper',
    'title',
    'copyright',
    'preface',
    'contents-0',
    'page-0',
  ])
  expect(flipProps.pages[1].density).toBe('hard')
  expect(flipProps.pages[2].density ?? 'soft').toBe('soft')
  const contents = within(render(flipProps.pages[6].content).container)
  fireEvent.click(
    contents.getByRole('button', {
      name: '跳转至第 1 页：第一章',
    })
  )
  expect(requestedPage).toBe(7)
  expect(flipProps.pages.at(-2)?.density).toBe('hard')
  const rear = flipProps.pages.findIndex((page) => page.key === 'back-endpaper')
  expect(rear % 2).toBe(1)
  expect(flipProps.pages[rear].density ?? 'soft').toBe('soft')
})
test('custom hardcover construction and optional binding details reach the preview and reading spread', async () => {
  const props = {
    pages,
    defaultOpen: true,
    design: {
      binding: {
        spine: 'flat',
        boardThickness: 3,
        overhang: 6,
        jointWidth: 9,
        headband: {
          color: '#b49b64',
          secondaryColor: '#f3efdf',
        },
        ribbon: {
          color: '#92483f',
          width: 7,
        },
      },
    },
  }
  const book = render(<InteractiveBook {...props} />)
  await screen.findByTestId('hardcover')
  expect(meshProps.binding).toMatchObject(props.design.binding)
  expect(book.container.querySelector('[data-book-binding-detail="ribbon"]')).toBeInTheDocument()
  expect(book.container.querySelectorAll('[data-book-binding-detail="headband"]')).toHaveLength(2)
  book.rerender(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        binding: {
          spine: 'flat',
          headband: false,
          ribbon: false,
        },
      }}
    />
  )
  expect(book.container.querySelector('[data-book-binding-detail]')).not.toBeInTheDocument()
  expect(meshProps.binding.spineBow).toBe(0)
})
test('ribbon gradients and visibility update together across the reading spread and preview', async () => {
  const props = {
    pages,
    defaultOpen: true,
    design: {},
  }
  const book = render(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        binding: {
          ribbon: {
            color: '#29567d',
            width: 8,
            gradient: {
              colors: ['#b82c57', '#e0b969', '#29567d'],
            },
          },
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(meshProps.binding.ribbon).toEqual({
    color: '#29567d',
    width: 8,
    gradient: {
      colors: ['#b82c57', '#e0b969', '#29567d'],
      angle: 180,
    },
  })
  const stops = book.container.querySelectorAll('[data-book-ribbon="strand"] linearGradient[id$="-color"] stop')
  expect(Array.from(stops, (stop) => [stop.getAttribute('offset'), stop.getAttribute('stop-color')])).toEqual([
    ['0', '#b82c57'],
    ['0.5', '#e0b969'],
    ['1', '#29567d'],
  ])
  book.rerender(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        binding: {
          ribbon: false,
        },
      }}
    />
  )
  expect(meshProps.binding.ribbon).toBe(false)
  expect(book.container.querySelector('[data-book-ribbon]')).not.toBeInTheDocument()
  book.rerender(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        binding: {
          ribbon: true,
        },
      }}
    />
  )
  expect(meshProps.binding.ribbon).toEqual({
    color: '#92483f',
    width: 5,
  })
  expect(book.container.querySelector('[data-book-ribbon="strand"]')).toBeInTheDocument()
  expect(book.container.querySelector('linearGradient[id$="-color"]')).not.toBeInTheDocument()
})
test.each([
  {
    colors: ['  #123456  ', '', '#abcdef'],
    angle: -90,
    expected: {
      colors: ['#123456', '#abcdef'],
      angle: 270,
    },
  },
  {
    colors: ['#123456', '#abcdef'],
    angle: Infinity,
    expected: {
      colors: ['#123456', '#abcdef'],
      angle: 180,
    },
  },
  {
    colors: [' ', '#abcdef'],
    angle: 450,
    expected: undefined,
  },
])(
  'ribbon configuration tolerates incomplete gradients and normalizes direction: %j',
  async ({ colors, angle, expected }) => {
    const book = render(
      <InteractiveBook
        pages={pages}
        design={{
          binding: {
            ribbon: {
              color: '#29567d',
              width: 50,
              gradient: {
                colors,
                angle,
              },
            },
          },
        }}
      />
    )
    await screen.findByTestId('hardcover')
    expect(meshProps.binding.ribbon).toEqual({
      color: '#29567d',
      width: 10,
      ...(expected && {
        gradient: expected,
      }),
    })
    for (const part of ['strand', 'fallback']) {
      expect(book.container.querySelectorAll(`[data-book-ribbon="${part}"] linearGradient[id$="-color"]`)).toHaveLength(
        expected ? 1 : 0
      )
    }
  }
)
test.each([
  [undefined, undefined, 492, 0],
  [180, 'top', 180, 0],
  [180, 'center', 180, 156],
  ['40%', 'bottom', 196.8, 295.2],
  ['.5%', 'center', 2.46, 244.77],
  ['+40%', 'bottom', 196.8, 295.2],
  ['-10%', 'bottom', 1, 491],
  [180, 0.75, 180, 234],
  [2000, 'bottom', 492, 0],
  [0, -1, 1, 0],
  [Number.NaN, Number.NaN, 492, 0],
])(
  'jacket height %s and position %s share one layout across inner and outer renderers',
  async (height, position, expectedHeight, expectedTop) => {
    const book = render(
      <InteractiveBook
        pages={pages}
        width={320}
        height={480}
        design={{
          binding: {
            overhang: 6,
          },
          jacket: {
            height,
            position,
          },
        }}
      />
    )
    await screen.findByTestId('hardcover')
    expect(meshProps.jacket?.height).toBeCloseTo(expectedHeight)
    expect(meshProps.jacket?.top).toBeCloseTo(expectedTop)
    const root = book.container.querySelector<HTMLElement>('[data-interactive-book]')!
    expect(Number.parseFloat(root.style.getPropertyValue('--book-jacket-height'))).toBeCloseTo(expectedHeight)
    expect(Number.parseFloat(root.style.getPropertyValue('--book-jacket-top'))).toBeCloseTo(expectedTop)
    for (const [index, side, kind] of [
      [1, 'front', 'front-inside-cover'],
      [flipProps.pages.length - 2, 'back', 'back-inside-cover'],
    ] as const) {
      const inside = render(flipProps.pages[index].content)
      const flap = inside.container.querySelector(`[data-book-jacket-flap="${side}"]`)!
      expect(flipProps.pages[index].density).toBe('hard')
      expect(flap.closest('[data-book-binding]')).toHaveAttribute('data-book-binding', kind)
      expect(flap.querySelector('[data-book-scroll]')).toBeNull()
      inside.unmount()
    }
  }
)
test('unified design drives both inner covers and the same illustrated jacket in the 3D preview', async () => {
  const design = {
    frontCover: {
      image: '/cover.jpg',
    },
    paper: {
      background: 'url(paper.jpg)',
    },
    bindingPages: {
      defaults: {
        color: '#123456',
      },
      frontInsideCover: {
        title: '前内封',
      },
      backInsideCover: {
        title: '后内封',
      },
    },
    jacket: {
      artwork: '/panorama.jpg',
      height: '35%' as const,
    },
  }
  const book = render(<InteractiveBook pages={pages} design={design} />)
  await screen.findByTestId('hardcover')
  expect(meshProps.jacket?.frontFlapBackground).toContain('/panorama.jpg')
  expect(meshProps.jacket?.backFlapBackground).toContain('/panorama.jpg')
  const first = render(flipProps.pages.find((page) => page.key === 'inner-cover')!.content)
  const last = render(flipProps.pages.find((page) => page.key === 'back-inner-cover')!.content)
  expect(first.container.querySelector('[data-book-binding]')).toHaveTextContent('前内封')
  expect(last.container.querySelector('[data-book-binding]')).toHaveTextContent('后内封')
  expect(first.container.querySelector('[data-book-binding]')).toHaveStyle('--binding-ink: #123456')
  expect(last.container.querySelector('[data-book-binding]')).toHaveStyle('--binding-ink: #123456')
  book.rerender(
    <InteractiveBook
      pages={pages}
      design={{
        ...design,
        jacket: {
          ...design.jacket,
          artwork: '/new.jpg',
        },
      }}
    />
  )
  expect(meshProps.jacket?.frontFlapBackground).toContain('/new.jpg')
  expect(meshProps.jacket?.backFlapBackground).toContain('/new.jpg')
})
test('a removable jacket wraps the existing hard boards without adding leaves or resetting the preview pose', async () => {
  const props = {
    pages,
    bookTitle: '山海之间',
    design: {
      jacket: {
        front: <p>纸上山海</p>,
        back: <p>山海相逢</p>,
        frontFlap: {
          title: '关于本书',
          content: <p>沿山川读书。</p>,
        },
        backFlap: {
          title: '关于作者',
          content: <p>作者自述。</p>,
        },
      },
    },
  }
  const book = render(<InteractiveBook {...props} />)
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.click(
    screen.getByRole('button', {
      name: '俯视',
    })
  )
  const pose = {
    pitch: meshProps.pitch,
    yaw: meshProps.yaw,
  }
  const keys = flipProps.pages.map((page) => page.key)
  const front = render(flipProps.pages[1].content)
  expect(
    within(front.container).getByRole('region', {
      name: '前勒口',
    })
  ).toHaveTextContent('沿山川读书。')
  expect(flipProps.pages[1].density).toBe('hard')
  const rear = render(flipProps.pages.at(-2)!.content)
  expect(
    within(rear.container).getByRole('region', {
      name: '后勒口',
    })
  ).toHaveTextContent('作者自述。')
  const jacketSwitch = within(
    screen.getByRole('navigation', {
      name: '书本 3D 视角',
    })
  ).getByRole('switch', {
    name: '护封',
  })
  expect(jacketSwitch).toHaveAttribute('aria-checked', 'true')
  fireEvent.click(jacketSwitch)
  expect(jacketSwitch).toHaveAttribute('aria-checked', 'false')
  expect(meshProps.jacket).toBeUndefined()
  expect(meshProps.pitch).toBe(pose.pitch)
  expect(meshProps.yaw).toBe(pose.yaw)
  expect(flipProps.pages.map((page) => page.key)).toEqual(keys)
  front.rerender(flipProps.pages[1].content)
  expect(
    within(front.container).queryByRole('region', {
      name: '前勒口',
    })
  ).not.toBeInTheDocument()
  act(() => meshProps.onReady?.())
  fireEvent.click(jacketSwitch)
  expect(jacketSwitch).toHaveAttribute('aria-checked', 'true')
  expect(meshProps.jacket).toBeDefined()
  book.rerender(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        jacket: false,
      }}
    />
  )
  expect(
    screen.queryByRole('switch', {
      name: '护封',
    })
  ).not.toBeInTheDocument()
  book.rerender(
    <InteractiveBook
      {...props}
      design={{
        ...props?.design,
        frontMatter: false,
        backMatter: false,
      }}
    />
  )
  expect(meshProps.jacket).toBeDefined()
  const contents = render(flipProps.pages[1].content)
  expect(
    within(contents.container).queryByRole('region', {
      name: '前勒口',
    })
  ).not.toBeInTheDocument()
})
test('optional jacket rulers update the shared layout and report the full configuration', async () => {
  const onDustJacketChange = jest.fn()
  const jacket = {
    height: '35%',
    position: 'bottom',
    color: '#bba080',
    frontFlap: {
      title: '开卷',
    },
  } as const
  const book = render(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      onDustJacketChange={onDustJacketChange}
      design={{
        jacket: jacket,
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  const position = screen.getByRole('slider', {
    name: '护封位置',
  })
  const height = screen.getByRole('slider', {
    name: '护封高度',
  })
  const toolbar = screen.getByRole('navigation', {
    name: '书本 3D 视角',
  })
  expect(toolbar).toContainElement(position)
  expect(toolbar).toContainElement(height)
  expect(position).toHaveValue('100')
  expect(height).toHaveValue('35')
  fireEvent.change(height, {
    target: {
      value: '50',
    },
  })
  expect(onDustJacketChange).toHaveBeenLastCalledWith({
    ...jacket,
    height: '50%',
  })
  fireEvent.change(position, {
    target: {
      value: '20',
    },
  })
  expect(onDustJacketChange).toHaveBeenLastCalledWith({
    ...jacket,
    height: '50%',
    position: 0.2,
  })
  const root = book.container.querySelector<HTMLElement>('[data-interactive-book]')!
  expect(Number(root.style.getPropertyValue('--book-jacket-height-ratio'))).toBeCloseTo(0.5)
  expect(Number(root.style.getPropertyValue('--book-jacket-top-ratio'))).toBeCloseTo(0.1)
  act(() => meshProps.onPending?.())
  expect(
    screen.getByRole('slider', {
      name: '护封高度',
    })
  ).toBeEnabled()
  expect(root).not.toHaveAttribute('data-book-preview-pending')
  act(() => meshProps.onReady?.())
  fireEvent.click(
    screen.getByRole('switch', {
      name: '护封',
    })
  )
  /* The rulers stay visible with the jacket off, parked at zero, so the jacket
     can be lifted back on without hunting for the switch. */
  expect(screen.getByRole('slider', { name: '护封位置' })).toHaveValue('0')
  expect(screen.getByRole('slider', { name: '护封高度' })).toHaveValue('0')
})
test('external jacket dimensions replace ruler edits while unrelated changes preserve them', async () => {
  const initial = {
    height: '35%',
    position: 'bottom',
    color: '#123456',
  } as const
  const book = render(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      design={{
        jacket: initial,
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  fireEvent.change(
    screen.getByRole('slider', {
      name: '护封高度',
    }),
    {
      target: {
        value: '50',
      },
    }
  )
  book.rerender(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      design={{
        jacket: {
          ...initial,
          color: '#abcdef',
        },
      }}
    />
  )
  expect(
    screen.getByRole('slider', {
      name: '护封高度',
    })
  ).toHaveValue('50')
  book.rerender(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      design={{
        jacket: {
          ...initial,
          height: '80%',
          position: 'top',
        },
      }}
    />
  )
  expect(
    screen.getByRole('slider', {
      name: '护封高度',
    })
  ).toHaveValue('80')
  expect(
    screen.getByRole('slider', {
      name: '护封位置',
    })
  ).toHaveValue('0')
  book.rerender(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      design={{
        jacket: false,
      }}
    />
  )
  expect(
    screen.queryByRole('slider', {
      name: '护封高度',
    })
  ).toBeNull()
  book.rerender(
    <InteractiveBook
      pages={pages}
      showJacketRulers
      design={{
        jacket: initial,
      }}
    />
  )
  expect(
    screen.getByRole('slider', {
      name: '护封高度',
    })
  ).toHaveValue('35')
})
test.each(['illustrated', 'classic', 'leather', 'golden-jacket', 'editorial-orange'] as const)(
  'surface settings are shared by the %s cover style and update without replacing the book',
  async (coverStyle) => {
    const props = {
      pages: [
        {
          pageNumber: 1,
          content: 'front',
          backContent: 'back',
          background: 'url(front.png)',
          backBackground: 'url(back.png)',
        },
      ],
      design: {
        frontCover: {
          style: coverStyle,
          image: '',
        },
        paper: {
          background: 'url(paper.png)',
        },
        spine: {
          background: 'url(spine.png)',
        },
        bindingPages: {
          frontInsideCover: {
            background: 'url(inside.png)',
            plateBackground: 'transparent',
          },
        },
        frontMatter: {},
        jacket: {
          flapBackground: 'url(flap.png)',
          backFlap: {
            background: 'url(rear.png)',
          },
        },
      },
    }
    const book = render(<InteractiveBook {...props} />)
    await screen.findByTestId('hardcover')
    const root = book.container.querySelector<HTMLElement>('[data-interactive-book]')!
    expect(root.style.getPropertyValue('--book-page-background')).toBe('url(paper.png)')
    const viewport = book.container.querySelector<HTMLElement>('[data-interactive-book-viewport]')!
    expect(viewport.style.getPropertyValue('--book-jacket-front-flap-background')).toBe('url(flap.png)')
    expect(viewport.style.getPropertyValue('--book-jacket-back-flap-background')).toBe('url(rear.png)')
    expect(meshProps.jacket?.frontFlapBackground).toBe('url(flap.png)')
    expect(meshProps.jacket?.backFlapBackground).toBe('url(rear.png)')
    const front = render(flipProps.pages.find((page) => page.key === 'page-0')!.content)
    const back = render(flipProps.pages.find((page) => page.key === 'page-1')!.content)
    expect(front.container.firstElementChild).toHaveStyle('--book-page-background: url(front.png)')
    expect(back.container.firstElementChild).toHaveStyle('--book-page-background: url(back.png)')
    const inside = render(flipProps.pages.find((page) => page.key === 'inner-cover')!.content)
    expect(inside.container.querySelector('[data-book-binding]')).toHaveStyle('--binding-background: url(inside.png)')
    expect(inside.container.querySelector('[data-book-binding]')).toHaveStyle('--binding-plate-background: transparent')
    expect(inside.container.querySelector('[data-book-jacket-flap]')).toHaveStyle(
      '--jacket-flap-background: url(flap.png)'
    )
    const rear = render(flipProps.pages.at(-2)!.content)
    expect(rear.container.querySelector('[data-book-jacket-flap]')).toHaveStyle(
      '--jacket-flap-background: url(rear.png)'
    )
    const spine = render(meshProps.spine)
    expect(spine.container.firstElementChild).toHaveStyle('background: url(spine.png)')
    book.rerender(
      <InteractiveBook
        {...props}
        design={{
          ...props?.design,
          paper: {
            ...props?.design?.paper,
            background: 'url(updated.png)',
          },
          spine: {
            ...props?.design?.spine,
            background: 'url(updated-spine.png)',
          },
        }}
      />
    )
    expect(root.style.getPropertyValue('--book-page-background')).toBe('url(updated.png)')
    expect(render(meshProps.spine).container.firstElementChild).toHaveStyle('background: url(updated-spine.png)')
  }
)
test('a source face background falls back on its reverse side and can be removed', async () => {
  const props = {
    pages: [
      {
        pageNumber: 1,
        content: 'front',
        backContent: 'back',
        background: 'url(front.png)',
      },
    ],
  }
  const book = render(<InteractiveBook {...props} />)
  await screen.findByTestId('hardcover')
  const back = render(flipProps.pages.find((page) => page.key === 'page-1')!.content)
  expect(back.container.firstElementChild).toHaveStyle('--book-page-background: url(front.png)')
  book.rerender(
    <InteractiveBook
      pages={[
        {
          pageNumber: 1,
          content: 'front',
          backContent: 'back',
        },
      ]}
    />
  )
  back.rerender(flipProps.pages.find((page) => page.key === 'page-1')!.content)
  expect((back.container.firstElementChild as HTMLElement).style.getPropertyValue('--book-page-background')).toBe('')
})
test('a jacket keeps its own spine during the CSS whole-book turnover after WebGL failure', async () => {
  const book = render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      design={{
        spine: {
          title: '硬封书脊',
        },
        jacket: {
          spine: <span>护封专用书脊</span>,
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onFailure?.())
  finishFlip(flipProps.pages.length - 1)
  fireEvent.click(
    screen.getByRole('button', {
      name: '封面',
    })
  )
  const turnover = [...book.container.querySelectorAll('[inert][aria-hidden="true"]')].at(-1)!
  const spine = turnover.lastElementChild
  expect(spine).toHaveTextContent('护封专用书脊')
  expect(spine).not.toHaveTextContent('硬封书脊')
})
test('an image book without an alignment leaf offers a direct start-reading action on its title spread', async () => {
  render(<InteractiveBook pages={[]} pageImages={['/one.png', '/two.png']} defaultOpen />)
  await screen.findByTestId('hardcover')
  expect(flipProps.pages.some((page) => page.key === 'contents-end')).toBe(false)
  const contents = render(flipProps.pages.find((page) => page.key === 'contents-0')!.content)
  fireEvent.click(
    within(contents.container).getByRole('button', {
      name: '开始阅读',
    })
  )
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'page-0'))
})

test('media pages use the unified paper layout and fit settings', async () => {
  const book = render(
    <InteractiveBook
      bookTitle="图片书"
      bookAuthor="作者"
      pages={[]}
      pageImages={['/one.png', '/two.png']}
      defaultOpen
    />
  )
  await screen.findByTestId('hardcover')
  const inset = render(flipProps.pages.find((page) => page.key === 'page-0')!.content)
  expect(inset.container.querySelector('[data-book-media-layout="inset"]')).toBeInTheDocument()
  expect(within(inset.container).getByText('图片书')).toBeInTheDocument()
  expect(within(inset.container).getByAltText('第 1 页')).toHaveStyle({ objectFit: 'contain' })
  inset.unmount()

  book.rerender(
    <InteractiveBook
      bookTitle="图片书"
      bookAuthor="作者"
      pages={[]}
      pageImages={['/one.png', '/two.png']}
      defaultOpen
      design={{ paper: { mediaLayout: 'full' } }}
    />
  )
  const full = render(flipProps.pages.find((page) => page.key === 'page-0')!.content)
  expect(full.container.querySelector('[data-book-media-layout="full"]')).toBeInTheDocument()
  expect(within(full.container).queryByText('图片书')).not.toBeInTheDocument()
  expect(within(full.container).queryByText('作者')).not.toBeInTheDocument()
  expect(within(full.container).getByAltText('第 1 页')).toHaveStyle({ objectFit: 'cover' })
  full.unmount()

  book.rerender(
    <InteractiveBook
      pages={[]}
      pageImages={['/one.png', '/two.png']}
      defaultOpen
      design={{ paper: { mediaLayout: 'full', mediaFit: 'contain' } }}
    />
  )
  const contained = render(flipProps.pages.find((page) => page.key === 'page-0')!.content)
  expect(within(contained.container).getByAltText('第 1 页')).toHaveStyle({ objectFit: 'contain' })
})

test('the unified paper design configures the contents and closing page backgrounds', async () => {
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      design={{
        paper: {
          matterBackgrounds: {
            contents: ['url(contents-one.png)', 'url(contents-two.png)'],
            afterword: 'url(afterword.png)',
            colophon: 'url(colophon.png)',
          },
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  for (const [key, expected] of [
    ['contents-0', 'url(contents-one.png)'],
    ['afterword', 'url(afterword.png)'],
    ['colophon', 'url(colophon.png)'],
  ]) {
    const face = render(flipProps.pages.find((page) => page.key === key)!.content)
    expect(face.container.firstElementChild).toHaveStyle(`--book-page-background: ${expected}`)
    face.unmount()
  }
})
test('single-page reading includes the meaningful inside cover before its matching endpaper', async () => {
  render(
    <InteractiveBook
      bookTitle="山海之间"
      bookAuthor="林舟"
      pages={pages}
      mode="single"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages[1].key).toBe('inner-cover')
  const inside = within(render(flipProps.pages[1].content).container)
  expect(
    inside.getByRole('region', {
      name: '封面内页',
    })
  ).toBeInTheDocument()
  expect(inside.getByText('藏书票')).toBeInTheDocument()
  expect(inside.getByText('山海之间')).toBeInTheDocument()
  expect(inside.getByText('林舟')).toBeInTheDocument()
  expect(flipProps.pages[2].key).toBe('endpaper')
  const endpaper = render(flipProps.pages[2].content)
  expect(
    within(endpaper.container).getByRole('button', {
      name: '进入目录',
    })
  ).toBeInTheDocument()
})
test('front binding pages accept independent bookplate and endpaper content', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
        bindingPages: {
          frontInsideCover: {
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
          frontEndpaper: {
            label: '开卷',
            title: '山海之间',
            content: <p>山海有信，纸上相逢。</p>,
            pattern: 'plain',
          },
        },
        frontMatter: {},
      }}
    />
  )
  await screen.findByTestId('hardcover')
  const inside = within(render(flipProps.pages.find((page) => page.key === 'inner-cover')!.content).container)
  expect(
    inside.getByRole('heading', {
      name: '山海书房',
    })
  ).toBeInTheDocument()
  expect(inside.getByText('藏书人：林舟')).toBeInTheDocument()
  expect(inside.getByText('收藏于二〇二六年')).toBeInTheDocument()
  expect(
    inside.getByRole('img', {
      name: '山海书房藏书印',
    })
  ).toHaveAttribute('src', '/bookplate.png')
  const endpaper = within(render(flipProps.pages.find((page) => page.key === 'endpaper')!.content).container)
  expect(endpaper.getByText('开卷')).toBeInTheDocument()
  expect(endpaper.getByText('山海有信，纸上相逢。')).toBeInTheDocument()
})
test.each([1, 2, 3])('rear endpaper and inside back cover form the last spread with %i image faces', async (count) => {
  render(
    <InteractiveBook
      pages={[]}
      pageImages={Array.from(
        {
          length: count,
        },
        (_, index) => `/image-${index}.png`
      )}
      mode="double"
      defaultOpen
      bookTitle="山海之间"
      bookAuthor="林舟"
      design={{
        frontCover: {
          image: '/cover.png',
          publisher: '山海书局',
        },
      }}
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
  expect(
    inside.getByRole('region', {
      name: '封底内页',
    })
  ).toBeInTheDocument()
  expect(inside.getByText('出版者印记')).toBeInTheDocument()
  expect(
    inside.getByRole('heading', {
      name: '山海书局',
    })
  ).toBeInTheDocument()
  fireEvent.click(
    inside.getByRole('button', {
      name: '返回目录',
    })
  )
  expect(requestedPage).toBe(flipProps.pages.findIndex((page) => page.key === 'contents-0'))
})
test('rear binding pages retain independent custom content after returning from the back cover', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="single"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
        bindingPages: {
          backEndpaper: {
            title: '读书记',
            content: <p>记下每一次重读的发现。</p>,
            pattern: 'grid',
          },
          backInsideCover: {
            label: '出版留印',
            title: '山海书局',
            content: <p>以书为伴，常读常新。</p>,
            footer: '山海文库',
          },
        },
        backMatter: {},
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  finishFlip(flipProps.pages.length - 1)
  fireEvent.click(
    screen.getByRole('button', {
      name: /点击返回.*末页/,
    })
  )
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'back-inner-cover'))
  expect(
    screen.getByRole('group', {
      name: '书籍阅读控制',
    })
  ).toHaveTextContent('封底内页')
  const endpaper = within(render(flipProps.pages.find((page) => page.key === 'back-endpaper')!.content).container)
  expect(endpaper.getByText('记下每一次重读的发现。')).toBeInTheDocument()
  const inside = within(render(flipProps.pages.find((page) => page.key === 'back-inner-cover')!.content).container)
  expect(inside.getByText('以书为伴，常读常新。')).toBeInTheDocument()
  expect(inside.getByText('山海文库')).toBeInTheDocument()
  fireEvent.click(
    inside.getByRole('button', {
      name: '从头阅读',
    })
  )
  expect(requestedPage).toBe(1)
})
test('binding copy can be explicitly hidden without restoring default metadata', async () => {
  render(
    <InteractiveBook
      pages={pages}
      mode="single"
      bookTitle="山海之间"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
        bindingPages: {
          frontInsideCover: {
            label: null,
            title: null,
            content: null,
            footer: null,
            pattern: 'plain',
          },
        },
        frontMatter: {},
      }}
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
  const props = {
    pages,
    defaultOpen: true,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
  const book = render(<InteractiveBook {...props} mode="single" />)
  await screen.findByTestId('hardcover')
  finishFlip(1)
  book.rerender(<InteractiveBook {...props} mode="double" />)
  expect(flipProps.startPage).toBe(1)
  expect(
    screen.getByRole('button', {
      name: '上一页',
    })
  ).toBeDisabled()
  expect(
    screen.getByRole('group', {
      name: '书籍阅读控制',
    })
  ).toHaveTextContent('封面内页')
})
test('body position survives contents repagination and a switch to single-page reading', async () => {
  const bookProps = {
    pages: [...pages, ...pages],
    defaultOpen: true,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
  const { rerender } = render(<InteractiveBook {...bookProps} mode="double" />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'page-2'))
  rerender(<InteractiveBook {...bookProps} mode="single" contentsPerPage={1} />)
  expect(flipProps.startPage).toBe(flipProps.pages.findIndex((page) => page.key === 'page-2'))
})
test('an odd number of image pages keeps image numbering and the final spread intact', async () => {
  render(
    <InteractiveBook
      pages={[]}
      pageImages={['/1.png', '/2.png', '/3.png']}
      mode="double"
      defaultOpen
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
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
  const bookProps = {
    pages: [...pages, ...pages],
    mode: 'single',
    defaultOpen: true,
    design: {
      frontCover: {
        image: '/cover.png',
      },
    },
  }
  const { rerender } = render(<InteractiveBook {...bookProps} />)
  await screen.findByTestId('hardcover')
  finishFlip(flipProps.pages.findIndex((page) => page.key === 'afterword'))
  rerender(<InteractiveBook {...bookProps} contentsPerPage={1} />)
  expect(flipProps.startPage).toBe(flipProps.pages.findIndex((page) => page.key === 'afterword'))
})
test('spine joint artwork is passed to the hardcover only when requested', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(meshProps.spineJointArtwork).toBe(false)
  rerender(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
        spine: {
          jointArtwork: true,
        },
      }}
    />
  )
  await waitFor(() => expect(meshProps.spineJointArtwork).toBe(true))
})
test('fore-edge artwork is passed to the hardcover and can be changed', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(meshProps.foreEdgeImage).toBeUndefined()
  rerender(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
        paper: {
          foreEdgeImage: '/edge.png',
        },
      }}
    />
  )
  await waitFor(() => expect(meshProps.foreEdgeImage).toBe('/edge.png'))
  expect(
    document.querySelector<HTMLElement>('[data-interactive-book]')!.style.getPropertyValue('--book-fore-edge-artwork')
  ).toBe('url("/edge.png")')
  rerender(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
        paper: {
          foreEdgeImage: '/other-edge.png',
        },
      }}
    />
  )
  await waitFor(() => expect(meshProps.foreEdgeImage).toBe('/other-edge.png'))
  expect(
    document.querySelector<HTMLElement>('[data-interactive-book]')!.style.getPropertyValue('--book-fore-edge-artwork')
  ).toBe('url("/other-edge.png")')
  rerender(
    <InteractiveBook
      pages={pages}
      design={{
        frontCover: {
          image: '/cover.png',
        },
      }}
    />
  )
  expect(
    document.querySelector<HTMLElement>('[data-interactive-book]')!.style.getPropertyValue('--book-fore-edge-artwork')
  ).toBe('')
})
test('the jacket switch is hidden along with the 3D view controls', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      enable3DViewControls={false}
      design={{
        jacket: {},
      }}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  expect(
    screen.queryByRole('switch', {
      name: '护封',
    })
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('navigation', {
      name: '书本 3D 视角',
    })
  ).not.toBeInTheDocument()
  rerender(
    <InteractiveBook
      pages={pages}
      enable3DViewControls={false}
      showViewControls={false}
      design={{
        jacket: {},
      }}
    />
  )
  expect(
    screen.queryByRole('switch', {
      name: '护封',
    })
  ).not.toBeInTheDocument()
})

test('dark paper marks the book so gutter lighting can drop the cream highlight', async () => {
  const { rerender } = render(<InteractiveBook pages={pages} defaultOpen design={{ paper: { color: '#222a31' } }} />)
  await screen.findByTestId('hardcover')
  expect(document.querySelector('[data-interactive-book]')).toHaveAttribute('data-book-paper', 'dark')

  rerender(<InteractiveBook pages={pages} defaultOpen design={{ paper: { color: '#fbfaf6' } }} />)
  expect(document.querySelector('[data-interactive-book]')).not.toHaveAttribute('data-book-paper')
})

test('paper gutter lighting tokens are clamped without changing page geometry', async () => {
  const { rerender } = render(
    <InteractiveBook pages={pages} defaultOpen design={{ paper: { curvature: 0.8, gutterDepth: 1.4 } }} />
  )
  await screen.findByTestId('hardcover')
  const root = document.querySelector<HTMLElement>('[data-interactive-book]')!
  expect(root.style.getPropertyValue('--book-curvature')).toBe('0.8')
  expect(root.style.getPropertyValue('--book-gutter-depth')).toBe('1')

  rerender(<InteractiveBook pages={pages} defaultOpen design={{ paper: { curvature: 0, gutterDepth: -1 } }} />)
  const flatRoot = document.querySelector<HTMLElement>('[data-interactive-book]')!
  expect(flatRoot.style.getPropertyValue('--book-curvature')).toBe('0')
  expect(flatRoot.style.getPropertyValue('--book-gutter-depth')).toBe('0')
})

test('open reading tilt defaults to flat and stays within the default reading range', async () => {
  const { rerender } = render(<InteractiveBook pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  const wrapper = document.querySelector<HTMLElement>('[data-book-preview-surface]')!
  expect(wrapper.style.getPropertyValue('--book-open-tilt')).toBe('0deg')

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={16} />)
  expect(
    document.querySelector<HTMLElement>('[data-book-preview-surface]')!.style.getPropertyValue('--book-open-tilt')
  ).toBe('16deg')

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={-48} />)
  expect(
    document.querySelector<HTMLElement>('[data-book-preview-surface]')!.style.getPropertyValue('--book-open-tilt')
  ).toBe('0deg')
  expect(flipProps.pitch).toBe(0)

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={360} />)
  expect(flipProps.pitch).toBe(36)

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={-48} openTiltRange={[-360, 360]} />)
  expect(flipProps.pitch).toBe(-48)
  expect(flipProps.rise).toBeGreaterThan(0)

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={360} openTiltRange={[-360, 360]} />)
  expect(flipProps.pitch).toBe(360)
  expect(flipProps.rise).toBe(0)
  expect(document.querySelector('[data-interactive-book]')).not.toHaveAttribute('data-open-3d')

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={400} openTiltRange={[-360, 360]} />)
  expect(flipProps.pitch).toBe(360)
})

test('custom reading tilt ranges clamp values and preserve adjustments when the range changes', async () => {
  const onOpenTiltChange = jest.fn()
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      openTilt={60}
      openTiltRange={[-45, 45]}
      onOpenTiltChange={onOpenTiltChange}
    />
  )
  await screen.findByTestId('hardcover')
  const slider = screen.getByRole('slider', { name: '调整阅读倾角' })
  expect(slider).toHaveAttribute('min', '-45')
  expect(slider).toHaveAttribute('max', '45')
  expect(slider).toHaveValue('45')
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={60} openTiltRange={[-90, 90]} />)
  expect(slider).toHaveValue('60')
  rerender(
    <InteractiveBook
      pages={pages}
      defaultOpen
      openTilt={60}
      openTiltRange={[-45, 45]}
      onOpenTiltChange={onOpenTiltChange}
    />
  )
  expect(slider).toHaveValue('45')
  fireEvent.change(slider, { target: { value: '-30' } })
  expect(onOpenTiltChange).toHaveBeenLastCalledWith(-30)
  expect(flipProps.rise).toBeGreaterThan(0)

  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={60} openTiltRange={[-20, 20]} />)
  expect(slider).toHaveValue('-20')
  expect(flipProps.pitch).toBe(-20)
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={-12} openTiltRange={[-20, 20]} />)
  expect(slider).toHaveValue('-12')
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={-600} openTiltRange={[-720, 720]} />)
  expect(slider).toHaveValue('-600')
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={10} openTiltRange={[20, -20]} />)
  expect(slider).toHaveAttribute('min', '0')
  expect(slider).toHaveAttribute('max', '36')
  expect(slider).toHaveValue('10')
})

test('the reading toolbar shows the slider and current angle without opening a panel', async () => {
  const onOpenTiltChange = jest.fn()
  render(<InteractiveBook pages={pages} defaultOpen openTilt={16} onOpenTiltChange={onOpenTiltChange} />)
  await screen.findByTestId('hardcover')
  const slider = screen.getByRole('slider', { name: '调整阅读倾角' })
  expect(screen.queryByRole('button', { name: '阅读倾角' })).not.toBeInTheDocument()
  expect(slider).toHaveAttribute('min', '0')
  expect(slider).toHaveAttribute('max', '36')
  expect(slider).toHaveValue('16')
  expect(screen.getByText('16°')).toBeVisible()
  for (const value of [0, 2, 4, 16, 32, 36]) {
    fireEvent.change(slider, { target: { value: String(value) } })
    expect(onOpenTiltChange).toHaveBeenLastCalledWith(value)
    expect(slider).toHaveAttribute('aria-valuetext', `${value}°`)
    expect(screen.getByText(`${value}°`)).toBeVisible()
  }
  slider.focus()
  fireEvent.keyDown(slider, { key: 'Home' })
  expect(stopCalls).not.toHaveBeenCalled()
  const book = document.querySelector<HTMLElement>('[data-interactive-book]')!
  book.focus()
  fireEvent.keyDown(book, { key: 'Escape' })
  expect(stopCalls).toHaveBeenCalledTimes(1)
})

test('fractional reading angles and ranges stay consistent with the slider', async () => {
  const onOpenTiltChange = jest.fn()
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      openTilt={0}
      openTiltRange={[-0.5, 1.5]}
      onOpenTiltChange={onOpenTiltChange}
    />
  )
  await screen.findByTestId('hardcover')
  const slider = screen.getByRole('slider', { name: '调整阅读倾角' })
  expect(slider).toHaveAttribute('step', 'any')
  expect(slider).toHaveValue('0')
  fireEvent.change(slider, { target: { value: '0.25' } })
  expect(slider).toHaveValue('0.25')
  expect(slider).toHaveAttribute('aria-valuetext', '0.25°')
  expect(onOpenTiltChange).toHaveBeenLastCalledWith(0.25)
  fireEvent.keyDown(slider, { key: 'ArrowRight' })
  expect(slider).toHaveValue('1.25')
  expect(onOpenTiltChange).toHaveBeenLastCalledWith(1.25)
})

test('the open tilt control can be hidden without removing navigation', async () => {
  render(<InteractiveBook pages={pages} defaultOpen showOpenTiltControl={false} />)
  await screen.findByTestId('hardcover')
  expect(screen.getByRole('group', { name: '书籍阅读控制' })).toBeInTheDocument()
  expect(screen.queryByRole('slider', { name: '调整阅读倾角' })).not.toBeInTheDocument()
})

test('an open spread mounts the 3D page block and marks hard-cover sides', async () => {
  const { rerender } = render(<InteractiveBook pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  const root = document.querySelector<HTMLElement>('[data-interactive-book]')!
  expect(root.querySelector('[data-open-page-blocks]')).not.toBeInTheDocument()
  expect(root.style.getPropertyValue('--book-open-stack-depth')).toBe('18px')
  expect(root.querySelector('[data-book-preview-surface]')).toHaveAttribute('data-open-hard-side')
  expect(root.querySelector('[data-open-ribbon-tail]')).not.toBeInTheDocument()
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={16} />)
  const strand = root.querySelector<HTMLElement>('[data-book-ribbon="strand"]')!
  expect(strand.style.getPropertyValue('--ribbon-tail')).toBe('18px')
  expect(root.querySelectorAll('[data-book-ribbon="strand"]')).toHaveLength(1)
  expect(root.querySelectorAll('[data-open-stack]')).toHaveLength(1)
  expect(root.querySelector('[data-open-stack="right"] [data-open-tail-edge]')).toBeInTheDocument()
  rerender(<InteractiveBook pages={pages} defaultOpen openTilt={16} design={{ binding: { ribbon: false } }} />)
  expect(root.querySelector('[data-book-ribbon]')).not.toBeInTheDocument()
})

test('panel edits update typography immediately and report patches without a controlled prop', async () => {
  const onReadingSettingsChange = jest.fn()
  render(<InteractiveBook pages={pages} defaultOpen onReadingSettingsChange={onReadingSettingsChange} />)
  await screen.findByTestId('hardcover')
  fireEvent.click(screen.getByTitle('阅读设置'))
  const dialog = screen.getByRole('dialog', { name: '阅读设置' })
  fireEvent.change(within(dialog).getByRole('slider', { name: /字号/ }), { target: { value: '20' } })
  expect(onReadingSettingsChange).toHaveBeenCalledWith({ fontSize: 20 })
  expect(document.querySelector('[data-interactive-book]')?.getAttribute('data-book-typography')).toContain('fontSize')
  fireEvent.change(within(dialog).getByRole('slider', { name: /字号/ }), { target: { value: '24' } })
  expect(within(dialog).getByRole('slider', { name: /字号/ })).toHaveValue('24')
  expect(document.querySelector('[data-interactive-book]')?.getAttribute('data-book-typography')).toContain('fontSize')
})

test('controlled reading settings drive panel values and typography when the prop changes', async () => {
  const onReadingSettingsChange = jest.fn()
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      readingSettings={{ fontSize: 22, align: 'justify' }}
      onReadingSettingsChange={onReadingSettingsChange}
    />
  )
  await screen.findByTestId('hardcover')
  fireEvent.click(screen.getByTitle('阅读设置'))
  const dialog = screen.getByRole('dialog', { name: '阅读设置' })
  expect(within(dialog).getByRole('slider', { name: /字号/ })).toHaveValue('22')
  expect(within(dialog).getByRole('radio', { name: '两端对齐' })).toBeChecked()
  expect(document.querySelector('[data-interactive-book]')?.getAttribute('data-book-typography')).toContain('textAlign')

  rerender(
    <InteractiveBook
      pages={pages}
      defaultOpen
      readingSettings={{ fontSize: 26, font: 'kai' }}
      onReadingSettingsChange={onReadingSettingsChange}
    />
  )
  expect(within(dialog).getByRole('slider', { name: /字号/ })).toHaveValue('26')
  expect(within(dialog).getByRole('radio', { name: '楷体' })).toBeChecked()
  expect(document.querySelector('[data-interactive-book]')?.getAttribute('data-book-typography')).not.toContain(
    'textAlign'
  )

  fireEvent.change(within(dialog).getByRole('slider', { name: /字号/ }), { target: { value: '18' } })
  expect(onReadingSettingsChange).toHaveBeenCalledWith({ fontSize: 18 })
  expect(within(dialog).getByRole('slider', { name: /字号/ })).toHaveValue('26')
})

test('reading settings extra renders node or render-prop content inside the built-in panel', async () => {
  const { rerender } = render(
    <InteractiveBook pages={pages} defaultOpen readingSettingsExtra={<span>Theme section</span>} />
  )
  await screen.findByTestId('hardcover')
  fireEvent.click(screen.getByTitle('阅读设置'))
  const dialog = screen.getByRole('dialog', { name: '阅读设置' })
  expect(within(dialog).getByText('Theme section')).toBeVisible()
  expect(dialog.querySelector('[data-book-reading-settings-extra]')).toBeInTheDocument()

  const onClose = jest.fn()
  rerender(
    <InteractiveBook
      pages={pages}
      defaultOpen
      onReadingSettingsOpenChange={onClose}
      readingSettingsExtra={({ close, textEnabled, paddingEnabled }) => (
        <button type="button" onClick={close}>
          {`${textEnabled}-${paddingEnabled}`}
        </button>
      )}
    />
  )
  const extraButton = within(dialog).getByRole('button', { name: 'true-true' })
  fireEvent.click(extraButton)
  expect(screen.queryByRole('dialog', { name: '阅读设置' })).not.toBeInTheDocument()
  expect(onClose).toHaveBeenLastCalledWith(false)
})

test('toolbar turn-style and sound buttons notify controlled callbacks', async () => {
  const onPageTurnStyleChange = jest.fn()
  const onSoundChange = jest.fn()
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      pageTurnStyle="fold"
      enableSound
      onPageTurnStyleChange={onPageTurnStyleChange}
      onSoundChange={onSoundChange}
    />
  )
  await screen.findByTestId('hardcover')
  fireEvent.click(screen.getByTitle('切换为整页平移'))
  expect(onPageTurnStyleChange).toHaveBeenLastCalledWith('slide')
  expect(flipProps.turnStyle).toBe('slide')
  fireEvent.click(screen.getByTitle('关闭音效'))
  expect(onSoundChange).toHaveBeenLastCalledWith(false)
  expect(screen.getByTitle('开启音效')).toBeInTheDocument()
})

test('reducedMotion prop and system preference reduce page flip motion', async () => {
  const { rerender } = render(<InteractiveBook pages={pages} defaultOpen reducedMotion />)
  await screen.findByTestId('hardcover')
  expect(flipProps.reducedMotion).toBe(true)
  rerender(<InteractiveBook pages={pages} defaultOpen reducedMotion={false} />)
  expect(flipProps.reducedMotion).toBe(false)
  const matchMedia = window.matchMedia as jest.Mock
  matchMedia.mockImplementation(() => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  rerender(<InteractiveBook pages={pages} defaultOpen reducedMotion={false} key="system" />)
  await waitFor(() => expect(flipProps.reducedMotion).toBe(true))
})

test('imperative handle opens and closes the reading settings panel and reports state', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onReadingSettingsOpenChange = jest.fn()
  render(
    <InteractiveBook ref={ref} pages={pages} defaultOpen onReadingSettingsOpenChange={onReadingSettingsOpenChange} />
  )
  await screen.findByTestId('hardcover')
  act(() => ref.current?.openReadingSettings())
  expect(screen.getByRole('dialog', { name: '阅读设置' })).toBeInTheDocument()
  expect(onReadingSettingsOpenChange).toHaveBeenLastCalledWith(true)
  act(() => ref.current?.closeReadingSettings())
  expect(screen.queryByRole('dialog', { name: '阅读设置' })).not.toBeInTheDocument()
  expect(onReadingSettingsOpenChange).toHaveBeenLastCalledWith(false)
})

test('a host settings trigger does not dismiss the panel on pointerdown', async () => {
  render(<InteractiveBook pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  const hostTrigger = document.createElement('button')
  hostTrigger.setAttribute('data-book-reading-settings-trigger', 'true')
  hostTrigger.textContent = 'Host settings'
  document.body.appendChild(hostTrigger)
  try {
    fireEvent.click(screen.getByTitle('阅读设置'))
    const dialog = screen.getByRole('dialog', { name: '阅读设置' })
    fireEvent.pointerDown(hostTrigger)
    expect(dialog).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog', { name: '阅读设置' })).not.toBeInTheDocument()
  } finally {
    hostTrigger.remove()
  }
})

test('hide toolbar stays available from the panel and reports the restore patch', async () => {
  const onReadingSettingsChange = jest.fn()
  render(<InteractiveBook pages={pages} defaultOpen onReadingSettingsChange={onReadingSettingsChange} />)
  await screen.findByTestId('hardcover')
  fireEvent.click(screen.getByTitle('阅读设置'))
  const dialog = screen.getByRole('dialog', { name: '阅读设置' })
  fireEvent.click(within(dialog).getByRole('switch', { name: '隐藏阅读工具栏' }))
  expect(onReadingSettingsChange).toHaveBeenLastCalledWith({ hideToolbar: true })
  expect(dialog).toBeInTheDocument()
  fireEvent.click(screen.getByTitle('阅读设置'))
  expect(screen.queryByRole('dialog', { name: '阅读设置' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByTitle('显示阅读工具栏'))
  expect(onReadingSettingsChange).toHaveBeenLastCalledWith({ hideToolbar: false })
})

test('a trailing BookPage without backContent does not create a blank face', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={[{ pageNumber: 1, content: <p>只有正面</p> }]}
      defaultOpen
      design={{ generatedPages: false }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.pages.map((page) => page.key).filter((key) => key.startsWith('page-'))).toEqual(['page-0'])
  rerender(
    <InteractiveBook
      pages={[{ pageNumber: 1, content: <p>正面</p>, backContent: null }]}
      defaultOpen
      design={{ generatedPages: false }}
    />
  )
  expect(flipProps.pages.map((page) => page.key).filter((key) => key.startsWith('page-'))).toEqual(['page-0', 'page-1'])
})

test('rendered text faces expose native source index, offset and end attributes', async () => {
  render(<InteractiveBook pages={pages} defaultOpen />)
  await screen.findByTestId('hardcover')
  const body = renderInnerPages()
  const face = body.container.querySelector('[data-book-source-index="0"]')!
  expect(face).toHaveAttribute('data-book-source-face', '1')
  expect(face).toHaveAttribute('data-book-source-offset', '0')
  expect(face).toHaveAttribute('data-book-source-end', '3')
})

test('readingLocation anchors the initial spread and reports source locations', async () => {
  const onReadingLocationChange = jest.fn()
  const readingLocation = { index: 2, offset: 0 }
  render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      mode="single"
      design={{ generatedPages: false }}
      readingLocation={readingLocation}
      onReadingLocationChange={onReadingLocationChange}
    />
  )
  await waitFor(() => expect(flipProps.startPage).toBe(3))
  finishFlip(3)
  expect(onReadingLocationChange).toHaveBeenLastCalledWith(readingLocation, false)
  finishFlip(4)
  expect(onReadingLocationChange).toHaveBeenLastCalledWith({ index: 3, offset: 0 }, true)
})

test('changing readingLocation externally navigates the page engine', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      mode="single"
      design={{ generatedPages: false }}
      readingLocation={{ index: 0, offset: 0 }}
    />
  )
  requestedPage = 0
  enginePageOverride = 0
  rerender(
    <InteractiveBook
      pages={pages}
      defaultOpen
      mode="single"
      design={{ generatedPages: false }}
      readingLocation={{ index: 2, offset: 0 }}
    />
  )
  await waitFor(() => expect(requestedPage).toBe(3))
})

test('flipToSource jumps between source faces and preserves exact locations within the current spread', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onReadingLocationChange = jest.fn()
  render(
    <InteractiveBook
      ref={ref}
      pages={pages}
      defaultOpen
      mode="single"
      design={{ generatedPages: false }}
      readingLocation={{ index: 0, offset: 0 }}
      onReadingLocationChange={onReadingLocationChange}
    />
  )
  requestedPage = 0
  enginePageOverride = 2
  const exact = { index: 1, offset: 2 }
  act(() => expect(ref.current?.flipToSource(exact)).toBe(true))
  expect(requestedPage).toBe(2)
  expect(onReadingLocationChange).toHaveBeenLastCalledWith(exact, false)

  requestedPage = 0
  enginePageOverride = 0
  act(() => expect(ref.current?.flipToSource({ index: 2, offset: 0 })).toBe(true))
  expect(requestedPage).toBe(3)
})

test('a controlled readingLocation skips loading the cover scene until it is needed', async () => {
  const { rerender } = render(
    <InteractiveBook
      pages={pages}
      defaultOpen
      mode="single"
      design={{ generatedPages: false }}
      readingLocation={{ index: 2, offset: 0 }}
    />
  )
  await act(async () => {
    await Promise.resolve()
  })
  expect(screen.queryByTestId('hardcover')).not.toBeInTheDocument()
  rerender(<InteractiveBook pages={pages} defaultOpen mode="single" design={{ generatedPages: false }} />)
  expect(await screen.findByTestId('hardcover')).toBeInTheDocument()
})

test('cover joint artwork option is passed through to the hardcover renderer', async () => {
  render(<InteractiveBook pages={pages} design={{ spine: { jointArtwork: 'cover' } }} />)
  await screen.findByTestId('hardcover')
  expect(meshProps.spineJointArtwork).toBe('cover')
})

test('entry navigation counts omitted backs, explicit blank backs and reflowed text', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onPageChange = jest.fn()
  const onReadingLocationChange = jest.fn()
  const props = {
    ref,
    pages: [{ content: 'abcdefgh' }, { content: 'entry 2', backContent: null }, { content: 'third' }],
    mode: 'single' as const,
    defaultOpen: true,
    defaultPage: 1,
    design: { generatedPages: false },
    onPageChange,
    onReadingLocationChange,
  }
  const { rerender } = render(<InteractiveBook {...props} />)
  await screen.findByTestId('hardcover')
  expect(flipProps.startPage).toBe(2)
  finishFlip(2)
  expect(onPageChange).toHaveBeenLastCalledWith(1)
  act(() => ref.current!.flipTo(2))
  expect(requestedPage).toBe(4)
  finishFlip(4)
  expect(onPageChange).toHaveBeenLastCalledWith(2)
  expect(onReadingLocationChange).toHaveBeenLastCalledWith({ index: 3, offset: 0 }, true)

  mockBodySliceLength = 4
  rerender(<InteractiveBook {...props} page={1} readingSettings={{ fontSize: 28 }} />)
  const keys = flipProps.pages.map((page) => page.key)
  expect(keys.slice(1, 8)).toEqual([
    'page-0',
    'page-0-cont-4',
    'page-1',
    'page-1-cont-4',
    'page-2',
    'page-3',
    'page-3-cont-4',
  ])
  expect(requestedPage).toBe(3)
  finishFlip(3)
  finishFlip(4)
  finishFlip(5)
  expect(onPageChange.mock.calls).toEqual([[1], [2], [1]])
  act(() => ref.current!.flipTo(2))
  expect(requestedPage).toBe(6)
})

test('selecting either entry in the same spread reports the requested entry', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onPageChange = jest.fn()
  render(
    <InteractiveBook
      ref={ref}
      pages={[{ content: 'one' }, { content: 'two' }, { content: 'three' }]}
      mode="double"
      defaultOpen
      defaultPage={1}
      onPageChange={onPageChange}
      design={{ generatedPages: false }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.startPage).toBe(1)
  finishFlip(1)
  expect(onPageChange).toHaveBeenLastCalledWith(1)
  act(() => ref.current!.flipTo(0))
  expect(onPageChange).toHaveBeenLastCalledWith(0)
})

test('image books keep two source faces per logical entry in single-page mode', async () => {
  const ref = createRef<InteractiveBookHandle>()
  const onPageChange = jest.fn()
  render(
    <InteractiveBook
      ref={ref}
      pageImages={['/1.png', '/2.png', '/3.png']}
      mode="single"
      defaultOpen
      defaultPage={1}
      onPageChange={onPageChange}
      design={{ generatedPages: false }}
    />
  )
  await screen.findByTestId('hardcover')
  expect(flipProps.startPage).toBe(3)
  finishFlip(3)
  expect(onPageChange).toHaveBeenLastCalledWith(1)
})

test('defaultPage is used on the first cover opening and gives way to the front matter on reopening', async () => {
  render(
    <InteractiveBook
      pages={[{ content: 'one' }, { content: 'two' }, { content: 'three' }]}
      mode="single"
      defaultPage={2}
    />
  )
  await screen.findByTestId('hardcover')
  act(() => meshProps.onReady?.())
  const openCover = () => fireEvent.click(screen.getByRole('button', { name: /点击打开/ }))
  openCover()
  const third = flipProps.pages.findIndex((part) => part.key === 'page-2')
  expect(requestedPage).toBe(third)
  expect(flipProps.startPage).toBe(third)
  finishFlip(0)
  act(() => meshProps.onReady?.())
  openCover()
  expect(flipProps.startPage).toBe(1)
})

test('a controlled host receives only the distant requested entry when it echoes page changes', async () => {
  const onPageChange = jest.fn()
  function ControlledBook() {
    const [page, setPage] = useState(0)
    return (
      <>
        <button onClick={() => setPage(3)}>第四条</button>
        <InteractiveBook
          defaultOpen
          page={page}
          mode="single"
          design={{ generatedPages: false }}
          pages={[{ content: 'one' }, { content: 'two' }, { content: 'three' }, { content: 'four' }]}
          onPageChange={(next: number) => {
            onPageChange(next)
            setPage(next)
          }}
        />
      </>
    )
  }
  render(<ControlledBook />)
  await screen.findByTestId('hardcover')
  expect(onPageChange).toHaveBeenLastCalledWith(0)
  fireEvent.click(screen.getByText('第四条'))
  expect(flipProps.startPage).toBe(4)
  expect(onPageChange.mock.calls).toEqual([[0], [3]])
})

test('numeric width and height props resize the page before the size probe reports', async () => {
  const book = render(<InteractiveBook pages={pages} defaultOpen width={320} height={480} />)
  await screen.findByTestId('hardcover')
  expect(flipProps.width).toBe(320)
  expect(flipProps.height).toBe(480)
  book.rerender(<InteractiveBook pages={pages} defaultOpen width={280} height={420} />)
  expect(flipProps.width).toBe(280)
  expect(flipProps.height).toBe(420)
})
