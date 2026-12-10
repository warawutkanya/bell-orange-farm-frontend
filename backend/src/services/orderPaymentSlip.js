import { Buffer } from 'node:buffer'

const maxPaymentSlipBytes = 1_000_000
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

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

function parsePaymentSlip(upload) {
  const mimeType = String(upload?.mimeType || '')
  const dataBase64 = String(upload?.dataBase64 || '')
  if (!Object.hasOwn(imageSignatures, mimeType)) {
    throw badRequest('ไฟล์สลิปรองรับเฉพาะ JPEG, PNG หรือ WebP')
  }
  if (
    !dataBase64 ||
    dataBase64.length > Math.ceil(maxPaymentSlipBytes / 3) * 4 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(dataBase64)
  ) {
    throw badRequest('ข้อมูลรูปสลิปไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด')
  }

  const imageData = Buffer.from(dataBase64, 'base64')
  if (
    imageData.length === 0 ||
    imageData.length > maxPaymentSlipBytes ||
    imageData.toString('base64') !== dataBase64 ||
    !imageSignatures[mimeType](imageData)
  ) {
    throw badRequest('ข้อมูลรูปสลิปไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด')
  }
  return { mimeType, imageData }
}

export function prepareOrderPaymentSlipUploads(data, previousData) {
  const nextData = structuredClone(data)
  const previousOrders = new Map(
    (Array.isArray(previousData?.orders) ? previousData.orders : [])
      .map((order) => [String(order.id), order]),
  )
  const uploads = []
  const uploadedOrderIds = new Set()

  for (const order of Array.isArray(nextData.orders) ? nextData.orders : []) {
    if (!order || typeof order !== 'object') continue
    const previousOrder = previousOrders.get(String(order.id))
    const upload = order.paymentSlipUpload
    if (upload === undefined) {
      if (previousOrder?.hasPaymentSlip) {
        order.hasPaymentSlip = true
      } else {
        delete order.hasPaymentSlip
      }
      continue
    }

    const orderId = String(order.id || '')
    if (!orderId || uploadedOrderIds.has(orderId)) {
      throw badRequest('ไม่พบเลขออเดอร์สำหรับแนบสลิป หรือมีรายการแนบซ้ำ')
    }
    uploadedOrderIds.add(orderId)
    uploads.push({ orderId, ...parsePaymentSlip(upload) })
    order.hasPaymentSlip = true
    delete order.paymentSlipUpload
  }

  return { data: nextData, uploads }
}

export async function persistOrderPaymentSlips(connection, uploads, uploadedBy) {
  for (const upload of uploads) {
    await connection.execute(
      `INSERT INTO order_payment_slips (
        order_id, mime_type, image_data, uploaded_by
      ) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        mime_type = VALUES(mime_type),
        image_data = VALUES(image_data),
        uploaded_by = VALUES(uploaded_by),
        uploaded_at = CURRENT_TIMESTAMP`,
      [upload.orderId, upload.mimeType, upload.imageData, uploadedBy || null],
    )
  }
}
