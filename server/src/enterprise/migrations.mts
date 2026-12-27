import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { CRM_SCHEMA_SQL } from './crm-schema.mts'
import { ASSISTANT_SCHEMA_SQL } from './assistant-schema.mts'
import { OPERATIONS_2027_SQLITE_SQL } from './operations2027.mts'
import { DEPARTMENT_HIERARCHY_SQLITE_SQL } from './department-hierarchy.mts'
import { MFE_WORKFLOW_SCHEMA_SQL } from './mfe-workflow-schema.mts'

interface Migration {
  version: number
  name: string
  sql: string
  checksum: string
}

const BASELINE_V1_SQL = `
CREATE TABLE tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','disabled')));
CREATE TABLE roles (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL,
  code TEXT NOT NULL, permissions TEXT NOT NULL, UNIQUE(tenant_id, code)
);
CREATE TABLE users (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL,
  email TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','disabled')),
  password_hash TEXT, UNIQUE(tenant_id, email), UNIQUE(tenant_id, id),
  FOREIGN KEY(tenant_id, role) REFERENCES roles(tenant_id, code) ON UPDATE CASCADE
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
  FOREIGN KEY(tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX sessions_user ON sessions(tenant_id, user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE audit (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), actor TEXT NOT NULL,
  action TEXT NOT NULL, resource TEXT NOT NULL, recordId TEXT NOT NULL, at TEXT NOT NULL
);
CREATE INDEX audit_tenant_date ON audit(tenant_id, at DESC, id);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'audit_append_only'); END;
`

const PRINCIPALS_AND_MEMBERSHIPS_V2_SQL = `
CREATE TABLE principals (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);
INSERT INTO principals (id, created_at)
SELECT id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM users;
ALTER TABLE users ADD COLUMN principal_id TEXT REFERENCES principals(id) ON DELETE RESTRICT;
UPDATE users SET principal_id=id;
CREATE TABLE tenant_memberships (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  principal_id TEXT NOT NULL REFERENCES principals(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (tenant_id, principal_id),
  UNIQUE (tenant_id, user_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE
);
INSERT INTO tenant_memberships (tenant_id, principal_id, user_id, joined_at)
SELECT tenant_id, principal_id, id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM users;
CREATE INDEX tenant_memberships_principal ON tenant_memberships(principal_id, tenant_id);
CREATE INDEX users_principal ON users(principal_id);
CREATE TRIGGER users_require_principal
BEFORE INSERT ON users
WHEN NEW.principal_id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'principal_required');
END;
CREATE TRIGGER users_require_principal_update
BEFORE UPDATE OF principal_id ON users
WHEN NEW.principal_id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'principal_required');
END;
CREATE TRIGGER users_create_membership
AFTER INSERT ON users
WHEN NEW.principal_id IS NOT NULL
BEGIN
  INSERT INTO tenant_memberships (tenant_id, principal_id, user_id, joined_at)
  VALUES (NEW.tenant_id, NEW.principal_id, NEW.id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;
CREATE TRIGGER users_update_membership
AFTER UPDATE OF principal_id ON users
WHEN NEW.principal_id IS NOT OLD.principal_id
BEGIN
  DELETE FROM sessions WHERE tenant_id=OLD.tenant_id AND user_id=OLD.id;
  UPDATE tenant_memberships
  SET principal_id=NEW.principal_id
  WHERE tenant_id=OLD.tenant_id AND user_id=OLD.id;
  DELETE FROM principals
  WHERE id=OLD.principal_id
    AND NOT EXISTS (SELECT 1 FROM users WHERE principal_id=OLD.principal_id);
END;
CREATE TRIGGER users_delete_orphan_principal
AFTER DELETE ON users
WHEN OLD.principal_id IS NOT NULL
BEGIN
  DELETE FROM principals
  WHERE id=OLD.principal_id
    AND NOT EXISTS (SELECT 1 FROM users WHERE principal_id=OLD.principal_id);
END;
`

const ACCESS_CONTROL_V3_SQL = `
CREATE TABLE role_scopes (
  tenant_id TEXT NOT NULL, role_code TEXT NOT NULL, scopes TEXT NOT NULL,
  PRIMARY KEY (tenant_id, role_code),
  FOREIGN KEY (tenant_id, role_code) REFERENCES roles(tenant_id, code) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE access_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('role', 'user')),
  target_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  affected_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'stale')),
  reviewer_id TEXT,
  decision_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX access_requests_tenant_date ON access_requests(tenant_id, created_at DESC, id);
`

const TOTP_V4_SQL = `
CREATE TABLE totp_credentials (
  principal_id TEXT PRIMARY KEY REFERENCES principals(id) ON DELETE CASCADE,
  secret_ciphertext TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  pending_expires_at INTEGER,
  last_used_step INTEGER,
  created_at TEXT NOT NULL,
  enabled_at TEXT,
  CHECK((enabled=0 AND pending_expires_at IS NOT NULL AND enabled_at IS NULL)
     OR (enabled=1 AND pending_expires_at IS NULL AND enabled_at IS NOT NULL))
);
CREATE TABLE totp_recovery_codes (
  principal_id TEXT NOT NULL REFERENCES principals(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (principal_id, code_hash)
);
CREATE TABLE totp_rate_limits (
  principal_id TEXT PRIMARY KEY REFERENCES principals(id) ON DELETE CASCADE,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
`

const PLATFORM_ADMINS_V5_SQL = `
CREATE TABLE platform_admins (
  principal_id TEXT PRIMARY KEY REFERENCES principals(id) ON DELETE CASCADE,
  granted_at TEXT NOT NULL
);
`

function checksum(version: number, name: string, sql: string) {
  return createHash('sha256').update(`${version}\0${name}\0${sql}`).digest('hex')
}

function defineMigration(version: number, name: string, sql: string): Migration {
  return { version, name, sql, checksum: checksum(version, name, sql) }
}

