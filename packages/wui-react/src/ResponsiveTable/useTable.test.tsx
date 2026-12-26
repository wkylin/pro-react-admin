import React from 'react'
import { act, render, screen } from '@testing-library/react'
import useTable from './useTable'

const initialRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 1000,
  bottom: 600,
  width: 1000,
  height: 600,
  toJSON: () => ({}),
}
const originalObserver = globalThis.ResizeObserver
let observedScroll: { x: number; y: number }

afterEach(() => {
  globalThis.ResizeObserver = originalObserver
  jest.restoreAllMocks()
})

function TableHarness() {
  const { containerRef, tableScroll } = useTable()
  observedScroll = tableScroll
  return <div ref={containerRef} data-testid="table">{`${tableScroll.x}x${tableScroll.y}`}</div>
}

test('coalesces resize notifications and cleans up pending measurements', () => {
  let observerCallback: ResizeObserverCallback = () => {}
  const disconnect = jest.fn()
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      observerCallback = callback
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  }
  let rect = initialRect
  const measure = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => rect)
  const frames = new Map<number, FrameRequestCallback>()
  let nextFrame = 0
  const request = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(++nextFrame, callback)
    return nextFrame
  })
  const cancel = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id)
  })
  const view = render(<TableHarness />)
  expect(screen.getByTestId('table')).toHaveTextContent('1000x480')
  measure.mockClear()
  rect = { ...initialRect, width: 1200, height: 700, right: 1200, bottom: 700 }
  act(() => {
    for (let i = 0; i < 50; i++) observerCallback([], {} as ResizeObserver)
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(measure).not.toHaveBeenCalled()
  act(() => {
    const frame = frames.get(1)!
    frames.delete(1)
    frame(16)
  })
  expect(measure).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('table')).toHaveTextContent('1200x580')
  const previousScroll = observedScroll
  act(() => observerCallback([], {} as ResizeObserver))
  act(() => {
    const frame = frames.get(2)!
    frames.delete(2)
    frame(32)
  })
  expect(observedScroll).toBe(previousScroll)
  act(() => observerCallback([], {} as ResizeObserver))
  view.unmount()
  expect(disconnect).toHaveBeenCalled()
  expect(cancel).toHaveBeenCalledWith(3)
  act(() => observerCallback([], {} as ResizeObserver))
  expect(request).toHaveBeenCalledTimes(3)
})

test('coalesces window resize when ResizeObserver is unavailable', () => {
  globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver
  let rect = initialRect
  const measure = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => rect)
  let scheduled: FrameRequestCallback | undefined
  const request = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    scheduled = callback
    return 1
  })
  const view = render(<TableHarness />)
  measure.mockClear()
  rect = { ...initialRect, width: 1100, right: 1100 }
  act(() => {
    for (let i = 0; i < 50; i++) window.dispatchEvent(new Event('resize'))
  })
  expect(request).toHaveBeenCalledTimes(1)
  expect(measure).not.toHaveBeenCalled()
  act(() => scheduled?.(16))
  expect(measure).toHaveBeenCalledTimes(1)
  expect(screen.getByTestId('table')).toHaveTextContent('1100x480')
  view.unmount()
  window.dispatchEvent(new Event('resize'))
  expect(request).toHaveBeenCalledTimes(1)
})
