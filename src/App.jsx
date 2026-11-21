import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Admin from './pages/Admin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Header from './components/Header.jsx'
import Login from './components/Login.jsx'
import Sidebar from './components/Sidebar.jsx'
import './App.css'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
const orangesApiUrl = '/api/oranges'
const orangesWebSocketUrl = apiBaseUrl
  ? `${apiBaseUrl.replace(/^http/, 'ws')}/api/oranges/events`
  : import.meta.env.DEV || import.meta.env.VITE_WEBSOCKET_SAME_ORIGIN === 'true'
    ? `${window.location.origin.replace(/^http/, 'ws')}/api/oranges/events`
    : null

async function requestOranges(path = '', options = {}) {
  if (!orangesApiUrl) {
    throw new Error('VITE_API_BASE_URL is not configured.')
  }

  const requestUrl = `${orangesApiUrl}${path}`
  console.info(`[Orange Farm API] ${options.method || 'GET'} ${requestUrl}`)

  let response
  try {
    response = await fetch(requestUrl, options)
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : ''
    throw new Error(`Unable to reach ${requestUrl}.${detail}`, { cause: error })
  }

  let responseData = null
  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.toLowerCase().includes('application/json')
  if (response.status !== 204 && isJson) {
    try {
      responseData = await response.json()
    } catch {
      throw new Error(
        `The API returned invalid JSON for ${requestUrl} (HTTP ${response.status}, ${contentType}).`,
      )
    }
  }

  if (!response.ok) {
    throw new Error(
      responseData?.error ||
        `The API returned HTTP ${response.status} (${contentType || 'unknown content type'}).`,
    )
  }

  if (response.status !== 204 && !isJson) {
    throw new Error(
      `The API returned ${contentType || 'an unknown content type'} instead of JSON (HTTP ${response.status}).`,
    )
  }

  return responseData
}

function App() {
  const [authStatus, setAuthStatus] = useState('checking')
  const [oranges, setOranges] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const { pathname } = useLocation()
  const pageTitle = pathname === '/admin' ? 'Manage oranges' : 'Dashboard'

  useEffect(() => {
    let isCurrent = true

    fetch('/api/auth/session')
      .then((response) => {
        if (response.status === 401) {
          if (isCurrent) {
            setAuthStatus('unauthenticated')
          }
          return
        }

        if (!response.ok) {
          throw new Error(`The authentication API returned HTTP ${response.status}.`)
        }

        if (isCurrent) {
          setAuthStatus('authenticated')
        }
      })
      .catch((error) => {
        console.error('[Orange Farm Auth] Failed to verify the session.', error)
        if (isCurrent) {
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
          throw new Error('The server returned an invalid orange list.')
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
            setLoadError(error instanceof Error ? error.message : 'Unable to load orange records.')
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
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })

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
        responseData?.error || `The authentication API returned HTTP ${response.status}.`,
      )
    }

    setIsLoading(true)
    setAuthStatus('authenticated')
    return true
  }

  async function handleLogout() {
    const response = await fetch('/api/auth/logout', { method: 'POST' })
    if (!response.ok) {
      throw new Error(`Unable to sign out (HTTP ${response.status}).`)
    }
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
          Checking your session...
        </p>
      </main>
    )
  }

  if (authStatus !== 'authenticated') {
    return <Login onLogin={handleLogin} />
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-column">
        <Header title={pageTitle} onLogout={handleLogout} />
        <main className="page-content">
          {isLoading ? (
            <p className="empty-state" role="status">
              Loading orange records...
            </p>
          ) : loadError ? (
            <p className="storage-message" role="alert">
              Could not load orange records: {loadError} Check the API configuration and reload this page.
            </p>
          ) : (
            <Routes>
              <Route path="/" element={<Dashboard oranges={oranges} />} />
              <Route
                path="/admin"
                element={
                  <Admin
                    oranges={oranges}
                    onAdd={addOrange}
                    onEdit={editOrange}
                    onDelete={deleteOrange}
                  />
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </main>
      </div>
    </div>
  )
}

export default App
