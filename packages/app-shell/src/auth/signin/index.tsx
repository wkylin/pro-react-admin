import { lazy, Suspense } from 'react'
import { isDemoPermissionMode } from '@pro-react-admin/auth/browser'
import EnterpriseSignIn from '../components/EnterpriseSignIn'

const DemoSignIn = lazy(() => import('./DemoSignIn'))

export default function SignIn() {
  if (!isDemoPermissionMode()) return <EnterpriseSignIn />
  return (
    <Suspense fallback={null}>
      <DemoSignIn />
    </Suspense>
  )
}
