import { useCallback, useMemo, useState } from 'react'
import { getDateKey, getTodayDateKey, OrangeFarmContext } from './orangeFarmState.js'
import {
  defaultMasterData,
  defaultProducts,
  defaultSalesChannels,
} from './orangeFarmDefaults.js'

function getRelativeDateKey(dayOffset) {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  return getDateKey(date)
}

function createInitialData() {
  const today = getTodayDateKey()
  const orderPrefix = `ORD-${today.replace(/-/g, '')}`

  return {
    orders: [
      {
        id: `${orderPrefix}-001`,
        customerId: 'CUS-001',
        customer: 'เดอะมอลล์ สาขาบางแค',
        channel: 'The Mall',
        boxes: 2,
        orangeKg: 6,
        status: 'packing',
        date: today,
      },
      {
        id: `${orderPrefix}-002`,
        customerId: 'CUS-002',
        customer: 'TikTok คุณน้ำฝน',
        channel: 'TikTok',
        boxes: 1,
        orangeKg: 3,
        status: 'packing',
        date: today,
      },
      {
        id: `${orderPrefix}-003`,
        customerId: 'CUS-001',
        customer: 'เดอะมอลล์ สาขาบางแค',
        channel: 'The Mall',
        boxes: 22,
        orangeKg: 114,
        status: 'ready',
        date: today,
      },
      {
        id: `${orderPrefix}-004`,
        customerId: 'CUS-003',
        customer: 'ร้านราดหน้าป้าสม',
        channel: 'ราดหน้า',
        boxes: 8,
        orangeKg: 40,
        status: 'ready',
        date: today,
      },
      {
        id: `${orderPrefix}-005`,
        customerId: 'CUS-004',
        customer: 'ร้านผลไม้โชคดี',
        channel: 'ขายส่ง (กก.)',
        boxes: 0,
        orangeKg: 210,
        status: 'sent',
        date: today,
      },
      {
        id: `${orderPrefix}-006`,
        customerId: 'CUS-002',
        customer: 'TikTok คุณน้ำฝน',
        channel: 'TikTok',
        boxes: 16,
        orangeKg: 82,
        status: 'ready',
        date: today,
      },
      {
        id: `${orderPrefix}-007`,
        customerId: 'CUS-005',
        customer: 'คุณอรทัย',
        channel: 'ทั่วไป (กล่อง)',
        boxes: 19,
        orangeKg: 95,
        status: 'packing',
        date: today,
      },
    ].map((order) => {
      const totalAmount = order.orangeKg * 55
      const isCredit = order.id.endsWith('-003')
      return {
        ...order,
        totalAmount,
        costOfGoods: order.orangeKg * 26.5,
        paymentMethod: isCredit ? 'credit' : 'cash',
        paymentStatus: isCredit ? 'credit' : 'paid',
        remainingDue: isCredit ? totalAmount : 0,
        dueDate: isCredit ? getRelativeDateKey(-1) : today,
      }
    }),
    stockLots: [
      {
        id: 'LOT-001',
        source: 'สวนเราเอง',
        receivedAt: getRelativeDateKey(-4),
        expiresAt: getRelativeDateKey(6),
        receivedKg: 220,
        remainingKg: 145,
        remainingKgByGrade: { '3': 24, '4': 45, '5': 36, '6': 18, juicing: 22 },
        costPerKg: 26.5,
      },
      {
        id: 'LOT-002',
        source: 'แผงนอก',
        receivedAt: getRelativeDateKey(-2),
        expiresAt: getRelativeDateKey(8),
        receivedKg: 280,
        remainingKg: 185,
        remainingKgByGrade: { '3': 37, '4': 59, '5': 45, '6': 24, juicing: 20 },
        costByGrade: { '3': 30, '4': 27, '5': 24, '6': 20, juicing: 12 },
      },
      {
        id: 'LOT-003',
        source: 'สวนเราเอง',
        receivedAt: getTodayDateKey(),
        expiresAt: getRelativeDateKey(10),
        receivedKg: 340,
        remainingKg: 270,
        remainingKgByGrade: { '3': 51, '4': 86, '5': 70, '6': 35, juicing: 28 },
        costPerKg: 26.5,
      },
    ],
    orangeKgStock: { '3': 112, '4': 190, '5': 151, '6': 77, juicing: 70 },
    boxStock: { '3kg': 86, '5kg': 64, '10kg': 35, mixed: 42, giftSet: 28 },
    baskets: [
      {
        id: 'BASKET-001',
        customerId: 'CUS-001',
        customer: 'เดอะมอลล์ สาขาบางแค',
        quantityOutstanding: 12,
        lastMovement: getRelativeDateKey(-1),
      },
      {
        id: 'BASKET-002',
        customerId: 'CUS-003',
        customer: 'ร้านราดหน้าป้าสม',
        quantityOutstanding: 6,
        lastMovement: getRelativeDateKey(-2),
      },
      {
        id: 'BASKET-003',
        customerId: 'CUS-004',
        customer: 'ร้านผลไม้โชคดี',
        quantityOutstanding: 18,
        lastMovement: getTodayDateKey(),
      },
      {
        id: 'BASKET-004',
        customerId: 'ORCHARD-TRUCK',
        customer: 'รถสวน',
        quantityOutstanding: 24,
        lastMovement: getRelativeDateKey(-1),
      },
    ],
    claims: [],
    transfers: [],
    receivingRecords: [],
    outboundRecords: [],
    basketMovements: [],
    auditLogs: [],
    payables: [
      {
        id: 'AP-001',
        type: 'ผลส้ม',
        supplier: 'สวนเราเอง',
        description: 'รับส้มล็อต LOT-003',
        amount: 9010,
        date: getRelativeDateKey(-1),
        dueDate: getRelativeDateKey(4),
        paid: false,
      },
      {
        id: 'AP-002',
        type: 'กล่อง',
        supplier: 'ร้านกล่องค้าส่ง',
        description: 'กล่อง 3 กก. และ 5 กก.',
        amount: 5600,
        date: getRelativeDateKey(-3),
        dueDate: getRelativeDateKey(-1),
        paid: false,
      },
    ],
    salesChannels: defaultSalesChannels,
    products: defaultProducts,
    masterData: defaultMasterData,
    stockThresholds: { '3': 45, '4': 50, '5': 45, '6': 30, juicing: 25 },
    users: [
      { id: 'USR-001', username: 'admin', displayName: 'ผู้ดูแลระบบ', role: 'admin' },
      { id: 'USR-002', username: 'order_taker', displayName: 'พนักงานรับออเดอร์', role: 'order_taker' },
      { id: 'USR-003', username: 'staff', displayName: 'พนักงาน', role: 'staff' },
    ],
    customers: [
      {
        id: 'CUS-001',
        name: 'เดอะมอลล์ สาขาบางแค',
        phone: '02-123-4567',
        address: 'บางแค กรุงเทพฯ',
        outstandingBaskets: 12,
        lifetimeOrders: 86,
        lifetimeSales: 186400,
        priceHistory: [
          { date: getRelativeDateKey(-15), channel: 'The Mall', product: 'ส้มเบอร์ 4', unitPrice: 55, lotId: 'LOT-001' },
          { date: getRelativeDateKey(-4), channel: 'The Mall', product: 'ส้มเบอร์ 4', unitPrice: 58, lotId: 'LOT-002' },
        ],
      },
      {
        id: 'CUS-002',
        name: 'TikTok คุณน้ำฝน',
        phone: '089-123-4567',
        address: 'เมืองนนทบุรี นนทบุรี',
        outstandingBaskets: 0,
        lifetimeOrders: 24,
        lifetimeSales: 52400,
        priceHistory: [
          { date: getRelativeDateKey(-8), channel: 'TikTok', product: 'กล่องส้ม 3 กก.', unitPrice: 195, lotId: 'LOT-001' },
        ],
      },
      {
        id: 'CUS-003',
        name: 'ร้านราดหน้าป้าสม',
        phone: '081-234-5678',
        address: 'ลาดพร้าว กรุงเทพฯ',
        outstandingBaskets: 6,
        lifetimeOrders: 53,
        lifetimeSales: 98300,
        priceHistory: [],
      },
      {
        id: 'CUS-004',
        name: 'ร้านผลไม้โชคดี',
        phone: '086-345-6789',
        address: 'ตลาดไท ปทุมธานี',
        outstandingBaskets: 18,
        lifetimeOrders: 41,
        lifetimeSales: 76400,
        priceHistory: [],
      },
      {
        id: 'CUS-005',
        name: 'คุณอรทัย',
        phone: '092-456-7890',
        address: 'พระนครศรีอยุธยา',
        outstandingBaskets: 0,
        lifetimeOrders: 12,
        lifetimeSales: 18900,
        priceHistory: [],
      },
    ],
  }
}

