import assert from 'node:assert/strict'
import test from 'node:test'
import { reservationMatchesItems } from '../src/erpValidation.js'
import {
  mergeCustomerAppStateProjection,
  projectCustomerAppState,
} from '../src/services/customerAppStateProjection.js'

test('projects customer UI mock values into ERP customer, product, inventory, and order records', () => {
  const state = projectCustomerAppState({
    customers: [{
      id: 'CUST-1',
      name: 'QA Customer',
      phone: '-',
      address: 'Test address',
      ordersCount: 2,
      basketsHold: 3,
    }],
    productCatalog: [{
      id: 'prod-kg4',
      name: 'Orange grade 4',
      unit: 'กก.',
      categoryId: 'fresh_kg',
      targetGrades: ['kg_4'],
      kgDeduct: 1,
      channels: ['general_kg'],
      channelPrices: { general_kg: 50 },
    }, {
      id: 'prod-box5',
      name: 'Five kg box',
      unit: 'กล่อง',
      categoryId: 'box',
      boxStockId: 'box-5kg',
      targetGrades: ['kg_4'],
      kgDeduct: 5,
      channelPrices: { general: 300 },
    }],
    orangeKgStock: [{
      id: 'kg_4',
      name: 'Orange grade 4',
      kg: 10,
      minAlert: 2,
      costPrice: 20,
      sellPrice: 50,
    }],
    boxStock: [{
      id: 'box-5kg',
      name: 'Five kg box',
      count: 4,
      costPrice: 15,
    }],
    basketStock: [{ id: 'basket-green', name: 'Green basket', count: 10 }],
    stockLots: [{
      id: 'LOT-1',
      lotNo: 'LOT-1',
      sourceType: 'own_orchard',
      receivedDate: '2026-11-29',
      expiryDate: '2026-12-06',
      items: [{
        itemId: 'kg_4',
        qty: 20,
        remainingQty: 12,
        costPrice: 20,
      }],
    }],
    orders: [{
      id: 'ORDER-1',
      customerId: 'CUST-1',
      customerName: 'QA Customer',
      phone: '0800000000',
      address: 'Test address',
      channel: 'general',
      orderTaker: 'warawut',
      hasPaymentSlip: true,
      deliveryDate: '2026-11-30',
      items: [
        { label: 'Orange grade 4', qty: 2, unit: 'กก.', unitPrice: 50, lotNo: 'LOT-1' },
        { label: 'Five kg box', qty: 1, unit: 'กล่อง', unitPrice: 300, lotNo: 'LOT-1' },
      ],
      basketCount: 1,
      status: 'packing',
      shippingCost: 20,
      discountAmount: 10,
    }],
    pricingChannels: [{ id: 'general', name: 'ทั่วไป (กล่อง)' }],
    radnaBranches: ['Branch A'],
    realtimeConfig: { firebaseUrl: '' },
  }, [{
    id: 'USR-1',
    username: 'admin',
    displayName: 'Admin',
    role: 'admin',
    active: true,
  }])

  assert.equal(state.customers[0].phone, 'CUST-1')
  assert.equal(state.customers[0].lifetimeOrders, 2)
  assert.equal(state.baskets[0].quantityOutstanding, 3)
  assert.equal(state.products[0].grade, '4')
  assert.equal(state.products[1].boxStockKey, 'box-5kg')
  assert.equal(state.orangeKgStock['4'], 10)
  assert.equal(state.boxStock['box-5kg'], 4)
  assert.equal(state.stockLots[0].remainingKgByGrade['4'], 13)
  assert.equal(state.orders[0].totalAmount, 410)
  assert.equal(state.orders[0].createdByUsername, 'warawut')
  assert.equal(state.orders[0].hasPaymentSlip, true)
  assert.equal(state.orders[0].boxes, 1)
  assert.equal(state.orders[0].orangeKg, 7)
  assert.equal(state.orders[0].items[0].productId, 'prod-kg4')
  assert.equal(
    reservationMatchesItems(state.orders[0].items, state.orders[0].stockReservation),
    true,
  )
  assert.deepEqual(state.orders[0].stockReservation.boxAllocations, [{
    boxType: 'box-5kg',
    quantity: 1,
  }])
  assert.equal(state.users[0].role, 'admin')
})

