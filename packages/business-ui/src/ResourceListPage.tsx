import { useEffect, useMemo, useState, type Key, type ReactNode } from 'react'
import { Alert, Button, Checkbox, Dropdown, Input, Radio, Space, Table, type TableProps } from 'antd'
import { ReloadOutlined, SettingOutlined } from '@ant-design/icons'
import BusinessPage, { BusinessToolbar } from './BusinessPage/index.tsx'
import { exportRecords } from './exportRecords.ts'
import styles from './ResourceListPage.module.less'

type Density = NonNullable<TableProps['size']>

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export default function ResourceListPage<T extends { id: string }>({
  title,
  description,
  eyebrow,
  notice,
  actions,
  searchPlaceholder,
  searchValue,
  onSearch,
  onReset,
  onReload,
  error,
  retryText,
  refreshText,
  resetText,
  searchLabel,
  searchButtonText,
  columns,
  dataSource,
  loading,
  pagination,
  onTableChange,
  rowKey = 'id',
  scroll,
  size,
  locale,
  tableClassName,
  filters,
  selectedRowKeys,
  onSelectedRowKeysChange,
  batchActions,
  exportFilename,
  exportColumns,
  exportCsvText,
  exportJsonText,
  selectedText,
  showIndex,
  indexTitle,
  columnSettings,
  children,
}: {
  title: string
  description?: string
  eyebrow?: ReactNode
  notice?: ReactNode
  actions?: ReactNode
  searchPlaceholder?: string
  searchValue?: string
  onSearch?: (value: string) => void
  onReset?: () => void
  onReload: () => void
  error?: string
  retryText: string
  refreshText: string
  resetText?: string
  searchLabel?: string
  searchButtonText?: string
  columns: TableProps<T>['columns']
  dataSource: T[]
  loading?: boolean
  pagination?: TableProps<T>['pagination']
  onTableChange?: TableProps<T>['onChange']
  rowKey?: TableProps<T>['rowKey']
  scroll?: TableProps<T>['scroll']
  size?: TableProps<T>['size']
  locale?: TableProps<T>['locale']
  tableClassName?: string
  filters?: ReactNode
  selectedRowKeys?: Key[]
  onSelectedRowKeysChange?: (keys: Key[], rows: T[]) => void
  batchActions?: ReactNode
  exportFilename?: string
  exportColumns?: readonly (keyof T & string)[]
  exportCsvText?: string
  exportJsonText?: string
  selectedText?: (count: number) => string
  showIndex?: boolean
  indexTitle?: string
  columnSettings?: {
    storageKey: string
    settingsText: string
    allText: string
    firstText?: string
    densityText?: string
  }
  children?: ReactNode
}) {
  const [internalKeys, setInternalKeys] = useState<Key[]>([])
  const keys = selectedRowKeys ?? internalKeys
  const setKeys = (next: Key[], rows: T[]) => {
    onSelectedRowKeysChange?.(next, rows)
    if (!selectedRowKeys) setInternalKeys(next)
  }
  const selectedRows = useMemo(
    () => dataSource.filter((row) => keys.map(String).includes(String(row.id))),
    [dataSource, keys]
  )
  const columnKeys = useMemo(
    () =>
      (columns ?? []).map((column, index) => {
        if (column?.key != null) return String(column.key)
        if (column && 'dataIndex' in column && column.dataIndex != null) return String(column.dataIndex)
        return String(index)
      }),
    [columns]
  )
  const [hidden, setHidden] = useState<string[]>(() =>
    columnSettings ? readStored(`${columnSettings.storageKey}:hidden`, []) : []
  )
  const [density, setDensity] = useState<Density>(() =>
    columnSettings ? readStored(`${columnSettings.storageKey}:density`, size ?? 'middle') : (size ?? 'middle')
  )
  useEffect(() => {
    if (!columnSettings) return
    localStorage.setItem(`${columnSettings.storageKey}:hidden`, JSON.stringify(hidden))
    localStorage.setItem(`${columnSettings.storageKey}:density`, JSON.stringify(density))
  }, [columnSettings, density, hidden])
  const visibleColumns = useMemo(() => {
    const source = columns ?? []
    const filtered = columnSettings
      ? source.filter((column, index) => !hidden.includes(columnKeys[index] ?? String(index)))
      : source
    if (!showIndex) return filtered
    const current = typeof pagination === 'object' && pagination ? (pagination.current ?? 1) : 1
    const pageSize =
      typeof pagination === 'object' && pagination ? (pagination.pageSize ?? dataSource.length) : dataSource.length
    return [
      {
        title: indexTitle ?? '#',
        key: 'index',
        width: 64,
        render: (_: unknown, __: T, index: number) => (current - 1) * pageSize + index + 1,
      },
      ...filtered,
    ]
  }, [columnKeys, columnSettings, columns, dataSource.length, hidden, indexTitle, pagination, showIndex])
  const canExport = Boolean(exportFilename && exportColumns?.length)
  return (
    <BusinessPage
      title={title}
      description={description}
      eyebrow={eyebrow}
      actions={
        <Space wrap>
          {canExport && (
            <>
              <Button
                onClick={() =>
                  exportRecords(exportFilename!, selectedRows.length ? selectedRows : dataSource, exportColumns!, 'csv')
                }
              >
                {exportCsvText}
              </Button>
              <Button
                onClick={() =>
                  exportRecords(
                    exportFilename!,
                    selectedRows.length ? selectedRows : dataSource,
                    exportColumns!,
                    'json'
                  )
                }
              >
                {exportJsonText}
              </Button>
            </>
          )}
          {columnSettings && (
            <Dropdown
              trigger={['click']}
              popupRender={() => (
                <div className={styles.columnPanel}>
                  <Space orientation="vertical">
                    <Button type="link" onClick={() => setHidden([])}>
                      {columnSettings.allText}
                    </Button>
                    {columnSettings.firstText && (
                      <Button type="link" onClick={() => setHidden(columnKeys.slice(3))}>
                        {columnSettings.firstText}
                      </Button>
                    )}
                    {(columns ?? []).map((column, index) => {
                      const key = columnKeys[index] ?? String(index)
                      return (
                        <Checkbox
                          key={key}
                          checked={!hidden.includes(key)}
                          onChange={(event) =>
                            setHidden((current) =>
                              event.target.checked ? current.filter((item) => item !== key) : [...current, key]
                            )
                          }
                        >
                          {typeof column?.title === 'string' ? column.title : key}
                        </Checkbox>
                      )
                    })}
                    {columnSettings.densityText && (
                      <Radio.Group
                        aria-label={columnSettings.densityText}
                        value={density}
                        onChange={(event) => setDensity(event.target.value)}
                        options={[
                          { value: 'small', label: 'S' },
                          { value: 'middle', label: 'M' },
                          { value: 'large', label: 'L' },
                        ]}
                      />
                    )}
                  </Space>
                </div>
              )}
            >
              <Button icon={<SettingOutlined aria-hidden />}>{columnSettings.settingsText}</Button>
            </Dropdown>
          )}
          {actions}
        </Space>
      }
      notice={notice}
      toolbar={
        <BusinessToolbar
          label={onSearch ? searchLabel : undefined}
          actions={
            <Space wrap>
              {onReset && resetText && <Button onClick={onReset}>{resetText}</Button>}
              <Button icon={<ReloadOutlined aria-hidden />} onClick={onReload}>
                {refreshText}
              </Button>
            </Space>
          }
        >
          {onSearch && (
            <Input.Search
              key={searchValue ?? ''}
              aria-label={searchLabel}
              placeholder={searchPlaceholder}
              defaultValue={searchValue}
              allowClear
              enterButton={searchButtonText}
              onSearch={onSearch}
            />
          )}
          {filters}
        </BusinessToolbar>
      }
    >
      {error && <Alert type="error" showIcon title={error} action={<Button onClick={onReload}>{retryText}</Button>} />}
      {keys.length > 0 && (
        <Space wrap>
          <span>{selectedText?.(keys.length) ?? String(keys.length)}</span>
          {batchActions}
        </Space>
      )}
      <Table<T>
        rowKey={rowKey}
        className={tableClassName}
        columns={visibleColumns}
        dataSource={dataSource}
        loading={loading}
        pagination={pagination}
        onChange={onTableChange}
        scroll={scroll}
        size={columnSettings ? density : size}
        locale={locale}
        rowSelection={
          batchActions || onSelectedRowKeysChange
            ? {
                selectedRowKeys: keys,
                onChange: (next, rows) => setKeys(next, rows),
              }
            : undefined
        }
      />
      {children}
    </BusinessPage>
  )
}
