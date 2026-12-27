const csvCell = (value: unknown) => {
  const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
  return `"${text.replace(/"/g, '""')}"`
}

export function recordsToCsv<T extends Record<string, unknown>>(items: T[], columns: readonly (keyof T & string)[]) {
  return [columns.join(','), ...items.map((row) => columns.map((column) => csvCell(row[column])).join(','))].join('\n')
}

export function downloadText(filename: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function exportRecords<T extends Record<string, unknown>>(
  filename: string,
  items: T[],
  columns: readonly (keyof T & string)[],
  format: 'csv' | 'json'
) {
  if (format === 'csv') downloadText(`${filename}.csv`, recordsToCsv(items, columns), 'text/csv')
  else downloadText(`${filename}.json`, JSON.stringify({ items, total: items.length }, null, 2), 'application/json')
}