export const ENTERPRISE_MIGRATIONS = [
  defineMigration(1, 'single-tenant-baseline', BASELINE_V1_SQL),
  defineMigration(2, 'principals-and-tenant-memberships', PRINCIPALS_AND_MEMBERSHIPS_V2_SQL),
  defineMigration(3, 'role-scopes-and-access-requests', ACCESS_CONTROL_V3_SQL),
  defineMigration(4, 'totp-authenticators-and-recovery-codes', TOTP_V4_SQL),
  defineMigration(5, 'platform-admins', PLATFORM_ADMINS_V5_SQL),
  defineMigration(6, 'crm-customers-follow-ups-and-opportunities', CRM_SCHEMA_SQL.join(';\n') + ';'),
  defineMigration(7, 'assistant-audit', ASSISTANT_SCHEMA_SQL.join(';\n') + ';'),
  defineMigration(
    8,
    'password-reset-requests',
    `CREATE TABLE password_reset_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','stale')),
  reviewer_id TEXT,
  decision_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  FOREIGN KEY(tenant_id, user_id) REFERENCES users(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX password_reset_requests_tenant_date ON password_reset_requests(tenant_id, created_at DESC, id);
CREATE UNIQUE INDEX password_reset_requests_pending ON password_reset_requests(tenant_id, user_id) WHERE status='pending';
`
  ),
  defineMigration(
    9,
    'cookie-sessions-and-audit-context',
    `ALTER TABLE sessions ADD COLUMN id TEXT;
ALTER TABLE sessions ADD COLUMN csrf_hash TEXT;
ALTER TABLE sessions ADD COLUMN created_at INTEGER;
ALTER TABLE sessions ADD COLUMN last_seen_at INTEGER;
ALTER TABLE sessions ADD COLUMN ip_address TEXT;
ALTER TABLE sessions ADD COLUMN user_agent TEXT;
UPDATE sessions SET id=lower(hex(randomblob(16))) WHERE id IS NULL OR id='';
UPDATE sessions SET created_at=expires_at WHERE created_at IS NULL;
UPDATE sessions SET last_seen_at=expires_at WHERE last_seen_at IS NULL;
CREATE UNIQUE INDEX sessions_id ON sessions(id);
ALTER TABLE audit ADD COLUMN request_id TEXT;
ALTER TABLE audit ADD COLUMN principal_id TEXT;
ALTER TABLE audit ADD COLUMN ip_address TEXT;
ALTER TABLE audit ADD COLUMN user_agent TEXT;
ALTER TABLE audit ADD COLUMN outcome TEXT;
ALTER TABLE audit ADD COLUMN before_json TEXT;
ALTER TABLE audit ADD COLUMN after_json TEXT;
CREATE INDEX audit_tenant_request ON audit(tenant_id, request_id);
`
  ),
  defineMigration(
    10,
    'oidc-identity-bindings',
    `CREATE TABLE identity_bindings (
  principal_id TEXT NOT NULL REFERENCES principals(id) ON DELETE CASCADE,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (issuer, subject),
  UNIQUE (principal_id, issuer)
);
CREATE TABLE oidc_login_states (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('login','bind','totp')),
  principal_id TEXT,
  redirect_uri TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX oidc_login_states_expiry ON oidc_login_states(expires_at);
`
  ),
  defineMigration(
    11,
    'access-lifecycle-and-notifications',
    `CREATE TABLE access_requests_next (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('role', 'user')),
  target_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  affected_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'stale', 'cancelled', 'expired')),
  reviewer_id TEXT,
  decision_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  expires_at TEXT
);
INSERT INTO access_requests_next
  (id,tenant_id,kind,target_id,actor_id,actor_email,before_json,after_json,affected_json,reason,fingerprint,status,reviewer_id,decision_reason,created_at,decided_at,expires_at)
SELECT id,tenant_id,kind,target_id,actor_id,actor_email,before_json,after_json,affected_json,reason,fingerprint,status,reviewer_id,decision_reason,created_at,decided_at,NULL
FROM access_requests;
DROP TABLE access_requests;
ALTER TABLE access_requests_next RENAME TO access_requests;
CREATE INDEX access_requests_tenant_date ON access_requests(tenant_id, created_at DESC, id);
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  recipient_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  resource TEXT,
  resource_id TEXT,
  read INTEGER NOT NULL CHECK(read IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE INDEX notifications_recipient_date ON notifications(tenant_id, recipient_id, created_at DESC, id);
`
  ),
  defineMigration(
    12,
    'generic-approval-workflow',
    `CREATE TABLE access_requests_next (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('role', 'user', 'opportunity')),
  target_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  affected_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'stale', 'cancelled', 'expired')),
  reviewer_id TEXT,
  decision_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  expires_at TEXT,
  workflow_json TEXT NOT NULL
);
INSERT INTO access_requests_next
  (id,tenant_id,kind,target_id,actor_id,actor_email,before_json,after_json,affected_json,reason,fingerprint,status,reviewer_id,decision_reason,created_at,decided_at,expires_at,workflow_json)
SELECT id,tenant_id,kind,target_id,actor_id,actor_email,before_json,after_json,affected_json,reason,fingerprint,status,reviewer_id,decision_reason,created_at,decided_at,expires_at,
  '{"mode":"single","required":1,"step":0,"steps":1,"approverIds":[],"approvals":[],"delegatedTo":null}'
FROM access_requests;
DROP TABLE access_requests;
ALTER TABLE access_requests_next RENAME TO access_requests;
CREATE INDEX access_requests_tenant_date ON access_requests(tenant_id, created_at DESC, id);
CREATE TABLE access_request_comments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  request_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX access_request_comments_request ON access_request_comments(tenant_id, request_id, created_at, id);
CREATE TABLE access_request_attachments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  request_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX access_request_attachments_request ON access_request_attachments(tenant_id, request_id, created_at, id);
`
  ),
  defineMigration(13, 'operations-2027', OPERATIONS_2027_SQLITE_SQL),
  defineMigration(14, 'department-hierarchy', DEPARTMENT_HIERARCHY_SQLITE_SQL),
  defineMigration(15, 'mfe-workflow', MFE_WORKFLOW_SCHEMA_SQL.join(';\n') + ';'),
] as const

export const ENTERPRISE_SCHEMA_VERSION = ENTERPRISE_MIGRATIONS.at(-1)!.version

export interface EnterpriseMigrationStatus {
  userVersion: number
  latestVersion: number
  pendingVersions: number[]
  historyExists: boolean
  adoptLegacyBaseline: boolean
}

function scalar<T>(db: DatabaseSync, sql: string): T | undefined {
  return db.prepare(sql).get() as T | undefined
}

function tableNames(db: DatabaseSync) {
  return (
    db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as {
      name: string
    }[]
  ).map(({ name }) => name)
}

