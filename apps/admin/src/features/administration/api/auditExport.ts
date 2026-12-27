import { encodeListQueryParams, type DataProvider, type ListQuery } from '@pro-react-admin/data'
import type { AdministrationSchema, AuditEntry } from '../model/resources'

const downloadBlob = (filename: string, blob: Blob) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const csvCell = (value: unknown) => {
  const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
  return `"${text.replace(/"/g, '""')}"`
}

export function auditEntriesToCsv(items: AuditEntry[]): string {
  const columns = [
    'id',
    'at',
    'actor',
    'action',
    'resource',
    'recordId',
    'requestId',
    'principalId',
    'ipAddress',
    'userAgent',
    'outcome',
    'before',
    'after',
  ] as const
  return [columns.join(','), ...items.map((row) => columns.map((column) => csvCell(row[column])).join(','))].join('\n')
}

async function collectFilteredAudit(
  provider: DataProvider<AdministrationSchema>,
  query: ListQuery
): Promise<AuditEntry[]> {
  const items: AuditEntry[] = []
  let page = 1
  let total = 0
  do {
    const result = await provider.list('audit', { ...query, page, pageSize: 200 })
    total = result.total
    items.push(...result.items)
    page += 1
  } while (items.length < total && items.length < 5000)
  return items.slice(0, 5000)
}

export async function exportAuditLog({
  demo,
  provider,
  query,
  format,
}: {
  demo: boolean
  provider: DataProvider<AdministrationSchema>
  query: ListQuery
  format: 'csv' | 'json'
}): Promise<void> {
  if (demo) {
    const items = await collectFilteredAudit(provider, query)
    const body = format === 'csv' ? auditEntriesToCsv(items) : JSON.stringify({ items, total: items.length }, null, 2)
    downloadBlob(`audit.${format}`, new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' }))
    return
  }
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(encodeListQueryParams({ ...query, page: 1, pageSize: 10 }))) {
    if (key === 'filters' && value && typeof value === 'object') {
      for (const [filterKey, filterValue] of Object.entries(value as Record<string, unknown>)) {
        params.set(`filters[${filterKey}]`, String(filterValue))
      }
      continue
    }
    if (value !== undefined) params.set(key, String(value))
  }
  params.set('format', format)
  const response = await fetch(`/api/admin/audit/export?${params.toString()}`, { credentials: 'include' })
  if (!response.ok) throw new Error('audit_export_failed')
  downloadBlob(`audit.${format}`, await response.blob())
}
