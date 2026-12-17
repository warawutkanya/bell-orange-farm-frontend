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

test('differential sync skips unchanged projections and updates only the changed record', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  await syncFarmStateTables(connection, previousState, previousState)
  assert.deepEqual(statements, [])

  const nextState = structuredClone(previousState)
  nextState.customers[0].name = 'Updated customer name'
  await syncFarmStateTables(connection, nextState, previousState)

  assert.equal(statements.length, 1)
  assert.match(statements[0].query, /^UPDATE customers SET name = \?/)
  assert.equal(statements[0].values[0], 'Updated customer name')
  assert.equal(statements[0].values.at(-1), previousState.customers[0].id)
  assert.equal(statements.some(({ query }) => /^DELETE FROM \w+$/.test(query)), false)
})

test('differential sync batches inserts and applies multiple updates and deletes by key', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const template = previousState.customers[0]
  previousState.customers.push(
    { ...structuredClone(template), id: 'CUS-REMOVED-1', phone: '080-000-2001' },
    { ...structuredClone(template), id: 'CUS-REMOVED-2', phone: '080-000-2002' },
  )
  const nextState = structuredClone(previousState)
  nextState.customers[0].name = 'Updated customer in mixed sync'
  nextState.customers = nextState.customers.filter((customer) =>
    !customer.id.startsWith('CUS-REMOVED-'),
  )
  nextState.customers.push(
    { ...structuredClone(template), id: 'CUS-ADDED-1', phone: '080-000-3001' },
    { ...structuredClone(template), id: 'CUS-ADDED-2', phone: '080-000-3002' },
  )

  await syncFarmStateTables(connection, nextState, previousState)

  assert.deepEqual(
    statements.filter(({ query }) => query.startsWith('DELETE FROM customers')),
    [
      { query: 'DELETE FROM customers WHERE customer_id = ?', values: ['CUS-REMOVED-1'] },
      { query: 'DELETE FROM customers WHERE customer_id = ?', values: ['CUS-REMOVED-2'] },
    ],
  )
  assert.equal(
    statements.filter(({ query }) => query.startsWith('UPDATE customers SET name = ?')).length,
    1,
  )
  const customerInsertBatches = statements.filter(({ query }) =>
    query.startsWith('INSERT INTO customers'),
  )
  assert.equal(customerInsertBatches.length, 1)
  assert.equal((customerInsertBatches[0].query.match(/\(\?/g) || []).length, 2)
  assert.deepEqual(customerInsertBatches[0].values.filter((value) =>
    ['CUS-ADDED-1', 'CUS-ADDED-2'].includes(value),
  ), ['CUS-ADDED-1', 'CUS-ADDED-2'])
})

test('differential sync deletes the final records when a collection becomes empty', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const nextState = structuredClone(previousState)
  nextState.customers = []

  await syncFarmStateTables(connection, nextState, previousState)

  assert.deepEqual(
    statements.filter(({ query }) => query.startsWith('DELETE FROM customers')),
    previousState.customers.map((customer) => ({
      query: 'DELETE FROM customers WHERE customer_id = ?',
      values: [customer.id],
    })),
  )
  assert.equal(statements.some(({ query }) => query === 'DELETE FROM customers'), false)
})

test('differential sync inserts new audit events once and deletes only removed records', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const nextState = structuredClone(previousState)
  const removedCustomer = nextState.customers.pop()
  const auditEntry = {
    id: 'AUD-DIFF-1',
    action: 'customer_updated',
    entityType: 'customer',
    entityId: 'CUS-DIFF-1',
  }
  nextState.auditLogs.push(auditEntry)

  await syncFarmStateTables(connection, nextState, previousState)

  const deletes = statements.filter(({ query }) => query.startsWith('DELETE FROM'))
  const auditInserts = statements.filter(({ query }) =>
    query.startsWith('INSERT IGNORE INTO audit_logs'),
  )
  assert.deepEqual(deletes, [{
    query: 'DELETE FROM customers WHERE customer_id = ?',
    values: [removedCustomer.id],
  }])
  assert.equal(auditInserts.length, 1)
  assert.equal(auditInserts[0].values[0], auditEntry.id)
  assert.equal(statements.some(({ query }) => query === 'DELETE FROM audit_logs'), false)
})

