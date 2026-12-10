function list(value) {
  return Array.isArray(value) ? value : []
}

function number(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function gradeKey(value) {
  const grade = String(value || '')
  if (grade === 'kg_kan') return 'juicing'
  if (grade.startsWith('kg_')) return grade.slice(3)
  return grade
}

function dateValue(...values) {
  for (const value of values) {
    const match = String(value || '').match(/\d{4}-\d{2}-\d{2}/)
    if (match) return match[0]
  }
  return new Date().toISOString().slice(0, 10)
}

function mapProduct(product, boxes) {
  const targetGrades = list(product.targetGrades).map(gradeKey).filter(Boolean)
  const channelPrices = product.channelPrices || {}
  const channels = Array.isArray(product.channels)
    ? product.channels.map(String)
    : Object.keys(channelPrices)
  const allocations = product.gradeAllocations ||
    (targetGrades.length > 1
      ? Object.fromEntries(targetGrades.map((grade) => [grade, 1 / targetGrades.length]))
      : null)
  const box = boxes.find((entry) => entry.id === product.boxStockId)
  const boxStockKey = product.boxStockId && product.boxStockId !== 'none'
    ? String(box?.id || product.boxStockId)
    : null
  return {
    id: String(product.id),
    name: String(product.name || ''),
    format: String(product.categoryId || (product.unit === 'กก.' ? 'weight' : 'box')),
    grade: targetGrades.length === 1 ? targetGrades[0] : null,
    gradeAllocations: allocations,
    unit: String(product.unit || ''),
    kgPerUnit: number(product.kgDeduct, 1),
    boxStockKey,
    prices: Object.fromEntries(
      channels
        .filter((channel) => Object.hasOwn(channelPrices, channel))
        .map((channel) => [channel, channelPrices[channel]]),
    ),
    active: product.active !== false,
  }
}

function findProduct(item, products) {
  const label = String(item.label || item.name || '').trim().toLowerCase()
  const exact = products.find((product) =>
    label === String(product.name || '').trim().toLowerCase(),
  )
  if (exact) return exact

  const unit = String(item.unit || '')
  const grade = label.match(/(?:เบอร์|เบอร์ส้ม)\s*([3-6])/i)?.[1]
  if (unit === 'กก.' && grade) {
    return products.find((product) =>
      product.unit === 'กก.' &&
      list(product.targetGrades).length === 1 &&
      gradeKey(product.targetGrades[0]) === grade,
    )
  }

  if (unit === 'กล่อง') {
    if (/24\s*ลูก/i.test(label)) {
      return products.find((product) => /24\s*ลูก/i.test(product.name || ''))
    }
    const kg = label.match(/(\d+(?:\.\d+)?)\s*กก/i)?.[1]
    if (kg) {
      const candidates = products.filter((product) =>
        product.unit === 'กล่อง' &&
        Math.abs(number(product.kgDeduct) - Number(kg)) < 0.001 &&
        (!grade || list(product.targetGrades).some((value) => gradeKey(value) === grade)),
      )
      return candidates.find((product) => list(product.targetGrades).length === 1) ||
        candidates.find((product) => product.isMixedPerOrder) ||
        candidates[0]
    }
  }
  return products.find((product) => label.includes(String(product.name || '').toLowerCase()))
}

function mapLot(lot) {
  const receivedKgByGrade = {}
  const remainingKgByGrade = {}
  const costByGrade = {}
  for (const item of list(lot.items)) {
    const grade = gradeKey(item.itemId || item.grade)
    if (!grade) continue
    receivedKgByGrade[grade] = number(receivedKgByGrade[grade]) + number(item.qty)
    remainingKgByGrade[grade] =
      number(remainingKgByGrade[grade]) +
      number(item.remainingQty, lot.closedManual ? 0 : number(item.qty))
    if (item.costPrice != null) costByGrade[grade] = number(item.costPrice)
  }
  if (Object.keys(receivedKgByGrade).length === 0 && lot.itemId) {
    receivedKgByGrade[gradeKey(lot.itemId)] = number(lot.qty)
    remainingKgByGrade[gradeKey(lot.itemId)] = lot.closedManual
      ? 0
      : number(lot.remainingQty ?? lot.qty)
  }
  const receivedKg = Object.values(receivedKgByGrade).reduce((sum, value) => sum + value, 0)
  const remainingKg = Object.values(remainingKgByGrade).reduce((sum, value) => sum + value, 0)
  const values = Object.values(costByGrade)
  return {
    id: String(lot.id),
    lotNo: String(lot.lotNo || lot.id),
    closedManual: Boolean(lot.closedManual),
    source: lot.sourceType === 'own_orchard' ? 'สวนเราเอง' : 'แผงนอก',
    receivedAt: dateValue(lot.receivedDate, lot.receivedAt),
    expiresAt: dateValue(lot.expiryDate, lot.expiresAt),
    receivedKg,
    remainingKg,
    receivedKgByGrade,
    remainingKgByGrade,
    costPerKg: lot.uniformCostPrice ?? (values.length === 1 ? values[0] : null),
    costByGrade: Object.keys(costByGrade).length ? costByGrade : null,
    basketCount: number(lot.basketQty || lot.basketCount),
  }
}

function applyOutboundLotAdjustments(stockLots, outboundLogs) {
  const fifoLots = [...stockLots].sort((a, b) =>
    String(a.receivedAt || '').localeCompare(String(b.receivedAt || '')) ||
    String(a.id || '').localeCompare(String(b.id || '')),
  )
  const movements = list(outboundLogs)
    .map((record, index) => ({
      record,
      index,
      timestamp: Date.parse(record.timestamp || record.isoDate || record.date || ''),
    }))
    .filter(({ record }) => String(record.cat || record.type || '') === 'kg')
    .sort((a, b) => {
      const aTimestamp = Number.isFinite(a.timestamp) ? a.timestamp : 0
      const bTimestamp = Number.isFinite(b.timestamp) ? b.timestamp : 0
      return aTimestamp - bTimestamp || a.index - b.index
    })

  for (const { record } of movements) {
    const grade = gradeKey(record.itemId || record.gradeId || record.grade)
    let remainingQty = number(record.qty ?? record.orangeKg ?? record.quantity)
    if (!grade || remainingQty <= 0) continue

    const lotId = String(record.lotId || '')
    const lotNo = String(record.lotNo || '')
    const hasLotReference = Boolean(lotId || (lotNo && lotNo !== '-'))
    const candidates = hasLotReference
      ? stockLots.filter((lot) =>
        (lotId && lot.id === lotId) || (!lotId && lot.lotNo === lotNo),
      )
      : fifoLots
    if (hasLotReference && candidates.length === 0) continue

    for (const lot of candidates) {
      if (lot.closedManual) continue
      const availableQty = number(lot.remainingKgByGrade[grade])
      const deductedQty = Math.min(availableQty, remainingQty)
      if (deductedQty <= 0) continue
      lot.remainingKgByGrade[grade] = Number((availableQty - deductedQty).toFixed(2))
      remainingQty = Number((remainingQty - deductedQty).toFixed(2))
      if (remainingQty <= 0) break
    }

    for (const lot of candidates) {
      lot.remainingKg = Object.values(lot.remainingKgByGrade).reduce(
        (sum, quantity) => sum + number(quantity),
        0,
      )
    }
  }
}

function mapOrderItem(item, products, boxes, lots, defaultLotNo) {
  const label = String(item.label || item.name || '')
  const product = findProduct(item, products)
  const quantity = number(item.qty ?? item.quantity)
  const unit = String(item.unit || product?.unit || '')
  const kgPerUnit = number(
    item.kgPerUnit ?? item.kgDeduct ?? product?.kgDeduct,
    unit === 'กก.' ? 1 : 1,
  )
  const targetGrades = list(product?.targetGrades).map(gradeKey).filter(Boolean)
  const labelGrade = label.match(/(?:เบอร์|เบอร์ส้ม)\s*([3-6])/i)?.[1]
  const grade = labelGrade || targetGrades[0] || '3'
  const gradeAllocations = !labelGrade && product?.isMixedPerOrder && targetGrades.length > 1
    ? Object.fromEntries(targetGrades.map((key) => [key, 1 / targetGrades.length]))
    : { [grade]: 1 }
  const box = boxes.find((entry) => entry.id === product?.boxStockId)
  const labelBoxId = unit === 'กล่อง' && /24\s*ลูก/i.test(label)
    ? 'box_24_5'
    : unit === 'กล่อง' && /10\s*กก/i.test(label)
      ? 'box_10kg'
      : unit === 'กล่อง' && /5\s*กก/i.test(label)
        ? 'box_5kg'
        : null
  const boxStockKey = product?.boxStockId && product.boxStockId !== 'none'
    ? String(box?.id || product.boxStockId)
    : labelBoxId
      ? String(boxes.find((entry) => entry.id === labelBoxId)?.id || labelBoxId)
    : null
  const unitPrice = number(item.unitPrice)
  const lotNo = String(item.lotNo || defaultLotNo || '')
  const lot = lots.find((entry) => entry.lotNo === lotNo)
  const lotAllocations = lot && lotNo !== 'PREORDER_WAIT'
    ? Object.entries(gradeAllocations).map(([allocatedGrade, share]) => ({
      lotId: String(lot.id),
      grade: allocatedGrade,
      quantityKg: quantity * kgPerUnit * number(share),
    }))
    : []
  return {
    id: String(item.id || product?.id || label),
    productId: product ? String(product.id) : null,
    name: label,
    quantity,
    unit,
    unitPrice,
    kgPerUnit,
    totalPrice: number(item.totalPrice, quantity * unitPrice),
    grade,
    gradeAllocations,
    boxStockKey,
    lotNo,
    lotAllocations,
    details: { ...item, lotNo, lotAllocations },
  }
}

function mapOrder(order, products, boxes, lots) {
  const items = list(order.items).map((item) =>
    mapOrderItem(item, products, boxes, lots, order.lotNo),
  )
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const discount = number(order.discountAmount ?? order.discount)
  const deliveryFee = number(order.shippingCost ?? order.deliveryFee)
  const totalAmount = number(
    order.totalAmount,
    Math.max(0, subtotal - discount + deliveryFee),
  )
  const isPreOrder = Boolean(order.isPreOrder ?? order.preOrder)
  const allocated = order.preOrderStockAllocated !== false && order.allocated !== false
  const isCredit = Boolean(order.isCreditOrder || order.paymentMethod === 'credit')
  const deposit = number(order.preOrderDepositAmount ?? order.deposit)
  const paymentStatus = order.status === 'cancelled'
    ? 'cancelled'
    : order.paymentStatus === 'paid' || order.paymentStatus === 'cash' ||
        order.preOrderPayMode === 'paid_full'
      ? 'paid'
      : isCredit
        ? 'credit'
        : deposit > 0 || isPreOrder || order.paymentStatus === 'unpaid'
          ? 'deposit'
          : 'paid'
  const lotAllocations = items.flatMap((item) => item.lotAllocations)
  const boxAllocationsByType = new Map()
  for (const item of items) {
    if (item.boxStockKey) {
      boxAllocationsByType.set(
        item.boxStockKey,
        (boxAllocationsByType.get(item.boxStockKey) || 0) + item.quantity,
      )
    }
  }
  const stockReservation = isPreOrder && !allocated
    ? null
    : {
      lotAllocations,
      boxAllocations: [...boxAllocationsByType].map(([boxType, quantity]) => ({
        boxType,
        quantity,
      })),
    }
  const boxesCount = items.reduce(
    (sum, item) => sum + (item.boxStockKey ? item.quantity : 0),
    0,
  )
  const orangeKg = items.reduce(
    (sum, item) => sum + item.quantity * item.kgPerUnit,
    0,
  )
  return {
    id: String(order.id),
    customerId: String(order.customerId || 'walk-in'),
    customer: String(order.customerName || order.customer || 'ลูกค้าทั่วไป'),
    customerPhone: String(order.phone || order.customerPhone || ''),
    customerAddress: String(order.address || order.customerAddress || ''),
    channel: String(order.channel || 'general'),
    createdByUsername: String(order.orderTaker || ''),
    date: dateValue(order.createdAt, order.orderDate, order.date, order.deliveryDate),
    deliveryDate: dateValue(order.deliveryDate),
    boxes: Math.round(boxesCount),
    basketCount: number(order.basketCount),
    orangeKg,
    totalAmount,
    costOfGoods: items.reduce((sum, item) =>
      sum + item.quantity * number(item.details.unitCost),
    0),
    boxCostOfGoods: items.reduce((sum, item) =>
      sum + (item.boxStockKey ? item.quantity * number(
        boxes.find((box) => box.id === item.boxStockKey)?.costPrice,
      ) : 0),
    0),
    subtotal,
    discount,
    deliveryFee,
    paymentMethod: isCredit ? 'credit' : 'cash',
    paymentStatus,
    deposit,
    remainingDue: Math.max(0, totalAmount - deposit),
    hasPaymentSlip: Boolean(order.hasPaymentSlip),
    dueDate: order.creditDueDate || order.dueDate || null,
    preOrder: isPreOrder,
    allocated,
    status: isPreOrder && !allocated ? 'preorder' : String(order.status || 'packing'),
    items,
    stockReservation: order.stockReservation || stockReservation,
    transferOrder: Boolean(order.transferOrder),
    transferInMeta: order.transferInMeta || null,
    transferredInKg: number(order.transferredInKg),
    transferredOutKg: number(order.transferredOutKg),
    refundDue: number(order.refundDue),
    refundStatus: order.refundStatus || null,
    refundedAt: order.refundedAt || null,
    cancelledAt: order.cancelledAt || null,
  }
}

function mapCustomer(customer) {
  const phone = String(customer.phone || '')
  return {
    id: String(customer.id),
    name: String(customer.name || ''),
    phone: !phone || phone === '-' ? String(customer.id) : phone,
    address: String(customer.address || ''),
    outstandingBaskets: number(customer.basketsHold ?? customer.outstandingBaskets),
    lifetimeOrders: number(customer.ordersCount ?? customer.lifetimeOrders),
    lifetimeSales: number(customer.lifetimeSales ?? customer.totalSales),
    claimCreditBalance: number(customer.claimCreditBalance),
    priceHistory: Array.isArray(customer.priceHistory) ? customer.priceHistory : [],
  }
}

function mapPayable(payable) {
  const amount = number(payable.amount ?? payable.totalAmount)
  const paidAmount = number(payable.paidAmount)
  const paymentHistory = Array.isArray(payable.payments) ? payable.payments : []
  const lastPayment = paymentHistory[paymentHistory.length - 1]
  return {
    id: String(payable.id),
    type: String(payable.type || 'general'),
    supplier: String(payable.supplier || payable.creditorName || ''),
    description: String(payable.description || ''),
    amount,
    date: dateValue(payable.date, payable.payableDate, payable.createdDate),
    dueDate: dateValue(payable.dueDate, payable.date, payable.createdDate),
    paid: Boolean(payable.paid || payable.status === 'paid' || (amount > 0 && paidAmount >= amount)),
    paidAt: payable.paidAt || payable.lastPaidDate || lastPayment?.paidDate || null,
  }
}

function mapAuditLog(entry, index) {
  const type = String(entry.type || entry.action || 'event')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .slice(0, 60)
  return {
    ...entry,
    id: String(entry.id || `UI-AUD-${index + 1}`),
    actorUserId: null,
    action: `CUSTOMER_APP_${type}`,
    entityType: 'customer_app',
    entityId: String(entry.itemId || entry.id || ''),
  }
}

export function projectCustomerAppState(data, users = []) {
  const orangeRows = list(data.orangeKgStock)
  const boxRows = list(data.boxStock)
  const basketRows = list(data.basketStock)
  const catalog = list(data.productCatalog)
  const customers = list(data.customers).map(mapCustomer)
  const products = catalog.map((product) => mapProduct(product, boxRows))
  const stockLots = list(data.stockLots)
    .filter((lot) => !['basket', 'box'].includes(String(lot.cat || '').toLowerCase()))
    .map(mapLot)
  const orders = list(data.orders).map((order) => mapOrder(order, catalog, boxRows, stockLots))
  for (const lot of stockLots) {
    if (lot.closedManual) {
      lot.remainingKgByGrade = Object.fromEntries(
        Object.keys(lot.receivedKgByGrade).map((grade) => [grade, 0]),
      )
      lot.remainingKg = 0
      continue
    }
    const remaining = { ...lot.receivedKgByGrade }
    for (const order of orders) {
      if (order.status === 'cancelled' || !order.stockReservation) continue
      for (const allocation of order.stockReservation.lotAllocations) {
        if (allocation.lotId !== lot.id) continue
        remaining[allocation.grade] =
          number(remaining[allocation.grade]) - number(allocation.quantityKg)
      }
    }

    lot.remainingKgByGrade = Object.fromEntries(
      Object.entries(remaining).map(([grade, quantity]) => [grade, Math.max(0, quantity)]),
    )
    lot.remainingKg = Object.values(lot.remainingKgByGrade).reduce(
      (sum, quantity) => sum + quantity,
      0,
    )
  }
  applyOutboundLotAdjustments(stockLots, data.outboundLogs)
  const orangeKgStock = Object.fromEntries(
    orangeRows.map((entry) => [gradeKey(entry.id || entry.grade), number(entry.kg)]),
  )
  const boxStock = Object.fromEntries(
    boxRows.map((entry) => [String(entry.id || entry.name), number(entry.count)]),
  )
  const baskets = customers
    .filter((customer) => customer.outstandingBaskets > 0)
    .map((customer) => ({
      id: `BASKET-${customer.id}`,
      customerId: customer.id,
      customer: customer.name,
      quantityOutstanding: customer.outstandingBaskets,
    }))
  const boxCosts = Object.fromEntries(
    boxRows.map((entry) => [String(entry.id || entry.name), number(entry.costPrice)]),
  )
  const masterData = {
    ...(data.systemSettings || {}),
    orangeGrades: orangeRows.map((entry) => ({
      id: gradeKey(entry.id || entry.grade),
      name: String(entry.name || ''),
      costPrice: number(entry.costPrice),
      sellPrice: number(entry.sellPrice),
    })),
    boxTypes: boxRows.map((entry) => ({
      id: String(entry.id || entry.name),
      name: String(entry.name || ''),
      costPrice: number(entry.costPrice),
      max: number(entry.max),
      minAlert: number(entry.minAlert),
    })),
    basketTypes: basketRows.map((entry) => ({
      id: String(entry.id || entry.name),
      name: String(entry.name || ''),
      category: String(entry.category || ''),
    })),
    branches: list(data.radnaBranches),
    boxCategories: list(data.boxCategories),
    orderTakers: list(data.orderTakers),
    receivingSources: list(data.receivingSources),
    pricingChannels: list(data.pricingChannels),
    boxCosts,
    syncUrl: String(data.realtimeConfig?.firebaseUrl || ''),
  }
  const stockThresholds = Object.fromEntries(
    orangeRows.map((entry) => [gradeKey(entry.id || entry.grade), number(entry.minAlert)]),
  )
  const receivingRecords = stockLots.map((lot) => ({
    id: `RCV-${lot.id}`,
    lotId: lot.id,
    source: lot.source,
    date: lot.receivedAt,
    receivedKg: lot.receivedKg,
    basketCount: lot.basketCount,
    costAmount: lot.costPerKg == null
      ? Object.entries(lot.costByGrade || {}).reduce(
        (sum, [grade, cost]) => sum + number(cost) * number(lot.receivedKgByGrade[grade]),
        0,
      )
      : lot.receivedKg * lot.costPerKg,
  }))
  const outboundRecords = list(data.outboundLogs).map((record) => ({
    id: String(record.id),
    type: record.cat || 'outbound',
    destination: String(record.destination || ''),
    date: dateValue(record.date, record.dateTimeDisplay),
    orangeKg: record.unit === 'กก.' ? number(record.qty) : 0,
    basketCount: record.unit === 'ใบ' ? number(record.qty) : 0,
    details: record,
  }))
  const transfersFromAudit = list(data.auditLogs)
    .filter((entry) => entry.type === 'transfer')
    .map((entry) => {
      const transferMeta = orders.find((order) => order.id === String(entry.itemId))?.transferInMeta
      const sourceOrderId = String(
        transferMeta?.fromOrderId ||
        String(entry.reason || '').match(/#([^\s)]+)/)?.[1] ||
        '',
      )
      const destinationOrder = orders.find((order) => order.id === String(entry.itemId))
      return {
        id: String(entry.id),
        sourceOrderId,
        sourceCustomer: String(transferMeta?.fromName || ''),
        destinationType: 'customer',
        destinationOrderId: destinationOrder?.id || String(entry.itemId || ''),
        destination: String(destinationOrder?.customer || ''),
        orangeKg: number(transferMeta?.movedKg ?? entry.systemQtyBefore),
        date: dateValue(entry.timestamp, entry.dateTimeDisplay),
      }
    })
  const transfersFromOrders = orders
    .filter((order) => order.transferOrder && order.transferInMeta)
    .filter((order) => !transfersFromAudit.some((transfer) =>
      transfer.destinationOrderId === order.id,
    ))
    .map((order) => ({
      id: String(order.transferInMeta.trfId || order.id),
      sourceOrderId: String(order.transferInMeta.fromOrderId || ''),
      sourceCustomer: String(order.transferInMeta.fromName || ''),
      destinationType: 'customer',
      destinationOrderId: order.id,
      destination: order.customer,
      orangeKg: number(order.transferInMeta.movedKg),
      date: dateValue(order.transferInMeta.timestamp, order.date),
    }))
  const transfers = [...transfersFromAudit, ...transfersFromOrders]
  const auditLogs = list(data.auditLogs).map(mapAuditLog)
  const payables = list(data.apManualRecords).map(mapPayable)
  const claims = list(data.claimsRegistry).map((claim) => ({
    id: String(claim.id),
    orderId: String(claim.orderId || ''),
    customerId: String(claim.customerId || ''),
    customer: String(claim.customerName || claim.customer || ''),
    issue: String(claim.issue || ''),
    grade: claim.grade || null,
    quantity: number(claim.quantity),
    action: String(claim.action || ''),
    amount: number(claim.amount),
    note: String(claim.note || ''),
    status: String(claim.status || 'open'),
    resolution: claim.resolution || null,
    resolutionAmount: number(claim.resolutionAmount),
    writeOffCost: number(claim.writeOffCost),
    date: dateValue(claim.date, claim.claimDate),
    resolvedAt: claim.resolvedAt || null,
  }))
  const harvestForecasts = list(data.expectedHarvestBatches).map((forecast) => ({
    id: String(forecast.id),
    expectedDate: dateValue(forecast.expectedDate, forecast.date),
    estimatedKg: number(forecast.estimatedKg ?? forecast.totalKg),
    gradeAllocations: forecast.gradeAllocations || {},
    source: String(forecast.source || ''),
    status: String(forecast.status || 'planned'),
    receivedLotId: forecast.receivedLotId || null,
  }))
  const basketInventory = basketRows.map((basket) => ({
    id: String(basket.id || basket.name),
    name: String(basket.name || ''),
    category: String(basket.category || ''),
    quantity: number(basket.count),
    maximum: number(basket.max),
    minAlert: number(basket.minAlert),
    inUse: number(basket.inUse),
  }))
  const basketMovements = list(data.basketMovements).map((movement) => ({
    id: String(movement.id || movement.movementId),
    basketId: String(movement.basketId || movement.itemId || ''),
    basketName: String(movement.basketName || movement.itemName || ''),
    type: String(movement.type || movement.movementType || 'basket'),
    category: String(movement.category || movement.movementCategory || 'basket'),
    lotId: String(movement.lotId || ''),
    lotNo: String(movement.lotNo || ''),
    referenceId: String(movement.referenceId || movement.orderId || ''),
    operatorUserId: String(movement.operatorUserId || ''),
    operatorName: String(movement.operatorName || movement.auditorName || ''),
    quantity: number(movement.quantity),
    quantityBefore: number(movement.quantityBefore),
    quantityAfter: number(movement.quantityAfter),
    reason: String(movement.reason || ''),
    reversedMovementId: String(movement.reversedMovementId || ''),
    reversalReason: String(movement.reversalReason || ''),
    reversedAt: movement.reversedAt || null,
    occurredAt: movement.occurredAt || movement.timestamp || movement.date || null,
    date: dateValue(movement.date, movement.occurredAt, movement.timestamp),
  }))

  return {
    orders,
    stockLots,
    orangeKgStock,
    boxStock,
    baskets,
    claims,
    transfers,
    receivingRecords,
    outboundRecords,
    basketMovements,
    basketInventory,
    auditLogs,
    refundHistory: [],
    payables,
    salesChannels: list(data.pricingChannels).map((channel) => String(channel.name || channel.id)),
    products,
    masterData,
    stockThresholds,
    harvestForecasts,
    users,
    customers,
  }
}

function projectionEntryId(entry) {
  return entry && typeof entry === 'object' && !Array.isArray(entry) && entry.id != null
    ? String(entry.id)
    : null
}

function mergeProjectionValue(current, previous, next) {
  if (JSON.stringify(previous) === JSON.stringify(next)) {
    return structuredClone(current)
  }

  if (Array.isArray(previous) && Array.isArray(next)) {
    const previousIds = previous.map(projectionEntryId)
    const nextIds = next.map(projectionEntryId)
    if (previousIds.every(Boolean) && nextIds.every(Boolean)) {
      const previousById = new Map(previous.map((entry) => [projectionEntryId(entry), entry]))
      const nextById = new Map(next.map((entry) => [projectionEntryId(entry), entry]))
      const result = Array.isArray(current) ? structuredClone(current) : []
      const currentIds = new Set(result.map(projectionEntryId))
      const previousIdSet = new Set(previousIds)
      const nextIdSet = new Set(nextIds)
      const retained = result.filter((entry) =>
        !previousIdSet.has(projectionEntryId(entry)) ||
        nextIdSet.has(projectionEntryId(entry)),
      )

      for (const [id, nextEntry] of nextById) {
        const previousEntry = previousById.get(id)
        if (!previousEntry) {
          if (!currentIds.has(id)) retained.push(structuredClone(nextEntry))
          continue
        }
        if (JSON.stringify(previousEntry) === JSON.stringify(nextEntry)) continue
        const index = retained.findIndex((entry) => projectionEntryId(entry) === id)
        if (index < 0) {
          retained.push(structuredClone(nextEntry))
        } else {
          retained[index] = mergeProjectionValue(retained[index], previousEntry, nextEntry)
        }
      }

      return retained
    }

    return structuredClone(next)
  }

  if (
    previous &&
    next &&
    typeof previous === 'object' &&
    typeof next === 'object' &&
    !Array.isArray(previous) &&
    !Array.isArray(next)
  ) {
    const result = current && typeof current === 'object' && !Array.isArray(current)
      ? structuredClone(current)
      : {}
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)])
    for (const key of keys) {
      if (JSON.stringify(previous[key]) === JSON.stringify(next[key])) continue
      if (!Object.hasOwn(next, key)) {
        delete result[key]
      } else {
        result[key] = mergeProjectionValue(result[key], previous[key], next[key])
      }
    }
    return result
  }

  return structuredClone(next)
}

export function mergeCustomerAppStateProjection(currentState, previousProjection, nextProjection) {
  const merged = structuredClone(currentState)
  for (const [collection, nextValue] of Object.entries(nextProjection)) {
    merged[collection] = mergeProjectionValue(
      currentState[collection],
      previousProjection[collection],
      nextValue,
    )
  }
  return merged
}
