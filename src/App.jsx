import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Admin from './pages/Admin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Header from './components/Header.jsx'
import Login from './components/Login.jsx'
import RoleGuard from './components/RoleGuard.jsx'
import Sidebar from './components/Sidebar.jsx'
import PackingBoardView from './features/monitor/PackingBoardView.jsx'
import TvMonitorView from './features/monitor/TvMonitorView.jsx'
import PlaceholderPage from './pages/PlaceholderPage.jsx'
import {
  appPages,
  homePathByRole,
  isValidRole,
} from './navigation/pages.js'
import './App.css'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
const orangesApiUrl = '/api/oranges'
const orangesWebSocketUrl = apiBaseUrl
  ? `${apiBaseUrl.replace(/^http/, 'ws')}/api/oranges/events`
  : import.meta.env.DEV || import.meta.env.VITE_WEBSOCKET_SAME_ORIGIN === 'true'
    ? `${window.location.origin.replace(/^http/, 'ws')}/api/oranges/events`
    : null

const implementedViews = {
  TvMonitorView,
  PackingBoardView,
}

async function requestOranges(path = '', options = {}) {
  const requestUrl = `${orangesApiUrl}${path}`
  console.info(`[Orange Farm API] ${options.method || 'GET'} ${requestUrl}`)

  let response
  try {
    response = await fetch(requestUrl, options)
  } catch (error) {
    throw new Error(`เชื่อมต่อ API ที่ ${requestUrl} ไม่ได้ กรุณาลองใหม่`, { cause: error })
  }

  let responseData = null
  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.toLowerCase().includes('application/json')
  if (response.status !== 204 && isJson) {
    try {
      responseData = await response.json()
    } catch {
      throw new Error(`API ส่งข้อมูลไม่ถูกต้อง (${response.status}, ${contentType})`)
    }
  }

  if (!response.ok) {
    throw new Error(
      responseData?.error ||
        `API ตอบกลับสถานะ HTTP ${response.status} (${contentType || 'ไม่ทราบชนิดข้อมูล'})`,
    )
  }

  if (response.status !== 204 && !isJson) {
    throw new Error(
      `API ไม่ได้ส่งข้อมูล JSON กลับมา (${contentType || 'ไม่ทราบชนิดข้อมูล'}, HTTP ${response.status})`,
    )
  }

  return responseData
}

