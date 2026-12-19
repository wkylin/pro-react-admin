import { apiClient } from '@pro-react-admin/data/browser'
import { isRecord, unwrapPayload } from '@pro-react-admin/data/browser'
import { methods, stages } from '../model/types'
import type {
  Customer,
  CustomerDraft,
  FollowUp,
  FollowUpDraft,
  Opportunity,
  OpportunityDraft,
  Page,
  Pipeline,
  Stage,
} from '../model/types'

const base = '/api/admin/crm'
const options = { showError: false, cancelDuplicate: false, addTimestamp: false }
const invalid = () => {
  throw new Error('invalid_sales_response')
}
const strings = (row: Record<string, unknown>, keys: string[]) => keys.every((key) => typeof row[key] === 'string')
const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0
const customer = (row: unknown): row is Customer =>
  isRecord(row) &&
  strings(row, ['id', 'company', 'contact', 'email', 'owner', 'ownerName']) &&
  (row.status === 'customer' || row.status === 'lead') &&
  (row.nextFollowUpOn == null || typeof row.nextFollowUpOn === 'string')
const followUp = (row: unknown): row is FollowUp =>
  isRecord(row) &&
  strings(row, ['id', 'customerId', 'content', 'createdAt']) &&
  methods.some((kind) => kind === row.kind) &&
  (row.nextFollowUpOn == null || typeof row.nextFollowUpOn === 'string')
const opportunity = (row: unknown): row is Opportunity =>
  isRecord(row) &&
  strings(row, ['id', 'customerId', 'customerName', 'title', 'expectedCloseOn']) &&
  count(row.amountCents) &&
  stages.some((stage) => stage === row.stage) &&
  (row.lostReason == null || typeof row.lostReason === 'string')

function page<T>(data: unknown, valid: (row: unknown) => row is T): Page<T> {
  if (!isRecord(data) || !count(data.total) || !Array.isArray(data.items) || !data.items.every(valid)) return invalid()
  return { items: data.items, total: data.total }
}

interface Query {
  page: number
  pageSize: number
  search?: string
  customerId?: string
  status?: Customer['status']
  stage?: Stage
}

async function read(path: string, query: Partial<Query>, signal: AbortSignal) {
  return unwrapPayload(await apiClient.get(base + path, { ...query }, { ...options, signal }))
}

export const sales = {
  async customers(query: Query, signal: AbortSignal) {
    return page(await read('/customers', query, signal), customer)
  },
  async customer(id: string, signal: AbortSignal) {
    const row = await read('/customers/' + encodeURIComponent(id), {}, signal)
    return customer(row) && row.id === id ? row : invalid()
  },
  async followUps(query: Query, signal: AbortSignal) {
    return page(await read('/follow-ups', query, signal), followUp)
  },
  async opportunities(query: Query, signal: AbortSignal): Promise<Pipeline> {
    const data = await read('/opportunities', query, signal)
    if (!isRecord(data) || !isRecord(data.summary)) return invalid()
    const { openCount, openAmountCents, wonAmountCents } = data.summary
    if (!count(openCount) || !count(openAmountCents) || !count(wonAmountCents)) return invalid()
    return { ...page(data, opportunity), summary: { openCount, openAmountCents, wonAmountCents } }
  },
  saveCustomer(draft: CustomerDraft, id?: string) {
    return id
      ? apiClient.patch(base + '/customers/' + encodeURIComponent(id), draft, options)
      : apiClient.post(base + '/customers', draft, options)
  },
  addFollowUp(draft: FollowUpDraft) {
    return apiClient.post(base + '/follow-ups', draft, options)
  },
  addOpportunity(draft: OpportunityDraft) {
    return apiClient.post(base + '/opportunities', draft, options)
  },
  changeStage(item: Opportunity, stage: Stage, lostReason?: string) {
    return apiClient.patch(
      base + '/opportunities/' + encodeURIComponent(item.id),
      {
        expectedStage: item.stage,
        stage,
        lostReason,
      },
      options
    )
  },
}

export function errorKey(error: unknown, fallback: string) {
  if (!isRecord(error)) return fallback
  if (error.status === 403) return 'sales.denied'
  if (error.status === 404) return 'sales.missing'
  if (error.status === 409) return 'sales.stale'
  if (error.status === 400) return 'sales.invalid'
  return fallback
}
