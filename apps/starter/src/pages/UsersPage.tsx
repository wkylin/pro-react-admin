import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd'
import { useMemo, useState } from 'react'
import { canPerform, type StarterRole } from '../auth/permissions'
import { queryStarterUsers, useStarterStore, type StarterUser } from '../store/useStarterStore'

interface CreateUserForm {
  name: string
  email: string
  role: StarterRole
}

export default function UsersPage() {
  const { role, users, addUser, toggleUserStatus, removeUser } = useStarterStore()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'disabled'>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<CreateUserForm>()

  const result = useMemo(
    () => queryStarterUsers(users, { page, pageSize, search, status }),
    [users, page, pageSize, search, status]
  )

  const canCreate = canPerform(role, 'users:create')
  const canUpdate = canPerform(role, 'users:update')
  const canDelete = canPerform(role, 'users:delete')

  const handleCreate = async () => {
    const values = await form.validateFields()
    addUser(values)
    form.resetFields()
    setOpen(false)
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}
      >
        <div>
          <Typography.Title level={3} style={{ marginBottom: 4 }}>
            Team & Users
          </Typography.Title>
          <Typography.Text type="secondary">
            Typed pagination and filter query validated via @pro-react-admin/contracts.
          </Typography.Text>
        </div>
        {canCreate && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
            New Member
          </Button>
        )}
      </div>

      <Card>
        <Space wrap style={{ marginBottom: 16 }}>
          <Input.Search
            allowClear
            placeholder="Search name or email"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            style={{ width: 240 }}
          />
          <Select<'all' | 'active' | 'disabled'>
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            style={{ width: 140 }}
            options={[
              { value: 'all', label: 'All status' },
              { value: 'active', label: 'Active' },
              { value: 'disabled', label: 'Disabled' },
            ]}
          />
        </Space>

        <Table<StarterUser>
          rowKey="id"
          dataSource={result.items}
          pagination={{
            current: page,
            pageSize,
            total: result.total,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPage)
              setPageSize(nextPageSize)
            },
          }}
          columns={[
            { title: 'Name', dataIndex: 'name' },
            { title: 'Email', dataIndex: 'email' },
            {
              title: 'Role',
              dataIndex: 'role',
              render: (value: StarterRole) => <Tag color={value === 'admin' ? 'geekblue' : 'default'}>{value}</Tag>,
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: StarterUser['status']) => <Tag color={value === 'active' ? 'green' : 'red'}>{value}</Tag>,
            },
            { title: 'Updated', dataIndex: 'updatedAt' },
            {
              title: 'Actions',
              key: 'actions',
              render: (_, record) => (
                <Space>
                  <Button size="small" disabled={!canUpdate} onClick={() => toggleUserStatus(record.id)}>
                    {record.status === 'active' ? 'Disable' : 'Enable'}
                  </Button>
                  <Popconfirm
                    title={`Delete ${record.name}?`}
                    disabled={!canDelete}
                    onConfirm={() => removeUser(record.id)}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} disabled={!canDelete} />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal title="Add Team Member" open={open} onCancel={() => setOpen(false)} onOk={() => void handleCreate()}>
        <Form form={form} layout="vertical" initialValues={{ role: 'viewer' }}>
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Name is required' }]}>
            <Input placeholder="Jane Doe" />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: 'Email is required' },
              { type: 'email', message: 'Enter a valid email' },
            ]}
          >
            <Input placeholder="jane@acme.dev" />
          </Form.Item>
          <Form.Item name="role" label="Role" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'admin', label: 'Admin' },
                { value: 'editor', label: 'Editor' },
                { value: 'viewer', label: 'Viewer' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  )
}
