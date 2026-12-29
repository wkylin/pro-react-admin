import { fireEvent, render, screen } from '@testing-library/react'
import { BookMatterPage } from './BookMatter'

const book = { title: '潮线手记', publication: {}, faceCount: 4, chapterCount: 2 }

test.each(['colophon', 'back-inside-cover'] as const)('%s lets a reader restart without a contents button', (kind) => {
  const restart = jest.fn()
  const view = render(<BookMatterPage {...book} kind={kind} onRestart={restart} />)
  expect(screen.queryByRole('button', { name: '返回目录' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '从头阅读' }))
  expect(restart).toHaveBeenCalledTimes(1)

  const contents = jest.fn()
  view.rerender(<BookMatterPage {...book} kind={kind} onContents={contents} />)
  expect(screen.queryByRole('button', { name: '从头阅读' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '返回目录' }))
  expect(contents).toHaveBeenCalledTimes(1)
})

test('the reading guide only shows its button when supplied a start action', () => {
  const view = render(<BookMatterPage {...book} kind="contents-end" />)
  expect(screen.queryByRole('button')).toBeNull()
  const read = jest.fn()
  view.rerender(<BookMatterPage {...book} kind="contents-end" onRead={read} />)
  fireEvent.click(screen.getByRole('button', { name: '开始阅读' }))
  expect(read).toHaveBeenCalledTimes(1)
})
