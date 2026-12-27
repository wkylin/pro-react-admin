export {
  SESSION_CHANGED_EVENT,
  parseEnterpriseSession,
  readEnterpriseSession,
  saveEnterpriseSession,
  getSessionIdentity,
  subscribeSession,
  getRequestIdentity,
  readStoredToken,
  readCsrfToken,
  readUnconfirmedLogout,
  saveCsrfToken,
  clearSession,
  handleAuthenticationFailure,
} from './browser/model/session.ts'
export type { EnterpriseSession } from './browser/model/session.ts'
export { permissionService } from './browser/services/permissionService.ts'
export { authService } from './browser/services/authService.ts'
export type { GitHubUser, AuthState } from './browser/services/authService.ts'
export { usePermission, useCheckPermission, useCheckRoute } from './browser/hooks/usePermission.ts'
export { useAuth } from './browser/hooks/useAuth.ts'
export { useSessionIdentity } from './browser/hooks/useSessionIdentity.ts'
export { useCredentialAutofillGuard } from './browser/hooks/useCredentialAutofillGuard.ts'
export { isDemoPermissionMode, getUserPermissions, getRoles } from './browser/api/permission.ts'
export {
  loginEnterprise,
  restoreEnterpriseSession,
  listEnterpriseSessions,
  revokeEnterpriseSession,
  refreshEnterpriseSession,
  requestPasswordReset,
  previewInvitation,
  acceptInvitation,
  changeOwnPassword,
  unlockEnterpriseSession,
  listEnterpriseTenants,
  switchEnterpriseTenant,
  getTotpStatus,
  beginTotp,
  confirmTotp,
  disableTotp,
  rotateTotpRecoveryCodes,
  getOidcStatus,
  startOidcLogin,
  completeOidcTotp,
  listOidcBindings,
  beginOidcBind,
  unbindOidc,
} from './browser/api/enterprise.ts'
export type {
  EnterpriseTenant,
  EnterpriseActiveSession,
  TotpSetup,
  TotpStatus,
  OidcStatus,
  OidcBinding,
} from './browser/api/enterprise.ts'
export { generatePassword, hashPassword, verifyPassword } from './browser/password.ts'
export {
  canAccessPath,
  evaluateAccessRequirements,
  hasEffectivePermission,
  routePolicies,
  routePermissionMap,
  getRoutePolicy,
} from './browser/model/policy.ts'
export type { AccessRequirements, RoutePolicy } from './browser/model/policy.ts'
export type { PermissionCode, UserPermission } from './browser/model/permission.ts'
export {
  canDelegate,
  canDelegateScope,
  canUseScope,
  permits,
  scopeFor,
  scopedDecision,
} from './browser/model/accessDecision.ts'
export type { ResourceScope, ResourceScopes, ScopeMode, ScopedResource } from './browser/model/accessDecision.ts'
export { mockUserPermissions, testAccounts } from './browser/mocks/permission.ts'
export { createDemoPasswords } from './browser/mocks/demoPasswords.ts'
export type { DemoPasswords } from './browser/mocks/demoPasswords.ts'
