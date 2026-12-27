import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react'
import BrandMark from '../components/BrandMark.jsx'
import { useStudio } from '../context/StudioContext.jsx'

export default function LoginPage() {
  const {
    loginAdmin,
    sessionInfo,
    authNotice,
    authCheckError,
    recheckSession
  } = useStudio()

  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const studioPasswordConfigured = sessionInfo?.studio_password_configured !== false
  const adminKeyConfigured = sessionInfo?.admin_key_configured !== false
  const missingConfig =
    sessionInfo !== null && (!studioPasswordConfigured || !adminKeyConfigured)

  useEffect(() => {
    if (!missingConfig) {
      inputRef.current?.focus()
    }
  }, [missingConfig])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!password.trim() || submitting || missingConfig) return
    setSubmitting(true)
    setError('')
    try {
      await loginAdmin(password.trim())
      setPassword('')
    } catch (err) {
      setError(err.message || 'Unable to sign in.')
      setPassword('')
      inputRef.current?.focus()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span className="brand-name">
            <span className="brand-title">LOK AI</span>
            <span className="brand-subtitle">Studio</span>
          </span>
        </div>

        <div className="auth-copy">
          <h1 className="auth-title">Sign in to Studio</h1>
          <p className="auth-desc">
            Enter the Studio password to access the AI development workspace. Sessions use a signed HttpOnly cookie.
          </p>
        </div>

        {authNotice && !error && (
          <div className="alert is-warning">
            <Lock size={16} strokeWidth={1.5} />
            <span>{authNotice}</span>
          </div>
        )}

        {authCheckError && (
          <div className="alert is-danger">
            <ShieldAlert size={16} strokeWidth={1.5} />
            <div className="alert-body">
              <strong>Unable to verify session</strong>
              <p>{authCheckError}</p>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => recheckSession()}>
              Retry
            </button>
          </div>
        )}

        {missingConfig ? (
          <div className="alert is-danger">
            <ShieldAlert size={16} strokeWidth={1.5} />
            <div className="alert-body">
              <strong>Server authentication is not configured</strong>
              <p>
                {!studioPasswordConfigured && !adminKeyConfigured
                  ? 'Set LOK_STUDIO_PASSWORD and LOK_ADMIN_KEY in Vercel Production environment variables, then redeploy.'
                  : !studioPasswordConfigured
                    ? 'LOK_STUDIO_PASSWORD is missing in Vercel Production environment variables. Set it and redeploy.'
                    : 'LOK_ADMIN_KEY is missing in Vercel Production environment variables. Set it and redeploy.'}
              </p>
            </div>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <input
              type="text"
              name="username"
              autoComplete="username"
              value="lok-studio-admin"
              readOnly
              hidden
            />
            <div className="field">
              <label htmlFor="studio-password" className="field-label">
                Studio password
              </label>
              <div className="password-field">
                <input
                  ref={inputRef}
                  id="studio-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="icon-button password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(prev => !prev)}
                >
                  {showPassword
                    ? <EyeOff size={16} strokeWidth={1.5} />
                    : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="alert is-danger" role="alert">
                <ShieldAlert size={16} strokeWidth={1.5} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn-primary auth-submit"
              disabled={!password.trim() || submitting}
            >
              <Lock size={16} strokeWidth={1.5} />
              <span>{submitting ? 'Signing in' : 'Sign in'}</span>
            </button>
          </form>
        )}

        <p className="auth-footnote">
          Protected by server-side verification. Credentials are never stored in browser storage.
        </p>
      </div>
    </div>
  )
}
