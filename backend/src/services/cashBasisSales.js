function amount(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function getCashBasisRevenue(order, claims = []) {
  const totalAmount = amount(order?.totalAmount)
  if (
    totalAmount <= 0 ||
    order?.status === 'cancelled' ||
    order?.paymentStatus === 'cancelled'
  ) {
    return 0
  }

  let receivedAmount = 0
  if (
    order.paymentStatus === 'paid' &&
    ['cash', 'credit'].includes(order.paymentMethod)
  ) {
    const reductions = claims
      .filter(
        (claim) =>
          claim.orderId === order.id &&
          claim.status === 'resolved' &&
          claim.resolution === 'reduce_ar',
      )
      .reduce((sum, claim) => {
        const reduction = amount(claim.resolutionAmount ?? claim.amount)
        return sum + Math.max(0, reduction)
      }, 0)
    receivedAmount = totalAmount - reductions
  } else if (order.paymentStatus === 'deposit') {
    receivedAmount = Math.min(totalAmount, Math.max(0, amount(order.deposit)))
  }

  return Math.max(0, Number(receivedAmount.toFixed(2)))
}

export function createCashBasisSalesReport(state) {
  const byChannel = {}
  const byDate = {}
  let revenue = 0
  let costOfGoods = 0
  let orderCount = 0

  for (const order of state.orders) {
    const orderRevenue = getCashBasisRevenue(order, state.claims)
    if (orderRevenue <= 0) {
      continue
    }

    revenue += orderRevenue
    orderCount += 1
    const channel = order.channel || 'ไม่ระบุช่องทาง'
    byChannel[channel] = (byChannel[channel] || 0) + orderRevenue
    const date = order.date || 'ไม่ระบุวันที่'
    byDate[date] = (byDate[date] || 0) + orderRevenue

    const orderCost =
      Math.max(0, amount(order.costOfGoods)) +
      Math.max(0, amount(order.boxCostOfGoods))
    costOfGoods += order.totalAmount > 0
      ? orderCost * Math.min(1, orderRevenue / amount(order.totalAmount))
      : 0
  }

  return {
    revenue: Number(revenue.toFixed(2)),
    costOfGoods: Number(costOfGoods.toFixed(2)),
    grossProfit: Number((revenue - costOfGoods).toFixed(2)),
    orderCount,
    byChannel,
    byDate,
  }
}
