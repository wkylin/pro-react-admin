import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { emitMfeEvent, patchMfeSharedState } from '@platform/mfe/bridge'
import { ShellStateProvider, useShellStore } from './ShellState'

function Observer() {
  const events = useShellStore((state) => state.events)
  const clear = useShellStore((state) => state.clearEvents)
  const location = useLocation()
  return (
    <>
      <div data-testid="route">{location.pathname}</div>
      <div data-testid="events">{events.map((event) => event.id).join(',')}</div>
      <button onClick={clear}>clear</button>
    </>
  )
}

test('records validated workflow events while routing between remotes and cleans up on unmount', () => {
  const view = render(
    <MemoryRouter initialEntries={['/portal']}>
      <ShellStateProvider>
        <Observer />
      </ShellStateProvider>
    </MemoryRouter>
  )
  act(() => {
    patchMfeSharedState(
      {
        workflowEvent: {
          version: 1,
          id: 'event-1',
          from: 'projectA',
          type: 'requirement.submitted',
          requirementId: 'req-1',
          at: 1,
        },
      },
      'projectA'
    )
    emitMfeEvent('mfe:navigate', { to: '/projectB/tasks/new', from: 'projectA' })
  })
  expect(screen.getByTestId('route')).toHaveTextContent('/projectB/tasks/new')
  expect(screen.getByTestId('events')).toHaveTextContent('event-1')
  act(() => {
    patchMfeSharedState({
      workflowEvent: { version: 1, id: 'bad', from: 'projectA', type: 'test.completed', requirementId: 'req-1', at: 2 },
    })
    emitMfeEvent('mfe:navigate', { to: '/unregistered', from: 'projectA' })
  })
  expect(screen.getByTestId('route')).toHaveTextContent('/projectB/tasks/new')
  expect(screen.getByTestId('events')).not.toHaveTextContent('bad')
  fireEvent.click(screen.getByText('clear'))
  expect(screen.getByTestId('events')).toBeEmptyDOMElement()
  view.unmount()
  act(() => emitMfeEvent('mfe:navigate', { to: '/projectA', from: 'projectB' }))
})
