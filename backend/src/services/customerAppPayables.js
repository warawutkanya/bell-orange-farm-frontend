function dateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const match = String(value || '').match(/\d{4}-\d{2}-\d{2}/)
  return match ? match[0] : ''
}

function orderItems(value) {
  if (Array.isArray(value)) return value
  if (value === null || value === undefined || value === '') return []
  if (typeof value !== 'string') {
    throw new Error('รายการสินค้าออเดอร์ในฐานข้อมูลไม่ถูกต้อง')
  }
  let parsed
  try {
    parsed = JSON.parse(value)
  } catch (error) {
    throw new Error('รายการสินค้าออเดอร์ในฐานข้อมูลไม่ถูกต้อง', { cause: error })
  }
  if (!Array.isArray(parsed)) {
    throw new Error('รายการสินค้าออเดอร์ในฐานข้อมูลไม่ถูกต้อง')
  }
  return parsed
}

function mapDatabasePayable(row) {
  const totalAmount = Math.max(0, Number(row.amount ?? row.totalAmount) || 0)
  const isPaid = row.paid === true || row.paid === 1 || row.paid === '1'
  const createdDate = dateValue(row.payable_date || row.date || row.createdDate)
  const paidDate = dateValue(row.paid_at || row.paidAt || row.lastPaidDate) || createdDate
  return {
    id: String(row.payable_id || row.id),
    type: String(row.payable_type || row.type || 'general'),
    createdDate,
    creditorName: String(row.supplier || row.creditorName || ''),
    description: String(row.description || ''),
    totalAmount,
    paidAmount: isPaid
      ? totalAmount
      : Math.max(0, Number(row.paidAmount) || 0),
    creditDays: 0,
    dueDate: dateValue(row.due_date || row.dueDate) || createdDate,
    status: isPaid ? 'paid' : 'unpaid',
    lastPaidDate: isPaid ? paidDate : '',
    payments: isPaid
      ? [{
        amount: totalAmount,
        paidDate,
        method: 'บันทึกชำระจากฐานข้อมูล',
        note: '',
        by: '',
      }]
      : [],
  }
}

function isRepresentedByStockLot(record, stockLots) {
  return stockLots.some((lot) => {
    if (!lot?.isCreditPayable) return false
    const lotId = String(lot.id || '')
    const lotNo = String(lot.lotNo || '')
    return record.id === String(lot.apPayableId || lotId) ||
      Boolean(lotNo && record.description.includes(lotNo))
  })
}

function dateSpanDays(fromDate, toDate) {
  const from = dateValue(fromDate)
  const to = dateValue(toDate)
  if (!from || !to) return 0
  const fromTime = Date.parse(`${from}T00:00:00Z`)
  const toTime = Date.parse(`${to}T00:00:00Z`)
  return Number.isFinite(fromTime) && Number.isFinite(toTime)
    ? Math.max(0, Math.round((toTime - fromTime) / 86_400_000))
    : 0
}

export function mapDatabaseCreditOrder(order) {
  if (!order || String(order.channel || '').toLowerCase() === 'pos') return null
  const isCredit = order.isCreditOrder ||
    order.paymentMethod === 'credit' ||
    order.paymentStatus === 'credit'
  if (!isCredit || order.status === 'cancelled' || order.paymentStatus === 'cancelled') {
    return null
  }

  const orderDate = dateValue(order.date || order.orderDate || order.deliveryDate)
  const deliveryDate = dateValue(order.deliveryDate || order.date || order.orderDate)
  const creditDueDate = dateValue(order.creditDueDate || order.dueDate || deliveryDate)
  const paid = order.paymentStatus === 'paid'
  const items = orderItems(order.items).map((item) => {
    const details = item.details && typeof item.details === 'object' ? item.details : {}
    return {
      ...details,
      ...item,
      label: String(item.label || item.name || details.label || details.name || ''),
      qty: Number(item.qty ?? item.quantity) || 0,
      unitPrice: Number(item.unitPrice) || 0,
      unit: String(item.unit || details.unit || ''),
      kgDeductPerUnit: Number(item.kgPerUnit ?? item.kgDeductPerUnit ?? details.kgPerUnit) || 0,
      boxId: item.boxId || item.boxStockKey || details.boxId || '',
    }
  })

  return {
    id: String(order.id || ''),
    orderNo: String(order.orderNo || order.id || ''),
    customerId: String(order.customerId || ''),
    customerName: String(order.customerName || order.customer || 'ลูกค้าทั่วไป'),
    phone: String(order.phone || order.customerPhone || ''),
    address: String(order.address || order.customerAddress || ''),
    channel: String(order.channel || 'general'),
    orderDate,
    deliveryDate,
    queueNo: Number(order.queueNo) || 0,
    items,
    totalAmount: Number(order.totalAmount) || 0,
    subtotal: Number(order.subtotal) || 0,
    discountAmount: Number(order.discountAmount ?? order.discount) || 0,
    shippingCost: Number(order.shippingCost ?? order.deliveryFee) || 0,
    isCreditOrder: true,
    paymentStatus: paid ? 'paid' : 'unpaid',
    paymentMethod: paid
      ? (order.paymentMethod === 'credit' ? 'รับชำระแล้ว' : String(order.paymentMethod || 'รับชำระแล้ว'))
      : 'credit',
    paymentNote: String(order.paymentNote || ''),
    paidAtDate: dateValue(order.paidAtDate) || (paid ? orderDate : ''),
    paidAtTime: String(order.paidAtTime || ''),
    creditDueDate,
    creditDays: Number(order.creditDays) || dateSpanDays(deliveryDate, creditDueDate),
    hasPaymentSlip: Boolean(order.hasPaymentSlip),
    status: String(order.status || 'packing'),
  }
}

export function mapDatabaseCreditOrders(orders) {
  const uniqueOrders = new Map()
  for (const order of Array.isArray(orders) ? orders : []) {
    const mapped = mapDatabaseCreditOrder(order)
    if (mapped && !uniqueOrders.has(mapped.id)) uniqueOrders.set(mapped.id, mapped)
  }
  return [...uniqueOrders.values()]
}

export function mergeDatabasePayables(data, payableRows) {
  const next = structuredClone(data || {})
  const records = Array.isArray(next.apManualRecords) ? next.apManualRecords : []
  const existingIds = new Set(records.map((record) => String(record?.id || '')))
  const stockLots = Array.isArray(next.stockLots) ? next.stockLots : []
  const additions = (Array.isArray(payableRows) ? payableRows : [])
    .map(mapDatabasePayable)
    .filter((record) =>
      !existingIds.has(record.id) &&
      !isRepresentedByStockLot(record, stockLots),
    )

  if (Array.isArray(next.apManualRecords) || additions.length > 0) {
    next.apManualRecords = [...records, ...additions]
  }
  return next
}