function hasColumns(db: DatabaseSync, table: string, required: string[]) {
  const columns = (db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map(({ name }) => name)
  return required.every((column) => columns.includes(column))
}

function normalizeSql(sql: string) {
  return sql
    .toLowerCase()
    .replace(/["`\[\]]/g, '')
    .replace(/\s+/g, '')
    .replace(/;/g, '')
}

function uniqueKeys(db: DatabaseSync, table: string) {
  const indexes = db.prepare(`PRAGMA index_list("${table}")`).all() as { name: string; unique: number }[]
  return indexes
    .filter(({ unique }) => unique === 1)
    .map(({ name }) => {
      const columns = db.prepare(`PRAGMA index_info("${name}")`).all() as { name: string | null }[]
      return columns.map(({ name: column }) => column).join(',')
    })
    .sort()
}

function foreignKeys(db: DatabaseSync, table: string) {
  const rows = db.prepare(`PRAGMA foreign_key_list("${table}")`).all() as {
    id: number
    seq: number
    table: string
    from: string
    to: string
    on_update: string
    on_delete: string
  }[]
  const groups = new Map<number, typeof rows>()
  for (const row of rows) groups.set(row.id, [...(groups.get(row.id) ?? []), row])
  return [...groups.values()]
    .map((group) => {
      const first = group[0]
      const columns = group.sort((left, right) => left.seq - right.seq)
      return `${first.table}(${columns.map(({ from }) => from).join(',')})->(${columns
        .map(({ to }) => to)
        .join(',')})/update:${first.on_update}/delete:${first.on_delete}`
    })
    .sort()
}

function validateLegacyV1Structure(db: DatabaseSync) {
  const expectedColumns: Record<string, { name: string; type: string; notnull: number; pk: number }[]> = {
    tenants: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'status', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    roles: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'code', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'permissions', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    users: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'email', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'role', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'status', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'password_hash', type: 'TEXT', notnull: 0, pk: 0 },
    ],
    sessions: [
      { name: 'hash', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'user_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'expires_at', type: 'INTEGER', notnull: 1, pk: 0 },
    ],
    audit: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'actor', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'action', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'resource', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'recordId', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'at', type: 'TEXT', notnull: 1, pk: 0 },
    ],
  }
  for (const [table, expected] of Object.entries(expectedColumns)) {
    const actual = db.prepare(`PRAGMA table_info("${table}")`).all() as {
      name: string
      type: string
      notnull: number
      pk: number
    }[]
    if (actual.length !== expected.length) {
      throw new Error(`Schema v1 table ${table} has unsupported columns; refusing to migrate an unknown schema`)
    }
    for (const [index, column] of expected.entries()) {
      const found = actual[index]
      if (
        !found ||
        found.name !== column.name ||
        found.type.toUpperCase() !== column.type ||
        found.notnull !== column.notnull ||
        found.pk !== column.pk
      ) {
        throw new Error(
          `Schema v1 table ${table}.${column.name} does not match the supported legacy enterprise database`
        )
      }
    }
  }

  const expectedUniqueKeys = {
    tenants: ['id'],
    roles: ['id', 'tenant_id,code'],
    users: ['id', 'tenant_id,email', 'tenant_id,id'],
    sessions: ['hash'],
    audit: ['id'],
  } satisfies Record<string, string[]>
  for (const [table, expected] of Object.entries(expectedUniqueKeys)) {
    if (JSON.stringify(uniqueKeys(db, table)) !== JSON.stringify([...expected].sort())) {
      throw new Error(
        `Schema v1 table ${table} has unsupported unique constraints; refusing to migrate an unknown schema`
      )
    }
  }

  const expectedForeignKeys = {
    tenants: [],
    roles: ['tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION'],
    users: [
      'roles(tenant_id,role)->(tenant_id,code)/update:CASCADE/delete:NO ACTION',
      'tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION',
    ],
    sessions: ['users(tenant_id,user_id)->(tenant_id,id)/update:NO ACTION/delete:CASCADE'],
    audit: ['tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION'],
  } satisfies Record<string, string[]>
  for (const [table, expected] of Object.entries(expectedForeignKeys)) {
    if (JSON.stringify(foreignKeys(db, table)) !== JSON.stringify([...expected].sort())) {
      throw new Error(`Schema v1 table ${table} has unsupported foreign keys; refusing to migrate an unknown schema`)
    }
  }

  const expectedIndexes = {
    sessions: { sessions_user: ['tenant_id', 'user_id'], sessions_expiry: ['expires_at'] },
    audit: { audit_tenant_date: ['tenant_id', 'at', 'id'] },
  }
  for (const [table, indexes] of Object.entries(expectedIndexes)) {
    for (const [name, expected] of Object.entries(indexes)) {
      const rows = db.prepare(`PRAGMA index_info("${name}")`).all() as { name: string | null }[]
      if (JSON.stringify(rows.map(({ name: column }) => column)) !== JSON.stringify(expected)) {
        throw new Error(`Schema v1 is missing required index ${name}; refusing to migrate an unknown schema`)
      }
    }
    const actualNames = new Set(
      (db.prepare(`PRAGMA index_list("${table}")`).all() as { name: string }[]).map(({ name }) => name)
    )
    for (const name of Object.keys(indexes)) {
      if (!actualNames.has(name)) {
        throw new Error(`Schema v1 is missing required index ${name}; refusing to migrate an unknown schema`)
      }
    }
  }

  for (const table of ['tenants', 'users']) {
    const row = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(table) as
      { sql: string } | undefined
    if (!row || !normalizeSql(row.sql).includes("check(statusin('active','disabled'))")) {
      throw new Error(`Schema v1 table ${table} is missing its supported status constraint`)
    }
  }

  const triggerSql = new Map(
    (
      db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger'").all() as { name: string; sql: string }[]
    ).map(({ name, sql }) => [name, normalizeSql(sql)])
  )
  for (const [name, operation] of [
    ['audit_no_update', 'update'],
    ['audit_no_delete', 'delete'],
  ] as const) {
    const expected = `createtrigger${name}before${operation}onauditbeginselectraise(abort,'audit_append_only')end`
    if (triggerSql.get(name) !== expected) {
      throw new Error(`Schema v1 is missing a valid ${name} append-only audit trigger`)
    }
  }
}

