// SQLite v6 and PostgreSQL v3 use the same statements. Never edit a released migration.
export const CRM_SCHEMA_SQL = [
  `CREATE TABLE crm_customers (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    company TEXT NOT NULL,
    contact TEXT NOT NULL,
    email TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('lead','customer')),
    next_follow_up_on TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (tenant_id, id)
  )`,
  'CREATE INDEX crm_customers_updated ON crm_customers(tenant_id, updated_at DESC, id)',
  'CREATE INDEX crm_customers_owner ON crm_customers(tenant_id, owner_id, updated_at DESC, id)',
  `CREATE TABLE crm_follow_ups (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('call','email','meeting','note')),
    content TEXT NOT NULL,
    next_follow_up_on TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id)
  )`,
  'CREATE INDEX crm_follow_ups_created ON crm_follow_ups(tenant_id, created_at DESC, id)',
  'CREATE INDEX crm_follow_ups_customer ON crm_follow_ups(tenant_id, customer_id, created_at DESC, id)',
  `CREATE TABLE crm_opportunities (
    id TEXT PRIMARY KEY NOT NULL,
    tenant_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount_cents BIGINT NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000000),
    expected_close_on TEXT NOT NULL,
    stage TEXT NOT NULL CHECK (stage IN ('discovery','proposal','negotiation','won','lost')),
    lost_reason TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (tenant_id, customer_id) REFERENCES crm_customers(tenant_id, id),
    CHECK ((stage='lost' AND lost_reason IS NOT NULL) OR (stage<>'lost' AND lost_reason IS NULL))
  )`,
  'CREATE INDEX crm_opportunities_updated ON crm_opportunities(tenant_id, updated_at DESC, id)',
  'CREATE INDEX crm_opportunities_customer ON crm_opportunities(tenant_id, customer_id, updated_at DESC, id)',
  'CREATE INDEX crm_opportunities_stage ON crm_opportunities(tenant_id, stage, updated_at DESC, id)',
] as const
