import { randomUUID } from 'node:crypto'
import { syncFarmStateTables } from '../db/farmStateRepository.js'

const stateCollections = [
  'orders',
  'stockLots',
  'orangeKgStock',
  'boxStock',
  'baskets',
  'claims',
  'transfers',
  'receivingRecords',
  'outboundRecords',
  'basketMovements',
  'auditLogs',
  'refundHistory',
  'payables',
  'salesChannels',
  'products',
  'masterData',
  'stockThresholds',
  'harvestForecasts',
  'users',
  'customers',
]
const editableCollections = {
  order_taker: new Set([
    'orders',
    'stockLots',
    'orangeKgStock',
    'boxStock',
    'baskets',
    'basketMovements',
    'auditLogs',
    'claims',
    'customers',
  ]),
  staff: new Set([
    'orders',
    'receivingRecords',
    'outboundRecords',
    'stockLots',
    'orangeKgStock',
    'boxStock',
    'baskets',
    'basketMovements',
    'auditLogs',
    'claims',
    'transfers',
    'customers',
  ]),
}
const adminOnlyCollections = [
  'refundHistory',
  'payables',
  'salesChannels',
  'products',
  'masterData',
  'stockThresholds',
  'harvestForecasts',
  'users',
]

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function safeJson(value) {
  return JSON.stringify(value)
}

function readState(value) {
  if (typeof value !== 'string') {
    return value
  }
  try {
    return JSON.parse(value)
  } catch (error) {
    throw new Error('ข้อมูลระบบในฐานข้อมูลเสียหาย', { cause: error })
  }
}

function sumReservations(orders, field, keyOf, amountOf) {
  const totals = new Map()
  for (const order of orders) {
    if (
      order.status === 'cancelled' ||
      order.paymentStatus === 'cancelled' ||
      order.transferOrder ||
      (order.preOrder && !order.allocated)
    ) {
      continue
    }
    for (const allocation of order.stockReservation?.[field] || []) {
      const key = keyOf(allocation)
      totals.set(key, (totals.get(key) || 0) + Number(amountOf(allocation)))
    }
  }
  return totals
}

function mapDifference(previous, next) {
  const keys = new Set([...previous.keys(), ...next.keys()])
  return new Map(
    [...keys].map((key) => [key, (previous.get(key) || 0) - (next.get(key) || 0)]),
  )
}

