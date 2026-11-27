import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyPassword } from '../src/auth.js'
import { createUsersController } from '../src/controllers/usersController.js'

test('creates an account with a password hash and never returns the password', async () => {
  let insertedValues
  let committed = false
  const connection = {
    async beginTransaction() {},
    async commit() {
      committed = true
    },
    async rollback() {},
    release() {},
    async execute(query, values) {
      if (query.startsWith('INSERT INTO users')) {
        insertedValues = values
      }
      if (query.startsWith('SELECT revision')) {
        return [[{ revision: 1 }]]
      }
      return [{ affectedRows: 1 }]
    },
  }
  const controller = createUsersController({
    async getConnection() {
      return connection
    },
  })
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  await controller.createUser(
    {
      body: {
        username: 'new-staff',
        displayName: 'New Staff',
        role: 'staff',
        password: 'secure-password',
      },
      user: { id: 'USR-ADMIN' },
    },
    response,
    (error) => {
      throw error
    },
  )

  assert.equal(response.statusCode, 201)
  assert.equal(response.body.username, 'new-staff')
  assert.equal(response.body.active, true)
  assert.equal('password' in response.body, false)
  assert.equal('password_hash' in response.body, false)
  assert.notEqual(insertedValues[3], 'secure-password')
  assert.equal(await verifyPassword('secure-password', insertedValues[3]), true)
  assert.equal(committed, true)
})

test('rejects invalid roles and short passwords without database writes', async () => {
  let databaseCalled = false
  const controller = createUsersController({
    async getConnection() {
      databaseCalled = true
    },
  })
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  await controller.createUser(
    {
      body: {
        username: 'new-staff',
        displayName: 'New Staff',
        role: 'root',
        password: 'short',
      },
    },
    response,
    (error) => {
      throw error
    },
  )

  assert.equal(response.statusCode, 400)
  assert.equal(databaseCalled, false)
})
