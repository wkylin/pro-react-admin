import { Form, Input, InputNumber, Pagination, Select, Spin, type SelectProps } from 'antd'
import { useTranslation } from 'react-i18next'
import { sales } from '../api/sales'
import { methods, type Customer, type CustomerDraft, type FollowUpDraft, type OpportunityDraft } from '../model/types'
import { useListFilters, useSales } from '../model/useSales'
import { Editor, LoadError } from './Common'

interface DialogProps {
  onClose: () => void
  customer?: Customer
}

const textRule = (min: number, max: number, message: string) => ({
  min,
  max,
  required: true,
  whitespace: true,
  transform: (value?: string) => value?.trim(),
  message,
})

export function CustomerEditor({ customer, onClose }: DialogProps) {
  const { t } = useTranslation()
  return (
    <Editor<CustomerDraft>
      title={t(customer ? 'crm.editCustomer' : 'crm.newCustomer')}
      initial={customer}
      onClose={onClose}
      save={(draft) => sales.saveCustomer(draft, customer?.id)}
      success={t(customer ? 'crm.customerUpdated' : 'crm.customerCreated')}
    >
      <Form.Item name="company" label={t('crm.company')} rules={[textRule(2, 100, t('crm.errors.company'))]}>
        <Input aria-label={t('crm.company')} maxLength={100} autoComplete="organization" />
      </Form.Item>
      <Form.Item name="contact" label={t('crm.contact')} rules={[textRule(1, 80, t('crm.errors.contact'))]}>
        <Input aria-label={t('crm.contact')} maxLength={80} autoComplete="name" />
      </Form.Item>
      <Form.Item
        name="email"
        label={t('crm.email')}
        rules={[{ ...textRule(1, 120, t('crm.errors.email')), type: 'email' }]}
      >
        <Input aria-label={t('crm.email')} maxLength={120} autoComplete="email" />
      </Form.Item>
      <Form.Item name="phone" label={t('crm.phone')} rules={[{ max: 40, message: t('crm.errors.phone') }]}>
        <Input aria-label={t('crm.phone')} maxLength={40} autoComplete="tel" />
      </Form.Item>
      {!customer && <p>{t('sales.defaultOwner')}</p>}
    </Editor>
  )
}

export function FollowUpEditor({ customer, onClose }: Required<DialogProps>) {
  const { t } = useTranslation()
  return (
    <Editor<FollowUpDraft>
      title={t('crm.addFollowUp')}
      initial={{ kind: 'call' }}
      onClose={onClose}
      success={t('crm.followUpAdded')}
      save={(draft) =>
        sales.addFollowUp({ ...draft, customerId: customer.id, nextFollowUpOn: draft.nextFollowUpOn || undefined })
      }
    >
      <Form.Item name="kind" label={t('crm.kind')} rules={[{ required: true, message: t('crm.errors.kind') }]}>
        <Select
          aria-label={t('crm.kind')}
          options={methods.map((value) => ({ value, label: t(`crm.kinds.${value}`) }))}
        />
      </Form.Item>
      <Form.Item name="content" label={t('crm.followUpContent')} rules={[textRule(4, 1000, t('crm.errors.content'))]}>
        <Input.TextArea aria-label={t('crm.followUpContent')} rows={4} maxLength={1000} showCount />
      </Form.Item>
      <Form.Item name="nextFollowUpOn" label={t('crm.nextFollowUp')}>
        <Input type="date" aria-label={t('crm.nextFollowUp')} />
      </Form.Item>
    </Editor>
  )
}

export function CustomerPicker(props: Pick<SelectProps<string>, 'value' | 'onChange' | 'id' | 'aria-label'>) {
  const { t } = useTranslation()
  const filters = useListFilters(20)
  const { data, error, loading } = useSales(sales.customers, filters.query, filters.search ? 250 : 0)
  return (
    <Select<string>
      {...props}
      aria-label={props['aria-label'] ?? t('crm.relatedCustomer')}
      loading={loading}
      placeholder={t('crm.searchCustomers')}
      showSearch={{ filterOption: false, onSearch: filters.onSearch }}
      options={data?.items.map((item) => ({ value: item.id, label: item.company + ' · ' + item.contact }))}
      notFoundContent={error ? <LoadError error={error} /> : loading ? <Spin size="small" /> : t('crm.noCustomers')}
      popupRender={(menu) => (
        <>
          {menu}
          {data && data.total > filters.pageSize && (
            <div onMouseDown={(event) => event.preventDefault()}>
              <Pagination
                simple={{ readOnly: true }}
                size="small"
                showSizeChanger={false}
                align="center"
                current={filters.page}
                total={data.total}
                pageSize={filters.pageSize}
                onChange={filters.setPage}
              />
            </div>
          )}
        </>
      )}
    />
  )
}

export function OpportunityEditor({ customer, onClose }: DialogProps) {
  const { t } = useTranslation()
  return (
    <Editor<OpportunityDraft>
      title={t('crm.newOpportunity')}
      onClose={onClose}
      success={t('crm.opportunityCreated')}
      save={(draft) => sales.addOpportunity({ ...draft, customerId: customer?.id ?? draft.customerId })}
    >
      {customer ? (
        <p>{customer.company}</p>
      ) : (
        <Form.Item
          name="customerId"
          label={t('crm.relatedCustomer')}
          rules={[{ required: true, message: t('crm.errors.customerMissing') }]}
        >
          <CustomerPicker />
        </Form.Item>
      )}
      <Form.Item name="title" label={t('crm.opportunityTitle')} rules={[textRule(2, 100, t('crm.errors.title'))]}>
        <Input aria-label={t('crm.opportunityTitle')} maxLength={100} />
      </Form.Item>
      <Form.Item
        name="amount"
        label={t('crm.amount')}
        rules={[{ required: true, pattern: /^\d+(\.\d{1,2})?$/, message: t('crm.errors.amount') }]}
      >
        <InputNumber
          aria-label={t('crm.amount')}
          stringMode
          controls={false}
          inputMode="decimal"
          style={{ width: '100%' }}
        />
      </Form.Item>
      <Form.Item
        name="expectedCloseOn"
        label={t('crm.expectedClose')}
        rules={[{ required: true, message: t('crm.errors.date') }]}
      >
        <Input type="date" aria-label={t('crm.expectedClose')} />
      </Form.Item>
    </Editor>
  )
}
