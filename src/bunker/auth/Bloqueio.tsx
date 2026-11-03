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
/** Marca gravada no aparelho: enquanto existir, o site está trancado (recarregar não destranca). */
const CHAVE_TRANCADO = 'bunker-trancado'

function lerTrancado(): boolean {
  try {
    return localStorage.getItem(CHAVE_TRANCADO) === '1'
  } catch {
    // Sem armazenamento local não há como lembrar: na dúvida, tranca.
    return true
  }
}

function gravarTrancado(v: boolean) {
  try {
    if (v) localStorage.setItem(CHAVE_TRANCADO, '1')
    else localStorage.removeItem(CHAVE_TRANCADO)
  } catch {
    /* sem armazenamento local */
  }
}

/** Ao sair da conta, a marca some (a próxima entrada já pede a senha pela tela de login). */
export function limparTrancado() {
  gravarTrancado(false)
}

/** Passou do tempo sem uso (e o modo academia não está ligado)? */
function inatividadeVencida(): boolean {
  if (modoAcademiaAte()) return false
  const min = minutosBloqueio()
  const ultimo = lerUltimoUso()
  return min > 0 && ultimo > 0 && Date.now() - ultimo > min * 60_000
}

/** Tranca já (botão "Trancar agora" em Ajustes): pede a senha de novo, sem sair da conta. */
export function trancarAgora() {
  dispatchEvent(new Event(EVENTO_TRANCAR))
}

/**
 * Bloqueio do bunker. O estado "trancado" fica gravado no aparelho e só sai com a senha certa:
 * recarregar a página, fechar e abrir o app ou abrir outra aba continua pedindo a senha.
 * `montarInterior` diz se o conteúdo pode existir por baixo: quem chega com o site já trancado
 * (recarregou, abriu de novo) não carrega nada até destrancar.
 */
export function useBloqueio(ativo: boolean) {
  const [bloqueado, setBloqueadoEstado] = useState(() => {
    // Demonstração: ?bloqueado no endereço abre já trancado, para revisar a tela.
    if (modoDemo && new URLSearchParams(location.search).has('bloqueado')) return true
    // Decide já na primeira tela, sem esperar a sessão carregar (antes era aqui que a trava escapava).
    if (lerTrancado()) return true
    if (inatividadeVencida()) {
      gravarTrancado(true)
      return true
    }
    return false
  })
  const [montarInterior, setMontarInterior] = useState(!bloqueado)
  const ultimaMarca = useRef(0)

  const trancar = useCallback(() => {
    gravarTrancado(true)
    setBloqueadoEstado(true)
  }, [])

  useEffect(() => {
    if (!ativo) return
    if (!bloqueado) marcarUso()
    const uso = () => {
      if (bloqueado || lerTrancado()) return
      // Grava no máximo a cada 5 s: tocar e digitar não precisam escrever no armazenamento toda hora.
      if (Date.now() - ultimaMarca.current > 5000) {
        ultimaMarca.current = Date.now()
        marcarUso()
      }
    }
    const conferir = () => {
      if (bloqueado) return
      // Outra aba trancou: tranca esta também.
      if (lerTrancado()) return trancar()
      if (minutosBloqueio() <= 0) return
      if (modoAcademiaAte()) return marcarUso()
      if (inatividadeVencida()) trancar()
    }
    const aoVoltar = () => document.visibilityState === 'visible' && conferir()
    const aoMudarArmazenamento = (e: StorageEvent) => e.key === CHAVE_TRANCADO && conferir()
    const eventos = ['pointerdown', 'keydown', 'scroll', 'input'] as const
    eventos.forEach((e) => addEventListener(e, uso, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', aoVoltar)
    addEventListener('storage', aoMudarArmazenamento)
    addEventListener('pageshow', conferir)
    const relogio = setInterval(conferir, 10_000)
    return () => {
      eventos.forEach((e) => removeEventListener(e, uso, { capture: true }))
      document.removeEventListener('visibilitychange', aoVoltar)
      removeEventListener('storage', aoMudarArmazenamento)
      removeEventListener('pageshow', conferir)
      clearInterval(relogio)
    }
  }, [ativo, bloqueado, trancar])

  useEffect(() => {
    if (!ativo) return
    const trancarJa = () => {
      // Trancar de propósito encerra também o modo academia.
      try {
        localStorage.removeItem(CHAVE_ACADEMIA)
      } catch {
        /* sem armazenamento local */
      }
      dispatchEvent(new Event(EVENTO_ACADEMIA))
      trancar()
    }
    addEventListener(EVENTO_TRANCAR, trancarJa)
    return () => removeEventListener(EVENTO_TRANCAR, trancarJa)
  }, [ativo, trancar])

  /** Só a tela de bloqueio chama, depois que a senha conferiu no Supabase. */
  const desbloquear = useCallback(() => {
    gravarTrancado(false)
    marcarUso()
    setBloqueadoEstado(false)
    setMontarInterior(true)
  }, [])

  return { bloqueado, desbloquear, montarInterior }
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
          <button type="button" className="botao botao-fantasma botao-pequeno porta-trocar" onClick={() => {
              limparTrancado()
              void sair('local').catch(() => location.reload())
            }}>
            Sair deste aparelho
          </button>
        </form>
      </div>
    </div>
  )
}
