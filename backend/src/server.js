import { createServer } from 'node:http'
import process from 'node:process'
import express from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import { requireAuth } from './auth.js'
import authRoutes from './routes/authRoutes.js'
import orangeRoutes from './routes/orangeRoutes.js'
import pool from './config/database.js'
import orangeEvents from './events/orangeEvents.js'

const app = express()
const server = createServer(app)
const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 1024 })
const port = Number(process.env.PORT || 3000)
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://bell-orange-farm-frontend.vercel.app',
  ...(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
])

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url || '/', 'http://localhost').pathname
  const origin = request.headers.origin
  if (pathname !== '/api/oranges/events' || !origin || !allowedOrigins.has(origin)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    return
  }

  webSocketServer.handleUpgrade(request, socket, head, (client) => {
    webSocketServer.emit('connection', client, request)
  })
})

webSocketServer.on('connection', (client) => {
  client.isAlive = true
  client.on('pong', () => {
    client.isAlive = true
  })
  client.on('error', (error) => {
    console.error('[Orange Farm Realtime] WebSocket client error.', error)
  })
})

const heartbeatInterval = setInterval(() => {
  for (const client of webSocketServer.clients) {
    if (client.readyState !== WebSocket.OPEN) {
      continue
    }

    if (client.isAlive === false) {
      client.terminate()
      continue
    }

    client.isAlive = false
    client.ping()
  }
}, 30000)
heartbeatInterval.unref()

server.on('close', () => {
  clearInterval(heartbeatInterval)
})

orangeEvents.on('changed', () => {
  const message = JSON.stringify({ type: 'oranges:changed' })
  for (const client of webSocketServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message, (error) => {
        if (error) {
          console.error('[Orange Farm Realtime] Failed to broadcast an update.', error)
          client.terminate()
        }
      })
    }
  }
})

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port number.')
}

app.use((req, res, next) => {
  const origin = req.get('Origin')
  if (!origin) {
    return next()
  }

  const originHost = URL.canParse(origin) ? new URL(origin).host : ''
  const isSameOrigin = originHost === req.get('host')
  if (!isSameOrigin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'ไม่อนุญาตให้เรียกใช้งานจากแหล่งที่มานี้' })
  }

  if (!isSameOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    return res.sendStatus(204)
  }

  return next()
})

app.use(express.json({ limit: '10kb' }))
app.get('/api/health', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1')
    return res.status(200).json({ status: 'ok' })
  } catch (error) {
    return next(error)
  }
})
app.use('/api/auth', authRoutes)
app.use('/api/oranges', requireAuth, orangeRoutes)

app.use((req, res) => {
  res.status(404).json({ error: 'ไม่พบเส้นทางที่เรียกใช้งาน' })
})

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error)
  }

  console.error(error)

  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'มีชื่อส้มนี้อยู่แล้ว' })
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง' })
  }

  return res.status(500).json({ error: 'ระบบขัดข้องภายในเซิร์ฟเวอร์' })
})

async function startServer() {
  try {
    const connection = await pool.getConnection()
    connection.release()

    server.listen(port, () => {
      console.log(`Orange Farm API listening on port ${port}.`)
    })
  } catch (error) {
    console.error('Unable to connect to the configured MySQL database.', error)
    await pool.end()
    process.exitCode = 1
  }
}

startServer()
