const defaultChannels = [
  'The Mall',
  'TikTok',
  'ราดหน้า',
  'ขายส่ง (กก.)',
  'ทั่วไป (กล่อง)',
]

export function getDailyPackingChannels(orders, date) {
  const dailyOrders = orders.filter(
    (order) =>
      order.date === date &&
      (!order.preOrder || order.allocated) &&
      order.status !== 'preorder' &&
      order.status !== 'cancelled',
  )
  const channelNames = [
    ...new Set([
      ...defaultChannels,
      ...dailyOrders
        .map((order) => order.channel)
        .filter((channel) => typeof channel === 'string' && channel.trim()),
    ]),
  ]

  return channelNames.map((name) => {
    const channelTotals = dailyOrders
      .filter((order) => order.channel === name)
      .reduce(
        (totals, order) => ({
          orangeKg:
            totals.orangeKg +
            order.orangeKg +
            (order.transferredInKg || 0) -
            (order.transferredOutKg || 0),
          boxes: totals.boxes + order.boxes,
        }),
        { orangeKg: 0, boxes: 0 },
      )

    return { name, ...channelTotals }
  })
}