function assertTableColumns(
  db: DatabaseSync,
  table: string,
  expected: { name: string; type: string; notnull: number; pk: number }[]
) {
  const actual = db.prepare(`PRAGMA table_info("${table}")`).all() as {
    name: string
    type: string
    notnull: number
    pk: number
  }[]
  if (
    actual.length !== expected.length ||
    expected.some((column, index) => {
      const found = actual[index]
      return (
        !found ||
        found.name !== column.name ||
        found.type.toUpperCase() !== column.type ||
        found.notnull !== column.notnull ||
        found.pk !== column.pk
      )
    })
  ) {
    throw new Error(`Enterprise schema table ${table} has unsupported columns`)
  }
}

type StructureOptions = {
  sessionAuditContext?: boolean
  accessLifecycle?: boolean
  workflow?: boolean
  operations2027?: boolean
}

const SESSION_COLUMNS_V2 = [
  { name: 'hash', type: 'TEXT', notnull: 0, pk: 1 },
  { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'user_id', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'expires_at', type: 'INTEGER', notnull: 1, pk: 0 },
]
const SESSION_COLUMNS_V9 = [
  ...SESSION_COLUMNS_V2,
  { name: 'id', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'csrf_hash', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'created_at', type: 'INTEGER', notnull: 0, pk: 0 },
  { name: 'last_seen_at', type: 'INTEGER', notnull: 0, pk: 0 },
  { name: 'ip_address', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'user_agent', type: 'TEXT', notnull: 0, pk: 0 },
]
const AUDIT_COLUMNS_V2 = [
  { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
  { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'actor', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'action', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'resource', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'recordId', type: 'TEXT', notnull: 1, pk: 0 },
  { name: 'at', type: 'TEXT', notnull: 1, pk: 0 },
]
const AUDIT_COLUMNS_V9 = [
  ...AUDIT_COLUMNS_V2,
  { name: 'request_id', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'principal_id', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'ip_address', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'user_agent', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'outcome', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'before_json', type: 'TEXT', notnull: 0, pk: 0 },
  { name: 'after_json', type: 'TEXT', notnull: 0, pk: 0 },
]

function validateVersion2Structure(db: DatabaseSync, options: StructureOptions = {}) {
  const sessionAuditContext = options.sessionAuditContext === true
  const columns: Record<string, { name: string; type: string; notnull: number; pk: number }[]> = {
    tenants: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'status', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    roles: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'code', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'permissions', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    users: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'email', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'role', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'status', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'password_hash', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'principal_id', type: 'TEXT', notnull: 0, pk: 0 },
      ...(options.operations2027 ? [{ name: 'department_id', type: 'TEXT', notnull: 0, pk: 0 }] : []),
    ],
    sessions: sessionAuditContext ? SESSION_COLUMNS_V9 : SESSION_COLUMNS_V2,
    audit: [
      ...(sessionAuditContext ? AUDIT_COLUMNS_V9 : AUDIT_COLUMNS_V2),
      ...(options.operations2027
        ? [
            { name: 'prev_hash', type: 'TEXT', notnull: 0, pk: 0 },
            { name: 'entry_hash', type: 'TEXT', notnull: 0, pk: 0 },
          ]
        : []),
    ],
    principals: [
      { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
      { name: 'created_at', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    tenant_memberships: [
      { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 1 },
      { name: 'principal_id', type: 'TEXT', notnull: 1, pk: 2 },
      { name: 'user_id', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'joined_at', type: 'TEXT', notnull: 1, pk: 0 },
    ],
    schema_migrations: [
      { name: 'version', type: 'INTEGER', notnull: 0, pk: 1 },
      { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'checksum', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'applied_at', type: 'TEXT', notnull: 1, pk: 0 },
    ],
  }
  for (const [table, expected] of Object.entries(columns)) assertTableColumns(db, table, expected)

  const expectedUniqueKeys = {
    tenants: ['id'],
    roles: ['id', 'tenant_id,code'],
    users: ['id', 'tenant_id,email', 'tenant_id,id'],
    sessions: sessionAuditContext ? ['hash', 'id'] : ['hash'],
    audit: ['id'],
    principals: ['id'],
    tenant_memberships: ['tenant_id,principal_id', 'tenant_id,user_id'],
    // INTEGER PRIMARY KEY aliases SQLite's rowid and has no index_list entry.
    schema_migrations: [],
  } satisfies Record<string, string[]>
  for (const [table, expected] of Object.entries(expectedUniqueKeys)) {
    if (JSON.stringify(uniqueKeys(db, table)) !== JSON.stringify([...expected].sort())) {
      throw new Error(`Enterprise schema table ${table} has unsupported unique constraints`)
    }
  }

  const expectedForeignKeys = {
    tenants: [],
    roles: ['tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION'],
    users: [
      'principals(principal_id)->(id)/update:NO ACTION/delete:RESTRICT',
      'roles(tenant_id,role)->(tenant_id,code)/update:CASCADE/delete:NO ACTION',
      'tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION',
    ],
    sessions: ['users(tenant_id,user_id)->(tenant_id,id)/update:NO ACTION/delete:CASCADE'],
    audit: ['tenants(tenant_id)->(id)/update:NO ACTION/delete:NO ACTION'],
    principals: [],
    tenant_memberships: [
      'principals(principal_id)->(id)/update:NO ACTION/delete:CASCADE',
      'tenants(tenant_id)->(id)/update:NO ACTION/delete:CASCADE',
      'users(tenant_id,user_id)->(tenant_id,id)/update:NO ACTION/delete:CASCADE',
    ],
    schema_migrations: [],
  } satisfies Record<string, string[]>
  for (const [table, expected] of Object.entries(expectedForeignKeys)) {
    if (JSON.stringify(foreignKeys(db, table)) !== JSON.stringify([...expected].sort())) {
      throw new Error(`Enterprise schema table ${table} has unsupported foreign keys`)
    }
  }

  const expectedIndexes = {
    sessions: {
      sessions_user: ['tenant_id', 'user_id'],
      sessions_expiry: ['expires_at'],
      ...(sessionAuditContext ? { sessions_id: ['id'] } : {}),
    },
    audit: {
      audit_tenant_date: ['tenant_id', 'at', 'id'],
      ...(sessionAuditContext ? { audit_tenant_request: ['tenant_id', 'request_id'] } : {}),
    },
    users: { users_principal: ['principal_id'] },
    tenant_memberships: { tenant_memberships_principal: ['principal_id', 'tenant_id'] },
  }
  for (const [table, indexes] of Object.entries(expectedIndexes)) {
    const actualNames = new Set(
      (db.prepare(`PRAGMA index_list("${table}")`).all() as { name: string }[]).map(({ name }) => name)
    )
    for (const [name, expected] of Object.entries(indexes)) {
      if (!actualNames.has(name)) throw new Error(`Enterprise schema is missing required index ${name}`)
      const rows = db.prepare(`PRAGMA index_info("${name}")`).all() as { name: string | null }[]
      if (JSON.stringify(rows.map(({ name: column }) => column)) !== JSON.stringify(expected)) {
        throw new Error(`Enterprise schema index ${name} has unsupported columns`)
      }
    }
  }

  for (const table of ['tenants', 'users']) {
    const row = db.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name=?").get(table) as
      { sql: string } | undefined
    if (!row || !normalizeSql(row.sql).includes("check(statusin('active','disabled'))")) {
      throw new Error(`Enterprise schema table ${table} is missing its supported status constraint`)
    }
  }

  const expectedTriggers = {
    audit_no_update: "createtriggeraudit_no_updatebeforeupdateonauditbeginselectraise(abort,'audit_append_only')end",
    audit_no_delete: "createtriggeraudit_no_deletebeforedeleteonauditbeginselectraise(abort,'audit_append_only')end",
    users_require_principal:
      "createtriggerusers_require_principalbeforeinsertonuserswhennew.principal_idisnullbeginselectraise(abort,'principal_required')end",
    users_require_principal_update:
      "createtriggerusers_require_principal_updatebeforeupdateofprincipal_idonuserswhennew.principal_idisnullbeginselectraise(abort,'principal_required')end",
    users_create_membership:
      "createtriggerusers_create_membershipafterinsertonuserswhennew.principal_idisnotnullbegininsertintotenant_memberships(tenant_id,principal_id,user_id,joined_at)values(new.tenant_id,new.principal_id,new.id,strftime('%y-%m-%dt%h:%m:%fz','now'))end",
    users_update_membership:
      'createtriggerusers_update_membershipafterupdateofprincipal_idonuserswhennew.principal_idisnotold.principal_idbegindeletefromsessionswheretenant_id=old.tenant_idanduser_id=old.idupdatetenant_membershipssetprincipal_id=new.principal_idwheretenant_id=old.tenant_idanduser_id=old.iddeletefromprincipalswhereid=old.principal_idandnotexists(select1fromuserswhereprincipal_id=old.principal_id)end',
    users_delete_orphan_principal:
      'createtriggerusers_delete_orphan_principalafterdeleteonuserswhenold.principal_idisnotnullbegindeletefromprincipalswhereid=old.principal_idandnotexists(select1fromuserswhereprincipal_id=old.principal_id)end',
  } satisfies Record<string, string>
  const actualTriggers = new Map(
    (
      db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger'").all() as {
        name: string
        sql: string
      }[]
    ).map(({ name, sql }) => [name, normalizeSql(sql)])
  )
  for (const [name, expected] of Object.entries(expectedTriggers)) {
    if (actualTriggers.get(name) !== expected) {
      throw new Error(`Enterprise schema trigger ${name} has an unsupported definition`)
    }
  }
}

function validateVersion3Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion2Structure(db, options)
  assertTableColumns(db, 'role_scopes', [
    { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 1 },
    { name: 'role_code', type: 'TEXT', notnull: 1, pk: 2 },
    { name: 'scopes', type: 'TEXT', notnull: 1, pk: 0 },
  ])
  assertTableColumns(db, 'access_requests', [
    { name: 'id', type: 'TEXT', notnull: 0, pk: 1 },
    { name: 'tenant_id', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'kind', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'target_id', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'actor_id', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'actor_email', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'before_json', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'after_json', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'affected_json', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'reason', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'fingerprint', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'status', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'reviewer_id', type: 'TEXT', notnull: 0, pk: 0 },
    { name: 'decision_reason', type: 'TEXT', notnull: 0, pk: 0 },
    { name: 'created_at', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'decided_at', type: 'TEXT', notnull: 0, pk: 0 },
    ...(options.accessLifecycle ? [{ name: 'expires_at', type: 'TEXT', notnull: 0, pk: 0 }] : []),
    ...(options.workflow ? [{ name: 'workflow_json', type: 'TEXT', notnull: 1, pk: 0 }] : []),
  ])
  if (JSON.stringify(uniqueKeys(db, 'role_scopes')) !== JSON.stringify(['tenant_id,role_code'])) {
    throw new Error('Enterprise role_scopes primary key is unsupported')
  }
  if (
    JSON.stringify(foreignKeys(db, 'role_scopes')) !==
    JSON.stringify(['roles(tenant_id,role_code)->(tenant_id,code)/update:CASCADE/delete:CASCADE'])
  ) {
    throw new Error('Enterprise role_scopes foreign key is unsupported')
  }
  const index = db.prepare('PRAGMA index_info("access_requests_tenant_date")').all() as { name: string | null }[]
  if (JSON.stringify(index.map(({ name }) => name)) !== JSON.stringify(['tenant_id', 'created_at', 'id'])) {
    throw new Error('Enterprise access_requests index is unsupported')
  }
}

