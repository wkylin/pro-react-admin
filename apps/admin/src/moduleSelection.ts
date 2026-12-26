type EnterpriseModuleSelection<TAdministration, TSales, TAssistant, TNotifications> = {
  isDemo: boolean
  administrationModule: TAdministration
  salesModule: TSales
  assistantModule: TAssistant
  notificationsModule: TNotifications
}

export function selectEnterpriseModules<TAdministration, TSales, TAssistant, TNotifications>({
  isDemo,
  administrationModule,
  salesModule,
  assistantModule,
  notificationsModule,
}: EnterpriseModuleSelection<TAdministration, TSales, TAssistant, TNotifications>) {
  return isDemo ? [administrationModule] : [administrationModule, salesModule, notificationsModule, assistantModule]
}