function validateReservationStock(oldState, newState) {
  const oldLotReservations = sumReservations(
    oldState.orders,
    'lotAllocations',
    (allocation) => `${allocation.lotId}|${allocation.grade}`,
    (allocation) => allocation.quantityKg,
  )
  const newLotReservations = sumReservations(
    newState.orders,
    'lotAllocations',
    (allocation) => `${allocation.lotId}|${allocation.grade}`,
    (allocation) => allocation.quantityKg,
  )
  const expectedLotChanges = mapDifference(oldLotReservations, newLotReservations)
  const oldLots = new Map((oldState.stockLots || []).map((lot) => [lot.id, lot]))
  const newLots = new Map((newState.stockLots || []).map((lot) => [lot.id, lot]))
  if (oldLots.size !== newLots.size) {
    return 'แก้ไขหรือลบล็อตสต็อกได้เฉพาะผู้ดูแลระบบ'
  }

  const expectedKgChanges = new Map()
  for (const [lotGrade, expectedChange] of expectedLotChanges) {
    const [lotId, grade] = lotGrade.split('|')
    expectedKgChanges.set(grade, (expectedKgChanges.get(grade) || 0) + expectedChange)
    const oldLot = oldLots.get(lotId)
    const newLot = newLots.get(lotId)
    if (!oldLot || !newLot) {
      return 'ไม่อนุญาตให้สร้างหรือลบล็อตสต็อก'
    }
    const gradeChange =
      Number(newLot.remainingKgByGrade?.[grade] || 0) -
      Number(oldLot.remainingKgByGrade?.[grade] || 0)
    if (Math.abs(gradeChange - expectedChange) > 0.001) {
      return 'ยอดสต็อกล็อตต้องตรงกับรายการตัดหรือคืนสต็อกของบิล'
    }
  }

  for (const [lotId, oldLot] of oldLots) {
    const newLot = newLots.get(lotId)
    if (!newLot) {
      return 'ไม่อนุญาตให้ลบล็อตสต็อก'
    }
    const oldMetadata = { ...oldLot }
    const newMetadata = { ...newLot }
    delete oldMetadata.remainingKg
    delete oldMetadata.remainingKgByGrade
    delete newMetadata.remainingKg
    delete newMetadata.remainingKgByGrade
    if (safeJson(oldMetadata) !== safeJson(newMetadata)) {
      return 'แก้ไขรายละเอียดล็อตสต็อกได้เฉพาะผู้ดูแลระบบ'
    }
    const expectedTotalChange = [...expectedLotChanges]
      .filter(([key]) => key.startsWith(`${lotId}|`))
      .reduce((sum, [, amount]) => sum + amount, 0)
    if (
      Math.abs(
        Number(newLot.remainingKg) - Number(oldLot.remainingKg) - expectedTotalChange,
      ) > 0.001
    ) {
      return 'น้ำหนักคงเหลือของล็อตไม่ตรงกับรายการบิล'
    }
    const grades = new Set([
      ...Object.keys(oldLot.remainingKgByGrade || {}),
      ...Object.keys(newLot.remainingKgByGrade || {}),
    ])
    for (const grade of grades) {
      const key = `${lotId}|${grade}`
      const expected = expectedLotChanges.get(key) || 0
      const actual =
        Number(newLot.remainingKgByGrade?.[grade] || 0) -
        Number(oldLot.remainingKgByGrade?.[grade] || 0)
      if (Math.abs(actual - expected) > 0.001) {
        return 'ยอดสต็อกแยกตามเบอร์ไม่ตรงกับรายการบิล'
      }
    }
  }

  for (const [field, expectedChanges] of [
    ['orangeKgStock', expectedKgChanges],
    [
      'boxStock',
      mapDifference(
        sumReservations(
          oldState.orders,
          'boxAllocations',
          (allocation) => allocation.boxType,
          (allocation) => allocation.quantity,
        ),
        sumReservations(
          newState.orders,
          'boxAllocations',
          (allocation) => allocation.boxType,
          (allocation) => allocation.quantity,
        ),
      ),
    ],
  ]) {
    const previousStock = oldState[field] || {}
    const nextStock = newState[field] || {}
    const keys = new Set([
      ...Object.keys(previousStock),
      ...Object.keys(nextStock),
      ...expectedChanges.keys(),
    ])
    for (const key of keys) {
      const expected = expectedChanges.get(key) || 0
      const actual = Number(nextStock[key] || 0) - Number(previousStock[key] || 0)
      if (Math.abs(actual - expected) > 0.001) {
        return `ยอด ${field} ต้องตรงกับรายการตัดหรือคืนสต็อกของบิล`
      }
    }
  }
  return null
}

export function validateFarmState(data) {
  if (!isRecord(data)) {
    return 'ข้อมูลระบบต้องเป็น object'
  }
  for (const collection of stateCollections) {
    if (!Object.hasOwn(data, collection)) {
      return `ข้อมูลระบบขาดรายการ ${collection}`
    }
  }
  for (const collection of [
    'orders',
    'stockLots',
    'baskets',
    'claims',
    'transfers',
    'receivingRecords',
    'outboundRecords',
    'basketMovements',
    'auditLogs',
    'harvestForecasts',
    'refundHistory',
    'payables',
    'salesChannels',
    'products',
    'users',
    'customers',
  ]) {
    if (!Array.isArray(data[collection])) {
      return `ข้อมูล ${collection} ต้องเป็นรายการ`
    }
  }
  if (!isRecord(data.orangeKgStock) || !isRecord(data.boxStock) || !isRecord(data.stockThresholds)) {
    return 'ข้อมูลยอดสต็อกหรือจุดแจ้งเตือนไม่ถูกต้อง'
  }
  if (!isRecord(data.masterData)) {
    return 'ข้อมูลหลักของระบบไม่ถูกต้อง'
  }
  if (data.users.some((user) => user.password || user.passwordHash || user.password_hash)) {
    return 'ห้ามส่งรหัสผ่านหรือ password hash มากับข้อมูลหน้าบ้าน'
  }
  return null
}

export function createFarmStateView(data, role) {
  const view = structuredClone(data)
  if (role === 'admin') {
    return view
  }

  for (const collection of adminOnlyCollections) {
    view[collection] = Array.isArray(view[collection]) ? [] : {}
  }
  if (role !== 'staff') {
    view.transfers = []
  }
  view.auditLogs = role === 'staff'
    ? view.auditLogs.filter((entry) => entry.type === 'transfer')
    : []
  return view
}