function validateVersion4Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion3Structure(db, options)
  assertTableColumns(db, 'totp_credentials', [
    { name: 'principal_id', type: 'TEXT', notnull: 0, pk: 1 },
    { name: 'secret_ciphertext', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'enabled', type: 'INTEGER', notnull: 1, pk: 0 },
    { name: 'pending_expires_at', type: 'INTEGER', notnull: 0, pk: 0 },
    { name: 'last_used_step', type: 'INTEGER', notnull: 0, pk: 0 },
    { name: 'created_at', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'enabled_at', type: 'TEXT', notnull: 0, pk: 0 },
  ])
  assertTableColumns(db, 'totp_recovery_codes', [
    { name: 'principal_id', type: 'TEXT', notnull: 1, pk: 1 },
    { name: 'code_hash', type: 'TEXT', notnull: 1, pk: 2 },
    { name: 'created_at', type: 'TEXT', notnull: 1, pk: 0 },
  ])
  assertTableColumns(db, 'totp_rate_limits', [
    { name: 'principal_id', type: 'TEXT', notnull: 0, pk: 1 },
    { name: 'window_started_at', type: 'INTEGER', notnull: 1, pk: 0 },
    { name: 'attempts', type: 'INTEGER', notnull: 1, pk: 0 },
  ])
  if (JSON.stringify(uniqueKeys(db, 'totp_credentials')) !== JSON.stringify(['principal_id']))
    throw new Error('Enterprise TOTP credential key is unsupported')
  if (JSON.stringify(uniqueKeys(db, 'totp_recovery_codes')) !== JSON.stringify(['principal_id,code_hash']))
    throw new Error('Enterprise TOTP recovery key is unsupported')
  if (JSON.stringify(uniqueKeys(db, 'totp_rate_limits')) !== JSON.stringify(['principal_id']))
    throw new Error('Enterprise TOTP rate-limit key is unsupported')
  if (
    JSON.stringify(foreignKeys(db, 'totp_credentials')) !==
    JSON.stringify(['principals(principal_id)->(id)/update:NO ACTION/delete:CASCADE'])
  )
    throw new Error('Enterprise TOTP credential foreign key is unsupported')
  if (
    JSON.stringify(foreignKeys(db, 'totp_recovery_codes')) !==
    JSON.stringify(['principals(principal_id)->(id)/update:NO ACTION/delete:CASCADE'])
  )
    throw new Error('Enterprise TOTP recovery foreign key is unsupported')
  if (
    JSON.stringify(foreignKeys(db, 'totp_rate_limits')) !==
    JSON.stringify(['principals(principal_id)->(id)/update:NO ACTION/delete:CASCADE'])
  )
    throw new Error('Enterprise TOTP rate-limit foreign key is unsupported')
  const credentialSchema = db
    .prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='totp_credentials'")
    .get() as { sql: string } | undefined
  const normalizedCredentialSchema = normalizeSql(credentialSchema?.sql ?? '')
  if (
    !normalizedCredentialSchema.includes('check(enabledin(0,1))') ||
    !normalizedCredentialSchema.includes(
      'check((enabled=0andpending_expires_atisnotnullandenabled_atisnull)or(enabled=1andpending_expires_atisnullandenabled_atisnotnull))'
    )
  )
    throw new Error('Enterprise TOTP credential state constraint is unsupported')
}

