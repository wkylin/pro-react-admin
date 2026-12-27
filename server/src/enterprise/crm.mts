import { randomUUID } from 'node:crypto'
import { scopeFor } from '../../../packages/auth/src/accessDecision.ts'
import { fail, object, onlyFields, permits, text, type Principal } from './domain.mts'
import type { EnterpriseStore } from './store.mts'
import type { PostgresEnterpriseStore } from './postgres-store.mts'

export type CrmResource = 'customers' | 'follow-ups' | 'opportunities'
export type CrmQueryOptions = { operations2027?: boolean }
type Store = EnterpriseStore | PostgresEnterpriseStore
type Statement = [string, ...(string | number | null)[]]
type Row = Record<string, unknown>
type Check = { query: Statement; code: 'invalid_owner' | 'record_not_found' }
type Mutation = {
  id: string
  action: string
  resource: string
  checks: Check[]
  writes: Statement[]
}

function operationsEnabled(options?: CrmQueryOptions) {
  return options?.operations2027 !== false
}

const stages = ['discovery', 'proposal', 'negotiation', 'won', 'lost']
const nextStage = new Map([
  ['discovery', 'proposal'],
  ['proposal', 'negotiation'],
  ['negotiation', 'won'],
])
const childFields = 'r.id,r.customer_id AS "customerId",c.company AS "customerName",r.created_at AS "createdAt"'
const customerJoin = 'JOIN crm_customers c ON c.tenant_id=r.tenant_id AND c.id=r.customer_id'
const queries = {
  customers: {
    source: 'crm_customers r LEFT JOIN users u ON u.tenant_id=r.tenant_id AND u.id=r.owner_id',
    fields: `r.id,r.company,r.contact,r.email,r.phone,r.owner_id AS owner,COALESCE(u.name,'') AS "ownerName",r.status,
      r.next_follow_up_on AS "nextFollowUpOn",r.created_at AS "createdAt",r.updated_at AS "updatedAt"`,
    search: ['r.company', 'r.contact', 'r.email', 'r.phone'],
    sort: 'r.updated_at',
    filters: ['status', 'owner'],
  },
  'follow-ups': {
    source: 'crm_follow_ups r ' + customerJoin,
    fields: childFields + ',r.kind,r.content,r.next_follow_up_on AS "nextFollowUpOn"',
    search: ['r.content', 'c.company'],
    sort: 'r.created_at',
    filters: ['customerId'],
  },
  opportunities: {
    source: 'crm_opportunities r ' + customerJoin,
    fields:
      childFields +
      `,r.title,r.amount_cents AS "amountCents",r.expected_close_on AS "expectedCloseOn",
      r.stage,r.lost_reason AS "lostReason",r.updated_at AS "updatedAt"`,
    search: ['r.title', 'c.company'],
    sort: 'r.updated_at',
    filters: ['customerId', 'stage'],
  },
}

function numeric(value: unknown) {
  const result = Number(value ?? 0)
  if (!Number.isSafeInteger(result)) return fail(422, 'amount_overflow')
  return result
}

export function crmRecord(row: Row | undefined) {
  if (!row) return fail(404, 'record_not_found')
  if ('amountCents' in row) row.amountCents = numeric(row.amountCents)
  if (row.nextFollowUpOn === null) delete row.nextFollowUpOn
  if (row.lostReason === null) delete row.lostReason
  return row
}

function crmScope(principal: Principal, resource: 'customer' | 'opportunity') {
  return scopeFor(principal.role.scopes, resource)
}

function customerQueries(operations2027: boolean) {
  if (operations2027) return queries
  return {
    ...queries,
    customers: {
      ...queries.customers,
      fields: `r.id,r.company,r.contact,r.email,r.owner_id AS owner,COALESCE(u.name,'') AS "ownerName",r.status,
      r.next_follow_up_on AS "nextFollowUpOn",r.created_at AS "createdAt",r.updated_at AS "updatedAt"`,
      search: ['r.company', 'r.contact', 'r.email'],
    },
  }
}

