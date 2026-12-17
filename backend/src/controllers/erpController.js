import { randomUUID } from 'node:crypto'
import {
  validateCustomerPayload,
  validateOrderPayload,
  validateReceivingPayload,
  validateStockReservation,
} from '../erpValidation.js'
import { orderEventTypes } from '../events/orangeEvents.js'

const orderSelectColumns = `
  order_id, customer_id, customer_name, customer_phone, customer_address,
  channel, created_by_username, order_date, delivery_date, boxes, basket_count,
  orange_kg, total_amount, cost_of_goods, box_cost_of_goods, subtotal, discount,
  delivery_fee, payment_method, payment_status, deposit, remaining_due, due_date,
  pre_order, allocated, status, items, payment_slip_available,
  stock_reservation_ledger, transfer_order, transferred_in_kg,
  transferred_out_kg, refund_due, refund_status, refunded_at, cancelled_at
`

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function readJson(value, fallback) {
  if (value === null || value === undefined) {
    return fallback
  }
  if (typeof value !== 'string') {
    return value
  }
  try {
    return JSON.parse(value)
  } catch (error) {
    throw new Error('ข้อมูล JSON ในฐานข้อมูลไม่ถูกต้อง', { cause: error })
  }
}

function dateKey(value) {
  return value == null ? null : String(value).slice(0, 10)
}

function mapOrderRow(row) {
  return {
    id: row.order_id,
    customerId: row.customer_id,
    customer: row.customer_name,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    channel: row.channel,
    createdByUsername: row.created_by_username || '',
    date: dateKey(row.order_date),
    deliveryDate: dateKey(row.delivery_date),
    boxes: Number(row.boxes),
    basketCount: Number(row.basket_count),
    orangeKg: Number(row.orange_kg),
    totalAmount: Number(row.total_amount),
    costOfGoods: row.cost_of_goods == null ? null : Number(row.cost_of_goods),
    boxCostOfGoods: Number(row.box_cost_of_goods),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    deliveryFee: Number(row.delivery_fee),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    deposit: Number(row.deposit),
    remainingDue: Number(row.remaining_due),
    dueDate: dateKey(row.due_date),
    preOrder: Boolean(row.pre_order),
    allocated: Boolean(row.allocated),
    status: row.status,
    items: readJson(row.items, []),
    hasPaymentSlip: Boolean(row.payment_slip_available),
    stockReservation: readJson(row.stock_reservation_ledger, null),
    transferOrder: Boolean(row.transfer_order),
    transferredInKg: Number(row.transferred_in_kg),
    transferredOutKg: Number(row.transferred_out_kg),
    refundDue: Number(row.refund_due),
    refundStatus: row.refund_status,
    refundedAt: dateKey(row.refunded_at),
    cancelledAt: dateKey(row.cancelled_at),
  }
}

function mapCustomerRow(row) {
  return {
    id: row.customer_id,
    name: row.name,
    phone: row.phone,
    address: row.address,
    outstandingBaskets: Number(row.outstanding_baskets),
    lifetimeOrders: Number(row.lifetime_orders),
    lifetimeSales: Number(row.lifetime_sales),
    priceHistory: readJson(row.price_history, []),
  }
}

function parseAllocations(reservation) {
  const validationError = validateStockReservation(reservation)
  if (validationError) {
    throw httpError(409, validationError)
  }
}