function validateVersion5Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion4Structure(db, options)
  assertTableColumns(db, 'platform_admins', [
    { name: 'principal_id', type: 'TEXT', notnull: 0, pk: 1 },
    { name: 'granted_at', type: 'TEXT', notnull: 1, pk: 0 },
  ])
  if (JSON.stringify(uniqueKeys(db, 'platform_admins')) !== JSON.stringify(['principal_id']))
    throw new Error('Enterprise platform administrator key is unsupported')
  if (
    JSON.stringify(foreignKeys(db, 'platform_admins')) !==
    JSON.stringify(['principals(principal_id)->(id)/update:NO ACTION/delete:CASCADE'])
  )
    throw new Error('Enterprise platform administrator foreign key is unsupported')
}

function validateVersion6Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion5Structure(db, options)
  // Compare the stored definitions to the immutable DDL, including composite foreign keys,
  // check constraints and index ordering that table_info alone cannot verify.
  const lookup = db.prepare("SELECT sql FROM sqlite_schema WHERE type IN ('table', 'index') AND name=?")
  for (const statement of CRM_SCHEMA_SQL) {
    const name = /^CREATE (?:TABLE|INDEX) (\w+)/.exec(statement)?.[1]
    if (!name) throw new Error('Unsupported CRM migration statement')
    const stored = lookup.get(name)
    if (options.operations2027 && name === 'crm_customers') {
      if (
        typeof stored?.sql !== 'string' ||
        !hasColumns(db, 'crm_customers', [
          'id',
          'tenant_id',
          'company',
          'contact',
          'email',
          'owner_id',
          'status',
          'next_follow_up_on',
          'created_at',
          'updated_at',
          'phone',
          'merged_into_id',
        ])
      )
        throw new Error(`Enterprise schema object ${name} is missing or has an unsupported definition`)
      continue
    }
    if (typeof stored?.sql !== 'string' || normalizeSql(stored.sql) !== normalizeSql(statement))
      throw new Error(`Enterprise schema object ${name} is missing or has an unsupported definition`)
  }
}

function validateVersion7Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion6Structure(db, options)
  const lookup = db.prepare("SELECT sql FROM sqlite_schema WHERE type IN ('table', 'index') AND name=?")
  for (const statement of ASSISTANT_SCHEMA_SQL) {
    const name = /^CREATE (?:TABLE|INDEX) (\w+)/.exec(statement)?.[1]
    if (!name) throw new Error('Unsupported assistant migration statement')
    const stored = lookup.get(name)
    if (typeof stored?.sql !== 'string' || normalizeSql(stored.sql) !== normalizeSql(statement))
      throw new Error(`Enterprise schema object ${name} is missing or has an unsupported definition`)
  }
}

function validateVersion8Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion7Structure(db, options)
  const lookup = db.prepare("SELECT sql FROM sqlite_schema WHERE type IN ('table', 'index') AND name=?")
  const migration = ENTERPRISE_MIGRATIONS[7]
  for (const statement of migration.sql.split(';')) {
    const trimmed = statement.trim()
    if (!trimmed) continue
    const name = /^CREATE (?:UNIQUE )?(?:TABLE|INDEX) (\w+)/.exec(trimmed)?.[1]
    if (!name) throw new Error('Unsupported password reset migration statement')
    const stored = lookup.get(name)
    if (typeof stored?.sql !== 'string' || normalizeSql(stored.sql) !== normalizeSql(trimmed))
      throw new Error(`Enterprise schema object ${name} is missing or has an unsupported definition`)
  }
}

function validateVersion9Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion8Structure(db, { ...options, sessionAuditContext: true })
  if (
    !hasColumns(db, 'sessions', ['id', 'csrf_hash', 'created_at', 'last_seen_at', 'ip_address', 'user_agent']) ||
    !hasColumns(db, 'audit', [
      'request_id',
      'principal_id',
      'ip_address',
      'user_agent',
      'outcome',
      'before_json',
      'after_json',
    ])
  )
    throw new Error('Enterprise schema v9 is missing session or audit context columns')
  const indexes = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='index'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (!indexes.has('sessions_id') || !indexes.has('audit_tenant_request'))
    throw new Error('Enterprise schema v9 is missing session or audit indexes')
}

