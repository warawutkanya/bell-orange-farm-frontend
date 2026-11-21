import { Router } from 'express'
import {
  authenticateCredentials,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../auth.js'

const router = Router()

router.post('/login', (request, response) => {
  const user = authenticateCredentials(request.body)
  if (!user) {
    return response.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' })
  }

  setSessionCookie(response, user.role)
  response.setHeader('Cache-Control', 'no-store')
  return response.status(200).json({ authenticated: true, role: user.role })
})

router.get('/session', requireAuth, (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  return response.status(200).json({ authenticated: true, role: request.user.role })
})

router.post('/logout', (_request, response) => {
  clearSessionCookie(response)
  response.setHeader('Cache-Control', 'no-store')
  return response.status(204).end()
})

export default router
