import assert from 'node:assert/strict'
import test from 'node:test'
import { applyOrderTotalsDelta } from './customerOrderTotals.js'

test('editing an order adjusts lifetime sales by the bill amount difference', () => {
  const customers = [
    { id: 'CUS-1', lifetimeOrders: 3, lifetimeSales: 1066 },
    { id: 'CUS-2', lifetimeOrders: 1, lifetimeSales: 50 },
  ]
  const previousOrder = { customerId: 'CUS-1', totalAmount: 380, status: 'sent' }
  const updatedOrder = { ...previousOrder, totalAmount: 342 }

  assert.deepEqual(
    applyOrderTotalsDelta(customers, previousOrder, updatedOrder),
    [
      { id: 'CUS-1', lifetimeOrders: 3, lifetimeSales: 1028 },
      { id: 'CUS-2', lifetimeOrders: 1, lifetimeSales: 50 },
    ],
  )
})

test('reassigning an order moves its lifetime totals to the new customer', () => {
  const customers = [
    { id: 'CUS-1', lifetimeOrders: 1, lifetimeSales: 100 },
    { id: 'CUS-2', lifetimeOrders: 0, lifetimeSales: 0 },
  ]

  assert.deepEqual(
    applyOrderTotalsDelta(
      customers,
      { customerId: 'CUS-1', totalAmount: 100, status: 'sent' },
      { customerId: 'CUS-2', totalAmount: 120, status: 'sent' },
    ),
    [
      { id: 'CUS-1', lifetimeOrders: 0, lifetimeSales: 0 },
      { id: 'CUS-2', lifetimeOrders: 1, lifetimeSales: 120 },
    ],
  )
})
