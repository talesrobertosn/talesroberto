import { useMemo, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { EstadoNo, NoProjeto } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeLixo, IconeMais } from '../ui/icones'

// Projetos em árvore (como um fluxograma em lista): projeto → etapas → subetapas, cada uma com
// estado ideia / fazendo / feito. Serve para o site, receitas, viagens, o que for.

const ESTADOS: { valor: EstadoNo; rotulo: string }[] = [
  { valor: 'ideia', rotulo: 'Ideia' },
  { valor: 'fazendo', rotulo: 'Fazendo' },
  { valor: 'feito', rotulo: 'Feito' },
]
const proximoEstado = (e: EstadoNo): EstadoNo => (e === 'ideia' ? 'fazendo' : e === 'fazendo' ? 'feito' : 'ideia')

type Arvore = Map<string | null, NoProjeto[]>

function montar(nos: NoProjeto[]): Arvore {
  const m: Arvore = new Map()
  for (const n of nos) m.set(n.pai_id, [...(m.get(n.pai_id) ?? []), n])
  for (const l of m.values()) l.sort((a, b) => a.ordem - b.ordem)
  return m
}

/** Todos os descendentes de um nó (para o progresso e para avisar antes de apagar). */
function descendentes(arvore: Arvore, id: string): NoProjeto[] {
  const filhos = arvore.get(id) ?? []
  return filhos.flatMap((f) => [f, ...descendentes(arvore, f.id)])
}

export function Projetos() {
  const { dados, erro, carregando, recarregar } = useDados(() => repo.nos())
  const [nos, setNos] = useState<NoProjeto[] | null>(null)
  const [abertos, setAbertos] = useState<Set<string>>(new Set())
  const [fechados, setFechados] = useState<Set<string>>(new Set())
  const [esconderFeitos, setEsconderFeitos] = useState(false)
  const [editando, setEditando] = useState<NoProjeto | null>(null)
  const [novoProjeto, setNovoProjeto] = useState(false)
  const avisar = useAviso()

  const lista = nos ?? dados ?? null
  const arvore = useMemo(() => montar(lista ?? []), [lista])

  const trocar = (fn: (l: NoProjeto[]) => NoProjeto[]) => setNos((atual) => fn(atual ?? dados ?? []))

  const criar = async (titulo: string, pai: string | null) => {
    const irmaos = arvore.get(pai) ?? []
    try {
      const n = await repo.salvarNo({ titulo, pai_id: pai, estado: 'ideia', ordem: (irmaos.at(-1)?.ordem ?? -1) + 1 })
      trocar((l) => [...l, n])
      if (pai) setFechados((f) => (f.delete(pai), new Set(f)))
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const salvar = async (id: string, campos: Partial<NoProjeto>) => {
    trocar((l) => l.map((n) => (n.id === id ? { ...n, ...campos } : n)))
    try {
      await repo.salvarNo(campos, id)
    } catch (e) {
      avisar((e as Error).message, 'erro')
      recarregar()
    }
  }

  const apagar = async (n: NoProjeto) => {
    const sai = new Set([n.id, ...descendentes(arvore, n.id).map((d) => d.id)])
    trocar((l) => l.filter((x) => !sai.has(x.id)))
    setEditando(null)
    try {
      await repo.apagarNo(n.id)
      avisar('Apagado')
    } catch (e) {
      avisar((e as Error).message, 'erro')
      recarregar()
    }
  }

  const mover = (n: NoProjeto, d: -1 | 1) => {
    const irmaos = [...(arvore.get(n.pai_id) ?? [])]
    const i = irmaos.findIndex((x) => x.id === n.id)
    const j = i + d
    if (j < 0 || j >= irmaos.length) return
    ;[irmaos[i], irmaos[j]] = [irmaos[j], irmaos[i]]
    irmaos.forEach((x, k) => x.ordem !== k && void salvar(x.id, { ordem: k }))
  }

  const raizes = arvore.get(null) ?? []

  return (
    <div className="pagina">
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">O que eu quero fazer</p>
          <h1 className="titulo">Projetos</h1>
        </div>
        <button className="botao botao-primario" onClick={() => setNovoProjeto(true)}>
          <IconeMais /> Projeto
        </button>
      </header>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !lista && <Carregando linhas={3} />}

      {lista && raizes.length > 0 && (
        <label className="caixa-marcar" style={{ padding: '8px 12px' }}>
          <input type="checkbox" checked={esconderFeitos} onChange={(e) => setEsconderFeitos(e.target.checked)} />
          <span>Esconder o que já está feito</span>
        </label>
      )}

      {lista && raizes.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeMais />} titulo="Nenhum projeto ainda">
            <p className="subtitulo">Crie um projeto (o site, uma receita, uma viagem) e quebre em etapas, quantas quiser.</p>
            <button className="botao botao-primario" onClick={() => setNovoProjeto(true)}>
              <IconeMais /> Criar projeto
            </button>
          </Vazio>
        </div>
      )}

      {raizes.map((r) => {
        const todos = descendentes(arvore, r.id)
        const feitos = todos.filter((d) => d.estado === 'feito').length
        const pct = todos.length ? Math.round((feitos / todos.length) * 100) : r.estado === 'feito' ? 100 : 0
        const aberto = !fechados.has(r.id)
        return (
          <section key={r.id} className="projeto painel" data-estado={r.estado}>
            <div className="projeto-topo">
              <BolinhaEstado estado={r.estado} aoTocar={() => void salvar(r.id, { estado: proximoEstado(r.estado) })} />
              <button className="projeto-titulo" onClick={() => setEditando(r)}>
                <strong>{r.titulo}</strong>
                <span>
                  {todos.length ? `${feitos} de ${todos.length} etapas feitas` : 'Sem etapas ainda'}
                </span>
              </button>
              {todos.length > 0 && (
                <button
                  className="botao botao-fantasma botao-icone botao-icone-pequeno"
                  aria-expanded={aberto}
                  aria-label={aberto ? 'Recolher' : 'Abrir'}
                  onClick={() => setFechados((f) => (f.has(r.id) ? f.delete(r.id) : f.add(r.id), new Set(f)))}
                >
                  <span className="seta-arvore" data-aberto={aberto}>
                    ›
                  </span>
                </button>
              )}
            </div>
            {todos.length > 0 && (
              <div className="projeto-progresso" aria-label={`${pct}% feito`}>
                <span style={{ width: `${pct}%` }} />
              </div>
            )}
            {aberto && (
              <Ramos
                pai={r.id}
                arvore={arvore}
                fechados={fechados}
                abertos={abertos}
                esconderFeitos={esconderFeitos}
                aoAlternar={(id) => setFechados((f) => (f.has(id) ? f.delete(id) : f.add(id), new Set(f)))}
                aoAdicionarAqui={(id) => setAbertos((a) => (a.has(id) ? a.delete(id) : a.add(id), new Set(a)))}
                aoEstado={(n) => void salvar(n.id, { estado: proximoEstado(n.estado) })}
                aoEditar={setEditando}
                aoCriar={criar}
              />
            )}
          </section>
        )
      })}

      {novoProjeto && (
        <Folha aberta aoFechar={() => setNovoProjeto(false)} titulo="Novo projeto">
          <FormNome
            rotulo="Nome do projeto"
            dica="Ex.: Site pessoal, Receitas, Viagem de férias"
            aoSalvar={async (t) => {
              await criar(t, null)
              setNovoProjeto(false)
            }}
          />
        </Folha>
      )}

      {editando && (
        <EditarNo
          n={editando}
          filhos={descendentes(arvore, editando.id).length}
          aoFechar={() => setEditando(null)}
          aoSalvar={(campos) => {
            void salvar(editando.id, campos)
            setEditando(null)
          }}
          aoMover={(d) => mover(editando, d)}
          aoApagar={() => void apagar(editando)}
          aoNovaEtapa={() => {
            setAbertos((a) => new Set(a).add(editando.id))
            setFechados((f) => (f.delete(editando.id), new Set(f)))
            setEditando(null)
          }}
        />
      )}
    </div>
  )
}

