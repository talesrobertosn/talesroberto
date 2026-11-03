import { useCallback, useEffect, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { Nota } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso } from '../ui/componentes'
import { IconeCheck, IconeCopiar, IconeLixo, IconeMais, IconeNotas, IconeReticencias } from '../ui/icones'
import { EditorRico } from './Editor'
import { ehHtml, paraHtml, paraTextoPuro } from './rico'

// Notas com abas, no jeito das Notas do iPhone: abriu, escreveu, ficou salvo. Texto com
// negrito, marca-texto, títulos, listas e checklist dentro da própria nota.
// O banco recebe o texto ~0,7 s depois da última tecla. Enquanto não confirma, o texto fica
// também neste aparelho (rascunho), para nada se perder se a internet da academia cair.

const ESPERA_MS = 700
const NOVA_TENTATIVA_MS = 4000
const CHAVE_ABA = 'bunker-notas-aba'
const CHAVE_RASCUNHO = 'bunker-notas-rascunho'
const CHECKLIST_VAZIA = '<ul class="checklist"><li><br></li></ul>'

type Situacao = 'salvo' | 'salvando' | 'pendente' | 'falhou'
type Pendente = Partial<Pick<Nota, 'titulo' | 'conteudo' | 'ordem' | 'tipo'>>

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

/** Copia com formatação (para apps que aceitam) e em texto puro (WhatsApp, SMS). */
async function copiarNota(html: string) {
  const puro = paraTextoPuro(html)
  try {
    if ('ClipboardItem' in window) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([puro], { type: 'text/plain' }),
        }),
      ])
      return
    }
    await navigator.clipboard.writeText(puro)
  } catch {
    const t = document.createElement('textarea')
    t.value = puro
    t.setAttribute('readonly', '')
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
}

/** Nota guardada → HTML do editor (texto puro e listas antigas são convertidos). */
const htmlDa = (n: Nota) => (ehHtml(n.conteudo) ? n.conteudo : paraHtml(n.conteudo, n.tipo))