function App() {
  const [authStatus, setAuthStatus] = useState('checking')
  const [userRole, setUserRole] = useState(null)
  const [oranges, setOranges] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const { pathname } = useLocation()
  const pageTitle =
    pathname === '/admin'
      ? 'จัดการส้ม'
      : appPages.find((page) => page.path === pathname)?.title || 'ภาพรวม'

  useEffect(() => {
    let isCurrent = true

    fetch('/api/auth/session')
      .then(async (response) => {
        if (response.status === 401) {
          if (isCurrent) {
            setUserRole(null)
            setAuthStatus('unauthenticated')
          }
          return
        }

        if (!response.ok) {
          throw new Error(`ระบบตรวจสอบการเข้าสู่ระบบตอบกลับสถานะ HTTP ${response.status}`)
        }

        const session = await response.json()
        if (!isValidRole(session.role)) {
          throw new Error('บัญชีนี้ไม่มีสิทธิ์การใช้งานที่ถูกต้อง')
        }

        if (isCurrent) {
          setUserRole(session.role)
          setAuthStatus('authenticated')
        }
      })
      .catch((error) => {
        console.error('[Orange Farm Auth] Failed to verify the session.', error)
        if (isCurrent) {
          setUserRole(null)
          setAuthStatus('unauthenticated')
        }
      })

    return () => {
      isCurrent = false
    }
  }, [])

  useEffect(() => {
    if (authStatus !== 'authenticated') {
      return
    }

    let isCurrent = true
    let hasLoaded = false
    let latestLoad = 0
    let reconnectDelay = 1000
    let reconnectTimer
    let socket

    async function loadOranges() {
      const requestId = ++latestLoad
      try {
        const records = await requestOranges()
        if (!Array.isArray(records)) {
          throw new Error('เซิร์ฟเวอร์ส่งรายการส้มไม่ถูกต้อง')
        }
        if (isCurrent && requestId === latestLoad) {
          hasLoaded = true
          setOranges(records)
          setLoadError('')
        }
      } catch (error) {
        if (isCurrent && requestId === latestLoad) {
          if (hasLoaded) {
            console.error('[Orange Farm API] Failed to refresh orange records.', error)
          } else {
            setLoadError(error instanceof Error ? error.message : 'โหลดข้อมูลส้มไม่สำเร็จ')
          }
        }
      } finally {
        if (isCurrent && requestId === latestLoad) {
          setIsLoading(false)
        }
      }
    }

    function connectWebSocket() {
      if (!isCurrent || !orangesWebSocketUrl) {
        return
      }

      console.info(`[Orange Farm Realtime] Connecting ${orangesWebSocketUrl}`)
      const currentSocket = new WebSocket(orangesWebSocketUrl)
      socket = currentSocket

      currentSocket.addEventListener('open', () => {
        reconnectDelay = 1000
        console.info('[Orange Farm Realtime] Connected.')
        loadOranges()
      })

      currentSocket.addEventListener('message', (event) => {
        let message
        try {
          message = JSON.parse(event.data)
        } catch (error) {
          console.error('[Orange Farm Realtime] Received an invalid event.', error)
          return
        }

        if (message?.type === 'oranges:changed') {
          loadOranges()
        }
      })

      currentSocket.addEventListener('close', () => {
        if (!isCurrent) {
          return
        }

        console.warn(`[Orange Farm Realtime] Disconnected; retrying in ${reconnectDelay}ms.`)
        reconnectTimer = window.setTimeout(connectWebSocket, reconnectDelay)
        reconnectDelay = Math.min(reconnectDelay * 2, 30000)
      })

      currentSocket.addEventListener('error', () => {
        console.error(`[Orange Farm Realtime] Connection failed: ${orangesWebSocketUrl}`)
        currentSocket.close()
      })
    }

    loadOranges()
    connectWebSocket()
    return () => {
      isCurrent = false
      window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [authStatus])

  async function handleLogin(username, password) {
    let response
    try {
      response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
    } catch (error) {
      throw new Error('เชื่อมต่อระบบเข้าสู่ระบบไม่ได้ กรุณาลองใหม่', { cause: error })
    }

    if (response.status === 401) {
      return false
    }

    if (!response.ok) {
      const contentType = response.headers.get('content-type') || ''
      let responseData = null
      if (contentType.toLowerCase().includes('application/json')) {
        responseData = await response.json()
      }
      throw new Error(
        responseData?.error || `ระบบเข้าสู่ระบบตอบกลับสถานะ HTTP ${response.status}`,
      )
    }

    const session = await response.json()
    if (!isValidRole(session.role)) {
      throw new Error('บัญชีนี้ไม่มีสิทธิ์การใช้งานที่ถูกต้อง')
    }

    setIsLoading(true)
    setUserRole(session.role)
    setAuthStatus('authenticated')
    return true
  }

  async function handleLogout() {
    let response
    try {
      response = await fetch('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      throw new Error('เชื่อมต่อระบบเพื่อออกจากระบบไม่ได้ กรุณาลองใหม่', { cause: error })
    }
    if (!response.ok) {
      throw new Error(`ออกจากระบบไม่สำเร็จ (HTTP ${response.status})`)
    }
    setOranges([])
    setIsLoading(true)
    setLoadError('')
    setUserRole(null)
    setAuthStatus('unauthenticated')
  }

  async function addOrange(name) {
    const orange = await requestOranges('', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    setOranges((currentOranges) => [...currentOranges, orange])
  }

  async function editOrange(id, name) {
    const orange = await requestOranges(`/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    setOranges((currentOranges) =>
      currentOranges.map((currentOrange) => (currentOrange.id === id ? orange : currentOrange)),
    )
  }

  async function deleteOrange(id) {
    await requestOranges(`/${id}`, { method: 'DELETE' })
    setOranges((currentOranges) => currentOranges.filter((orange) => orange.id !== id))
  }

  if (authStatus === 'checking') {
    return (
      <main className="login-page">
        <p className="empty-state" role="status">
          กำลังตรวจสอบการเข้าสู่ระบบ...
        </p>
      </main>
    )
  }

  if (authStatus !== 'authenticated') {
    return <Login onLogin={handleLogin} />
  }

  return (
    <div className="app-shell">
      <Sidebar role={userRole} />
      <div className="main-column">
        <Header title={pageTitle} onLogout={handleLogout} />
        <main className="page-content">
          <Routes>
            <Route
              path="/"
              element={
                userRole === 'admin' ? (
                  isLoading ? (
                    <p className="empty-state" role="status">กำลังโหลดข้อมูลส้ม...</p>
                  ) : loadError ? (
                    <p className="storage-message" role="alert">
                      โหลดข้อมูลส้มไม่สำเร็จ: {loadError} กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่
                    </p>
                  ) : (
                    <Dashboard oranges={oranges} />
                  )
                ) : (
                  <Navigate to={homePathByRole[userRole]} replace />
                )
              }
            />
            <Route
              path="/admin"
              element={
                userRole === 'admin' ? (
                  isLoading ? (
                    <p className="empty-state" role="status">กำลังโหลดข้อมูลส้ม...</p>
                  ) : loadError ? (
                    <p className="storage-message" role="alert">
                      โหลดข้อมูลส้มไม่สำเร็จ: {loadError} กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่
                    </p>
                  ) : (
                    <Admin
                      oranges={oranges}
                      onAdd={addOrange}
                      onEdit={editOrange}
                      onDelete={deleteOrange}
                    />
                  )
                ) : (
                  <Navigate to={homePathByRole[userRole]} replace />
                )
              }
            />
            {appPages.map((page) => {
              const View = implementedViews[page.view]
              const pageElement = View ? <View /> : <PlaceholderPage page={page} />

              return (
                <Route
                  key={page.path}
                  path={page.path}
                  element={
                    <RoleGuard role={userRole} page={page}>
                      {pageElement}
                    </RoleGuard>
                  }
                />
              )
            })}
            <Route
              path="*"
              element={<Navigate to={homePathByRole[userRole]} replace />}
            />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default App
