import assert from 'node:assert/strict'
import test from 'node:test'
import process from 'node:process'
import {
  authenticateCredentials,
  createSessionToken,
  getSessionRole,
  verifySessionToken,
} from '../src/auth.js'

test('authenticates a configured user and returns their role', () => {
  const previousUsername = process.env.APP_USERNAME
  const previousPassword = process.env.APP_PASSWORD
  const previousRole = process.env.APP_ROLE
  const previousUsers = process.env.APP_USERS_JSON
  delete process.env.APP_USERS_JSON
  process.env.APP_USERNAME = 'farm-user'
  process.env.APP_PASSWORD = 'farm-password'
  process.env.APP_ROLE = 'staff'

  try {
    assert.deepEqual(
      authenticateCredentials({ username: 'farm-user', password: 'farm-password' }),
      { role: 'staff' },
    )
    assert.equal(
      authenticateCredentials({ username: 'farm-user', password: 'incorrect' }),
      null,
    )
  } finally {
    if (previousUsername === undefined) {
      delete process.env.APP_USERNAME
    } else {
      process.env.APP_USERNAME = previousUsername
    }

    if (previousPassword === undefined) {
      delete process.env.APP_PASSWORD
    } else {
      process.env.APP_PASSWORD = previousPassword
    }

    if (previousRole === undefined) {
      delete process.env.APP_ROLE
    } else {
      process.env.APP_ROLE = previousRole
    }

    if (previousUsers === undefined) {
      delete process.env.APP_USERS_JSON
    } else {
      process.env.APP_USERS_JSON = previousUsers
    }
  }
})

test('authenticates the three default demo users with their configured roles', () => {
  const previousUsername = process.env.APP_USERNAME
  const previousPassword = process.env.APP_PASSWORD
  const previousRole = process.env.APP_ROLE
  const previousUsers = process.env.APP_USERS_JSON
  process.env.APP_USERNAME = '1234'
  process.env.APP_PASSWORD = '1234'
  process.env.APP_ROLE = 'admin'
  delete process.env.APP_USERS_JSON

  try {
    assert.deepEqual(
      authenticateCredentials({ username: 'admin', password: '1234' }),
      { role: 'admin' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'order_taker', password: '1234' }),
      { role: 'order_taker' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'staff', password: '1234' }),
      { role: 'staff' },
    )
    process.env.APP_ROLE = 'staff'
    assert.deepEqual(
      authenticateCredentials({ username: 'admin', password: '1234' }),
      { role: 'admin' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: '1234', password: '1234' }),
      { role: 'staff' },
    )
    assert.equal(
      authenticateCredentials({ username: 'order_taker', password: 'wrong' }),
      null,
    )
  } finally {
    if (previousUsername === undefined) {
      delete process.env.APP_USERNAME
    } else {
      process.env.APP_USERNAME = previousUsername
    }

    if (previousPassword === undefined) {
      delete process.env.APP_PASSWORD
    } else {
      process.env.APP_PASSWORD = previousPassword
    }

    if (previousRole === undefined) {
      delete process.env.APP_ROLE
    } else {
      process.env.APP_ROLE = previousRole
    }

    if (previousUsers === undefined) {
      delete process.env.APP_USERS_JSON
    } else {
      process.env.APP_USERS_JSON = previousUsers
    }
  }
})

test('supports separately configured users for each role', () => {
  const previousUsers = process.env.APP_USERS_JSON
  process.env.APP_USERS_JSON = JSON.stringify([
    { username: 'admin', password: 'custom-admin-secret', role: 'admin' },
    { username: 'operator', password: 'order-secret', role: 'order_taker' },
    { username: 'packer', password: 'staff-secret', role: 'staff' },
  ])

  try {
    assert.deepEqual(
      authenticateCredentials({ username: 'admin', password: 'custom-admin-secret' }),
      { role: 'admin' },
    )
    assert.equal(
      authenticateCredentials({ username: 'admin', password: '1234' }),
      null,
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'operator', password: 'order-secret' }),
      { role: 'order_taker' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'packer', password: 'staff-secret' }),
      { role: 'staff' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'order_taker', password: '1234' }),
      { role: 'order_taker' },
    )
    assert.deepEqual(
      authenticateCredentials({ username: 'staff', password: '1234' }),
      { role: 'staff' },
    )
  } finally {
    if (previousUsers === undefined) {
      delete process.env.APP_USERS_JSON
    } else {
      process.env.APP_USERS_JSON = previousUsers
    }
  }
})

test('accepts a current session token with its signed role', () => {
  const token = createSessionToken(undefined, 'order_taker')
  assert.equal(verifySessionToken(token), true)
  assert.equal(getSessionRole(token), 'order_taker')
})

test('rejects expired, malformed, and modified session tokens', () => {
  const expiredToken = createSessionToken(1)
  const currentToken = createSessionToken()

  assert.equal(verifySessionToken(expiredToken), false)
  assert.equal(verifySessionToken('not-a-session-token'), false)
  assert.equal(verifySessionToken(`${currentToken}tampered`), false)
})
