import { useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Admin from './pages/Admin.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Header from './components/Header.jsx'
import Sidebar from './components/Sidebar.jsx'
import './App.css'

const STORAGE_KEY = 'orangeRecords'

function loadOrangeRecords() {
  try {
    const savedRecords = window.localStorage.getItem(STORAGE_KEY)

    if (savedRecords === null) {
      return { records: [], error: '' }
    }

    const records = JSON.parse(savedRecords)
    const hasValidRecords =
      Array.isArray(records) &&
      records.every(
        (record) =>
          record &&
          typeof record.id === 'string' &&
          typeof record.name === 'string',
      )

    if (!hasValidRecords) {
      throw new Error('Stored orange records must contain string ids and names.')
    }

    return { records, error: '' }
  } catch (error) {
    console.error('Unable to load orange records from localStorage.', error)
    return {
      records: [],
      error: 'Saved records could not be loaded. Add a record to replace the invalid saved data.',
    }
  }
}

function App() {
  const [storedState, setStoredState] = useState(loadOrangeRecords)
  const { records, error } = storedState
  const { pathname } = useLocation()
  const pageTitle = pathname === '/admin' ? 'Manage oranges' : 'Dashboard'

  function saveRecords(nextRecords) {
    setStoredState({ records: nextRecords, error: '' })

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecords))
    } catch (storageError) {
      console.error('Unable to save orange records to localStorage.', storageError)
      setStoredState({
        records: nextRecords,
        error: 'Changes are visible now but could not be saved in this browser.',
      })
    }
  }

  function addOrange(name) {
    saveRecords([...records, { id: window.crypto.randomUUID(), name }])
  }

  function editOrange(id, name) {
    saveRecords(records.map((record) => (record.id === id ? { ...record, name } : record)))
  }

  function deleteOrange(id) {
    saveRecords(records.filter((record) => record.id !== id))
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-column">
        <Header title={pageTitle} />
        <main className="page-content">
          {error && (
            <p className="storage-message" role="alert">
              {error}
            </p>
          )}
          <Routes>
            <Route path="/" element={<Dashboard oranges={records} />} />
            <Route
              path="/admin"
              element={
                <Admin
                  oranges={records}
                  onAdd={addOrange}
                  onEdit={editOrange}
                  onDelete={deleteOrange}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default App
