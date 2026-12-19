import { Card, Result, Table, Tag, Typography } from 'antd'
import { canPerform } from '../auth/permissions'
import { useStarterStore, type StarterAuditEntry } from '../store/useStarterStore'

export default function AuditPage() {
  const { role, audits } = useStarterStore()

  if (!canPerform(role, 'audit:read')) {
    return (
      <Result
        status="403"
        title="403 - Audit Access Restricted"
        subTitle="The current viewer role does not include audit:read. Switch to Editor or Admin in the header."
      />
    )
  }

  return (
    <Card
      title={
        <Typography.Title level={4} style={{ margin: 0 }}>
          Audit Trail
        </Typography.Title>
      }
    >
      <Table<StarterAuditEntry>
        rowKey="id"
        dataSource={audits}
        pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Timestamp', dataIndex: 'timestamp' },
          {
            title: 'Actor Role',
            dataIndex: 'actorRole',
            render: (value: string) => <Tag>{value}</Tag>,
          },
          {
            title: 'Action',
            dataIndex: 'action',
            render: (value: string) => <Typography.Text code>{value}</Typography.Text>,
          },
          { title: 'Target', dataIndex: 'target' },
        ]}
      />
    </Card>
  )
}
