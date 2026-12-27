/** Browser-local data for the micro-frontend demonstration; not an enterprise API. */
export type RequirementPriority = 'low' | 'medium' | 'high'
export type RequirementStatus = 'draft' | 'ready' | 'in_test' | 'passed' | 'failed'
export type Requirement = {
  id: string
  title: string
  description: string
  priority: RequirementPriority
  status: RequirementStatus
  updatedAt: string
}
export type TestTask = {
  id: string
  requirementId: string
  title: string
  status: 'pending' | 'passed' | 'failed'
  notes: string
  updatedAt: string
}
export type WorkflowEvent = {
  version: 1
  id: string
  type: 'requirement.submitted' | 'test.completed'
  from: 'projectA' | 'projectB'
  requirementId: string
  testId?: string
  at: number
}

/** Validate data received through the shared bus before rendering or navigation. */
export function parseWorkflowEvent(value: unknown): WorkflowEvent | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const event = value as Record<string, unknown>
  const keys = ['version', 'id', 'type', 'from', 'requirementId', 'testId', 'at']
  if (Object.keys(event).some((key) => !keys.includes(key))) return undefined
  const validId = (id: unknown) => typeof id === 'string' && id.length > 0 && id.length <= 128
  if (
    event.version !== 1 ||
    !validId(event.id) ||
    !validId(event.requirementId) ||
    typeof event.at !== 'number' ||
    !Number.isFinite(event.at) ||
    event.at < 0 ||
    (event.type === 'requirement.submitted' && (event.from !== 'projectA' || event.testId !== undefined)) ||
    (event.type === 'test.completed' && (event.from !== 'projectB' || !validId(event.testId))) ||
    (event.type !== 'requirement.submitted' && event.type !== 'test.completed')
  )
    return undefined
  return event as WorkflowEvent
}

type Data = { requirements: Requirement[]; tasks: TestTask[] }
const STORAGE_KEY = 'pro-react-admin:mfe-workflow-demo:v1'
const CHANGE_EVENT = 'pro-react-admin:mfe-workflow-demo:changed'
const initial: Data = {
  requirements: [
    {
      id: 'req-login',
      title: '优化登录页面',
      description: '让登录表单在桌面和移动端都易于使用。',
      priority: 'high',
      status: 'ready',
      updatedAt: '2027-01-01T09:00:00.000Z',
    },
    {
      id: 'req-search',
      title: '增加列表筛选',
      description: '为列表增加状态筛选和清除条件。',
      priority: 'medium',
      status: 'in_test',
      updatedAt: '2027-01-02T09:00:00.000Z',
    },
  ],
  tasks: [
    {
      id: 'test-search',
      requirementId: 'req-search',
      title: '验证列表筛选和重置',
      status: 'pending',
      notes: '',
      updatedAt: '2027-01-02T09:00:00.000Z',
    },
  ],
}
const clone = (data: Data): Data => JSON.parse(JSON.stringify(data)) as Data
let fallback: Data = clone(initial)

function isData(value: unknown): value is Data {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<Data>
  return Array.isArray(data.requirements) && Array.isArray(data.tasks)
}

function read(): Data {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (isData(parsed)) return parsed
    }
  } catch {
    // Storage can be disabled; the demonstration remains usable in this page.
  }
  return clone(fallback)
}

function write(data: Data) {
  fallback = clone(data)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Memory fallback is only available in the current page.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT))
}

function nextId(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
}

export function listRequirements(): Requirement[] {
  return read().requirements
}

export function getRequirement(id: string): Requirement | undefined {
  return read().requirements.find((item) => item.id === id)
}

export function createRequirement(input: Pick<Requirement, 'title' | 'description' | 'priority'>): Requirement {
  const title = input.title.trim()
  if (!title || title.length > 120 || input.description.length > 2000) throw new Error('invalid_requirement')
  if (!['low', 'medium', 'high'].includes(input.priority)) throw new Error('invalid_priority')
  const data = read()
  const item: Requirement = {
    id: nextId('req'),
    title,
    description: input.description.trim(),
    priority: input.priority,
    status: 'ready',
    updatedAt: new Date().toISOString(),
  }
  data.requirements.unshift(item)
  write(data)
  return item
}

export function setRequirementStatus(id: string, status: RequirementStatus): Requirement {
  if (!['draft', 'ready', 'in_test'].includes(status)) throw new Error('invalid_status')
  const data = read()
  const item = data.requirements.find((row) => row.id === id)
  if (!item) throw new Error('requirement_not_found')
  if (data.tasks.some((task) => task.requirementId === id)) throw new Error('requirement_has_tests')
  item.status = status
  item.updatedAt = new Date().toISOString()
  write(data)
  return item
}

export function listTestTasks(): TestTask[] {
  return read().tasks
}

export function getTestTask(id: string): TestTask | undefined {
  return read().tasks.find((item) => item.id === id)
}

export function createTestTask(input: Pick<TestTask, 'requirementId' | 'title'>): TestTask {
  const title = input.title.trim()
  if (!title || title.length > 120) throw new Error('invalid_test_task')
  const data = read()
  const requirement = data.requirements.find((item) => item.id === input.requirementId)
  if (!requirement) throw new Error('requirement_not_found')
  const updatedAt = new Date().toISOString()
  const item: TestTask = {
    id: nextId('test'),
    requirementId: requirement.id,
    title,
    status: 'pending',
    notes: '',
    updatedAt,
  }
  data.tasks.unshift(item)
  requirement.status = data.tasks.some((task) => task.requirementId === requirement.id && task.status === 'failed')
    ? 'failed'
    : 'in_test'
  requirement.updatedAt = updatedAt
  write(data)
  return item
}

export function completeTestTask(id: string, status: 'passed' | 'failed', notes: string): TestTask {
  if (!['passed', 'failed'].includes(status) || notes.length > 2000) throw new Error('invalid_test_result')
  const data = read()
  const task = data.tasks.find((item) => item.id === id)
  if (!task) throw new Error('test_task_not_found')
  const requirement = data.requirements.find((item) => item.id === task.requirementId)
  if (!requirement) throw new Error('requirement_not_found')
  const updatedAt = new Date().toISOString()
  task.status = status
  task.notes = notes.trim()
  task.updatedAt = updatedAt
  const related = data.tasks.filter((item) => item.requirementId === requirement.id)
  requirement.status = related.some((item) => item.status === 'failed')
    ? 'failed'
    : related.some((item) => item.status === 'pending')
      ? 'in_test'
      : 'passed'
  requirement.updatedAt = updatedAt
  write(data)
  return task
}

export function subscribeWorkflow(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener()
  }
  window.addEventListener(CHANGE_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}
