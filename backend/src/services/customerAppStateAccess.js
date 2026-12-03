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

export function createCustomerAppStateView(data, role, users) {
  const view = clone(data)
  view.usersDatabase = safeUserList(users)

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

export function prepareCustomerAppStateWrite(previousData, nextData, role, users) {
  const previous = clone(previousData || {})
  const next = clone(nextData)
  const authorizedUsers = safeUserList(users)

  previous.usersDatabase = authorizedUsers
  next.usersDatabase = authorizedUsers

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
