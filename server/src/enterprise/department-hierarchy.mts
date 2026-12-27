/** SQLite v14 and PostgreSQL v11 share these statements. Never edit a released migration. */
export const DEPARTMENT_HIERARCHY_SQLITE_SQL = `
ALTER TABLE departments ADD COLUMN parent_id TEXT;
CREATE INDEX departments_tenant_parent ON departments(tenant_id, parent_id, name, id);
`

export const DEPARTMENT_HIERARCHY_POSTGRES_SQL = [
  `ALTER TABLE departments ADD COLUMN IF NOT EXISTS parent_id text`,
  `CREATE INDEX IF NOT EXISTS departments_tenant_parent ON departments(tenant_id, parent_id, name, id)`,
] as const

export const MAX_DEPARTMENT_DEPTH = 8
