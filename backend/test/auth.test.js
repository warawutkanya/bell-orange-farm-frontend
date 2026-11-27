import assert from 'node:assert/strict'
import process from 'node:process'
import test from 'node:test'
import {
  authenticateCredentials,
  createSession,
  getAuthenticatedUser,
  hashPassword,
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
