import { Buffer } from 'node:buffer'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import process from 'node:process'

const sessionCookieName = 'orange_farm_session'
const sessionDurationSeconds = 60 * 60 * 24
const sessionSecret = randomBytes(32)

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

function getSignature(expiresAt) {
  return createHmac('sha256', sessionSecret).update(String(expiresAt)).digest('base64url')
}

export function validateCredentials(credentials) {
  const username = process.env.APP_USERNAME || '1234'
  const password = process.env.APP_PASSWORD || '1234'
  return (
    safeEqual(credentials?.username, username) &&
    safeEqual(credentials?.password, password)
  )
}

export function createSessionToken(expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds) {
  return `${expiresAt}.${getSignature(expiresAt)}`
}

export function verifySessionToken(token, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string') {
    return false
  }

  const [expiresAtText, signature, ...extraParts] = token.split('.')
  const expiresAt = Number(expiresAtText)
  if (
    !expiresAtText ||
    !signature ||
    extraParts.length > 0 ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now
  ) {
    return false
  }

  const expectedSignature = Buffer.from(getSignature(expiresAt), 'base64url')
  const providedSignature = Buffer.from(signature, 'base64url')
  return (
    providedSignature.length === expectedSignature.length &&
    timingSafeEqual(providedSignature, expectedSignature)
  )
}

function readSessionToken(cookieHeader = '') {
  const prefix = `${sessionCookieName}=`
  const cookie = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix))
  return cookie ? cookie.slice(prefix.length) : ''
}

export function isAuthenticatedRequest(request) {
  return verifySessionToken(readSessionToken(request.headers.cookie))
}

function cookieAttributes() {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDurationSeconds}${secure}`
}

export function setSessionCookie(response) {
  response.setHeader(
    'Set-Cookie',
    `${sessionCookieName}=${createSessionToken()}; ${cookieAttributes()}`,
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
  if (!isAuthenticatedRequest(request)) {
    return response.status(401).json({ error: 'Authentication required.' })
  }
  return next()
}