function BolinhaEstado({ estado, aoTocar }: { estado: EstadoNo; aoTocar: () => void }) {
  return (
    <button
      className="bolinha-estado"
      data-estado={estado}
      onClick={aoTocar}
      aria-label={`Estado: ${ESTADOS.find((e) => e.valor === estado)?.rotulo}. Toque para mudar.`}
      title="Ideia → Fazendo → Feito"
    >
      {estado === 'feito' ? '✓' : estado === 'fazendo' ? '●' : ''}
    </button>
  )
}

function Ramos({
  pai,
  arvore,
  fechados,
  abertos,
  esconderFeitos,
  aoAlternar,
  aoAdicionarAqui,
  aoEstado,
  aoEditar,
  aoCriar,
}: {
  pai: string
  arvore: Arvore
  fechados: Set<string>
  abertos: Set<string>
  esconderFeitos: boolean
  aoAlternar: (id: string) => void
  aoAdicionarAqui: (id: string) => void
  aoEstado: (n: NoProjeto) => void
  aoEditar: (n: NoProjeto) => void
  aoCriar: (titulo: string, pai: string) => Promise<void>
}) {
  const filhos = (arvore.get(pai) ?? []).filter((n) => !esconderFeitos || n.estado !== 'feito')
  return (
    <ul className="ramos">
      {filhos.map((n) => {
        const netos = arvore.get(n.id) ?? []
        const aberto = !fechados.has(n.id)
        return (
          <li key={n.id} className="ramo" data-estado={n.estado}>
            <div className="ramo-linha">
              <BolinhaEstado estado={n.estado} aoTocar={() => aoEstado(n)} />
              <button className="ramo-titulo" onClick={() => aoEditar(n)}>
                {n.titulo}
                {n.nota && <small>{n.nota}</small>}
              </button>
              {netos.length > 0 && (
                <button className="ramo-acao" onClick={() => aoAlternar(n.id)} aria-label={aberto ? 'Recolher' : `Abrir ${netos.length}`}>
                  {aberto ? <span className="seta-arvore" data-aberto>›</span> : <span className="ramo-contagem">{netos.length}</span>}
                </button>
              )}
              <button className="ramo-acao" onClick={() => aoAdicionarAqui(n.id)} aria-label={`Etapa dentro de ${n.titulo}`}>
                +
              </button>
            </div>
            {aberto && (netos.length > 0 || abertos.has(n.id)) && (
              <Ramos
                pai={n.id}
                arvore={arvore}
                fechados={fechados}
                abertos={abertos}
                esconderFeitos={esconderFeitos}
                aoAlternar={aoAlternar}
                aoAdicionarAqui={aoAdicionarAqui}
                aoEstado={aoEstado}
                aoEditar={aoEditar}
                aoCriar={aoCriar}
              />
            )}
          </li>
        )
      })}
      {(abertos.has(pai) || filhos.length === 0 || arvore.get(pai)?.length === filhos.length) && <NovaEtapa pai={pai} aoCriar={aoCriar} foco={abertos.has(pai)} />}
    </ul>
  )
}

