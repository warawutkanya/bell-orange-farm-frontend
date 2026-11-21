import { Router } from 'express'
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  validateCredentials,
} from '../auth.js'

const router = Router()

router.post('/login', (request, response) => {
  if (!validateCredentials(request.body)) {
    return response.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' })
  }

  setSessionCookie(response)
  response.setHeader('Cache-Control', 'no-store')
  return response.status(200).json({ authenticated: true })
})

router.get('/session', requireAuth, (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  return response.status(200).json({ authenticated: true })
})

router.post('/logout', (_request, response) => {
  clearSessionCookie(response)
  response.setHeader('Cache-Control', 'no-store')
  return response.status(204).end()
})

export default router