function validateVersion10Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion9Structure(db, options)
  const lookup = db.prepare("SELECT sql FROM sqlite_schema WHERE type IN ('table', 'index') AND name=?")
  const migration = ENTERPRISE_MIGRATIONS[9]
  for (const statement of migration.sql.split(';')) {
    const trimmed = statement.trim()
    if (!trimmed) continue
    const name = /^CREATE (?:UNIQUE )?(?:TABLE|INDEX) (\w+)/.exec(trimmed)?.[1]
    if (!name) throw new Error('Unsupported OIDC migration statement')
    const stored = lookup.get(name)
    if (typeof stored?.sql !== 'string' || normalizeSql(stored.sql) !== normalizeSql(trimmed))
      throw new Error(`Enterprise schema object ${name} is missing or has an unsupported definition`)
  }
}

function validateVersion11Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion10Structure(db, { ...options, accessLifecycle: true })
  if (
    !hasColumns(db, 'notifications', [
      'id',
      'tenant_id',
      'recipient_id',
      'kind',
      'title',
      'body',
      'resource',
      'resource_id',
      'read',
      'created_at',
    ])
  )
    throw new Error('Enterprise schema v11 is missing notifications columns')
  const indexes = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='index'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (!indexes.has('notifications_recipient_date') || !indexes.has('access_requests_tenant_date'))
    throw new Error('Enterprise schema v11 is missing access or notification indexes')
}

function validateVersion12Structure(db: DatabaseSync, options: StructureOptions = {}) {
  validateVersion11Structure(db, { ...options, workflow: true })
  if (
    !hasColumns(db, 'access_request_comments', [
      'id',
      'tenant_id',
      'request_id',
      'actor_id',
      'actor_email',
      'body',
      'created_at',
    ])
  )
    throw new Error('Enterprise schema v12 is missing access request comments')
  if (
    !hasColumns(db, 'access_request_attachments', [
      'id',
      'tenant_id',
      'request_id',
      'actor_id',
      'name',
      'content_type',
      'size_bytes',
      'created_at',
    ])
  )
    throw new Error('Enterprise schema v12 is missing access request attachments')
  const indexes = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='index'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (!indexes.has('access_request_comments_request') || !indexes.has('access_request_attachments_request'))
    throw new Error('Enterprise schema v12 is missing workflow indexes')
}

function validateVersion13Structure(db: DatabaseSync) {
  validateVersion12Structure(db, { operations2027: true })
  if (
    !hasColumns(db, 'users', ['department_id']) ||
    !hasColumns(db, 'audit', ['prev_hash', 'entry_hash']) ||
    !hasColumns(db, 'crm_customers', ['phone', 'merged_into_id']) ||
    !hasColumns(db, 'access_request_attachments', ['content'])
  )
    throw new Error('Enterprise schema v13 is missing operations columns')
  const required = [
    'departments',
    'invitations',
    'login_rate_limits',
    'audit_chain_heads',
    'audit_archives',
    'audit_webhooks',
    'audit_webhook_outbox',
    'crm_contacts',
    'crm_tasks',
    'crm_relations',
    'crm_transfer_requests',
    'scim_credentials',
  ]
  const names = new Set(tableNames(db))
  if (required.some((name) => !names.has(name))) throw new Error('Enterprise schema v13 is missing operations tables')
  if (
    !hasColumns(db, 'departments', ['id', 'tenant_id', 'name', 'created_at']) ||
    !hasColumns(db, 'invitations', [
      'id',
      'tenant_id',
      'email',
      'name',
      'role',
      'token_hash',
      'status',
      'invited_by',
      'expires_at',
      'created_at',
      'accepted_at',
    ]) ||
    !hasColumns(db, 'crm_contacts', [
      'id',
      'tenant_id',
      'customer_id',
      'name',
      'email',
      'phone',
      'title',
      'primary_contact',
      'created_at',
      'updated_at',
    ]) ||
    !hasColumns(db, 'crm_tasks', [
      'id',
      'tenant_id',
      'customer_id',
      'title',
      'due_on',
      'status',
      'owner_id',
      'created_at',
      'updated_at',
    ]) ||
    !hasColumns(db, 'crm_relations', ['id', 'tenant_id', 'customer_id', 'related_customer_id', 'kind', 'created_at']) ||
    !hasColumns(db, 'crm_transfer_requests', [
      'id',
      'tenant_id',
      'kind',
      'status',
      'requester_id',
      'payload_json',
      'reason',
      'reviewer_id',
      'decision_reason',
      'created_at',
      'decided_at',
      'consumed_at',
    ]) ||
    !hasColumns(db, 'scim_credentials', ['tenant_id', 'token_hash', 'created_at'])
  )
    throw new Error('Enterprise schema v13 is missing operations table columns')
}

function validateVersion14Structure(db: DatabaseSync) {
  validateVersion13Structure(db)
  if (!hasColumns(db, 'departments', ['parent_id']))
    throw new Error('Enterprise schema v14 is missing department hierarchy columns')
  const indexes = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='index'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (!indexes.has('departments_tenant_parent'))
    throw new Error('Enterprise schema v14 is missing department hierarchy indexes')
}

function validateVersion15Structure(db: DatabaseSync) {
  validateVersion14Structure(db)
  if (
    !hasColumns(db, 'mfe_requirements', [
      'id',
      'tenant_id',
      'title',
      'description',
      'priority',
      'status',
      'created_at',
      'updated_at',
    ]) ||
    !hasColumns(db, 'mfe_test_tasks', [
      'id',
      'tenant_id',
      'requirement_id',
      'title',
      'status',
      'notes',
      'created_at',
      'updated_at',
    ])
  )
    throw new Error('Enterprise schema v15 is missing micro-frontend workflow tables')
  const indexes = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='index'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (
    ['mfe_requirements_updated', 'mfe_test_tasks_updated', 'mfe_test_tasks_requirement'].some(
      (name) => !indexes.has(name)
    )
  )
    throw new Error('Enterprise schema v15 is missing micro-frontend workflow indexes')
}

