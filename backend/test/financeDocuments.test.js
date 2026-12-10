import assert from 'node:assert/strict'
import test from 'node:test'
import { parseFinanceDocument, validateFinanceDocumentKey } from '../src/services/financeDocuments.js'

test('accepts a PDF invoice and sanitizes its filename', () => {
  const pdf = Buffer.from('%PDF-1.7\ninvoice').toString('base64')
  const document = parseFinanceDocument('ap_manual', 'invoice', {
    mimeType: 'application/pdf',
    fileName: '../invoice.pdf',
    dataBase64: pdf,
  })

  assert.equal(document.mimeType, 'application/pdf')
  assert.equal(document.fileName, '.._invoice.pdf')
  assert.equal(document.fileData.toString('ascii', 0, 5), '%PDF-')
})

test('rejects unsupported slips and invalid document keys', () => {
  assert.throws(
    () => parseFinanceDocument('ap_manual', 'payment_slip', {
      mimeType: 'application/pdf',
      fileName: 'slip.pdf',
      dataBase64: Buffer.from('%PDF-1.7').toString('base64'),
    }),
    /สลิปรองรับเฉพาะ/,
  )
  assert.throws(
    () => validateFinanceDocumentKey('orders', 'ORDER-1', 'invoice'),
    /รายการหรือประเภทเอกสารไม่ถูกต้อง/,
  )
})

test('rejects content whose signature does not match the declared image type', () => {
  assert.throws(
    () => parseFinanceDocument('ap_lot', 'invoice', {
      mimeType: 'image/png',
      fileName: 'invoice.png',
      dataBase64: Buffer.from('not a PNG').toString('base64'),
    }),
    /ไฟล์เอกสารไม่ถูกต้อง/,
  )
})