export function applyScopeSql(
  principal: Principal,
  resource: CrmResource,
  where: string[],
  values: (string | number | null)[],
  operations2027: boolean
) {
  const customer = crmScope(principal, 'customer')
  const opportunity = crmScope(principal, 'opportunity')
  if (customer.mode === 'deny' || (resource === 'opportunities' && opportunity.mode === 'deny'))
    return fail(403, 'forbidden')
  if (resource === 'customers' || resource === 'follow-ups') {
    const idColumn = resource === 'customers' ? 'r.id' : 'c.id'
    const ownerColumn = resource === 'customers' ? 'r.owner_id' : 'c.owner_id'
    if (customer.mode === 'restricted') {
      where.push(`${idColumn} IN (${customer.ids.map(() => '?').join(',')})`)
      values.push(...customer.ids)
    }
    if (customer.owner === 'self') {
      where.push(`${ownerColumn}=?`)
      values.push(principal.user.id)
    }
    if (customer.owner === 'department') {
      if (operations2027 && principal.departmentId) {
        where.push(
          `EXISTS (SELECT 1 FROM users owner_user WHERE owner_user.tenant_id=${resource === 'customers' ? 'r' : 'c'}.tenant_id AND owner_user.id=${ownerColumn} AND owner_user.department_id=?)`
        )
        values.push(principal.departmentId)
      } else {
        where.push(`${ownerColumn}=?`)
        values.push(principal.user.id)
      }
    }
  }
  if (operations2027 && resource === 'customers') where.push('r.merged_into_id IS NULL')
  if (operations2027 && resource === 'follow-ups') where.push('c.merged_into_id IS NULL')
  if (resource === 'opportunities') {
    if (opportunity.mode === 'restricted') {
      where.push(`r.id IN (${opportunity.ids.map(() => '?').join(',')})`)
      values.push(...opportunity.ids)
    }
    if (customer.mode === 'restricted') {
      where.push(`r.customer_id IN (${customer.ids.map(() => '?').join(',')})`)
      values.push(...customer.ids)
    }
    if (opportunity.owner === 'self' || customer.owner === 'self') {
      where.push('c.owner_id=?')
      values.push(principal.user.id)
    }
    if (opportunity.owner === 'department' || customer.owner === 'department') {
      if (operations2027 && principal.departmentId) {
        where.push(
          'EXISTS (SELECT 1 FROM users owner_user WHERE owner_user.tenant_id=c.tenant_id AND owner_user.id=c.owner_id AND owner_user.department_id=?)'
        )
        values.push(principal.departmentId)
      } else {
        where.push('c.owner_id=?')
        values.push(principal.user.id)
      }
    }
    if (operations2027) where.push('c.merged_into_id IS NULL')
  }
}

export function redactCrmRecord(principal: Principal, row: Row) {
  if ('email' in row && !permits(principal.role.permissions, 'crm:email')) row.email = ''
  if ('phone' in row && !permits(principal.role.permissions, 'crm:phone')) row.phone = ''
  if ('amountCents' in row && !permits(principal.role.permissions, 'crm:amount')) row.amountCents = 0
  return row
}

export function crmRowAllowed(principal: Principal, resource: CrmResource, row: Row) {
  const customer = crmScope(principal, 'customer')
  const opportunity = crmScope(principal, 'opportunity')
  if (customer.mode === 'deny' || (resource === 'opportunities' && opportunity.mode === 'deny')) return false
  const recordId = String(row.id ?? '')
  const customerId = String(row.customerId ?? row.id ?? '')
  const owner = String(row.owner ?? '')
  if (resource !== 'opportunities') {
    if (customer.mode === 'restricted' && !customer.ids.includes(resource === 'customers' ? recordId : customerId))
      return false
    if (customer.owner === 'self' && owner && owner !== principal.user.id) return false
    if (customer.owner === 'department' && owner && owner !== principal.user.id) {
      const ownerDepartment = String(row.ownerDepartmentId ?? '')
      if (principal.departmentId) {
        if (ownerDepartment && ownerDepartment !== principal.departmentId) return false
      } else if (owner !== principal.user.id) return false
    }
  } else {
    if (opportunity.mode === 'restricted' && !opportunity.ids.includes(recordId)) return false
    if (customer.mode === 'restricted' && !customer.ids.includes(customerId)) return false
    if ((opportunity.owner === 'self' || customer.owner === 'self') && owner && owner !== principal.user.id)
      return false
    if (
      (opportunity.owner === 'department' || customer.owner === 'department') &&
      owner &&
      owner !== principal.user.id
    ) {
      const ownerDepartment = String(row.ownerDepartmentId ?? '')
      if (principal.departmentId) {
        if (ownerDepartment && ownerDepartment !== principal.departmentId) return false
      } else return false
    }
  }
  return true
}

export function crmDetail(
  principal: Principal,
  resource: CrmResource,
  id: string,
  options?: CrmQueryOptions
): Statement {
  if (!permits(principal.role.permissions, 'crm:read')) return fail(403, 'forbidden')
  const operations2027 = operationsEnabled(options)
  const { source, fields } = customerQueries(operations2027)[resource]
  const where = ['r.tenant_id=?', 'r.id=?']
  const values: (string | number | null)[] = [principal.tenantId, text(id, 'id', 128)]
  applyScopeSql(principal, resource, where, values, operations2027)
  return [`SELECT ${fields} FROM ${source} WHERE ${where.join(' AND ')}`, ...values]
}

