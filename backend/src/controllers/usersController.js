import { randomUUID } from 'node:crypto'
import { hashPassword } from '../auth.js'

const roles = new Set(['admin', 'order_taker', 'staff'])

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function mapUser(row) {
  return {
    id: row.user_id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    active: Boolean(row.active),
  }
}

async function recordUserChange(connection, events, actorId, userId, action) {
  const [rows] = await connection.execute(
    'SELECT revision FROM farm_state WHERE state_id = ? FOR UPDATE',
    ['main'],
  )
  if (rows.length === 0) {
    throw httpError(503, 'ฐานข้อมูลยังไม่มีข้อมูลเริ่มต้น กรุณารัน migration และ seed')
  }
  const revision = Number(rows[0].revision) + 1
  await connection.execute(
    `UPDATE farm_state SET revision = ?, updated_by = ? WHERE state_id = ?`,
    [revision, actorId, 'main'],
  )
  await connection.execute(
    `INSERT INTO audit_logs (
      audit_id, actor_user_id, action, entity_type, entity_id, details
    ) VALUES (?, ?, ?, 'user', ?, ?)`,
    [`AUD-${randomUUID()}`, actorId, action, userId, JSON.stringify({ userId })],
  )
  return revision
}

export function createUsersController(pool, events) {
  return {
    listUsers: async (_request, response, next) => {
      try {
        const [rows] = await pool.execute(
          `SELECT user_id, username, display_name, role, active
           FROM users ORDER BY username`,
        )
        return response.status(200).json(rows.map(mapUser))
      } catch (error) {
        return next(error)
      }
    },

    createUser: async (request, response, next) => {
      const { username, displayName, role, password } = request.body || {}
      if (
        typeof username !== 'string' ||
        !username.trim() ||
        username.trim().length > 100 ||
        typeof displayName !== 'string' ||
        !displayName.trim() ||
        displayName.trim().length > 150 ||
        !roles.has(role) ||
        typeof password !== 'string' ||
        password.length < 8
      ) {
        return response.status(400).json({ error: 'กรุณาระบุชื่อผู้ใช้ ชื่อแสดง role และรหัสผ่านอย่างถูกต้อง' })
      }

      const connection = await pool.getConnection()
      let revision
      let user
      try {
        await connection.beginTransaction()
        user = {
          id: `USR-${randomUUID()}`,
          username: username.trim(),
          displayName: displayName.trim(),
          role,
        }
        const passwordHash = await hashPassword(password)
        await connection.execute(
          `INSERT INTO users (user_id, username, display_name, password_hash, role)
           VALUES (?, ?, ?, ?, ?)`,
          [user.id, user.username, user.displayName, passwordHash, user.role],
        )
        revision = await recordUserChange(
          connection,
          events,
          request.user.id,
          user.id,
          'USER_CREATED',
        )
        await connection.commit()
      } catch (error) {
        try {
          await connection.rollback()
        } catch (rollbackError) {
          console.error('[Orange Farm API] Failed to roll back user creation.', rollbackError)
        }
        return next(error)
      } finally {
        connection.release()
      }
      events?.emit('state-updated', { type: 'STATE_UPDATED', revision })
      return response.status(201).json({ ...user, active: true })
    },

    updateUser: async (request, response, next) => {
      const { displayName, role, password, active } = request.body || {}
      if (
        (displayName !== undefined &&
          (typeof displayName !== 'string' || !displayName.trim() || displayName.length > 150)) ||
        (role !== undefined && !roles.has(role)) ||
        (password !== undefined &&
          (typeof password !== 'string' || password.length < 8)) ||
        (active !== undefined && typeof active !== 'boolean')
      ) {
        return response.status(400).json({ error: 'ข้อมูลแก้ไขบัญชีไม่ถูกต้อง' })
      }

      const connection = await pool.getConnection()
      try {
        await connection.beginTransaction()
        const [rows] = await connection.execute(
          `SELECT user_id, username, display_name, role, active
           FROM users WHERE user_id = ? FOR UPDATE`,
          [request.params.id],
        )
        if (rows.length === 0) {
          throw httpError(404, 'ไม่พบบัญชีผู้ใช้')
        }
        const current = rows[0]
        const nextValues = {
          displayName: displayName === undefined ? current.display_name : displayName.trim(),
          role: role === undefined ? current.role : role,
          active: active === undefined ? Boolean(current.active) : active,
        }
        if (current.user_id === request.user.id && !nextValues.active) {
          throw httpError(409, 'ไม่สามารถปิดใช้งานบัญชีที่กำลังเข้าสู่ระบบอยู่')
        }
        let passwordHash = null
        if (password !== undefined) {
          passwordHash = await hashPassword(password)
        }
        await connection.execute(
          `UPDATE users
           SET display_name = ?, role = ?, active = ?, password_hash = COALESCE(?, password_hash)
           WHERE user_id = ?`,
          [
            nextValues.displayName,
            nextValues.role,
            nextValues.active ? 1 : 0,
            passwordHash,
            request.params.id,
          ],
        )
        if (
          passwordHash ||
          nextValues.role !== current.role ||
          nextValues.active !== Boolean(current.active)
        ) {
          await connection.execute('DELETE FROM sessions WHERE user_id = ?', [request.params.id])
        }
        const revision = await recordUserChange(
          connection,
          events,
          request.user.id,
          request.params.id,
          'USER_UPDATED',
        )
        await connection.commit()
        events?.emit('state-updated', { type: 'STATE_UPDATED', revision })
        return response.status(200).json({
          id: current.user_id,
          username: current.username,
          displayName: nextValues.displayName,
          role: nextValues.role,
          active: nextValues.active,
        })
      } catch (error) {
        try {
          await connection.rollback()
        } catch (rollbackError) {
          console.error('[Orange Farm API] Failed to roll back user update.', rollbackError)
        }
        return next(error)
      } finally {
        connection.release()
      }
    },

    deactivateUser: async (request, response, next) => {
      if (request.params.id === request.user.id) {
        return response.status(409).json({ error: 'ไม่สามารถปิดใช้งานบัญชีที่กำลังเข้าสู่ระบบอยู่' })
      }
      try {
        const connection = await pool.getConnection()
        try {
          await connection.beginTransaction()
          const [result] = await connection.execute(
            'UPDATE users SET active = 0 WHERE user_id = ?',
            [request.params.id],
          )
          if (result.affectedRows === 0) {
            throw httpError(404, 'ไม่พบบัญชีผู้ใช้')
          }
          await connection.execute('DELETE FROM sessions WHERE user_id = ?', [request.params.id])
          const revision = await recordUserChange(
            connection,
            events,
            request.user.id,
            request.params.id,
            'USER_DEACTIVATED',
          )
          await connection.commit()
          events?.emit('state-updated', { type: 'STATE_UPDATED', revision })
        } catch (error) {
          try {
            await connection.rollback()
          } catch (rollbackError) {
            console.error('[Orange Farm API] Failed to roll back user deactivation.', rollbackError)
          }
          throw error
        } finally {
          connection.release()
        }
        return response.status(204).end()
      } catch (error) {
        return next(error)
      }
    },
  }
}
