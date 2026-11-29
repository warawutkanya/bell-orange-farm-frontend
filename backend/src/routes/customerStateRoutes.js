import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'

const router = Router()

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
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
    return response.status(200).json({
      revision: Number(row.revision),
      data,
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
      `SELECT revision FROM customer_app_state
       WHERE state_id = 'main' FOR UPDATE`,
    )
    if (rows.length === 0) {
      await connection.execute(
        `INSERT INTO customer_app_state
         (state_id, revision, state_json, updated_by)
         VALUES ('main', 1, ?, ?)`,
        [JSON.stringify(data), request.user.id],
      )
      await connection.execute(
        `INSERT INTO audit_logs
         (audit_id, actor_user_id, action, entity_type, entity_id, details)
         VALUES (?, ?, 'CUSTOMER_APP_STATE_CREATED', 'customer_app_state', 'main', ?)`,
        [
          `AUD-${randomUUID()}`,
          request.user.id,
          JSON.stringify({ revision: 1 }),
        ],
      )
      await connection.commit()
      orangeEvents.emit('state-updated', { type: 'STATE_UPDATED', revision: 1 })
      return response.status(200).json({ revision: 1, data })
    }

    const currentRevision = Number(rows[0].revision)
    if (revision !== currentRevision) {
      await connection.rollback()
      return response.status(409).json({
        error: 'ข้อมูลถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดข้อมูลล่าสุด',
      })
    }

    const nextRevision = currentRevision + 1
    await connection.execute(
      `UPDATE customer_app_state
       SET revision = ?, state_json = ?, updated_by = ?
       WHERE state_id = 'main'`,
      [nextRevision, JSON.stringify(data), request.user.id],
    )
    await connection.execute(
      `INSERT INTO audit_logs
       (audit_id, actor_user_id, action, entity_type, entity_id, details)
       VALUES (?, ?, 'CUSTOMER_APP_STATE_UPDATED', 'customer_app_state', 'main', ?)`,
      [
        `AUD-${randomUUID()}`,
        request.user.id,
        JSON.stringify({ revision: nextRevision }),
      ],
    )
    await connection.commit()
    orangeEvents.emit('state-updated', { type: 'STATE_UPDATED', revision: nextRevision })
    return response.status(200).json({ revision: nextRevision, data })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
})

export default router
