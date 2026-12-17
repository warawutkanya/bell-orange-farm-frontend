import assert from 'node:assert/strict'
import test from 'node:test'
import { getCustomerAppStateRevision } from '../src/services/customerAppStateRevision.js'

test('reads only the customer snapshot revision when it exists', async () => {
  let call
  const result = await getCustomerAppStateRevision({
    async execute(query, values) {
      call = { query, values }
      return [[{ revision: '42', farm_revision: '83', snapshot_exists: 1 }]]
    },
  })

  assert.deepEqual(result, { revision: 42, farmRevision: 83, snapshotExists: true })
  assert.deepEqual(call.values, ['main', 'main'])
  assert.match(call.query, /customer_state\.revision/)
  assert.match(call.query, /farm_state\.revision/)
  assert.doesNotMatch(call.query, /state_json/)
})

test('reports an uninitialized customer snapshot without reading its payload', async () => {
  const result = await getCustomerAppStateRevision({
    async execute(query) {
      assert.match(query, /customer_state\.revision/)
      return [[{ revision: null, farm_revision: '12', snapshot_exists: 0 }]]
    },
  })

  assert.deepEqual(result, { revision: 1, farmRevision: 12, snapshotExists: false })
})

test('surfaces invalid revisions and database errors', async () => {
  await assert.rejects(
    getCustomerAppStateRevision({
      async execute() {
        return [[{
          revision: Number.MAX_SAFE_INTEGER + 1,
          farm_revision: 10,
          snapshot_exists: 1,
        }]]
      },
    }),
    /revision/,
  )

  await assert.rejects(
    getCustomerAppStateRevision({
      async execute() {
        throw new Error('database unavailable')
      },
    }),
    /database unavailable/,
  )
})
