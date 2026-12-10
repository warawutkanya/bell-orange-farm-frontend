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
  mergeCustomerAppStateProjection,
  projectCustomerAppState,
} from '../services/customerAppStateProjection.js'

const router = Router()

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

function changedFields(previous, next) {
  const fields = new Set([...Object.keys(previous || {}), ...Object.keys(next || {})])
  return [...fields].filter(
    (field) => JSON.stringify(previous?.[field]) !== JSON.stringify(next?.[field]),
  )
}

function staffCustomerChangesAreMetricsOnly(previous, next) {
  const oldCustomers = new Map(
    (Array.isArray(previous?.customers) ? previous.customers : []).map((customer) => [
      customer.id,
      customer,
    ]),
  )
  const nextCustomers = Array.isArray(next?.customers) ? next.customers : []
  if (oldCustomers.size !== nextCustomers.length) return false
  const metrics = new Set([
    'ordersCount',
    'totalKg',
    'totalBoxes',
    'basketsHold',
    'lifetimeOrders',
    'lifetimeSales',
    'claimCreditBalance',
    'priceHistory',
  ])
  return nextCustomers.every((customer) => {
    const oldCustomer = oldCustomers.get(customer.id)
    if (!oldCustomer) return false
    const fields = new Set([...Object.keys(oldCustomer), ...Object.keys(customer)])
    for (const field of fields) {
      if (
        !metrics.has(field) &&
        JSON.stringify(oldCustomer[field]) !== JSON.stringify(customer[field])
      ) {
        return false
      }
    }
    return true
  })
}

function authorizeChanges(role, previous, next) {
  if (role === 'admin') return
  if (changedFields(previous, next).includes('usersDatabase')) {
    const error = new Error('จัดการบัญชีผู้ใช้ได้ผ่านหน้า Settings เท่านั้น')
    error.status = 403
    throw error
  }
  const allowed = role === 'order_taker'
    ? new Set([
      'orders', 'orangeKgStock', 'boxStock', 'basketStock',
      'stockLots', 'auditLogs',
    ])
    : role === 'staff'
      ? new Set([
        'orangeKgStock', 'boxStock', 'basketStock', 'stockLots',
        'outboundLogs', 'receivingRecords', 'basketMovements', 'auditLogs', 'orders',
      ])
      : new Set()
  const forbidden = changedFields(previous, next).filter((field) => !allowed.has(field))
  if (forbidden.length > 0) {
    const error = new Error('role นี้ไม่มีสิทธิ์แก้ไขข้อมูลที่ส่งมา')
    error.status = 403
    throw error
  }
  if (
    role === 'staff' &&
    changedFields(previous, next).includes('customers') &&
    !staffCustomerChangesAreMetricsOnly(previous, next)
  ) {
    const error = new Error('พนักงานไม่สามารถแก้ไขข้อมูลทะเบียนลูกค้าได้')
    error.status = 403
    throw error
  }
}

router.get('/', async (request, response, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT revision, state_json, updated_by, updated_at
       FROM customer_app_state WHERE state_id = 'main'`,
    )
    if (rows.length === 0) {
      return response.status(200).json({
        revision: 1,
        data: null,
        updatedBy: null,
        updatedAt: null,
      })
    }
    const row = rows[0]
    let data
    if (typeof row.state_json === 'string') {
      data = JSON.parse(row.state_json)
    } else {
      data = row.state_json
    }
    const users = await readActiveUsers(pool)
    return response.status(200).json({
      revision: Number(row.revision),
      data: createCustomerAppStateView(data, request.user.role, users, request.user),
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
    const prepared = prepareCustomerAppStateWrite(
      previousData,
      data,
      request.user.role,
      users,
      request.user,
    )
    const previousForAuthorization = rows.length ? prepared.previous : previousData
    authorizeChanges(request.user.role, previousForAuthorization, prepared.next)
    if (rows.length === 0) {
      const previousState = await buildFarmState(connection, prepared.previous)
      const state = await buildFarmState(connection, prepared.next)
      await connection.execute(
        `INSERT INTO customer_app_state
         (state_id, revision, state_json, updated_by)
         VALUES ('main', 1, ?, ?)`,
        [JSON.stringify(prepared.next), request.user.id],
      )
      await writeFarmState(connection, state, previousState, request.user)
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
        data: createCustomerAppStateView(prepared.next, request.user.role, users, request.user),
      })
    }

    const currentRevision = Number(rows[0].revision)
    if (revision !== currentRevision) {
      await connection.rollback()
      return response.status(409).json({
        error: 'ข้อมูลถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดข้อมูลล่าสุด',
      })
    }

    if (changedFields(prepared.previous, prepared.next).length === 0) {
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
    await writeFarmState(connection, state, previousState, request.user)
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
      data: createCustomerAppStateView(prepared.next, request.user.role, users, request.user),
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
  await syncFarmStateTables(connection, mergedState)
}

export default router
