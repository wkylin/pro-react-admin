import { apiClient, unwrapPayload } from '@pro-react-admin/data/browser'

export interface Department {
  id: string
  name: string
  parentId: string | null
  createdAt: string
  memberCount: number
}

export interface DepartmentMember {
  id: string
  name: string
  email: string
  role: string
  status: string
}

export interface Invitation {
  id: string
  email: string
  name: string
  role: string
  status: string
  invitedBy: string
  expiresAt: string
  createdAt: string
  acceptedAt: string | null
  token?: string
}

export interface AuditIntegrity {
  ok: boolean
  unchained: number
  checked: number
  brokenAt: string | null
}

export interface AuditArchive {
  id: string
  auditId: string
  archivedAt: string
}

export interface AuditWebhook {
  url: string
  enabled: boolean
  updatedAt?: string
}

const options = { showError: false, cancelDuplicate: false, addTimestamp: false }

export const operations = {
  async listDepartments() {
    return unwrapPayload(await apiClient.get('/api/admin/departments', {}, options)) as Department[]
  },
  async createDepartment(input: { name: string; parentId?: string | null }) {
    return unwrapPayload(await apiClient.post('/api/admin/departments', input, options)) as Department
  },
  async updateDepartment(id: string, input: { name?: string; parentId?: string | null }) {
    return unwrapPayload(
      await apiClient.patch(`/api/admin/departments/${encodeURIComponent(id)}`, input, options)
    ) as Department
  },
  async deleteDepartment(id: string) {
    return unwrapPayload(await apiClient.delete(`/api/admin/departments/${encodeURIComponent(id)}`, {}, options)) as {
      id: string
    }
  },
  async listDepartmentMembers(id: string) {
    return unwrapPayload(
      await apiClient.get(`/api/admin/departments/${encodeURIComponent(id)}/members`, {}, options)
    ) as DepartmentMember[]
  },
  async assignDepartment(userId: string, departmentId: string | null) {
    return unwrapPayload(
      await apiClient.patch(`/api/admin/users/${encodeURIComponent(userId)}/department`, { departmentId }, options)
    ) as { id: string; departmentId: string | null }
  },
  async listInvitations() {
    return unwrapPayload(await apiClient.get('/api/admin/invitations', {}, options)) as Invitation[]
  },
  async createInvitation(input: { email: string; name: string; role: string }) {
    return unwrapPayload(await apiClient.post('/api/admin/invitations', input, options)) as Invitation
  },
  async revokeInvitation(id: string) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/invitations/${encodeURIComponent(id)}/revoke`, {}, options)
    ) as { id: string; status: string }
  },
  async offboardUser(userId: string, reassignTo?: string) {
    return unwrapPayload(
      await apiClient.post(
        `/api/admin/users/${encodeURIComponent(userId)}/offboard`,
        reassignTo ? { reassignTo } : {},
        options
      )
    )
  },
  async resetMemberTotp(userId: string) {
    return unwrapPayload(await apiClient.post(`/api/admin/users/${encodeURIComponent(userId)}/totp-reset`, {}, options))
  },
  async verifyAudit() {
    return unwrapPayload(await apiClient.get('/api/admin/audit/integrity', {}, options)) as AuditIntegrity
  },
  async archiveAudit(before: string) {
    return unwrapPayload(await apiClient.post('/api/admin/audit/archive', { before }, options)) as {
      archived: number
      retained: number
    }
  },
  async listArchives() {
    return unwrapPayload(await apiClient.get('/api/admin/audit/archives', {}, options)) as AuditArchive[]
  },
  async getWebhook() {
    return unwrapPayload(await apiClient.get('/api/admin/audit/webhook', {}, options)) as AuditWebhook
  },
  async saveWebhook(input: { url: string; secret?: string; enabled: boolean }) {
    return unwrapPayload(await apiClient.put('/api/admin/audit/webhook', input, options)) as AuditWebhook
  },
  async listTransfers() {
    return unwrapPayload(await apiClient.get('/api/admin/crm/transfers', {}, options)) as Array<{
      id: string
      kind: string
      status: string
      requesterId: string
      reason: string
      createdAt: string
    }>
  },
  async decideTransfer(id: string, decision: 'approved' | 'rejected', reason: string) {
    return unwrapPayload(
      await apiClient.post(`/api/admin/crm/transfers/${encodeURIComponent(id)}/decision`, { decision, reason }, options)
    )
  },
  async getScim() {
    return unwrapPayload(await apiClient.get('/api/admin/scim', {}, options)) as {
      enabled: boolean
      createdAt: string | null
    }
  },
  async issueScim() {
    return unwrapPayload(await apiClient.post('/api/admin/scim', {}, options)) as {
      token: string
      enabled: boolean
      createdAt: string
    }
  },
  async revokeScim() {
    return unwrapPayload(await apiClient.delete('/api/admin/scim', {}, options)) as { enabled: boolean }
  },
  async downloadAttachment(requestId: string, attachmentId: string) {
    return unwrapPayload(
      await apiClient.get(
        `/api/admin/access-requests/${encodeURIComponent(requestId)}/attachments/${encodeURIComponent(attachmentId)}`,
        {},
        options
      )
    ) as { name: string; contentType: string; content: string; sizeBytes: number }
  },
}
