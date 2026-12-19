import { Card, Descriptions, Space, Switch, Typography } from 'antd'
import { useStarterStore } from '../store/useStarterStore'

export default function SettingsPage() {
  const { themeMode, toggleTheme, role } = useStarterStore()

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginBottom: 4 }}>
          Starter Settings
        </Typography.Title>
        <Typography.Text type="secondary">
          Minimal workspace configuration designed to be copied or extended into production.
        </Typography.Text>
      </div>

      <Card title="Appearance">
        <Space>
          <Switch checked={themeMode === 'dark'} onChange={toggleTheme} />
          <Typography.Text>{themeMode === 'dark' ? 'Dark mode enabled' : 'Light mode enabled'}</Typography.Text>
        </Space>
      </Card>

      <Card title="Architecture Notes">
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="Active Sandbox Role">{role}</Descriptions.Item>
          <Descriptions.Item label="Router Mode">BrowserRouter (history API, no hash prefix)</Descriptions.Item>
          <Descriptions.Item label="Shared Packages">
            @pro-react-admin/contracts · @pro-react-admin/auth · @pro-react-admin/data
          </Descriptions.Item>
          <Descriptions.Item label="Full-Stack Upgrade">
            Connect apps/admin + apps/admin-api-vercel when you need SQLite/PostgreSQL tenant persistence and TOTP.
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
  )
}
