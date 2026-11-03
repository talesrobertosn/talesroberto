import { useCallback, useEffect, useState } from 'react'
import { modoDemo } from '../dados/repo'
import { supabase, supabaseConfigurado } from '../dados/supabase'

export type EstadoAcesso =
  | { etapa: 'carregando' }
  | { etapa: 'sem-config' }
  | { etapa: 'fora' }
  | { etapa: 'dentro'; email: string }

/** O bunker tem um único dono: o e-mail já vem preenchido e a tela pede só a senha. */
export const EMAIL_DONO = 'talesroberto23@gmail.com'
const CHAVE_EMAIL = 'bunker-email'

export function emailLembrado(): string {
  try {
    return localStorage.getItem(CHAVE_EMAIL) || EMAIL_DONO
  } catch {
    return EMAIL_DONO
  }
}

/**
 * Estado do acesso ao bunker: com sessão, está dentro (só senha, sem segundo fator).
 * A sessão fica salva no aparelho e se renova sozinha; a senha só é pedida de novo depois de sair.
 * Quem realmente barra o acesso aos dados é a RLS.
 */
export function useAcesso() {
  const [estado, setEstado] = useState<EstadoAcesso>(
    modoDemo
      ? { etapa: 'dentro', email: 'demonstracao@local' }
      : supabaseConfigurado
        ? { etapa: 'carregando' }
        : { etapa: 'sem-config' },
  )

  const reavaliar = useCallback(async () => {
    if (modoDemo || !supabaseConfigurado) return
    const { data } = await supabase().auth.getSession()
    if (!data.session) return setEstado({ etapa: 'fora' })
    setEstado({ etapa: 'dentro', email: data.session.user.email ?? '' })
  }, [])

  useEffect(() => {
    if (modoDemo || !supabaseConfigurado) return
    void reavaliar()
    const { data } = supabase().auth.onAuthStateChange((evento) => {
      // Adiado: chamar o Supabase dentro do callback pode travar o cliente.
      if (evento !== 'INITIAL_SESSION') setTimeout(() => void reavaliar(), 0)
    })
    return () => data.subscription.unsubscribe()
  }, [reavaliar])

  return { estado, reavaliar }
}

/** Traduz o erro do Supabase para uma frase que diz o que de fato aconteceu. */
function motivo(error: { status?: number; code?: string; message: string }): string {
  if (error.status === 429 || error.code === 'over_request_rate_limit')
    return 'Muitas tentativas. Espere alguns minutos e tente de novo.'
  if (error.code === 'invalid_credentials') return 'Senha incorreta.'
  if (error.code === 'email_not_confirmed') return 'O e-mail ainda não foi confirmado no Supabase.'
  if (error.code === 'user_banned') return 'Este usuário está bloqueado no Supabase.'
  if (!error.status || error.message.toLowerCase().includes('fetch'))
    return 'Sem conexão com o banco. Confira a internet e tente de novo.'
  return `O Supabase recusou o acesso: ${error.message}`
}

export async function entrar(email: string, senha: string) {
  const limpo = email.trim().toLowerCase()
  const { error } = await supabase().auth.signInWithPassword({ email: limpo, password: senha })
  if (error) throw new Error(motivo(error))
  try {
    // Senha conferida: se o site estava trancado neste aparelho, destranca.
    localStorage.removeItem('bunker-trancado')
    localStorage.setItem(CHAVE_EMAIL, limpo)
  } catch {
    /* navegador sem armazenamento: o e-mail padrão continua valendo */
  }
}

/**
 * Troca a senha conferindo, no banco, a senha atual e a data de nascimento do dono
 * (função bunker_trocar_senha). Cinco erros em 15 minutos travam novas tentativas.
 */
export async function trocarSenha(senhaAtual: string, nascimento: string, nova: string) {
  if (modoDemo) return
  const { error } = await supabase().rpc('bunker_trocar_senha', { senha_atual: senhaAtual, nascimento, senha_nova: nova })
  if (!error) return
  if (error.code === 'P0001') throw new Error(error.message)
  if (error.code === '42501') throw new Error('Acesso negado.')
  if (error.code === 'PGRST202') throw new Error('Falta rodar no Supabase o SQL da troca de senha (20261103000500_troca_senha.sql).')
  throw new Error(motivo(error))
}

export async function sair(escopo: 'local' | 'global' | 'others' = 'local') {
  if (modoDemo) return location.reload()
  const { error } = await supabase().auth.signOut({ scope: escopo })
  if (escopo !== 'others') {
    try {
      localStorage.removeItem('bunker-trancado')
    } catch {
      /* sem armazenamento local */
    }
  }
  if (error) throw new Error(motivo(error))
}

// ── Aparelhos conectados ─────────────────────────────────────────────────

export type Aparelho = {
  id: string
  criada_em: string
  ultimo_uso: string
  navegador: string
  ip: string
  atual: boolean
}

export async function aparelhos(): Promise<Aparelho[]> {
  if (modoDemo) {
    const agora = Date.now()
    return [
      {
        id: 'a',
        criada_em: new Date(agora - 3 * 864e5).toISOString(),
        ultimo_uso: new Date(agora).toISOString(),
        navegador: navigator.userAgent,
        ip: '127.0.0.1',
        atual: true,
      },
      {
        id: 'b',
        criada_em: new Date(agora - 20 * 864e5).toISOString(),
        ultimo_uso: new Date(agora - 2 * 864e5).toISOString(),
        navegador: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile Safari/604.1',
        ip: '177.92.10.4',
        atual: false,
      },
    ]
  }
  const { data, error } = await supabase().rpc('bunker_aparelhos')
  if (error) throw new Error(error.message)
  return data as Aparelho[]
}

export async function desconectar(id: string) {
  if (modoDemo) return
  const { error } = await supabase().rpc('bunker_desconectar', { aparelho: id })
  if (error) throw new Error(error.message)
}

/** "iPhone · Safari", "Mac · Chrome"… a partir do user agent guardado pelo Supabase. */
export function nomeDoAparelho(ua: string): { aparelho: string; navegador: string } {
  const aparelho = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? /Mobile/.test(ua)
          ? 'Celular Android'
          : 'Tablet Android'
        : /Macintosh|Mac OS X/.test(ua)
          ? 'Mac'
          : /Windows/.test(ua)
            ? 'Computador Windows'
            : /Linux|CrOS/.test(ua)
              ? 'Computador Linux'
              : 'Aparelho desconhecido'
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /CriOS|Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari/.test(ua)
            ? 'Safari'
            : /AppleWebKit/.test(ua)
              ? 'App da Tela de Início'
              : ''
  return { aparelho, navegador }
}
