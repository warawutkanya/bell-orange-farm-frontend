import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createFarmStateView,
  prepareFarmStateMutation,
  validateFarmState,
  validateStateMutation,
} from '../src/controllers/farmStateController.js'

function createState() {
  return {
    orders: [],
    stockLots: [{
      id: 'LOT-1',
      source: 'สวนเราเอง',
      receivedKg: 10,
      remainingKg: 10,
      receivedKgByGrade: { '4': 10 },
      remainingKgByGrade: { '4': 10 },
    }],
    orangeKgStock: { '4': 10 },
    boxStock: { 'กล่อง 3 กก.': 4 },
    baskets: [],
    claims: [],
    transfers: [],
    receivingRecords: [],
    outboundRecords: [],
    basketMovements: [],
    auditLogs: [],
    refundHistory: [],
    payables: [],
    salesChannels: [],
    products: [],
    masterData: {},
    stockThresholds: {},
    harvestForecasts: [],
    users: [],
    customers: [],
  }
}

test('filters ERP snapshot reads by role while retaining staff transfer history', () => {
  const state = createState()
  state.payables = [{ id: 'AP-1' }]
  state.refundHistory = [{ id: 'REF-1' }]
  state.transfers = [{ id: 'TR-1' }]
  state.auditLogs = [
    { id: 'AUD-1', type: 'audit' },
    { id: 'AUD-2', type: 'transfer' },
  ]

  const orderTakerView = createFarmStateView(state, 'order_taker')
  const staffView = createFarmStateView(state, 'staff')
  const adminView = createFarmStateView(state, 'admin')

  assert.deepEqual(orderTakerView.payables, [])
  assert.deepEqual(orderTakerView.refundHistory, [])
  assert.deepEqual(orderTakerView.transfers, [])
  assert.deepEqual(orderTakerView.auditLogs, [])
  assert.deepEqual(staffView.payables, [])
  assert.deepEqual(staffView.transfers, state.transfers)
  assert.deepEqual(staffView.auditLogs, [{ id: 'AUD-2', type: 'transfer' }])
  assert.deepEqual(adminView.payables, state.payables)
  assert.deepEqual(adminView.auditLogs, state.auditLogs)
  assert.deepEqual(state.auditLogs, [
    { id: 'AUD-1', type: 'audit' },
    { id: 'AUD-2', type: 'transfer' },
  ])
})

test('preserves filtered collections when non-admin roles submit state updates', () => {
  const currentState = createState()
  currentState.products = [{ id: 'PRODUCT-1' }]
  currentState.payables = [{ id: 'AP-1' }]
  currentState.transfers = [{ id: 'TR-1' }]
  currentState.auditLogs = [
    { id: 'AUD-1', type: 'audit' },
    { id: 'AUD-2', type: 'transfer' },
  ]

  const staffSubmission = createFarmStateView(currentState, 'staff')
  staffSubmission.orders.push({
    id: 'ORD-1',
    customerId: 'CUS-1',
    status: 'packing',
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    stockReservation: { lotAllocations: [], boxAllocations: [] },
  })
  staffSubmission.auditLogs.push({ id: 'AUD-3', type: 'transfer' })

  const mergedStaffState = prepareFarmStateMutation('staff', currentState, staffSubmission)
  assert.deepEqual(mergedStaffState.products, currentState.products)
  assert.deepEqual(mergedStaffState.payables, currentState.payables)
  assert.deepEqual(mergedStaffState.auditLogs, [
    ...currentState.auditLogs,
    { id: 'AUD-3', type: 'transfer' },
  ])
  assert.equal(validateStateMutation('staff', currentState, mergedStaffState), null)

  const orderTakerSubmission = createFarmStateView(currentState, 'order_taker')
  const mergedOrderTakerState = prepareFarmStateMutation(
    'order_taker',
    currentState,
    orderTakerSubmission,
  )
  assert.deepEqual(mergedOrderTakerState.transfers, currentState.transfers)
  assert.deepEqual(mergedOrderTakerState.auditLogs, currentState.auditLogs)
  assert.deepEqual(mergedOrderTakerState.products, currentState.products)
})

