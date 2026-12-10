const adminOnlyCollections = [
  'outboundLogs',
  'apManualRecords',
  'expectedHarvestBatches',
  'receivingSources',
]
const operationalSettings = [
  'brandName',
  'autoAllocatePreOrders',
  'lastOrderSeqNo',
  'seedArchiveCleared',
]

function clone(value) {
  return structuredClone(value)
}

function safeUserList(users) {
  return (users || []).map((user) => ({
    username: String(user.username || ''),
    name: String(user.display_name || user.displayName || user.name || ''),
    role: String(user.role || ''),
  }))
}

function canReadAuditLog(role, entry) {
  return role === 'admin' || (role === 'staff' && entry?.type === 'transfer')
}

function forbidden(message) {
  const error = new Error(message)
  error.status = 403
  return error
}

export function createCustomerAppStateView(data, role, users, context = {}) {
  const view = clone(data)
  view.usersDatabase = safeUserList(users)

  if (role === 'order_taker') {
    const username = String(context.username || '')
    view.orders = (Array.isArray(view.orders) ? view.orders : []).filter((order) =>
      String(order.channel || '').toLowerCase() === 'pos' &&
      (!username || String(order.orderTaker || order.createdByUsername || '') === username)
    )
  } else if (role === 'staff' || role === 'admin') {
    view.orders = (Array.isArray(view.orders) ? view.orders : []).filter((order) =>
      String(order.channel || '').toLowerCase() !== 'pos'
    )
  }

  if (role !== 'admin') {
    for (const collection of adminOnlyCollections) {
      view[collection] = []
    }
    view.realtimeConfig = {}
    view.systemSettings = Object.fromEntries(
      operationalSettings
        .filter((setting) => Object.hasOwn(view.systemSettings || {}, setting))
        .map((setting) => [setting, view.systemSettings[setting]]),
    )
    view.auditLogs = (Array.isArray(view.auditLogs) ? view.auditLogs : [])
      .filter((entry) => canReadAuditLog(role, entry))
  }

  return view
}

export function prepareCustomerAppStateWrite(previousData, nextData, role, users, context = {}) {
  const previous = clone(previousData || {})
  const next = clone(nextData)
  const authorizedUsers = safeUserList(users)

  previous.usersDatabase = authorizedUsers
  next.usersDatabase = authorizedUsers

  if (role === 'order_taker') {
    const username = String(context.username || '')
    const previousOrders = Array.isArray(previous.orders) ? previous.orders : []
    const submittedOrders = Array.isArray(next.orders) ? next.orders : []
    for (const order of submittedOrders) {
      const isPos = String(order.channel || '').toLowerCase() === 'pos'
      const owner = String(order.orderTaker || order.createdByUsername || '')
      if (!isPos || (username && owner && owner !== username)) {
        throw forbidden('คนรับออเดอร์สามารถบันทึกเฉพาะออเดอร์ POS ของตนเอง')
      }
    }
    const submittedIds = new Set(submittedOrders.map((order) => order.id))
    for (const previousOrder of previousOrders) {
      const isPosOwned = String(previousOrder.channel || '').toLowerCase() === 'pos'
        && (!username || String(previousOrder.orderTaker || previousOrder.createdByUsername || '') === username)
      if (isPosOwned && !submittedIds.has(previousOrder.id)) {
        throw forbidden('คนรับออเดอร์ไม่สามารถลบออเดอร์ POS ของตนเองจาก snapshot')
      }
    }
    const nonPosOrders = previousOrders.filter((order) =>
      String(order.channel || '').toLowerCase() !== 'pos'
    )
    next.orders = [...nonPosOrders, ...submittedOrders]
  } else if (role === 'staff') {
    const previousOrders = Array.isArray(previous.orders) ? previous.orders : []
    const submittedOrders = Array.isArray(next.orders) ? next.orders : []
    const previousStaffOrders = previousOrders.filter((order) =>
      String(order.channel || '').toLowerCase() !== 'pos'
    )
    const previousStaffOrdersById = new Map(
      previousStaffOrders.map((order) => [order.id, order]),
    )
    const submittedIds = new Set()
    for (const order of submittedOrders) {
      const previousOrder = previousStaffOrdersById.get(order.id)
      if (
        !previousOrder ||
        submittedIds.has(order.id) ||
        String(order.channel || '').toLowerCase() !==
          String(previousOrder.channel || '').toLowerCase()
      ) {
        throw forbidden('พนักงานแก้ไขได้เฉพาะออเดอร์ที่ได้รับอนุญาต')
      }
      submittedIds.add(order.id)
    }
    if (submittedIds.size !== previousStaffOrdersById.size) {
      throw forbidden('พนักงานไม่สามารถเพิ่มหรือลบออเดอร์ได้')
    }
    const posOrders = previousOrders.filter((order) =>
      String(order.channel || '').toLowerCase() === 'pos'
    )
    next.orders = [...posOrders, ...submittedOrders]
  } else if (role === 'admin') {
    const previousOrders = Array.isArray(previous.orders) ? previous.orders : []
    const posOrders = previousOrders.filter((order) =>
      String(order.channel || '').toLowerCase() === 'pos'
    )
    const submittedOnline = Array.isArray(next.orders) ? next.orders.filter((order) =>
      String(order.channel || '').toLowerCase() !== 'pos'
    ) : []
    next.orders = [...posOrders, ...submittedOnline]
  }

  if (role !== 'admin') {
    for (const collection of adminOnlyCollections) {
      next[collection] = clone(previous[collection] ?? [])
    }
    for (const field of ['realtimeConfig', 'systemSettings']) {
      if (field in previous) {
        next[field] = clone(previous[field])
      } else {
        delete next[field]
      }
    }

    const previousLogs = Array.isArray(previous.auditLogs) ? previous.auditLogs : []
    const submittedLogs = Array.isArray(next.auditLogs) ? next.auditLogs : []
    const previousIds = new Set(previousLogs.map((entry) => entry.id))
    const submittedExistingLogs = submittedLogs.filter((entry) => previousIds.has(entry.id))
    const visiblePreviousLogs = previousLogs.filter((entry) => canReadAuditLog(role, entry))
    if (
      submittedExistingLogs.some((entry) => !canReadAuditLog(role, entry)) ||
      JSON.stringify(submittedExistingLogs) !== JSON.stringify(visiblePreviousLogs)
    ) {
      throw forbidden('ไม่อนุญาตให้แก้ไขหรือลบประวัติ Audit')
    }

    const appendedLogs = submittedLogs.filter((entry) => !previousIds.has(entry.id))
    if (role !== 'staff' && appendedLogs.some((entry) => entry.type === 'transfer')) {
      throw forbidden('ไม่อนุญาตให้สร้างประวัติการโยกส้ม')
    }
    next.auditLogs = [...previousLogs, ...appendedLogs]
  }

  return { previous, next }
}
