import { apiClient } from '@pro-react-admin/data/browser'
import { unwrapPayload } from '@pro-react-admin/data/browser'
import type { DataProvider } from '@pro-react-admin/data'
import type { UserPermission } from '@pro-react-admin/auth/browser'
import { canDelegate, canDelegateScope, scopeFor } from '@pro-react-admin/auth/browser'
import { hasEffectivePermission } from '@pro-react-admin/auth/browser'
import type { AdministrationSchema, ManagedRole, ManagedUser } from '../model/resources'

export type AccessKind = 'role' | 'user' | 'opportunity'
export type AccessStatus = 'pending' | 'approved' | 'rejected' | 'stale' | 'cancelled' | 'expired'
export type WorkflowMode = 'single' | 'serial' | 'n_of_m'
export interface OpportunitySnapshot {
  id: string
  title: string
  stage: string
  customerId: string
  expectedStage?: string
  lostReason?: string | null
}
export interface AccessWorkflow {
  mode: WorkflowMode
  required: number
  step: number
  steps: number
  approverIds: string[]
  approvals: { userId: string; at: string; reason: string }[]
  delegatedTo: string | null
}
export interface AccessComment {
  id: string
  actorId: string
  actor: string
  body: string
  createdAt: string
}
export interface AccessAttachment {
  id: string
  actorId: string
  name: string
  contentType: string
  sizeBytes: number
  createdAt: string
}
export type AccessChange =
  | { kind: 'role'; targetId: string; change: Pick<ManagedRole, 'permissions' | 'scopes'> }
  | { kind: 'user'; targetId: string; change: Pick<ManagedUser, 'role' | 'status'> }
  | {
      kind: 'opportunity'
      targetId: string
      change: { expectedStage: string; stage: string; lostReason?: string }
    }
export interface AccessPreview {
  kind: AccessKind
  targetId: string
  before: ManagedRole | ManagedUser | OpportunitySnapshot
  after: ManagedRole | ManagedUser | OpportunitySnapshot
  affected: { count: number; digest: string; sample: Pick<ManagedUser, 'id' | 'name' | 'email'>[] }
  fingerprint: string
}
export interface AccessRequest extends AccessPreview {
  id: string
  actorId: string
  actor: string
  reason: string
  status: AccessStatus
  reviewerId: string | null
  decisionReason: string | null
  createdAt: string
  decidedAt: string | null
  expiresAt?: string | null
  workflow?: AccessWorkflow
  comments?: AccessComment[]
  attachments?: AccessAttachment[]
}
export interface AccessProposalOptions {
  workflow?: { mode?: WorkflowMode; required?: number; steps?: number }
  approverIds?: string[]
}
export interface AccessClient {
  governance(): Promise<{ requiresApproval: boolean; independentReviewers: number }>
  preview(change: AccessChange): Promise<AccessPreview>
  list(query: {
    page: number
    pageSize: number
    status?: AccessStatus
  }): Promise<{ items: AccessRequest[]; total: number }>
  get?(id: string): Promise<AccessRequest>
  propose(
    change: AccessChange,
    reason: string,
    fingerprint: string,
    options?: AccessProposalOptions
  ): Promise<AccessRequest>
  decide(id: string, decision: 'approve' | 'reject', reason: string): Promise<AccessRequest>
  cancel(id: string): Promise<AccessRequest>
  comment?(id: string, body: string): Promise<AccessRequest>
  attach?(
    id: string,
    attachment: { name: string; contentType: string; sizeBytes: number; content?: string }
  ): Promise<AccessRequest>
  transfer?(id: string, delegatedTo: string): Promise<AccessRequest>
}

export function accessTargetLabel(request: Pick<AccessPreview, 'kind' | 'before'>): string {
  if (request.kind === 'role') return (request.before as ManagedRole).name
  if (request.kind === 'user') return (request.before as ManagedUser).email
  return (request.before as OpportunitySnapshot).title
}

