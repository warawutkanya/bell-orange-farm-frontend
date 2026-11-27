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

  await syncFarmStateTables(connection, createInitialData())

  const orders = statements.filter(({ query }) => query.startsWith('INSERT INTO orders'))
  const orderItems = statements.filter(({ query }) => query.startsWith('INSERT INTO order_items'))
  const reservations = statements.filter(({ query }) =>
    query.startsWith('INSERT INTO stock_reservations'),
  )

  assert.equal(orders.length, 5)
  assert.equal(orders[0].values.length, 34)
  assert.ok(orderItems.length > 0)
  assert.ok(reservations.length > 0)
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO customers')))
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO stock_lots')))
  assert.ok(statements.some(({ query }) => query.startsWith('INSERT INTO system_settings')))
})
