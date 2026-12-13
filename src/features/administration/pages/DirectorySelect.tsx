import { useEffect, useState } from 'react'
import { Button, Select, Spin, type SelectProps } from 'antd'
import { useTranslation } from 'react-i18next'
import { useAdministration } from '../model/AdministrationProvider'
import { directoryOption, selectedOptions, type Directory, type DirectoryOption } from '../model/directory'
import type { ManagedRole } from '../model/resources'

type DirectorySelectProps = Pick<SelectProps<string | string[]>, 'id' | 'value' | 'onChange' | 'placeholder'> & {
  directory: Directory
  onRoleSelected?: (role?: ManagedRole) => void
}
const pageSize = 25

export default function DirectorySelect({
  directory,
  value,
  onChange,
  onRoleSelected,
  ...props
}: DirectorySelectProps) {
  const { provider } = useAdministration()
  const { t } = useTranslation()
  const resource = directory === 'roleCode' ? 'roles' : directory
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [options, setOptions] = useState<DirectoryOption[]>([])
  const [labels, setLabels] = useState(new Map<string, string>())
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(
    () =>
      provider.subscribe?.(resource, () => {
        setPage(1)
        setRevision((previous) => previous + 1)
      }),
    [provider, resource]
  )
  useEffect(() => {
    const controller = new AbortController()
    const values = Array.isArray(value) ? value : value ? [value] : []
    void selectedOptions(provider, directory, values, controller.signal).then((resolved) => {
      if (!controller.signal.aborted) setLabels(resolved)
    })
    return () => controller.abort()
  }, [provider, directory, value, revision])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    setFailed(false)
    setLoading(true)
    if (page === 1) {
      setOptions([])
      setMore(false)
    }
    const timer = setTimeout(
      async () => {
        try {
          const result = await provider.list(
            resource,
            { page, pageSize, search: search.trim() },
            { signal, showError: false }
          )
          if (signal.aborted) return
          const next = result.items.map((record) => directoryOption(directory, record))
          setOptions((previous) => (page === 1 ? next : [...previous, ...next]))
          setMore(next.length > 0 && page * pageSize < result.total)
        } catch {
          if (!signal.aborted) setFailed(true)
        } finally {
          if (!signal.aborted) setLoading(false)
        }
      },
      search && page === 1 ? 250 : 0
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [provider, resource, directory, page, search, attempt, open, revision])

  function reset(next = '') {
    setSearch(next)
    setPage(1)
  }
  return (
    <Select<string | string[], DirectoryOption>
      {...props}
      value={value}
      mode={directory === 'roleCode' ? undefined : 'tags'}
      options={options}
      loading={open && loading}
      labelRender={({ value, label }) => labels.get(String(value)) ?? label ?? value}
      showSearch={{ filterOption: false, searchValue: search, onSearch: reset }}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
      onChange={(next, option) => {
        const selected = Array.isArray(option) ? undefined : (option ?? options.find((item) => item.value === next))
        onRoleSelected?.(selected?.role)
        onChange?.(next, option)
        reset()
      }}
      onPopupScroll={({ currentTarget }) => {
        if (
          more &&
          !loading &&
          !failed &&
          currentTarget.scrollHeight - currentTarget.scrollTop <= currentTarget.clientHeight + 8
        )
          setPage(page + 1)
      }}
      notFoundContent={loading ? <Spin size="small" /> : failed ? t('admin.loadFailed') : undefined}
      popupRender={(menu) => (
        <>
          {menu}
          {(failed || more) && (
            <Button
              block
              type="link"
              loading={loading}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (failed ? setAttempt(attempt + 1) : setPage(page + 1))}
            >
              {t(failed ? 'admin.retry' : 'admin.loadMoreOptions')}
            </Button>
          )}
        </>
      )}
    />
  )
}
