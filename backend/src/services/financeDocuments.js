import { Buffer } from 'node:buffer'

const maxDocumentBytes = 2_000_000
const imageSignatures = {
  'image/jpeg': (data) => data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff,
  'image/png': (data) =>
    data.length >= 8 &&
    data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (data) =>
    data.length >= 12 &&
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP',
}
const allowedRecordTypes = new Set(['ap_manual', 'ap_lot', 'ar_order'])
const allowedDocumentTypes = new Set(['invoice', 'payment_slip'])

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

export function validateFinanceDocumentKey(recordType, recordId, documentType) {
  if (
    !allowedRecordTypes.has(recordType) ||
    !allowedDocumentTypes.has(documentType) ||
    !String(recordId || '').trim() ||
    String(recordId).length > 100
  ) {
    throw badRequest('รายการหรือประเภทเอกสารไม่ถูกต้อง')
  }
}

function safeFileName(value) {
  const name = String(value || 'เอกสาร')
    .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
    .trim()
    .slice(0, 200)
  return name || 'เอกสาร'
}

export function parseFinanceDocument(recordType, documentType, upload) {
  validateFinanceDocumentKey(recordType, 'record', documentType)
  const mimeType = String(upload?.mimeType || '').toLowerCase()
  const dataBase64 = String(upload?.dataBase64 || '')
  const isPdf = mimeType === 'application/pdf'
  if (
    !Object.hasOwn(imageSignatures, mimeType) &&
    !(documentType === 'invoice' && isPdf)
  ) {
    throw badRequest(
      documentType === 'payment_slip'
        ? 'ไฟล์สลิปรองรับเฉพาะ JPEG, PNG หรือ WebP'
        : 'ใบแจ้งหนี้รองรับเฉพาะ PDF, JPEG, PNG หรือ WebP',
    )
  }
  if (
    !dataBase64 ||
    dataBase64.length > Math.ceil(maxDocumentBytes / 3) * 4 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(dataBase64)
  ) {
    throw badRequest('ไฟล์เอกสารไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด')
  }

  const fileData = Buffer.from(dataBase64, 'base64')
  const isValidPdf = isPdf && fileData.subarray(0, 5).toString('ascii') === '%PDF-'
  const isValidImage = imageSignatures[mimeType]?.(fileData) || false
  if (
    fileData.length === 0 ||
    fileData.length > maxDocumentBytes ||
    fileData.toString('base64') !== dataBase64 ||
    (!isValidPdf && !isValidImage)
  ) {
    throw badRequest('ไฟล์เอกสารไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด')
  }

  return {
    mimeType,
    fileName: safeFileName(upload.fileName),
    fileData,
  }
}

export { maxDocumentBytes }
