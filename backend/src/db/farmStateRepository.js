import { randomUUID } from 'node:crypto'

function sqlDate(value, field, nullable = false) {
  if ((value === null || value === undefined || value === '') && nullable) {
    return null
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10)
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  throw new Error(`ข้อมูลวันที่ ${field} ไม่ถูกต้อง`)
}

function numberOrZero(value) {
  const number = Number(value || 0)
  if (!Number.isFinite(number)) {
    throw new Error('ข้อมูลจำนวนเงินหรือสต็อกไม่ถูกต้อง')
  }
  return number
}

function sqlTimestamp(value, field) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  throw new Error(`ข้อมูลเวลาประวัติตะกร้า ${field} ไม่ถูกต้อง`)
}

function json(value, fallback = {}) {
  return JSON.stringify(value ?? fallback)
}

function recordId(record, prefix) {
  return String(record.id || `${prefix}-${randomUUID()}`)
}

export async function syncFarmStateTables(connection, state) {
  for (const table of [
    'order_items',
    'stock_reservations',
    'orders',
    'customers',
    'products',
    'channel_pricing',
    'stock_lots',
    'inventory_boxes',
    'basket_inventory',
    'orange_kg_stock',
    'box_stock',
    'baskets',
    'basket_movements',
    'payables',
    'claims',
    'transfers',
    'refund_history',
    'receiving_records',
    'outbound_records',
    'harvest_forecasts',
  ]) {
    await connection.execute(`DELETE FROM ${table}`)
  }

  for (const customer of state.customers) {
    await connection.execute(
      `INSERT INTO customers (
        customer_id, name, phone, address, outstanding_baskets,
        lifetime_orders, lifetime_sales, claim_credit_balance, price_history
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(customer.id),
        String(customer.name || ''),
        String(customer.phone || customer.id),
        String(customer.address || ''),
        numberOrZero(customer.outstandingBaskets),
        numberOrZero(customer.lifetimeOrders),
        numberOrZero(customer.lifetimeSales),
        numberOrZero(customer.claimCreditBalance),
        json(customer.priceHistory, []),
      ],
    )
  }

  for (const product of state.products) {
    await connection.execute(
      `INSERT INTO products (
        product_id, name, format, grade, grade_allocations, unit, kg_per_unit,
        box_stock_key, prices_by_channel, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(product.id),
        String(product.name || ''),
        String(product.format || 'weight'),
        product.grade || null,
        product.gradeAllocations ? json(product.gradeAllocations) : null,
        String(product.unit || ''),
        numberOrZero(product.kgPerUnit),
        product.boxStockKey || null,
        json(product.prices, {}),
        product.active === false ? 0 : 1,
      ],
    )
    for (const [channel, price] of Object.entries(product.prices || {})) {
      await connection.execute(
        `INSERT INTO channel_pricing (product_id, channel, unit_price) VALUES (?, ?, ?)`,
        [String(product.id), channel, numberOrZero(price)],
      )
    }
  }

  for (const lot of state.stockLots) {
    await connection.execute(
      `INSERT INTO stock_lots (
        lot_id, lot_no, closed_manual, source, received_at, expires_at, received_kg, remaining_kg,
        received_kg_by_grade, remaining_kg_by_grade, cost_per_kg, cost_by_grade,
        basket_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(lot.id),
        String(lot.lotNo || lot.id),
        lot.closedManual ? 1 : 0,
        String(lot.source || ''),
        sqlDate(lot.receivedAt, 'receivedAt'),
        sqlDate(lot.expiresAt, 'expiresAt'),
        numberOrZero(lot.receivedKg),
        numberOrZero(lot.remainingKg),
        json(lot.receivedKgByGrade),
        json(lot.remainingKgByGrade),
        lot.costPerKg === null || lot.costPerKg === undefined
          ? null
          : numberOrZero(lot.costPerKg),
        lot.costByGrade ? json(lot.costByGrade) : null,
        numberOrZero(lot.basketCount),
      ],
    )
  }

  for (const [grade, quantity] of Object.entries(state.orangeKgStock)) {
    await connection.execute(
      'INSERT INTO orange_kg_stock (grade, quantity_kg) VALUES (?, ?)',
      [grade, numberOrZero(quantity)],
    )
  }
  for (const [boxType, quantity] of Object.entries(state.boxStock)) {
    const unitCost = numberOrZero(state.masterData.boxCosts?.[boxType])
    const boxDetails = (state.masterData.boxTypes || []).find((box) => box.id === boxType)
    await connection.execute(
      `INSERT INTO inventory_boxes (
        box_type, quantity, unit_cost, maximum, min_alert
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        boxType,
        numberOrZero(quantity),
        unitCost,
        numberOrZero(boxDetails?.max),
        numberOrZero(boxDetails?.minAlert),
      ],
    )
    await connection.execute(
      'INSERT INTO box_stock (box_type, quantity) VALUES (?, ?)',
      [boxType, numberOrZero(quantity)],
    )
  }
  for (const basket of state.basketInventory || []) {
    await connection.execute(
      `INSERT INTO basket_inventory (
        basket_type, name, category, quantity, maximum, min_alert, in_use
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(basket.id),
        String(basket.name || ''),
        String(basket.category || ''),
        numberOrZero(basket.quantity),
        numberOrZero(basket.maximum),
        numberOrZero(basket.minAlert),
        numberOrZero(basket.inUse),
      ],
    )
  }

  for (const basket of state.baskets) {
    await connection.execute(
      `INSERT INTO baskets (
        basket_id, customer_id, customer_name, quantity_outstanding, last_movement
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        String(basket.id),
        String(basket.customerId || 'unassigned'),
        String(basket.customer || basket.customerName || ''),
        numberOrZero(basket.quantityOutstanding),
        sqlDate(basket.lastMovement, 'lastMovement', true),
      ],
    )
  }

  for (const payable of state.payables) {
    await connection.execute(
      `INSERT INTO payables (
        payable_id, payable_type, supplier, description, amount,
        payable_date, due_date, paid, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(payable.id),
        String(payable.type || 'general'),
        String(payable.supplier || ''),
        String(payable.description || ''),
        numberOrZero(payable.amount),
        sqlDate(payable.date, 'payable.date'),
        sqlDate(payable.dueDate, 'payable.dueDate'),
        payable.paid ? 1 : 0,
        sqlDate(payable.paidAt, 'payable.paidAt', true),
      ],
    )
  }

  for (const order of state.orders) {
    const orderId = String(order.id)
    const items = Array.isArray(order.items) ? order.items : []
    await connection.execute(
      `INSERT INTO orders (
        order_id, customer_id, customer_name, customer_phone, customer_address,
        channel, created_by_username, order_date, delivery_date, boxes, basket_count, orange_kg,
        total_amount, cost_of_goods, box_cost_of_goods, subtotal, discount,
        delivery_fee, payment_method, payment_status, deposit, remaining_due,
        due_date, pre_order, allocated, status, items, stock_reservation_ledger,
        payment_slip_available, transfer_order, transferred_in_kg, transferred_out_kg, refund_due,
        refund_status, refunded_at, cancelled_at
      ) VALUES (${new Array(36).fill('?').join(', ')})`,
      [
        orderId,
        String(order.customerId || 'walk-in'),
        String(order.customer || order.customerName || 'ลูกค้าทั่วไป'),
        String(order.customerPhone || ''),
        String(order.customerAddress || ''),
        String(order.channel || ''),
        String(order.createdByUsername || ''),
        sqlDate(order.date, 'order.date'),
        sqlDate(order.deliveryDate, 'order.deliveryDate', true),
        numberOrZero(order.boxes),
        numberOrZero(order.basketCount),
        numberOrZero(order.orangeKg),
        numberOrZero(order.totalAmount),
        order.costOfGoods === null || order.costOfGoods === undefined
          ? null
          : numberOrZero(order.costOfGoods),
        numberOrZero(order.boxCostOfGoods),
        numberOrZero(order.subtotal ?? order.totalAmount),
        numberOrZero(order.discount),
        numberOrZero(order.deliveryFee),
        String(order.paymentMethod || 'cash'),
        String(order.paymentStatus || 'paid'),
        numberOrZero(order.deposit),
        numberOrZero(order.remainingDue),
        sqlDate(order.dueDate, 'order.dueDate', true),
        order.preOrder ? 1 : 0,
        order.allocated === false ? 0 : 1,
        String(order.status || 'packing'),
        json(items, []),
        order.stockReservation ? json(order.stockReservation) : null,
        order.hasPaymentSlip ? 1 : 0,
        order.transferOrder ? 1 : 0,
        numberOrZero(order.transferredInKg),
        numberOrZero(order.transferredOutKg),
        numberOrZero(order.refundDue),
        order.refundStatus || null,
        sqlDate(order.refundedAt, 'order.refundedAt', true),
        sqlDate(order.cancelledAt, 'order.cancelledAt', true),
      ],
    )

    for (const [itemIndex, item] of items.entries()) {
      const quantity = numberOrZero(item.quantity)
      const unitPrice = numberOrZero(item.unitPrice)
      await connection.execute(
        `INSERT INTO order_items (
          order_id, item_index, item_id, product_id, name, quantity, unit,
          unit_price, kg_per_unit, line_total, details
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          itemIndex,
          String(item.id || `item-${itemIndex + 1}`),
          item.productId || null,
          String(item.name || ''),
          quantity,
          String(item.unit || ''),
          unitPrice,
          numberOrZero(item.kgPerUnit),
          numberOrZero(item.totalPrice ?? quantity * unitPrice),
          json(item),
        ],
      )
    }

    if (order.status !== 'cancelled' && !order.transferOrder && (!order.preOrder || order.allocated)) {
      for (const allocation of order.stockReservation?.lotAllocations || []) {
        await connection.execute(
          `INSERT INTO stock_reservations (
            reservation_id, order_id, allocation_type, lot_id, grade, quantity, status
          ) VALUES (?, ?, 'orange', ?, ?, ?, 'reserved')`,
          [
            `RSV-${randomUUID()}`,
            orderId,
            String(allocation.lotId),
            String(allocation.grade),
            numberOrZero(allocation.quantityKg),
          ],
        )
      }
      for (const allocation of order.stockReservation?.boxAllocations || []) {
        await connection.execute(
          `INSERT INTO stock_reservations (
            reservation_id, order_id, allocation_type, box_type, quantity, status
          ) VALUES (?, ?, 'box', ?, ?, 'reserved')`,
          [
            `RSV-${randomUUID()}`,
            orderId,
            String(allocation.boxType),
            numberOrZero(allocation.quantity),
          ],
        )
      }
    }
  }

  await connection.execute(
    `DELETE FROM order_payment_slips
     WHERE order_id NOT IN (SELECT order_id FROM orders)`,
  )

  for (const claim of state.claims) {
    await connection.execute(
      `INSERT INTO claims (
        claim_id, order_id, customer_id, customer_name, issue, grade,
        quantity, action, amount, note, status, resolution, resolution_amount,
        write_off_cost, claim_date, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(claim.id),
        String(claim.orderId || ''),
        String(claim.customerId || state.orders.find((order) => order.id === claim.orderId)?.customerId || ''),
        String(
          claim.customer ||
            claim.customerName ||
            state.orders.find((order) => order.id === claim.orderId)?.customer ||
            '',
        ),
        String(claim.issue || ''),
        claim.grade || null,
        numberOrZero(claim.quantity),
        String(claim.action || ''),
        numberOrZero(claim.amount),
        String(claim.note || ''),
        String(claim.status || 'open'),
        claim.resolution || null,
        numberOrZero(claim.resolutionAmount),
        numberOrZero(claim.writeOffCost),
        sqlDate(claim.date, 'claim.date'),
        sqlDate(claim.resolvedAt, 'claim.resolvedAt', true),
      ],
    )
  }

  for (const transfer of state.transfers) {
    await connection.execute(
      `INSERT INTO transfers (
        transfer_id, source_order_id, source_customer, destination_type,
        destination_order_id, destination, orange_kg, transfer_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(transfer.id),
        String(transfer.sourceOrderId || ''),
        String(transfer.sourceCustomer || ''),
        String(transfer.destinationType || ''),
        transfer.destinationOrderId || null,
        String(transfer.destination || ''),
        numberOrZero(transfer.orangeKg),
        sqlDate(transfer.date, 'transfer.date'),
      ],
    )
  }

  for (const refund of state.refundHistory) {
    await connection.execute(
      `INSERT INTO refund_history (
        refund_id, order_id, customer_id, customer_name, amount, refund_date, method
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(refund.id),
        String(refund.orderId || ''),
        String(refund.customerId || ''),
        String(refund.customer || refund.customerName || ''),
        numberOrZero(refund.amount),
        sqlDate(refund.date, 'refund.date'),
        String(refund.method || ''),
      ],
    )
  }

  for (const record of state.receivingRecords) {
    await connection.execute(
      `INSERT INTO receiving_records (
        receiving_id, lot_id, source, supplier, received_at, received_kg,
        basket_count, cost_amount, payable_id, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recordId(record, 'RCV'),
        String(record.lotId || ''),
        String(record.source || ''),
        record.supplier || null,
        sqlDate(record.date || record.receivedAt, 'receiving.date'),
        numberOrZero(record.receivedKg ?? record.kg),
        numberOrZero(record.basketCount),
        numberOrZero(record.costAmount ?? record.cost ?? record.amount),
        record.payableId || null,
        json(record),
      ],
    )
  }

  for (const record of state.outboundRecords) {
    await connection.execute(
      `INSERT INTO outbound_records (
        outbound_id, outbound_type, destination, outbound_date,
        orange_kg, basket_count, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        recordId(record, 'OUT'),
        String(record.type || record.outboundType || 'outbound'),
        String(record.destination || record.recipient || ''),
        sqlDate(record.date || record.outboundDate, 'outbound.date'),
        numberOrZero(record.orangeKg ?? record.quantity),
        numberOrZero(record.basketCount),
        json(record),
      ],
    )
  }

  for (const forecast of state.harvestForecasts) {
    await connection.execute(
      `INSERT INTO harvest_forecasts (
        forecast_id, expected_date, estimated_kg, grade_allocations,
        source, status, received_lot_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(forecast.id),
        sqlDate(forecast.expectedDate, 'forecast.expectedDate'),
        numberOrZero(forecast.estimatedKg),
        json(forecast.gradeAllocations, {}),
        String(forecast.source || ''),
        String(forecast.status || 'planned'),
        forecast.receivedLotId || null,
      ],
    )
  }

  for (const movement of state.basketMovements) {
    await connection.execute(
      `INSERT INTO basket_movements (
        movement_id, basket_id, customer_id, customer_name,
        movement_type, basket_type, movement_category, lot_id, lot_no,
        reference_id, operator_user_id, operator_name, quantity,
        quantity_before, quantity_after, reason, reversed_movement_id,
        reversal_reason, reversed_at, occurred_at, movement_date
      ) VALUES (${new Array(21).fill('?').join(', ')})`,
      [
        recordId(movement, 'BM'),
        String(movement.basketId || movement.itemId || ''),
        String(
          movement.customerId ||
            state.baskets.find((basket) => basket.id === movement.basketId)?.customerId ||
            '',
        ),
        String(
          movement.customer ||
            movement.customerName ||
            state.baskets.find((basket) => basket.id === movement.basketId)?.customer ||
            '',
        ),
        String(movement.type || movement.movementType || ''),
        String(movement.basketType || movement.itemId || ''),
        String(movement.category || movement.movementCategory || 'basket'),
        String(movement.lotId || '') || null,
        String(movement.lotNo || '') || null,
        String(movement.referenceId || movement.orderId || '') || null,
        movement.operatorUserId || null,
        String(movement.operatorName || movement.auditorName || ''),
        numberOrZero(movement.quantity),
        numberOrZero(movement.quantityBefore),
        numberOrZero(movement.quantityAfter),
        movement.reason ? String(movement.reason) : null,
        String(movement.reversedMovementId || '') || null,
        movement.reversalReason ? String(movement.reversalReason) : null,
        movement.reversedAt ? sqlTimestamp(movement.reversedAt, 'basketMovement.reversedAt') : null,
        sqlTimestamp(
          movement.occurredAt || movement.timestamp || movement.date,
          'basketMovement.occurredAt',
        ),
        sqlDate(movement.date, 'basketMovement.date'),
      ],
    )
  }

  for (const entry of state.auditLogs) {
    await connection.execute(
      `INSERT IGNORE INTO audit_logs (
        audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
        module, action_type, reference_id, before_json, after_json, reason, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recordId(entry, 'AUD'),
        entry.actorUserId || null,
        entry.actorRole || null,
        String(entry.action || 'STATE_AUDIT'),
        String(entry.entityType || 'farm_state'),
        entry.entityId ? String(entry.entityId) : null,
        entry.module ? String(entry.module) : null,
        entry.actionType ? String(entry.actionType) : null,
        entry.referenceId ? String(entry.referenceId) : null,
        entry.beforeJson ? json(entry.beforeJson) : null,
        entry.afterJson ? json(entry.afterJson) : null,
        entry.reason ? String(entry.reason) : null,
        json(entry),
      ],
    )
  }

  for (const [settingKey, value] of Object.entries({
    masterData: state.masterData,
    stockThresholds: state.stockThresholds,
    salesChannels: state.salesChannels,
  })) {
    await connection.execute(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [settingKey, json(value), null],
    )
  }
}
