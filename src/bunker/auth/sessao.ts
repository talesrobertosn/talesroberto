import { useCallback, useEffect, useState } from 'react'
import { modoDemo } from '../dados/repo'
import { supabase, supabaseConfigurado } from '../dados/supabase'

export type EstadoAcesso =
  | { etapa: 'carregando' }
  | { etapa: 'sem-config' }
  | { etapa: 'fora' }
  | { etapa: 'cadastrar-mfa'; email: string }
  | { etapa: 'verificar-mfa'; email: string; fatorId: string }
  | { etapa: 'dentro'; email: string }

/**
 * Estado do acesso ao bunker. "Dentro" exige sessão com aal2 (senha + autenticador).
 * Isto só decide o que a tela mostra: quem realmente barra o acesso aos dados é a RLS.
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
    const sb = supabase()
    const { data: s } = await sb.auth.getSession()
    if (!s.session) return setEstado({ etapa: 'fora' })
    const email = s.session.user.email ?? ''
    const { data: nivel, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error) return setEstado({ etapa: 'fora' })
    if (nivel.currentLevel === 'aal2') return setEstado({ etapa: 'dentro', email })
    const { data: fatores } = await sb.auth.mfa.listFactors()
    const verificado = fatores?.totp.find((f) => f.status === 'verified')
    if (verificado) return setEstado({ etapa: 'verificar-mfa', email, fatorId: verificado.id })
    setEstado({ etapa: 'cadastrar-mfa', email })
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

export async function entrar(email: string, senha: string) {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha })
  if (error) {
    // Mensagem única: não revela se o e-mail existe.
    throw new Error(
      error.status === 429 ? 'Muitas tentativas. Espere alguns minutos e tente de novo.' : 'E-mail ou senha incorretos.',
    )
  }
}

export async function iniciarCadastroMfa() {
  const sb = supabase()
  // Remove cadastros que ficaram pela metade (QR gerado e nunca confirmado).
  const { data: fatores } = await sb.auth.mfa.listFactors()
  for (const f of fatores?.all ?? []) {
    if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id })
  }
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Bunker ${new Date().toISOString().slice(0, 10)}` })
  if (error) throw new Error('Não foi possível gerar o código do autenticador. ' + error.message)
  return { fatorId: data.id, qr: data.totp.qr_code, segredo: data.totp.secret }
}

export async function confirmarCodigo(fatorId: string, codigo: string) {
  const { error } = await supabase().auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo.replace(/\D/g, '') })
  if (error) throw new Error('Código inválido ou expirado. Confira o relógio do celular e tente o código atual.')
}

export async function sair(escopo: 'local' | 'global' | 'others' = 'local') {
  if (modoDemo) return location.reload()
  await supabase().auth.signOut({ scope: escopo })
}
