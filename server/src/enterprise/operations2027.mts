/** SQLite v13 and PostgreSQL v10 share these statements. Never edit a released migration. */
export const OPERATIONS_2027_SQLITE_SQL = `
ALTER TABLE users ADD COLUMN department_id TEXT;
ALTER TABLE audit ADD COLUMN prev_hash TEXT;
ALTER TABLE audit ADD COLUMN entry_hash TEXT;
ALTER TABLE crm_customers ADD COLUMN phone TEXT NOT NULL DEFAULT '';
ALTER TABLE crm_customers ADD COLUMN merged_into_id TEXT;
ALTER TABLE access_request_attachments ADD COLUMN content TEXT;
CREATE TABLE departments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(tenant_id, name),
  UNIQUE(tenant_id, id)
);
CREATE INDEX departments_tenant ON departments(tenant_id, name, id);
CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','accepted','revoked','expired')),
  invited_by TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  UNIQUE(tenant_id, token_hash)
);
CREATE INDEX invitations_tenant_date ON invitations(tenant_id, created_at DESC, id);
CREATE UNIQUE INDEX invitations_pending_email ON invitations(tenant_id, email) WHERE status='pending';
CREATE TABLE login_rate_limits (
  client_key TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE TABLE audit_chain_heads (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  entry_hash TEXT NOT NULL,
  audit_id TEXT NOT NULL
);
CREATE TABLE audit_archives (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  audit_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  archived_at TEXT NOT NULL,
  UNIQUE(tenant_id, audit_id)
);
CREATE INDEX audit_archives_tenant ON audit_archives(tenant_id, archived_at DESC, id);
CREATE TABLE audit_webhooks (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  url TEXT NOT NULL,
  secret TEXT,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  updated_at TEXT NOT NULL
);
CREATE TABLE audit_webhook_outbox (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  audit_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','delivered','failed')),
  attempts INTEGER NOT NULL,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX audit_webhook_outbox_pending ON audit_webhook_outbox(status, created_at, id);
CREATE TABLE crm_contacts (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  title TEXT NOT NULL,
  primary_contact INTEGER NOT NULL CHECK(primary_contact IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id)
);
CREATE INDEX crm_contacts_customer ON crm_contacts(tenant_id, customer_id, primary_contact DESC, id);
CREATE TABLE crm_tasks (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  title TEXT NOT NULL,
  due_on TEXT,
  status TEXT NOT NULL CHECK(status IN ('open','done','cancelled')),
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id)
);
CREATE INDEX crm_tasks_customer ON crm_tasks(tenant_id, customer_id, status, id);
CREATE TABLE crm_relations (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  related_customer_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('partner','subsidiary','referral','other')),
  created_at TEXT NOT NULL,
  UNIQUE(tenant_id, customer_id, related_customer_id, kind),
  FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id),
  FOREIGN KEY (tenant_id, related_customer_id) REFERENCES crm_customers(tenant_id, id)
);
CREATE INDEX crm_relations_customer ON crm_relations(tenant_id, customer_id, id);
CREATE TABLE crm_transfer_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('export','import')),
  status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','consumed')),
  requester_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  reviewer_id TEXT,
  decision_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  consumed_at TEXT
);
CREATE INDEX crm_transfer_requests_tenant ON crm_transfer_requests(tenant_id, created_at DESC, id);
CREATE TABLE scim_credentials (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
INSERT INTO crm_contacts (id, tenant_id, customer_id, name, email, phone, title, primary_contact, created_at, updated_at)
SELECT id || ':primary', tenant_id, id, contact, email, phone, '', 1, created_at, updated_at FROM crm_customers;
`

