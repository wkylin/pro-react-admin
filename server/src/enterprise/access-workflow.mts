import { fail, object, onlyFields, text } from './domain.mts'

export const ACCESS_KINDS = ['role', 'user', 'opportunity'] as const
export type AccessKind = (typeof ACCESS_KINDS)[number]
export const WORKFLOW_MODES = ['single', 'serial', 'n_of_m'] as const
export type WorkflowMode = (typeof WORKFLOW_MODES)[number]

export interface WorkflowApproval {
  userId: string
  at: string
  reason: string
}

export interface AccessWorkflow {
  mode: WorkflowMode
  required: number
  step: number
  steps: number
  approverIds: string[]
  approvals: WorkflowApproval[]
  delegatedTo: string | null
}

export interface OpportunitySnapshot {
  id: string
  title: string
  stage: string
  customerId: string
  expectedStage?: string
  lostReason?: string | null
}

export const DEFAULT_WORKFLOW_JSON = JSON.stringify({
  mode: 'single',
  required: 1,
  step: 0,
  steps: 1,
  approverIds: [],
  approvals: [],
  delegatedTo: null,
} satisfies AccessWorkflow)

export function isAccessKind(value: unknown): value is AccessKind {
  return typeof value === 'string' && (ACCESS_KINDS as readonly string[]).includes(value)
}

export function defaultWorkflow(): AccessWorkflow {
  return JSON.parse(DEFAULT_WORKFLOW_JSON) as AccessWorkflow
}

export function parseWorkflowInput(value: unknown, approverIds: unknown): AccessWorkflow {
  const workflow = defaultWorkflow()
  if (value !== undefined) {
    const input = object(value)
    onlyFields(input, ['mode', 'required', 'steps'])
    if (input.mode !== undefined) {
      if (!WORKFLOW_MODES.includes(input.mode as WorkflowMode)) return fail(400, 'invalid_workflow')
      workflow.mode = input.mode as WorkflowMode
    }
    if (input.required !== undefined) {
      const required = Number(input.required)
      if (!Number.isInteger(required) || required < 1 || required > 20) return fail(400, 'invalid_workflow')
      workflow.required = required
    }
    if (input.steps !== undefined) {
      const steps = Number(input.steps)
      if (!Number.isInteger(steps) || steps < 1 || steps > 10) return fail(400, 'invalid_workflow')
      workflow.steps = steps
    }
  }
  if (workflow.mode === 'single') {
    workflow.required = 1
    workflow.steps = 1
  }
  if (workflow.mode === 'serial' && workflow.steps < 2) workflow.steps = 2
  if (workflow.mode === 'n_of_m' && workflow.required < 2) workflow.required = 2
  if (approverIds !== undefined) {
    if (
      !Array.isArray(approverIds) ||
      approverIds.length > 20 ||
      !approverIds.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 128)
    )
      return fail(400, 'invalid_approvers')
    workflow.approverIds = [...new Set(approverIds as string[])]
    if (workflow.mode === 'n_of_m' && workflow.approverIds.length && workflow.required > workflow.approverIds.length)
      return fail(400, 'invalid_workflow')
  }
  return workflow
}

export function storedWorkflow(value: string | null | undefined): AccessWorkflow {
  if (!value) return defaultWorkflow()
  try {
    const parsed = JSON.parse(value) as AccessWorkflow
    return {
      ...defaultWorkflow(),
      ...parsed,
      approverIds: Array.isArray(parsed.approverIds) ? parsed.approverIds : [],
      approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
    }
  } catch {
    return fail(500, 'invalid_stored_workflow')
  }
}

export function canReviewWorkflow(workflow: AccessWorkflow, userId: string): boolean {
  if (workflow.delegatedTo) return workflow.delegatedTo === userId || workflow.approverIds.includes(userId)
  if (!workflow.approverIds.length) return true
  return workflow.approverIds.includes(userId)
}

export function workflowComplete(workflow: AccessWorkflow): boolean {
  if (workflow.mode === 'serial') return workflow.approvals.length >= workflow.steps
  return workflow.approvals.length >= workflow.required
}

export function recordWorkflowApproval(workflow: AccessWorkflow, userId: string, at: string, reason: string) {
  if (workflow.approvals.some((item) => item.userId === userId)) return fail(409, 'access_already_approved')
  workflow.approvals.push({ userId, at, reason })
  if (workflow.mode === 'serial' && !workflowComplete(workflow)) workflow.step += 1
  return workflow
}

export function parseOpportunityChange(change: Record<string, unknown>) {
  onlyFields(change, ['expectedStage', 'stage', 'lostReason'])
  return {
    expectedStage: text(change.expectedStage, 'stage'),
    stage: text(change.stage, 'stage'),
    lostReason: change.lostReason === undefined ? undefined : text(change.lostReason, 'lost_reason', 500),
  }
}
