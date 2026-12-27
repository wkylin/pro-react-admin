import { useState } from 'react'
import { App, Button, Empty, Form, Input, List, Select, Space, Tag } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FieldGuard } from '@pro-react-admin/app-shell'
import { sales, errorKey } from '../api/sales'
import { relationKinds, type ContactDraft, type Customer, type RelationDraft, type TaskDraft } from '../model/types'
import { refreshSales, useSales, useSalesAccess } from '../model/useSales'
import { Editor, LoadError } from './Common'
import { CustomerPicker } from './Editors'
import styles from '../pages/sales.module.less'

const textRule = (min: number, max: number, message: string) => ({
  min,
  max,
  required: true,
  whitespace: true,
  transform: (value?: string) => value?.trim(),
  message,
})

export function RelationshipPanels({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const { update } = useSalesAccess()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const contacts = useSales(sales.contacts, customer.id)
  const tasks = useSales(sales.tasks, customer.id)
  const relations = useSales(sales.relations, customer.id)
  const [editor, setEditor] = useState<'contact' | 'task' | 'relation' | 'merge'>()
  const [pending, setPending] = useState<string>()

  async function complete(taskId: string) {
    if (pending) return
    setPending(taskId)
    try {
      await sales.completeTask(taskId)
      void message.success(t('crm.taskCompleted'))
      refreshSales()
    } catch (cause) {
      void message.error(t(errorKey(cause, 'crm.saveFailed')))
    } finally {
      setPending(undefined)
    }
  }

  return (
    <>
      <section className={styles.history}>
        <div className={styles.row}>
          <h2>{t('crm.contacts')}</h2>
          {update && (
            <Button icon={<PlusOutlined />} onClick={() => setEditor('contact')}>
              {t('crm.addContact')}
            </Button>
          )}
        </div>
        {contacts.error ? (
          <LoadError error={contacts.error} />
        ) : (
          <List
            loading={contacts.loading}
            dataSource={contacts.data ?? []}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('crm.noContacts')} /> }}
            renderItem={(item) => (
              <List.Item>
                <div className={styles.stack}>
                  <strong>
                    {item.name}
                    {item.primaryContact ? ` · ${t('crm.contact')}` : ''}
                  </strong>
                  {item.title && <span className={styles.muted}>{item.title}</span>}
                  <FieldGuard permission="crm:email" fallback={<span>{t('crm.emailHidden')}</span>}>
                    <span>{item.email || t('crm.notProvided')}</span>
                  </FieldGuard>
                  <FieldGuard permission="crm:phone" fallback={<span>{t('crm.phoneHidden')}</span>}>
                    <span>{item.phone || t('crm.notProvided')}</span>
                  </FieldGuard>
                </div>
              </List.Item>
            )}
          />
        )}
      </section>
      <section className={styles.history}>
        <div className={styles.row}>
          <h2>{t('crm.tasks')}</h2>
          {update && (
            <Button icon={<PlusOutlined />} onClick={() => setEditor('task')}>
              {t('crm.addTask')}
            </Button>
          )}
        </div>
        {tasks.error ? (
          <LoadError error={tasks.error} />
        ) : (
          <List
            loading={tasks.loading}
            dataSource={tasks.data ?? []}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('crm.noTasks')} /> }}
            renderItem={(item) => (
              <List.Item
                actions={
                  update && item.status === 'open'
                    ? [
                        <Button
                          key="complete"
                          size="small"
                          loading={pending === item.id}
                          onClick={() => void complete(item.id)}
                        >
                          {t('crm.completeTask')}
                        </Button>,
                      ]
                    : undefined
                }
              >
                <div className={styles.stack}>
                  <strong>{item.title}</strong>
                  <Space wrap>
                    <Tag color={item.status === 'done' ? 'success' : 'blue'}>{t(`crm.taskStatus.${item.status}`)}</Tag>
                    {item.dueOn && (
                      <span className={styles.muted}>
                        {t('crm.taskDue')} · {item.dueOn}
                      </span>
                    )}
                  </Space>
                </div>
              </List.Item>
            )}
          />
        )}
      </section>
      <section className={styles.history}>
        <div className={styles.row}>
          <h2>{t('crm.relations')}</h2>
          <Space wrap>
            {update && (
              <Button icon={<PlusOutlined />} onClick={() => setEditor('relation')}>
                {t('crm.addRelation')}
              </Button>
            )}
            {update && <Button onClick={() => setEditor('merge')}>{t('crm.mergeCustomers')}</Button>}
          </Space>
        </div>
        {relations.error ? (
          <LoadError error={relations.error} />
        ) : (
          <List
            loading={relations.loading}
            dataSource={relations.data ?? []}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('crm.noRelations')} /> }}
            renderItem={(item) => (
              <List.Item>
                <div className={styles.stack}>
                  <Link to={'/sales/customers/' + encodeURIComponent(item.relatedCustomerId)}>
                    {item.relatedCompany}
                  </Link>
                  <span className={styles.muted}>{t(`crm.relationKinds.${item.kind}`)}</span>
                </div>
              </List.Item>
            )}
          />
        )}
      </section>
      {editor === 'contact' && update && (
        <Editor<ContactDraft>
          title={t('crm.addContact')}
          onClose={() => setEditor(undefined)}
          success={t('crm.contactCreated')}
          save={(draft) => sales.addContact(customer.id, draft)}
        >
          <Form.Item name="name" label={t('crm.contact')} rules={[textRule(1, 80, t('crm.errors.contact'))]}>
            <Input aria-label={t('crm.contact')} maxLength={80} />
          </Form.Item>
          <Form.Item
            name="email"
            label={t('crm.email')}
            rules={[{ ...textRule(1, 120, t('crm.errors.email')), type: 'email' }]}
          >
            <Input aria-label={t('crm.email')} maxLength={120} />
          </Form.Item>
          <Form.Item name="phone" label={t('crm.phone')} rules={[{ max: 40, message: t('crm.errors.phone') }]}>
            <Input aria-label={t('crm.phone')} maxLength={40} />
          </Form.Item>
          <Form.Item name="title" label={t('crm.contactTitle')}>
            <Input aria-label={t('crm.contactTitle')} maxLength={80} />
          </Form.Item>
        </Editor>
      )}
      {editor === 'task' && update && (
        <Editor<TaskDraft>
          title={t('crm.addTask')}
          onClose={() => setEditor(undefined)}
          success={t('crm.taskCreated')}
          save={(draft) => sales.addTask(customer.id, { ...draft, dueOn: draft.dueOn || undefined })}
        >
          <Form.Item name="title" label={t('crm.taskTitle')} rules={[textRule(1, 120, t('crm.errors.taskTitle'))]}>
            <Input aria-label={t('crm.taskTitle')} maxLength={120} />
          </Form.Item>
          <Form.Item name="dueOn" label={t('crm.taskDue')}>
            <Input type="date" aria-label={t('crm.taskDue')} />
          </Form.Item>
        </Editor>
      )}
      {editor === 'relation' && update && (
        <Editor<RelationDraft>
          title={t('crm.addRelation')}
          onClose={() => setEditor(undefined)}
          success={t('crm.relationCreated')}
          save={(draft) => sales.addRelation(customer.id, draft)}
        >
          <Form.Item
            name="relatedCustomerId"
            label={t('crm.relatedCustomer')}
            rules={[{ required: true, message: t('crm.errors.customerMissing') }]}
          >
            <CustomerPicker aria-label={t('crm.relatedCustomer')} />
          </Form.Item>
          <Form.Item
            name="kind"
            label={t('crm.relationKind')}
            rules={[{ required: true, message: t('crm.errors.relationKind') }]}
          >
            <Select
              aria-label={t('crm.relationKind')}
              options={relationKinds.map((value) => ({ value, label: t(`crm.relationKinds.${value}`) }))}
            />
          </Form.Item>
        </Editor>
      )}
      {editor === 'merge' && update && (
        <Editor<{ targetId: string }>
          title={t('crm.mergeCustomers')}
          onClose={() => setEditor(undefined)}
          success={t('crm.merged')}
          save={async ({ targetId }) => {
            await sales.mergeCustomers(customer.id, targetId)
            return targetId
          }}
          onSaved={(targetId) => {
            if (typeof targetId === 'string') navigate('/sales/customers/' + encodeURIComponent(targetId))
          }}
        >
          <p>{customer.company}</p>
          <Form.Item
            name="targetId"
            label={t('crm.mergeTarget')}
            rules={[{ required: true, message: t('crm.errors.mergeTarget') }]}
          >
            <CustomerPicker aria-label={t('crm.mergeTarget')} />
          </Form.Item>
        </Editor>
      )}
    </>
  )
}