export async function listCrm(
  store: Store,
  principal: Principal,
  resource: CrmResource,
  value: unknown,
  options?: CrmQueryOptions
) {
  if (!permits(principal.role.permissions, 'crm:read')) return fail(403, 'forbidden')
  const operations2027 = operationsEnabled(options)
  const { fields, source, search, sort, filters } = customerQueries(operations2027)[resource]
  const searchFields =
    resource === 'customers'
      ? search.filter(
          (name) =>
            (name !== 'r.email' || permits(principal.role.permissions, 'crm:email')) &&
            (name !== 'r.phone' || permits(principal.role.permissions, 'crm:phone'))
        )
      : search
  const query = object(value)
  onlyFields(query, ['page', 'pageSize', 'search', ...filters])
  const page = Number(query.page ?? 1)
  const size = Number(query.pageSize ?? 20)
  if (!Number.isInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(size) || size < 1 || size > 200)
    return fail(400, 'invalid_pagination')
  const where = ['r.tenant_id=?']
  const values: (string | number | null)[] = [principal.tenantId]
  applyScopeSql(principal, resource, where, values, operations2027)
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > 200) return fail(400, 'invalid_search')
    const term = query.search.trim()
    if (term) {
      const pattern = '%' + term.replace(/[!%_]/g, '!$&') + '%'
      where.push('(' + searchFields.map((name) => `LOWER(${name}) LIKE LOWER(?) ESCAPE '!'`).join(' OR ') + ')')
      values.push(...searchFields.map(() => pattern))
    }
  }
  for (const field of filters) {
    if (query[field] === undefined) continue
    const selected = text(query[field], field, 128)
    if (field === 'stage' && !stages.includes(selected)) return fail(400, 'invalid_stage')
    if (field === 'status' && !['lead', 'customer'].includes(selected)) return fail(400, 'invalid_status')
    const column = field === 'customerId' ? 'customer_id' : field === 'owner' ? 'owner_id' : field
    where.push(`r.${column}=?`)
    values.push(selected)
  }
  const aggregate =
    resource === 'opportunities'
      ? `,
    SUM(CASE WHEN r.stage NOT IN ('won','lost') THEN 1 ELSE 0 END) AS open_count,
    SUM(CASE WHEN r.stage NOT IN ('won','lost') THEN r.amount_cents ELSE 0 END) AS open_cents,
    SUM(CASE WHEN r.stage='won' THEN r.amount_cents ELSE 0 END) AS won_cents`
      : ''
  const from = `FROM ${source} WHERE ${where.join(' AND ')}`
  const counts = await store.one<Row>(`SELECT COUNT(*) AS total${aggregate} ${from}`, ...values)
  const rows = await store.all<Row>(
    `SELECT ${fields} ${from} ORDER BY ${sort} DESC,r.id ASC LIMIT ? OFFSET ?`,
    ...values,
    size,
    (page - 1) * size
  )
  return {
    items: rows.map((row) => redactCrmRecord(principal, crmRecord(row))),
    total: numeric(counts?.total),
    ...(resource === 'opportunities'
      ? {
          summary: {
            openCount: numeric(counts?.open_count),
            openAmountCents: permits(principal.role.permissions, 'crm:amount') ? numeric(counts?.open_cents) : 0,
            wonAmountCents: permits(principal.role.permissions, 'crm:amount') ? numeric(counts?.won_cents) : 0,
          },
        }
      : {}),
  }
}

function field(value: unknown, key: string, min: number, max: number) {
  const result = text(value, key, max)
  if (result.length < min || result.includes('\0')) return fail(400, 'invalid_' + key)
  return result
}

function date(value: unknown) {
  const day = field(value, 'date', 10, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return fail(400, 'invalid_date')
  const parsed = new Date(day + 'T00:00:00Z')
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return fail(400, 'invalid_date')
  return day
}

function amountCents(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return fail(400, 'invalid_amount')
  const amount = String(value).trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return fail(400, 'invalid_amount')
  const [whole, fraction = ''] = amount.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 10_000_000_000) return fail(400, 'invalid_amount')
  return cents
}

