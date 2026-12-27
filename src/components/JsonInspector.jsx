import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'

export default function JsonInspector({ data, title = 'Raw API response', defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [copied, setCopied] = useState(false)

  if (data === null || data === undefined) return null

  const jsonText = typeof data === 'string' ? data : JSON.stringify(data, null, 2)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(jsonText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="json-inspector">
      <div className="json-inspector-head">
        <button
          type="button"
          className="json-toggle"
          onClick={() => setOpen(prev => !prev)}
          aria-expanded={open}
        >
          {open ? <ChevronDown size={16} strokeWidth={1.5} /> : <ChevronRight size={16} strokeWidth={1.5} />}
          <span>{title}</span>
        </button>

        {open && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={handleCopy}
          >
            {copied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
            <span>{copied ? 'Copied' : 'Copy JSON'}</span>
          </button>
        )}
      </div>

      {open && (
        <pre className="json-pre">
          <code>{jsonText}</code>
        </pre>
      )}
    </div>
  )
}
