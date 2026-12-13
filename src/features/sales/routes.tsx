import { lazy } from 'react'
import type { RouteNode } from '@platform/navigation/routes'

const Customers = lazy(() => import('./pages/CustomersPage'))
const CustomerDetail = lazy(() => import('./pages/CustomerDetailPage'))
const Opportunities = lazy(() => import('./pages/OpportunitiesPage'))

export const salesRoutes: RouteNode[] = [
  { path: 'sales/customers', name: '客户管理', auth: true, element: <Customers /> },
  { path: 'sales/customers/:id', name: '客户详情', auth: true, element: <CustomerDetail /> },
  { path: 'sales/opportunities', name: '商机管理', auth: true, element: <Opportunities /> },
]
