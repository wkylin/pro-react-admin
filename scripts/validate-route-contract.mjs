import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { collectRouteDeclarations, collectMenuDeclarations, root } from './route-contract.mjs'

const policies = JSON.parse(fs.readFileSync(`${root}/config/route-policy.json`, 'utf8'))
const enterprisePolicies = JSON.parse(fs.readFileSync(`${root}/config/route-policy.enterprise.json`, 'utf8'))
const routes = collectRouteDeclarations()
const menus = collectMenuDeclarations()
const declarations = new Map()
const issues = []
const iconsSource = fs.readFileSync(`${root}/packages/app-shell/src/layouts/navigation/menu.config.tsx`, 'utf8')
const importedIcons = new Set(iconsSource.match(/\b[A-Za-z][A-Za-z0-9]*Outlined\b/g) ?? [])
const positions = new Set()
for (const route of routes.filter((route) => !route.index)) {
  const app = route.file.split('/')[1] ?? route.file
  const key = `${app}:${route.path}`
  if (declarations.has(key)) issues.push(`Duplicate route ${route.path}: ${declarations.get(key)} and ${route.file}`)
  declarations.set(key, route.file)
}
for (const menu of menus) {
  const policy = policies[menu.path]
  if (![...declarations.keys()].some((key) => key.endsWith(`:${menu.path}`)) && !policy.menuGroup)
    issues.push(`Menu has no declared route: ${menu.path}`)
  if (!menu.title || !Number.isInteger(menu.order) || menu.order < 0)
    issues.push(`Invalid navigation metadata: ${menu.path}`)
  if (menu.icon && !importedIcons.has(menu.icon)) issues.push(`Navigation icon is not registered: ${menu.icon}`)
  const position = `${menu.parent ?? 'root'}:${menu.order}`
  if (positions.has(position)) issues.push(`Duplicate sibling menu order: ${position}`)
  positions.add(position)
  const visited = new Set([menu.path])
  let parent = menu.parent
  while (parent) {
    if (visited.has(parent)) {
      issues.push(`Navigation cycle: ${menu.path}`)
      break
    }
    visited.add(parent)
    const ancestor = policies[parent]
    if (!ancestor?.menu) {
      issues.push(`Missing navigation parent: ${parent}`)
      break
    }
    parent = ancestor.menu.parent
  }
}
for (const [routePath, policy] of Object.entries(policies)) {
  if (!routePath.startsWith('/')) issues.push(`Policy must use an absolute path: ${routePath}`)
  if (
    policy.permission &&
    !/^(?:[a-z][a-z0-9-]*(?::(?:create|read|update|delete|export|import|approve|reject|email|phone|amount|\*))?|\*:\*)$/.test(
      policy.permission
    )
  )
    issues.push(`Invalid permission code: ${routePath}`)
  if (
    ![...declarations.keys()].some((key) => key.endsWith(`:${routePath}`) || key.endsWith(`:${routePath}/*`)) &&
    !policy.menuGroup
  )
    issues.push(`Policy has no route or explicit menu group: ${routePath}`)
}
for (const [routePath, policy] of Object.entries(enterprisePolicies)) {
  if (!policies[routePath]) issues.push(`Enterprise policy has no canonical entry: ${routePath}`)
  else if (!isDeepStrictEqual(policy, policies[routePath]))
    issues.push(`Enterprise policy differs from canonical entry: ${routePath}`)
  if (policy.menu?.parent && !enterprisePolicies[policy.menu.parent]?.menu)
    issues.push(`Enterprise navigation parent is missing: ${policy.menu.parent} (from ${routePath})`)
}
for (const routePath of Object.keys(policies).filter(
  (path) => path.startsWith('/administration') || path === '/account/security'
)) {
  if (!enterprisePolicies[routePath]) issues.push(`Enterprise policy is missing a management route: ${routePath}`)
}
for (const file of fs.readdirSync(path.join(root, 'config'))) {
  if (!/^route-policy\..+\.json$/.test(file) || file === 'route-policy.enterprise.json') continue
  const extra = JSON.parse(fs.readFileSync(path.join(root, 'config', file), 'utf8'))
  for (const [routePath, policy] of Object.entries(extra)) {
    if (policies[routePath]) {
      if (!isDeepStrictEqual(policy, policies[routePath]))
        issues.push(`${file} differs from canonical entry: ${routePath}`)
    } else if (
      ![...declarations.keys()].some((key) => key.endsWith(`:${routePath}`) || key.endsWith(`:${routePath}/*`)) &&
      !policy.menuGroup
    ) {
      issues.push(`${file} extra policy has no declared route: ${routePath}`)
    }
    if (policy.menu?.parent && !extra[policy.menu.parent]?.menu)
      issues.push(`${file} navigation parent is missing: ${policy.menu.parent} (from ${routePath})`)
  }
}
if (issues.length) {
  console.error('[route-contract]\n' + issues.join('\n'))
  process.exitCode = 1
} else
  console.log(
    `[route-contract] ${new Set([...declarations.keys()].map((key) => key.slice(key.indexOf(':') + 1))).size} routes and ${menus.length} menu entries respect canonical policies.`
  )