function validateLegacyV1(db: DatabaseSync) {
  const requiredTables = ['tenants', 'roles', 'users', 'sessions', 'audit']
  const names = new Set(tableNames(db))
  const expectedColumns: Record<string, string[]> = {
    tenants: ['id', 'name', 'status'],
    roles: ['id', 'tenant_id', 'name', 'code', 'permissions'],
    users: ['id', 'tenant_id', 'name', 'email', 'role', 'status', 'password_hash'],
    sessions: ['hash', 'tenant_id', 'user_id', 'expires_at'],
    audit: ['id', 'tenant_id', 'actor', 'action', 'resource', 'recordId', 'at'],
  }

  if (requiredTables.some((name) => !names.has(name))) {
    throw new Error('Schema v1 is not the supported legacy enterprise database; refusing to migrate an unknown schema')
  }
  for (const [table, columns] of Object.entries(expectedColumns)) {
    if (!hasColumns(db, table, columns)) {
      throw new Error(`Schema v1 table ${table} does not match the supported legacy enterprise database`)
    }
  }

  validateLegacyV1Structure(db)

  const triggers = new Set(
    (db.prepare("SELECT name FROM sqlite_schema WHERE type='trigger'").all() as { name: string }[]).map(
      ({ name }) => name
    )
  )
  if (!triggers.has('audit_no_update') || !triggers.has('audit_no_delete')) {
    throw new Error('Schema v1 is missing append-only audit triggers; refusing to migrate an unknown schema')
  }
  if ((db.prepare('PRAGMA foreign_key_check').all() as unknown[]).length) {
    throw new Error('Schema v1 has foreign-key violations; repair or restore the database before migration')
  }
}

export function getEnterpriseMigrationStatus(db: DatabaseSync): EnterpriseMigrationStatus {
  const userVersion = Number(scalar<{ user_version: number }>(db, 'PRAGMA user_version')?.user_version ?? 0)
  const names = new Set(tableNames(db))
  const historyExists = names.has('schema_migrations')

  if (userVersion > ENTERPRISE_SCHEMA_VERSION) {
    throw new Error(`Enterprise database schema ${userVersion} is newer than this application supports`)
  }

  if (!historyExists) {
    if (userVersion === 0 && names.size === 0) {
      return {
        userVersion,
        latestVersion: ENTERPRISE_SCHEMA_VERSION,
        pendingVersions: ENTERPRISE_MIGRATIONS.map(({ version }) => version),
        historyExists: false,
        adoptLegacyBaseline: false,
      }
    }
    if (userVersion === 1) {
      validateLegacyV1(db)
      return {
        userVersion,
        latestVersion: ENTERPRISE_SCHEMA_VERSION,
        pendingVersions: ENTERPRISE_MIGRATIONS.filter(({ version }) => version > userVersion).map(
          ({ version }) => version
        ),
        historyExists: false,
        adoptLegacyBaseline: true,
      }
    }
    throw new Error(
      'Enterprise database has an unversioned or unsupported schema; preserve a copy and inspect it before migration'
    )
  }

  if (!hasColumns(db, 'schema_migrations', ['version', 'name', 'checksum', 'applied_at'])) {
    throw new Error('Enterprise database migration history is malformed')
  }
  assertTableColumns(db, 'schema_migrations', [
    { name: 'version', type: 'INTEGER', notnull: 0, pk: 1 },
    { name: 'name', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'checksum', type: 'TEXT', notnull: 1, pk: 0 },
    { name: 'applied_at', type: 'TEXT', notnull: 1, pk: 0 },
  ])
  // INTEGER PRIMARY KEY is checked through table_info above, not index_list.
  if (uniqueKeys(db, 'schema_migrations').length !== 0) {
    throw new Error('Enterprise database migration history has unsupported unique constraints')
  }
  if (userVersion === 0) throw new Error('Enterprise database migration history has no initialized schema version')

  const rows = db.prepare('SELECT version,name,checksum FROM schema_migrations ORDER BY version').all() as {
    version: number
    name: string
    checksum: string
  }[]
  if (rows.length !== userVersion || rows.some(({ version }, index) => version !== index + 1)) {
    throw new Error('Enterprise database user_version does not match its migration history')
  }
  for (const row of rows) {
    const migration = ENTERPRISE_MIGRATIONS[row.version - 1]
    if (!migration || migration.name !== row.name || migration.checksum !== row.checksum) {
      throw new Error(`Enterprise database migration ${row.version} has an unknown name or checksum`)
    }
  }

  if (userVersion === 1) validateLegacyV1(db)
  else if (userVersion === 2) validateVersion2Structure(db)
  else if (userVersion === 3) validateVersion3Structure(db)
  else if (userVersion === 4) validateVersion4Structure(db)
  else if (userVersion === 5) validateVersion5Structure(db)
  else if (userVersion === 6) validateVersion6Structure(db)
  else if (userVersion === 7) validateVersion7Structure(db)
  else if (userVersion === 8) validateVersion8Structure(db)
  else if (userVersion === 9) validateVersion9Structure(db)
  else if (userVersion === 10) validateVersion10Structure(db)
  else if (userVersion === 11) validateVersion11Structure(db)
  else if (userVersion === 12) validateVersion12Structure(db)
  else if (userVersion === 13) validateVersion13Structure(db)
  else if (userVersion === 14) validateVersion14Structure(db)
  else if (userVersion === 15) validateVersion15Structure(db)

  return {
    userVersion,
    latestVersion: ENTERPRISE_SCHEMA_VERSION,
    pendingVersions: ENTERPRISE_MIGRATIONS.filter(({ version }) => version > userVersion).map(({ version }) => version),
    historyExists,
    adoptLegacyBaseline: false,
  }
}

function createMigrationHistory(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `)
}

function recordMigration(db: DatabaseSync, migration: Migration) {
  db.prepare('INSERT INTO schema_migrations (version,name,checksum,applied_at) VALUES (?,?,?,?)').run(
    migration.version,
    migration.name,
    migration.checksum,
    new Date().toISOString()
  )
  db.exec(`PRAGMA user_version=${migration.version}`)
}

/** All pending DDL and history updates commit together, with optional invariants checked before commit. */
export function applyEnterpriseMigrations(db: DatabaseSync, validateBeforeCommit?: () => void) {
  const status = getEnterpriseMigrationStatus(db)
  if (!status.pendingVersions.length && !status.adoptLegacyBaseline) return status

  db.exec('BEGIN IMMEDIATE')
  try {
    if (status.adoptLegacyBaseline) {
      createMigrationHistory(db)
      recordMigration(db, ENTERPRISE_MIGRATIONS[0])
    } else if (!status.historyExists) {
      createMigrationHistory(db)
    }

    for (const migration of ENTERPRISE_MIGRATIONS) {
      if (!status.pendingVersions.includes(migration.version)) continue
      db.exec(migration.sql)
      recordMigration(db, migration)
    }

    getEnterpriseMigrationStatus(db)
    validateBeforeCommit?.()
    db.exec('COMMIT')
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // Keep the migration error; SQLite may already have rolled the transaction back.
    }
    throw error
  }

  return getEnterpriseMigrationStatus(db)
}
