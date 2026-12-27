import { fireEvent, render, screen } from '@testing-library/react'
import { QualityProvider, useQualityStore } from './QualityStore'

function Filter({ label }: { label: string }) {
  const search = useQualityStore((state) => state.search)
  const setSearch = useQualityStore((state) => state.setSearch)
  return <input aria-label={label} value={search} onChange={(event) => setSearch(event.target.value)} />
}

test('quality state belongs to each mounted application and resets when remounted', () => {
  const { rerender } = render(
    <>
      <QualityProvider key="first">
        <Filter label="first" />
      </QualityProvider>
      <QualityProvider key="second">
        <Filter label="second" />
      </QualityProvider>
    </>
  )
  fireEvent.change(screen.getByLabelText('first'), { target: { value: 'alpha' } })
  expect(screen.getByLabelText('first')).toHaveValue('alpha')
  expect(screen.getByLabelText('second')).toHaveValue('')
  rerender(
    <QualityProvider key="new-session">
      <Filter label="first" />
    </QualityProvider>
  )
  expect(screen.getByLabelText('first')).toHaveValue('')
})
