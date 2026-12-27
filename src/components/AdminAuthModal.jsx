import { useEffect, useRef, useState } from 'react'
import { Lock, ShieldAlert, X } from 'lucide-react'
import { useStudio } from '../context/StudioContext.jsx'

export default function AdminAuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    loginAdmin,
    adminKeyConfigured,
    authMode
  } = useStudio()

  const [passphrase, setPassphrase] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (!authModalOpen) {
      setPassphrase('')
      setError('')
      return
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 60)
    const onKey = (e) => {
      if (e.key === 'Escape') setAuthModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [authModalOpen, setAuthModalOpen])

  if (!authModalOpen) return null

  async function handleSubmit(e) {
    e.preventDefault()
    if (!passphrase.trim() || submitting) return
    setSubmitting(true)
    setError('')
    try {
      await loginAdmin(passphrase.trim())
    } catch (err) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={() => setAuthModalOpen(false)}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="modal-icon" aria-hidden="true">
              <Lock size={16} strokeWidth={1.5} />
            </span>
            <h2 id="auth-modal-title" className="modal-title">Unlock admin session</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close modal"
            onClick={() => setAuthModalOpen(false)}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {!adminKeyConfigured ? (
          <div className="alert is-warning">
            <ShieldAlert size={16} strokeWidth={1.5} />
            <div>
              <strong>Server environment variable required</strong>
              <p>
                Add <code>LOK_ADMIN_KEY</code> (and optionally <code>LOK_STUDIO_PASSWORD</code>) in Vercel Project Settings → Environment Variables, then redeploy. Never place admin keys in frontend code.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="modal-form">
            <p className="modal-desc">
              {authMode === 'studio_password'
                ? 'Enter your Studio password to start a signed 12-hour HttpOnly session cookie.'
                : 'Enter your admin key to verify server-side and create a signed 12-hour HttpOnly session cookie. Nothing is stored in browser storage.'}
            </p>

            <div className="field">
              <label htmlFor="admin-passphrase" className="field-label">
                {authMode === 'studio_password' ? 'Studio password' : 'Admin key'}
              </label>
              <input
                ref={inputRef}
                id="admin-passphrase"
                type="password"
                className="input"
                autoComplete="current-password"
                value={passphrase}
                onChange={e => setPassphrase(e.target.value)}
                placeholder="Enter passphrase"
              />
            </div>

            {error && (
              <div className="alert is-danger">
                <ShieldAlert size={16} strokeWidth={1.5} />
                <span>{error}</span>
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setAuthModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={!passphrase.trim() || submitting}
              >
                {submitting ? 'Verifying' : 'Unlock session'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
