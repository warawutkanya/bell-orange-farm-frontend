import { Router } from 'express'
import {
  authenticateCredentials,
  clearSessionCookie,
  createSession,
  destroySession,
  requireAuth,
  setSessionCookie,
} from '../auth.js'
import pool from '../config/database.js'

const router = Router()

router.post('/login', async (request, response, next) => {
  try {
    const user = await authenticateCredentials(pool, request.body)
    if (!user) {
      return response.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' })
    }

    const token = await createSession(pool, user)
    setSessionCookie(response, token)
    response.setHeader('Cache-Control', 'no-store')
    return response.status(200).json({
      authenticated: true,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    })
  } catch (error) {
    return next(error)
  }
})

router.get('/session', requireAuth(pool), (request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  return response.status(200).json({
    authenticated: true,
    username: request.user.username,
    displayName: request.user.displayName,
    role: request.user.role,
  })
})

router.post('/logout', async (request, response, next) => {
  try {
    await destroySession(pool, request)
    clearSessionCookie(response)
    response.setHeader('Cache-Control', 'no-store')
    return response.status(204).end()
  } catch (error) {
    return next(error)
  }
})

export default router
