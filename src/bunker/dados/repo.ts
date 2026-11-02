import { repositorioMemoria } from './memoria'
import { repositorioSupabase, supabaseConfigurado } from './supabase'
import type { Repositorio } from './tipos'

/** `npm run demo`: dados fictícios em memória, sem login. Nunca chega à produção (ver vite.config.ts). */
export const modoDemo = import.meta.env.DEV && import.meta.env.VITE_DEMO === 'true'

export const repo: Repositorio = modoDemo
  ? repositorioMemoria()
  : supabaseConfigurado
    ? repositorioSupabase()
    : (new Proxy({}, {
        get() {
          throw new Error('Supabase não configurado.')
        },
      }) as Repositorio)
