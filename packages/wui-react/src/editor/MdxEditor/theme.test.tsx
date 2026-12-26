import { act, fireEvent, render, screen } from '@testing-library/react'

jest.mock('lowlight', () => ({
  common: {},
  createLowlight: () => ({
    listLanguages: () => [],
    highlight: () => ({ children: [] }),
    highlightAuto: () => ({ children: [] }),
  }),
}))
jest.mock('marked', () => ({ marked: { parse: (value: string) => value } }))
const { default: ProMdxEditor } = require('./index') as typeof import('./index')

test('reports pointer and keyboard theme changes with their origin', () => {
  const onThemeChange = jest.fn()
  const { rerender } = render(<ProMdxEditor theme="light" onThemeChange={onThemeChange} />)
  const button = screen.getByRole('button', { name: 'Toggle theme' })
  fireEvent.click(button, { detail: 1, clientX: 130, clientY: 45 })
  expect(onThemeChange).toHaveBeenLastCalledWith('dark', { x: 130, y: 45 })

  rerender(<ProMdxEditor theme="dark" onThemeChange={onThemeChange} />)
  jest.spyOn(button, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 20,
    width: 40,
    height: 30,
  } as DOMRect)
  fireEvent.click(button, { detail: 0 })
  expect(onThemeChange).toHaveBeenLastCalledWith('light', { x: 30, y: 35 })
})

test('rapid consecutive toggles request both directions before the controlled theme updates', () => {
  const onThemeChange = jest.fn()
  render(<ProMdxEditor theme="light" onThemeChange={onThemeChange} />)
  const button = screen.getByRole('button', { name: 'Toggle theme' })
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })
  expect(onThemeChange.mock.calls.map(([theme]: ['light' | 'dark']) => theme)).toEqual(['dark', 'light'])
})

test('a controlled editor keeps requesting the actual theme when its parent does not update it', async () => {
  const onThemeChange = jest.fn()
  render(<ProMdxEditor theme="light" onThemeChange={onThemeChange} />)
  const button = screen.getByRole('button', { name: 'Toggle theme' })
  await act(async () => {
    fireEvent.click(button)
    await Promise.resolve()
  })
  fireEvent.click(button)
  expect(onThemeChange.mock.calls.map(([theme]: ['light' | 'dark']) => theme)).toEqual(['dark', 'dark'])
})
