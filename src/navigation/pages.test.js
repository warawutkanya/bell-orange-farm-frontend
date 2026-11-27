import assert from 'node:assert/strict'
import test from 'node:test'
import { appPages, canAccessPage, homePathByRole, roles } from './pages.js'

test('defines all 19 pages and gives each role a distinct valid landing route', () => {
  assert.equal(appPages.length, 19)
  assert.equal(new Set(Object.values(homePathByRole)).size, roles.length)

  for (const role of roles) {
    const homePage = appPages.find((page) => page.path === homePathByRole[role])
    assert.ok(homePage)
    assert.equal(canAccessPage(role, homePage), true)
  }

  assert.deepEqual(homePathByRole, {
    admin: '/finance/sales',
    order_taker: '/orders/intake',
    staff: '/monitor/tv',
  })
})

test('enforces role-based access for each page', () => {
  const financePage = appPages.find((page) => page.path === '/finance/apar')
  const customersPage = appPages.find((page) => page.path === '/system/customers')
  const intakePage = appPages.find((page) => page.path === '/orders/intake')
  const tvPage = appPages.find((page) => page.path === '/monitor/tv')
  const packingPage = appPages.find((page) => page.path === '/monitor/packing')
  const transferPage = appPages.find((page) => page.path === '/orders/transfer')
  const archivePage = appPages.find((page) => page.path === '/orders/archive')
  const stockPage = appPages.find((page) => page.path === '/warehouse/stock')
  const receivingPage = appPages.find((page) => page.path === '/warehouse/receiving')
  const settingsPage = appPages.find((page) => page.path === '/system/settings')

  assert.equal(canAccessPage('admin', financePage), true)
  assert.equal(canAccessPage('admin', archivePage), true)
  assert.equal(canAccessPage('admin', receivingPage), true)
  assert.equal(canAccessPage('admin', settingsPage), true)
  assert.equal(canAccessPage('order_taker', intakePage), true)
  assert.equal(canAccessPage('order_taker', packingPage), true)
  assert.equal(canAccessPage('order_taker', customersPage), true)
  assert.equal(canAccessPage('order_taker', financePage), false)
  assert.equal(canAccessPage('order_taker', archivePage), false)
  assert.equal(canAccessPage('order_taker', transferPage), false)
  assert.equal(canAccessPage('order_taker', receivingPage), false)
  assert.equal(canAccessPage('order_taker', settingsPage), false)
  assert.equal(canAccessPage('order_taker', stockPage), true)
  assert.equal(canAccessPage('staff', tvPage), true)
  assert.equal(canAccessPage('staff', transferPage), true)
  assert.equal(canAccessPage('staff', customersPage), false)
  assert.equal(canAccessPage('staff', financePage), false)
  assert.equal(canAccessPage('staff', archivePage), false)
  assert.equal(canAccessPage('staff', receivingPage), false)
  assert.equal(canAccessPage('staff', settingsPage), false)
  assert.equal(canAccessPage('staff', stockPage), true)
  assert.equal(canAccessPage('unknown', appPages[0]), false)
})
