import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createCustomerAppStateView,
  prepareCustomerAppStateWrite,
} from '../src/services/customerAppStateAccess.js'
import { authorizeChanges } from '../src/services/customerStateAuthorization.js'

function createState() {
  return {
    usersDatabase: [
      { username: 'admin', password: 'legacy-secret', name: 'Owner', role: 'admin' },
      { username: 'staff', password: 'legacy-secret', name: 'Staff', role: 'staff' },
    ],
    orders: [{ id: 'ORD-1', channel: 'general' }],
    outboundLogs: [{ id: 'OUT-1', amount: 1200 }],
    apManualRecords: [{ id: 'AP-1', amount: 800 }],
    expectedHarvestBatches: [{ id: 'FORECAST-1' }],
    receivingSources: [{ id: 'SOURCE-1', name: 'admin-only source' }],
    realtimeConfig: {
      firebaseUrl: 'https://private-staging.example.invalid',
      roomId: 'private-room',
      autoChime: true,
    },
    systemSettings: {
      brandName: 'Orange Farm',
      autoAllocatePreOrders: true,
      lastOrderSeqNo: 25,
      seedArchiveCleared: true,
      apArAlertDays: 12,
      privateSetting: 'sensitive-value',
    },
    auditLogs: [
      { id: 'AUD-1', type: 'audit', details: 'admin-only' },
      { id: 'AUD-2', type: 'transfer', details: 'staff transfer history' },
    ],
  }
}

const dbUsers = [
  { username: 'admin', display_name: 'Owner', role: 'admin' },
  { username: 'staff', display_name: 'Staff', role: 'staff' },
]

test('redacts legacy credentials and admin-only collections for non-admin readers', () => {
  const state = createState()
  const orderTakerView = createCustomerAppStateView(state, 'order_taker', dbUsers)
  const staffView = createCustomerAppStateView(state, 'staff', dbUsers)

  assert.deepEqual(orderTakerView.usersDatabase, [
    { username: 'admin', name: 'Owner', role: 'admin' },
    { username: 'staff', name: 'Staff', role: 'staff' },
  ])
  assert.ok(!JSON.stringify(orderTakerView).includes('legacy-secret'))
  assert.deepEqual(orderTakerView.auditLogs, [])
  assert.deepEqual(staffView.auditLogs, [{ id: 'AUD-2', type: 'transfer', details: 'staff transfer history' }])
  for (const view of [orderTakerView, staffView]) {
    assert.deepEqual(view.outboundLogs, [])
    assert.deepEqual(view.apManualRecords, [])
    assert.deepEqual(view.expectedHarvestBatches, [])
    assert.deepEqual(view.receivingSources, [])
    assert.deepEqual(view.realtimeConfig, {})
    assert.deepEqual(view.systemSettings, {
      brandName: 'Orange Farm',
      autoAllocatePreOrders: true,
      lastOrderSeqNo: 25,
      seedArchiveCleared: true,
    })
  }
  assert.deepEqual(orderTakerView.orders, [])
  assert.deepEqual(staffView.orders, [{ id: 'ORD-1', channel: 'general' }])
  assert.ok(!JSON.stringify(orderTakerView).includes('private-staging.example.invalid'))
  assert.ok(!JSON.stringify(orderTakerView).includes('sensitive-value'))
  assert.equal(state.usersDatabase[0].password, 'legacy-secret')
})

test('keeps admin data on write while accepting staff transfer history additions', () => {
  const previous = createState()
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)
  staffView.outboundLogs = [{ id: 'INJECTED-OUTBOUND' }]
  staffView.apManualRecords = [{ id: 'INJECTED-AP' }]
  staffView.expectedHarvestBatches = [{ id: 'INJECTED-FORECAST' }]
  staffView.receivingSources = [{ id: 'INJECTED-SOURCE' }]
  staffView.realtimeConfig = { firebaseUrl: 'https://attacker.example.invalid' }
  staffView.systemSettings = { brandName: 'Attacker farm', apArAlertDays: 999 }
  staffView.usersDatabase = [{ username: 'attacker', password: 'fake-secret', role: 'admin' }]
  staffView.auditLogs.unshift({ id: 'AUD-3', type: 'transfer', details: 'new transfer' })

  const prepared = prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers)
  assert.deepEqual(prepared.next.outboundLogs, previous.outboundLogs)
  assert.deepEqual(prepared.next.apManualRecords, previous.apManualRecords)
  assert.deepEqual(prepared.next.expectedHarvestBatches, previous.expectedHarvestBatches)
  assert.deepEqual(prepared.next.receivingSources, previous.receivingSources)
  assert.deepEqual(prepared.next.realtimeConfig, previous.realtimeConfig)
  assert.deepEqual(prepared.next.systemSettings, previous.systemSettings)
  assert.deepEqual(prepared.next.auditLogs, [
    ...previous.auditLogs,
    { id: 'AUD-3', type: 'transfer', details: 'new transfer' },
  ])
  assert.deepEqual(prepared.next.usersDatabase, [
    { username: 'admin', name: 'Owner', role: 'admin' },
    { username: 'staff', name: 'Staff', role: 'staff' },
  ])
  assert.ok(!JSON.stringify(prepared.next).includes('fake-secret'))
})

