import { selectEnterpriseModules } from './moduleSelection'

describe('Enterprise module selection', () => {
  const administrationModule = { id: 'administration' }
  const salesModule = { id: 'sales' }

  it('selects only administration in demo mode', () => {
    expect(selectEnterpriseModules({ isDemo: true, administrationModule, salesModule })).toEqual([
      administrationModule,
    ])
  })

  it('selects administration and sales for the real API mode', () => {
    expect(selectEnterpriseModules({ isDemo: false, administrationModule, salesModule })).toEqual([
      administrationModule,
      salesModule,
    ])
  })
})
