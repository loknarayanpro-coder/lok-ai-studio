import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Code2,
  FolderOpen,
  Github,
  Globe,
  Menu,
  Plus,
  Settings,
  Terminal,
  X
} from 'lucide-react'

const API_URL = 'https://lok-cloudai.loknarayanpro.workers.dev'
const REPO_URL = 'https://github.com/loknarayanpro-coder/lok-ai-studio'

const BLUEPRINTS = [
  {
    id: '01',
    title: 'Developer portfolio',
    description: 'Personal site with projects, bio, and contact section',
    prompt: 'Build a portfolio website for a software developer with selected projects, bio, and a contact section',
    icon: Code2
  },
  {
    id: '02',
    title: 'SaaS landing page',
    description: 'Product overview, feature breakdown, and pricing tiers',
    prompt: 'Build a SaaS landing page with a product overview, feature breakdown, and pricing tiers',
    icon: Globe
  },
  {
    id: '03',
    title: 'Task management app',
    description: 'Projects, task lists, due dates, and status filters',
    prompt: 'Build a task management web application with projects, task lists, due dates, and status filters',
    icon: FolderOpen
  }
]

const NAV_ITEMS = [
  { id: 'builder', label: 'AI Builder', icon: Code2, active: true },
  { id: 'projects', label: 'My projects', icon: FolderOpen, active: false },
  { id: 'logs', label: 'Build logs', icon: Terminal, active: false }
]

const STATUS_LABELS = {
  idle: 'Backend ready',
  sending: 'Sending request',
  online: 'Backend connected',
  error: 'Connection failed'
}

function BrandMark() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 3V12.5H12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
      />
      <rect x="7" y="4" width="5.5" height="5.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

