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

// ── Modo academia ────────────────────────────────────────────────────────
// Começou um treino: 1 hora sem pedir senha, em qualquer tela (entre uma série e outra ninguém
// toca no celular). Dá para estender; nunca passa de 2 h à frente. Concluir ou apagar o treino encerra.

const CHAVE_ACADEMIA = 'bunker-modo-academia-ate'
const EVENTO_ACADEMIA = 'bunker-modo-academia'
export const ACADEMIA_PADRAO_MIN = 60
const ACADEMIA_MAXIMO_MIN = 120

export function modoAcademiaAte(): number {
  try {
    const v = Number(localStorage.getItem(CHAVE_ACADEMIA) ?? 0)
    return v > Date.now() ? v : 0
  } catch {
    return 0
  }
}

function gravarAcademia(ate: number) {
  try {
    if (ate > 0) localStorage.setItem(CHAVE_ACADEMIA, String(ate))
    else localStorage.removeItem(CHAVE_ACADEMIA)
  } catch {
    /* sem armazenamento local */
  }
  dispatchEvent(new Event(EVENTO_ACADEMIA))
}

/** Liga o modo academia por `min` minutos; se já estiver ligado, não encurta. */
export function iniciarModoAcademia(min = ACADEMIA_PADRAO_MIN) {
  gravarAcademia(Math.max(modoAcademiaAte(), Date.now() + min * 60_000))
  marcarUso()
}

export function estenderModoAcademia(min: number) {
  const base = Math.max(modoAcademiaAte(), Date.now())
  gravarAcademia(Math.min(base + min * 60_000, Date.now() + ACADEMIA_MAXIMO_MIN * 60_000))
  marcarUso()
}

export function encerrarModoAcademia() {
  gravarAcademia(0)
  marcarUso()
}

/** Fim do modo academia (0 = desligado), atualizado a cada 15 s e quando muda em outra aba. */
export function useModoAcademia() {
  const [ate, setAte] = useState(modoAcademiaAte)
  const [, setTique] = useState(0)
  useEffect(() => {
    const ler = () => setAte(modoAcademiaAte())
    const t = setInterval(() => {
      ler()
      setTique((x) => x + 1)
    }, 15_000)
    addEventListener(EVENTO_ACADEMIA, ler)
    addEventListener('storage', ler)
    return () => {
      clearInterval(t)
      removeEventListener(EVENTO_ACADEMIA, ler)
      removeEventListener('storage', ler)
    }
  }, [])
  return ate > Date.now() ? ate : 0
}

const EVENTO_TRANCAR = 'bunker-trancar'

/** Tranca já (botão "Trancar agora" em Ajustes): pede a senha de novo, sem sair da conta. */
export function trancarAgora() {
  dispatchEvent(new Event(EVENTO_TRANCAR))
}

export function useBloqueio(ativo: boolean) {
  const [bloqueado, setBloqueado] = useState(() => {
    // Demonstração: só bloqueia com ?bloqueado no endereço, para revisar a tela.
    if (modoDemo) return new URLSearchParams(location.search).has('bloqueado')
    if (!ativo) return false
    if (modoAcademiaAte()) return false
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
      if (modoAcademiaAte()) return marcarUso()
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

  useEffect(() => {
    if (!ativo) return
    const trancar = () => {
      // Trancar de propósito encerra também o modo academia.
      try {
        localStorage.removeItem(CHAVE_ACADEMIA)
      } catch {
        /* sem armazenamento local */
      }
      dispatchEvent(new Event(EVENTO_ACADEMIA))
      setBloqueado(true)
    }
    addEventListener(EVENTO_TRANCAR, trancar)
    return () => removeEventListener(EVENTO_TRANCAR, trancar)
  }, [ativo])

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
          <span className="monograma" aria-hidden="true">
            TR
          </span>
          <h1 className="porta-titulo">Tales Roberto</h1>
          <p className="subtitulo bloqueio-aviso">
            <IconeCadeado /> Digite a senha para continuar de onde parou.
          </p>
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
