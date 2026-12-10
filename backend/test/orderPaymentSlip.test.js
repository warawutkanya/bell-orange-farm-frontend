import assert from 'node:assert/strict'
import test from 'node:test'
import { Buffer } from 'node:buffer'
import {
  persistOrderPaymentSlips,
  prepareOrderPaymentSlipUploads,
} from '../src/services/orderPaymentSlip.js'

const jpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64')

test('removes slip image data from snapshots and sets server-owned availability', () => {
  const { data, uploads } = prepareOrderPaymentSlipUploads({
    orders: [{
      id: 'ORD-1',
      hasPaymentSlip: false,
      paymentSlipUpload: { mimeType: 'image/jpeg', dataBase64: jpegBase64 },
    }],
  }, { orders: [] })

  assert.equal(data.orders[0].hasPaymentSlip, true)
  assert.equal('paymentSlipUpload' in data.orders[0], false)
  assert.equal(uploads.length, 1)
  assert.equal(uploads[0].orderId, 'ORD-1')
  assert.deepEqual(uploads[0].imageData, Buffer.from([0xff, 0xd8, 0xff, 0x00]))
})

test('preserves existing slip availability and ignores client attempts to set it', () => {
  const { data } = prepareOrderPaymentSlipUploads({
    orders: [
      { id: 'ORD-1', hasPaymentSlip: false },
      { id: 'ORD-2', hasPaymentSlip: true },
    ],
  }, {
    orders: [
      { id: 'ORD-1', hasPaymentSlip: false },
      { id: 'ORD-2', hasPaymentSlip: true },
    ],
  })

  assert.equal('hasPaymentSlip' in data.orders[0], false)
  assert.equal(data.orders[1].hasPaymentSlip, true)
})

test('rejects invalid image signatures and unsupported MIME types', () => {
  assert.throws(
    () => prepareOrderPaymentSlipUploads({
      orders: [{
        id: 'ORD-1',
        paymentSlipUpload: {
          mimeType: 'image/png',
          dataBase64: jpegBase64,
        },
      }],
    }, { orders: [] }),
    (error) => error.status === 400,
  )
  assert.throws(
    () => prepareOrderPaymentSlipUploads({
      orders: [{
        id: 'ORD-1',
        paymentSlipUpload: {
          mimeType: 'image/svg+xml',
          dataBase64: jpegBase64,
        },
      }],
    }, { orders: [] }),
    (error) => error.status === 400,
  )
})

test('rejects payment slip images larger than one megabyte', () => {
  const oversizedBase64 = Buffer.alloc(1_000_001).toString('base64')
  assert.throws(
    () => prepareOrderPaymentSlipUploads({
      orders: [{
        id: 'ORD-1',
        paymentSlipUpload: {
          mimeType: 'image/jpeg',
          dataBase64: oversizedBase64,
        },
      }],
    }, { orders: [] }),
    (error) => error.status === 400,
  )
})

test('stores the slip bytes against the order id in the transaction', async () => {
  const statements = []
  const connection = {
    async execute(query, values) {
      statements.push({ query, values })
      return [{ affectedRows: 1 }]
    },
  }
  const { uploads } = prepareOrderPaymentSlipUploads({
    orders: [{
      id: 'ORD-1',
      paymentSlipUpload: { mimeType: 'image/jpeg', dataBase64: jpegBase64 },
    }],
  }, { orders: [] })

  await persistOrderPaymentSlips(connection, uploads, 'USER-1')

  assert.equal(statements.length, 1)
  assert.match(statements[0].query, /INSERT INTO order_payment_slips/)
  assert.equal(statements[0].values[0], 'ORD-1')
  assert.equal(statements[0].values[1], 'image/jpeg')
  assert.deepEqual(statements[0].values[2], Buffer.from([0xff, 0xd8, 0xff, 0x00]))
  assert.equal(statements[0].values[3], 'USER-1')
})
