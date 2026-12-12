import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyOrderBroadcast,
  rebasePendingOrderStatuses,
} from './orderSync.js'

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

test('reapplies a pending status after another device updates unrelated state', () => {
  const latestData = {
    orders: [{ id: 'ORD-1', status: 'ready' }],
    products: [{ id: 'PRODUCT-2' }],
  }
  const pendingStatuses = new Map([
    ['ORD-1', { previousStatus: 'ready', status: 'sent' }],
  ])

  const result = rebasePendingOrderStatuses(latestData, pendingStatuses)

  assert.equal(result.data.orders[0].status, 'sent')
  assert.deepEqual(result.data.products, latestData.products)
  assert.equal(result.hasPendingStatuses, true)
})

test('does not overwrite a status that was changed remotely', () => {
  const latestData = { orders: [{ id: 'ORD-1', status: 'packing' }] }
  const pendingStatuses = new Map([
    ['ORD-1', { previousStatus: 'ready', status: 'sent' }],
  ])

  const result = rebasePendingOrderStatuses(latestData, pendingStatuses)

  assert.equal(result.data, latestData)
  assert.equal(result.hasPendingStatuses, false)
  assert.equal(pendingStatuses.size, 0)
})

test('clears a pending status when the order was removed remotely', () => {
  const latestData = { orders: [] }
  const pendingStatuses = new Map([
    ['ORD-1', { previousStatus: 'ready', status: 'sent' }],
  ])

  const result = rebasePendingOrderStatuses(latestData, pendingStatuses)

  assert.equal(result.data, latestData)
  assert.equal(result.hasPendingStatuses, false)
  assert.equal(result.supersededStatuses, true)
})
