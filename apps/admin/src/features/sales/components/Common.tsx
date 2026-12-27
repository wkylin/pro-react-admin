import { useState, type ReactNode } from 'react'
import { Alert, App, Button, Form, Input, Modal, Select } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { BusinessToolbar, useDirtyFormGuard } from '@pro-react-admin/business-ui'
import { errorKey } from '../api/sales'
import { refreshSales, type useListFilters } from '../model/useSales'
import styles from '../pages/sales.module.less'

export function LoadError({ error }: { error: string }) {
  const { t } = useTranslation()
  return (
    <Alert
      type="error"
      showIcon
      title={t(error)}
      action={
        <Button size="small" onClick={refreshSales}>
          {t('admin.retry')}
        </Button>
      }
    />
  )
}

export function Filters<F extends string>({
  filters,
  label,
  field,
  options,
  all,
}: {
  filters: ReturnType<typeof useListFilters<F>>
  label: string
  field: string
  options: { value: F; label: string }[]
  all: string
}) {
  const { t } = useTranslation()
  return (
    <BusinessToolbar
      label={label}
      actions={
        <Button
          aria-label={t('sales.refresh')}
          title={t('sales.refresh')}
          icon={<ReloadOutlined />}
          onClick={refreshSales}
        />
      }
    >
      <Input.Search
        key={filters.search}
        aria-label={label}
        placeholder={label}
        allowClear
        maxLength={200}
        defaultValue={filters.search}
        onSearch={filters.onSearch}
      />
      <Select<F>
        aria-label={field}
        className={styles.filter}
        allowClear
        placeholder={all}
        options={options}
        value={filters.filter}
        onChange={filters.onFilter}
      />
      {(filters.filter || filters.search) && (
        <Button type="text" onClick={filters.reset}>
          {t('crm.clearFilters')}
        </Button>
      )}
    </BusinessToolbar>
  )
}

export function Editor<T extends object>({
  title,
  initial,
  children,
  save,
  onClose,
  onSaved,
  success,
  confirm,
}: {
  title: string
  initial?: Partial<T>
  children: ReactNode
  save: (draft: T) => Promise<unknown>
  onClose: () => void
  onSaved?: (result: unknown) => void
  success: string | ((result: unknown) => string | null)
  confirm?: string
}) {
  const { t } = useTranslation()
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<T>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [dirty, setDirty] = useState(false)
  const allowLeave = useDirtyFormGuard(dirty, t('admin.unsavedChanges'))
  const cancel = () => {
    if (saving) return
    if (!dirty && !form.isFieldsTouched()) return onClose()
    modal.confirm({
      title: t('crm.discardTitle'),
      okText: t('crm.discard'),
      cancelText: t('crm.keepEditing'),
      onOk: () => {
        allowLeave()
        setDirty(false)
        onClose()
      },
    })
  }
  async function submit(draft: T) {
    if (saving) return
    setSaving(true)
    try {
      const result = await save(draft)
      refreshSales()
      const notice = typeof success === 'function' ? success(result) : success
      if (notice) void message.success(notice)
      allowLeave()
      setDirty(false)
      onClose()
      onSaved?.(result)
    } catch (cause) {
      const key = errorKey(cause, 'crm.saveFailed')
      if (key === 'sales.stale') refreshSales()
      setError(key)
      setSaving(false)
    }
  }
  return (
    <Modal
      open
      title={title}
      okText={confirm ?? t('crm.save')}
      cancelText={t('crm.cancel')}
      confirmLoading={saving}
      cancelButtonProps={{ disabled: saving }}
      onCancel={cancel}
      onOk={form.submit}
      okButtonProps={{ disabled: error === 'sales.stale' }}
    >
      <Form<T>
        layout="vertical"
        form={form}
        initialValues={initial}
        onFinish={submit}
        disabled={saving}
        onValuesChange={() => {
          setDirty(true)
          if (error !== 'sales.stale') setError(undefined)
        }}
      >
        {children}
        {error && <Alert showIcon type="error" title={t(error)} />}
      </Form>
    </Modal>
  )
}

export function amount(cents: number, language: string) {
  return new Intl.NumberFormat(language, { style: 'currency', currency: 'CNY' }).format(cents / 100)
}
