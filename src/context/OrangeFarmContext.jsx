import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getDateKey, getTodayDateKey, OrangeFarmContext } from './orangeFarmState.js'
import {
  loadFarmData,
  ORANGE_FARM_STORAGE_KEY,
  saveFarmData,
} from './orangeFarmPersistence.js'
import { applyOrderBroadcast, isOrderBroadcast } from './orderSync.js'
import { applyOrderTotalsDelta } from './customerOrderTotals.js'
import {
  defaultBaskets,
  defaultBoxStock,
  defaultCustomers,
  defaultMasterData,
  defaultOrangeKgStock,
  defaultPayables,
  defaultProducts,
  defaultSalesChannels,
  defaultStockLots,
} from './orangeFarmDefaults.js'

function getRelativeDateKey(dayOffset) {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  return getDateKey(date)
}

function createInitialData() {
  const today = getTodayDateKey()
  const todayPrefix = `ORD-${today.replace(/-/g, '')}`
  const yesterday = getRelativeDateKey(-1)
  const yesterdayPrefix = `ORD-${yesterday.replace(/-/g, '')}`

  return {
    orders: [
      {
        id: `${yesterdayPrefix}-001`,
        customerId: 'CUS-001',
        customer: 'เฮียตี๋ ค้าส่งผลไม้',
        channel: 'ขายส่ง (กก.)',
        customerPhone: '080-000-1001',
        customerAddress: 'ตลาดไท อ.คลองหลวง จ.ปทุมธานี',
        items: [{
          id: 'grade-5',
          name: 'ส้มสายน้ำผึ้ง เบอร์ 5',
          quantity: 80,
          unit: 'กก.',
          unitPrice: 32,
          kgPerUnit: 1,
          grade: '5',
        }],
        boxes: 0,
        basketCount: 0,
        orangeKg: 80,
        totalAmount: 2560,
        subtotal: 2560,
        costOfGoods: 2280,
        boxCostOfGoods: 0,
        paymentMethod: 'credit',
        paymentStatus: 'credit',
        remainingDue: 2560,
        dueDate: getRelativeDateKey(6),
        status: 'sent',
        date: yesterday,
        deliveryDate: today,
        stockReservation: {
          lotAllocations: [{ lotId: 'LOT-20261120-01', grade: '5', quantityKg: 80 }],
          boxAllocations: [],
        },
      },
      {
        id: `${todayPrefix}-001`,
        customerId: 'CUS-007',
        customer: 'คุณน้ำฝน (TikTok Shop)',
        channel: 'TikTok',
        customerPhone: '080-000-1007',
        customerAddress: 'อ.เมือง จ.นนทบุรี',
        items: [
          {
            id: 'box-3kg',
            name: 'กล่อง TikTok ส้มสายน้ำผึ้ง 3 กก.',
            quantity: 5,
            unit: 'กล่อง',
            unitPrice: 215,
            kgPerUnit: 3,
            grade: '4',
            boxStockKey: 'กล่อง TikTok 3 กก.',
          },
          {
            id: 'box-5kg',
            name: 'กล่องหูหิ้วทอง ส้มสายน้ำผึ้ง 5 กก.',
            quantity: 2,
            unit: 'กล่อง',
            unitPrice: 350,
            kgPerUnit: 5,
            grade: '4',
            boxStockKey: 'กล่องหูหิ้วทอง 5 กก.',
          },
        ],
        boxes: 7,
        orangeKg: 25,
        totalAmount: 1775,
        subtotal: 1775,
        costOfGoods: 712.5,
        boxCostOfGoods: 77.5,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        remainingDue: 0,
        dueDate: today,
        status: 'packing',
        date: today,
        stockReservation: {
          lotAllocations: [{ lotId: 'LOT-20261120-01', grade: '4', quantityKg: 25 }],
          boxAllocations: [
            { boxType: 'กล่อง TikTok 3 กก.', quantity: 5 },
            { boxType: 'กล่องหูหิ้วทอง 5 กก.', quantity: 2 },
          ],
        },
      },
      {
        id: `${yesterdayPrefix}-002`,
        customerId: 'CUS-003',
        customer: 'Gourmet Market - The Mall Siam Paragon',
        channel: 'The Mall',
        customerPhone: '080-000-1003',
        customerAddress: '991 ศูนย์การค้าสยามพารากอน เขตปทุมวัน กรุงเทพฯ',
        items: [{
          id: 'box-5kg',
          name: 'กล่องหูหิ้วทอง ส้มสายน้ำผึ้ง 5 กก.',
          quantity: 16,
          unit: 'กล่อง',
          unitPrice: 380,
          kgPerUnit: 5,
          grade: '4',
          boxStockKey: 'กล่องหูหิ้วทอง 5 กก.',
        }],
        boxes: 16,
        basketCount: 0,
        orangeKg: 80,
        totalAmount: 6080,
        subtotal: 6080,
        costOfGoods: null,
        boxCostOfGoods: 0,
        paymentMethod: 'cash',
        paymentStatus: 'deposit',
        deposit: 5000,
        remainingDue: 1080,
        dueDate: getRelativeDateKey(7),
        preOrder: true,
        allocated: false,
        status: 'preorder',
        date: yesterday,
        deliveryDate: getRelativeDateKey(7),
        stockReservation: null,
      },
      {
        id: `${todayPrefix}-002`,
        customerId: 'CUS-004',
        customer: 'ร้านราดหน้าป้าภา สาขา 1',
        channel: 'ราดหน้า',
        customerPhone: '080-000-1004',
        customerAddress: 'ต.เวียง อ.ฝาง จ.เชียงใหม่',
        items: [{
          id: 'grade-6',
          name: 'ส้มสายน้ำผึ้ง เบอร์ 6',
          quantity: 30,
          unit: 'กก.',
          unitPrice: 38,
          kgPerUnit: 1,
          grade: '6',
        }],
        boxes: 0,
        basketCount: 0,
        orangeKg: 30,
        totalAmount: 1140,
        subtotal: 1140,
        costOfGoods: 750,
        boxCostOfGoods: 0,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        remainingDue: 0,
        dueDate: today,
        status: 'ready',
        date: today,
        stockReservation: {
          lotAllocations: [{ lotId: 'LOT-20261122-01', grade: '6', quantityKg: 30 }],
          boxAllocations: [],
        },
      },
      {
        id: `ORD-${getRelativeDateKey(-3).replace(/-/g, '')}-001`,
        customerId: 'CUS-002',
        customer: 'เจ๊หงส์ ส้มสด',
        channel: 'ขายส่ง (กก.)',
        customerPhone: '080-000-1002',
        customerAddress: 'ตลาดสี่มุมเมือง อ.ลำลูกกา จ.ปทุมธานี',
        items: [{
          id: 'grade-4',
          name: 'ส้มสายน้ำผึ้ง เบอร์ 4',
          quantity: 20,
          unit: 'กก.',
          unitPrice: 38,
          kgPerUnit: 1,
          grade: '4',
        }],
        boxes: 0,
        orangeKg: 20,
        totalAmount: 760,
        subtotal: 760,
        costOfGoods: 570,
        boxCostOfGoods: 0,
        paymentMethod: 'cash',
        paymentStatus: 'cancelled',
        remainingDue: 0,
        refundDue: 760,
        refundStatus: null,
        status: 'cancelled',
        date: getRelativeDateKey(-3),
      },
    ],
    stockLots: defaultStockLots,
    orangeKgStock: defaultOrangeKgStock,
    boxStock: defaultBoxStock,
    baskets: defaultBaskets,
    claims: [],
    transfers: [],
    receivingRecords: [],
    outboundRecords: [],
    basketMovements: [],
    auditLogs: [],
    refundHistory: [],
    payables: defaultPayables,
    salesChannels: defaultSalesChannels,
    products: defaultProducts,
    masterData: defaultMasterData,
    stockThresholds: { '3': 45, '4': 50, '5': 45, '6': 30, juicing: 25 },
    users: [
      { id: 'USR-001', username: 'admin', displayName: 'ผู้ดูแลระบบ', role: 'admin' },
      { id: 'USR-002', username: 'order_taker', displayName: 'พนักงานรับออเดอร์', role: 'order_taker' },
      { id: 'USR-003', username: 'staff', displayName: 'พนักงาน', role: 'staff' },
    ],
    customers: defaultCustomers,
  }
}

