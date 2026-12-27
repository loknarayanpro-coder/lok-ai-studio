import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Check,
  Code2,
  Copy,
  FolderOpen,
  Globe,
  Trash2
} from 'lucide-react'
import { api } from '../services/api.js'
import { useStudio } from '../context/StudioContext.jsx'
import BrandMark from '../components/BrandMark.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { formatTime } from '../utils/format.js'
import { readStorage, removeStorage, STORAGE_KEYS, writeStorage } from '../utils/storage.js'

const BLUEPRINTS = [
  {
    id: '01',
    title: 'Developer portfolio',
    description: 'Plan sections, layout structure, and project showcase copy',
    prompt: 'Plan a portfolio website architecture for a software developer with selected projects, bio, and a contact section',
    icon: Code2
  },
  {
    id: '02',
    title: 'SaaS landing page',
    description: 'Outline hero messaging, features, and pricing tiers',
    prompt: 'Outline a SaaS landing page with product overview, feature breakdown, and clear pricing tiers',
    icon: Globe
  },
  {
    id: '03',
    title: 'Task management app',
    description: 'Design data model, components, and state workflow',
    prompt: 'Design the component structure and state model for a task management web application with projects and filters',
    icon: FolderOpen
  }
]

export default function WorkspacePage() {
  const { modelName, workerReachable, healthLoading, notify } = useStudio()
  const [prompt, setPrompt] = useState('')
  const [messages, setMessages] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.chatHistory, [])
    return Array.isArray(saved) ? saved : []
  })
  const [loading, setLoading] = useState(false)
  const [activeModel, setActiveModel] = useState(modelName)
  const [copiedIndex, setCopiedIndex] = useState(null)

  const endRef = useRef(null)
  const textareaRef = useRef(null)

  useEffect(() => {
    writeStorage(STORAGE_KEYS.chatHistory, messages.slice(-60))
  }, [messages])

  useEffect(() => {
    if (modelName) setActiveModel(modelName)
  }, [modelName])

  useEffect(() => {
    if (messages.length > 0 || loading) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, loading])

  async function handleCopy(text, index) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(index)
      setTimeout(() => setCopiedIndex(null), 1600)
    } catch {
      notify('Unable to access clipboard.', 'error')
    }
  }

  function handleClear() {
    setMessages([])
    removeStorage(STORAGE_KEYS.chatHistory)
    textareaRef.current?.focus()
    notify('Conversation cleared.', 'info')
  }

  async function sendMessage() {
    const question = prompt.trim()
    if (!question || loading) return

    const userMsg = {
      role: 'user',
      content: question,
      createdAt: new Date().toISOString()
    }
    setMessages(prev => [...prev, userMsg])
    setPrompt('')
    setLoading(true)

    try {
      const data = await api.sendChat(question)
      const answer =
        typeof data.message === 'string'
          ? data.message
          : typeof data.response === 'string'
            ? data.response
            : JSON.stringify(data, null, 2)

      if (data.model) setActiveModel(data.model)

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: answer,
          model: data.model || activeModel,
          createdAt: new Date().toISOString()
        }
      ])
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: err.message || 'Unable to reach the LOK AI backend. Check your connection and try again.',
          isError: true,
          createdAt: new Date().toISOString()
        }
      ])
      notify(err.message || 'Chat request failed.', 'error', 'Chat error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page-chat">
      <div className="chat-meta-bar">
        <div className="chat-meta-left">
          <span className="meta-chip is-mono">{activeModel}</span>
          <StatusBadge
            tone={healthLoading ? 'muted' : workerReachable ? 'success' : 'danger'}
            label={healthLoading ? 'Checking' : workerReachable ? 'Chat connected' : 'Offline'}
          />
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn-ghost btn-sm" onClick={handleClear}>
            <Trash2 size={16} strokeWidth={1.5} />
            <span>Clear chat</span>
          </button>
        )}
      </div>

      <div className="chat-scroll">
        {messages.length === 0 ? (
          <div className="welcome">
            <h1>Turn a project brief into working code</h1>
            <p className="welcome-lead">
              Ask architectural questions, draft component logic, or plan a website directly against the live LOK AI Worker.
            </p>

            <div className="blueprints" role="group" aria-label="Starter prompts">
              {BLUEPRINTS.map(({ id, title, description, prompt: nextPrompt, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="blueprint-card"
                  onClick={() => {
                    setPrompt(nextPrompt)
                    textareaRef.current?.focus()
                  }}
                >
                  <span className="blueprint-head">
                    <span className="blueprint-icon" aria-hidden="true">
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
          <div className="chat-stream" role="log" aria-live="polite">
            {messages.map((message, index) => (
              <article
                className={`message is-${message.role} ${message.isError ? 'is-error' : ''}`}
                key={`${message.createdAt}-${index}`}
              >
                <span className="message-avatar" aria-hidden="true">
                  {message.role === 'user' ? 'L' : <BrandMark />}
                </span>
                <div className="message-body">
                  <div className="message-header">
                    <div className="message-header-left">
                      <span className="message-role">
                        {message.role === 'user' ? 'You' : 'LOK AI'}
                      </span>
                      <span className="message-time">
                        {formatTime(message.createdAt)}
                      </span>
                    </div>
                    <div className="message-header-right">
                      <span className="message-index">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {message.role === 'assistant' && !message.isError && (
                        <button
                          type="button"
                          className="icon-button message-copy"
                          aria-label="Copy response"
                          title="Copy response"
                          onClick={() => handleCopy(message.content, index)}
                        >
                          {copiedIndex === index
                            ? <Check size={16} strokeWidth={1.5} />
                            : <Copy size={16} strokeWidth={1.5} />}
                        </button>
                      )}
                    </div>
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
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div className="composer-area">
        <div className="composer">
          <label htmlFor="workspace-prompt" className="sr-only">
            Message LOK AI
          </label>
          <textarea
            id="workspace-prompt"
            ref={textareaRef}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendMessage()
              }
            }}
            placeholder="Ask a question or describe what to build"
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
              className="btn-primary btn-sm"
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
    </div>
  )
}
