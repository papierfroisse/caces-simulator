import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Hot updates rebuild half of a running game and leave its keyboard dead: reload the page instead.
  server: { hmr: false },
  plugins: [react()],
})