/** Campo para ir anotando etapas: Enter cria e já deixa pronto para a próxima. */
function NovaEtapa({ pai, aoCriar, foco }: { pai: string; aoCriar: (t: string, pai: string) => Promise<void>; foco: boolean }) {
  const [t, setT] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  return (
    <li className="ramo ramo-novo">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const titulo = t.trim()
          if (!titulo) return
          setT('')
          await aoCriar(titulo, pai)
          campo.current?.focus()
        }}
      >
        <input
          ref={campo}
          className="ramo-entrada"
          autoFocus={foco}
          enterKeyHint="done"
          placeholder="+ Nova etapa"
          maxLength={200}
          value={t}
          onChange={(e) => setT(e.target.value)}
        />
      </form>
    </li>
  )
}

function FormNome({ rotulo, dica, aoSalvar }: { rotulo: string; dica: string; aoSalvar: (t: string) => Promise<void> }) {
  const [t, setT] = useState('')
  return (
    <form
      className="pilha"
      onSubmit={(e) => {
        e.preventDefault()
        if (t.trim()) void aoSalvar(t.trim())
      }}
    >
      <label className="campo">
        <span className="campo-rotulo">{rotulo}</span>
        <input className="entrada" autoFocus maxLength={200} placeholder={dica} value={t} onChange={(e) => setT(e.target.value)} />
      </label>
      <button className="botao botao-primario botao-grande botao-bloco" disabled={!t.trim()}>
        Criar
      </button>
    </form>
  )
}

function EditarNo({
  n,
  filhos,
  aoFechar,
  aoSalvar,
  aoMover,
  aoApagar,
  aoNovaEtapa,
}: {
  n: NoProjeto
  filhos: number
  aoFechar: () => void
  aoSalvar: (c: Partial<NoProjeto>) => void
  aoMover: (d: -1 | 1) => void
  aoApagar: () => void
  aoNovaEtapa: () => void
}) {
  const [titulo, setTitulo] = useState(n.titulo)
  const [nota, setNota] = useState(n.nota ?? '')
  const [estado, setEstado] = useState(n.estado)
  const [confirmar, setConfirmar] = useState(false)
  return (
    <Folha aberta aoFechar={aoFechar} titulo={n.pai_id ? 'Etapa' : 'Projeto'}>
      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault()
          if (titulo.trim()) aoSalvar({ titulo: titulo.trim(), nota: nota.trim() || null, estado })
        }}
      >
        <label className="campo">
          <span className="campo-rotulo">Nome</span>
          <input className="entrada" maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        </label>
        <div className="segmentado segmentado-largo" role="group" aria-label="Estado">
          {ESTADOS.map((e) => (
            <button key={e.valor} type="button" aria-pressed={estado === e.valor} onClick={() => setEstado(e.valor)}>
              {e.rotulo}
            </button>
          ))}
        </div>
        <label className="campo">
          <span className="campo-rotulo">Anotação (opcional)</span>
          <textarea className="area" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        <div className="acoes">
          <button type="button" className="botao botao-secundario" onClick={() => aoMover(-1)}>
            ↑ Subir
          </button>
          <button type="button" className="botao botao-secundario" onClick={() => aoMover(1)}>
            ↓ Descer
          </button>
          <button type="button" className="botao botao-secundario" onClick={aoNovaEtapa}>
            <IconeMais /> Etapa dentro
          </button>
        </div>
        <button className="botao botao-primario botao-grande botao-bloco">Salvar</button>
        {confirmar ? (
          <div className="acoes">
            <button type="button" className="botao botao-perigo" onClick={aoApagar}>
              <IconeLixo /> Apagar{filhos ? ` com as ${filhos} etapas de dentro` : ''}
            </button>
            <button type="button" className="botao botao-secundario" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className="botao botao-fantasma notas-apagar" onClick={() => setConfirmar(true)}>
            <IconeLixo /> Apagar
          </button>
        )}
      </form>
    </Folha>
  )
}
