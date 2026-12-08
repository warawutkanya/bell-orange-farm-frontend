import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { requireRole } from '../auth.js'
import { createErpController } from '../controllers/erpController.js'

const controller = createErpController(pool, orangeEvents)
const router = Router()

router.get('/', controller.getOrders)
router.post('/', requireRole('admin', 'order_taker'), controller.createOrder)
router.patch('/:id', requireRole('admin', 'order_taker'), controller.updateOrderStatus)
router.post('/:id/cancel', requireRole('admin'), controller.cancelOrder)

export default router
