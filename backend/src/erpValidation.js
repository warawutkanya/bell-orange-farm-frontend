function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function addAmount(target, key, amount) {
  target.set(key, (target.get(key) || 0) + amount)
}

export function validateCustomerPayload(body) {
  if (
    !isRecord(body) ||
    typeof body.name !== 'string' ||
    !body.name.trim() ||
    [...body.name.trim()].length > 150 ||
    typeof body.phone !== 'string' ||
    !body.phone.trim() ||
    body.phone.trim().length > 50 ||
    typeof body.address !== 'string' ||
    !body.address.trim()
  ) {
    return 'กรุณาระบุชื่อลูกค้า เบอร์โทร และที่อยู่ให้ถูกต้อง'
  }
  return null
}

export function validateStockReservation(reservation) {
  if (
    !isRecord(reservation) ||
    !Array.isArray(reservation.lotAllocations) ||
    !Array.isArray(reservation.boxAllocations)
  ) {
    return 'ประวัติการตัดสต็อกของบิลไม่ถูกต้อง'
  }

  if (
    reservation.lotAllocations.some(
      (allocation) =>
        !isRecord(allocation) ||
        typeof allocation.grade !== 'string' ||
        !allocation.grade ||
        typeof allocation.lotId !== 'string' ||
        !allocation.lotId ||
        !Number.isFinite(Number(allocation.quantityKg)) ||
        Number(allocation.quantityKg) <= 0,
    )
  ) {
    return 'รายการตัดส้มตามล็อตไม่ถูกต้อง'
  }

  if (
    reservation.boxAllocations.some(
      (allocation) =>
        !isRecord(allocation) ||
        typeof allocation.boxType !== 'string' ||
        !allocation.boxType ||
        !Number.isInteger(Number(allocation.quantity)) ||
        Number(allocation.quantity) <= 0,
    )
  ) {
    return 'รายการตัดกล่องไม่ถูกต้อง'
  }

  return null
}

export function reservationMatchesItems(items, reservation) {
  if (!Array.isArray(items) || validateStockReservation(reservation)) {
    return false
  }

  const expectedKgByGrade = new Map()
  const expectedBoxesByType = new Map()
  for (const item of items) {
    const quantity = Number(item?.quantity)
    const kgPerUnit = Number(item?.kgPerUnit)
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(kgPerUnit) || kgPerUnit <= 0) {
      return false
    }

    const gradeAllocations = item.gradeAllocations || { [item.grade]: 1 }
    if (!isRecord(gradeAllocations)) {
      return false
    }
    const entries = Object.entries(gradeAllocations)
    const allocationTotal = entries.reduce((sum, [, share]) => sum + Number(share || 0), 0)
    if (
      allocationTotal <= 0 ||
      entries.some(
        ([grade, share]) =>
          !grade || !Number.isFinite(Number(share)) || Number(share) < 0,
      )
    ) {
      return false
    }
    for (const [grade, share] of entries) {
      addAmount(
        expectedKgByGrade,
        grade,
        quantity * kgPerUnit * Number(share || 0) / allocationTotal,
      )
    }
    if (item.boxStockKey) {
      addAmount(expectedBoxesByType, item.boxStockKey, quantity)
    }
  }

  const reservedKgByGrade = new Map()
  for (const allocation of reservation.lotAllocations) {
    addAmount(reservedKgByGrade, allocation.grade, Number(allocation.quantityKg))
  }
  const reservedBoxesByType = new Map()
  for (const allocation of reservation.boxAllocations) {
    addAmount(reservedBoxesByType, allocation.boxType, Number(allocation.quantity))
  }

  const matches = (expected, actual) =>
    [...new Set([...expected.keys(), ...actual.keys()])].every(
      (key) => Math.abs((expected.get(key) || 0) - (actual.get(key) || 0)) < 0.000001,
    )
  return matches(expectedKgByGrade, reservedKgByGrade) &&
    matches(expectedBoxesByType, reservedBoxesByType)
}

