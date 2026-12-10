import assert from 'node:assert/strict'
import test from 'node:test'
import { createInitialData } from '../../src/context/orangeFarmInitialData.js'
import { syncFarmStateTables } from '../src/db/farmStateRepository.js'

test('projects the saved state into transactional ERP tables', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }

  const state = createInitialData()
  state.orders[0].createdByUsername = 'warawut'
  await syncFarmStateTables(connection, state)

  const orders = statements.filter(({ query }) => query.startsWith('INSERT INTO orders'))
  const orderItems = statements.filter(({ query }) => query.startsWith('INSERT INTO order_items'))
  const reservations = statements.filter(({ query }) =>
    query.startsWith('INSERT INTO stock_reservations'),
  )

  assert.equal(orders.length, 5)
  assert.equal(orders[0].values.length, 36)
  assert.match(orders[0].query, /created_by_username/)
  assert.equal(orders[0].values[6], 'warawut')
  assert.match(orders[0].query, /payment_slip_available/)
  assert.equal(orders[0].values[28], 0)
  assert.ok(orderItems.length > 0)
  assert.ok(reservations.length > 0)
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO customers')))
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO stock_lots')))
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO system_settings')))
})

test('persists orchard basket movements and their audit entry with matching SQL values', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const state = createInitialData()
  const movement = {
    id: 'BM-20261210-1001',
    basketId: 'basket_green',
    basketName: 'ตะกร้าเขียว',
    type: 'in',
    category: 'receive_orchard',
    lotNo: 'LOT-20261210-01',
    referenceId: 'LOT-20261210-01',
    operatorUserId: 'admin',
    operatorName: 'Admin',
    quantity: 5,
    quantityBefore: 0,
    quantityAfter: 5,
    reason: 'รับตะกร้ามาพร้อมส้ม',
    timestamp: '2026-12-10T08:00:00.000Z',
    occurredAt: '2026-12-10T08:00:00.000Z',
    date: '2026-12-10',
  }
  state.basketMovements = [movement]
  state.auditLogs = [{
    id: movement.id,
    type: 'basket_movement',
    timestamp: movement.timestamp,
    reason: movement.reason,
    auditorName: movement.operatorName,
  }]

  await syncFarmStateTables(connection, state)

  const movementInsert = statements.find(({ query }) =>
    query.startsWith('INSERT INTO basket_movements'),
  )
  const auditInsert = statements.find(({ query }) =>
    query.startsWith('INSERT IGNORE INTO audit_logs'),
  )
  assert.ok(movementInsert)
  assert.equal((movementInsert.query.match(/\?/g) || []).length, movementInsert.values.length)
  assert.equal(movementInsert.values.length, 21)
  assert.equal(movementInsert.values[0], movement.id)
  assert.ok(auditInsert)
  assert.equal(auditInsert.values[0], movement.id)
  assert.equal(auditInsert.values[12], JSON.stringify(state.auditLogs[0]))
})
