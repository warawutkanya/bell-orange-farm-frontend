export function getBasketTrackingRows(orders, baskets, basketMovements) {
  const returnedByOrder = new Map()
  for (const movement of basketMovements) {
    if (movement.type !== 'return' || !movement.orderId) {
      continue
    }
    returnedByOrder.set(
      movement.orderId,
      (returnedByOrder.get(movement.orderId) || 0) + Number(movement.quantity || 0),
    )
  }

  const rowsByCustomer = new Map()
  for (const order of orders) {
    const sentQuantity = Number(order.basketCount || 0)
    if (
      sentQuantity <= 0 ||
      order.status === 'cancelled' ||
      !order.customerId
    ) {
      continue
    }
    const outstanding = Math.max(
      0,
      sentQuantity - Number(returnedByOrder.get(order.id) || 0),
    )
    if (outstanding <= 0) {
      continue
    }
    const row = {
      id: `order:${order.id}`,
      orderId: order.id,
      customerId: order.customerId,
      customer: order.customer,
      quantityOutstanding: outstanding,
      lastMovement: order.date,
    }
    const customerRows = rowsByCustomer.get(order.customerId) || []
    customerRows.push(row)
    rowsByCustomer.set(order.customerId, customerRows)
  }

  const customerIds = new Set([
    ...rowsByCustomer.keys(),
    ...baskets.map((basket) => basket.customerId),
  ])
  const result = []
  for (const customerId of customerIds) {
    const customerRows = (rowsByCustomer.get(customerId) || [])
      .sort((first, second) =>
        String(first.lastMovement || '').localeCompare(String(second.lastMovement || '')) ||
        first.orderId.localeCompare(second.orderId),
      )
    const basket = baskets.find((item) => item.customerId === customerId)
    const totalByBill = customerRows.reduce(
      (total, row) => total + row.quantityOutstanding,
      0,
    )
    const aggregateQuantity = basket
      ? Number(basket.quantityOutstanding || 0)
      : totalByBill
    let remainingByBill = totalByBill

    if (aggregateQuantity < totalByBill) {
      let legacyReturns = totalByBill - aggregateQuantity
      for (const row of customerRows) {
        const returned = Math.min(row.quantityOutstanding, legacyReturns)
        row.quantityOutstanding -= returned
        legacyReturns -= returned
      }
      remainingByBill = aggregateQuantity
    }

    result.push(...customerRows.filter((row) => row.quantityOutstanding > 0))
    if (aggregateQuantity > remainingByBill) {
      result.push({
        id: `unlinked:${customerId}`,
        orderId: null,
        customerId,
        customer: basket?.customer || customerRows[0]?.customer || 'ไม่ระบุลูกค้า',
        quantityOutstanding: aggregateQuantity - remainingByBill,
        lastMovement: basket?.lastMovement || '',
      })
    }
  }

  return result
}
