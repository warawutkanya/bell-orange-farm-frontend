import { useCallback, useMemo, useState } from 'react'
import { getDateKey, getTodayDateKey, OrangeFarmContext } from './orangeFarmState.js'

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
    ],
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
    boxStock: { '3kg': 86, '5kg': 64, mixed: 42, giftSet: 28 },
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
    ],
    claims: [],
    transfers: [],
    customers: [
      {
        id: 'CUS-001',
        name: 'เดอะมอลล์ สาขาบางแค',
        phone: '02-123-4567',
        address: 'บางแค กรุงเทพฯ',
        outstandingBaskets: 12,
        lifetimeOrders: 86,
      },
      {
        id: 'CUS-002',
        name: 'TikTok คุณน้ำฝน',
        phone: '089-123-4567',
        address: 'เมืองนนทบุรี นนทบุรี',
        outstandingBaskets: 0,
        lifetimeOrders: 24,
      },
      {
        id: 'CUS-003',
        name: 'ร้านราดหน้าป้าสม',
        phone: '081-234-5678',
        address: 'ลาดพร้าว กรุงเทพฯ',
        outstandingBaskets: 6,
        lifetimeOrders: 53,
      },
      {
        id: 'CUS-004',
        name: 'ร้านผลไม้โชคดี',
        phone: '086-345-6789',
        address: 'ตลาดไท ปทุมธานี',
        outstandingBaskets: 18,
        lifetimeOrders: 41,
      },
      {
        id: 'CUS-005',
        name: 'คุณอรทัย',
        phone: '092-456-7890',
        address: 'พระนครศรีอยุธยา',
        outstandingBaskets: 0,
        lifetimeOrders: 12,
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
      setOrders((currentOrders) => [
        ...currentOrders,
        {
          ...order,
          id: order.id || `ORD-${Date.now()}-${currentOrders.length + 1}`,
          date: order.date || getTodayDateKey(),
          status: order.status || 'packing',
        },
      ])
    },
    [setOrders],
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
      addClaim,
      addTransfer,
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
      addClaim,
      addTransfer,
    ],
  )

  return <OrangeFarmContext.Provider value={value}>{children}</OrangeFarmContext.Provider>
}
