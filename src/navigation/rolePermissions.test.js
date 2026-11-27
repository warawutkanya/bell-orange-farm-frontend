import assert from 'node:assert/strict'
import test from 'node:test'
import {
  adminAndStaffRoles,
  adminRoles,
  hasRole,
  requireRole,
} from './rolePermissions.js'

test('allows only the configured roles to perform restricted actions', () => {
  assert.equal(hasRole('admin', adminRoles), true)
  assert.equal(hasRole('staff', adminRoles), false)
  assert.equal(hasRole('staff', adminAndStaffRoles), true)
  assert.equal(hasRole('order_taker', adminAndStaffRoles), false)
})

test('blocks unauthorized actions and reports the denial', () => {
  const notifications = []

  assert.equal(
    requireRole('order_taker', adminRoles, (message) => notifications.push(message)),
    false,
  )
  assert.deepEqual(notifications, ['คุณไม่มีสิทธิ์ดำเนินการนี้'])
})