test('projects manual AP payment records into database payables with the correct amounts and settlement state', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [],
    boxStock: [],
    basketStock: [],
    stockLots: [],
    orders: [],
    apManualRecords: [{
      id: 'AP-RENT',
      creditorName: 'Warehouse owner',
      description: 'December rent',
      createdDate: '2026-12-01',
      dueDate: '2026-12-15',
      totalAmount: 10000,
      paidAmount: 10000,
      status: 'paid',
      payments: [{ amount: 10000, paidDate: '2026-12-10' }],
    }],
  })

  assert.deepEqual(state.payables[0], {
    id: 'AP-RENT',
    type: 'general',
    supplier: 'Warehouse owner',
    description: 'December rent',
    amount: 10000,
    date: '2026-12-01',
    dueDate: '2026-12-15',
    paid: true,
    paidAt: '2026-12-10',
  })
})

test('projects basket movements with lot, reference, operator and reversal metadata', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [],
    boxStock: [],
    basketStock: [{ id: 'basket-green', name: 'Green basket', count: 8 }],
    stockLots: [],
    orders: [],
    basketMovements: [{
      id: 'BM-QA-1',
      basketId: 'basket-green',
      basketName: 'Green basket',
      category: 'receive_orchard',
      lotId: 'LOT-QA',
      lotNo: 'LOT-QA',
      referenceId: 'RCV-QA',
      operatorUserId: 'USR-1',
      operatorName: 'Admin QA',
      quantity: 10,
      quantityBefore: 0,
      quantityAfter: 10,
      reason: 'รับตะกร้าพร้อมส้ม',
      date: '2026-12-08',
    }],
  })

  assert.equal(state.basketInventory[0].quantity, 8)
  assert.equal(state.basketMovements[0].lotNo, 'LOT-QA')
  assert.equal(state.basketMovements[0].referenceId, 'RCV-QA')
  assert.equal(state.basketMovements[0].operatorName, 'Admin QA')
  assert.equal(state.basketMovements[0].quantityAfter, 10)
  assert.equal(state.basketMovements[0].category, 'receive_orchard')
})

test('does not treat basket intake history as orange FIFO stock', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [],
    boxStock: [],
    basketStock: [{ id: 'basket-green', name: 'Green basket', count: 5 }],
    stockLots: [
      {
        id: 'LOT-BASKET',
        lotNo: 'LOT-BSK-1',
        cat: 'basket',
        receivedDate: '2026-12-10',
        items: [{ itemId: 'basket-green', qty: 5 }],
      },
      {
        id: 'LOT-ORANGE',
        lotNo: 'LOT-ORG-1',
        cat: 'kg',
        receivedDate: '2026-12-10',
        items: [{ itemId: 'kg_5', qty: 10 }],
      },
    ],
    orders: [],
    basketMovements: [],
    auditLogs: [],
  })

  assert.deepEqual(state.stockLots.map((lot) => lot.id), ['LOT-ORANGE'])
  assert.equal(state.receivingRecords.length, 1)
  assert.equal(state.receivingRecords[0].receivedKg, 10)
  assert.equal(state.basketInventory[0].quantity, 5)
})

test('projects UI orange-transfer history into the normalized transfer ledger', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [],
    boxStock: [],
    basketStock: [],
    stockLots: [],
    orders: [{
      id: 'TRANSFER-NEW',
      customerName: 'Destination customer',
      transferOrder: true,
      transferInMeta: {
        trfId: 'TRANSFER-1',
        fromOrderId: 'ORDER-OLD',
        fromName: 'Source customer',
        movedKg: 12,
        timestamp: '2026-11-29T10:00:00.000Z',
      },
      items: [],
    }],
    auditLogs: [{
      id: 'TRANSFER-1',
      type: 'transfer',
      itemId: 'TRANSFER-NEW',
      systemQtyBefore: 12,
      reason: 'Moved from #ORDER-OLD to destination',
      timestamp: '2026-11-29T10:00:00.000Z',
    }],
  })

  assert.deepEqual(state.transfers, [{
    id: 'TRANSFER-1',
    sourceOrderId: 'ORDER-OLD',
    sourceCustomer: 'Source customer',
    destinationType: 'customer',
    destinationOrderId: 'TRANSFER-NEW',
    destination: 'Destination customer',
    orangeKg: 12,
    date: '2026-11-29',
  }])
  assert.equal(state.auditLogs[0].action, 'CUSTOMER_APP_TRANSFER')
  assert.equal(state.auditLogs[0].entityId, 'TRANSFER-NEW')
})

