import { selectEnterpriseModules } from './moduleSelection'

describe('Enterprise module selection', () => {
  const administrationModule = { id: 'administration' }
  const salesModule = { id: 'sales' }
  const assistantModule = { id: 'assistant' }
  const notificationsModule = { id: 'notifications' }

  it('selects only administration in demo mode', () => {
    expect(
      selectEnterpriseModules({ isDemo: true, administrationModule, salesModule, assistantModule, notificationsModule })
    ).toEqual([administrationModule])
  })

  it('selects administration, sales, notifications and assistant for the real API mode', () => {
    expect(
      selectEnterpriseModules({
        isDemo: false,
        administrationModule,
        salesModule,
        assistantModule,
        notificationsModule,
      })
    ).toEqual([administrationModule, salesModule, notificationsModule, assistantModule])
  })
})