export function prepareFarmStateMutation(role, currentState, submittedState) {
  if (role === 'admin') {
    return structuredClone(submittedState)
  }

  const allowed = editableCollections[role]
  if (!allowed) {
    throw httpError(403, 'ไม่พบสิทธิ์ของ role นี้')
  }

  const next = structuredClone(submittedState)
  const visibleState = createFarmStateView(currentState, role)
  for (const collection of stateCollections) {
    if (collection === 'auditLogs') continue

    if (!allowed.has(collection)) {
      if (
        Object.hasOwn(submittedState, collection) &&
        safeJson(submittedState[collection]) !== safeJson(visibleState[collection]) &&
        safeJson(submittedState[collection]) !== safeJson(currentState[collection])
      ) {
        throw httpError(403, 'role นี้ไม่มีสิทธิ์แก้ไขข้อมูลที่ส่งมา')
      }
      next[collection] = structuredClone(currentState[collection])
      continue
    }

    if (
      safeJson(visibleState[collection]) !== safeJson(currentState[collection]) &&
      Array.isArray(currentState[collection]) &&
      Array.isArray(submittedState[collection])
    ) {
      const currentIds = new Set(currentState[collection].map((entry) => entry.id))
      const additions = submittedState[collection].filter((entry) => !currentIds.has(entry.id))
      if (
        safeJson(submittedState[collection]) !== safeJson(currentState[collection]) &&
        additions.length !== submittedState[collection].length
      ) {
        throw httpError(403, 'role นี้ไม่มีสิทธิ์แก้ไขข้อมูลที่ส่งมา')
      }
      next[collection] = safeJson(submittedState[collection]) === safeJson(currentState[collection])
        ? structuredClone(currentState[collection])
        : [...structuredClone(currentState[collection]), ...structuredClone(additions)]
    }
  }

  if (!allowed.has('auditLogs')) {
    next.auditLogs = structuredClone(currentState.auditLogs)
  } else {
    const currentLogs = Array.isArray(currentState.auditLogs) ? currentState.auditLogs : []
    const submittedLogs = Array.isArray(submittedState.auditLogs) ? submittedState.auditLogs : []
    const currentIds = new Set(currentLogs.map((entry) => entry.id))
    const visibleIds = new Set(visibleState.auditLogs.map((entry) => entry.id))
    const submittedExisting = submittedLogs.filter((entry) => currentIds.has(entry.id))
    const isUnchangedFullSnapshot = safeJson(submittedExisting) === safeJson(currentLogs)
    if (!isUnchangedFullSnapshot && (
        submittedExisting.some((entry) => !visibleIds.has(entry.id)) ||
        safeJson(submittedExisting) !== safeJson(visibleState.auditLogs)
    )) {
      throw httpError(403, 'แก้ไขหรือลบประวัติ Audit ได้เฉพาะผู้ดูแลระบบ')
    }
    next.auditLogs = [
      ...structuredClone(currentLogs),
      ...structuredClone(submittedLogs.filter((entry) => !currentIds.has(entry.id))),
    ]
  }

  return next
}

