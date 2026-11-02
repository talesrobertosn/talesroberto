import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

/** Chave que daria acesso administrativo se fosse parar no navegador. */
function chavePrivilegiada(chave: string): boolean {
  if (chave.startsWith('sb_secret_')) return true
  const partes = chave.split('.')
  if (partes.length !== 3) return false
  try {
    return JSON.parse(Buffer.from(partes[1], 'base64url').toString()).role === 'service_role'
  } catch {
    return false
  }
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // O modo demonstração guarda tudo na memória e não tem login: nunca pode ir ao ar.
  if (command === 'build' && env.VITE_DEMO === 'true') {
    throw new Error('VITE_DEMO=true não pode ser usado em build de produção.')
  }
  if (chavePrivilegiada(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY contém uma chave secreta. Use apenas a publishable key.')
  }
  return {
    // Caminho relativo: o mesmo build serve em talesrobertosn.github.io/talesroberto/
    // e, no futuro, no domínio próprio, sem reconstruir.
    base: './',
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          casa: resolve(import.meta.dirname, 'index.html'),
          bunker: resolve(import.meta.dirname, 'bunker/index.html'),
        },
      },
    },
    test: {
      include: ['src/**/*.test.ts', 'supabase/tests/**/*.test.ts'],
    },
  }
})
