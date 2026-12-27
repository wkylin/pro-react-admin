import { randomUUID } from 'node:crypto'
import { fail, object, onlyFields, permits, text, type Principal } from './domain.mts'

type Statement = [string, ...(string | number | null)[]]
export type WorkflowResource = 'requirements' | 'test-tasks'

function requirePermission(actor: Principal, permission: string) {
  if (!permits(actor.role.permissions, permission)) return fail(403, 'forbidden')
}

const queries = {
  requirements: {
    permission: 'mfe-requirement:read',
    fields: 'id,title,description,priority,status,updated_at AS "updatedAt"',
    table: 'mfe_requirements',
  },
  'test-tasks': {
    permission: 'mfe-test:read',
    fields: 'id,requirement_id AS "requirementId",title,status,notes,updated_at AS "updatedAt"',
    table: 'mfe_test_tasks',
  },
} as const

export function workflowList(actor: Principal, resource: WorkflowResource): Statement {
  const definition = queries[resource]
  requirePermission(actor, definition.permission)
  return [
    `SELECT ${definition.fields} FROM ${definition.table} WHERE tenant_id=? ORDER BY updated_at DESC,id LIMIT 500`,
    actor.tenantId,
  ]
}

export function workflowGet(actor: Principal, resource: WorkflowResource, value: unknown): Statement {
  const definition = queries[resource]
  requirePermission(actor, definition.permission)
  return [
    `SELECT ${definition.fields} FROM ${definition.table} WHERE tenant_id=? AND id=?`,
    actor.tenantId,
    text(value, 'id', 128),
  ]
}

export function createRequirementPlan(actor: Principal, value: unknown, now: number) {
  requirePermission(actor, 'mfe-requirement:read')
  requirePermission(actor, 'mfe-requirement:create')
  const input = object(value)
  onlyFields(input, ['title', 'description', 'priority'])
  const title = text(input.title, 'title', 120)
  if (typeof input.description !== 'string' || input.description.length > 2000) return fail(400, 'invalid_description')
  if (!['low', 'medium', 'high'].includes(String(input.priority))) return fail(400, 'invalid_priority')
  const id = randomUUID()
  const time = new Date(now).toISOString()
  const query: Statement = [
    `INSERT INTO mfe_requirements (id,tenant_id,title,description,priority,status,created_at,updated_at)
     VALUES (?,?,?,?,?,'ready',?,?)`,
    id,
    actor.tenantId,
    title,
    input.description.trim(),
    String(input.priority),
    time,
    time,
  ]
  return { id, query }
}

export function updateRequirementPlan(actor: Principal, id: unknown, value: unknown, now: number) {
  requirePermission(actor, 'mfe-requirement:read')
  requirePermission(actor, 'mfe-requirement:update')
  const input = object(value)
  onlyFields(input, ['status'])
  // Test results can only be written through the test-result endpoint.
  if (!['draft', 'ready', 'in_test'].includes(String(input.status))) return fail(400, 'invalid_status')
  const recordId = text(id, 'id', 128)
  const query: Statement = [
    'UPDATE mfe_requirements SET status=?,updated_at=? WHERE tenant_id=? AND id=?',
    String(input.status),
    new Date(now).toISOString(),
    actor.tenantId,
    recordId,
  ]
  return { id: recordId, query }
}

export function requirementHasTests(actor: Principal, requirementId: string): Statement {
  return [
    'SELECT 1 AS found FROM mfe_test_tasks WHERE tenant_id=? AND requirement_id=? LIMIT 1',
    actor.tenantId,
    requirementId,
  ]
}

export function createTestTaskPlan(actor: Principal, value: unknown, now: number) {
  requirePermission(actor, 'mfe-requirement:read')
  requirePermission(actor, 'mfe-test:read')
  requirePermission(actor, 'mfe-test:create')
  const input = object(value)
  onlyFields(input, ['requirementId', 'title'])
  const requirementId = text(input.requirementId, 'requirement', 128)
  const id = randomUUID()
  const time = new Date(now).toISOString()
  const query: Statement = [
    `INSERT INTO mfe_test_tasks (id,tenant_id,requirement_id,title,status,notes,created_at,updated_at)
     VALUES (?,?,?,?,'pending','',?,?)`,
    id,
    actor.tenantId,
    requirementId,
    text(input.title, 'title', 120),
    time,
    time,
  ]
  return { id, requirementId, query, time }
}

export function completeTestTaskPlan(actor: Principal, id: unknown, value: unknown, now: number) {
  requirePermission(actor, 'mfe-requirement:read')
  requirePermission(actor, 'mfe-test:read')
  requirePermission(actor, 'mfe-test:update')
  const input = object(value)
  onlyFields(input, ['status', 'notes'])
  if (!['passed', 'failed'].includes(String(input.status))) return fail(400, 'invalid_status')
  if (typeof input.notes !== 'string' || input.notes.length > 2000) return fail(400, 'invalid_notes')
  const taskId = text(id, 'id', 128)
  const time = new Date(now).toISOString()
  const query: Statement = [
    'UPDATE mfe_test_tasks SET status=?,notes=?,updated_at=? WHERE tenant_id=? AND id=?',
    String(input.status),
    input.notes.trim(),
    time,
    actor.tenantId,
    taskId,
  ]
  return { id: taskId, query, time }
}

export function updateRequirementFromTests(actor: Principal, requirementId: string, time: string): Statement {
  return [
    `UPDATE mfe_requirements SET status=CASE
       WHEN EXISTS (SELECT 1 FROM mfe_test_tasks WHERE tenant_id=? AND requirement_id=? AND status='failed') THEN 'failed'
       WHEN EXISTS (SELECT 1 FROM mfe_test_tasks WHERE tenant_id=? AND requirement_id=? AND status='pending') THEN 'in_test'
       ELSE 'passed' END,updated_at=? WHERE tenant_id=? AND id=?`,
    actor.tenantId,
    requirementId,
    actor.tenantId,
    requirementId,
    time,
    actor.tenantId,
    requirementId,
  ]
}
