import { Router } from 'express'
import pool from '../config/database.js'
import { requireRole } from '../auth.js'
import {
  parseFinanceDocument,
  validateFinanceDocumentKey,
} from '../services/financeDocuments.js'

const router = Router()
const adminOnly = requireRole('admin')

router.get('/', adminOnly, async (_request, response, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT record_type, record_id, document_type, mime_type, file_name, uploaded_at
       FROM finance_documents`,
    )
    return response.status(200).json({ documents: rows })
  } catch (error) {
    return next(error)
  }
})

router.get('/:recordType/:recordId/:documentType', adminOnly, async (request, response, next) => {
  try {
    validateFinanceDocumentKey(
      request.params.recordType,
      request.params.recordId,
      request.params.documentType,
    )
    const [rows] = await pool.execute(
      `SELECT mime_type, file_name, file_data
       FROM finance_documents
       WHERE record_type = ? AND record_id = ? AND document_type = ?`,
      [request.params.recordType, request.params.recordId, request.params.documentType],
    )
    if (rows.length === 0) {
      return response.status(404).json({ error: 'ไม่พบเอกสารในรายการนี้' })
    }

    const fileName = encodeURIComponent(String(rows[0].file_name || 'เอกสาร'))
    response.setHeader('Content-Type', rows[0].mime_type)
    response.setHeader('Content-Disposition', `inline; filename*=UTF-8''${fileName}`)
    response.setHeader('Cache-Control', 'private, no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    return response.status(200).send(rows[0].file_data)
  } catch (error) {
    return next(error)
  }
})

router.put('/:recordType/:recordId/:documentType', adminOnly, async (request, response, next) => {
  try {
    const { recordType, recordId, documentType } = request.params
    validateFinanceDocumentKey(recordType, recordId, documentType)
    const document = parseFinanceDocument(recordType, documentType, request.body)
    await pool.execute(
      `INSERT INTO finance_documents (
        record_type, record_id, document_type, mime_type, file_name, file_data, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        mime_type = VALUES(mime_type),
        file_name = VALUES(file_name),
        file_data = VALUES(file_data),
        uploaded_by = VALUES(uploaded_by),
        uploaded_at = CURRENT_TIMESTAMP`,
      [
        recordType,
        recordId,
        documentType,
        document.mimeType,
        document.fileName,
        document.fileData,
        request.user.id || null,
      ],
    )
    return response.status(200).json({
      recordType,
      recordId,
      documentType,
      mimeType: document.mimeType,
      fileName: document.fileName,
    })
  } catch (error) {
    return next(error)
  }
})

export default router
