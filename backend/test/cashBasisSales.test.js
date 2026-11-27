import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createCashBasisSalesReport,
  getCashBasisRevenue,
} from '../src/services/cashBasisSales.js'

test('counts only collected deposits and subtracts resolved AR reductions', () => {
  const claims = [
    { orderId: 'AR-1', status: 'resolved', resolution: 'reduce_ar', resolutionAmount: 10 },
    { orderId: 'AR-1', status: 'pending', resolution: 'reduce_ar', resolutionAmount: 30 },
  ]

  assert.equal(
    getCashBasisRevenue(
      { id: 'AR-1', totalAmount: 256, paymentMethod: 'credit', paymentStatus: 'paid' },
      claims,
    ),
    246,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'PRE-1', totalAmount: 430, paymentStatus: 'deposit', deposit: 100 },
      claims,
    ),
    100,
  )
  assert.equal(
    getCashBasisRevenue(
      { id: 'UNPAID', totalAmount: 430, paymentStatus: 'credit', deposit: 100 },
      claims,
    ),
    0,
  )
})

test('builds a report using cash-basis amounts and proportional deposit cost', () => {
  const report = createCashBasisSalesReport({
    orders: [
      {
        id: 'PRE-1',
        date: '2026-11-27',
        channel: 'TikTok',
        totalAmount: 200,
        deposit: 50,
        paymentStatus: 'deposit',
        costOfGoods: 80,
        boxCostOfGoods: 20,
      },
      {
        id: 'AR-1',
        date: '2026-11-27',
        channel: 'TikTok',
        totalAmount: 100,
        paymentMethod: 'credit',
        paymentStatus: 'credit',
      },
    ],
    claims: [],
  })

  assert.deepEqual(report, {
    revenue: 50,
    costOfGoods: 25,
    grossProfit: 25,
    orderCount: 1,
    byChannel: { TikTok: 50 },
    byDate: { '2026-11-27': 50 },
  })
})