export async function updateStockForReservation(connection, reservation, direction) {
  parseAllocations(reservation)
  const lots = new Map()
  let costOfGoods = 0

  for (const allocation of reservation.lotAllocations) {
    let lot = lots.get(allocation.lotId)
    if (!lot) {
      const [rows] = await connection.execute(
        'SELECT lot_id, remaining_kg, remaining_kg_by_grade, cost_per_kg, cost_by_grade FROM stock_lots WHERE lot_id = ? FOR UPDATE',
        [allocation.lotId],
      )
      if (rows.length === 0) {
        throw httpError(409, `ไม่พบล็อต ${allocation.lotId}`)
      }
      lot = {
        ...rows[0],
        remaining_kg: Number(rows[0].remaining_kg),
        remaining_kg_by_grade: readJson(rows[0].remaining_kg_by_grade, {}),
        cost_by_grade: readJson(rows[0].cost_by_grade, {}),
      }
      lots.set(allocation.lotId, lot)
    }

    const quantityKg = Number(allocation.quantityKg)
    const availableKg = Number(lot.remaining_kg_by_grade[allocation.grade] || 0)
    if (direction < 0 && availableKg < quantityKg) {
      throw httpError(409, `ล็อต ${allocation.lotId} ส้มเบอร์ ${allocation.grade} คงเหลือไม่พอ`)
    }
    if (direction < 0 && lot.remaining_kg < quantityKg) {
      throw httpError(409, `ล็อต ${allocation.lotId} มีน้ำหนักคงเหลือไม่พอ`)
    }

    lot.remaining_kg_by_grade[allocation.grade] = availableKg + direction * quantityKg
    lot.remaining_kg += direction * quantityKg
    if (direction < 0) {
      const costPerKg = Number(
        lot.cost_by_grade?.[allocation.grade] ?? lot.cost_per_kg ?? 0,
      )
      costOfGoods += quantityKg * costPerKg
    }
  }

  for (const lot of lots.values()) {
    await connection.execute(
      'UPDATE stock_lots SET remaining_kg = ?, remaining_kg_by_grade = ? WHERE lot_id = ?',
      [
        lot.remaining_kg,
        JSON.stringify(lot.remaining_kg_by_grade),
        lot.lot_id,
      ],
    )
  }

  const boxes = new Map()
  let boxCostOfGoods = 0
  for (const allocation of reservation.boxAllocations) {
    const boxType = allocation.boxType
    let box = boxes.get(boxType)
    if (!box) {
      const [rows] = await connection.execute(
        'SELECT box_type, quantity, unit_cost FROM inventory_boxes WHERE box_type = ? FOR UPDATE',
        [boxType],
      )
      if (rows.length === 0) {
        throw httpError(409, `ไม่พบกล่อง ${boxType} ในคลัง`)
      }
      box = {
        ...rows[0],
        quantity: Number(rows[0].quantity),
        unit_cost: Number(rows[0].unit_cost),
      }
      boxes.set(boxType, box)
    }

    const quantity = Number(allocation.quantity)
    if (direction < 0 && box.quantity < quantity) {
      throw httpError(409, `กล่อง ${boxType} คงเหลือไม่พอ`)
    }
    box.quantity += direction * quantity
    if (direction < 0) {
      boxCostOfGoods += quantity * box.unit_cost
    }
  }

  for (const box of boxes.values()) {
    await connection.execute(
      'UPDATE inventory_boxes SET quantity = ? WHERE box_type = ?',
      [box.quantity, box.box_type],
    )
  }

  return { costOfGoods, boxCostOfGoods }
}

