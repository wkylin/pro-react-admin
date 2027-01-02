jest.mock('./closedBookEngine', () => {
  const React = require('react') as typeof import('react')
  return {
    loadClosedBookScene: async () => ({
      ClosedBookScene: ({ onReady }: { onReady: () => void }) => {
        React.useEffect(() => {
          onReady()
        }, [onReady])
        return React.createElement('div', { 'data-testid': 'closed-scene' })
      },
    }),
    enqueueClosedBookCapture: async (task: () => Promise<unknown>) => task(),
    rasterizeClosedBookFaces: async (nodes: HTMLElement[]) => nodes.map(() => document.createElement('canvas')),
  }
})

const { render, screen, waitFor } = require('@testing-library/react') as typeof import('@testing-library/react')
const InteractiveBook = require('./index').default as typeof import('./index').default
const InteractiveBookScene = require('./InteractiveBookScene')
  .default as typeof import('./InteractiveBookScene').default
const { resetClosedBookWebGLSupport } = require('./InteractiveBookScene') as typeof import('./InteractiveBookScene')
const { resolveBookOrientation, resolveBookPosition } =
  require('./closedBookTypes') as typeof import('./closedBookTypes')

beforeEach(() => {
  resetClosedBookWebGLSupport()
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
    getExtension: () => ({ loseContext() {} }),
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext
  window.matchMedia = jest.fn().mockImplementation(() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})

test('closed orientation falls back to tilt and the negated rotation', () => {
  expect(resolveBookOrientation(undefined, 0, -18)).toEqual({ x: 0, y: 18, z: 0 })
  expect(resolveBookOrientation({ x: -48, y: 24, z: 12 }, 4, 24)).toEqual({ x: -48, y: 24, z: 12 })
  expect(resolveBookPosition({ x: 12 })).toEqual({ x: 12, y: 0, z: 0 })
})

test('a closed book skips the reader chrome', () => {
  render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} />
    </InteractiveBookScene>
  )
  expect(document.querySelector('[data-interactive-book-scene]')).toBeTruthy()
  expect(document.querySelector('[data-book-closed]')).toBeTruthy()
  expect(document.querySelector('[data-interactive-book]')).toBeNull()
  expect(screen.queryByTitle('合上书籍')).toBeNull()
  expect(screen.getByRole('button', { name: '选择《潮线手记》' })).toBeTruthy()
})

test('an open reader still mounts without closed mode', async () => {
  render(<InteractiveBook bookTitle="潮线手记" pages={[{ pageNumber: 1, content: <p>正文</p> }]} />)
  expect(document.querySelector('[data-interactive-book]')).toBeTruthy()
  expect(document.querySelector('[data-book-closed]')).toBeNull()
})

test('several closed books share one scene and keep a cover face for measuring', async () => {
  render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} />
      <InteractiveBook
        closed
        bookId="shelf-2"
        bookTitle="夜航图"
        width={180}
        height={260}
        position={{ x: 80, y: 0, z: 12 }}
        orientation={{ x: -86, y: 8, z: 4 }}
      />
    </InteractiveBookScene>
  )
  expect(document.querySelectorAll('[data-interactive-book-scene]')).toHaveLength(1)
  expect(document.querySelectorAll('[data-book-closed]')).toHaveLength(2)
  expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"] [data-book-cover-face]')).toBeTruthy()
  await waitFor(() => {
    expect(screen.getByTestId('closed-scene')).toBeTruthy()
    expect(document.querySelector('[data-interactive-book-scene]')).toHaveAttribute('data-book-scene-ready', 'true')
    expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"]')).toHaveAttribute(
      'data-book-ready',
      'true'
    )
  })
})

test('a closed book stays out of the reader keyboard registry', () => {
  render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} />
    </InteractiveBookScene>
  )
  expect(document.querySelector('[data-interactive-book]')).toBeNull()
})

test('a stable capture height keeps the closed texture while the displayed height changes', async () => {
  const view = render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={220} captureHeight={260} />
    </InteractiveBookScene>
  )
  const spine = document.querySelector('[data-book-spine-texture]') as HTMLElement | null
  expect(spine).toBeTruthy()
  expect(Number.parseFloat(spine!.style.height)).toBe(268)
  await waitFor(() => {
    expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"]')).toHaveAttribute(
      'data-book-ready',
      'true'
    )
  })
  expect(document.querySelector('[data-book-spine-texture]')).toBeNull()

  view.rerender(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} captureHeight={260} />
    </InteractiveBookScene>
  )
  await new Promise((resolve) => window.setTimeout(resolve, 160))
  expect(document.querySelector('[data-book-spine-texture]')).toBeNull()
  expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"]')).toHaveAttribute(
    'data-book-ready',
    'true'
  )
})

test('changing the displayed height redraws the closed texture', async () => {
  const view = render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={220} />
    </InteractiveBookScene>
  )
  await waitFor(() => {
    expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"]')).toHaveAttribute(
      'data-book-ready',
      'true'
    )
  })
  view.rerender(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} />
    </InteractiveBookScene>
  )
  await waitFor(() => {
    const spine = document.querySelector('[data-book-spine-texture]') as HTMLElement | null
    expect(spine).toBeTruthy()
    expect(Number.parseFloat(spine!.style.height)).toBe(268)
  })
})

test('a hidden closed book still prepares its artwork', async () => {
  render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook closed hidden bookId="shelf-1" bookTitle="潮线手记" width={180} height={260} />
    </InteractiveBookScene>
  )
  await waitFor(() => {
    expect(document.querySelector('[data-book-closed][data-book-id="shelf-1"]')).toHaveAttribute(
      'data-book-ready',
      'true'
    )
  })
})

test('without WebGL the shared scene shows a flat fallback for each book', async () => {
  HTMLCanvasElement.prototype.getContext = jest.fn(
    () => null
  ) as unknown as typeof HTMLCanvasElement.prototype.getContext
  render(
    <InteractiveBookScene style={{ width: 640, height: 420 }}>
      <InteractiveBook
        closed
        bookId="shelf-1"
        bookTitle="潮线手记"
        width={180}
        height={260}
        orientation={{ x: 0, y: 90, z: 0 }}
      />
    </InteractiveBookScene>
  )
  await waitFor(() => {
    expect(document.querySelector('[data-interactive-book-scene]')).toHaveAttribute('data-book-scene-failed', 'true')
  })
  expect(screen.getByRole('button', { name: 'shelf-1' })).toBeTruthy()
  expect(screen.queryByTestId('closed-scene')).toBeNull()
})