function email(value: unknown) {
  const result = field(value, 'email', 1, 120)
  const parts = result.split('@')
  if (parts.length !== 2) return fail(400, 'invalid_email')
  const [local, domain] = parts
  const labels = domain.split('.')
  if (
    local.length > 64 ||
    !local.split('.').every((part) => /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(part)) ||
    labels.length < 2 ||
    !labels.every((part) => part.length <= 63 && /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(part))
  )
    return fail(400, 'invalid_email')
  return result
}

function customerMutation(
  actor: Principal,
  input: Row,
  id: string,
  create: boolean,
  now: string,
  operations2027: boolean
): Mutation {
  onlyFields(
    input,
    operations2027 ? ['company', 'contact', 'email', 'owner', 'phone'] : ['company', 'contact', 'email', 'owner']
  )
  if (!Object.keys(input).length) return fail(400, 'invalid_body')
  const tenant = actor.tenantId
  const checks: Check[] = []
  const columns: Record<string, string> = { updated_at: now }
  if (create || 'company' in input) columns.company = field(input.company, 'company', 2, 100)
  if (create || 'contact' in input) columns.contact = field(input.contact, 'contact', 1, 80)
  if (create || 'email' in input) columns.email = email(input.email)
  if (operations2027 && (create || 'phone' in input))
    columns.phone = input.phone === undefined || input.phone === '' ? '' : field(input.phone, 'phone', 1, 40)
  if (create || 'owner' in input) {
    // Keep the owner identifier after a user is deleted, without blocking account removal.
    const owner = input.owner === undefined ? actor.user.id : text(input.owner, 'owner', 128)
    checks.push({
      query: ["SELECT id FROM users WHERE tenant_id=? AND id=? AND status='active'", tenant, owner],
      code: 'invalid_owner',
    })
    columns.owner_id = owner
  }
  const write: Statement = create
    ? operations2027
      ? [
          `INSERT INTO crm_customers (id,tenant_id,company,contact,email,phone,owner_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'lead',?,?)`,
          id,
          tenant,
          columns.company,
          columns.contact,
          columns.email,
          columns.phone ?? '',
          columns.owner_id,
          now,
          now,
        ]
      : [
          `INSERT INTO crm_customers (id,tenant_id,company,contact,email,owner_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'lead',?,?)`,
          id,
          tenant,
          columns.company,
          columns.contact,
          columns.email,
          columns.owner_id,
          now,
          now,
        ]
    : [
        `UPDATE crm_customers SET ${Object.keys(columns)
          .map((key) => key + '=?')
          .join(',')} WHERE tenant_id=? AND id=?${operations2027 ? ' AND merged_into_id IS NULL' : ''}`,
        ...Object.values(columns),
        tenant,
        id,
      ]
  const writes: Statement[] = [write]
  if (operations2027 && create) {
    writes.push([
      `INSERT INTO crm_contacts (id,tenant_id,customer_id,name,email,phone,title,primary_contact,created_at,updated_at)
       VALUES (?,?,?,?,?,?, '', 1, ?, ?)`,
      `${id}:primary`,
      tenant,
      id,
      columns.contact,
      columns.email,
      columns.phone ?? '',
      now,
      now,
    ])
  } else if (operations2027 && ('contact' in input || 'email' in input || 'phone' in input)) {
    writes.push([
      `UPDATE crm_contacts SET name=COALESCE(?,name),email=COALESCE(?,email),phone=COALESCE(?,phone),updated_at=?
       WHERE tenant_id=? AND customer_id=? AND primary_contact=1`,
      'contact' in input ? columns.contact : null,
      'email' in input ? columns.email : null,
      'phone' in input ? (columns.phone ?? '') : null,
      now,
      tenant,
      id,
    ])
  }
  return { id, resource: 'crm_customers', action: create ? 'create' : 'update', checks, writes }
}

function opportunityTransition(tenant: string, id: string, input: Row, now: string): Mutation {
  onlyFields(input, ['expectedStage', 'stage', 'lostReason'])
  const expected = text(input.expectedStage, 'stage')
  const stage = text(input.stage, 'stage')
  if (!nextStage.has(expected) || (stage !== 'lost' && stage !== nextStage.get(expected)))
    return fail(400, 'invalid_stage')
  if (stage !== 'lost' && 'lostReason' in input) return fail(400, 'invalid_lost_reason')
  const reason = stage === 'lost' ? field(input.lostReason, 'lost_reason', 4, 500) : null
  const writes: Statement[] = [
    [
      'UPDATE crm_opportunities SET stage=?,lost_reason=?,updated_at=? WHERE tenant_id=? AND id=? AND stage=?',
      stage,
      reason,
      now,
      tenant,
      id,
      expected,
    ],
  ]
  if (stage === 'won') {
    writes.push([
      `UPDATE crm_customers SET status='customer',updated_at=? WHERE tenant_id=? AND id=(
      SELECT customer_id FROM crm_opportunities WHERE tenant_id=? AND id=?)`,
      now,
      tenant,
      tenant,
      id,
    ])
  }
  return {
    id,
    resource: 'crm_opportunities',
    action: stage,
    checks: [
      { query: ['SELECT id FROM crm_opportunities WHERE tenant_id=? AND id=?', tenant, id], code: 'record_not_found' },
    ],
    writes,
  }
}

