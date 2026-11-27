import { Buffer } from 'node:buffer'
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import process from 'node:process'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const sessionCookieName = 'orange_farm_session'
const sessionDurationSeconds = 60 * 60 * 24
const validRoles = new Set(['admin', 'order_taker', 'staff'])
const scryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร')
  }
  const salt = randomBytes(16)
  const derivedKey = await scrypt(password, salt, 64, scryptOptions)
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`
}

export async function verifyPassword(password, encodedHash) {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') {
    return false
  }
  const [algorithm, cost, blockSize, parallelism, saltText, hashText, extra] =
    encodedHash.split('$')
  if (
    algorithm !== 'scrypt' ||
    cost !== '16384' ||
    blockSize !== '8' ||
    parallelism !== '1' ||
    !saltText ||
    !hashText ||
    extra !== undefined
  ) {
    return false
  }
  const salt = Buffer.from(saltText, 'base64url')
  const expected = Buffer.from(hashText, 'base64url')
  if (salt.length !== 16 || expected.length !== 64) {
    return false
  }
  const actual = await scrypt(password, salt, expected.length, scryptOptions)
  return timingSafeEqual(actual, expected)
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function readSessionToken(cookieHeader = '') {
  const prefix = `${sessionCookieName}=`
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  return cookie ? cookie.slice(prefix.length) : ''
}

export async function authenticateCredentials(pool, credentials) {
  if (
    typeof credentials?.username !== 'string' ||
    typeof credentials.password !== 'string'
  ) {
    return null
  }
  const [rows] = await pool.execute(
    `SELECT user_id, username, display_name, password_hash, role
     FROM users WHERE username = ? AND active = 1 LIMIT 1`,
    [credentials.username],
  )
  const user = rows[0]
  if (
    !user ||
    !validRoles.has(user.role) ||
    !(await verifyPassword(credentials.password, user.password_hash))
  ) {
    return null
  }
  return {
    id: user.user_id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
  }
}

export async function createSession(pool, user) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + sessionDurationSeconds * 1000)
  await pool.execute(
    `INSERT INTO sessions (session_id, user_id, token_hash, expires_at)
     VALUES (?, ?, ?, ?)`,
    [randomUUID(), user.id, hashSessionToken(token), expiresAt],
  )
  return token
}

export async function getAuthenticatedUser(pool, request) {
  const token = readSessionToken(request.headers.cookie)
  if (!token) {
    return null
  }
  const [rows] = await pool.execute(
    `SELECT u.user_id, u.username, u.display_name, u.role
     FROM sessions s
     JOIN users u ON u.user_id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP AND u.active = 1
     LIMIT 1`,
    [hashSessionToken(token)],
  )
  const user = rows[0]
  if (!user || !validRoles.has(user.role)) {
    return null
  }
  return {
    id: user.user_id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
  }
}

export async function destroySession(pool, request) {
  const token = readSessionToken(request.headers.cookie)
  if (token) {
    await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [hashSessionToken(token)])
  }
}

export function setSessionCookie(response, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDurationSeconds}${secure}`,
  )
}

export function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`,
  )
}

export function requireAuth(pool) {
  return async (request, response, next) => {
    try {
      const user = await getAuthenticatedUser(pool, request)
      if (!user) {
        return response.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' })
      }
      request.user = user
      return next()
    } catch (error) {
      return next(error)
    }
  }
}

export function requireRole(...roles) {
  const allowedRoles = new Set(roles)
  return (request, response, next) => {
    if (!request.user || !allowedRoles.has(request.user.role)) {
      return response.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้' })
    }
    return next()
  }
}
