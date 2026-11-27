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
