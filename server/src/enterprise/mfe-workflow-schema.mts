// Shared DDL for the SQLite and PostgreSQL versioned migrations.
export const MFE_WORKFLOW_SCHEMA_SQL = [
  `CREATE TABLE mfe_requirements (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
    status TEXT NOT NULL CHECK(status IN ('draft','ready','in_test','passed','failed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(tenant_id,id)
  )`,
  'CREATE INDEX mfe_requirements_updated ON mfe_requirements(tenant_id,updated_at DESC,id)',
  `CREATE TABLE mfe_test_tasks (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    requirement_id TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','passed','failed')),
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(tenant_id,requirement_id) REFERENCES mfe_requirements(tenant_id,id)
  )`,
  'CREATE INDEX mfe_test_tasks_updated ON mfe_test_tasks(tenant_id,updated_at DESC,id)',
  'CREATE INDEX mfe_test_tasks_requirement ON mfe_test_tasks(tenant_id,requirement_id,id)',
] as const
