import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import {
  validateFarmState,
  validateStateMutation,
} from '../controllers/farmStateController.js'
import { syncFarmStateTables } from '../db/farmStateRepository.js'
import {
  createCustomerAppStateView,
  prepareCustomerAppStateWrite,
} from '../services/customerAppStateAccess.js'
import {
  authorizeChanges,
  changedFields,
} from '../services/customerStateAuthorization.js'
import {
  mergeCustomerAppStateProjection,
  projectCustomerAppState,
} from '../services/customerAppStateProjection.js'
import {
  persistOrderPaymentSlips,
  prepareOrderPaymentSlipUploads,
} from '../services/orderPaymentSlip.js'
import {
  mapDatabaseCreditOrders,
  mergeDatabasePayables,
} from '../services/customerAppPayables.js'
import { getCustomerAppStateRevision } from '../services/customerAppStateRevision.js'

const router = Router()

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

router.get('/revision', async (request, response, next) => {
  try {
    const revision = await getCustomerAppStateRevision(pool)
    response.setHeader('Cache-Control', 'private, no-store')
    return response.status(200).json(revision)
  } catch (error) {
    return next(error)
  }
})

router.get('/', async (request, response, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT revision, state_json, updated_by, updated_at
       FROM customer_app_state WHERE state_id = 'main'`,
    )
    const row = rows[0]
    let data = row
      ? typeof row.state_json === 'string'
        ? JSON.parse(row.state_json)
        : row.state_json
      : null
    let databaseCreditOrders = []
    let payableRows = []
    let farmRevision
    let financeState = {}
    if (request.user.role === 'admin') {
      const [financeRows] = await pool.execute(
        `SELECT revision, state_json FROM farm_state WHERE state_id = 'main'`,
      )
      farmRevision = Number(financeRows[0]?.revision)
      financeState = financeRows.length > 0
        ? typeof financeRows[0].state_json === 'string'
          ? JSON.parse(financeRows[0].state_json)
          : financeRows[0].state_json
        : {}
      const [databasePayableRows] = await pool.execute(
        `SELECT payable_id, payable_type, supplier, description, amount,
                payable_date, due_date, paid, paid_at
         FROM payables ORDER BY payable_date, payable_id`,
      )
      const payablesById = new Map(
        (Array.isArray(financeState?.payables) ? financeState.payables : [])
          .filter((payable) => payable && (payable.id || payable.payable_id))
          .map((payable) => [String(payable.id || payable.payable_id), payable]),
      )
      databasePayableRows.forEach((payable) => {
        payablesById.set(String(payable.payable_id), payable)
      })
      payableRows = [...payablesById.values()]
      const [databaseOrderRows] = await pool.execute(
        `SELECT order_id AS id, customer_id AS customerId, customer_name AS customer,
                customer_phone AS customerPhone, customer_address AS customerAddress,
                channel, order_date AS date, delivery_date AS deliveryDate,
                total_amount AS totalAmount, subtotal, discount, delivery_fee AS deliveryFee,
                payment_method AS paymentMethod, payment_status AS paymentStatus,
                due_date AS dueDate, status, items,
                payment_slip_available AS hasPaymentSlip
         FROM orders
         WHERE payment_method = 'credit' OR payment_status = 'credit'`,
      )
      databaseCreditOrders = mapDatabaseCreditOrders([
        ...(Array.isArray(financeState?.orders) ? financeState.orders : []),
        ...databaseOrderRows,
      ]).filter((order) =>
        !Array.isArray(data?.orders) ||
        !data.orders.some((storedOrder) => String(storedOrder?.id || '') === order.id)
      )
    } else {
      const [farmRevisionRows] = await pool.execute(
        'SELECT revision FROM farm_state WHERE state_id = ?',
        ['main'],
      )
      farmRevision = Number(farmRevisionRows[0]?.revision)
    }
    if (!Number.isSafeInteger(farmRevision) || farmRevision < 1) {
      throw new Error('revision ของ Snapshot ERP ไม่ถูกต้อง')
    }
    if (rows.length === 0) {
      const data = payableRows.length > 0
        ? mergeDatabasePayables({}, payableRows)
        : null
      const users = data ? await readActiveUsers(pool) : []
      return response.status(200).json({
        revision: 1,
        farmRevision,
        data: data
          ? createCustomerAppStateView(data, request.user.role, users, request.user)
          : null,
        databaseCreditOrders,
        snapshotExists: false,
        updatedBy: null,
        updatedAt: null,
      })
    }
    const users = await readActiveUsers(pool)
    if (request.user.role === 'admin') {
      data = mergeDatabasePayables(data, payableRows)
    }
    return response.status(200).json({
      revision: Number(row.revision),
      farmRevision,
      data: createCustomerAppStateView(data, request.user.role, users, request.user),
      databaseCreditOrders,
      snapshotExists: true,
      updatedBy: row.updated_by,
      updatedAt: row.updated_at,
    })
  } catch (error) {
    return next(error)
  }
})

router.put('/', async (request, response, next) => {
  const revision = request.body?.revision
  const data = request.body?.data
  if (!Number.isSafeInteger(revision) || revision < 1) {
    return next(badRequest('revision ของข้อมูลไม่ถูกต้อง'))
  }
  if (data === null || data === undefined || typeof data !== 'object' || Array.isArray(data)) {
    return next(badRequest('ข้อมูลระบบต้องเป็น JSON object'))
  }

  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute(
      `SELECT revision, state_json FROM customer_app_state
       WHERE state_id = 'main' FOR UPDATE`,
    )
    const previousData = rows.length
      ? typeof rows[0].state_json === 'string'
        ? JSON.parse(rows[0].state_json)
        : rows[0].state_json
      : null
    const users = await readActiveUsers(connection)
    const { data: stateData, uploads } = prepareOrderPaymentSlipUploads(data, previousData)
    const prepared = prepareCustomerAppStateWrite(
      previousData,
      stateData,
      request.user.role,
      users,
      request.user,
    )
    const previousForAuthorization = rows.length ? prepared.previous : previousData
    authorizeChanges(request.user.role, previousForAuthorization, prepared.next)
    if (uploads.some((upload) =>
      !Array.isArray(prepared.next.orders) ||
      !prepared.next.orders.some((order) =>
        order && String(order.id) === upload.orderId && order.hasPaymentSlip
      )
    )) {
      const error = new Error('ไม่มีสิทธิ์แนบสลิปให้กับออเดอร์นี้')
      error.status = 403
      throw error
    }
    if (rows.length === 0) {
      const previousState = await buildFarmState(connection, prepared.previous)
      const state = await buildFarmState(connection, prepared.next)
      await connection.execute(
        `INSERT INTO customer_app_state
         (state_id, revision, state_json, updated_by)
         VALUES ('main', 1, ?, ?)`,
        [JSON.stringify(prepared.next), request.user.id],
      )
      const farmRevision = await writeFarmState(connection, state, previousState, request.user)
      await persistOrderPaymentSlips(connection, uploads, request.user.id)
      await connection.execute(
        `INSERT INTO audit_logs
         (audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
          module, action_type, reference_id, before_json, after_json, reason, details)
         VALUES (?, ?, ?, 'CUSTOMER_APP_STATE_CREATED', 'customer_app_state', 'main',
                 'system', 'SNAPSHOT_CREATE', 'main', NULL, ?, NULL, ?)`,
        [
          `AUD-${randomUUID()}`,
          request.user.id,
          request.user.role,
          JSON.stringify({ revision: 1 }),
          JSON.stringify({ revision: 1 }),
        ],
      )
      await connection.commit()
      orangeEvents.emit('state-updated', { type: 'STATE_UPDATED', revision: 1 })
      return response.status(200).json({
        revision: 1,
        farmRevision,
        data: createCustomerAppStateView(prepared.next, request.user.role, users, request.user),
        paymentSlipUploadedOrderIds: uploads.map((upload) => upload.orderId),
      })
    }

    const currentRevision = Number(rows[0].revision)
    if (revision !== currentRevision) {
      await connection.rollback()
      return response.status(409).json({
        error: 'ข้อมูลถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดข้อมูลล่าสุด',
      })
    }

    if (changedFields(prepared.previous, prepared.next).length === 0 && uploads.length === 0) {
      await connection.rollback()
      return response.status(200).json({
        revision: currentRevision,
        data: createCustomerAppStateView(prepared.next, request.user.role, users, request.user),
      })
    }

    const nextRevision = currentRevision + 1
    const previousState = await buildFarmState(connection, prepared.previous)
    const state = await buildFarmState(connection, prepared.next)
    await connection.execute(
      `UPDATE customer_app_state
       SET revision = ?, state_json = ?, updated_by = ?
       WHERE state_id = 'main'`,
      [nextRevision, JSON.stringify(prepared.next), request.user.id],
    )
    const farmRevision = await writeFarmState(connection, state, previousState, request.user)
    await persistOrderPaymentSlips(connection, uploads, request.user.id)
    await connection.execute(
      `INSERT INTO audit_logs
       (audit_id, actor_user_id, actor_role, action, entity_type, entity_id,
        module, action_type, reference_id, before_json, after_json, reason, details)
       VALUES (?, ?, ?, 'CUSTOMER_APP_STATE_UPDATED', 'customer_app_state', 'main',
               'system', 'SNAPSHOT_UPDATE', 'main', ?, ?, NULL, ?)`,
      [
        `AUD-${randomUUID()}`,
        request.user.id,
        request.user.role,
        JSON.stringify({ revision: currentRevision }),
        JSON.stringify({ revision: nextRevision }),
        JSON.stringify({ revision: nextRevision }),
      ],
    )
    await connection.commit()
    orangeEvents.emit('state-updated', { type: 'STATE_UPDATED', revision: nextRevision })
    return response.status(200).json({
      revision: nextRevision,
      farmRevision,
      data: createCustomerAppStateView(prepared.next, request.user.role, users, request.user),
      paymentSlipUploadedOrderIds: uploads.map((upload) => upload.orderId),
    })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
})

async function readActiveUsers(executor) {
  const [rows] = await executor.execute(
    `SELECT username, display_name, role
     FROM users WHERE active = 1 ORDER BY username`,
  )
  return rows
}

async function buildFarmState(connection, data) {
  const [userRows] = await connection.execute(
    `SELECT user_id, username, display_name, role, active
     FROM users ORDER BY username`,
  )
  const users = userRows.map((user) => ({
    id: user.user_id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    active: Boolean(user.active),
  }))
  return projectCustomerAppState(data, users)
}

async function writeFarmState(connection, state, previousState, user) {
  const [rows] = await connection.execute(
    `SELECT revision, state_json FROM farm_state WHERE state_id = 'main' FOR UPDATE`,
  )
  if (rows.length === 0) {
    const error = new Error('ฐานข้อมูลยังไม่มีข้อมูล ERP เริ่มต้น')
    error.status = 503
    throw error
  }
  const currentState = typeof rows[0].state_json === 'string'
    ? JSON.parse(rows[0].state_json)
    : rows[0].state_json
  const [userRows] = await connection.execute(
    `SELECT user_id, username, display_name, role, active
     FROM users ORDER BY username`,
  )
  currentState.users = userRows.map((entry) => ({
    id: entry.user_id,
    username: entry.username,
    displayName: entry.display_name,
    role: entry.role,
    active: Boolean(entry.active),
  }))
  const mergedState = mergeCustomerAppStateProjection(currentState, previousState, state)
  const currentAuditIds = new Set(currentState.auditLogs.map((entry) => entry.id))
  mergedState.auditLogs = [
    ...currentState.auditLogs,
    ...mergedState.auditLogs.filter((entry) => !currentAuditIds.has(entry.id)),
  ]
  const validationError = validateFarmState(mergedState)
  if (validationError) {
    const error = new Error(validationError)
    error.status = 400
    throw error
  }
  const authorizationError = validateStateMutation(user.role, currentState, mergedState)
  if (authorizationError) {
    const error = new Error(authorizationError)
    error.status = 403
    throw error
  }
  const revision = Number(rows[0].revision) + 1
  await connection.execute(
    `UPDATE farm_state
     SET revision = ?, state_json = ?, updated_by = ?
     WHERE state_id = 'main'`,
    [revision, JSON.stringify(mergedState), user.id],
  )
  await syncFarmStateTables(connection, mergedState, currentState)
  return revision
}

export default router
