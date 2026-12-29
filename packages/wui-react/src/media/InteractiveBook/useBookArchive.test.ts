import { act, renderHook, waitFor } from '@testing-library/react'

jest.mock('./bookArchive', () => ({ readBookArchive: jest.fn() }))
const { useBookArchive }: typeof import('./useBookArchive') = require('./useBookArchive')

test('switching files cancels the old read, releases late results and preserves the new book', async () => {
  const first = new File([], 'first.epub')
  const second = new File([], 'second.epub')
  const oldBook = { title: 'First', author: undefined, chapters: [], dispose: jest.fn() }
  const newBook = { title: 'Second', author: undefined, chapters: [], dispose: jest.fn() }
  let finishFirst!: (value: typeof oldBook) => void
  const parser: jest.MockedFunction<typeof import('./bookArchive').readBookArchive> =
    jest.requireMock('./bookArchive').readBookArchive
  parser.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishFirst = resolve
      })
  )
  parser.mockResolvedValueOnce(newBook)

  const { result, rerender, unmount } = renderHook((file: File) => useBookArchive(file), { initialProps: first })
  await waitFor(() => expect(parser).toHaveBeenCalledTimes(1))
  rerender(second)
  await waitFor(() => expect(result.current?.data?.title).toBe('Second'))
  expect(parser.mock.calls[0][2].aborted).toBe(true)
  await act(async () => finishFirst(oldBook))
  expect(oldBook.dispose).toHaveBeenCalledTimes(1)
  expect(result.current?.data?.title).toBe('Second')
  unmount()
  expect(newBook.dispose).toHaveBeenCalledTimes(1)
})
