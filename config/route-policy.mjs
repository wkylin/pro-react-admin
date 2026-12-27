import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function loadRoutePolicy(projectName, authentication) {
  const named = projectName ? path.join(workspaceRoot, `config/route-policy.${projectName}.json`) : ''
  if (named && fs.existsSync(named)) return JSON.parse(fs.readFileSync(named, 'utf8'))
  const file =
    authentication === 'enterprise'
      ? path.join(workspaceRoot, 'config/route-policy.enterprise.json')
      : path.join(workspaceRoot, 'config/route-policy.json')
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}
