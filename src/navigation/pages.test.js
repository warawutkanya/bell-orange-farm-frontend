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

test('enforces role-based access for each page', () => {
  const financePage = appPages.find((page) => page.path === '/finance/apar')
  const customersPage = appPages.find((page) => page.path === '/system/customers')
  const intakePage = appPages.find((page) => page.path === '/orders/intake')
  const tvPage = appPages.find((page) => page.path === '/monitor/tv')

  assert.equal(canAccessPage('admin', financePage), true)
  assert.equal(canAccessPage('order_taker', intakePage), true)
  assert.equal(canAccessPage('order_taker', customersPage), true)
  assert.equal(canAccessPage('order_taker', financePage), false)
  assert.equal(canAccessPage('staff', tvPage), true)
  assert.equal(canAccessPage('staff', customersPage), false)
  assert.equal(canAccessPage('staff', financePage), false)
  assert.equal(canAccessPage('unknown', appPages[0]), false)
})
