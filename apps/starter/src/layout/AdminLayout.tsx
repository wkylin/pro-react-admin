import {
  AuditOutlined,
  DashboardOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  SettingOutlined,
  SunOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { Breadcrumb, Button, Layout, Menu, Select, Space, Tag, Typography, theme } from 'antd'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { filterByStarterPermission, type StarterPermission, type StarterRole } from '../auth/permissions'
import { useStarterStore } from '../store/useStarterStore'

const { Header, Sider, Content } = Layout

interface NavItem {
  key: string
  label: string
  icon: ReactNode
  permission?: StarterPermission
}

const NAV_ITEMS: readonly NavItem[] = [
  { key: '/', label: 'Overview', icon: <DashboardOutlined />, permission: 'dashboard:read' },
  { key: '/users', label: 'Team & Users', icon: <TeamOutlined />, permission: 'users:read' },
  { key: '/audit', label: 'Audit Trail', icon: <AuditOutlined />, permission: 'audit:read' },
  { key: '/settings', label: 'Settings', icon: <SettingOutlined />, permission: 'settings:read' },
]

export default function AdminLayout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { role, themeMode, collapsed, setRole, toggleTheme, setCollapsed } = useStarterStore()
  const { token } = theme.useToken()

  const visibleItems = filterByStarterPermission(role, NAV_ITEMS, (item) =>
    item.permission ? { permission: item.permission } : undefined
  )
  const current = NAV_ITEMS.find((item) => item.key === location.pathname)

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={224}
        style={{
          background: token.colorBgContainer,
          borderRight: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            padding: '0 16px',
            gap: 8,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            PRO
          </Tag>
          {!collapsed && (
            <Typography.Text strong ellipsis>
              Admin Starter
            </Typography.Text>
          )}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[current?.key ?? '/']}
          style={{ borderInlineEnd: 'none', padding: 8 }}
          items={visibleItems.map((item) => ({
            key: item.key,
            icon: item.icon,
            label: item.label,
            onClick: () => navigate(item.key),
          }))}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            height: 56,
            padding: '0 20px',
            background: token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Space size="middle">
            <Button
              type="text"
              aria-label="Toggle navigation"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
            />
            <Breadcrumb
              items={[
                { title: <Link to="/">Workspace</Link> },
                ...(current && current.key !== '/' ? [{ title: current.label }] : []),
              ]}
            />
          </Space>
          <Space size="middle">
            <Space size={6}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Sandbox Role
              </Typography.Text>
              <Select<StarterRole>
                size="small"
                value={role}
                onChange={setRole}
                style={{ width: 110 }}
                options={[
                  { value: 'admin', label: 'Admin' },
                  { value: 'editor', label: 'Editor' },
                  { value: 'viewer', label: 'Viewer' },
                ]}
              />
            </Space>
            <Button
              type="text"
              aria-label="Toggle color theme"
              icon={themeMode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
            />
          </Space>
        </Header>
        <Content style={{ padding: 24, maxWidth: 1280, width: '100%', margin: '0 auto' }}>{children}</Content>
      </Layout>
    </Layout>
  )
}
