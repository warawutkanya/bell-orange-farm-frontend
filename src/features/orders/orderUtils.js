export const salesChannels = [
  'The Mall',
  'TikTok',
  'ราดหน้า',
  'ขายส่ง (กก.)',
  'ทั่วไป (กล่อง)',
]

export const orderProducts = [
  { id: 'grade-3', name: 'ส้มเบอร์ 3', grade: '3', unit: 'กก.', kgPerUnit: 1, unitPrice: 68 },
  { id: 'grade-4', name: 'ส้มเบอร์ 4', grade: '4', unit: 'กก.', kgPerUnit: 1, unitPrice: 58 },
  { id: 'grade-5', name: 'ส้มเบอร์ 5', grade: '5', unit: 'กก.', kgPerUnit: 1, unitPrice: 48 },
  { id: 'grade-6', name: 'ส้มเบอร์ 6', grade: '6', unit: 'กก.', kgPerUnit: 1, unitPrice: 38 },
  {
    id: 'box-3kg',
    name: 'กล่องส้ม 3 กก. (เบอร์ 4)',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 3,
    boxStockKey: '3kg',
    unitPrice: 195,
  },
  {
    id: 'box-5kg',
    name: 'กล่องส้ม 5 กก. (เบอร์ 4)',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 5,
    boxStockKey: '5kg',
    unitPrice: 310,
  },
]

export const orderStatusLabels = {
  packing: 'กำลังจัด',
  ready: 'จัดเสร็จ',
  sent: 'ส่งแล้ว',
  preorder: 'รอจัดสรรส้ม',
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

export function reserveOrderStock(orderItems, stockLots, orangeKgStock, boxStock) {
  const kgByGrade = new Map()
  const boxesByType = new Map()

  for (const item of orderItems) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new Error('จำนวนสินค้าไม่ถูกต้อง')
    }

    kgByGrade.set(
      item.grade,
      (kgByGrade.get(item.grade) || 0) + item.quantity * item.kgPerUnit,
    )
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
  }
}
