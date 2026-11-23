import assert from 'node:assert/strict'
import test from 'node:test'
import {
  loadFarmData,
  ORANGE_FARM_STORAGE_KEY,
  saveFarmData,
} from './orangeFarmPersistence.js'

function createMemoryStorage(initialValue = null) {
  let value = initialValue
  let savedKey = null
  return {
    getItem: () => value,
    setItem: (key, nextValue) => {
      savedKey = key
      value = nextValue
    },
    read: () => value,
    readKey: () => savedKey,
  }
}

test('loads saved data and fills fields added by newer defaults', () => {
  const storage = createMemoryStorage(JSON.stringify({ orders: [{ id: 'ORD-1' }] }))
  const defaults = { orders: [], products: [{ id: 'grade-4' }] }

  assert.deepEqual(loadFarmData(storage, () => defaults), {
    orders: [{ id: 'ORD-1' }],
    products: [{ id: 'grade-4' }],
  })
})

test('rejects invalid saved data instead of silently accepting the wrong shape', () => {
  const storage = createMemoryStorage(JSON.stringify({ orders: {} }))

  assert.throws(
    () => loadFarmData(storage, () => ({ orders: [] })),
    /ข้อมูล orders ที่บันทึกไว้มีรูปแบบไม่ถูกต้อง/,
  )
})

test('saves the complete farm state under the versioned storage key', () => {
  const storage = createMemoryStorage()
  const data = { orders: [{ id: 'ORD-1' }], payables: [] }

  saveFarmData(storage, data)

  assert.equal(storage.read(), JSON.stringify(data))
  assert.equal(storage.readKey(), ORANGE_FARM_STORAGE_KEY)
  assert.equal(ORANGE_FARM_STORAGE_KEY, 'orange-farm-data-v1')
})
