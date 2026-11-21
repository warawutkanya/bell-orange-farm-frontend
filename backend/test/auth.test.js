import assert from 'node:assert/strict'
import test from 'node:test'
import process from 'node:process'
import {
  createSessionToken,
  validateCredentials,
  verifySessionToken,
} from '../src/auth.js'

test('validates the configured username and password', () => {
  const previousUsername = process.env.APP_USERNAME
  const previousPassword = process.env.APP_PASSWORD
  process.env.APP_USERNAME = 'farm-user'
  process.env.APP_PASSWORD = 'farm-password'

  try {
    assert.equal(validateCredentials({ username: 'farm-user', password: 'farm-password' }), true)
    assert.equal(validateCredentials({ username: 'farm-user', password: 'incorrect' }), false)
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
  }
})

test('accepts a current session token', () => {
  const token = createSessionToken()
  assert.equal(verifySessionToken(token), true)
})

test('rejects expired, malformed, and modified session tokens', () => {
  const expiredToken = createSessionToken(1)
  const currentToken = createSessionToken()

  assert.equal(verifySessionToken(expiredToken), false)
  assert.equal(verifySessionToken('not-a-session-token'), false)
  assert.equal(verifySessionToken(`${currentToken}tampered`), false)
})
