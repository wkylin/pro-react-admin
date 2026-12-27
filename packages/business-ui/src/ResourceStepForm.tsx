import type { ReactNode } from 'react'
import { Alert, Button, Form, Steps, type FormInstance } from 'antd'

export default function ResourceStepForm<T extends object>({
  form,
  step,
  steps,
  busy,
  error,
  previousText,
  nextText,
  submitText,
  extraActions,
  onPrevious,
  onNext,
  onSubmit,
  onValuesChange,
  initialValues,
  children,
}: {
  form: FormInstance<T>
  step: number
  steps: { title: string }[]
  busy?: boolean
  error?: string
  previousText: string
  nextText: string
  submitText: string
  extraActions?: ReactNode
  onPrevious: () => void
  onNext: () => void
  onSubmit: () => void
  onValuesChange?: () => void
  initialValues?: Partial<T>
  children: ReactNode
}) {
  return (
    <>
      <Steps current={step} items={steps} />
      {error && <Alert type="error" showIcon title={error} style={{ marginTop: 16 }} />}
      <Form form={form} layout="vertical" preserve initialValues={initialValues} onValuesChange={onValuesChange}>
        {children}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          {step > 0 && <Button onClick={onPrevious}>{previousText}</Button>}
          {step < steps.length - 1 ? (
            <Button type="primary" onClick={onNext}>
              {nextText}
            </Button>
          ) : (
            <Button type="primary" loading={busy} onClick={onSubmit}>
              {submitText}
            </Button>
          )}
          {extraActions}
        </div>
      </Form>
    </>
  )
}
