const orderEventTypes = new Set([
  'ORDER_CREATED',
  'ORDER_UPDATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_CANCELLED',
])

export function isOrderBroadcast(message) {
  return (
    orderEventTypes.has(message?.type) &&
    typeof message.order?.id === 'string' &&
    Boolean(message.order.id)
  )
}

export function applyOrderBroadcast(orders, message) {
  const order = message?.order
  if (!isOrderBroadcast(message)) {
    return orders
  }

  const existingIndex = orders.findIndex((item) => item.id === order.id)
  if (existingIndex === -1) {
    return [...orders, order]
  }

  return orders.map((item) => (item.id === order.id ? order : item))
}

export function rebasePendingOrderStatuses(data, pendingStatuses) {
  let changed = false
  let supersededStatuses = false
  const orderIds = new Set(data.orders.map((order) => order.id))
  const orders = data.orders.map((order) => {
    const pending = pendingStatuses.get(order.id)
    if (!pending) {
      return order
    }

    if (order.status === pending.status) {
      pendingStatuses.delete(order.id)
      return order
    }
    if (order.status !== pending.previousStatus) {
      pendingStatuses.delete(order.id)
      supersededStatuses = true
      return order
    }

    changed = true
    return { ...order, status: pending.status }
  })
  for (const orderId of pendingStatuses.keys()) {
    if (!orderIds.has(orderId)) {
      pendingStatuses.delete(orderId)
      supersededStatuses = true
    }
  }

  return {
    data: changed ? { ...data, orders } : data,
    hasPendingStatuses: pendingStatuses.size > 0,
    supersededStatuses,
  }
}
