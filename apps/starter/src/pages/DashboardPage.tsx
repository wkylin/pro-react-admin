import { ArrowRightOutlined, SafetyCertificateOutlined, TeamOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { Button, Card, Col, List, Row, Space, Statistic, Tag, Typography } from 'antd'
import { useNavigate } from 'react-router-dom'
import { getPermissionsForRole } from '../auth/permissions'
import { useStarterStore } from '../store/useStarterStore'

export default function DashboardPage() {
  const navigate = useNavigate()
  const { role, users, audits } = useStarterStore()
  const activeCount = users.filter((user) => user.status === 'active').length
  const permissions = getPermissionsForRole(role)

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginBottom: 4 }}>
          Workspace Overview
        </Typography.Title>
        <Typography.Text type="secondary">
          Account-free sandbox powered by React 19, Ant Design 6, Vite, and @pro-react-admin/contracts.
        </Typography.Text>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Team Members" value={users.length} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Active Accounts" value={activeCount} prefix={<ThunderboltOutlined />} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic title="Granted Permissions" value={permissions.length} prefix={<SafetyCertificateOutlined />} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card
            title="Recent Activity"
            extra={
              <Button type="link" onClick={() => navigate('/users')}>
                Manage users <ArrowRightOutlined />
              </Button>
            }
          >
            <List
              dataSource={audits.slice(0, 5)}
              renderItem={(item) => (
                <List.Item extra={<Typography.Text type="secondary">{item.timestamp}</Typography.Text>}>
                  <Space>
                    <Tag>{item.actorRole}</Tag>
                    <Typography.Text code>{item.action}</Typography.Text>
                    <Typography.Text>{item.target}</Typography.Text>
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title={`Active Role: ${role.toUpperCase()}`}>
            <Space wrap size={[8, 8]}>
              {permissions.map((permission) => (
                <Tag key={permission} color="blue">
                  {permission}
                </Tag>
              ))}
            </Space>
            <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0 }}>
              Switch the Sandbox Role selector in the top-right header to observe real-time menu, button, and route
              permission boundaries.
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>
    </Space>
  )
}
