import { apiClient, unwrapPayload } from '@pro-react-admin/data/browser'
import { getEnvBool } from '@platform/config/env'
import * as demo from './workflow-demo'
import type { Requirement, RequirementStatus, TestTask } from './workflow-demo'

const mode = getEnvBool('REACT_APP_USE_MOCK', false) ? 'demo' : 'enterprise'
const base = '/api/admin/mfe-workflow'
const changed = 'pro-react-admin:mfe-workflow:changed'
const options = { showError: false, cancelDuplicate: false, addTimestamp: false }

function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(changed))
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_workflow_response')
  return value as Record<string, unknown>
}

function requirement(value: unknown): Requirement {
  const row = record(value)
  if (
    typeof row.id !== 'string' ||
    typeof row.title !== 'string' ||
    typeof row.description !== 'string' ||
    typeof row.updatedAt !== 'string' ||
    !['low', 'medium', 'high'].includes(String(row.priority)) ||
    !['draft', 'ready', 'in_test', 'passed', 'failed'].includes(String(row.status))
  )
    throw new Error('invalid_workflow_response')
  return row as Requirement
}

function task(value: unknown): TestTask {
  const row = record(value)
  if (
    typeof row.id !== 'string' ||
    typeof row.requirementId !== 'string' ||
    typeof row.title !== 'string' ||
    typeof row.notes !== 'string' ||
    typeof row.updatedAt !== 'string' ||
    !['pending', 'passed', 'failed'].includes(String(row.status))
  )
    throw new Error('invalid_workflow_response')
  return row as TestTask
}

async function get(path: string) {
  return unwrapPayload(await apiClient.get(base + path, {}, options))
}

async function post(path: string, body: object) {
  const result = unwrapPayload(await apiClient.post(base + path, body, options))
  notify()
  return result
}

async function patch(path: string, body: object) {
  const result = unwrapPayload(await apiClient.patch(base + path, body, options))
  notify()
  return result
}

export const workflow = {
  mode,
  async listRequirements(): Promise<Requirement[]> {
    if (mode === 'demo') return demo.listRequirements()
    const rows = await get('/requirements')
    if (!Array.isArray(rows)) throw new Error('invalid_workflow_response')
    return rows.map(requirement)
  },
  async getRequirement(id: string): Promise<Requirement | undefined> {
    if (mode === 'demo') return demo.getRequirement(id)
    return requirement(await get('/requirements/' + encodeURIComponent(id)))
  },
  async createRequirement(input: Pick<Requirement, 'title' | 'description' | 'priority'>): Promise<Requirement> {
    if (mode === 'demo') return demo.createRequirement(input)
    return requirement(await post('/requirements', input))
  },
  async setRequirementStatus(id: string, status: RequirementStatus): Promise<Requirement> {
    if (mode === 'demo') return demo.setRequirementStatus(id, status)
    return requirement(await patch('/requirements/' + encodeURIComponent(id), { status }))
  },
  async listTestTasks(): Promise<TestTask[]> {
    if (mode === 'demo') return demo.listTestTasks()
    const rows = await get('/test-tasks')
    if (!Array.isArray(rows)) throw new Error('invalid_workflow_response')
    return rows.map(task)
  },
  async getTestTask(id: string): Promise<TestTask | undefined> {
    if (mode === 'demo') return demo.getTestTask(id)
    return task(await get('/test-tasks/' + encodeURIComponent(id)))
  },
  async createTestTask(input: Pick<TestTask, 'requirementId' | 'title'>): Promise<TestTask> {
    if (mode === 'demo') return demo.createTestTask(input)
    return task(await post('/test-tasks', input))
  },
  async completeTestTask(id: string, status: 'passed' | 'failed', notes: string): Promise<TestTask> {
    if (mode === 'demo') return demo.completeTestTask(id, status, notes)
    return task(await patch('/test-tasks/' + encodeURIComponent(id), { status, notes }))
  },
  subscribe(listener: () => void) {
    if (mode === 'demo') return demo.subscribeWorkflow(listener)
    if (typeof window === 'undefined') return () => undefined
    window.addEventListener(changed, listener)
    window.addEventListener('focus', listener)
    return () => {
      window.removeEventListener(changed, listener)
      window.removeEventListener('focus', listener)
    }
  },
} as const
