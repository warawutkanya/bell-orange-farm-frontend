import { useState } from 'react'

function Header({ title, onLogout }) {
  const [error, setError] = useState('')

  async function handleLogout() {
    setError('')
    try {
      await onLogout()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'ออกจากระบบไม่สำเร็จ')
    }
  }

  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">ระบบจัดการสวนส้ม</p>
        <h1>{title}</h1>
      </div>
      <div className="header-actions">
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="logout-button" type="button" onClick={handleLogout}>
          ออกจากระบบ
        </button>
      </div>
    </header>
  )
}

export default Header
