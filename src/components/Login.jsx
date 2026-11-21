import { useState } from 'react'

function Login({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const didLogin = await onLogin(username, password)
      if (!didLogin) {
        setError('Incorrect username or password. Please try again.')
      }
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-label="Orange Farm sign in">
        <div className="login-brand-panel">
          <div className="login-brand-mark" aria-hidden="true">
            🍊
          </div>
          <p className="login-eyebrow">ORANGE FARM SYSTEM</p>
          <h1>Fresh from the grove.</h1>
          <p className="login-brand-description">
            A better view of your farm, from the first harvest to the last orange.
          </p>
          <div className="login-orange-art" aria-hidden="true">
            <span>🍊</span>
            <span>🌿</span>
          </div>
          <p className="login-brand-footer">Growing together, every season.</p>
        </div>

        <div className="login-form-panel">
          <p className="login-eyebrow">WELCOME BACK</p>
          <h2>Sign in</h2>
          <p className="login-instruction">Enter your account details to continue.</p>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="login-username">Username</label>
            <input
              id="login-username"
              className="login-input"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                setError('')
              }}
              required
            />

            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="login-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setError('')
              }}
              required
            />

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button className="login-button" type="submit">
              {isSubmitting ? 'Signing in...' : 'Sign in to dashboard'}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="login-note">Your farm dashboard is just one step away.</p>
        </div>
      </section>
    </main>
  )
}

export default Login
