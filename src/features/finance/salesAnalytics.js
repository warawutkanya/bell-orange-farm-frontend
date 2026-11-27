export function getCashBasisRevenue(order, claims = []) {
  const totalAmount = Number(order?.totalAmount)
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return 0
  }

  let receivedAmount = 0
  if (
    order.paymentStatus === 'paid' &&
    ['cash', 'credit'].includes(order.paymentMethod)
  ) {
    receivedAmount = totalAmount
    const reductions = claims
      .filter(
        (claim) =>
          claim.orderId === order.id &&
          claim.status === 'resolved' &&
          claim.resolution === 'reduce_ar',
      )
      .reduce((sum, claim) => {
        const amount = Number(claim.resolutionAmount ?? claim.amount)
        return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0)
      }, 0)

    receivedAmount -= reductions
  } else if (order.paymentStatus === 'deposit') {
    const deposit = Number(order.deposit)
    if (Number.isFinite(deposit) && deposit > 0) {
      receivedAmount = Math.min(totalAmount, deposit)
    }
  }

  return Math.max(0, Number(receivedAmount.toFixed(2)))
}
