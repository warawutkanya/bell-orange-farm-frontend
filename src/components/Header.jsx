import { useState } from 'react'

function Header({ title, onLogout }) {
  const [error, setError] = useState('')

  async function handleLogout() {
    setError('')
    try {
      await onLogout()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Unable to sign out.')
    }
  }

  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">ORANGE FARM SYSTEM</p>
        <h1>{title}</h1>
      </div>
      <div className="header-actions">
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="logout-button" type="button" onClick={handleLogout}>
          Sign out
        </button>
      </div>
    </header>
  )
}

export default Header
