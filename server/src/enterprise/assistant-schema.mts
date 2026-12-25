// SQLite v7 and PostgreSQL v4 use the same statements. Never edit a released migration.
export const ASSISTANT_SCHEMA_SQL = [
  `CREATE TABLE assistant_audit (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    principal_id TEXT NOT NULL,
    actor TEXT NOT NULL,
    question_summary TEXT NOT NULL,
    citations TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('accepted','completed','failed','cancelled')),
    error_code TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  'CREATE INDEX assistant_audit_tenant_date ON assistant_audit(tenant_id, created_at DESC, id)',
]