test('rejects attempts to modify collections hidden from non-admin roles', () => {
  const currentState = createState()
  const submission = createFarmStateView(currentState, 'order_taker')
  submission.products = [{ id: 'INJECTED-PRODUCT' }]

  assert.throws(
    () => prepareFarmStateMutation('order_taker', currentState, submission),
    (error) => error.status === 403,
  )
})

test('requires a complete frontend state and rejects password material', () => {
  const state = createState()
  assert.equal(validateFarmState(state), null)
  assert.match(validateFarmState({ ...state, users: [{ username: 'admin', password: 'secret' }] }), /ห้ามส่งรหัสผ่าน/)
  assert.match(validateFarmState({ ...state, customers: {} }), /customers/)
})

test('allows staff order stock changes only when they match order reservations', () => {
  const oldState = createState()
  const nextState = structuredClone(oldState)
  nextState.orders.push({
    id: 'ORD-1',
    customerId: 'CUS-1',
    status: 'packing',
    paymentStatus: 'paid',
    stockReservation: {
      lotAllocations: [{ lotId: 'LOT-1', grade: '4', quantityKg: 2 }],
      boxAllocations: [],
    },
  })
  nextState.stockLots[0].remainingKg = 8
  nextState.stockLots[0].remainingKgByGrade['4'] = 8
  nextState.orangeKgStock['4'] = 8

  assert.equal(validateStateMutation('staff', oldState, nextState), null)

  nextState.stockLots[0].remainingKg = 7
  nextState.stockLots[0].remainingKgByGrade['4'] = 7
  nextState.orangeKgStock['4'] = 7
  assert.match(validateStateMutation('staff', oldState, nextState), /ต้องตรงกับ/)
})

test('blocks non-admin changes to restricted collections and paid AR totals', () => {
  const oldState = createState()
  const changedCatalog = structuredClone(oldState)
  changedCatalog.products.push({ id: 'product-1' })
  assert.match(validateStateMutation('order_taker', oldState, changedCatalog), /ไม่มีสิทธิ์/)

  const paidAr = createState()
  paidAr.orders.push({
    id: 'AR-1',
    customerId: 'CUS-1',
    status: 'sent',
    paymentMethod: 'credit',
    paymentStatus: 'paid',
    totalAmount: 100,
    stockReservation: { lotAllocations: [], boxAllocations: [] },
  })
  const changedAr = structuredClone(paidAr)
  changedAr.orders[0].totalAmount = 90
  assert.match(validateStateMutation('staff', paidAr, changedAr), /รับชำระแล้ว/)
})

test('requires account changes to use the protected users API, including for admins', () => {
  const oldState = createState()
  const nextState = structuredClone(oldState)
  nextState.users.push({
    id: 'USR-4',
    username: 'new-user',
    displayName: 'New User',
    role: 'staff',
  })

  assert.match(validateStateMutation('admin', oldState, nextState), /API ผู้ใช้/)
})

test('blocks non-admin basket returns and basket movement history edits', () => {
  const oldState = createState()
  oldState.baskets = [{
    id: 'BASKET-1',
    customerId: 'CUS-1',
    customer: 'Customer',
    quantityOutstanding: 4,
  }]

  const returnedBasket = structuredClone(oldState)
  returnedBasket.baskets[0].quantityOutstanding = 3
  assert.match(validateStateMutation('staff', oldState, returnedBasket), /รับคืนตะกร้า/)

  const returnMovement = structuredClone(oldState)
  returnMovement.basketMovements.push({
    id: 'BM-1',
    basketId: 'BASKET-1',
    type: 'return',
    quantity: 1,
  })
  assert.match(validateStateMutation('order_taker', oldState, returnMovement), /รับคืนตะกร้า/)
})

test('allows appending audit entries but keeps existing entries immutable', () => {
  const oldState = createState()
  oldState.auditLogs = [{ id: 'AUD-1', action: 'EXISTING' }]

  const appended = structuredClone(oldState)
  appended.auditLogs.push({ id: 'AUD-2', action: 'NEW' })
  assert.equal(validateStateMutation('staff', oldState, appended), null)

  const modified = structuredClone(oldState)
  modified.auditLogs[0].action = 'CHANGED'
  assert.match(validateStateMutation('staff', oldState, modified), /แก้ไขหรือลบประวัติ Audit/)
})
