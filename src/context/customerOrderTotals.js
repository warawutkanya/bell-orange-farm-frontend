function getOrderContribution(order) {
  const totalAmount = Number(order?.totalAmount)
  if (
    !order?.customerId ||
    order.status === 'cancelled' ||
    !Number.isFinite(totalAmount) ||
    totalAmount <= 0
  ) {
    return null
  }

  return { customerId: order.customerId, totalAmount }
}

export function applyOrderTotalsDelta(customers, previousOrder, nextOrder) {
  const deltas = new Map()
  const previous = getOrderContribution(previousOrder)
  const next = getOrderContribution(nextOrder)

  if (previous) {
    deltas.set(previous.customerId, {
      orders: -1,
      sales: -previous.totalAmount,
    })
  }
  if (next) {
    const currentDelta = deltas.get(next.customerId) || { orders: 0, sales: 0 }
    deltas.set(next.customerId, {
      orders: currentDelta.orders + 1,
      sales: currentDelta.sales + next.totalAmount,
    })
  }

  return customers.map((customer) => {
    const delta = deltas.get(customer.id)
    if (!delta) {
      return customer
    }

    return {
      ...customer,
      lifetimeOrders: Math.max(0, Number(customer.lifetimeOrders || 0) + delta.orders),
      lifetimeSales: Math.max(0, Number(customer.lifetimeSales || 0) + delta.sales),
    }
  })
}