export const enterpriseAccessClient: AccessClient = {
  async governance() {
    return unwrapPayload(await apiClient.get('/api/admin/access-governance')) as {
      requiresApproval: boolean
      independentReviewers: number
    }
  },
  async preview(change) {
    return unwrapPayload(await apiClient.post('/api/admin/access-requests/preview', change)) as AccessPreview
  },
  async list(query) {
    return unwrapPayload(await apiClient.get('/api/admin/access-requests', query, { addTimestamp: false })) as {
      items: AccessRequest[]
      total: number
    }
  },
  async get(id) {
    return unwrapPayload(
      await apiClient.get(`/api/admin/access-requests/${encodeURIComponent(id)}`, undefined, {
        addTimestamp: false,
      })
    ) as AccessRequest
  },
  async propose(change, reason, fingerprint, options) {
    return unwrapPayload(
      await apiClient.post('/api/admin/access-requests', { ...change, reason, fingerprint, ...options })
    ) as AccessRequest
  },
  async decide(id, decision, reason) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/access-requests/${encodeURIComponent(id)}/decision`, { decision, reason })
    ) as AccessRequest
  },
  async cancel(id) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/access-requests/${encodeURIComponent(id)}/cancel`, {})
    ) as AccessRequest
  },
  async comment(id, body) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/access-requests/${encodeURIComponent(id)}/comments`, { body })
    ) as AccessRequest
  },
  async attach(id, attachment) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/access-requests/${encodeURIComponent(id)}/attachments`, attachment)
    ) as AccessRequest
  },
  async transfer(id, delegatedTo) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/access-requests/${encodeURIComponent(id)}/transfer`, { delegatedTo })
    ) as AccessRequest
  },
}

/** Browser-only workflow for GitHub Pages. The enterprise API enforces the same rules on its own data. */
export function createDemoAccessClient(
  provider: DataProvider<AdministrationSchema>,
  current: () => UserPermission | null
): AccessClient {
  const requests: AccessRequest[] = []
  const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
  const actor = (permission: 'access:read' | 'access:approve' | 'role:update' | 'user:update') => {
    const identity = current()
    if (!identity || !hasEffectivePermission(identity, permission)) throw new Error('没有执行该操作的权限')
    return identity
  }
  const all = async <K extends 'users' | 'roles'>(resource: K) => {
    const records: AdministrationSchema[K][] = []
    for (let page = 1; ; page++) {
      const { items, total } = await provider.list(resource, { page, pageSize: 200 })
      records.push(...items)
      if (!items.length || records.length >= total) return records
    }
  }
  const canDelegateRole = (identity: UserPermission, role: ManagedRole) =>
    identity.roles.some(
      (owned) =>
        canDelegate(owned.permissions, role.permissions) &&
        (['user', 'role', 'customer', 'opportunity'] as const).every((resource) =>
          canDelegateScope(scopeFor(owned.scopes, resource), scopeFor(role.scopes, resource))
        )
    )
  const preview = async (change: AccessChange): Promise<AccessPreview> => {
    if (change.kind === 'opportunity') throw new Error('演示模式不支持商机审批')
    const identity = actor(change.kind === 'role' ? 'role:update' : 'user:update')
    const before = await provider.getOne(change.kind === 'role' ? 'roles' : 'users', change.targetId)
    const after = { ...before, ...change.change } as ManagedRole | ManagedUser
    if (change.kind === 'role') {
      if ((before as ManagedRole).code === 'super_admin') throw new Error('内置管理员角色不可修改')
      if (!canDelegateRole(identity, before as ManagedRole) || !canDelegateRole(identity, after as ManagedRole))
        throw new Error('不能授予超过自身的权限或资源范围')
    } else {
      const roles = await all('roles')
      const oldRole = roles.find((role) => role.code === (before as ManagedUser).role)
      const nextRole = roles.find((role) => role.code === (after as ManagedUser).role)
      if (!oldRole || !nextRole || !canDelegateRole(identity, oldRole) || !canDelegateRole(identity, nextRole))
        throw new Error('不能分配超过自身的角色')
    }
    const users = await all('users')
    const affectedUsers =
      change.kind === 'role'
        ? users.filter((user) => user.role === (before as ManagedRole).code)
        : users.filter((user) => user.id === change.targetId)
    const affected = {
      count: affectedUsers.length,
      digest: affectedUsers.map((user) => user.id).join('|'),
      sample: affectedUsers.slice(0, 20).map(({ id, name, email }) => ({ id, name, email })),
    }
    const accessBefore =
      change.kind === 'role'
        ? { permissions: (before as ManagedRole).permissions, scopes: (before as ManagedRole).scopes ?? {} }
        : { role: (before as ManagedUser).role, status: (before as ManagedUser).status }
    const accessAfter =
      change.kind === 'role'
        ? { permissions: (after as ManagedRole).permissions, scopes: (after as ManagedRole).scopes ?? {} }
        : { role: (after as ManagedUser).role, status: (after as ManagedUser).status }
    if (JSON.stringify(accessBefore) === JSON.stringify(accessAfter)) throw new Error('访问权限没有变化')
    return {
      kind: change.kind,
      targetId: change.targetId,
      before: copy(before),
      after: copy(after),
      affected,
      fingerprint: JSON.stringify([change.kind, change.targetId, before, after, affected.digest]),
    }
  }
  return {
    async governance() {
      const identity = current()
      if (!identity) throw new Error('请先登录')
      return {
        requiresApproval: true,
        independentReviewers: identity.roles.some((role) => role.code === 'super_admin') ? 1 : 2,
      }
    },
    preview,
    async list({ page, pageSize, status }) {
      actor('access:read')
      const now = Date.now()
      for (const request of requests) {
        if (request.status !== 'pending') continue
        const expiresAt =
          request.expiresAt ?? new Date(Date.parse(request.createdAt) + 72 * 60 * 60 * 1000).toISOString()
        if (Date.parse(expiresAt) <= now) {
          request.status = 'expired'
          request.decisionReason = 'sla_expired'
          request.decidedAt = new Date(now).toISOString()
        }
      }
      const items = status ? requests.filter((request) => request.status === status) : requests
      return { items: copy(items.slice((page - 1) * pageSize, page * pageSize)), total: items.length }
    },
    async get(id) {
      actor('access:read')
      const request = requests.find((item) => item.id === id)
      if (!request) throw new Error('申请不存在或已处理')
      return copy(request)
    },
    async propose(change, reason, fingerprint, options) {
      if (change.kind === 'opportunity') throw new Error('演示模式不支持商机审批')
      const identity = current()
      if (!identity) throw new Error('请先登录')
      if (!reason.trim()) throw new Error('请填写申请原因')
      const next = await preview(change)
      if (next.fingerprint !== fingerprint) throw new Error('变更预览已过期，请重新预览')
      const pending = requests.find(
        (request) =>
          request.status === 'pending' &&
          request.actorId === identity.userId &&
          request.kind === change.kind &&
          request.targetId === change.targetId &&
          request.fingerprint === fingerprint
      )
      if (pending) {
        if (pending.reason !== reason.trim()) throw new Error('该变更已有待审批申请，请先查看现有申请')
        return copy(pending)
      }
      const mode = options?.workflow?.mode ?? 'single'
      const request: AccessRequest = {
        ...next,
        id: crypto.randomUUID(),
        actorId: identity.userId,
        actor: identity.username,
        reason: reason.trim(),
        status: 'pending',
        reviewerId: null,
        decisionReason: null,
        createdAt: new Date().toISOString(),
        decidedAt: null,
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
        workflow: {
          mode,
          required: options?.workflow?.required ?? 1,
          step: 0,
          steps: options?.workflow?.steps ?? 1,
          approverIds: options?.approverIds ?? [],
          approvals: [],
          delegatedTo: null,
        },
        comments: [],
        attachments: [],
      }
      requests.unshift(request)
      return copy(request)
    },
    async decide(id, decision, reason) {
      const identity = actor('access:approve')
      await this.list({ page: 1, pageSize: 1 })
      const request = requests.find((item) => item.id === id)
      if (!request || request.status !== 'pending') throw new Error('申请不存在或已处理')
      if (
        request.actorId === identity.userId ||
        (request.kind === 'user' && request.targetId === identity.userId) ||
        (request.kind === 'role' && identity.roles.some((role) => role.code === (request.before as ManagedRole).code))
      )
        throw new Error('申请人和受影响人不能审批自己的变更')
      if (!reason.trim()) throw new Error('请填写审批意见')
      if (decision === 'approve') {
        try {
          if (request.kind === 'opportunity') throw new Error('演示模式不支持商机审批')
          const change =
            request.kind === 'role'
              ? {
                  kind: 'role' as const,
                  targetId: request.targetId,
                  change: {
                    permissions: (request.after as ManagedRole).permissions,
                    scopes: (request.after as ManagedRole).scopes,
                  },
                }
              : {
                  kind: 'user' as const,
                  targetId: request.targetId,
                  change: {
                    role: (request.after as ManagedUser).role,
                    status: (request.after as ManagedUser).status,
                  },
                }
          const now = await previewForProposer(change, request.actorId)
          if (now.fingerprint !== request.fingerprint) request.status = 'stale'
          else {
            const workflow = request.workflow ?? {
              mode: 'single' as const,
              required: 1,
              step: 0,
              steps: 1,
              approverIds: [],
              approvals: [],
              delegatedTo: null,
            }
            if (workflow.approvals.some((item) => item.userId === identity.userId))
              throw new Error('该申请已由当前审批人处理')
            workflow.approvals.push({ userId: identity.userId, at: new Date().toISOString(), reason: reason.trim() })
            const complete =
              workflow.mode === 'serial'
                ? workflow.approvals.length >= workflow.steps
                : workflow.approvals.length >= workflow.required
            if (workflow.mode === 'serial' && !complete) workflow.step += 1
            request.workflow = workflow
            if (!complete) {
              request.decisionReason = reason.trim()
              return copy(request)
            }
            if (request.kind === 'role') await provider.update('roles', request.targetId, change.change)
            else await provider.update('users', request.targetId, change.change)
            request.status = 'approved'
          }
        } catch {
          request.status = 'stale'
        }
      } else request.status = 'rejected'
      request.reviewerId = identity.userId
      request.decisionReason = reason.trim()
      request.decidedAt = new Date().toISOString()
      return copy(request)
    },
    async cancel(id) {
      const identity = current()
      if (!identity) throw new Error('请先登录')
      const request = requests.find((item) => item.id === id)
      if (!request || request.status !== 'pending') throw new Error('申请不存在或已处理')
      if (request.actorId !== identity.userId) throw new Error('只有申请人可以撤回申请')
      request.status = 'cancelled'
      request.decisionReason = 'cancelled_by_requester'
      request.decidedAt = new Date().toISOString()
      return copy(request)
    },
    async comment(id, body) {
      const identity = actor('access:read')
      const request = requests.find((item) => item.id === id)
      if (!request) throw new Error('申请不存在或已处理')
      if (!body.trim()) throw new Error('请填写评论')
      request.comments = [
        ...(request.comments ?? []),
        {
          id: crypto.randomUUID(),
          actorId: identity.userId,
          actor: identity.username,
          body: body.trim(),
          createdAt: new Date().toISOString(),
        },
      ]
      return copy(request)
    },
    async attach(id, attachment) {
      const identity = actor('access:read')
      const request = requests.find((item) => item.id === id)
      if (!request) throw new Error('申请不存在或已处理')
      request.attachments = [
        ...(request.attachments ?? []),
        {
          id: crypto.randomUUID(),
          actorId: identity.userId,
          name: attachment.name,
          contentType: attachment.contentType,
          sizeBytes: attachment.sizeBytes,
          createdAt: new Date().toISOString(),
        },
      ]
      return copy(request)
    },
    async transfer(id, delegatedTo) {
      actor('access:approve')
      const request = requests.find((item) => item.id === id)
      if (!request || request.status !== 'pending') throw new Error('申请不存在或已处理')
      request.workflow = {
        ...(request.workflow ?? {
          mode: 'single',
          required: 1,
          step: 0,
          steps: 1,
          approverIds: [],
          approvals: [],
          delegatedTo: null,
        }),
        delegatedTo,
      }
      return copy(request)
    },
  }

  async function previewForProposer(change: AccessChange, actorId: string) {
    if (change.kind === 'opportunity') throw new Error('演示模式不支持商机审批')
    const proposer = current()
    if (proposer?.userId === actorId) return preview(change)
    // Demo accounts have fixed grants; reviewer still checks that the target and impact are unchanged.
    const before = await provider.getOne(change.kind === 'role' ? 'roles' : 'users', change.targetId)
    const after = { ...before, ...change.change }
    const users = await all('users')
    const affectedUsers =
      change.kind === 'role'
        ? users.filter((user) => user.role === (before as ManagedRole).code)
        : users.filter((user) => user.id === change.targetId)
    return {
      fingerprint: JSON.stringify([
        change.kind,
        change.targetId,
        before,
        after,
        affectedUsers.map((user) => user.id).join('|'),
      ]),
    }
  }
}