export function Notas() {
  const [notas, setNotas] = useState<Nota[] | null>(null)
  const [erro, setErro] = useState<unknown>(null)
  const [ativaId, setAtivaId] = useState<string | null>(() => ler<string | null>(CHAVE_ABA, null))
  const [situacao, setSituacao] = useState<Situacao>('salvo')
  const [opcoes, setOpcoes] = useState(false)
  const [confirmar, setConfirmar] = useState<'aba' | 'texto' | null>(null)
  const [nomeEdicao, setNomeEdicao] = useState('')
  const [criando, setCriando] = useState(false)
  const [nomeNova, setNomeNova] = useState('')
  // Muda quando o conteúdo vem de fora (outro aparelho, "apagar tudo"): o editor recomeça com ele.
  const [versao, setVersao] = useState(0)
  const avisar = useAviso()

  const pendentes = useRef(new Map<string, Pendente>())
  const relogio = useRef<number | undefined>(undefined)
  const salvandoAgora = useRef(false)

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
      if (document.visibilityState !== 'visible' || pendentes.current.size || salvandoAgora.current) return
      repo.notas().then(
        (lista) => {
          if (!lista.length || pendentes.current.size) return
          setNotas((atual) => {
            const mudou = JSON.stringify(atual?.map((n) => [n.id, n.conteudo, n.titulo])) !== JSON.stringify(lista.map((n) => [n.id, n.conteudo, n.titulo]))
            if (mudou) setVersao((v) => v + 1)
            return mudou ? lista : atual
          })
        },
        () => {},
      )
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

  const abrirOpcoes = () => {
    setNomeEdicao(ativa.titulo)
    setConfirmar(null)
    setOpcoes(true)
  }

  const abrir = (id: string) => {
    if (id === ativa.id) return abrirOpcoes()
    void descarregar()
    setAtivaId(id)
  }

  const novaAba = async (modelo: 'nota' | 'checklist') => {
    try {
      await descarregar()
      const ordem = Math.max(-1, ...notas.map((n) => n.ordem)) + 1
      const titulo = nomeNova.trim().slice(0, 60) || (modelo === 'checklist' ? 'Checklist' : `Nota ${notas.length + 1}`)
      const nova = await repo.criarNota(titulo, ordem, 'texto')
      const comConteudo = modelo === 'checklist' ? { ...nova, conteudo: CHECKLIST_VAZIA } : nova
      if (modelo === 'checklist') agendar(nova.id, { conteudo: CHECKLIST_VAZIA })
      setNotas((l) => l && [...l, comConteudo])
      setAtivaId(nova.id)
      setCriando(false)
      setNomeNova('')
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const fecharOpcoes = () => {
    const nome = nomeEdicao.trim().slice(0, 60)
    if (nome && nome !== ativa.titulo) mudar(ativa.id, { titulo: nome })
    setOpcoes(false)
    setConfirmar(null)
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

  const apagarAba = async () => {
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

  const apagarTexto = () => {
    mudar(ativa.id, { conteudo: '', tipo: 'texto' })
    setVersao((v) => v + 1)
    setOpcoes(false)
    setConfirmar(null)
    avisar('Texto apagado')
  }

  const desmarcarTudo = () => {
    const html = htmlDa(ativa).replace(/ data-feito="true"/g, '')
    mudar(ativa.id, { conteudo: html })
    setVersao((v) => v + 1)
    setOpcoes(false)
    avisar('Checklist desmarcada')
  }

  const tirarMarcados = () => {
    const molde = document.createElement('div')
    molde.innerHTML = htmlDa(ativa)
    molde.querySelectorAll('ul.checklist > li[data-feito="true"]').forEach((li) => li.remove())
    molde.querySelectorAll('ul.checklist').forEach((ul) => !ul.children.length && ul.remove())
    mudar(ativa.id, { conteudo: molde.innerHTML })
    setVersao((v) => v + 1)
    setOpcoes(false)
    avisar('Itens marcados removidos')
  }

  const copiar = async () => {
    await copiarNota(htmlDa(ativa))
    avisar('Nota copiada')
  }

  const ordenadas = [...notas].sort((a, b) => a.ordem - b.ordem)
  const posicao = ordenadas.findIndex((n) => n.id === ativa.id)
  const temChecklist = /class="checklist"/.test(htmlDa(ativa))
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
            {n.titulo}
          </button>
        ))}
        <button className="notas-aba notas-aba-nova" onClick={() => setCriando(true)} aria-label="Nova aba">
          <IconeMais /> Nova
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
        <EditorRico
          key={`${ativa.id}:${versao}`}
          html={htmlDa(ativa)}
          rotulo={`Texto da aba ${ativa.titulo}`}
          aoMudar={(html) => mudar(ativa.id, { conteudo: html, tipo: 'texto' })}
          aoSair={() => void descarregar()}
        />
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
          {temChecklist && (
            <div className="acoes">
              <button type="button" className="botao botao-secundario" onClick={desmarcarTudo}>
                Desmarcar tudo
              </button>
              <button type="button" className="botao botao-secundario" onClick={tirarMarcados}>
                Tirar os marcados
              </button>
            </div>
          )}
          <hr className="divisor" />
          {confirmar ? (
            <div className="pilha">
              <p className="subtitulo">
                {confirmar === 'texto' ? (
                  <>
                    Apagar todo o texto de <b>{ativa.titulo}</b>? A aba continua, vazia.
                  </>
                ) : (
                  <>
                    Apagar a aba <b>{ativa.titulo}</b> e todo o texto dela? Não dá para desfazer.
                  </>
                )}
              </p>
              <div className="acoes">
                <button type="button" className="botao botao-perigo" onClick={() => (confirmar === 'texto' ? apagarTexto() : void apagarAba())}>
                  <IconeLixo /> {confirmar === 'texto' ? 'Apagar o texto' : 'Apagar a aba'}
                </button>
                <button type="button" className="botao botao-secundario" onClick={() => setConfirmar(null)}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="acoes">
              <button type="button" className="botao botao-fantasma notas-apagar" onClick={() => setConfirmar('texto')}>
                <IconeLixo /> Apagar todo o texto
              </button>
              <button
                type="button"
                className="botao botao-fantasma notas-apagar"
                onClick={() => (paraTextoPuro(htmlDa(ativa)).trim() ? setConfirmar('aba') : void apagarAba())}
              >
                <IconeLixo /> Apagar a aba
              </button>
            </div>
          )}
        </form>
      </Folha>

      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Nova aba">
        <form
          className="pilha"
          onSubmit={(e) => {
            e.preventDefault()
            void novaAba('nota')
          }}
        >
          <label className="campo">
            <span className="campo-rotulo">Nome</span>
            <input
              className="entrada"
              maxLength={60}
              placeholder="Ex.: Mercado, Jogos, Ideias"
              value={nomeNova}
              onChange={(e) => setNomeNova(e.target.value)}
            />
          </label>
          <div className="modelos">
            <button type="button" className="modelo" onClick={() => void novaAba('nota')}>
              <IconeNotas />
              <strong>Nota</strong>
              <small>Texto livre com negrito, marca-texto e títulos</small>
            </button>
            <button type="button" className="modelo" onClick={() => void novaAba('checklist')}>
              <IconeCheck />
              <strong>Checklist</strong>
              <small>Itens com bolinha para marcar: compras, jogos, mercados</small>
            </button>
          </div>
          <p className="discreto">Dentro de qualquer nota, o botão de checklist na barra transforma as linhas em itens para marcar.</p>
        </form>
      </Folha>
    </div>
  )
}