export function OrangeFarmProvider({ children }) {
  const [data, setData] = useState(createInitialData)

  const updateField = useCallback((field, nextValue) => {
    setData((currentData) => ({
      ...currentData,
      [field]:
        typeof nextValue === 'function' ? nextValue(currentData[field]) : nextValue,
    }))
  }, [])

  const setOrders = useCallback((nextOrders) => updateField('orders', nextOrders), [updateField])
  const setStockLots = useCallback(
    (nextStockLots) => updateField('stockLots', nextStockLots),
    [updateField],
  )
  const setOrangeKgStock = useCallback(
    (nextStock) => updateField('orangeKgStock', nextStock),
    [updateField],
  )
  const setBoxStock = useCallback((nextStock) => updateField('boxStock', nextStock), [updateField])
  const setBaskets = useCallback((nextBaskets) => updateField('baskets', nextBaskets), [updateField])
  const setCustomers = useCallback(
    (nextCustomers) => updateField('customers', nextCustomers),
    [updateField],
  )
  const setProducts = useCallback(
    (nextProducts) => updateField('products', nextProducts),
    [updateField],
  )
  const setSalesChannels = useCallback(
    (nextChannels) => updateField('salesChannels', nextChannels),
    [updateField],
  )
  const setMasterData = useCallback(
    (nextMasterData) => updateField('masterData', nextMasterData),
    [updateField],
  )
  const setPayables = useCallback(
    (nextPayables) => updateField('payables', nextPayables),
    [updateField],
  )
  const setUsers = useCallback((nextUsers) => updateField('users', nextUsers), [updateField])
  const setStockThresholds = useCallback(
    (nextThresholds) => updateField('stockThresholds', nextThresholds),
    [updateField],
  )
  const prependRecord = useCallback(
    (field, record) => updateField(field, (currentRecords) => [record, ...currentRecords]),
    [updateField],
  )
  const addReceivingRecord = useCallback(
    (record) => prependRecord('receivingRecords', record),
    [prependRecord],
  )
  const addOutboundRecord = useCallback(
    (record) => prependRecord('outboundRecords', record),
    [prependRecord],
  )
  const addBasketMovement = useCallback(
    (movement) => prependRecord('basketMovements', movement),
    [prependRecord],
  )
  const addAuditLog = useCallback(
    (entry) => prependRecord('auditLogs', entry),
    [prependRecord],
  )
  const addClaim = useCallback(
    (claim) => updateField('claims', (currentClaims) => [claim, ...currentClaims]),
    [updateField],
  )
  const addTransfer = useCallback(
    (transfer) =>
      updateField('transfers', (currentTransfers) => [transfer, ...currentTransfers]),
    [updateField],
  )

  const addOrder = useCallback(
    (order) => {
      const savedOrder = {
        ...order,
        id: order.id || `ORD-${Date.now()}-${data.orders.length + 1}`,
        date: order.date || getTodayDateKey(),
        status: order.status || 'packing',
      }
      setOrders((currentOrders) => [
        ...currentOrders,
        savedOrder,
      ])
      if (savedOrder.customerId && Number(savedOrder.totalAmount) > 0) {
        updateField('customers', (currentCustomers) =>
          currentCustomers.map((customer) =>
            customer.id === savedOrder.customerId
              ? {
                  ...customer,
                  lifetimeOrders: Number(customer.lifetimeOrders || 0) + 1,
                  lifetimeSales:
                    Number(customer.lifetimeSales || 0) + Number(savedOrder.totalAmount),
                }
              : customer,
          ),
        )
      }
    },
    [data.orders.length, setOrders, updateField],
  )

  const updateOrderStatus = useCallback(
    (orderId, status) => {
      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === orderId ? { ...order, status } : order,
        ),
      )
    },
    [setOrders],
  )

  const value = useMemo(
    () => ({
      ...data,
      setOrders,
      addOrder,
      updateOrderStatus,
      setStockLots,
      setOrangeKgStock,
      setBoxStock,
      setBaskets,
      setCustomers,
      setProducts,
      setSalesChannels,
      setMasterData,
      setPayables,
      setUsers,
      setStockThresholds,
      addClaim,
      addTransfer,
      addReceivingRecord,
      addOutboundRecord,
      addBasketMovement,
      addAuditLog,
    }),
    [
      data,
      setOrders,
      addOrder,
      updateOrderStatus,
      setStockLots,
      setOrangeKgStock,
      setBoxStock,
      setBaskets,
      setCustomers,
      setProducts,
      setSalesChannels,
      setMasterData,
      setPayables,
      setUsers,
      setStockThresholds,
      addClaim,
      addTransfer,
      addReceivingRecord,
      addOutboundRecord,
      addBasketMovement,
      addAuditLog,
    ],
  )

  return <OrangeFarmContext.Provider value={value}>{children}</OrangeFarmContext.Provider>
}