export function OrangeFarmProvider({ children }) {
  const broadcastChannelRef = useRef(null)
  const skipPersistenceRef = useRef(new Set())
  const [data, setData] = useState(() => {
    if (typeof window === 'undefined') {
      return createInitialData()
    }

    try {
      return loadFarmData(window.localStorage, createInitialData)
    } catch (error) {
      console.error('[Orange Farm] Failed to load saved farm data.', error)
      return createInitialData()
    }
  })

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    try {
      const serializedData = JSON.stringify(data)
      if (skipPersistenceRef.current.delete(serializedData)) {
        return
      }
      saveFarmData(window.localStorage, data)
    } catch (error) {
      console.error('[Orange Farm] Failed to save farm data.', error)
    }
  }, [data])

  const applyOrderMessage = useCallback((message, skipPersistence = false) => {
    setData((currentData) => {
      const orders = applyOrderBroadcast(currentData.orders, message)
      if (orders === currentData.orders) {
        return currentData
      }
      const nextData = { ...currentData, orders }
      if (skipPersistence) {
        skipPersistenceRef.current.add(JSON.stringify(nextData))
      }
      return nextData
    })
  }, [])

  const broadcastOrderEvent = useCallback((type, order) => {
    try {
      broadcastChannelRef.current?.postMessage({ type, order })
    } catch (error) {
      console.error('[Orange Farm] Failed to broadcast an order update.', error)
    }
  }, [])

  const applyRemoteOrderEvent = useCallback(
    (message) => {
      applyOrderMessage(message)
      if (isOrderBroadcast(message)) {
        broadcastOrderEvent(message.type, message.order)
      }
    },
    [applyOrderMessage, broadcastOrderEvent],
  )

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') {
      return undefined
    }

    const channel = new BroadcastChannel('orange_farm_sync')
    broadcastChannelRef.current = channel
    const handleMessage = (event) => applyOrderMessage(event.data, true)
    channel.addEventListener('message', handleMessage)

    return () => {
      channel.removeEventListener('message', handleMessage)
      channel.close()
      if (broadcastChannelRef.current === channel) {
        broadcastChannelRef.current = null
      }
    }
  }, [applyOrderMessage])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    function handleStorageChange(event) {
      if (event.key !== ORANGE_FARM_STORAGE_KEY || !event.newValue) {
        return
      }

      try {
        const nextData = loadFarmData(
          { getItem: () => event.newValue },
          createInitialData,
        )
        setData((currentData) => {
          if (JSON.stringify(currentData) === JSON.stringify(nextData)) {
            return currentData
          }
          skipPersistenceRef.current.add(JSON.stringify(nextData))
          return nextData
        })
      } catch (error) {
        console.error('[Orange Farm] Failed to synchronize saved data from another tab.', error)
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [])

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
  const addRefundRecord = useCallback(
    (refund) => prependRecord('refundHistory', refund),
    [prependRecord],
  )
  const addClaim = useCallback(
    (claim) => updateField('claims', (currentClaims) => [claim, ...currentClaims]),
    [updateField],
  )
  const updateClaim = useCallback(
    (claimId, updates) =>
      updateField('claims', (currentClaims) =>
        currentClaims.map((claim) =>
          claim.id === claimId ? { ...claim, ...updates } : claim,
        ),
      ),
    [updateField],
  )
  const removeClaim = useCallback(
    (claimId) =>
      updateField('claims', (currentClaims) =>
        currentClaims.filter((claim) => claim.id !== claimId),
      ),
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
      broadcastOrderEvent('ORDER_CREATED', savedOrder)
    },
    [data.orders.length, setOrders, updateField, broadcastOrderEvent],
  )

  const updateOrder = useCallback(
    (orderId, updates) => {
      const currentOrder = data.orders.find((order) => order.id === orderId)
      if (!currentOrder) {
        throw new Error(`ไม่พบบิล ${orderId} สำหรับแก้ไข`)
      }
      const updatedOrder = { ...currentOrder, ...updates }
      setOrders((currentOrders) =>
        currentOrders.map((order) => (order.id === orderId ? updatedOrder : order)),
      )
      updateField('customers', (currentCustomers) =>
        applyOrderTotalsDelta(currentCustomers, currentOrder, updatedOrder),
      )
      broadcastOrderEvent('ORDER_UPDATED', updatedOrder)
    },
    [data.orders, setOrders, updateField, broadcastOrderEvent],
  )

  const updateOrderStatus = useCallback(
    (orderId, status) => {
      const currentOrder = data.orders.find((order) => order.id === orderId)
      if (!currentOrder) {
        return
      }
      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === orderId ? { ...order, status } : order,
        ),
      )
      broadcastOrderEvent('ORDER_STATUS_CHANGED', { ...currentOrder, status })
    },
    [data.orders, setOrders, broadcastOrderEvent],
  )

  const cancelOrder = useCallback(
    (orderId, updates) => {
      const currentOrder = data.orders.find((order) => order.id === orderId)
      if (!currentOrder) {
        throw new Error(`ไม่พบบิล ${orderId} สำหรับยกเลิก`)
      }
      const cancelledOrder = { ...currentOrder, ...updates, status: 'cancelled' }
      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === orderId ? cancelledOrder : order,
        ),
      )
      broadcastOrderEvent('ORDER_CANCELLED', cancelledOrder)
    },
    [data.orders, setOrders, broadcastOrderEvent],
  )

  const value = useMemo(
    () => ({
      ...data,
      setOrders,
      addOrder,
      updateOrder,
      updateOrderStatus,
      cancelOrder,
      applyRemoteOrderEvent,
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
      updateClaim,
      removeClaim,
      addTransfer,
      addReceivingRecord,
      addOutboundRecord,
      addBasketMovement,
      addAuditLog,
      addRefundRecord,
    }),
    [
      data,
      setOrders,
      addOrder,
      updateOrder,
      updateOrderStatus,
      cancelOrder,
      applyRemoteOrderEvent,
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
      updateClaim,
      removeClaim,
      addTransfer,
      addReceivingRecord,
      addOutboundRecord,
      addBasketMovement,
      addAuditLog,
      addRefundRecord,
    ],
  )

  return <OrangeFarmContext.Provider value={value}>{children}</OrangeFarmContext.Provider>
}
