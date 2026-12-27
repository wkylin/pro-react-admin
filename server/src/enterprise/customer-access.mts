import { applyScopeSql } from './crm.mts'
import { fail, permits, type Principal } from './domain.mts'
import type { EnterpriseStore } from './store.mts'
import type { PostgresEnterpriseStore } from './postgres-store.mts'

type Store = EnterpriseStore | PostgresEnterpriseStore

// Reuse the customer list predicate so related resources and exports obey the
// same deny, explicit IDs, owner and department rules as the main CRM list.
export function customerScope(principal: Principal, where: string[], values: (string | number | null)[]) {
  applyScopeSql(principal, 'customers', where, values, true)
}

export function customerExportQuery(principal: Principal) {
  if (!permits(principal.role.permissions, 'crm:export')) return fail(403, 'forbidden')
  const where = ['r.tenant_id=?']
  const values: (string | number | null)[] = [principal.tenantId]
  customerScope(principal, where, values)
  return {
    sql: `SELECT r.id,r.company,r.contact,r.email,r.phone,r.status,r.owner_id AS owner FROM crm_customers r
     WHERE ${where.join(' AND ')} ORDER BY r.company,r.id LIMIT 5000`,
    values,
  }
}

function customerQuery(principal: Principal, customerId: string) {
  const where = ['r.tenant_id=?', 'r.id=?']
  const values: (string | number | null)[] = [principal.tenantId, customerId]
  customerScope(principal, where, values)
  return { sql: `SELECT r.id FROM crm_customers r WHERE ${where.join(' AND ')}`, values }
}

export async function assertCustomerAccess(store: Store, principal: Principal, customerId: string) {
  const { sql, values } = customerQuery(principal, customerId)
  if (!(await store.one(sql, ...values))) return fail(404, 'record_not_found')
}

export function assertCustomerAccessSync(store: EnterpriseStore, principal: Principal, customerId: string) {
  const { sql, values } = customerQuery(principal, customerId)
  if (!store.one(sql, ...values)) return fail(404, 'record_not_found')
}

function mergeOpportunityQueries(principal: Principal, sourceId: string) {
  const where = ['r.tenant_id=?', 'r.customer_id=?']
  const values: (string | number | null)[] = [principal.tenantId, sourceId]
  const from = 'FROM crm_opportunities r JOIN crm_customers c ON c.tenant_id=r.tenant_id AND c.id=r.customer_id'
  const total = { sql: `SELECT COUNT(*) AS count ${from} WHERE ${where.join(' AND ')}`, values: [...values] }
  return { total, where, values, from }
}

type RelatedRow = { customer_id: string; related_customer_id: string }
const relatedSql = `SELECT customer_id,related_customer_id FROM crm_relations
  WHERE tenant_id=? AND (customer_id=? OR related_customer_id=?)`

export async function assertMergeAffectedAccess(store: Store, principal: Principal, sourceId: string) {
  const relations = await store.all<RelatedRow>(relatedSql, principal.tenantId, sourceId, sourceId)
  for (const row of relations) {
    await assertCustomerAccess(store, principal, row.customer_id)
    await assertCustomerAccess(store, principal, row.related_customer_id)
  }
  const { total, where, values, from } = mergeOpportunityQueries(principal, sourceId)
  const count = await store.one<{ count: number }>(total.sql, ...total.values)
  if (!Number(count?.count)) return
  applyScopeSql(principal, 'opportunities', where, values, true)
  const allowed = await store.one<{ count: number }>(
    `SELECT COUNT(*) AS count ${from} WHERE ${where.join(' AND ')}`,
    ...values
  )
  if (Number(allowed?.count) !== Number(count?.count)) return fail(404, 'record_not_found')
}

export function assertMergeAffectedAccessSync(store: EnterpriseStore, principal: Principal, sourceId: string) {
  const relations = store.all<RelatedRow>(relatedSql, principal.tenantId, sourceId, sourceId)
  for (const row of relations) {
    assertCustomerAccessSync(store, principal, row.customer_id)
    assertCustomerAccessSync(store, principal, row.related_customer_id)
  }
  const { total, where, values, from } = mergeOpportunityQueries(principal, sourceId)
  const count = store.one<{ count: number }>(total.sql, ...total.values)
  if (!Number(count?.count)) return
  applyScopeSql(principal, 'opportunities', where, values, true)
  const allowed = store.one<{ count: number }>(
    `SELECT COUNT(*) AS count ${from} WHERE ${where.join(' AND ')}`,
    ...values
  )
  if (Number(allowed?.count) !== Number(count?.count)) return fail(404, 'record_not_found')
}
