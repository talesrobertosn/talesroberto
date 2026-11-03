import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { Nota } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso } from '../ui/componentes'
import { IconeCheck, IconeCopiar, IconeLixo, IconeMais, IconeNotas, IconeReticencias } from '../ui/icones'

// Bloco de notas com abas, no espírito do Dontpad: abriu, escreveu, ficou salvo.
// Cada tecla atualiza a tela na hora; o banco recebe o texto ~0,7 s depois da última tecla.
// Enquanto não confirma, o texto fica também neste aparelho (rascunho), para nada se perder
// se a internet da academia cair.

const ESPERA_MS = 700
const NOVA_TENTATIVA_MS = 4000
const CHAVE_ABA = 'bunker-notas-aba'
const CHAVE_RASCUNHO = 'bunker-notas-rascunho'

type Situacao = 'salvo' | 'salvando' | 'pendente' | 'falhou'
type Pendente = Partial<Pick<Nota, 'titulo' | 'conteudo' | 'ordem' | 'tipo'>>

// ── Lista: uma linha por item, "[ ] texto" ou "[x] texto" ────────────────

type ItemLista = { feito: boolean; texto: string }

export function lerLista(conteudo: string): ItemLista[] {
  return conteudo
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => {
      const m = l.match(/^\s*(?:[-*•]\s*)?\[( |x|X)\]\s?(.*)$/)
      return m ? { feito: m[1] !== ' ', texto: m[2] } : { feito: false, texto: l.replace(/^\s*[-*•]\s+/, '') }
    })
}

export const escreverLista = (itens: ItemLista[]) => itens.map((i) => `[${i.feito ? 'x' : ' '}] ${i.texto}`).join('\n')

const listaParaCopiar = (itens: ItemLista[]) => itens.map((i) => `${i.feito ? '✓' : '•'} ${i.texto}`).join('\n')

function ler<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}

function gravar(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    /* sem armazenamento local: segue só com o banco */
  }
}

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    const t = document.createElement('textarea')
    t.value = texto
    t.setAttribute('readonly', '')
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
}