test('projects only enabled sales channels into ERP product prices', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [{
      id: 'prod-qa',
      name: 'QA product',
      unit: 'กก.',
      categoryId: 'fresh_kg',
      channels: ['general_kg'],
      channelPrices: { general: 50, general_kg: 45, tiktok: 40 },
    }],
    orangeKgStock: [],
    boxStock: [],
    basketStock: [],
    stockLots: [],
    orders: [],
  })

  assert.deepEqual(state.products[0].prices, { general_kg: 45 })
})

test('deducts outbound orange from the referenced stock lot', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [{ id: 'kg_3', kg: 0 }],
    boxStock: [],
    basketStock: [],
    stockLots: [{
      id: 'LOT-QA',
      lotNo: 'LOT-QA',
      receivedDate: '2026-12-01',
      items: [{ itemId: 'kg_3', qty: 1, remainingQty: 0, costPrice: 27 }],
    }],
    orders: [],
    outboundLogs: [{
      id: 'OUT-1',
      cat: 'kg',
      itemId: 'kg_3',
      lotId: 'LOT-QA',
      qty: 1,
      unit: 'กก.',
    }],
  })

  assert.equal(state.stockLots[0].remainingKgByGrade['3'], 0)
  assert.equal(state.stockLots[0].remainingKg, 0)
})

test('allocates outbound without a lot reference in FIFO order', () => {
  const state = projectCustomerAppState({
    customers: [],
    productCatalog: [],
    orangeKgStock: [{ id: 'kg_3', kg: 4 }],
    boxStock: [],
    basketStock: [],
    stockLots: [{
      id: 'LOT-OLD',
      lotNo: 'LOT-OLD',
      receivedDate: '2026-11-29',
      items: [{ itemId: 'kg_3', qty: 2, costPrice: 27 }],
    }, {
      id: 'LOT-NEW',
      lotNo: 'LOT-NEW',
      receivedDate: '2026-11-30',
      items: [{ itemId: 'kg_3', qty: 3, costPrice: 27 }],
    }],
    orders: [],
    outboundLogs: [{
      id: 'OUT-2',
      cat: 'kg',
      itemId: 'kg_3',
      qty: 1,
      unit: 'กก.',
    }],
  })

  assert.equal(state.stockLots[0].remainingKgByGrade['3'], 1)
  assert.equal(state.stockLots[1].remainingKgByGrade['3'], 3)
})

test('merges only changed projection records into the current ERP snapshot', () => {
  const current = {
    orders: [{ id: 'ORDER-1', status: 'shipped', serverNote: 'keep' }],
    stockLots: [{ id: 'LOT-1', remainingKg: 8, serverNote: 'keep' }],
    products: [{ id: 'PRODUCT-1', name: 'ERP product' }],
    masterData: { privateSetting: 'keep' },
  }
  const previousProjection = {
    orders: [{ id: 'ORDER-1', status: 'shipped' }],
    stockLots: [{ id: 'LOT-1', remainingKg: 10 }],
    products: [{ id: 'PRODUCT-1', name: 'ERP product' }],
    masterData: { privateSetting: 'keep' },
  }
  const nextProjection = structuredClone(previousProjection)
  nextProjection.orders.push({ id: 'ORDER-2', status: 'preorder' })

  const merged = mergeCustomerAppStateProjection(current, previousProjection, nextProjection)

  assert.deepEqual(merged.orders, [
    { id: 'ORDER-1', status: 'shipped', serverNote: 'keep' },
    { id: 'ORDER-2', status: 'preorder' },
  ])
  assert.deepEqual(merged.stockLots, current.stockLots)
  assert.deepEqual(merged.products, current.products)
  assert.deepEqual(merged.masterData, current.masterData)
})

test('applies changed projection fields without dropping server-only record fields', () => {
  const current = {
    orders: [{ id: 'ORDER-1', status: 'packing', totalAmount: 100, serverNote: 'keep' }],
  }
  const previousProjection = {
    orders: [{ id: 'ORDER-1', status: 'packing', totalAmount: 100 }],
  }
  const nextProjection = {
    orders: [{ id: 'ORDER-1', status: 'shipped', totalAmount: 100 }],
  }

  const merged = mergeCustomerAppStateProjection(current, previousProjection, nextProjection)

  assert.deepEqual(merged.orders, [{
    id: 'ORDER-1',
    status: 'shipped',
    totalAmount: 100,
    serverNote: 'keep',
  }])
})
