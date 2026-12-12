import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getTodayDateKey, OrangeFarmContext } from './orangeFarmState.js'
import {
  loadFarmData,
  ORANGE_FARM_STORAGE_KEY,
  saveFarmData,
} from './orangeFarmPersistence.js'
import {
  applyOrderBroadcast,
  isOrderBroadcast,
  rebasePendingOrderStatuses,
} from './orderSync.js'
import { applyOrderTotalsDelta } from './customerOrderTotals.js'
import { createInitialData } from './orangeFarmInitialData.js'
import { fetchWithTimeout } from '../api/fetchWithTimeout.js'

export function OrangeFarmProvider({ children }) {
  const broadcastChannelRef = useRef(null)
  const skipPersistenceRef = useRef(new Set())
  const pendingOrderStatusesRef = useRef(new Map())
  const pendingRemoteRefreshRef = useRef(false)
  const apiRevisionRef = useRef(null)
  const serverSnapshotRef = useRef(null)
  const pendingSnapshotRef = useRef(null)
  const syncRunningRef = useRef(false)
  const [apiStateLoaded, setApiStateLoaded] = useState(false)
  const [apiSyncStatus, setApiSyncStatus] = useState('loading')
  const [apiSyncError, setApiSyncError] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState('local-only')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [syncRetry, setSyncRetry] = useState(0)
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
    if (typeof window === 'undefined' || !apiStateLoaded) {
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
  }, [apiStateLoaded, data])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const controller = new AbortController()
    let active = true
    fetchWithTimeout('/api/state', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const payload = response.headers.get('content-type')?.includes('application/json')
          ? await response.json()
          : null
        if (!response.ok) {
          throw new Error(
            payload?.error || `โหลดข้อมูลจากฐานข้อมูลไม่สำเร็จ (HTTP ${response.status})`,
          )
        }
        if (
          !Number.isSafeInteger(payload?.revision) ||
          payload.revision < 1 ||
          !payload.data ||
          typeof payload.data !== 'object'
        ) {
          throw new Error('ข้อมูลจาก API มีรูปแบบไม่ถูกต้อง')
        }
        if (!active) {
          return
        }
        apiRevisionRef.current = payload.revision
        serverSnapshotRef.current = payload.data
        setData(payload.data)
        setApiStateLoaded(true)
        setApiSyncError('')
        setApiSyncStatus('ready')
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') {
          return
        }
        setApiSyncError(error instanceof Error ? error.message : 'โหลดข้อมูลจากฐานข้อมูลไม่สำเร็จ')
        setApiSyncStatus('error')
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [loadAttempt])

  useEffect(() => {
    if (!apiStateLoaded || apiRevisionRef.current === null) {
      return
    }

    pendingSnapshotRef.current = JSON.parse(JSON.stringify(data))
    if (syncRunningRef.current) {
      return
    }
    syncRunningRef.current = true

    async function flushPendingSnapshot() {
      try {
        while (pendingSnapshotRef.current) {
          const snapshot = pendingSnapshotRef.current
          pendingSnapshotRef.current = null
          if (JSON.stringify(snapshot) === JSON.stringify(serverSnapshotRef.current)) {
            continue
          }

          setApiSyncStatus('saving')
          const response = await fetchWithTimeout('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              revision: apiRevisionRef.current,
              data: snapshot,
            }),
          })
          const payload = response.headers.get('content-type')?.includes('application/json')
            ? await response.json()
            : null
          if (response.status === 409) {
            const latestResponse = await fetchWithTimeout('/api/state', { cache: 'no-store' })
            const latestPayload = latestResponse.headers
              .get('content-type')
              ?.includes('application/json')
              ? await latestResponse.json()
              : null
            if (!latestResponse.ok || !latestPayload?.data) {
              throw new Error(
                latestPayload?.error || 'โหลดข้อมูลล่าสุดหลังเกิดรายการชนกันไม่สำเร็จ',
              )
            }
            apiRevisionRef.current = latestPayload.revision
            serverSnapshotRef.current = latestPayload.data
            const hadPendingStatuses = pendingOrderStatusesRef.current.size > 0
            const rebased = rebasePendingOrderStatuses(
              latestPayload.data,
              pendingOrderStatusesRef.current,
            )
            setData(rebased.data)
            setApiSyncError(
              rebased.hasPendingStatuses ||
                (hadPendingStatuses && !rebased.supersededStatuses)
                ? ''
                : 'มีการแก้ไขข้อมูลจากเครื่องอื่น รายการล่าสุดถูกโหลดแล้ว กรุณาตรวจสอบและทำรายการอีกครั้ง',
            )
            setApiSyncStatus('ready')
            pendingSnapshotRef.current = null
            break
          }
          if (!response.ok) {
            throw new Error(
              payload?.error || `บันทึกข้อมูลลงฐานข้อมูลไม่สำเร็จ (HTTP ${response.status})`,
            )
          }
          if (!Number.isSafeInteger(payload?.revision) || !payload.data) {
            throw new Error('คำตอบจาก API บันทึกข้อมูลมีรูปแบบไม่ถูกต้อง')
          }

          apiRevisionRef.current = payload.revision
          serverSnapshotRef.current = payload.data
          for (const [orderId, pending] of pendingOrderStatusesRef.current) {
            const savedOrder = snapshot.orders.find((order) => order.id === orderId)
            if (savedOrder?.status === pending.status) {
              pendingOrderStatusesRef.current.delete(orderId)
            }
          }
          setApiSyncError('')
          setApiSyncStatus('ready')
        }
      } catch (error) {
        setApiSyncError(error instanceof Error ? error.message : 'บันทึกข้อมูลลงฐานข้อมูลไม่สำเร็จ')
        setApiSyncStatus('error')
        pendingSnapshotRef.current = JSON.parse(JSON.stringify(data))
      } finally {
        syncRunningRef.current = false
        if (
          pendingRemoteRefreshRef.current &&
          pendingSnapshotRef.current === null &&
          pendingOrderStatusesRef.current.size === 0
        ) {
          pendingRemoteRefreshRef.current = false
          refreshRemoteState().catch((error) => {
            console.error('[Orange Farm Sync] Failed to load a deferred realtime update.', error)
            setApiSyncError(error.message)
          })
        }
      }
    }

    flushPendingSnapshot()
  }, [apiStateLoaded, data, syncRetry, refreshRemoteState])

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

  const refreshRemoteState = useCallback(async () => {
    const response = await fetchWithTimeout('/api/state', { cache: 'no-store' })
    const payload = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null
    if (!response.ok || !Number.isSafeInteger(payload?.revision) || !payload?.data) {
      throw new Error(payload?.error || `โหลดข้อมูลเรียลไทม์ไม่สำเร็จ (HTTP ${response.status})`)
    }
    if (payload.revision < apiRevisionRef.current) {
      return
    }
    if (
      syncRunningRef.current ||
      pendingSnapshotRef.current ||
      pendingOrderStatusesRef.current.size > 0
    ) {
      pendingRemoteRefreshRef.current = true
      return
    }
    apiRevisionRef.current = payload.revision
    serverSnapshotRef.current = payload.data
    pendingSnapshotRef.current = null
    setData(payload.data)
    setApiSyncError('')
    setApiSyncStatus('ready')
  }, [])

  const createUser = useCallback(async (user) => {
    const response = await fetchWithTimeout('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user),
    })
    const payload = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null
    if (!response.ok) {
      throw new Error(payload?.error || `สร้างบัญชีผู้ใช้ไม่สำเร็จ (HTTP ${response.status})`)
    }
    await refreshRemoteState()
    return payload
  }, [refreshRemoteState])

  useEffect(() => {
    if (!apiStateLoaded) {
      return undefined
    }

    let active = true
    let retryTimer
    let socket
    let retryDelay = 1000

    async function probeRealtime() {
      try {
        const response = await fetchWithTimeout('/api/health', { cache: 'no-store' })
        const health = response.headers.get('content-type')?.includes('application/json')
          ? await response.json()
          : null
        if (!response.ok || health?.realtime !== true) {
          setRealtimeStatus('local-only')
          retryTimer = window.setTimeout(probeRealtime, 30000)
          return
        }
        connect()
      } catch {
        if (active) {
          setRealtimeStatus('offline')
          retryTimer = window.setTimeout(probeRealtime, 30000)
        }
      }
    }

    function connect() {
      if (!active) {
        return
      }
      setRealtimeStatus('connecting')
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(`${protocol}//${window.location.host}/api/events`)
      socket.onopen = () => {
        retryDelay = 1000
        setRealtimeStatus('connected')
      }
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data)
          if (message.type === 'STATE_UPDATED') {
            refreshRemoteState().catch((error) => {
              console.error('[Orange Farm Sync] Failed to load a realtime update.', error)
              setApiSyncError(error.message)
            })
          } else if (isOrderBroadcast(message)) {
            refreshRemoteState().catch((error) => {
              console.error('[Orange Farm Sync] Failed to load an order update.', error)
              setApiSyncError(error.message)
            })
          }
        } catch (error) {
          console.error('[Orange Farm Sync] Received an invalid realtime message.', error)
        }
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => {
        if (active) {
          setRealtimeStatus('offline')
          retryTimer = window.setTimeout(connect, retryDelay)
          retryDelay = Math.min(retryDelay * 2, 30000)
        }
      }
    }

    probeRealtime()
    return () => {
      active = false
      window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [apiStateLoaded, refreshRemoteState])

  const retryApiSync = useCallback(() => {
    setApiSyncError('')
    if (apiStateLoaded) {
      setApiSyncStatus('saving')
      setSyncRetry((attempt) => attempt + 1)
    } else {
      setApiSyncStatus('loading')
      setLoadAttempt((attempt) => attempt + 1)
    }
  }, [apiStateLoaded])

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
      const existingPending = pendingOrderStatusesRef.current.get(orderId)
      pendingOrderStatusesRef.current.set(orderId, {
        previousStatus: existingPending?.previousStatus || currentOrder.status,
        status,
      })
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
      apiStateLoaded,
      apiSyncStatus,
      apiSyncError,
      realtimeStatus,
      retryApiSync,
      createUser,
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
      apiStateLoaded,
      apiSyncStatus,
      apiSyncError,
      realtimeStatus,
      retryApiSync,
      createUser,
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
