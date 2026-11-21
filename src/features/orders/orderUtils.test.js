import assert from 'node:assert/strict'
import test from 'node:test'
import { reserveOrderStock } from './orderUtils.js'

test('reserves orange from the oldest lot and deducts matching box stock', () => {
  const stockLots = [
    {
      id: 'older',
      receivedAt: '2026-11-18',
      expiresAt: '2026-11-28',
      remainingKg: 12,
      remainingKgByGrade: { '4': 8 },
    },
    {
      id: 'newer',
      receivedAt: '2026-11-20',
      expiresAt: '2026-11-30',
      remainingKg: 20,
      remainingKgByGrade: { '4': 20 },
    },
  ]
  const items = [
    { grade: '4', quantity: 3, kgPerUnit: 3, boxStockKey: '3kg' },
    { grade: '4', quantity: 2, kgPerUnit: 1 },
  ]

  const result = reserveOrderStock(
    items,
    stockLots,
    { '4': 28 },
    { '3kg': 4 },
  )

  assert.equal(result.stockLots[0].remainingKgByGrade['4'], 0)
  assert.equal(result.stockLots[1].remainingKgByGrade['4'], 17)
  assert.equal(result.orangeKgStock['4'], 17)
  assert.equal(result.boxStock['3kg'], 1)
  assert.equal(stockLots[0].remainingKgByGrade['4'], 8)
})

test('rejects a dual-stock order when there are not enough empty boxes', () => {
  assert.throws(
    () =>
      reserveOrderStock(
        [{ grade: '4', quantity: 2, kgPerUnit: 3, boxStockKey: '3kg' }],
        [{ receivedAt: '2026-11-18', remainingKg: 20, remainingKgByGrade: { '4': 20 } }],
        { '4': 20 },
        { '3kg': 1 },
      ),
    /กล่อง 3kg คงเหลือไม่พอ/,
  )
})
