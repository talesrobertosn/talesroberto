import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Caminho relativo: o mesmo build serve no GitHub Pages e num domínio próprio.
  base: './',
  plugins: [react()],
})
