
import { useState } from 'react'
import {
  Bot, Plus, Send, Sparkles, Code2, Globe,
  FolderOpen, Settings, Github, Terminal, ChevronRight
} from 'lucide-react'

const API_URL = 'https://lok-cloudai.loknarayanpro.workers.dev'

export default function App() {
  const [prompt, setPrompt] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)

  async function sendMessage() {
    if (!prompt.trim() || loading) return

    const question = prompt.trim()
    setMessages(prev => [...prev, { role: 'user', content: question }])
    setPrompt('')
    setLoading(true)

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question })
      })

      if (!response.ok) throw new Error('AI request failed')

      const data = await response.json()
      const answer = data.response || data.result?.response ||
        data.result || data.text || JSON.stringify(data)

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: typeof answer === 'string'
          ? answer
          : JSON.stringify(answer)
      }])
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Unable to connect to LOK AI. Please try again.'
      }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Sparkles size={20} /></div>
          <div><strong>LOK AI</strong><small>STUDIO</small></div>
        </div>

        <button className="new-project" onClick={() => {
          setMessages([])
          setPrompt('')
        }}>
          <Plus size={17} /> New project
        </button>

        <div className="nav-label">WORKSPACE</div>
        <div className="nav-item active"><Code2 size={17} /> AI Builder</div>
        <div className="nav-item"><FolderOpen size={17} /> My projects</div>
        <div className="nav-item"><Terminal size={17} /> Build logs</div>

        <div className="sidebar-bottom">
          <div className="status"><span /> AI Backend Online</div>
          <div className="nav-item"><Settings size={17} /> Settings</div>
          <div className="profile">
            <div className="avatar">L</div>
            <div><strong>LOK Workspace</strong><small>Free workspace</small></div>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} /> <b>AI Builder</b>
          </div>
          <div className="top-actions">
            <span className="free-tag">FREE PLAN</span>
            <button className="icon-button"><Github size={19} /></button>
          </div>
        </header>

        <section className="workspace">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="hero-icon"><Bot size={34} /></div>
              <div className="eyebrow">
                <Sparkles size={14} /> YOUR AI DEVELOPMENT PARTNER
              </div>
              <h1>What are we<br /><span>building today?</span></h1>
              <p>
                Describe your idea. LOK AI will help you plan, develop
                <br /> and bring your next project to life.
              </p>

              <div className="suggestions">
                <button onClick={() => setPrompt(
                  'Build a modern portfolio website for a software developer'
                )}>
                  <Code2 size={17} />
                  <span><b>Developer portfolio</b><small>Build a personal portfolio</small></span>
                </button>

                <button onClick={() => setPrompt(
                  'Build a modern SaaS landing page with pricing'
                )}>
                  <Globe size={17} />
                  <span><b>SaaS website</b><small>Create a product landing page</small></span>
                </button>

                <button onClick={() => setPrompt(
                  'Build a modern task management web application'
                )}>
                  <FolderOpen size={17} />
                  <span><b>Web application</b><small>Build a functional app</small></span>
                </button>
              </div>
            </div>
          ) : (
            <div className="chat">
              {messages.map((message, index) => (
                <div className={`message ${message.role}`} key={index}>
                  <div className="message-icon">
                    {message.role === 'user'
                      ? 'L'
                      : <Sparkles size={17} />}
                  </div>
                  <div className="message-content">
                    <b>{message.role === 'user' ? 'You' : 'LOK AI'}</b>
                    <p>{message.content}</p>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="loading">LOK AI is thinking...</div>
              )}
            </div>
          )}
        </section>

        <div className="composer-area">
          <div className="composer">
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
              placeholder="Describe the website or application you want to build..."
              rows={2}
            />

            <div className="composer-footer">
              <span><Sparkles size={14} /> Powered by LOK AI</span>
              <button
                onClick={sendMessage}
                disabled={!prompt.trim() || loading}
              >
                <Send size={16} /> Send
              </button>
            </div>
          </div>
          <p className="disclaimer">
            LOK AI can make mistakes. Review generated code before deployment.
          </p>
        </div>
      </main>
    </div>
  )
}
