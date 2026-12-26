import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconeVoltar } from './icones'

// ── Passo numérico (kg / reps) ───────────────────────────────────────────

export function Passo({
  valor,
  aoMudar,
  passo,
  minimo = 0,
  rotulo,
  decimais = false,
}: {
  valor: number | ''
  aoMudar: (v: number | '') => void
  passo: number
  minimo?: number
  rotulo: string
  decimais?: boolean
}) {
  const somar = (d: number) => {
    const atual = valor === '' ? 0 : valor
    aoMudar(Math.max(minimo, Math.round((atual + d) * 100) / 100))
  }
  return (
    <div>
      <div className="passo">
        <button type="button" onClick={() => somar(-passo)} aria-label={`Diminuir ${rotulo}`}>
          −
        </button>
        <input
          type="text"
          inputMode={decimais ? 'decimal' : 'numeric'}
          aria-label={rotulo}
          value={valor === '' ? '' : String(valor).replace('.', ',')}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, '')
            if (t === '') return aoMudar('')
            const n = Number(t)
            if (!Number.isNaN(n)) aoMudar(decimais ? n : Math.round(n))
          }}
        />
        <button type="button" onClick={() => somar(passo)} aria-label={`Aumentar ${rotulo}`}>
          +
        </button>
      </div>
    </div>
  )
}

// ── Folha (modal) ────────────────────────────────────────────────────────

export function Folha({ aberta, aoFechar, titulo, children }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // aoFechar costuma ser uma função nova a cada render: guardada numa ref, ela não reinicia o efeito
  // abaixo. Antes, cada tecla re-renderizava, o efeito rodava de novo e roubava o foco — no iPhone,
  // o teclado fechava a cada letra.
  const fechar = useRef(aoFechar)
  fechar.current = aoFechar
  useEffect(() => {
    if (!aberta) return
    const anterior = document.activeElement as HTMLElement | null
    // Só põe o foco no primeiro campo se nada dentro da folha já tiver foco (ex.: autoFocus).
    if (!ref.current?.contains(document.activeElement)) {
      ref.current?.querySelector<HTMLElement>('[autofocus], input, textarea, button:not([data-fechar])')?.focus({ preventScroll: true })
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar.current()
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = ''
      anterior?.focus({ preventScroll: true })
    }
  }, [aberta])
  if (!aberta) return null
  return createPortal(
    <div className="folha-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="folha" role="dialog" aria-modal="true" aria-label={titulo} ref={ref}>
        <span className="folha-alca" aria-hidden="true" />
        <div className="linha">
          <h2 className="secao-titulo espaco">{titulo}</h2>
          <button className="botao botao-fantasma botao-pequeno" data-fechar onClick={aoFechar}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Elemento fixo na tela, fora da página (que tem animação e quebraria o position: fixed). */
export function Flutuante({ children }: { children: ReactNode }) {
  return createPortal(children, document.body)
}

// ── Avisos rápidos ───────────────────────────────────────────────────────

type Torrada = { id: number; texto: string; tipo: 'ok' | 'erro' }
const CtxTorrada = createContext<(texto: string, tipo?: Torrada['tipo']) => void>(() => {})

export function ProvedorTorrada({ children }: { children: ReactNode }) {
  const [atual, setAtual] = useState<Torrada | null>(null)
  const avisar = useCallback((texto: string, tipo: Torrada['tipo'] = 'ok') => {
    const id = Date.now()
    setAtual({ id, texto, tipo })
    setTimeout(() => setAtual((t) => (t?.id === id ? null : t)), 2700)
  }, [])
  return (
    <CtxTorrada.Provider value={avisar}>
      {children}
      {atual && (
        <div className="torrada" data-tipo={atual.tipo} role={atual.tipo === 'erro' ? 'alert' : 'status'} key={atual.id}>
          {atual.texto}
        </div>
      )}
    </CtxTorrada.Provider>
  )
}

export const useAviso = () => useContext(CtxTorrada)

// ── Estados ──────────────────────────────────────────────────────────────

export function Carregando({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="carregando" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div className="esqueleto" key={i} style={{ opacity: 1 - i * 0.22 }} />
      ))}
    </div>
  )
}

export function Vazio({ icone, titulo, children }: { icone: ReactNode; titulo: string; children?: ReactNode }) {
  return (
    <div className="vazio">
      <div className="vazio-icone">{icone}</div>
      <h2 className="secao-titulo">{titulo}</h2>
      {children}
    </div>
  )
}

export function Falha({ erro, tentar }: { erro: unknown; tentar?: () => void }) {
  return (
    <div className="erro" role="alert">
      <div className="linha">
        <span className="espaco">{erro instanceof Error ? erro.message : 'Algo deu errado.'}</span>
        {tentar && (
          <button className="botao botao-pequeno botao-secundario" onClick={tentar}>
            Tentar de novo
          </button>
        )}
      </div>
    </div>
  )
}

export function Voltar({ para, children }: { para: string; children: ReactNode }) {
  return (
    <a className="voltar" href={para}>
      <IconeVoltar /> {children}
    </a>
  )
}

// ── Carregar dados com estado ────────────────────────────────────────────

export function useDados<T>(carregar: () => Promise<T>, deps: unknown[] = []) {
  const [estado, setEstado] = useState<{ dados?: T; erro?: unknown; carregando: boolean }>({ carregando: true })
  const versao = useRef(0)
  const recarregar = useCallback(() => {
    const v = ++versao.current
    setEstado((e) => ({ ...e, carregando: true }))
    carregar().then(
      (dados) => v === versao.current && setEstado({ dados, carregando: false }),
      (erro) => v === versao.current && setEstado({ erro, carregando: false }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    recarregar()
  }, [recarregar])
  return { ...estado, recarregar }
}
