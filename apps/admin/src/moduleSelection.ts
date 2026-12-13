type EnterpriseModuleSelection<TAdministration, TSales> = {
  isDemo: boolean
  administrationModule: TAdministration
  salesModule: TSales
}

export function selectEnterpriseModules<TAdministration, TSales>({
  isDemo,
  administrationModule,
  salesModule,
}: EnterpriseModuleSelection<TAdministration, TSales>) {
  return isDemo ? [administrationModule] : [administrationModule, salesModule]
}
