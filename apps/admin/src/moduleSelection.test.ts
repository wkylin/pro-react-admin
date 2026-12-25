import { selectEnterpriseModules } from './moduleSelection'

describe('Enterprise module selection', () => {
  const administrationModule = { id: 'administration' }
  const salesModule = { id: 'sales' }
  const assistantModule = { id: 'assistant' }

  it('selects only administration in demo mode', () => {
    expect(selectEnterpriseModules({ isDemo: true, administrationModule, salesModule, assistantModule })).toEqual([
      administrationModule,
    ])
  })

  it('selects administration, sales and assistant for the real API mode', () => {
    expect(selectEnterpriseModules({ isDemo: false, administrationModule, salesModule, assistantModule })).toEqual([
      administrationModule,
      salesModule,
      assistantModule,
    ])
  })
})
