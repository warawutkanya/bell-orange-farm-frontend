import assert from 'node:assert/strict'
import test from 'node:test'
import { getBasketTrackingRows } from './basketTracking.js'

test('tracks basket balances by customer and bill and reconciles returns linked to a bill', () => {
  const rows = getBasketTrackingRows(
    [
      { id: 'ORD-1', customerId: 'CUS-1', customer: 'Customer', basketCount: 6, date: '2026-11-20' },
      { id: 'ORD-2', customerId: 'CUS-1', customer: 'Customer', basketCount: 4, date: '2026-11-21' },
    ],
    [{ customerId: 'CUS-1', customer: 'Customer', quantityOutstanding: 8 }],
    [{ type: 'return', orderId: 'ORD-1', quantity: 2 }],
  )

  assert.deepEqual(
    rows.map(({ orderId, quantityOutstanding }) => ({ orderId, quantityOutstanding })),
    [
      { orderId: 'ORD-1', quantityOutstanding: 4 },
      { orderId: 'ORD-2', quantityOutstanding: 4 },
    ],
  )
})

test('shows aggregate balances without a matching bill as an unlinked balance', () => {
  const rows = getBasketTrackingRows(
    [],
    [{ customerId: 'TRUCK', customer: 'รถสวน', quantityOutstanding: 7 }],
    [],
  )

  assert.deepEqual(rows, [{
    id: 'unlinked:TRUCK',
    orderId: null,
    customerId: 'TRUCK',
    customer: 'รถสวน',
    quantityOutstanding: 7,
    lastMovement: '',
  }])
})

test('reconciles legacy returns without bill references against the oldest outstanding bills', () => {
  const rows = getBasketTrackingRows(
    [
      { id: 'ORD-1', customerId: 'CUS-1', customer: 'Customer', basketCount: 6, date: '2026-11-20' },
      { id: 'ORD-2', customerId: 'CUS-1', customer: 'Customer', basketCount: 4, date: '2026-11-21' },
    ],
    [{ customerId: 'CUS-1', customer: 'Customer', quantityOutstanding: 7 }],
    [{ type: 'return', quantity: 3 }],
  )

  assert.deepEqual(
    rows.map(({ orderId, quantityOutstanding }) => ({ orderId, quantityOutstanding })),
    [
      { orderId: 'ORD-1', quantityOutstanding: 3 },
      { orderId: 'ORD-2', quantityOutstanding: 4 },
    ],
  )
})
