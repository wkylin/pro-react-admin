import { apiClient, unwrapPayload } from '@pro-react-admin/data/browser'

export type PasswordResetStatus = 'pending' | 'approved' | 'rejected' | 'stale'
export interface PasswordResetRequest {
  id: string
  userId: string
  email: string
  name: string
  status: PasswordResetStatus
  reviewerId: string | null
  decisionReason: string | null
  createdAt: string
  decidedAt: string | null
}

export async function listPasswordResets(query: { page: number; pageSize: number; status?: PasswordResetStatus }) {
  return unwrapPayload(await apiClient.get('/api/admin/password-resets', query, { addTimestamp: false })) as {
    items: PasswordResetRequest[]
    total: number
  }
}

export async function decidePasswordReset(
  id: string,
  decision: 'approve' | 'reject',
  reason: string,
  password?: string
) {
  return unwrapPayload(
    await apiClient.post(`/api/admin/password-resets/${encodeURIComponent(id)}/decision`, {
      decision,
      reason,
      ...(decision === 'approve' ? { password } : {}),
    })
  ) as PasswordResetRequest
}
