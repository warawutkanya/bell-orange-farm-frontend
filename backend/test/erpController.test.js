import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createErpController,
  updateStockForReservation,
} from '../src/controllers/erpController.js'
import { orderEventTypes } from '../src/events/orangeEvents.js'

function createInventoryConnection() {
  const state = {
    lot: {
      lot_id: 'LOT-1',
      remaining_kg: 8,
      remaining_kg_by_grade: { '4': 8 },
      cost_per_kg: 12,
      cost_by_grade: null,
    },
    box: { box_type: '3kg', quantity: 3, unit_cost: 10 },
  }
  const connection = {
    async execute(query, parameters) {
      if (query.startsWith('SELECT lot_id')) {
        return [[{ ...state.lot }]]
      }
      if (query.startsWith('UPDATE stock_lots')) {
        state.lot.remaining_kg = parameters[0]
        state.lot.remaining_kg_by_grade = JSON.parse(parameters[1])
        return [{ affectedRows: 1 }]
      }
      if (query.startsWith('SELECT box_type')) {
        return [[{ ...state.box }]]
      }
      if (query.startsWith('UPDATE inventory_boxes')) {
        state.box.quantity = parameters[0]
        return [{ affectedRows: 1 }]
      }
      throw new Error(`Unexpected SQL in test: ${query}`)
    },
  }
  return { connection, state }
}

test('reserves and restores lot and box stock from the saved ledger', async () => {
  const { connection, state } = createInventoryConnection()
  const reservation = {
    lotAllocations: [{ lotId: 'LOT-1', grade: '4', quantityKg: 3 }],
    boxAllocations: [{ boxType: '3kg', quantity: 1 }],
  }

  const costs = await updateStockForReservation(connection, reservation, -1)
  assert.deepEqual(costs, { costOfGoods: 36, boxCostOfGoods: 10 })
  assert.equal(state.lot.remaining_kg, 5)
  assert.equal(state.lot.remaining_kg_by_grade['4'], 5)
  assert.equal(state.box.quantity, 2)

  await updateStockForReservation(connection, reservation, 1)
  assert.equal(state.lot.remaining_kg, 8)
  assert.equal(state.lot.remaining_kg_by_grade['4'], 8)
  assert.equal(state.box.quantity, 3)
})

test('does not silently consume stock when the source lot is short', async () => {
  const { connection, state } = createInventoryConnection()
  const reservation = {
    lotAllocations: [{ lotId: 'LOT-1', grade: '4', quantityKg: 9 }],
    boxAllocations: [],
  }

  await assert.rejects(
    updateStockForReservation(connection, reservation, -1),
    { status: 409 },
  )
  assert.equal(state.lot.remaining_kg, 8)
})

test('rejects invalid order requests before acquiring a database connection', async () => {
  let connectionRequested = false
  const controller = createErpController(
    {
      getConnection: async () => {
        connectionRequested = true
        throw new Error('Database should not be used for invalid input')
      },
    },
    { emit() {} },
  )
  const response = {
    statusCode: 0,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  await controller.createOrder({ body: {} }, response, (error) => {
    throw error
  })

  assert.equal(response.statusCode, 400)
  assert.equal(connectionRequested, false)
  assert.equal(typeof response.body.error, 'string')
})

test('defines the three order event names consumed by WebSocket clients', () => {
  assert.deepEqual(Object.values(orderEventTypes), [
    'ORDER_CREATED',
    'ORDER_STATUS_CHANGED',
    'ORDER_CANCELLED',
  ])
})
