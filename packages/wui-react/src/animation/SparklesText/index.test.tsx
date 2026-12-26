import React, { Profiler } from 'react'
import { act, render } from '@testing-library/react'
import SparklesText from './index'

jest.mock('motion/react', () => ({
  motion: {
    svg: ({
      children,
      ...props
    }: React.SVGProps<SVGSVGElement> & { initial?: unknown; animate?: unknown; transition?: unknown }) => {
      const { initial, animate, transition, ...svgProps } = props
      void initial
      void animate
      void transition
      return <svg {...svgProps}>{children}</svg>
    },
  },
}))

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

test('sparkles do not rerender while their positions and lifetimes are unchanged', () => {
  jest.useFakeTimers()
  jest.spyOn(Math, 'random').mockReturnValue(0)
  const setTimer = jest.spyOn(globalThis, 'setTimeout')
  const clearTimer = jest.spyOn(globalThis, 'clearTimeout')
  const onRender = jest.fn()
  const view = render(
    <Profiler id="sparkles" onRender={onRender}>
      <SparklesText text="Shine" sparklesCount={1} />
    </Profiler>
  )
  const original = view.container.querySelector('svg')
  const before = onRender.mock.calls.length
  for (let i = 0; i < 10; i++) act(() => jest.advanceTimersByTime(100))
  expect(onRender.mock.calls.length - before).toBe(0)
  act(() => jest.advanceTimersByTime(5000))
  expect(view.container.querySelector('svg')).not.toBe(original)
  const lastScheduled = setTimer.mock.calls.findLastIndex(([, delay]) => delay === 5000)
  expect(lastScheduled).toBeGreaterThanOrEqual(0)
  const pendingTimer = setTimer.mock.results[lastScheduled]?.value
  view.unmount()
  expect(clearTimer).toHaveBeenCalledWith(pendingTimer)
})

test('coalesces nearby expirations with the maximum sparkle count', () => {
  jest.useFakeTimers()
  let index = 0
  jest.spyOn(Math, 'random').mockImplementation(() => ((index++ * 127) % 997) / 997)
  const onRender = jest.fn()
  const view = render(
    <Profiler id="sparkles" onRender={onRender}>
      <SparklesText text="Shine" sparklesCount={500} />
    </Profiler>
  )
  const before = onRender.mock.calls.length
  for (let i = 0; i < 800; i++) act(() => jest.advanceTimersByTime(10))
  const updates = onRender.mock.calls.length - before
  // Stars live for at least five seconds; even a dense set of expirations
  // should trigger no more than ten React updates per second afterward.
  expect(updates).toBeGreaterThan(0)
  expect(updates).toBeLessThanOrEqual(31)
  view.unmount()
})
