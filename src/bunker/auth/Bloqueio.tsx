import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { modoDemo } from '../dados/repo'
import { supabase } from '../dados/supabase'
import { IconeCadeado } from '../ui/icones'
import { EMAIL_DONO, emailLembrado, entrar, sair } from './sessao'

// Bloqueio por inatividade, no jeito do WhatsApp: passou o tempo sem uso, a tela pede a senha
// de novo. O conteúdo continua montado por baixo (nada se perde), mas fica escondido e inerte.

const CHAVE_MINUTOS = 'bunker-bloqueio-min'
const CHAVE_ULTIMO_USO = 'bunker-ultimo-uso'
export const OPCOES_BLOQUEIO = [1, 3, 5, 15, 0] as const // 0 = nunca

export function minutosBloqueio(): number {
  try {
    const v = localStorage.getItem(CHAVE_MINUTOS)
    return v == null ? 3 : Number(v)
  } catch {
    return 3
  }
}

export function definirMinutosBloqueio(min: number) {
  try {
    localStorage.setItem(CHAVE_MINUTOS, String(min))
  } catch {
    /* sem armazenamento local */
  }
}

const lerUltimoUso = () => {
  try {
    return Number(localStorage.getItem(CHAVE_ULTIMO_USO) ?? 0)
  } catch {
    return 0
  }
}
const marcarUso = () => {
  try {
    localStorage.setItem(CHAVE_ULTIMO_USO, String(Date.now()))
  } catch {
    /* sem armazenamento local */
  }
}

/** Treino em andamento na tela: não bloqueia (entre uma série e outra ninguém toca no celular). */
const treinando = () => /^#\/treino\/sessao\//.test(location.hash) && !document.querySelector('[data-treino-encerrado]')

export function useBloqueio(ativo: boolean) {
  const [bloqueado, setBloqueado] = useState(() => {
    // Demonstração: só bloqueia com ?bloqueado no endereço, para revisar a tela.
    if (modoDemo) return new URLSearchParams(location.search).has('bloqueado')
    if (!ativo) return false
    const min = minutosBloqueio()
    const ultimo = lerUltimoUso()
    return min > 0 && ultimo > 0 && Date.now() - ultimo > min * 60_000
  })
  const ultimaMarca = useRef(0)

  useEffect(() => {
    if (!ativo || modoDemo) return
    if (!bloqueado) marcarUso()
    const uso = () => {
      if (bloqueado) return
      // Grava no máximo a cada 5 s: tocar e digitar não precisam escrever no armazenamento toda hora.
      if (Date.now() - ultimaMarca.current > 5000) {
        ultimaMarca.current = Date.now()
        marcarUso()
      }
    }
    const conferir = () => {
      const min = minutosBloqueio()
      if (min <= 0 || bloqueado) return
      if (treinando()) return marcarUso()
      if (Date.now() - lerUltimoUso() > min * 60_000) setBloqueado(true)
    }
    const aoVoltar = () => document.visibilityState === 'visible' && conferir()
    const eventos = ['pointerdown', 'keydown', 'scroll', 'input'] as const
    eventos.forEach((e) => addEventListener(e, uso, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', aoVoltar)
    const relogio = setInterval(conferir, 10_000)
    return () => {
      eventos.forEach((e) => removeEventListener(e, uso, { capture: true }))
      document.removeEventListener('visibilitychange', aoVoltar)
      clearInterval(relogio)
    }
  }, [ativo, bloqueado])

  const desbloquear = useCallback(() => {
    marcarUso()
    setBloqueado(false)
  }, [])

  return { bloqueado, desbloquear }
}

/** Id da sessão atual, lido do token (para encerrar a sessão antiga depois de desbloquear). */
async function sessaoAtual(): Promise<string | null> {
  const { data } = await supabase().auth.getSession()
  const token = data.session?.access_token
  if (!token) return null
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? null
  } catch {
    return null
  }
}

export function TelaBloqueio({ aoDesbloquear }: { aoDesbloquear: () => void }) {
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const email = emailLembrado()

  const enviar = async (senhaAgora = senha, e?: FormEvent) => {
    e?.preventDefault()
    if (enviandoRef.current || !senhaAgora) return
    if (modoDemo) return aoDesbloquear()
    enviandoRef.current = true
    setErro(null)
    setEnviando(true)
    try {
      const antiga = await sessaoAtual()
      await entrar(email, senhaAgora)
      // A senha abriu uma sessão nova: a anterior deste aparelho é encerrada, para a lista de
      // aparelhos não encher a cada desbloqueio.
      const nova = await sessaoAtual()
      if (antiga && nova && antiga !== nova) await supabase().rpc('bunker_desconectar', { aparelho: antiga }).then(() => {}, () => {})
      aoDesbloquear()
    } catch (err) {
      setErro((err as Error).message)
      setSenha('')
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <div className="bloqueio" role="dialog" aria-modal="true" aria-label="Bunker bloqueado">
      <div className="porta-caixa">
        <div className="porta-topo">
          <span className="monograma bloqueio-cadeado" aria-hidden="true">
            <IconeCadeado />
          </span>
          <h1 className="porta-titulo">Bloqueado</h1>
          <p className="subtitulo">Ficou um tempo sem uso. Digite a senha para continuar de onde parou.</p>
        </div>
        <form className="porta-form" onSubmit={(e) => void enviar(senha, e)}>
          <input className="so-leitor" type="email" name="username" autoComplete="username" value={email || EMAIL_DONO} readOnly tabIndex={-1} />
          <label className="campo">
            <span className="so-leitor">Senha</span>
            <input
              className="entrada entrada-senha"
              type="password"
              name="password"
              autoComplete="current-password"
              autoFocus
              required
              placeholder="Senha"
              value={senha}
              onChange={(e) => {
                const nova = e.target.value
                const preenchida = nova.length - senha.length >= 4
                setSenha(nova)
                if (preenchida) void enviar(nova)
              }}
            />
          </label>
          {erro && (
            <p className="erro" role="alert">
              {erro}
            </p>
          )}
          <button className="botao botao-primario botao-grande botao-bloco" disabled={enviando}>
            {enviando ? 'Abrindo…' : 'Desbloquear'}
          </button>
          <button type="button" className="botao botao-fantasma botao-pequeno porta-trocar" onClick={() => void sair('local').catch(() => location.reload())}>
            Sair deste aparelho
          </button>
        </form>
      </div>
    </div>
  )
}
