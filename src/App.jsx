import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Admin from './pages/Admin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Header from './components/Header.jsx'
import Sidebar from './components/Sidebar.jsx'
import './App.css'

const orangesApiUrl = (import.meta.env.VITE_API_URL || '/api/oranges').replace(/\/+$/, '')

async function requestOranges(path = '', options = {}) {
  const response = await fetch(`${orangesApiUrl}${path}`, options)
  const responseData = response.status === 204 ? null : await response.json()

  if (!response.ok) {
    throw new Error(responseData?.error || `Request failed with status ${response.status}.`)
  }

  return responseData
}

function App() {
  const [oranges, setOranges] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const { pathname } = useLocation()
  const pageTitle = pathname === '/admin' ? 'Manage oranges' : 'Dashboard'

  useEffect(() => {
    let isCurrent = true

    async function loadOranges() {
      try {
        const records = await requestOranges()
        if (!Array.isArray(records)) {
          throw new Error('The server returned an invalid orange list.')
        }
        if (isCurrent) {
          setOranges(records)
        }
      } catch (error) {
        if (isCurrent) {
          setLoadError(error instanceof Error ? error.message : 'Unable to load orange records.')
        }
      } finally {
        if (isCurrent) {
          setIsLoading(false)
        }
      }
    }

    loadOranges()
    return () => {
      isCurrent = false
    }
  }, [])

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

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-column">
        <Header title={pageTitle} />
        <main className="page-content">
          {isLoading ? (
            <p className="empty-state" role="status">
              Loading orange records...
            </p>
          ) : loadError ? (
            <p className="storage-message" role="alert">
              Could not load orange records: {loadError} Start the backend and reload this page.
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
