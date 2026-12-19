export {
  canDelegate,
  canDelegateScope,
  canUseScope,
  permits,
  scopeFor,
  scopedDecision,
  type ResourceScope,
  type ResourceScopes,
  type ScopeMode,
  type ScopedResource,
} from './accessDecision.ts'

export {
  evaluateAccessRequirements,
  filterAuthorizedItems,
  hasEffectivePermission,
  type AccessRequirements,
  type PermissionSnapshot,
  type RoleGrantSummary,
} from './evaluator.ts'
