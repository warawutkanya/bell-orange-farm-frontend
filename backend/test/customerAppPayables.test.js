import assert from 'node:assert/strict'
import test from 'node:test'
import {
  mapDatabaseCreditOrder,
  mergeDatabasePayables,
} from '../src/services/customerAppPayables.js'

test('merges database payables into the app customer state without duplicating existing AP entries', () => {
  const result = mergeDatabasePayables({
    apManualRecords: [{
      id: 'AP-EXISTING',
      creditorName: 'Existing supplier',
      totalAmount: 300,
    }],
    stockLots: [],
  }, [{
    payable_id: 'AP-EXISTING',
    supplier: 'Existing supplier',
    amount: 300,
    payable_date: '2026-12-01',
  }, {
    payable_id: 'AP-DATABASE',
    payable_type: 'ผลส้ม',
    supplier: 'DB supplier',
    description: 'Orange lot invoice',
    amount: 1250,
    payable_date: new Date('2026-12-02T00:00:00.000Z'),
    due_date: '2026-12-10',
    paid: 0,
  }])

  assert.equal(result.apManualRecords.length, 2)
  assert.deepEqual(result.apManualRecords[1], {
    id: 'AP-DATABASE',
    type: 'ผลส้ม',
    createdDate: '2026-12-02',
    creditorName: 'DB supplier',
    description: 'Orange lot invoice',
    totalAmount: 1250,
    paidAmount: 0,
    creditDays: 0,
    dueDate: '2026-12-10',
    status: 'unpaid',
    lastPaidDate: '',
    payments: [],
  })
})

test('does not duplicate a database payable already represented by a credit stock lot', () => {
  const result = mergeDatabasePayables({
    stockLots: [{
      id: 'LOT-1',
      lotNo: 'LOT-1',
      isCreditPayable: true,
    }],
  }, [{
    payable_id: 'AP-LOT-1',
    description: 'Payment for LOT-1',
    amount: 100,
  }])

  assert.equal(Object.hasOwn(result, 'apManualRecords'), false)
})

test('maps normalized database credit orders into the AR page format only', () => {
  const order = mapDatabaseCreditOrder({
    id: 'OR-DB-1',
    customer: 'DB customer',
    customerPhone: '0800000000',
    customerAddress: 'Test address',
    channel: 'general',
    date: '2026-12-01',
    deliveryDate: '2026-12-02',
    dueDate: '2026-12-09',
    paymentMethod: 'credit',
    paymentStatus: 'credit',
    totalAmount: 450,
    subtotal: 430,
    discount: 0,
    deliveryFee: 20,
    items: [{ name: 'Orange box', quantity: 1, unitPrice: 430, unit: 'กล่อง' }],
  })

  assert.equal(order.isCreditOrder, true)
  assert.equal(order.paymentStatus, 'unpaid')
  assert.equal(order.customerName, 'DB customer')
  assert.equal(order.creditDays, 7)
  assert.deepEqual(order.items[0], {
    name: 'Orange box',
    quantity: 1,
    unitPrice: 430,
    unit: 'กล่อง',
    label: 'Orange box',
    qty: 1,
    kgDeductPerUnit: 0,
    boxId: '',
  })
  assert.equal(mapDatabaseCreditOrder({ ...order, paymentMethod: 'cash', isCreditOrder: false }), null)
  assert.equal(mapDatabaseCreditOrder({ ...order, channel: 'pos' }), null)
})
