import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { createErpController } from '../controllers/erpController.js'

const controller = createErpController(pool, orangeEvents)
const router = Router()

router.get('/', controller.getCustomers)
router.post('/', controller.createCustomer)

export default router
