import { Buffer } from 'node:buffer'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import process from 'node:process'

const sessionCookieName = 'orange_farm_session'
const sessionDurationSeconds = 60 * 60 * 24
const sessionSecret = randomBytes(32)
const validRoles = new Set(['admin', 'order_taker', 'staff'])
const defaultUsers = [
  { username: 'admin', password: '1234', role: 'admin' },
  { username: 'order_taker', password: '1234', role: 'order_taker' },
  { username: 'staff', password: '1234', role: 'staff' },
]

function safeEqual(value, expected) {
  if (typeof value !== 'string') {
    return false
  }

  const valueBuffer = Buffer.from(value)
  const expectedBuffer = Buffer.from(expected)
  return (
    valueBuffer.length === expectedBuffer.length &&
    timingSafeEqual(valueBuffer, expectedBuffer)
  )
}

function getSignature(payload) {
  return createHmac('sha256', sessionSecret).update(payload).digest('base64url')
}

function getConfiguredUsers() {
  const usersJson = process.env.APP_USERS_JSON?.trim()
  if (usersJson) {
    let users
    try {
      users = JSON.parse(usersJson)
    } catch (error) {
      throw new Error('APP_USERS_JSON ต้องเป็น JSON ที่ถูกต้อง', { cause: error })
    }

    if (
      !Array.isArray(users) ||
      users.length === 0 ||
      users.some(
        (user) =>
          typeof user?.username !== 'string' ||
          typeof user?.password !== 'string' ||
          !validRoles.has(user.role),
      )
    ) {
      throw new Error('APP_USERS_JSON ต้องมีชื่อผู้ใช้ รหัสผ่าน และ role ที่ถูกต้อง')
    }

    const configuredUsernames = new Set(users.map((user) => user.username))
    return [
      ...defaultUsers.filter((user) => !configuredUsernames.has(user.username)),
      ...users,
    ]
  }

  const role = process.env.APP_ROLE || 'admin'
  if (!validRoles.has(role)) {
    throw new Error('APP_ROLE ต้องเป็น admin, order_taker หรือ staff')
  }

  const username = process.env.APP_USERNAME || '1234'
  const password = process.env.APP_PASSWORD || '1234'
  if (username === '1234' && password === '1234') {
    return [
      ...defaultUsers,
      {
        username,
        password,
        role,
      },
    ]
  }

  return [
    {
      username,
      password,
      role,
    },
  ]
}

export function authenticateCredentials(credentials) {
  const matchedUser = getConfiguredUsers().find(
    (user) =>
      safeEqual(credentials?.username, user.username) &&
      safeEqual(credentials?.password, user.password),
  )

  return matchedUser ? { role: matchedUser.role } : null
}

export function createSessionToken(
  expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds,
  role = 'admin',
) {
  if (!validRoles.has(role)) {
    throw new Error('Session role is invalid.')
  }

  const payload = `${expiresAt}.${role}`
  return `${payload}.${getSignature(payload)}`
}

export function getSessionRole(token, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string') {
    return null
  }

  const [expiresAtText, role, signature, ...extraParts] = token.split('.')
  const expiresAt = Number(expiresAtText)
  if (
    !expiresAtText ||
    !validRoles.has(role) ||
    !signature ||
    extraParts.length > 0 ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now
  ) {
    return null
  }

  const payload = `${expiresAt}.${role}`
  const expectedSignature = Buffer.from(getSignature(payload), 'base64url')
  const providedSignature = Buffer.from(signature, 'base64url')
  const isValid =
    providedSignature.length === expectedSignature.length &&
    timingSafeEqual(providedSignature, expectedSignature)
  return isValid ? role : null
}

export function verifySessionToken(token, now = Math.floor(Date.now() / 1000)) {
  return getSessionRole(token, now) !== null
}

function readSessionToken(cookieHeader = '') {
  const prefix = `${sessionCookieName}=`
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix))
  return cookie ? cookie.slice(prefix.length) : ''
}

export function getAuthenticatedRole(request) {
  return getSessionRole(readSessionToken(request.headers.cookie))
}

function cookieAttributes() {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDurationSeconds}${secure}`
}

export function setSessionCookie(response, role) {
  response.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=${createSessionToken(undefined, role)}; ${cookieAttributes()}`,
  )
}

export function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  response.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`,
  )
}

export function requireAuth(request, response, next) {
  const role = getAuthenticatedRole(request)
  if (!role) {
    return response.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' })
  }
  request.user = { role }
  return next()
}
