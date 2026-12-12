import { enterpriseModules } from './modules'
import { enterpriseProduct } from './product'

test('enterprise mounts only the control-plane module named by the product contract', () => {
  expect(enterpriseModules.modules.map((module) => module.id)).toEqual([...enterpriseProduct.modules])
  expect(enterpriseProduct.modules).toEqual(['administration'])
  expect(enterpriseProduct.invariants).toEqual(['tenant', 'review', 'audit'])
  const paths = enterpriseModules.routes.map((route) => route.handle?.routePath)
  expect(paths).toContain('/architecture/control-plane')
  expect(paths).not.toContain('/ai-workbench')
  expect(paths).not.toContain('/chatgpt')
  expect(paths).not.toContain('/chat')
})
