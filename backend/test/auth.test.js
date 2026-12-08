import assert from 'node:assert/strict'
import process from 'node:process'
import test from 'node:test'
import {
  authenticateCredentials,
  clearSessionCookie,
  createSession,
  destroySession,
  getAuthenticatedUser,
  hashPassword,
  requireAuth,
  requireRole,
  setSessionCookie,
  verifyPassword,
} from '../src/auth.js'

test('hashes passwords with a salted scrypt hash and verifies only the matching password', async () => {
  const hash = await hashPassword('a-secure-password')

  assert.match(hash, /^scrypt\$16384\$8\$1\$/)
  assert.equal(hash.includes('a-secure-password'), false)
  assert.equal(await verifyPassword('a-secure-password', hash), true)
  assert.equal(await verifyPassword('another-password', hash), false)
  assert.equal(await verifyPassword('a-secure-password', 'invalid'), false)
  await assert.rejects(hashPassword('short'))
})

test('authenticates active users against stored password hashes', async () => {
  const passwordHash = await hashPassword('staff-password')
  const pool = {
    async execute(query) {
      assert.match(query, /FROM users WHERE username = \? AND active = 1/)
      return [[{
        user_id: 'USR-1',
        username: 'packer',
        display_name: 'Staff',
        password_hash: passwordHash,
        role: 'staff',
      }]]
    },
  }

  assert.deepEqual(
    await authenticateCredentials(pool, {
      username: 'packer',
      password: 'staff-password',
    }),
    {
      id: 'USR-1',
      username: 'packer',
      displayName: 'Staff',
      role: 'staff',
    },
  )
  assert.equal(
    await authenticateCredentials(pool, {
      username: 'packer',
      password: 'wrong-password',
    }),
    null,
  )
  assert.equal(await authenticateCredentials(pool, { username: 'packer' }), null)
})

test('persists only a hash of the session token and loads the database session', async () => {
  let insertedValues
  const pool = {
    async execute(query, values) {
      if (query.startsWith('INSERT INTO sessions')) {
        insertedValues = values
        return [{ affectedRows: 1 }]
      }
      assert.match(query, /FROM sessions s\s+JOIN users u/)
      assert.equal(values[0], insertedValues[2])
      return [[{
        user_id: 'USR-2',
        username: 'operator',
        display_name: 'Order Taker',
        role: 'order_taker',
      }]]
    },
  }
  const token = await createSession(pool, { id: 'USR-2', role: 'order_taker' })
  const user = await getAuthenticatedUser(pool, {
    headers: { cookie: `orange_farm_session=${token}` },
  })

  assert.equal(typeof token, 'string')
  assert.notEqual(insertedValues[2], token)
  assert.equal(user.role, 'order_taker')
  assert.equal(user.id, 'USR-2')
})

test('destroys only a hashed session token from the session cookie', async () => {
  const calls = []
  const pool = {
    async execute(query, values) {
      calls.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const request = {
    headers: {
      cookie: 'theme=dark; orange_farm_session=opaque-session-token',
    },
  }

  await destroySession(pool, { headers: {} })
  assert.equal(calls.length, 0)

  await destroySession(pool, request)
  assert.equal(calls.length, 1)
  assert.match(calls[0].query, /DELETE FROM sessions WHERE token_hash = \?/)
  assert.equal(calls[0].values[0].length, 64)
  assert.notEqual(calls[0].values[0], 'opaque-session-token')
})

test('requires a valid session and enforces the requested role', async () => {
  const pool = {
    async execute(query) {
      assert.match(query, /FROM sessions s\s+JOIN users u/)
      return [[{
        user_id: 'USR-3',
        username: 'packer',
        display_name: 'Staff',
        role: 'staff',
      }]]
    },
  }
  const request = { headers: {} }
  let statusCode
  let responseBody
  let nextCalls = 0
  const response = {
    status(code) {
      statusCode = code
      return this
    },
    json(body) {
      responseBody = body
      return this
    },
  }

  await requireAuth(pool)(request, response, () => {
    nextCalls += 1
  })
  assert.equal(statusCode, 401)
  assert.deepEqual(responseBody, { error: 'กรุณาเข้าสู่ระบบก่อน' })
  assert.equal(nextCalls, 0)

  request.headers.cookie = 'orange_farm_session=valid-session-token'
  await requireAuth(pool)(request, response, () => {
    nextCalls += 1
  })
  assert.equal(request.user.role, 'staff')
  assert.equal(nextCalls, 1)

  statusCode = undefined
  responseBody = undefined
  requireRole('admin')(request, response, () => {
    nextCalls += 1
  })
  assert.equal(statusCode, 403)
  assert.deepEqual(responseBody, { error: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้' })
  assert.equal(nextCalls, 1)

  request.user.role = 'admin'
  requireRole('admin')(request, response, () => {
    nextCalls += 1
  })
  assert.equal(nextCalls, 2)
})

test('sets a secure host-only session cookie for production reverse proxies', () => {
  const originalEnvironment = process.env.NODE_ENV
  const headers = {}
  process.env.NODE_ENV = 'production'
  try {
    setSessionCookie({
      setHeader(name, value) {
        headers[name] = value
      },
    }, 'session-token')
  } finally {
    if (originalEnvironment === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = originalEnvironment
    }
  }

  assert.equal(
    headers['Set-Cookie'],
    'orange_farm_session=session-token; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400; Secure',
  )
})

test('clears the session cookie with the production security flags', () => {
  const originalEnvironment = process.env.NODE_ENV
  const headers = {}
  process.env.NODE_ENV = 'production'
  try {
    clearSessionCookie({
      setHeader(name, value) {
        headers[name] = value
      },
    })
  } finally {
    if (originalEnvironment === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = originalEnvironment
    }
  }

  assert.equal(
    headers['Set-Cookie'],
    'orange_farm_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Secure',
  )
})