export function validateOrderPayload(body) {
  const validPaymentMethods = ['cash', 'credit']
  const validPaymentStatuses = ['paid', 'credit', 'deposit']
  const nonNegativeFields = [
    'totalAmount',
    'boxes',
    'basketCount',
    'orangeKg',
    'discount',
    'deliveryFee',
    'deposit',
    'remainingDue',
  ]
  if (
    !isRecord(body) ||
    typeof body.id !== 'string' ||
    !body.id.trim() ||
    body.id.length > 100 ||
    typeof body.customerId !== 'string' ||
    !body.customerId.trim() ||
    typeof body.customer !== 'string' ||
    !body.customer.trim() ||
    typeof body.channel !== 'string' ||
    !body.channel.trim() ||
    !isDateKey(body.date) ||
    (body.deliveryDate != null && !isDateKey(body.deliveryDate)) ||
    (body.dueDate != null && !isDateKey(body.dueDate)) ||
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    !Number.isFinite(Number(body.totalAmount)) ||
    Number(body.totalAmount) < 0 ||
    (body.status != null && !['packing', 'preorder'].includes(body.status)) ||
    (body.paymentMethod != null && !validPaymentMethods.includes(body.paymentMethod)) ||
    (body.paymentStatus != null && !validPaymentStatuses.includes(body.paymentStatus)) ||
    ['preOrder', 'allocated', 'transferOrder'].some(
      (field) => body[field] != null && typeof body[field] !== 'boolean',
    ) ||
    nonNegativeFields.some(
      (field) =>
        body[field] != null &&
        (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0),
    ) ||
    ['boxes', 'basketCount'].some(
      (field) => body[field] != null && !Number.isInteger(Number(body[field])),
    )
  ) {
    return 'ข้อมูลออเดอร์ไม่ครบหรือไม่ถูกต้อง'
  }

  const itemSubtotal = body.items.reduce((sum, item) => {
    if (
      !isRecord(item) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      !Number.isFinite(Number(item.quantity)) ||
      Number(item.quantity) <= 0 ||
      !Number.isFinite(Number(item.kgPerUnit)) ||
      Number(item.kgPerUnit) <= 0 ||
      !Number.isFinite(Number(item.unitPrice)) ||
      Number(item.unitPrice) < 0
    ) {
      return Number.NaN
    }
    return sum + Number(item.quantity) * Number(item.unitPrice)
  }, 0)
  if (!Number.isFinite(itemSubtotal)) {
    return 'รายการสินค้าในออเดอร์ไม่ถูกต้อง'
  }

  const expectedOrangeKg = body.items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.kgPerUnit),
    0,
  )
  const expectedBoxes = body.items.reduce(
    (sum, item) => sum + (item.boxStockKey ? Number(item.quantity) : 0),
    0,
  )
  const subtotal = Number(body.subtotal ?? itemSubtotal)
  const discount = Number(body.discount || 0)
  const deliveryFee = Number(body.deliveryFee || 0)
  const expectedTotal = Math.max(0, subtotal - discount + deliveryFee)
  if (
    !Number.isFinite(subtotal) ||
    Math.abs(subtotal - itemSubtotal) > 0.01 ||
    Math.abs(Number(body.totalAmount) - expectedTotal) > 0.01 ||
    (body.orangeKg != null && Math.abs(Number(body.orangeKg) - expectedOrangeKg) > 0.001) ||
    (body.boxes != null && Number(body.boxes) !== expectedBoxes)
  ) {
    return 'ยอดเงินออเดอร์ไม่ตรงกับรายการสินค้า'
  }

  if (
    !body.transferOrder &&
    !(body.preOrder && !body.allocated) &&
    validateStockReservation(body.stockReservation)
  ) {
    return 'ออเดอร์ที่จัดสรรสต็อกแล้วต้องมีประวัติการตัดสต็อก'
  }
  if (
    !body.transferOrder &&
    !(body.preOrder && !body.allocated) &&
    !reservationMatchesItems(body.items, body.stockReservation)
  ) {
    return 'ประวัติการตัดสต็อกไม่ตรงกับรายการสินค้า'
  }
  return null
}

export function validateReceivingPayload(body) {
  if (
    !isRecord(body) ||
    !['สวนเราเอง', 'แผงนอก'].includes(body.source) ||
    !isDateKey(body.receivedAt) ||
    !isDateKey(body.expiresAt) ||
    body.expiresAt < body.receivedAt ||
    !isRecord(body.remainingKgByGrade) ||
    !Number.isFinite(Number(body.receivedKg)) ||
    Number(body.receivedKg) <= 0 ||
    !Number.isInteger(Number(body.basketCount || 0)) ||
    Number(body.basketCount || 0) < 0
  ) {
    return 'ข้อมูลรับส้มเข้าล็อตไม่ครบหรือไม่ถูกต้อง'
  }

  const quantities = Object.values(body.remainingKgByGrade).map(Number)
  if (quantities.some((quantity) => !Number.isFinite(quantity) || quantity < 0)) {
    return 'จำนวนส้มรายเบอร์ไม่ถูกต้อง'
  }
  const totalKg = quantities.reduce((sum, quantity) => sum + quantity, 0)
  if (Math.abs(totalKg - Number(body.receivedKg)) > 0.001) {
    return 'ยอดรับรวมไม่ตรงกับจำนวนส้มแยกตามเบอร์'
  }

  if (body.source === 'สวนเราเอง') {
    if (!Number.isFinite(Number(body.costPerKg)) || Number(body.costPerKg) <= 0) {
      return 'กรุณาระบุต้นทุนส้มจากสวนให้ถูกต้อง'
    }
  } else if (
    !isRecord(body.costByGrade) ||
    Object.entries(body.remainingKgByGrade).some(
      ([grade, quantity]) =>
        Number(quantity) > 0 &&
        (!Number.isFinite(Number(body.costByGrade[grade])) ||
          Number(body.costByGrade[grade]) <= 0),
    )
  ) {
    return 'กรุณาระบุต้นทุนแผงนอกของส้มทุกเบอร์ที่รับเข้า'
  }
  return null
}