export function validateStateMutation(role, oldState, newState) {
  if (safeJson(oldState.users) !== safeJson(newState.users)) {
    return 'จัดการบัญชีผู้ใช้ได้ผ่าน API ผู้ใช้เท่านั้น'
  }
  if (role === 'admin') {
    return null
  }
  const allowed = editableCollections[role]
  if (!allowed) {
    return 'ไม่พบสิทธิ์ของ role นี้'
  }
  const changedCollections = stateCollections.filter(
    (collection) => safeJson(oldState[collection]) !== safeJson(newState[collection]),
  )
  if (changedCollections.some((collection) => !allowed.has(collection))) {
    return 'role นี้ไม่มีสิทธิ์แก้ไขข้อมูลที่ส่งมา'
  }

  const oldOrders = new Map(oldState.orders.map((order) => [order.id, order]))
  const newOrders = new Map(newState.orders.map((order) => [order.id, order]))
  for (const [orderId, oldOrder] of oldOrders) {
    const nextOrder = newOrders.get(orderId)
    if (!nextOrder) {
      return 'ลบบิลได้เฉพาะผู้ดูแลระบบ'
    }
    if (
      oldOrder.paymentMethod === 'credit' &&
      oldOrder.paymentStatus === 'paid' &&
      (oldOrder.totalAmount !== nextOrder.totalAmount ||
        oldOrder.paymentMethod !== nextOrder.paymentMethod ||
        oldOrder.paymentStatus !== nextOrder.paymentStatus)
    ) {
      return 'ไม่สามารถแก้ยอดหรือประเภทบิลลูกหนี้ที่รับชำระแล้ว'
    }
    if (
      oldOrder.status !== 'cancelled' &&
      nextOrder.status === 'cancelled'
    ) {
      return 'ยกเลิกบิลได้เฉพาะผู้ดูแลระบบ'
    }
    if (
      oldOrder.paymentStatus !== 'paid' &&
      nextOrder.paymentStatus === 'paid' &&
      oldOrder.paymentStatus !== nextOrder.paymentStatus
    ) {
      return 'รับชำระ AR ได้เฉพาะผู้ดูแลระบบ'
    }
  }

  const oldClaims = new Map(oldState.claims.map((claim) => [claim.id, claim]))
  const newClaims = new Map(newState.claims.map((claim) => [claim.id, claim]))
  for (const [claimId, oldClaim] of oldClaims) {
    const nextClaim = newClaims.get(claimId)
    if (!nextClaim) {
      return 'ถอนเคสเคลมได้เฉพาะผู้ดูแลระบบ'
    }
    if (oldClaim.status !== 'cancelled' && nextClaim?.status === 'cancelled') {
      return 'ถอนเคสเคลมได้เฉพาะผู้ดูแลระบบ'
    }
  }

  const oldBaskets = new Map(oldState.baskets.map((basket) => [basket.id, basket]))
  const newBaskets = new Map(newState.baskets.map((basket) => [basket.id, basket]))
  for (const [basketId, oldBasket] of oldBaskets) {
    const nextBasket = newBaskets.get(basketId)
    if (
      !nextBasket ||
      ['customerId', 'customer'].some(
        (field) => safeJson(oldBasket[field]) !== safeJson(nextBasket[field]),
      )
    ) {
      return 'แก้ไขหรือลบข้อมูลตะกร้าได้เฉพาะผู้ดูแลระบบ'
    }
    if (Number(nextBasket.quantityOutstanding || 0) < Number(oldBasket.quantityOutstanding || 0)) {
      return 'รับคืนตะกร้าได้เฉพาะผู้ดูแลระบบ'
    }
  }

  const oldMovements = new Map(
    oldState.basketMovements.map((movement) => [movement.id, movement]),
  )
  const newMovements = new Map(
    newState.basketMovements.map((movement) => [movement.id, movement]),
  )
  for (const [movementId, oldMovement] of oldMovements) {
    if (safeJson(oldMovement) !== safeJson(newMovements.get(movementId))) {
      return 'แก้ไขหรือลบประวัติตะกร้าได้เฉพาะผู้ดูแลระบบ'
    }
  }
  for (const [movementId, movement] of newMovements) {
    if (
      !oldMovements.has(movementId) &&
      ['return', 'return-to-orchard'].includes(movement.type)
    ) {
      return 'รับคืนตะกร้าได้เฉพาะผู้ดูแลระบบ'
    }
  }

  const oldAuditLogs = new Map(oldState.auditLogs.map((entry) => [entry.id, entry]))
  const newAuditLogs = new Map(newState.auditLogs.map((entry) => [entry.id, entry]))
  for (const [auditId, oldEntry] of oldAuditLogs) {
    if (safeJson(oldEntry) !== safeJson(newAuditLogs.get(auditId))) {
      return 'แก้ไขหรือลบประวัติ Audit ได้เฉพาะผู้ดูแลระบบ'
    }
  }

  if (changedCollections.includes('customers') && role === 'staff') {
    const oldCustomers = new Map(oldState.customers.map((customer) => [customer.id, customer]))
    const newCustomers = new Map(newState.customers.map((customer) => [customer.id, customer]))
    if (oldCustomers.size !== newCustomers.size) {
      return 'เพิ่มหรือลบข้อมูลลูกค้าได้เฉพาะผู้ดูแลระบบหรือคนรับออเดอร์'
    }
    for (const [customerId, oldCustomer] of oldCustomers) {
      const nextCustomer = newCustomers.get(customerId)
      if (
        !nextCustomer ||
        ['name', 'phone', 'address', 'priceHistory'].some(
          (field) => safeJson(oldCustomer[field]) !== safeJson(nextCustomer[field]),
        )
      ) {
        return 'แก้ไขข้อมูลทะเบียนลูกค้าได้เฉพาะผู้ดูแลระบบหรือคนรับออเดอร์'
      }
    }
  }

  if (changedCollections.some((collection) =>
    ['orders', 'stockLots', 'orangeKgStock', 'boxStock'].includes(collection),
  )) {
    const stockError = validateReservationStock(oldState, newState)
    if (stockError) {
      return stockError
    }
  }
  return null
}