export function Notas() {
  const [notas, setNotas] = useState<Nota[] | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [ativaId, setAtivaId] = useState<string | null>(() => ler<string | null>(CHAVE_ABA, null))
  const [situacao, setSituacao] = useState<Situacao>('salvo')
  const [opcoes, setOpcoes] = useState(false)
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  const [nomeEdicao, setNomeEdicao] = useState('')
  const [criando, setCriando] = useState(false)
  const [nomeNova, setNomeNova] = useState('')
  const avisar = useAviso()

  const pendentes = useRef(new Map<string, Pendente>())
  const relogio = useRef<number | undefined>(undefined)
  const salvandoAgora = useRef(false)
  const area = useRef<HTMLTextAreaElement>(null)

  // ── Salvar ────────────────────────────────────────────────────────────

  const guardarRascunho = () => {
    const r: Record<string, Pendente> = {}
    pendentes.current.forEach((v, k) => (r[k] = v))
    gravar(CHAVE_RASCUNHO, r)
  }

  const descarregar = useCallback(async (): Promise<void> => {
    window.clearTimeout(relogio.current)
    if (salvandoAgora.current || pendentes.current.size === 0) return
    salvandoAgora.current = true
    setSituacao('salvando')
    const lote = [...pendentes.current.entries()]
    pendentes.current.clear()
    let falhou = false
    for (const [id, campos] of lote) {
      try {
        await repo.salvarNota(id, campos)
      } catch {
        falhou = true
        // Devolve à fila sem atropelar o que foi digitado enquanto salvava.
        pendentes.current.set(id, { ...campos, ...pendentes.current.get(id) })
      }
    }
    salvandoAgora.current = false
    guardarRascunho()
    if (falhou) {
      setSituacao('falhou')
      relogio.current = window.setTimeout(() => void descarregar(), NOVA_TENTATIVA_MS)
    } else if (pendentes.current.size > 0) {
      void descarregar()
    } else {
      setSituacao('salvo')
    }
  }, [])

  const agendar = useCallback(
    (id: string, campos: Pendente) => {
      pendentes.current.set(id, { ...pendentes.current.get(id), ...campos })
      guardarRascunho()
      setSituacao('pendente')
      window.clearTimeout(relogio.current)
      relogio.current = window.setTimeout(() => void descarregar(), ESPERA_MS)
    },
    [descarregar],
  )

  // ── Carregar ──────────────────────────────────────────────────────────

  const carregar = useCallback(async () => {
    try {
      let lista = await repo.notas()
      if (lista.length === 0) lista = [await repo.criarNota('Geral', 0)]
      // Rascunhos que não chegaram ao banco (internet caiu, aba fechada) voltam e são salvos.
      const rascunho = ler<Record<string, Pendente>>(CHAVE_RASCUNHO, {})
      lista = lista.map((n) => (rascunho[n.id] ? { ...n, ...rascunho[n.id] } : n))
      for (const [id, campos] of Object.entries(rascunho)) {
        if (lista.some((n) => n.id === id)) pendentes.current.set(id, campos)
      }
      setNotas(lista)
      setErro(null)
      if (pendentes.current.size) void descarregar()
    } catch (e) {
      setErro(e)
    }
  }, [descarregar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  // Ao sair da tela, minimizar o app ou fechar a aba: salva o que faltou.
  useEffect(() => {
    const aoEsconder = () => document.visibilityState === 'hidden' && void descarregar()
    const aoVoltar = () => {
      // Voltou ao app: traz o que foi escrito em outro aparelho, se nada local estiver esperando.
      if (document.visibilityState === 'visible' && pendentes.current.size === 0 && !salvandoAgora.current) {
        repo.notas().then(
          (lista) => lista.length && pendentes.current.size === 0 && setNotas(lista),
          () => {},
        )
      }
    }
    document.addEventListener('visibilitychange', aoEsconder)
    document.addEventListener('visibilitychange', aoVoltar)
    addEventListener('pagehide', aoEsconder)
    return () => {
      document.removeEventListener('visibilitychange', aoEsconder)
      document.removeEventListener('visibilitychange', aoVoltar)
      removeEventListener('pagehide', aoEsconder)
      void descarregar()
    }
  }, [descarregar])

  // Aviso do navegador se tentar fechar com algo ainda não salvo.
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => {
      if (pendentes.current.size === 0) return
      void descarregar()
      e.preventDefault()
    }
    addEventListener('beforeunload', antes)
    return () => removeEventListener('beforeunload', antes)
  }, [descarregar])

  const ativa = notas?.find((n) => n.id === ativaId) ?? notas?.[0] ?? null

  useEffect(() => {
    if (ativa) gravar(CHAVE_ABA, ativa.id)
  }, [ativa])

  // A área cresce com o texto: a página rola inteira, sem rolagem dentro de rolagem.
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [ativa?.conteudo, ativa?.id])

  if (erro != null && !notas) return <Falha erro={erro} tentar={() => void carregar()} />
  if (!notas || !ativa)
    return (
      <div className="pagina">
        <Carregando linhas={2} />
      </div>
    )

  // ── Ações ─────────────────────────────────────────────────────────────

  const mudar = (id: string, campos: Pendente) => {
    setNotas((l) => l && l.map((n) => (n.id === id ? { ...n, ...campos } : n)))
    agendar(id, campos)
  }

  const abrir = (id: string) => {
    if (id === ativa.id) return abrirOpcoes()
    void descarregar()
    setAtivaId(id)
  }

  const novaAba = async (tipo: Nota['tipo']) => {
    try {
      await descarregar()
      const ordem = Math.max(-1, ...notas.map((n) => n.ordem)) + 1
      const titulo = nomeNova.trim().slice(0, 60) || (tipo === 'lista' ? 'Lista' : `Aba ${notas.length + 1}`)
      const nova = await repo.criarNota(titulo, ordem, tipo)
      setNotas((l) => l && [...l, nova])
      setAtivaId(nova.id)
      setCriando(false)
      setNomeNova('')
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const converter = () => {
    if (ativa.tipo === 'lista') {
      mudar(ativa.id, { tipo: 'texto', conteudo: lerLista(ativa.conteudo).map((i) => i.texto).join('\n') })
    } else {
      mudar(ativa.id, { tipo: 'lista', conteudo: escreverLista(lerLista(ativa.conteudo)) })
    }
    setOpcoes(false)
  }

  const abrirOpcoes = () => {
    setNomeEdicao(ativa.titulo)
    setConfirmarApagar(false)
    setOpcoes(true)
  }

  const fecharOpcoes = () => {
    const nome = nomeEdicao.trim().slice(0, 60)
    if (nome && nome !== ativa.titulo) mudar(ativa.id, { titulo: nome })
    setOpcoes(false)
    setConfirmarApagar(false)
  }

  const mover = (direcao: -1 | 1) => {
    const ordenadas = [...notas].sort((a, b) => a.ordem - b.ordem)
    const i = ordenadas.findIndex((n) => n.id === ativa.id)
    const j = i + direcao
    if (j < 0 || j >= ordenadas.length) return
    ;[ordenadas[i], ordenadas[j]] = [ordenadas[j], ordenadas[i]]
    ordenadas.forEach((n, k) => {
      if (n.ordem !== k) agendar(n.id, { ordem: k })
    })
    setNotas(ordenadas.map((n, k) => ({ ...n, ordem: k })))
  }

  const apagar = async () => {
    try {
      pendentes.current.delete(ativa.id)
      guardarRascunho()
      await repo.apagarNota(ativa.id)
      const resto = notas.filter((n) => n.id !== ativa.id)
      if (resto.length === 0) resto.push(await repo.criarNota('Geral', 0))
      setNotas(resto)
      setAtivaId(resto[0].id)
      setOpcoes(false)
      avisar('Aba apagada')
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const copiar = async () => {
    if (ativa.tipo === 'lista') {
      await copiarTexto(listaParaCopiar(lerLista(ativa.conteudo)))
      return avisar('Lista copiada')
    }
    const el = area.current
    const selecao = el && el.selectionStart !== el.selectionEnd ? el.value.slice(el.selectionStart, el.selectionEnd) : null
    await copiarTexto(selecao ?? ativa.conteudo)
    avisar(selecao ? 'Trecho copiado' : 'Aba copiada')
  }

  const ordenadas = [...notas].sort((a, b) => a.ordem - b.ordem)
  const posicao = ordenadas.findIndex((n) => n.id === ativa.id)
  const rotuloSituacao = {
    salvo: 'Salvo',
    pendente: 'Salvando…',
    salvando: 'Salvando…',
    falhou: 'Sem conexão · tentando de novo',
  }[situacao]

  return (
    <div className="pagina pagina-notas">
      <div className="notas-abas" role="tablist" aria-label="Abas de notas">
        {ordenadas.map((n) => (
          <button
            key={n.id}
            role="tab"
            aria-selected={n.id === ativa.id}
            className="notas-aba"
            onClick={() => abrir(n.id)}
            title={n.id === ativa.id ? 'Toque de novo para renomear, mover ou apagar' : undefined}
          >
            {n.tipo === 'lista' && <IconeCheck />}
            {n.titulo}
          </button>
        ))}
        <button className="notas-aba notas-aba-nova" onClick={() => setCriando(true)} aria-label="Nova aba">
          <IconeMais />
        </button>
      </div>

      <div className="notas-folha painel">
        <div className="notas-barra">
          <span className="notas-situacao" data-situacao={situacao} role="status">
            <span className="notas-ponto" aria-hidden="true" />
            {rotuloSituacao}
          </span>
          <span className="espaco" />
          <button className="botao botao-secundario botao-pequeno" onClick={() => void copiar()}>
            <IconeCopiar /> Copiar
          </button>
          <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={abrirOpcoes} aria-label="Opções da aba">
            <IconeReticencias />
          </button>
        </div>
        {ativa.tipo === 'lista' ? (
          <Checklist
            key={ativa.id}
            itens={lerLista(ativa.conteudo)}
            aoMudar={(itens) => mudar(ativa.id, { conteudo: escreverLista(itens) })}
          />
        ) : (
          <textarea
            ref={area}
            key={ativa.id}
            className="notas-texto"
            aria-label={`Texto da aba ${ativa.titulo}`}
            placeholder="Escreva aqui. Fica salvo sozinho."
            spellCheck
            autoCapitalize="sentences"
            value={ativa.conteudo}
            onChange={(e) => mudar(ativa.id, { conteudo: e.target.value })}
            onBlur={() => void descarregar()}
          />
        )}
      </div>

      <Folha aberta={opcoes} aoFechar={fecharOpcoes} titulo="Aba">
        <form
          className="pilha"
          onSubmit={(e) => {
            e.preventDefault()
            fecharOpcoes()
          }}
        >
          <label className="campo">
            <span className="campo-rotulo">Nome</span>
            <input
              className="entrada"
              maxLength={60}
              value={nomeEdicao}
              onChange={(e) => setNomeEdicao(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
          <div className="acoes">
            <button type="button" className="botao botao-secundario" disabled={posicao <= 0} onClick={() => mover(-1)}>
              ← Mover
            </button>
            <button
              type="button"
              className="botao botao-secundario"
              disabled={posicao >= ordenadas.length - 1}
              onClick={() => mover(1)}
            >
              Mover →
            </button>
            <span className="espaco" />
            <button type="submit" className="botao botao-primario">
              Pronto
            </button>
          </div>
          <button type="button" className="botao botao-secundario" onClick={converter}>
            {ativa.tipo === 'lista' ? 'Transformar em texto livre' : 'Transformar em lista com checklist'}
          </button>
          <hr className="divisor" />
          {confirmarApagar ? (
            <div className="pilha">
              <p className="subtitulo">
                Apagar <b>{ativa.titulo}</b> e todo o texto dela? Não dá para desfazer.
              </p>
              <div className="acoes">
                <button type="button" className="botao botao-perigo" onClick={() => void apagar()}>
                  <IconeLixo /> Apagar de vez
                </button>
                <button type="button" className="botao botao-secundario" onClick={() => setConfirmarApagar(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="botao botao-fantasma notas-apagar"
              onClick={() => (ativa.conteudo.trim() ? setConfirmarApagar(true) : void apagar())}
            >
              <IconeLixo /> Apagar esta aba
            </button>
          )}
        </form>
      </Folha>
      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Nova aba">
        <form
          className="pilha"
          onSubmit={(e) => {
            e.preventDefault()
            void novaAba('texto')
          }}
        >
          <label className="campo">
            <span className="campo-rotulo">Nome</span>
            <input
              className="entrada"
              maxLength={60}
              placeholder="Ex.: Jogos, Mercado, Ideias"
              value={nomeNova}
              onChange={(e) => setNomeNova(e.target.value)}
            />
          </label>
          <div className="acoes-grandes">
            <button type="button" className="botao botao-secundario botao-grande" onClick={() => void novaAba('texto')}>
              <IconeNotas /> Texto
            </button>
            <button type="button" className="botao botao-primario botao-grande" onClick={() => void novaAba('lista')}>
              <IconeCheck /> Lista
            </button>
          </div>
          <p className="discreto">Texto: bloco livre, como um Dontpad. Lista: itens com caixinha para marcar (compras, jogos, mercados).</p>
        </form>
      </Folha>
    </div>
  )
}

function Checklist({ itens, aoMudar }: { itens: ItemLista[]; aoMudar: (itens: ItemLista[]) => void }) {
  const [novo, setNovo] = useState('')
  const [verFeitos, setVerFeitos] = useState(true)
  const entrada = useRef<HTMLInputElement>(null)
  const pendentes = itens.map((i, k) => ({ ...i, k })).filter((i) => !i.feito)
  const feitos = itens.map((i, k) => ({ ...i, k })).filter((i) => i.feito)

  const adicionar = () => {
    const linhas = novo
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean)
    if (linhas.length === 0) return
    // Novo item entra no fim dos pendentes, antes dos já marcados.
    aoMudar([...itens.filter((i) => !i.feito), ...linhas.map((texto) => ({ feito: false, texto })), ...itens.filter((i) => i.feito)])
    setNovo('')
    entrada.current?.focus()
  }

  const trocar = (k: number, campos: Partial<ItemLista>) => aoMudar(itens.map((i, j) => (j === k ? { ...i, ...campos } : i)))
  const tirar = (k: number) => aoMudar(itens.filter((_, j) => j !== k))

  const linha = (i: ItemLista & { k: number }) => (
    <li key={i.k} className="check-item" data-feito={i.feito}>
      <button
        className="check-caixa"
        onClick={() => trocar(i.k, { feito: !i.feito })}
        aria-label={i.feito ? `Desmarcar ${i.texto}` : `Marcar ${i.texto}`}
        aria-pressed={i.feito}
      >
        <span>
          <IconeCheck />
        </span>
      </button>
      <input
        className="check-texto"
        value={i.texto}
        aria-label="Item"
        onChange={(e) => trocar(i.k, { texto: e.target.value })}
        onBlur={(e) => !e.target.value.trim() && tirar(i.k)}
      />
      <button className="check-tirar" onClick={() => tirar(i.k)} aria-label={`Tirar ${i.texto}`}>
        ×
      </button>
    </li>
  )

  return (
    <div>
      <form
        className="lista-nova"
        onSubmit={(e) => {
          e.preventDefault()
          adicionar()
        }}
      >
        <input
          ref={entrada}
          className="entrada"
          placeholder="Adicionar item…"
          enterKeyHint="done"
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
        />
        <button className="botao botao-primario botao-icone" style={{ '--altura': '44px' } as React.CSSProperties} aria-label="Adicionar">
          <IconeMais />
        </button>
      </form>
      {itens.length === 0 && <p className="checklist-vazia">Lista vazia. Escreva um item e toque em +.</p>}
      <ul className="checklist">{pendentes.map(linha)}</ul>
      {feitos.length > 0 && (
        <>
          <div className="checklist-feitos">
            <button className="botao botao-fantasma botao-pequeno" onClick={() => setVerFeitos((v) => !v)}>
              {verFeitos ? 'Esconder' : 'Mostrar'} feitos ({feitos.length})
            </button>
            <span className="espaco" />
            <button className="botao botao-fantasma botao-pequeno" onClick={() => aoMudar(itens.filter((i) => !i.feito))}>
              Limpar feitos
            </button>
          </div>
          {verFeitos && <ul className="checklist">{feitos.map(linha)}</ul>}
        </>
      )}
    </div>
  )
}
