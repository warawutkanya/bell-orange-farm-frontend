import { Router } from 'express'
import pool from '../config/database.js'
import { requireRole } from '../auth.js'
import { createUsersController } from '../controllers/usersController.js'
import orangeEvents from '../events/orangeEvents.js'

const controller = createUsersController(pool, orangeEvents)
const router = Router()

router.use(requireRole('admin'))
router.get('/', controller.listUsers)
router.post('/', controller.createUser)
router.patch('/:id', controller.updateUser)
router.delete('/:id', controller.deactivateUser)

export default router
