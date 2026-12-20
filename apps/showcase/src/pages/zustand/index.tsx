import { useTranslation } from 'react-i18next'
import { FixTabPanel } from '@pro-react-admin/business-ui'
import { Button, Card, Statistic, Switch, Space, Typography } from 'antd'
import { useAppStore } from '@app/model'
import { useZustandDemoStore } from './model/store'

const ZustandDemo = () => {
  const { t } = useTranslation()
  const count = useZustandDemoStore((state) => state.count)
  const increment = useZustandDemoStore((state) => state.increment)
  const decrement = useZustandDemoStore((state) => state.decrement)
  const asyncIncrement = useZustandDemoStore((state) => state.asyncIncrement)

  const isSidebarOpen = useAppStore((state) => state.isSidebarOpen)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)

  const immerItems = useZustandDemoStore((state) => state.items)
  const pushImmerItem = useZustandDemoStore((state) => state.pushItem)
  const popImmerItem = useZustandDemoStore((state) => state.popItem)
  const clearImmerItems = useZustandDemoStore((state) => state.clearItems)

  return (
    <FixTabPanel>
      <div className="flex flex-col gap-6 p-6">
        <Card title={t('zustandPage.titleCounter')}>
          <div className="flex flex-col items-center gap-8">
            <Statistic title={t('zustandPage.currentCount')} value={count} />
            <Space>
              <Button type="primary" onClick={increment}>
                {t('zustandPage.incrementSync')}
              </Button>
              <Button onClick={decrement}>{t('zustandPage.decrementSync')}</Button>
              <Button onClick={asyncIncrement}>{t('zustandPage.incrementAsync')}</Button>
            </Space>
          </div>
        </Card>

        <Card title={t('zustandPage.titleApp')}>
          <div className="flex items-center gap-8">
            <Statistic
              title={t('zustandPage.sidebarState')}
              value={isSidebarOpen ? t('zustandPage.sidebarOn') : t('zustandPage.sidebarOff')}
              styles={{ content: { color: isSidebarOpen ? '#3f8600' : '#cf1322' } }}
            />
            <Space>
              <Switch
                checked={isSidebarOpen}
                onChange={toggleSidebar}
                checkedChildren={t('zustandPage.switchOn')}
                unCheckedChildren={t('zustandPage.switchOff')}
              />
              <Button onClick={toggleSidebar}>{t('zustandPage.toggleState')}</Button>
            </Space>
          </div>
          <Typography.Text type="secondary" className="mt-4 block">
            {t('zustandPage.sidebarNote')}
          </Typography.Text>
        </Card>

        <Card title={t('zustandPage.titleImmer')}>
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-6">
              <Statistic title={t('zustandPage.immerLength')} value={immerItems.length} />
              <Space>
                <Button onClick={pushImmerItem}>{t('zustandPage.pushItem')}</Button>
                <Button onClick={popImmerItem}>{t('zustandPage.popItem')}</Button>
                <Button onClick={clearImmerItems}>{t('zustandPage.clearItems')}</Button>
              </Space>
            </div>

            <div className="mt-2">
              <div className="text-sm text-gray-500">{t('zustandPage.items')}</div>
              <div className="mt-2 max-h-40 overflow-auto">
                {immerItems.map((it) => (
                  <div key={it.id} className="border-b py-1">
                    {it.value}
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 text-gray-500">{t('zustandPage.immerNote')}</div>
          </div>
        </Card>
      </div>
    </FixTabPanel>
  )
}

export default ZustandDemo
