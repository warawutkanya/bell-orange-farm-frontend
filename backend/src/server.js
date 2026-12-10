import { createServer } from 'node:http'
import process from 'node:process'
import express from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import { getAuthenticatedUser, requireAuth } from './auth.js'
import authRoutes from './routes/authRoutes.js'
import ordersRoutes from './routes/ordersRoutes.js'
import inventoryRoutes from './routes/inventoryRoutes.js'
import customersRoutes from './routes/customersRoutes.js'
import usersRoutes from './routes/usersRoutes.js'
import stateModuleRoutes from './routes/stateModuleRoutes.js'
import stateRoutes from './routes/stateRoutes.js'
import customerStateRoutes from './routes/customerStateRoutes.js'
import financeDocumentsRoutes from './routes/financeDocumentsRoutes.js'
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

server.on('upgrade', async (request, socket, head) => {
  try {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname
    const origin = request.headers.origin
    const originHost = origin && URL.canParse(origin) ? new URL(origin).host : ''
    const isSameOrigin = originHost === request.headers.host
    const user = await getAuthenticatedUser(pool, request)
    if (
      pathname !== '/api/events' ||
      !origin ||
      (!isSameOrigin && !allowedOrigins.has(origin)) ||
      !user
    ) {
      const status = user ? '403 Forbidden' : '401 Unauthorized'
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
      return
    }

    webSocketServer.handleUpgrade(request, socket, head, (client) => {
      webSocketServer.emit('connection', client, request)
    })
  } catch (error) {
    console.error('[Orange Farm Realtime] Failed to authenticate WebSocket connection.', error)
    socket.end('HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n')
  }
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

function broadcastWebSocketMessage(message) {
  const serializedMessage = JSON.stringify(message)
  for (const client of webSocketServer.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serializedMessage, (error) => {
        if (error) {
          console.error('[Orange Farm Realtime] Failed to broadcast an update.', error)
          client.terminate()
        }
      })
    }
  }
}

orangeEvents.on('order-event', (event) => {
  broadcastWebSocketMessage(event)
})
orangeEvents.on('inventory:updated', () => {
  broadcastWebSocketMessage({ type: 'INVENTORY_UPDATED' })
})
orangeEvents.on('state-updated', (event) => {
  broadcastWebSocketMessage(event)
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    return res.sendStatus(204)
  }

  return next()
})

app.use(express.json({ limit: '5mb' }))
app.get('/api/health', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1')
    res.set('X-Backend-Commit', process.env.RENDER_GIT_COMMIT || 'unknown')
    return res.status(200).json({ status: 'ok', realtime: true })
  } catch (error) {
    return next(error)
  }
})
app.use('/api/auth', authRoutes)
app.use('/api/orders', requireAuth(pool), ordersRoutes)
app.use('/api/inventory', requireAuth(pool), inventoryRoutes)
app.use('/api/customers', requireAuth(pool), customersRoutes)
app.use('/api/users', requireAuth(pool), usersRoutes)
app.use('/api/state', requireAuth(pool), stateRoutes)
app.use('/api/customer-state', requireAuth(pool), customerStateRoutes)
app.use('/api/finance-documents', requireAuth(pool), financeDocumentsRoutes)
app.use('/api', requireAuth(pool), stateModuleRoutes)

app.use((req, res) => {
  res.status(404).json({ error: 'ไม่พบเส้นทางที่เรียกใช้งาน' })
})

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error)
  }

  console.error(error)

  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'ข้อมูลซ้ำกับรายการที่มีอยู่แล้ว' })
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง' })
  }

  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: error.message })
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
