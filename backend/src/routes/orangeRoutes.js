import { Router } from 'express'
import {
  createOrange,
  deleteOrange,
  getOranges,
  updateOrange,
} from '../controllers/orangeController.js'

const router = Router()

router.get('/', getOranges)
router.post('/', createOrange)
router.put('/:id', updateOrange)
router.delete('/:id', deleteOrange)

export default router
