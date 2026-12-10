export function changedFields(previous, next) {
  const fields = new Set([...Object.keys(previous || {}), ...Object.keys(next || {})])
  return [...fields].filter(
    (field) => JSON.stringify(previous?.[field]) !== JSON.stringify(next?.[field]),
  )
}

const staffCustomerMetricFields = new Set([
  'ordersCount',
  'totalKg',
  'totalBoxes',
  'basketsHold',
  'lifetimeOrders',
  'lifetimeSales',
  'claimCreditBalance',
  'priceHistory',
])

const staffCustomerProfileFields = new Set([
  'category',
  'name',
  'phone',
  'address',
  'province',
  'district',
  'subdistrict',
  'zipcode',
  'addrDetail',
  'notes',
])

function isStaffOwnedOrder(order, username) {
  return Boolean(username) &&
    [order.orderTaker, order.createdByUsername].some((owner) => String(owner || '') === username)
}

function staffCustomerChangesAreAuthorized(previous, next, username) {
  const oldCustomers = new Map(
    (Array.isArray(previous?.customers) ? previous.customers : []).map((customer) => [
      customer.id,
      customer,
    ]),
  )
  const nextCustomers = Array.isArray(next?.customers) ? next.customers : []
  const nextCustomerIds = nextCustomers.map((customer) => customer.id)
  if (new Set(nextCustomerIds).size !== nextCustomerIds.length) return false
  const retainedCustomerIds = nextCustomerIds.filter((id) => oldCustomers.has(id))
  if (
    retainedCustomerIds.length !== oldCustomers.size ||
    [...oldCustomers.keys()].some((id, index) => retainedCustomerIds[index] !== id)
  ) {
    return false
  }

  const previousOrders = new Map(
    (Array.isArray(previous?.orders) ? previous.orders : []).map((order) => [order.id, order]),
  )
  const changedOwnedOrderCustomerIds = new Set(
    (Array.isArray(next?.orders) ? next.orders : [])
      .filter((order) => {
        const oldOrder = previousOrders.get(order.id)
        return isStaffOwnedOrder(order, username) &&
          (!oldOrder || JSON.stringify(oldOrder) !== JSON.stringify(order))
      })
      .map((order) => String(order.customerId || ''))
      .filter(Boolean),
  )

  return nextCustomers.every((customer) => {
    const oldCustomer = oldCustomers.get(customer.id)
    if (!oldCustomer) {
      return changedOwnedOrderCustomerIds.has(String(customer.id)) &&
        Object.keys(customer).every((field) =>
          field === 'id' ||
          staffCustomerMetricFields.has(field) ||
          staffCustomerProfileFields.has(field),
        )
    }

    const fields = new Set([...Object.keys(oldCustomer), ...Object.keys(customer)])
    let profileChanged = false
    for (const field of fields) {
      if (
        JSON.stringify(oldCustomer[field]) === JSON.stringify(customer[field])
      ) {
        continue
      }
      if (staffCustomerMetricFields.has(field)) continue
      if (staffCustomerProfileFields.has(field)) {
        profileChanged = true
        continue
      }
      return false
    }
    return !profileChanged ||
      changedOwnedOrderCustomerIds.has(String(customer.id))
  })
}

export function authorizeChanges(role, previous, next, context = {}) {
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
    !staffCustomerChangesAreAuthorized(previous, next, String(context.username || ''))
  ) {
    const error = new Error('พนักงานไม่สามารถแก้ไขข้อมูลทะเบียนลูกค้าได้')
    error.status = 403
    throw error
  }
}