async function withTransaction(pool, callback) {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const result = await callback(connection)
    await connection.commit()
    return result
  } catch (error) {
    try {
      await connection.rollback()
    } catch (rollbackError) {
      console.error('[Orange Farm API] Failed to roll back a transaction.', rollbackError)
    }
    throw error
  } finally {
    connection.release()
  }
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function createErpController(pool, events) {
  function publishOrder(type, order) {
    if (!Object.values(orderEventTypes).includes(type)) {
      throw new Error(`Unsupported order event type: ${type}`)
    }
    events.emit('order-event', { type, order })
  }

  return {
    getOrders: async (request, response, next) => {
      try {
        if (request.user.role === 'staff') {
          return response.status(200).json([])
        }
        if (request.user.role === 'order_taker') {
          const [rows] = await pool.execute(
            `SELECT ${orderSelectColumns}
             FROM orders
             WHERE LOWER(channel) = 'pos' AND created_by_username = ?
             ORDER BY order_date DESC, created_at DESC`,
            [request.user.username],
          )
          return response.status(200).json(rows.map(mapOrderRow))
        }
        const [rows] = await pool.execute(
          `SELECT ${orderSelectColumns}
           FROM orders
           WHERE LOWER(channel) <> 'pos'
           ORDER BY order_date DESC, created_at DESC`,
        )
        return response.status(200).json(rows.map(mapOrderRow))
      } catch (error) {
        return next(error)
      }
    },

    createOrder: async (request, response, next) => {
      const validationError = validateOrderPayload(request.body)
      if (validationError) {
        return response.status(400).json({ error: validationError })
      }
      const requestedChannel = String(request.body?.channel || '').toLowerCase()
      if (request.user.role === 'order_taker' && requestedChannel !== 'pos') {
        return response.status(403).json({ error: 'คนรับออเดอร์สร้างได้เฉพาะออเดอร์ POS' })
      }
      if (request.user.role === 'admin' && requestedChannel === 'pos') {
        return response.status(403).json({ error: 'Admin รับออเดอร์เฉพาะช่องทางออนไลน์' })
      }
      if (!['admin', 'order_taker'].includes(request.user.role)) {
        return response.status(403).json({ error: 'บทบาทนี้ไม่มีสิทธิ์สร้างออเดอร์' })
      }

      try {
        const order = request.body
        const result = await withTransaction(pool, async (connection) => {
          const isUnallocatedPreOrder = order.preOrder && !order.allocated
          const isTransfer = Boolean(order.transferOrder)
          const costs = !isUnallocatedPreOrder && !isTransfer
            ? await updateStockForReservation(connection, order.stockReservation, -1)
            : { costOfGoods: null, boxCostOfGoods: Number(order.boxCostOfGoods || 0) }
          if (!isTransfer) {
            const [customerRows] = await connection.execute(
              'SELECT customer_id FROM customers WHERE customer_id = ? FOR UPDATE',
              [order.customerId],
            )
            if (customerRows.length === 0) {
              throw httpError(404, 'ไม่พบข้อมูลลูกค้าของออเดอร์นี้')
            }
          }
          const dueDate = order.dueDate || order.date
          const values = [
            order.id,
            order.customerId,
            order.customer,
            order.customerPhone || '',
            order.customerAddress || '',
            order.channel,
            request.user.username,
            order.date,
            order.deliveryDate || null,
            Number(order.boxes || 0),
            Number(order.basketCount || 0),
            Number(order.orangeKg || 0),
            Number(order.totalAmount),
            costs.costOfGoods == null ? null : costs.costOfGoods,
            costs.boxCostOfGoods,
            Number(order.subtotal ?? order.totalAmount),
            Number(order.discount || 0),
            Number(order.deliveryFee || 0),
            order.paymentMethod || 'cash',
            order.paymentStatus || 'paid',
            Number(order.deposit || 0),
            Number(order.remainingDue || 0),
            dueDate,
            Boolean(order.preOrder),
            Boolean(order.allocated),
            order.status || (order.preOrder ? 'preorder' : 'packing'),
            JSON.stringify(order.items),
            order.stockReservation ? JSON.stringify(order.stockReservation) : null,
            Boolean(order.transferOrder),
            Number(order.transferredInKg || 0),
            Number(order.transferredOutKg || 0),
            Number(order.refundDue || 0),
          ]
          await connection.execute(
            `INSERT INTO orders (
              order_id, customer_id, customer_name, customer_phone, customer_address,
              channel, created_by_username, order_date, delivery_date, boxes, basket_count, orange_kg,
              total_amount, cost_of_goods, box_cost_of_goods, subtotal, discount,
              delivery_fee, payment_method, payment_status, deposit, remaining_due,
              due_date, pre_order, allocated, status, items, stock_reservation_ledger,
              transfer_order, transferred_in_kg, transferred_out_kg, refund_due
            ) VALUES (${values.map(() => '?').join(', ')})`,
            values,
          )
          await connection.execute(
            `INSERT INTO audit_logs (
              audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
              module, action_type, reference_id, before_json, after_json, reason, details
            ) VALUES (?, ?, ?, 'CREATE_ORDER', 'order', ?, 'orders', 'CREATE', ?, NULL, ?, NULL, ?)`,
            [
              `AUD-${randomUUID()}`,
              request.user.id,
              request.user.role,
              order.id,
              order.id,
              JSON.stringify(order),
              JSON.stringify({
                channel: order.channel,
                createdByUsername: request.user.username,
                role: request.user.role,
              }),
            ],
          )

          if (Number(order.totalAmount) > 0) {
            await connection.execute(
              `UPDATE customers
               SET lifetime_orders = lifetime_orders + 1,
                   lifetime_sales = lifetime_sales + ?
               WHERE customer_id = ?`,
              [Number(order.totalAmount), order.customerId],
            )
          }
          const basketCount = Number(order.basketCount || 0)
          if (basketCount > 0) {
            const [basketRows] = await connection.execute(
              'SELECT basket_id FROM baskets WHERE customer_id = ? FOR UPDATE',
              [order.customerId],
            )
            const basketId = basketRows[0]?.basket_id || `BASKET-${randomUUID()}`
            if (basketRows.length > 0) {
              await connection.execute(
                `UPDATE baskets
                 SET quantity_outstanding = quantity_outstanding + ?,
                     customer_name = ?, last_movement = ?
                 WHERE basket_id = ?`,
                [basketCount, order.customer, order.date, basketId],
              )
            } else {
              await connection.execute(
                `INSERT INTO baskets (
                  basket_id, customer_id, customer_name, quantity_outstanding, last_movement
                ) VALUES (?, ?, ?, ?, ?)`,
                [basketId, order.customerId, order.customer, basketCount, order.date],
              )
            }
            await connection.execute(
              `UPDATE customers
               SET outstanding_baskets = outstanding_baskets + ?
               WHERE customer_id = ?`,
              [basketCount, order.customerId],
            )
            await connection.execute(
              `INSERT INTO basket_movements (
                movement_id, basket_id, customer_id, customer_name, movement_type,
                quantity, movement_date
              ) VALUES (?, ?, ?, ?, 'sent-with-order', ?, ?)`,
              [`BM-${randomUUID()}`, basketId, order.customerId, order.customer, basketCount, order.date],
            )
          }

          const [rows] = await connection.execute(
            `SELECT ${orderSelectColumns} FROM orders WHERE order_id = ?`,
            [order.id],
          )
          return mapOrderRow(rows[0])
        })
        publishOrder('ORDER_CREATED', result)
        return response.status(201).json(result)
      } catch (error) {
        return next(error)
      }
    },

    updateOrderStatus: async (request, response, next) => {
      const nextStatus = request.body?.status
      if (!['ready', 'sent'].includes(nextStatus)) {
        return response.status(400).json({ error: 'สถานะออเดอร์ไม่ถูกต้อง' })
      }

      try {
        const order = await withTransaction(pool, async (connection) => {
          const [rows] = await connection.execute(
            `SELECT ${orderSelectColumns} FROM orders WHERE order_id = ? FOR UPDATE`,
            [request.params.id],
          )
          if (rows.length === 0) {
            throw httpError(404, 'ไม่พบบิลที่ต้องการเปลี่ยนสถานะ')
          }
          const current = mapOrderRow(rows[0])
          const channel = String(current.channel || '').toLowerCase()
          if (request.user.role === 'order_taker') {
            if (channel !== 'pos' || current.createdByUsername !== request.user.username) {
              throw httpError(403, 'คนรับออเดอร์แก้ไขได้เฉพาะบิล POS ของตนเอง')
            }
          } else if (request.user.role === 'admin') {
            if (channel === 'pos') {
              throw httpError(403, 'Admin ไม่สามารถแก้ไขสถานะบิล POS')
            }
          }
          if (current.status === nextStatus) return { order: current, changed: false }
          const validTransition =
            (current.status === 'packing' && nextStatus === 'ready') ||
            (current.status === 'ready' && nextStatus === 'sent')
          if (!validTransition) {
            throw httpError(409, 'ไม่สามารถข้ามขั้นตอนสถานะของบิลได้')
          }
          await connection.execute(
            'UPDATE orders SET status = ? WHERE order_id = ?',
            [nextStatus, current.id],
          )
          await connection.execute(
            `INSERT INTO audit_logs (
              audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
              module, action_type, reference_id, before_json, after_json, reason, details
            ) VALUES (?, ?, ?, 'CHANGE_ORDER_STATUS', 'order', ?, 'orders', 'STATUS_CHANGE', ?, ?, ?, NULL, ?)`,
            [
              `AUD-${randomUUID()}`,
              request.user.id,
              request.user.role,
              current.id,
              current.id,
              JSON.stringify({ status: current.status }),
              JSON.stringify({ status: nextStatus }),
              JSON.stringify({ currentStatus: current.status, nextStatus }),
            ],
          )
          return { order: { ...current, status: nextStatus }, changed: true }
        })
        if (order.changed) {
          publishOrder('ORDER_STATUS_CHANGED', order.order)
        }
        return response.status(200).json(order.order)
      } catch (error) {
        return next(error)
      }
    },

    cancelOrder: async (request, response, next) => {
      try {
        const order = await withTransaction(pool, async (connection) => {
          const [rows] = await connection.execute(
            `SELECT ${orderSelectColumns} FROM orders WHERE order_id = ? FOR UPDATE`,
            [request.params.id],
          )
          if (rows.length === 0) {
            throw httpError(404, 'ไม่พบบิลที่ต้องการยกเลิก')
          }
          const current = mapOrderRow(rows[0])
          if (String(current.channel || '').toLowerCase() === 'pos') {
            throw httpError(403, 'Admin ไม่สามารถยกเลิกบิล POS ผ่าน API ออเดอร์ออนไลน์')
          }
          if (current.status === 'sent' || current.status === 'cancelled' || current.transferOrder) {
            throw httpError(409, 'บิลที่ส่งแล้วหรือรายการโยกส้มยกเลิกไม่ได้')
          }
          if (!(current.preOrder && !current.allocated)) {
            await updateStockForReservation(connection, current.stockReservation, 1)
          }

          const basketCount = Number(current.basketCount || 0)
          if (basketCount > 0) {
            const [basketRows] = await connection.execute(
              'SELECT basket_id, quantity_outstanding FROM baskets WHERE customer_id = ? FOR UPDATE',
              [current.customerId],
            )
            if (basketRows.length > 0) {
              const returned = Math.min(
                basketCount,
                Number(basketRows[0].quantity_outstanding),
              )
              await connection.execute(
                `UPDATE baskets
                 SET quantity_outstanding = quantity_outstanding - ?, last_movement = CURDATE()
                 WHERE basket_id = ?`,
                [returned, basketRows[0].basket_id],
              )
              await connection.execute(
                `UPDATE customers
                 SET outstanding_baskets = GREATEST(0, outstanding_baskets - ?)
                 WHERE customer_id = ?`,
                [returned, current.customerId],
              )
              if (returned > 0) {
                await connection.execute(
                  `INSERT INTO basket_movements (
                    movement_id, basket_id, customer_id, customer_name, movement_type,
                    quantity, movement_date
                  ) VALUES (?, ?, ?, ?, 'cancel-order', ?, CURDATE())`,
                  [
                    `BM-${randomUUID()}`,
                    basketRows[0].basket_id,
                    current.customerId,
                    current.customer,
                    returned,
                  ],
                )
              }
            }
          }

          const refundDue =
            current.paymentStatus === 'paid'
              ? current.totalAmount
              : current.deposit
          await connection.execute(
            `UPDATE orders
             SET status = 'cancelled', payment_status = 'cancelled', remaining_due = 0,
                 refund_due = ?, cancelled_at = CURDATE()
             WHERE order_id = ?`,
            [refundDue, current.id],
          )
          if (current.totalAmount > 0) {
            await connection.execute(
              `UPDATE customers
               SET lifetime_orders = GREATEST(0, lifetime_orders - 1),
                   lifetime_sales = GREATEST(0, lifetime_sales - ?)
               WHERE customer_id = ?`,
              [current.totalAmount, current.customerId],
            )
          }
          await connection.execute(
            `INSERT INTO audit_logs (
              audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
              module, action_type, reference_id, before_json, after_json, reason, details
            ) VALUES (?, ?, ?, 'CANCEL_ORDER', 'order', ?, 'orders', 'CANCEL', ?, ?, ?, NULL, ?)`,
            [
              `AUD-${randomUUID()}`,
              request.user.id,
              request.user.role,
              current.id,
              current.id,
              JSON.stringify({ status: current.status, paymentStatus: current.paymentStatus }),
              JSON.stringify({ status: 'cancelled', refundDue }),
              JSON.stringify({ stockRestored: true, refundDue }),
            ],
          )
          return {
            ...current,
            status: 'cancelled',
            paymentStatus: 'cancelled',
            remainingDue: 0,
            refundDue,
            cancelledAt: new Date().toISOString().slice(0, 10),
          }
        })
        publishOrder('ORDER_CANCELLED', order)
        return response.status(200).json(order)
      } catch (error) {
        return next(error)
      }
    },

    getInventory: async (_request, response, next) => {
      try {
        const [lotRows] = await pool.execute(
          `SELECT lot_id, source, received_at, expires_at, received_kg, remaining_kg,
                  remaining_kg_by_grade, cost_per_kg, cost_by_grade, basket_count
           FROM stock_lots ORDER BY received_at, expires_at, lot_id`,
        )
        const [boxRows] = await pool.execute(
          'SELECT box_type, quantity, unit_cost FROM inventory_boxes ORDER BY box_type',
        )
        const orangeKgStock = {}
        const stockLots = lotRows.map((row) => {
          const remainingKgByGrade = readJson(row.remaining_kg_by_grade, {})
          for (const [grade, quantity] of Object.entries(remainingKgByGrade)) {
            orangeKgStock[grade] = Number(orangeKgStock[grade] || 0) + Number(quantity || 0)
          }
          return {
            id: row.lot_id,
            source: row.source,
            receivedAt: dateKey(row.received_at),
            expiresAt: dateKey(row.expires_at),
            receivedKg: Number(row.received_kg),
            remainingKg: Number(row.remaining_kg),
            remainingKgByGrade,
            costPerKg: row.cost_per_kg == null ? null : Number(row.cost_per_kg),
            costByGrade: readJson(row.cost_by_grade, null),
            basketCount: Number(row.basket_count),
          }
        })
        const boxStock = Object.fromEntries(
          boxRows.map((row) => [row.box_type, Number(row.quantity)]),
        )
        const boxCosts = Object.fromEntries(
          boxRows.map((row) => [row.box_type, Number(row.unit_cost)]),
        )
        return response.status(200).json({ stockLots, orangeKgStock, boxStock, boxCosts })
      } catch (error) {
        return next(error)
      }
    },

    receiveStockLot: async (request, response, next) => {
      const validationError = validateReceivingPayload(request.body)
      if (validationError) {
        return response.status(400).json({ error: validationError })
      }

      try {
        const input = request.body
        const lotId = typeof input.id === 'string' && input.id.trim()
          ? input.id.trim()
          : `LOT-${randomUUID()}`
        const receivedKgByGrade = { ...input.remainingKgByGrade }
        const cost = Object.entries(receivedKgByGrade).reduce(
          (sum, [grade, quantity]) =>
            sum +
            Number(quantity) *
              Number(
                input.source === 'สวนเราเอง'
                  ? input.costPerKg
                  : input.costByGrade[grade],
              ),
          0,
        )
        const result = await withTransaction(pool, async (connection) => {
          await connection.execute(
            `INSERT INTO stock_lots (
              lot_id, source, received_at, expires_at, received_kg, remaining_kg,
              received_kg_by_grade, remaining_kg_by_grade, cost_per_kg, cost_by_grade,
              basket_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              lotId,
              input.source,
              input.receivedAt,
              input.expiresAt,
              Number(input.receivedKg),
              Number(input.receivedKg),
              JSON.stringify(receivedKgByGrade),
              JSON.stringify(receivedKgByGrade),
              input.source === 'สวนเราเอง' ? Number(input.costPerKg) : null,
              input.source === 'สวนเราเอง' ? null : JSON.stringify(input.costByGrade),
              Number(input.basketCount || 0),
            ],
          )
          if (Number(input.basketCount || 0) > 0) {
            const basketId = 'BASKET-ORCHARD-TRUCK'
            await connection.execute(
              `INSERT INTO baskets (
                basket_id, customer_id, customer_name, quantity_outstanding, last_movement
              ) VALUES (?, 'ORCHARD-TRUCK', 'รถสวน', ?, ?)
              ON DUPLICATE KEY UPDATE
                quantity_outstanding = quantity_outstanding + VALUES(quantity_outstanding),
                last_movement = VALUES(last_movement)`,
              [basketId, Number(input.basketCount), input.receivedAt],
            )
            await connection.execute(
              `INSERT INTO basket_movements (
                movement_id, basket_id, customer_id, customer_name, movement_type,
                quantity, movement_date
              ) VALUES (?, ?, 'ORCHARD-TRUCK', 'รถสวน', 'received-with-lot', ?, ?)`,
              [`BM-${randomUUID()}`, basketId, Number(input.basketCount), input.receivedAt],
            )
          }
          if (input.source === 'แผงนอก') {
            await connection.execute(
              `INSERT INTO payables (
                payable_id, payable_type, supplier, description, amount,
                payable_date, due_date, paid
              ) VALUES (?, 'ผลส้ม', 'แผงนอก', ?, ?, ?, ?, 0)`,
              [
                `AP-${randomUUID()}`,
                `รับส้มล็อต ${lotId}`,
                cost,
                input.receivedAt,
                addDays(input.receivedAt, 7),
              ],
            )
          }
          return {
            id: lotId,
            source: input.source,
            receivedAt: input.receivedAt,
            expiresAt: input.expiresAt,
            receivedKg: Number(input.receivedKg),
            remainingKg: Number(input.receivedKg),
            remainingKgByGrade: receivedKgByGrade,
            costPerKg: input.source === 'สวนเราเอง' ? Number(input.costPerKg) : null,
            costByGrade: input.source === 'สวนเราเอง' ? null : input.costByGrade,
            basketCount: Number(input.basketCount || 0),
            cost,
          }
        })
        events.emit('inventory:updated', result)
        return response.status(201).json(result)
      } catch (error) {
        return next(error)
      }
    },

    getCustomers: async (_request, response, next) => {
      try {
        const [rows] = await pool.execute(
          `SELECT customer_id, name, phone, address, outstanding_baskets,
                  lifetime_orders, lifetime_sales, price_history
           FROM customers ORDER BY name, customer_id`,
        )
        return response.status(200).json(rows.map(mapCustomerRow))
      } catch (error) {
        return next(error)
      }
    },

    createCustomer: async (request, response, next) => {
      const validationError = validateCustomerPayload(request.body)
      if (validationError) {
        return response.status(400).json({ error: validationError })
      }

      try {
        const customer = {
          id: typeof request.body.id === 'string' && request.body.id.trim()
            ? request.body.id.trim()
            : `CUS-${randomUUID()}`,
          name: request.body.name.trim(),
          phone: request.body.phone.trim(),
          address: request.body.address.trim(),
          outstandingBaskets: 0,
          lifetimeOrders: 0,
          lifetimeSales: 0,
          priceHistory: [],
        }
        await pool.execute(
          `INSERT INTO customers (
            customer_id, name, phone, address, outstanding_baskets,
            lifetime_orders, lifetime_sales, price_history
          ) VALUES (?, ?, ?, ?, 0, 0, 0, ?)`,
          [
            customer.id,
            customer.name,
            customer.phone,
            customer.address,
            JSON.stringify(customer.priceHistory),
          ],
        )
        return response.status(201).json(customer)
      } catch (error) {
        return next(error)
      }
    },
  }
}