export async function getFarmStateSnapshot(pool) {
  const [rows] = await pool.execute(
    'SELECT revision, state_json FROM farm_state WHERE state_id = ?',
    ['main'],
  )
  if (rows.length === 0) {
    throw httpError(503, 'ฐานข้อมูลยังไม่มีข้อมูลเริ่มต้น กรุณารัน migration และ seed')
  }
  const [userRows] = await pool.execute(
    `SELECT user_id, username, display_name, role, active
     FROM users ORDER BY username`,
  )
  const data = readState(rows[0].state_json)
  data.harvestForecasts ||= []
  data.users = userRows.map((user) => ({
    id: user.user_id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    active: Boolean(user.active),
  }))
  return { revision: Number(rows[0].revision), data }
}

export function createFarmStateController(pool, events) {
  return {
    getState: async (request, response, next) => {
      try {
        const snapshot = await getFarmStateSnapshot(pool)
        return response.status(200).json({
          ...snapshot,
          data: createFarmStateView(snapshot.data, request.user.role),
        })
      } catch (error) {
        return next(error)
      }
    },

    updateState: async (request, response, next) => {
      const validationError = validateFarmState(request.body?.data)
      if (validationError) {
        return response.status(400).json({ error: validationError })
      }
      if (!Number.isSafeInteger(request.body?.revision) || request.body.revision < 1) {
        return response.status(400).json({ error: 'revision ของข้อมูลไม่ถูกต้อง' })
      }

      const connection = await pool.getConnection()
      let updatedState
      let updatedRevision
      let changedCollections
      try {
        await connection.beginTransaction()
        const [rows] = await connection.execute(
          'SELECT revision, state_json FROM farm_state WHERE state_id = ? FOR UPDATE',
          ['main'],
        )
        if (rows.length === 0) {
          throw httpError(503, 'ฐานข้อมูลยังไม่มีข้อมูลเริ่มต้น กรุณารัน migration และ seed')
        }
        const currentRevision = Number(rows[0].revision)
        const currentState = readState(rows[0].state_json)
        const [userRows] = await connection.execute(
          `SELECT user_id, username, display_name, role, active
           FROM users ORDER BY username`,
        )
        currentState.users = userRows.map((user) => ({
          id: user.user_id,
          username: user.username,
          displayName: user.display_name,
          role: user.role,
          active: Boolean(user.active),
        }))
        if (request.body.revision !== currentRevision) {
          throw httpError(409, 'ข้อมูลถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก')
        }
        const updatedStateCandidate = prepareFarmStateMutation(
          request.user.role,
          currentState,
          request.body.data,
        )
        const authorizationError = validateStateMutation(
          request.user.role,
          currentState,
          updatedStateCandidate,
        )
        if (authorizationError) {
          throw httpError(403, authorizationError)
        }

        changedCollections = stateCollections.filter((collection) =>
          safeJson(currentState[collection]) !== safeJson(updatedStateCandidate[collection]),
        )
        updatedState = updatedStateCandidate
        updatedRevision = currentRevision + 1
        await connection.execute(
          `UPDATE farm_state
           SET revision = ?, state_json = ?, updated_by = ?
           WHERE state_id = ?`,
          [updatedRevision, JSON.stringify(updatedState), request.user.id, 'main'],
        )
        await syncFarmStateTables(connection, updatedState, currentState)
        if (changedCollections.length > 0) {
          await connection.execute(
            `INSERT INTO audit_logs (
              audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
              module, action_type, reference_id, before_json, after_json, reason, details
            ) VALUES (?, ?, ?, 'STATE_UPDATED', 'farm_state', 'main',
                      'erp_state', 'UPDATE', 'main', ?, ?, NULL, ?)`,
            [
              `AUD-${randomUUID()}`,
              request.user.id,
              request.user.role,
              JSON.stringify({ revision: currentRevision }),
              JSON.stringify({ revision: updatedRevision }),
              JSON.stringify({ changedCollections, revision: updatedRevision }),
            ],
          )
        }
        await connection.commit()
      } catch (error) {
        try {
          await connection.rollback()
        } catch (rollbackError) {
          console.error('[Orange Farm API] Failed to roll back state update.', rollbackError)
        }
        return next(error)
      } finally {
        connection.release()
      }

      events.emit('state-updated', { type: 'STATE_UPDATED', revision: updatedRevision })
      return response.status(200).json({
        revision: updatedRevision,
        data: createFarmStateView(updatedState, request.user.role),
      })
    },
  }
}
