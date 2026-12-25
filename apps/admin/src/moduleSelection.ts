type EnterpriseModuleSelection<TAdministration, TSales, TAssistant> = {
  isDemo: boolean
  administrationModule: TAdministration
  salesModule: TSales
  assistantModule: TAssistant
}

export function selectEnterpriseModules<TAdministration, TSales, TAssistant>({
  isDemo,
  administrationModule,
  salesModule,
  assistantModule,
}: EnterpriseModuleSelection<TAdministration, TSales, TAssistant>) {
  return isDemo ? [administrationModule] : [administrationModule, salesModule, assistantModule]
}