test('allows staff to update visible orders while preserving hidden POS orders', () => {
  const previous = createState()
  previous.orders.push({ id: 'POS-1', channel: 'pos', orderTaker: 'order_taker' })
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)

  assert.deepEqual(staffView.orders, [{ id: 'ORD-1', channel: 'general' }])
  staffView.orders[0].status = 'ready'

  const prepared = prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers)
  assert.deepEqual(prepared.next.orders, [
    { id: 'POS-1', channel: 'pos', orderTaker: 'order_taker' },
    { id: 'ORD-1', channel: 'general', status: 'ready' },
  ])
})

test('allows staff to create an order owned by their account', () => {
  const previous = createState()
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)
  staffView.orders.push({
    id: 'ORD-2',
    channel: 'general',
    orderTaker: 'staff',
    status: 'pending',
  })

  const prepared = prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers, {
    username: 'staff',
  })
  assert.equal(prepared.next.orders.find((order) => order.id === 'ORD-2').orderTaker, 'staff')
})

test('preserves product and price configuration when staff order intake refreshes the UI', () => {
  const previous = createState()
  previous.productCatalog = [{ id: 'PRODUCT-1', name: 'Box orange' }]
  previous.pricingChannels = [{ id: 'general', items: [{ id: 'PRICE-1', sellPrice: 300 }] }]
  previous.boxCategories = [{ id: 'BOX-CATEGORY-1', name: 'Standard' }]
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)
  staffView.orders.push({
    id: 'ORD-2',
    channel: 'general',
    orderTaker: 'staff',
    status: 'pending',
  })
  staffView.productCatalog.push({ id: 'AUTO-SYNCED-PRODUCT' })
  staffView.pricingChannels[0].items.push({ id: 'AUTO-SYNCED-PRICE' })
  staffView.boxCategories.push({ id: 'AUTO-SYNCED-CATEGORY' })

  const prepared = prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers, {
    username: 'staff',
  })

  assert.deepEqual(prepared.next.productCatalog, previous.productCatalog)
  assert.deepEqual(prepared.next.pricingChannels, previous.pricingChannels)
  assert.deepEqual(prepared.next.boxCategories, previous.boxCategories)
  assert.equal(prepared.next.orders.find((order) => order.id === 'ORD-2').orderTaker, 'staff')
})

test('rejects staff orders created for another user or the POS channel', () => {
  const previous = createState()
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)

  for (const order of [
    { id: 'ORD-2', channel: 'general', orderTaker: 'admin' },
    { id: 'POS-2', channel: 'pos', orderTaker: 'staff' },
  ]) {
    assert.throws(
      () => prepareCustomerAppStateWrite(
        previous,
        { ...staffView, orders: [...staffView.orders, order] },
        'staff',
        dbUsers,
        { username: 'staff' },
      ),
      (error) => error.status === 403,
    )
  }
})

test('staff may change packing status on other orders but cannot edit their details', () => {
  const previous = createState()
  previous.orders[0].orderTaker = 'admin'
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)
  staffView.orders[0].status = 'ready'

  const prepared = prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers, {
    username: 'staff',
  })
  assert.equal(prepared.next.orders[0].status, 'ready')

  staffView.orders[0].customerName = 'Changed customer'
  assert.throws(
    () => prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers, {
      username: 'staff',
    }),
    (error) => error.status === 403,
  )
})

test('rejects staff attempts to add, remove, or edit hidden POS orders', () => {
  const previous = createState()
  previous.orders.push({ id: 'POS-1', channel: 'pos', orderTaker: 'order_taker' })
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)

  for (const orders of [
    [],
    [...staffView.orders, { id: 'ORD-2', channel: 'general' }],
    [...staffView.orders, { id: 'POS-1', channel: 'pos', orderTaker: 'tampered' }],
  ]) {
    assert.throws(
      () => prepareCustomerAppStateWrite(previous, { ...staffView, orders }, 'staff', dbUsers),
      (error) => error.status === 403,
    )
  }
})

test('allows staff order metrics updates but rejects customer profile edits', () => {
  const previous = {
    orders: [],
    customers: [{
      id: 'CUS-1',
      name: 'Existing customer',
      ordersCount: 2,
      totalBoxes: 3,
    }],
  }
  const next = {
    orders: [{
      id: 'ORD-1',
      channel: 'general',
      orderTaker: 'staff',
      status: 'pending',
    }],
    customers: [{
      ...previous.customers[0],
      ordersCount: 3,
      totalBoxes: 4,
    }],
  }

  assert.doesNotThrow(() => authorizeChanges('staff', previous, next))
  assert.throws(
    () => authorizeChanges('staff', previous, {
      ...next,
      customers: [{ ...next.customers[0], name: 'Unauthorized edit' }],
    }),
    (error) => error.status === 403 && /ทะเบียนลูกค้า/.test(error.message),
  )
})

