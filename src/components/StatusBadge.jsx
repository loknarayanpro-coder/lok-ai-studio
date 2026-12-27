export default function StatusBadge({ label, tone = 'muted', mono = false }) {
  return (
    <span className={`badge is-${tone} ${mono ? 'is-mono' : ''}`}>
      <span className="badge-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
