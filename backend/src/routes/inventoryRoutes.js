import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { requireRole } from '../auth.js'
import { createErpController } from '../controllers/erpController.js'

const controller = createErpController(pool, orangeEvents)
const router = Router()

router.get('/', controller.getInventory)
router.post('/', requireRole('admin'), controller.receiveStockLot)

export default router
