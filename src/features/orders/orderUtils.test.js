import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateBoxCost,
  replaceReservedOrderStock,
  reserveOrderStock,
  restoreReservedOrderStock,
} from './orderUtils.js'

test('reserves orange from the oldest lot and deducts matching box stock', () => {
  const stockLots = [
    {
      id: 'older',
      receivedAt: '2026-11-18',
      expiresAt: '2026-11-28',
      remainingKg: 12,
      remainingKgByGrade: { '4': 8 },
      costPerKg: 10,
    },
    {
      id: 'newer',
      receivedAt: '2026-11-20',
      expiresAt: '2026-11-30',
      remainingKg: 20,
      remainingKgByGrade: { '4': 20 },
      costPerKg: 20,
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
  assert.equal(result.costOfGoods, 140)
  assert.deepEqual(result.stockReservation.lotAllocations, [
    { grade: '4', lotId: 'older', quantityKg: 8 },
    { grade: '4', lotId: 'newer', quantityKg: 3 },
  ])
  assert.deepEqual(result.stockReservation.boxAllocations, [
    { boxType: '3kg', quantity: 3 },
  ])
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

test('reserves mixed-grade box contents across grades and records lot costs', () => {
  const result = reserveOrderStock(
    [{
      quantity: 1,
      kgPerUnit: 4,
      gradeAllocations: { '3': 1, '4': 1 },
      boxStockKey: 'mixed',
    }],
    [{
      receivedAt: '2026-11-18',
      expiresAt: '2026-11-28',
      remainingKg: 4,
      remainingKgByGrade: { '3': 2, '4': 2 },
      costByGrade: { '3': 10, '4': 20 },
    }],
    { '3': 2, '4': 2 },
    { mixed: 1 },
  )

  assert.equal(result.orangeKgStock['3'], 0)
  assert.equal(result.orangeKgStock['4'], 0)
  assert.equal(result.boxStock.mixed, 0)
  assert.equal(result.costOfGoods, 60)
})

test('restores cancelled order stock to its original lots and box types', () => {
  const stockLots = [
    {
      id: 'lot-1',
      remainingKg: 4,
      remainingKgByGrade: { '4': 4 },
    },
  ]
  const order = {
    stockReservation: {
      lotAllocations: [{ grade: '4', lotId: 'lot-1', quantityKg: 3 }],
      boxAllocations: [{ boxType: '3kg', quantity: 1 }],
    },
  }

  const result = restoreReservedOrderStock(
    order,
    stockLots,
    { '4': 4 },
    { '3kg': 2 },
  )

  assert.equal(result.stockLots[0].remainingKg, 7)
  assert.equal(result.stockLots[0].remainingKgByGrade['4'], 7)
  assert.equal(result.orangeKgStock['4'], 7)
  assert.equal(result.boxStock['3kg'], 3)
  assert.equal(stockLots[0].remainingKg, 4)
})

test('rebalances edited order stock by restoring its old reservation before reserving new items', () => {
  const result = replaceReservedOrderStock(
    {
      stockReservation: {
        lotAllocations: [{ grade: '4', lotId: 'lot-1', quantityKg: 3 }],
        boxAllocations: [{ boxType: '3kg', quantity: 1 }],
      },
    },
    [{ grade: '4', quantity: 1, kgPerUnit: 5, boxStockKey: '3kg' }],
    [{ id: 'lot-1', remainingKg: 7, remainingKgByGrade: { '4': 7 }, receivedAt: '2026-11-18' }],
    { '4': 7 },
    { '3kg': 1 },
  )

  assert.equal(result.orangeKgStock['4'], 5)
  assert.equal(result.stockLots[0].remainingKgByGrade['4'], 5)
  assert.equal(result.boxStock['3kg'], 1)
  assert.equal(result.stockReservation.lotAllocations[0].quantityKg, 5)
  assert.equal(result.stockReservation.boxAllocations[0].quantity, 1)
})

test('refuses to restore a reservation when its source lot no longer exists', () => {
  assert.throws(
    () =>
      restoreReservedOrderStock(
        {
          stockReservation: {
            lotAllocations: [{ grade: '4', lotId: 'missing', quantityKg: 1 }],
            boxAllocations: [],
          },
        },
        [],
        { '4': 0 },
        {},
      ),
    /ไม่พบล็อต missing/,
  )
})

test('calculates packaging cost from box quantities and master data', () => {
  assert.equal(
    calculateBoxCost(
      [
        { quantity: 2, boxStockKey: '3kg' },
        { quantity: 1, boxStockKey: '5kg' },
        { quantity: 3 },
      ],
      { '3kg': 12, '5kg': 16 },
    ),
    40,
  )
})