test('allows staff to save customer details when linked to their changed order', () => {
  const previous = {
    orders: [],
    customers: [{
      id: 'CUS-1',
      category: 'general',
      name: 'Existing customer',
      phone: '0800000000',
      address: 'Old address',
      ordersCount: 2,
      totalBoxes: 3,
    }],
  }
  const next = {
    orders: [{
      id: 'ORD-1',
      channel: 'general',
      orderTaker: 'staff',
      customerId: 'CUS-1',
    }],
    customers: [{
      ...previous.customers[0],
      phone: '0811111111',
      address: 'New address',
      ordersCount: 3,
      totalBoxes: 4,
    }],
  }

  assert.doesNotThrow(() => authorizeChanges('staff', previous, next, { username: 'staff' }))

  const newCustomer = {
    id: 'CUS-2',
    category: 'general',
    name: 'New customer',
    phone: '0822222222',
    address: 'New customer address',
    ordersCount: 1,
    totalBoxes: 1,
  }
  assert.doesNotThrow(() => authorizeChanges('staff', previous, {
    orders: [...next.orders, {
      id: 'ORD-2',
      channel: 'general',
      orderTaker: 'staff',
      customerId: 'CUS-2',
    }],
    customers: [...next.customers, newCustomer],
  }, { username: 'staff' }))
})

test('rejects staff customer profile changes not tied to their order or outside profile fields', () => {
  const previous = {
    orders: [],
    customers: [{
      id: 'CUS-1',
      name: 'Existing customer',
      phone: '0800000000',
    }],
  }
  const unauthorizedChanges = [
    {
      orders: [],
      customers: [{ ...previous.customers[0], phone: '0811111111' }],
    },
    {
      orders: [{
        id: 'ORD-1',
        channel: 'general',
        orderTaker: 'other-staff',
        customerId: 'CUS-1',
      }],
      customers: [{ ...previous.customers[0], phone: '0811111111' }],
    },
    {
      orders: [{
        id: 'ORD-1',
        channel: 'general',
        orderTaker: 'staff',
        customerId: 'CUS-2',
      }],
      customers: [{ ...previous.customers[0], privateFlag: true }],
    },
  ]

  for (const next of unauthorizedChanges) {
    assert.throws(
      () => authorizeChanges('staff', previous, next, { username: 'staff' }),
      (error) => error.status === 403,
    )
  }
})

test('rejects edits to existing visible transfer logs and attempts to append hidden audit records', () => {
  const previous = createState()
  const staffView = createCustomerAppStateView(previous, 'staff', dbUsers)
  staffView.auditLogs[0].details = 'tampered'
  assert.throws(
    () => prepareCustomerAppStateWrite(previous, staffView, 'staff', dbUsers),
    (error) => error.status === 403,
  )

  const orderTakerView = createCustomerAppStateView(previous, 'order_taker', dbUsers)
  orderTakerView.auditLogs.push(previous.auditLogs[0])
  assert.throws(
    () => prepareCustomerAppStateWrite(previous, orderTakerView, 'order_taker', dbUsers),
    (error) => error.status === 403,
  )

  orderTakerView.auditLogs = [{ id: 'TRF-FORGED', type: 'transfer' }]
  assert.throws(
    () => prepareCustomerAppStateWrite(previous, orderTakerView, 'order_taker', dbUsers),
    (error) => error.status === 403,
  )
})

test('does not expose credential fields even to admins', () => {
  const state = createState()
  state.orders.push({ id: 'POS-1', channel: 'pos', orderTaker: 'order_taker' })
  const view = createCustomerAppStateView(state, 'admin', dbUsers)
  assert.deepEqual(view.usersDatabase, [
    { username: 'admin', name: 'Owner', role: 'admin' },
    { username: 'staff', name: 'Staff', role: 'staff' },
  ])
  assert.ok(!JSON.stringify(view).includes('legacy-secret'))
  assert.equal(view.apManualRecords[0].amount, 800)
  assert.deepEqual(view.orders, [{ id: 'ORD-1', channel: 'general' }])
})

test('prepares an initial snapshot without trusting submitted account records', () => {
  const initial = createState()
  const prepared = prepareCustomerAppStateWrite(null, initial, 'admin', dbUsers)

  assert.deepEqual(prepared.next.usersDatabase, [
    { username: 'admin', name: 'Owner', role: 'admin' },
    { username: 'staff', name: 'Staff', role: 'staff' },
  ])
  assert.deepEqual(prepared.next.orders, initial.orders)
  assert.deepEqual(prepared.previous.usersDatabase, prepared.next.usersDatabase)
})
