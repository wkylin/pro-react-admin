import type { ReactNode } from 'react'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  BulbOutlined,
  CloudOutlined,
  DeploymentUnitOutlined,
  HomeOutlined,
  MessageOutlined,
} from '@ant-design/icons'
import { Button, Tooltip } from 'antd'
import { Link, NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@pro-react-admin/i18n'
import { readEnterpriseSession, useSessionIdentity } from '@pro-react-admin/auth/browser'
import { getEnvBool } from '@platform/config/env'
import { useProThemeContext } from '@theme/hooks'
import styles from './shellLayout.module.less'

type Entry = { to: string; label: string; icon: ReactNode }

export function ShellSignInLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.signIn}>
      <div className={styles.signInLanguage}>
        <LanguageSwitcher />
      </div>
      {children}
    </div>
  )
}

export default function ShellLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { resolvedTheme, updateSettings } = useProThemeContext()
  useSessionIdentity()
  const session = readEnterpriseSession()
  const demo = getEnvBool('REACT_APP_USE_MOCK', false)
  const shellEntries: Entry[] = [
    { to: '/portal', label: t('mfeShell.portal'), icon: <HomeOutlined /> },
    { to: '/architecture', label: t('mfeShell.architecture'), icon: <DeploymentUnitOutlined /> },
    { to: '/communications', label: t('mfeShell.communications'), icon: <MessageOutlined /> },
  ]
  const appEntries: Entry[] = [
    { to: '/projectA', label: t('mfeShell.projectA'), icon: <ApartmentOutlined /> },
    { to: '/projectB', label: t('mfeShell.projectB'), icon: <AppstoreOutlined /> },
  ]
  const group = (label: string, entries: Entry[]) => (
    <nav className={styles.group} aria-label={label}>
      <div className={styles.groupLabel}>{label}</div>
      <div className={styles.links}>
        {entries.map((entry) => (
          <NavLink
            key={entry.to}
            to={entry.to}
            className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ''}`}
          >
            <span className={styles.linkIcon} aria-hidden="true">
              {entry.icon}
            </span>
            <span>{entry.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link className={styles.brand} to="/portal" aria-label={t('mfeShell.eyebrow')}>
          <span className={styles.brandMark} aria-hidden="true">
            <CloudOutlined />
          </span>
          <span>{t('projectGuide.brand')}</span>
        </Link>
        <div className={styles.headerActions}>
          <span className={styles.context}>
            {session
              ? `${session.user.name} · ${session.tenantId}`
              : t(demo ? 'mfeShell.demoMode' : 'mfeShell.enterpriseMode')}
          </span>
          {!demo && !session && (
            <Link className={styles.signInLink} to="/signin">
              {t('mfeShell.signIn')}
            </Link>
          )}
          <Tooltip title={t(resolvedTheme === 'dark' ? 'header.themeLight' : 'header.themeDark')}>
            <Button
              size="small"
              aria-label={t(resolvedTheme === 'dark' ? 'header.themeLight' : 'header.themeDark')}
              aria-pressed={resolvedTheme === 'dark'}
              icon={<BulbOutlined />}
              onClick={() => updateSettings({ themeMode: resolvedTheme === 'dark' ? 'light' : 'dark' })}
            />
          </Tooltip>
          <LanguageSwitcher />
        </div>
      </header>
      <div className={styles.body}>
        <aside className={styles.sidebar}>
          {group(t('mfeShell.localPages'), shellEntries)}
          {group(t('mfeShell.apps'), appEntries)}
        </aside>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  )
}