export const OPERATIONS_2027_POSTGRES_SQL = [
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS department_id text`,
  `ALTER TABLE audit ADD COLUMN IF NOT EXISTS prev_hash text`,
  `ALTER TABLE audit ADD COLUMN IF NOT EXISTS entry_hash text`,
  `ALTER TABLE crm_customers ADD COLUMN IF NOT EXISTS phone text NOT NULL DEFAULT ''`,
  `ALTER TABLE crm_customers ADD COLUMN IF NOT EXISTS merged_into_id text`,
  `ALTER TABLE access_request_attachments ADD COLUMN IF NOT EXISTS content text`,
  `CREATE TABLE IF NOT EXISTS departments (
    id text PRIMARY KEY,
    tenant_id text NOT NULL REFERENCES tenants(id),
    name text NOT NULL,
    created_at text NOT NULL,
    UNIQUE (tenant_id, name),
    UNIQUE (tenant_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS departments_tenant ON departments(tenant_id, name, id)`,
  `CREATE TABLE IF NOT EXISTS invitations (
    id text PRIMARY KEY,
    tenant_id text NOT NULL REFERENCES tenants(id),
    email text NOT NULL,
    name text NOT NULL,
    role text NOT NULL,
    token_hash text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','accepted','revoked','expired')),
    invited_by text NOT NULL,
    expires_at text NOT NULL,
    created_at text NOT NULL,
    accepted_at text,
    UNIQUE (tenant_id, token_hash)
  )`,
  `CREATE INDEX IF NOT EXISTS invitations_tenant_date ON invitations(tenant_id, created_at DESC, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS invitations_pending_email ON invitations(tenant_id, email) WHERE status='pending'`,
  `CREATE TABLE IF NOT EXISTS audit_chain_heads (
    tenant_id text PRIMARY KEY REFERENCES tenants(id),
    entry_hash text NOT NULL,
    audit_id text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_archives (
    id text PRIMARY KEY,
    tenant_id text NOT NULL REFERENCES tenants(id),
    audit_id text NOT NULL,
    payload_json text NOT NULL,
    archived_at text NOT NULL,
    UNIQUE (tenant_id, audit_id)
  )`,
  `CREATE INDEX IF NOT EXISTS audit_archives_tenant ON audit_archives(tenant_id, archived_at DESC, id)`,
  `CREATE TABLE IF NOT EXISTS audit_webhooks (
    tenant_id text PRIMARY KEY REFERENCES tenants(id),
    url text NOT NULL,
    secret text,
    enabled integer NOT NULL CHECK (enabled IN (0,1)),
    updated_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_webhook_outbox (
    id text PRIMARY KEY,
    tenant_id text NOT NULL REFERENCES tenants(id),
    audit_id text NOT NULL,
    payload_json text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','delivered','failed')),
    attempts integer NOT NULL,
    last_error text,
    created_at text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS audit_webhook_outbox_pending ON audit_webhook_outbox(status, created_at, id)`,
  `CREATE TABLE IF NOT EXISTS crm_contacts (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    customer_id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL,
    title text NOT NULL,
    primary_contact integer NOT NULL CHECK (primary_contact IN (0,1)),
    created_at text NOT NULL,
    updated_at text NOT NULL,
    FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS crm_contacts_customer ON crm_contacts(tenant_id, customer_id, primary_contact DESC, id)`,
  `CREATE TABLE IF NOT EXISTS crm_tasks (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    customer_id text NOT NULL,
    title text NOT NULL,
    due_on text,
    status text NOT NULL CHECK (status IN ('open','done','cancelled')),
    owner_id text NOT NULL,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS crm_tasks_customer ON crm_tasks(tenant_id, customer_id, status, id)`,
  `CREATE TABLE IF NOT EXISTS crm_relations (
    id text PRIMARY KEY,
    tenant_id text NOT NULL,
    customer_id text NOT NULL,
    related_customer_id text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('partner','subsidiary','referral','other')),
    created_at text NOT NULL,
    UNIQUE (tenant_id, customer_id, related_customer_id, kind),
    FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id),
    FOREIGN KEY (tenant_id, related_customer_id) REFERENCES crm_customers(tenant_id, id)
  )`,
  `CREATE INDEX IF NOT EXISTS crm_relations_customer ON crm_relations(tenant_id, customer_id, id)`,
  `INSERT INTO crm_contacts (id, tenant_id, customer_id, name, email, phone, title, primary_contact, created_at, updated_at)
   SELECT id || ':primary', tenant_id, id, contact, email, COALESCE(phone, ''), '', 1, created_at, updated_at
   FROM crm_customers
   WHERE NOT EXISTS (
     SELECT 1 FROM crm_contacts c WHERE c.tenant_id=crm_customers.tenant_id AND c.customer_id=crm_customers.id AND c.primary_contact=1
   )`,
  `CREATE TABLE IF NOT EXISTS crm_transfer_requests (
    id text PRIMARY KEY,
    tenant_id text NOT NULL REFERENCES tenants(id),
    kind text NOT NULL CHECK (kind IN ('export','import')),
    status text NOT NULL CHECK (status IN ('pending','approved','rejected','consumed')),
    requester_id text NOT NULL,
    payload_json text NOT NULL,
    reason text NOT NULL,
    reviewer_id text,
    decision_reason text,
    created_at text NOT NULL,
    decided_at text,
    consumed_at text
  )`,
  `CREATE INDEX IF NOT EXISTS crm_transfer_requests_tenant ON crm_transfer_requests(tenant_id, created_at DESC, id)`,
  `CREATE TABLE IF NOT EXISTS scim_credentials (
    tenant_id text PRIMARY KEY REFERENCES tenants(id),
    token_hash text NOT NULL UNIQUE,
    created_at text NOT NULL
  )`,
] as const
