import assert from 'node:assert/strict'
import test from 'node:test'
import {
  reservationMatchesItems,
  validateCustomerPayload,
  validateOrderPayload,
  validateReceivingPayload,
  validateStockReservation,
} from '../src/erpValidation.js'

test('validates customer creation fields and rejects incomplete payloads', () => {
  assert.equal(
    validateCustomerPayload({ name: 'ลูกค้า', phone: '0800000000', address: 'กรุงเทพฯ' }),
    null,
  )
  assert.match(validateCustomerPayload({ name: ' ', phone: '', address: '' }), /ระบุชื่อ/)
})

test('requires a stock ledger that exactly matches order items', () => {
  const items = [
    { grade: '4', quantity: 2, kgPerUnit: 1 },
    { grade: '4', quantity: 1, kgPerUnit: 3, boxStockKey: '3kg' },
  ]
  const reservation = {
    lotAllocations: [{ grade: '4', lotId: 'LOT-1', quantityKg: 5 }],
    boxAllocations: [{ boxType: '3kg', quantity: 1 }],
  }

  assert.equal(validateStockReservation(reservation), null)
  assert.equal(reservationMatchesItems(items, reservation), true)
  assert.equal(
    reservationMatchesItems(items, {
      ...reservation,
      boxAllocations: [{ boxType: '3kg', quantity: 2 }],
    }),
    false,
  )
})

test('accepts valid order and receiving payloads and rejects mismatched totals', () => {
  const order = {
    id: 'ORD-1',
    customerId: 'CUS-1',
    customer: 'ลูกค้า',
    channel: 'The Mall',
    date: '2026-11-23',
    deliveryDate: '2026-11-24',
    totalAmount: 100,
    items: [{ name: 'ส้ม', grade: '4', quantity: 2, kgPerUnit: 1, unitPrice: 50 }],
    stockReservation: {
      lotAllocations: [{ grade: '4', lotId: 'LOT-1', quantityKg: 2 }],
      boxAllocations: [],
    },
  }
  const receiving = {
    source: 'แผงนอก',
    receivedAt: '2026-11-23',
    expiresAt: '2026-12-03',
    receivedKg: 3,
    remainingKgByGrade: { '3': 1, '4': 2 },
    costByGrade: { '3': 10, '4': 12 },
    basketCount: 2,
  }

  assert.equal(validateOrderPayload(order), null)
  assert.equal(validateReceivingPayload(receiving), null)
  assert.match(
    validateReceivingPayload({ ...receiving, receivedKg: 4 }),
    /ยอดรับรวมไม่ตรง/,
  )
})