export default function App() {
  const [prompt, setPrompt] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [backendState, setBackendState] = useState('idle')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const workspaceEndRef = useRef(null)
  const textareaRef = useRef(null)

  useEffect(() => {
    if (messages.length > 0 || loading) {
      workspaceEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, loading])

  useEffect(() => {
    if (!mobileNavOpen) return
    function handleKeyDown(e) {
      if (e.key === 'Escape') setMobileNavOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileNavOpen])

  function handleNewProject() {
    setMessages([])
    setPrompt('')
    setBackendState('idle')
    setMobileNavOpen(false)
    textareaRef.current?.focus()
  }

  function handleSelectBlueprint(nextPrompt) {
    setPrompt(nextPrompt)
    textareaRef.current?.focus()
  }

  async function sendMessage() {
    const question = prompt.trim()
    if (!question || loading) return

    setMessages(prev => [...prev, { role: 'user', content: question }])
    setPrompt('')
    setLoading(true)
    setBackendState('sending')

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question })
      })

      if (!response.ok) throw new Error('AI request failed')

      const data = await response.json()
      const answer =
        data.response ||
        data.result?.response ||
        data.result ||
        data.text ||
        JSON.stringify(data)

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: typeof answer === 'string' ? answer : JSON.stringify(answer, null, 2)
        }
      ])
      setBackendState('online')
    } catch {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: 'Unable to reach the LOK AI backend. Check your connection and try again.',
          isError: true
        }
      ])
      setBackendState('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      {mobileNavOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileNavOpen ? 'is-open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-header">
          <div className="brand">
            <span className="brand-mark">
              <BrandMark />
            </span>
            <span className="brand-name">
              <span className="brand-title">LOK AI</span>
              <span className="brand-subtitle">Studio</span>
            </span>
          </div>
          <button
            type="button"
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <button type="button" className="new-project" onClick={handleNewProject}>
          <Plus size={16} strokeWidth={1.5} />
          <span>New project</span>
        </button>

        <nav className="nav-group" aria-label="Workspace sections">
          <div className="nav-label">Workspace</div>
          {NAV_ITEMS.map(({ id, label, icon: Icon, active }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${active ? 'is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="nav-icon">
                <Icon size={16} strokeWidth={1.5} />
              </span>
              <span className="nav-text">{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className={`status is-${backendState}`} role="status" aria-live="polite">
            <span className="status-dot" aria-hidden="true" />
            <span className="status-label">{STATUS_LABELS[backendState]}</span>
          </div>

          <button
            type="button"
            className="nav-item"
            onClick={() => setMobileNavOpen(false)}
          >
            <span className="nav-icon">
              <Settings size={16} strokeWidth={1.5} />
            </span>
            <span className="nav-text">Settings</span>
          </button>

          <div className="profile">
            <span className="avatar" aria-hidden="true">L</span>
            <span className="profile-meta">
              <span className="profile-name">LOK Workspace</span>
              <span className="profile-plan">Free workspace</span>
            </span>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={16} strokeWidth={1.5} />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <span className="breadcrumb-sep" aria-hidden="true">/</span>
              <span className="breadcrumb-current">AI Builder</span>
            </div>
          </div>

          <div className="top-actions">
            <a
              className="icon-button"
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="View source on GitHub"
            >
              <Github size={16} strokeWidth={1.5} />
            </a>
          </div>
        </header>

        <section className="workspace" aria-label="Builder workspace">
          {messages.length === 0 ? (
            <div className="welcome">
              <h1>Turn a project brief into working code</h1>
              <p className="welcome-lead">
                Describe a website, landing page, or web app. LOK AI helps plan the structure and draft the code.
              </p>

              <div className="blueprints" role="group" aria-label="Starter blueprints">
                {BLUEPRINTS.map(({ id, title, description, prompt: nextPrompt, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className="blueprint-card"
                    onClick={() => handleSelectBlueprint(nextPrompt)}
                  >
                    <span className="blueprint-head">
                      <span className="blueprint-icon">
                        <Icon size={16} strokeWidth={1.5} />
                      </span>
                      <span className="blueprint-index">{id}</span>
                    </span>
                    <span className="blueprint-title">{title}</span>
                    <span className="blueprint-desc">{description}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="chat" role="log" aria-live="polite">
              {messages.map((message, index) => (
                <article
                  className={`message is-${message.role} ${message.isError ? 'is-error' : ''}`}
                  key={index}
                >
                  <span className="message-avatar" aria-hidden="true">
                    {message.role === 'user' ? 'L' : <BrandMark />}
                  </span>
                  <div className="message-body">
                    <div className="message-header">
                      <span className="message-role">
                        {message.role === 'user' ? 'You' : 'LOK AI'}
                      </span>
                      <span className="message-index">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <p className="message-text">{message.content}</p>
                  </div>
                </article>
              ))}

              {loading && (
                <div className="loading-row" role="status">
                  <span className="message-avatar is-assistant" aria-hidden="true">
                    <BrandMark />
                  </span>
                  <span className="loading-label">Generating response</span>
                </div>
              )}
              <div ref={workspaceEndRef} />
            </div>
          )}
        </section>

        <div className="composer-area">
          <div className="composer">
            <label htmlFor="prompt-input" className="sr-only">
              Project prompt
            </label>
            <textarea
              id="prompt-input"
              ref={textareaRef}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
              placeholder="Describe the site or app to build"
              rows={2}
            />

            <div className="composer-footer">
              <div className="composer-hints" aria-hidden="true">
                <span className="hint-item">
                  <kbd className="kbd">Enter</kbd>
                  <span>to send</span>
                </span>
                <span className="hint-item">
                  <kbd className="kbd">Shift + Enter</kbd>
                  <span>new line</span>
                </span>
              </div>

              <button
                type="button"
                className="send-button"
                onClick={sendMessage}
                disabled={!prompt.trim() || loading}
              >
                <span>Send</span>
                <ArrowUp size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <p className="disclaimer">Review generated code before deployment</p>
        </div>
      </main>
    </div>
  )
}
