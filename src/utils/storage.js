// Safe localStorage helpers for NON-secret UI state only.
// Never store API keys, GitHub tokens, Vercel tokens, or admin passphrases here.

export const STORAGE_KEYS = {
  chatHistory: 'lok_studio_chat_history',
  trackedProjects: 'lok_studio_tracked_projects',
  stagedAssets: 'lok_studio_staged_assets',
  stagedVideos: 'lok_studio_staged_videos',
  editHistory: 'lok_studio_edit_history',
  builderDraft: 'lok_studio_builder_draft',
  builderStep: 'lok_studio_builder_step',
  agentProjects: 'lok_studio_agent_projects',
  activeAgentProjectId: 'lok_studio_active_agent_project',
  theme: 'lok_studio_theme',
  sidebarCollapsed: 'lok_studio_sidebar_collapsed'
}

export function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function removeStorage(key) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore
  }
}
