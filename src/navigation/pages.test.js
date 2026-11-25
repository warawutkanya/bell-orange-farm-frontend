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

test('temporarily allows every valid role to access every frontend page', () => {
  for (const role of roles) {
    for (const page of appPages) {
      assert.equal(canAccessPage(role, page), true)
    }
  }
  assert.equal(canAccessPage('unknown', appPages[0]), false)
})
