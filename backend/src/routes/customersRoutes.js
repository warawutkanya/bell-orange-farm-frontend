import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { requireRole } from '../auth.js'
import { createErpController } from '../controllers/erpController.js'

const controller = createErpController(pool, orangeEvents)
const router = Router()

router.get('/', requireRole('admin', 'order_taker'), controller.getCustomers)
router.post('/', requireRole('admin', 'order_taker'), controller.createCustomer)

export default router
