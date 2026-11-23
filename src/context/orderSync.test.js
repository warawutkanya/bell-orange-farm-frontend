import assert from 'node:assert/strict'
import test from 'node:test'
import { applyOrderBroadcast } from './orderSync.js'

test('applies created, status-changed and cancelled order broadcasts idempotently', () => {
  const initialOrders = [{ id: 'ORD-1', status: 'packing' }]
  const created = { type: 'ORDER_CREATED', order: { id: 'ORD-2', status: 'packing' } }
  const statusChanged = {
    type: 'ORDER_STATUS_CHANGED',
    order: { id: 'ORD-1', status: 'ready' },
  }
  const cancelled = {
    type: 'ORDER_CANCELLED',
    order: { id: 'ORD-2', status: 'cancelled' },
  }

  const afterCreate = applyOrderBroadcast(initialOrders, created)
  assert.equal(applyOrderBroadcast(afterCreate, created).length, 2)

  const afterStatus = applyOrderBroadcast(afterCreate, statusChanged)
  assert.equal(afterStatus.find((order) => order.id === 'ORD-1').status, 'ready')

  const afterCancel = applyOrderBroadcast(afterStatus, cancelled)
  assert.equal(afterCancel.find((order) => order.id === 'ORD-2').status, 'cancelled')
  assert.equal(initialOrders[0].status, 'packing')
})

test('ignores malformed and unrelated broadcasts', () => {
  const orders = [{ id: 'ORD-1', status: 'packing' }]

  assert.equal(applyOrderBroadcast(orders, { type: 'UNKNOWN' }), orders)
  assert.equal(applyOrderBroadcast(orders, { type: 'ORDER_CREATED', order: {} }), orders)
})
