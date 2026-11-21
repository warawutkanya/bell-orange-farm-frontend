import assert from 'node:assert/strict'
import test from 'node:test'
import { appPages, canAccessPage, homePathByRole, roles } from './pages.js'

test('defines all 19 pages and valid landing routes', () => {
  assert.equal(appPages.length, 19)

  for (const role of roles) {
    const homePage = appPages.find((page) => page.path === homePathByRole[role])
    assert.ok(homePage)
    assert.equal(canAccessPage(role, homePage), true)
  }
})

test('limits each role to its permitted work categories', () => {
  const pageAt = (path) => appPages.find((page) => page.path === path)

  assert.equal(canAccessPage('admin', pageAt('/finance/sales')), true)
  assert.equal(canAccessPage('order_taker', pageAt('/orders/intake')), true)
  assert.equal(canAccessPage('order_taker', pageAt('/system/settings')), true)
  assert.equal(canAccessPage('order_taker', pageAt('/products/catalog')), false)
  assert.equal(canAccessPage('staff', pageAt('/warehouse/stock')), true)
  assert.equal(canAccessPage('staff', pageAt('/system/customers')), false)
})
