import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import KeepAlive, { KeepAliveProvider, useActiveSearchParams } from './index'

function Probe({ id }: { id: string }) {
  const [params, setParams] = useActiveSearchParams()
  return (
    <div>
      <span data-testid={`${id}-page`}>{params.get('page') ?? '1'}</span>
      <button type="button" onClick={() => setParams({ page: '9' })}>
        {id}-write
      </button>
    </div>
  )
}

function Harness() {
  const navigate = useNavigate()
  const [active, setActive] = useState<'users' | 'audit'>('users')
  return (
    <>
      <button type="button" onClick={() => setActive('audit')}>
        show-audit
      </button>
      <button type="button" onClick={() => navigate('/audit?page=2')}>
        audit-page-2
      </button>
      <KeepAlive id="users" active={active === 'users'}>
        <Probe id="users" />
      </KeepAlive>
      <KeepAlive id="audit" active={active === 'audit'}>
        <Probe id="audit" />
      </KeepAlive>
    </>
  )
}

test('inactive keep-alive pages keep their own query and cannot rewrite the active route', () => {
  render(
    <MemoryRouter initialEntries={['/users']}>
      <KeepAliveProvider>
        <Harness />
      </KeepAliveProvider>
    </MemoryRouter>
  )

  expect(screen.getByTestId('users-page')).toHaveTextContent('1')
  fireEvent.click(screen.getByRole('button', { name: 'show-audit' }))
  fireEvent.click(screen.getByRole('button', { name: 'audit-page-2' }))

  expect(screen.getByTestId('audit-page')).toHaveTextContent('2')
  expect(screen.getByTestId('users-page')).toHaveTextContent('1')

  fireEvent.click(screen.getByRole('button', { name: 'users-write', hidden: true }))
  expect(screen.getByTestId('audit-page')).toHaveTextContent('2')
})

test('pages outside keep-alive still read and write search params', () => {
  render(
    <MemoryRouter initialEntries={['/audit']}>
      <Probe id="audit" />
    </MemoryRouter>
  )

  fireEvent.click(screen.getByRole('button', { name: 'audit-write' }))
  expect(screen.getByTestId('audit-page')).toHaveTextContent('9')
})