test('differential sync stages unique-key changes before applying a valid customer swap', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const nextState = structuredClone(previousState)
  const [first, second] = nextState.customers
  const firstPhone = first.phone
  first.phone = second.phone
  second.phone = firstPhone

  await syncFarmStateTables(connection, nextState, previousState)

  const stagingUpdates = statements.filter(({ query, values }) =>
    query.startsWith('UPDATE customers SET phone = ? WHERE customer_id = ?') &&
    String(values[0]).startsWith('__ru_sync_'),
  )
  const finalUpdates = statements.filter(({ query }) =>
    query.startsWith('UPDATE customers SET phone = ?'),
  )
  assert.equal(stagingUpdates.length, 2)
  assert.equal(finalUpdates.length, 4)
  assert.ok(stagingUpdates.every(({ values }) => String(values[0]).startsWith('__ru_sync_')))
})

test('differential sync stages basket and receiving unique-key swaps', async () => {
  const scenarios = [
    {
      table: 'baskets',
      collection: 'baskets',
      key: 'customerId',
      rows: [
        { id: 'BASKET-SWAP-1', customerId: 'CUS-SWAP-1', customer: 'One', quantityOutstanding: 1 },
        { id: 'BASKET-SWAP-2', customerId: 'CUS-SWAP-2', customer: 'Two', quantityOutstanding: 2 },
      ],
    },
    {
      table: 'receiving_records',
      collection: 'receivingRecords',
      key: 'lotId',
      rows: [
        { id: 'RCV-SWAP-1', lotId: 'LOT-SWAP-1', date: '2026-12-17', receivedKg: 1 },
        { id: 'RCV-SWAP-2', lotId: 'LOT-SWAP-2', date: '2026-12-17', receivedKg: 2 },
      ],
    },
  ]

  for (const scenario of scenarios) {
    const statements = []
    const connection = {
      async execute(query, values = []) {
        statements.push({ query, values })
        return [{ affectedRows: 1 }]
      },
    }
    const previousState = createInitialData()
    previousState[scenario.collection] = structuredClone(scenario.rows)
    const nextState = structuredClone(previousState)
    const previousValue = nextState[scenario.collection][0][scenario.key]
    nextState[scenario.collection][0][scenario.key] =
      nextState[scenario.collection][1][scenario.key]
    nextState[scenario.collection][1][scenario.key] = previousValue

    await syncFarmStateTables(connection, nextState, previousState)

    const keyUpdates = statements.filter(({ query }) =>
      query.startsWith(`UPDATE ${scenario.table} SET ${scenario.key === 'customerId' ? 'customer_id' : 'lot_id'} = ?`),
    )
    assert.equal(keyUpdates.length, 4)
    assert.equal(keyUpdates.filter(({ values }) =>
      String(values[0]).startsWith('__ru_sync_'),
    ).length, 2)
  }
})

test('differential sync rebuilds reservations only for the order whose reservation changed', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const nextState = structuredClone(previousState)
  nextState.orders[0].stockReservation.lotAllocations[0].quantityKg += 1

  await syncFarmStateTables(connection, nextState, previousState)

  const reservationDeletes = statements.filter(({ query }) =>
    query === 'DELETE FROM stock_reservations WHERE order_id = ?',
  )
  const reservationInserts = statements.filter(({ query }) =>
    query.startsWith('INSERT INTO stock_reservations'),
  )
  assert.deepEqual(reservationDeletes, [{
    query: 'DELETE FROM stock_reservations WHERE order_id = ?',
    values: [previousState.orders[0].id],
  }])
  assert.equal(reservationInserts.length, 1)
  assert.equal(reservationInserts[0].values[1], previousState.orders[0].id)
  assert.equal(statements.some(({ query }) => /^DELETE FROM \w+$/.test(query)), false)
})

test('differential sync preserves reservations on status changes unless the order is cancelled', async () => {
  const statements = []
  const connection = {
    async execute(query, values = []) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const previousState = createInitialData()
  const nextState = structuredClone(previousState)
  nextState.orders[0].status = 'ready'

  await syncFarmStateTables(connection, nextState, previousState)

  assert.equal(statements.some(({ query }) =>
    query === 'DELETE FROM stock_reservations WHERE order_id = ?',
  ), false)
  assert.equal(statements.some(({ query }) =>
    query.startsWith('INSERT INTO stock_reservations'),
  ), false)

  statements.length = 0
  const cancelledState = structuredClone(previousState)
  cancelledState.orders[0].status = 'cancelled'
  await syncFarmStateTables(connection, cancelledState, previousState)

  assert.deepEqual(statements.filter(({ query }) =>
    query === 'DELETE FROM stock_reservations WHERE order_id = ?',
  ), [{
    query: 'DELETE FROM stock_reservations WHERE order_id = ?',
    values: [previousState.orders[0].id],
  }])
})
