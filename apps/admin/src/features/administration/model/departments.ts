import type { OrgChartNode } from '@wui/visualization/OrgChart'
import type { TreeListItem } from '@wui/data-display/TreeList'
import type { Department } from '../api/operations'

export const DEPARTMENT_ROOT_ID = 'root'
export const DEPARTMENT_NONE_ID = 'none'

export interface DepartmentTreeOption {
  title: string
  value: string
  children?: DepartmentTreeOption[]
}

export function departmentTreeItems(departments: Department[], labels: { root: string; none: string }): TreeListItem[] {
  return [
    { id: DEPARTMENT_ROOT_ID, pid: null, name: labels.root },
    ...departments.map((item) => ({
      id: item.id,
      pid: item.parentId ?? DEPARTMENT_ROOT_ID,
      name: item.name,
    })),
    { id: DEPARTMENT_NONE_ID, pid: DEPARTMENT_ROOT_ID, name: labels.none },
  ]
}

export function departmentOrgChart(
  departments: Department[],
  labels: { root: string; members: (count: number) => string }
): OrgChartNode {
  const childrenOf = (parentId: string | null): OrgChartNode[] =>
    departments
      .filter((item) => item.parentId === parentId)
      .map((item) => ({
        id: item.id,
        name: `${item.name} · ${labels.members(item.memberCount)}`,
        children: childrenOf(item.id),
      }))
  return { id: DEPARTMENT_ROOT_ID, name: labels.root, children: childrenOf(null) }
}

export function departmentSelectTree(
  departments: Department[],
  excludeIds: Set<string> = new Set()
): DepartmentTreeOption[] {
  const allowed = departments.filter((item) => !excludeIds.has(item.id))
  const nodes = new Map<string, DepartmentTreeOption>(
    allowed.map((item) => [item.id, { title: item.name, value: item.id, children: [] }])
  )
  const roots: DepartmentTreeOption[] = []
  for (const item of allowed) {
    const node = nodes.get(item.id)!
    const parent = item.parentId ? nodes.get(item.parentId) : undefined
    if (parent) parent.children = [...(parent.children ?? []), node]
    else roots.push(node)
  }
  const trim = (items: DepartmentTreeOption[]): DepartmentTreeOption[] =>
    items.map((item) => ({
      title: item.title,
      value: item.value,
      ...(item.children?.length ? { children: trim(item.children) } : {}),
    }))
  return trim(roots)
}

export function departmentTreeKey(departments: Department[], selectedId: string) {
  if (selectedId === DEPARTMENT_ROOT_ID) return DEPARTMENT_ROOT_ID
  if (selectedId === DEPARTMENT_NONE_ID) return `${DEPARTMENT_ROOT_ID}.${DEPARTMENT_NONE_ID}`
  const chain: string[] = []
  let current = departments.find((item) => item.id === selectedId)
  const seen = new Set<string>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    chain.unshift(current.id)
    const parentId = current.parentId
    current = parentId ? departments.find((item) => item.id === parentId) : undefined
  }
  return [DEPARTMENT_ROOT_ID, ...chain].join('.')
}

export function departmentIdFromTreeKey(key: string) {
  const parts = key.split('.')
  return parts[parts.length - 1] || DEPARTMENT_ROOT_ID
}

export function descendantDepartmentIds(departments: Department[], departmentId: string) {
  const ids = new Set<string>([departmentId])
  let added = true
  while (added) {
    added = false
    for (const item of departments) {
      if (item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
        ids.add(item.id)
        added = true
      }
    }
  }
  return ids
}