// Prepare the same validated statements for the synchronous and async transaction runners.
export function crmMutation(
  actor: Principal,
  resource: CrmResource,
  existingId: string | undefined,
  value: unknown,
  now: string,
  options?: CrmQueryOptions
): Mutation {
  const operations2027 = operationsEnabled(options)
  const create = existingId === undefined
  if (
    !permits(actor.role.permissions, 'crm:read') ||
    !permits(actor.role.permissions, create ? 'crm:create' : 'crm:update')
  )
    return fail(403, 'forbidden')
  const customer = crmScope(actor, 'customer')
  const opportunity = crmScope(actor, 'opportunity')
  if (customer.mode === 'deny' || (resource === 'opportunities' && opportunity.mode === 'deny'))
    return fail(403, 'forbidden')
  if (!create && resource === 'customers' && customer.mode === 'restricted' && !customer.ids.includes(existingId!))
    return fail(403, 'forbidden')
  if (
    !create &&
    resource === 'opportunities' &&
    opportunity.mode === 'restricted' &&
    !opportunity.ids.includes(existingId!)
  )
    return fail(403, 'forbidden')
  if (create && resource !== 'customers') {
    const customerId =
      typeof (value as { customerId?: unknown })?.customerId === 'string'
        ? (value as { customerId: string }).customerId
        : ''
    if (customer.mode === 'restricted' && customerId && !customer.ids.includes(customerId))
      return fail(403, 'forbidden')
  }
  const input = object(value)
  const id = create ? randomUUID() : text(existingId, 'id', 128)
  const tenant = actor.tenantId
  if (resource === 'customers') return customerMutation(actor, input, id, create, now, operations2027)
  if (!create) {
    if (resource !== 'opportunities') return fail(400, 'invalid_body')
    return opportunityTransition(tenant, id, input, now)
  }
  const customerId = text(input.customerId, 'customer_id', 128)
  const checks: Check[] = [
    {
      query: [
        operations2027
          ? 'SELECT id FROM crm_customers WHERE tenant_id=? AND id=? AND merged_into_id IS NULL'
          : 'SELECT id FROM crm_customers WHERE tenant_id=? AND id=?',
        tenant,
        customerId,
      ],
      code: 'record_not_found',
    },
  ]
  if (resource === 'follow-ups') {
    onlyFields(input, ['customerId', 'kind', 'content', 'nextFollowUpOn'])
    const kind = text(input.kind, 'kind', 20)
    if (!['call', 'email', 'meeting', 'note'].includes(kind)) return fail(400, 'invalid_kind')
    const content = field(input.content, 'content', 4, 1000)
    const next = input.nextFollowUpOn === undefined || input.nextFollowUpOn === '' ? null : date(input.nextFollowUpOn)
    return {
      id,
      resource: 'crm_follow_ups',
      action: 'create',
      checks,
      writes: [
        [
          'INSERT INTO crm_follow_ups (id,tenant_id,customer_id,kind,content,next_follow_up_on,created_at) VALUES (?,?,?,?,?,?,?)',
          id,
          tenant,
          customerId,
          kind,
          content,
          next,
          now,
        ],
        [
          'UPDATE crm_customers SET next_follow_up_on=COALESCE(?,next_follow_up_on),updated_at=? WHERE tenant_id=? AND id=?',
          next,
          now,
          tenant,
          customerId,
        ],
      ],
    }
  }
  onlyFields(input, ['customerId', 'title', 'amount', 'expectedCloseOn'])
  const title = field(input.title, 'title', 2, 100)
  const cents = amountCents(input.amount)
  const expectedCloseOn = date(input.expectedCloseOn)
  return {
    id,
    resource: 'crm_opportunities',
    action: 'create',
    checks,
    writes: [
      [
        `INSERT INTO crm_opportunities (id,tenant_id,customer_id,title,amount_cents,expected_close_on,stage,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'discovery',?,?)`,
        id,
        tenant,
        customerId,
        title,
        cents,
        expectedCloseOn,
        now,
        now,
      ],
    ],
  }
}
