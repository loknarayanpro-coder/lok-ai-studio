import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Note: In production on Vercel, all /api/* routes are served by Vercel Functions
// inside /api/*. For full local testing of /api/* with env vars, run `vercel dev`.
export default defineConfig({
  plugins: [react()]
})
