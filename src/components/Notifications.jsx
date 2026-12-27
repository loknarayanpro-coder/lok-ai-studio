import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useStudio } from '../context/StudioContext.jsx'

const TONE_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info
}

export default function Notifications() {
  const { notifications, dismissNotification } = useStudio()

  if (notifications.length === 0) return null

  return (
    <div className="toast-stack" role="region" aria-label="Notifications" aria-live="polite">
      {notifications.map(item => {
        const Icon = TONE_ICONS[item.tone] || Info
        return (
          <div key={item.id} className={`toast is-${item.tone}`}>
            <span className="toast-icon" aria-hidden="true">
              <Icon size={16} strokeWidth={1.5} />
            </span>
            <div className="toast-content">
              {item.title && <div className="toast-title">{item.title}</div>}
              <div className="toast-message">{item.message}</div>
            </div>
            <button
              type="button"
              className="icon-button toast-close"
              aria-label="Dismiss notification"
              onClick={() => dismissNotification(item.id)}
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
