import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { requireRole } from '../auth.js'
import { createErpController } from '../controllers/erpController.js'

const controller = createErpController(pool, orangeEvents)
const router = Router()

router.get(
  '/:id/payment-slip',
  requireRole('admin', 'staff', 'order_taker'),
  async (request, response, next) => {
    try {
      const [orderRows] = await pool.execute(
        'SELECT channel, created_by_username FROM orders WHERE order_id = ?',
        [request.params.id],
      )
      if (orderRows.length === 0) {
        return response.status(404).json({ error: 'ไม่พบสลิปของออเดอร์นี้' })
      }
      const order = orderRows[0]
      const channel = String(order.channel || '').toLowerCase()
      const canReadOrder = request.user.role === 'admin' ||
        (request.user.role === 'staff' && channel !== 'pos') ||
        (request.user.role === 'order_taker' &&
          channel === 'pos' &&
          order.created_by_username === request.user.username)
      if (!canReadOrder) {
        return response.status(404).json({ error: 'ไม่พบสลิปของออเดอร์นี้' })
      }

      const [slipRows] = await pool.execute(
        'SELECT mime_type, image_data FROM order_payment_slips WHERE order_id = ?',
        [request.params.id],
      )
      if (slipRows.length === 0) {
        return response.status(404).json({ error: 'ออเดอร์นี้ยังไม่มีสลิป' })
      }
      response.setHeader('Content-Type', slipRows[0].mime_type)
      response.setHeader('Cache-Control', 'private, no-store')
      return response.status(200).send(slipRows[0].image_data)
    } catch (error) {
      return next(error)
    }
  },
)
router.get('/', controller.getOrders)
router.post('/', requireRole('admin', 'order_taker'), controller.createOrder)
router.patch('/:id', requireRole('admin', 'order_taker'), controller.updateOrderStatus)
router.post('/:id/cancel', requireRole('admin'), controller.cancelOrder)

export default router
