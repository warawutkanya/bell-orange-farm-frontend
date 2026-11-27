export const orderStatusLabels = {
  packing: 'กำลังจัด',
  ready: 'จัดเสร็จ',
  sent: 'ส่งแล้ว',
  preorder: 'รอจัดสรรส้ม',
  cancelled: 'ยกเลิกแล้ว',
}

export function getNextOrderStatus(status) {
  if (status === 'packing') {
    return 'ready'
  }
  if (status === 'ready') {
    return 'sent'
  }
  return null
}

export function formatCurrency(amount) {
  return Number(amount || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function calculateOrderTotals(items, discount, deliveryFee) {
  const subtotal = items.reduce(
    (total, item) => total + item.quantity * item.unitPrice,
    0,
  )
  const safeDiscount = Math.max(0, Number(discount) || 0)
  const safeDeliveryFee = Math.max(0, Number(deliveryFee) || 0)
  const total = Math.max(0, subtotal - safeDiscount + safeDeliveryFee)
  return { subtotal, discount: safeDiscount, deliveryFee: safeDeliveryFee, total }
}

export function calculateBoxCost(items, boxCosts) {
  return items.reduce(
    (total, item) =>
      total +
      (item.boxStockKey
        ? Number(item.quantity || 0) * Number(boxCosts?.[item.boxStockKey] || 0)
        : 0),
    0,
  )
}

export function reserveOrderStock(orderItems, stockLots, orangeKgStock, boxStock) {
  const kgByGrade = new Map()
  const boxesByType = new Map()

  for (const item of orderItems) {
    if (
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isFinite(item.kgPerUnit) ||
      item.kgPerUnit <= 0
    ) {
      throw new Error('จำนวนสินค้าไม่ถูกต้อง')
    }

    const gradeAllocations = item.gradeAllocations || { [item.grade]: 1 }
    if (
      Object.entries(gradeAllocations).some(
        ([grade, share]) => !grade || !Number.isFinite(Number(share)) || Number(share) < 0,
      )
    ) {
      throw new Error(`สัดส่วนเบอร์ส้มของสินค้า ${item.name} ไม่ถูกต้อง`)
    }
    const allocationTotal = Object.values(gradeAllocations).reduce(
      (total, share) => total + Number(share || 0),
      0,
    )
    if (allocationTotal <= 0) {
      throw new Error(`สินค้า ${item.name} ไม่มีเบอร์ส้มที่ผูกกับสต็อก`)
    }

    for (const [grade, share] of Object.entries(gradeAllocations)) {
      const requiredKg = item.quantity * item.kgPerUnit * Number(share || 0) / allocationTotal
      kgByGrade.set(grade, (kgByGrade.get(grade) || 0) + requiredKg)
    }
    if (item.boxStockKey) {
      boxesByType.set(
        item.boxStockKey,
        (boxesByType.get(item.boxStockKey) || 0) + item.quantity,
      )
    }
  }

  for (const [grade, requiredKg] of kgByGrade) {
    const lotBalance = stockLots.reduce(
      (total, lot) => total + Number(lot.remainingKgByGrade?.[grade] || 0),
      0,
    )
    if (lotBalance < requiredKg || Number(orangeKgStock[grade] || 0) < requiredKg) {
      throw new Error(`ส้มเบอร์ ${grade} คงเหลือไม่พอ (ต้องการ ${requiredKg} กก.)`)
    }
  }

  for (const [boxType, requiredBoxes] of boxesByType) {
    if (Number(boxStock[boxType] || 0) < requiredBoxes) {
      throw new Error(`กล่อง ${boxType} คงเหลือไม่พอ (ต้องการ ${requiredBoxes} ใบ)`)
    }
  }

  const nextLots = stockLots.map((lot) => ({
    ...lot,
    remainingKgByGrade: { ...lot.remainingKgByGrade },
  }))
  const lotIndexesByAge = nextLots
    .map((lot, index) => ({ index, receivedAt: lot.receivedAt, expiresAt: lot.expiresAt }))
    .sort(
      (first, second) =>
        first.receivedAt.localeCompare(second.receivedAt) ||
        first.expiresAt.localeCompare(second.expiresAt),
    )

  let costOfGoods = 0
  const lotAllocations = []
  for (const [grade, requiredKg] of kgByGrade) {
    let remaining = requiredKg
    for (const { index } of lotIndexesByAge) {
      if (remaining <= 0) {
        break
      }

      const lot = nextLots[index]
      const available = Number(lot.remainingKgByGrade[grade] || 0)
      const used = Math.min(available, remaining)
      if (used > 0) {
        lot.remainingKgByGrade[grade] = available - used
        lot.remainingKg = Math.max(0, Number(lot.remainingKg || 0) - used)
        const costPerKg = Number(lot.costByGrade?.[grade] ?? lot.costPerKg ?? 0)
        costOfGoods += used * costPerKg
        lotAllocations.push({ grade, lotId: lot.id, quantityKg: used })
        remaining -= used
      }
    }
  }

  const nextOrangeKgStock = { ...orangeKgStock }
  for (const [grade, requiredKg] of kgByGrade) {
    nextOrangeKgStock[grade] = Number(nextOrangeKgStock[grade] || 0) - requiredKg
  }

  const nextBoxStock = { ...boxStock }
  for (const [boxType, requiredBoxes] of boxesByType) {
    nextBoxStock[boxType] = Number(nextBoxStock[boxType] || 0) - requiredBoxes
  }

  return {
    stockLots: nextLots,
    orangeKgStock: nextOrangeKgStock,
    boxStock: nextBoxStock,
    costOfGoods,
    stockReservation: {
      lotAllocations,
      boxAllocations: [...boxesByType].map(([boxType, quantity]) => ({ boxType, quantity })),
    },
  }
}

export function restoreReservedOrderStock(order, stockLots, orangeKgStock, boxStock) {
  const reservation = order.stockReservation
  if (
    !reservation ||
    !Array.isArray(reservation.lotAllocations) ||
    !Array.isArray(reservation.boxAllocations)
  ) {
    throw new Error('บิลนี้ไม่มีประวัติการตัดล็อต จึงคืนสต็อกอัตโนมัติไม่ได้')
  }

  const nextLots = stockLots.map((lot) => ({
    ...lot,
    remainingKgByGrade: { ...lot.remainingKgByGrade },
  }))
  const nextOrangeKgStock = { ...orangeKgStock }
  for (const allocation of reservation.lotAllocations) {
    const quantityKg = Number(allocation.quantityKg)
    if (
      typeof allocation.grade !== 'string' ||
      !allocation.grade ||
      !allocation.lotId ||
      !Number.isFinite(quantityKg) ||
      quantityKg <= 0
    ) {
      throw new Error('ประวัติการตัดล็อตของบิลไม่ถูกต้อง')
    }

    const lot = nextLots.find((item) => item.id === allocation.lotId)
    if (!lot) {
      throw new Error(`ไม่พบล็อต ${allocation.lotId} สำหรับคืนสต็อก`)
    }

    lot.remainingKgByGrade[allocation.grade] =
      Number(lot.remainingKgByGrade[allocation.grade] || 0) + quantityKg
    lot.remainingKg = Number(lot.remainingKg || 0) + quantityKg
    nextOrangeKgStock[allocation.grade] =
      Number(nextOrangeKgStock[allocation.grade] || 0) + quantityKg
  }

  const nextBoxStock = { ...boxStock }
  for (const allocation of reservation.boxAllocations) {
    const quantity = Number(allocation.quantity)
    if (
      typeof allocation.boxType !== 'string' ||
      !allocation.boxType ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error('ประวัติการตัดกล่องของบิลไม่ถูกต้อง')
    }
    nextBoxStock[allocation.boxType] = Number(nextBoxStock[allocation.boxType] || 0) + quantity
  }

  return {
    stockLots: nextLots,
    orangeKgStock: nextOrangeKgStock,
    boxStock: nextBoxStock,
  }
}

export function replaceReservedOrderStock(
  order,
  nextItems,
  stockLots,
  orangeKgStock,
  boxStock,
) {
  const restored = restoreReservedOrderStock(order, stockLots, orangeKgStock, boxStock)
  return reserveOrderStock(
    nextItems,
    restored.stockLots,
    restored.orangeKgStock,
    restored.boxStock,
  )
}
