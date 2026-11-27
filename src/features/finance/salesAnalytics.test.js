import assert from 'node:assert/strict'
import test from 'node:test'
import { getCashBasisRevenue } from './salesAnalytics.js'

test('recognizes collected cash, paid AR net of resolved reductions, and deposits only', () => {
  const claims = [
    {
      orderId: 'AR-1',
      status: 'resolved',
      resolution: 'reduce_ar',
      resolutionAmount: 10,
    },
    {
      orderId: 'AR-1',
      status: 'pending',
      resolution: 'reduce_ar',
      resolutionAmount: 20,
    },
  ]

  assert.equal(
    getCashBasisRevenue(
      { id: 'CASH-1', totalAmount: 342, paymentMethod: 'cash', paymentStatus: 'paid' },
      claims,
    ),
    342,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'AR-1', totalAmount: 256, paymentMethod: 'credit', paymentStatus: 'paid' },
      claims,
    ),
    246,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'PRE-1', totalAmount: 430, paymentMethod: 'credit', paymentStatus: 'deposit', deposit: 100 },
      claims,
    ),
    100,
  )
})

test('does not recognize unpaid, cancelled, or over-reduced orders as sales', () => {
  assert.equal(
    getCashBasisRevenue(
      { id: 'AR-1', totalAmount: 256, paymentMethod: 'credit', paymentStatus: 'credit' },
    ),
    0,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'PRE-1', totalAmount: 430, paymentMethod: 'credit', paymentStatus: 'credit', deposit: 100 },
    ),
    0,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'AR-2', totalAmount: 10, paymentMethod: 'credit', paymentStatus: 'paid' },
      [{ orderId: 'AR-2', status: 'resolved', resolution: 'reduce_ar', resolutionAmount: 12 }],
    ),
    0,
  )
})
