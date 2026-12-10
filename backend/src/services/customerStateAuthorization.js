export function changedFields(previous, next) {
  const fields = new Set([...Object.keys(previous || {}), ...Object.keys(next || {})])
  return [...fields].filter(
    (field) => JSON.stringify(previous?.[field]) !== JSON.stringify(next?.[field]),
  )
}

function staffCustomerChangesAreMetricsOnly(previous, next) {
  const oldCustomers = new Map(
    (Array.isArray(previous?.customers) ? previous.customers : []).map((customer) => [
      customer.id,
      customer,
    ]),
  )
  const nextCustomers = Array.isArray(next?.customers) ? next.customers : []
  if (oldCustomers.size !== nextCustomers.length) return false
  const metrics = new Set([
    'ordersCount',
    'totalKg',
    'totalBoxes',
    'basketsHold',
    'lifetimeOrders',
    'lifetimeSales',
    'claimCreditBalance',
    'priceHistory',
  ])
  return nextCustomers.every((customer) => {
    const oldCustomer = oldCustomers.get(customer.id)
    if (!oldCustomer) return false
    const fields = new Set([...Object.keys(oldCustomer), ...Object.keys(customer)])
    for (const field of fields) {
      if (
        !metrics.has(field) &&
        JSON.stringify(oldCustomer[field]) !== JSON.stringify(customer[field])
      ) {
        return false
      }
    }
    return true
  })
}

export function authorizeChanges(role, previous, next) {
  if (role === 'admin') return
  if (changedFields(previous, next).includes('usersDatabase')) {
    const error = new Error('จัดการบัญชีผู้ใช้ได้ผ่านหน้า Settings เท่านั้น')
    error.status = 403
    throw error
  }
  const allowed = role === 'order_taker'
    ? new Set([
      'orders', 'orangeKgStock', 'boxStock', 'basketStock',
      'stockLots', 'auditLogs',
    ])
    : role === 'staff'
      ? new Set([
        'orangeKgStock', 'boxStock', 'basketStock', 'stockLots',
        'outboundLogs', 'receivingRecords', 'basketMovements', 'auditLogs', 'orders',
        'customers',
      ])
      : new Set()
  const forbidden = changedFields(previous, next).filter((field) => !allowed.has(field))
  if (forbidden.length > 0) {
    const error = new Error('role นี้ไม่มีสิทธิ์แก้ไขข้อมูลที่ส่งมา')
    error.status = 403
    throw error
  }
  if (
    role === 'staff' &&
    changedFields(previous, next).includes('customers') &&
    !staffCustomerChangesAreMetricsOnly(previous, next)
  ) {
    const error = new Error('พนักงานไม่สามารถแก้ไขข้อมูลทะเบียนลูกค้าได้')
    error.status = 403
    throw error
  }
}
