import { Router } from 'express'
import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'
import { createFarmStateController } from '../controllers/farmStateController.js'

const controller = createFarmStateController(pool, orangeEvents)
const router = Router()

router.get('/', controller.getState)
router.put('/', controller.updateState)

export default router
