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

export const PRIORIDADES = [
  { valor: 1, rotulo: 'Urgente', marca: '🔴' },
  { valor: 2, rotulo: 'Alta', marca: '🟠' },
  { valor: 3, rotulo: 'Média', marca: '🟡' },
  { valor: 4, rotulo: 'Baixa', marca: '⚪' },
] as const

function EtiquetaPrioridade({ p }: { p: number | null }) {
  const x = PRIORIDADES.find((y) => y.valor === p)
  if (!x) return null
  return (
    <span className="prioridade" data-p={x.valor} title={`Prioridade ${x.rotulo.toLowerCase()}`}>
      {x.rotulo}
    </span>
  )
}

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
  const [visao, setVisao] = useState<'arvore' | 'prioridades'>('arvore')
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

  /** Mudou a prioridade: vai para o fim do novo nível no ranking. */
  const definirPrioridade = (n: NoProjeto, prioridade: number | null) => {
    const doNivel = (lista ?? []).filter((x) => x.prioridade === prioridade && x.id !== n.id)
    void salvar(n.id, { prioridade, ranking: Math.max(-1, ...doNivel.map((x) => x.ranking)) + 1 })
  }

  /** Troca a posição de dois itens do mesmo nível no ranking. */
  const moverRanking = (grupo: NoProjeto[], i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= grupo.length) return
    const nova = [...grupo]
    ;[nova[i], nova[j]] = [nova[j], nova[i]]
    nova.forEach((x, k) => x.ranking !== k && void salvar(x.id, { ranking: k }))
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
        <div className="segmentado segmentado-largo" role="tablist" aria-label="Visão">
          <button role="tab" aria-pressed={visao === 'arvore'} aria-selected={visao === 'arvore'} onClick={() => setVisao('arvore')}>
            Árvore
          </button>
          <button role="tab" aria-pressed={visao === 'prioridades'} aria-selected={visao === 'prioridades'} onClick={() => setVisao('prioridades')}>
            Prioridades
          </button>
        </div>
      )}

      {lista && visao === 'prioridades' && (
        <VisaoPrioridades
          lista={lista}
          arvore={arvore}
          aoEstado={(n) => void salvar(n.id, { estado: proximoEstado(n.estado) })}
          aoEditar={setEditando}
          aoMover={moverRanking}
          aoPrioridade={definirPrioridade}
        />
      )}

      {lista && raizes.length > 0 && visao === 'arvore' && (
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

      {visao === 'arvore' && raizes.map((r) => {
        const todos = descendentes(arvore, r.id)
        const feitos = todos.filter((d) => d.estado === 'feito').length
        const pct = todos.length ? Math.round((feitos / todos.length) * 100) : r.estado === 'feito' ? 100 : 0
        const aberto = !fechados.has(r.id)
        return (
          <section key={r.id} className="projeto painel" data-estado={r.estado}>
            <div className="projeto-topo">
              <BolinhaEstado estado={r.estado} aoTocar={() => void salvar(r.id, { estado: proximoEstado(r.estado) })} />
              <button className="projeto-titulo" onClick={() => setEditando(r)}>
                <strong>
                  {r.titulo} <EtiquetaPrioridade p={r.prioridade} />
                </strong>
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
            const { prioridade, ...resto } = campos
            void salvar(editando.id, resto)
            if (prioridade !== editando.prioridade) definirPrioridade(editando, prioridade ?? null)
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
                <span>
                  {n.titulo} <EtiquetaPrioridade p={n.prioridade} />
                </span>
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
  const [prioridade, setPrioridade] = useState<number | null>(n.prioridade)
  const [confirmar, setConfirmar] = useState(false)
  return (
    <Folha aberta aoFechar={aoFechar} titulo={n.pai_id ? 'Etapa' : 'Projeto'}>
      <form
        className="pilha"
        onSubmit={(e) => {
          e.preventDefault()
          if (titulo.trim()) aoSalvar({ titulo: titulo.trim(), nota: nota.trim() || null, estado, prioridade })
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
        <div>
          <p className="campo-rotulo" style={{ marginBottom: 6 }}>
            Prioridade
          </p>
          <div className="fichas-opcao" role="group" aria-label="Prioridade">
            {PRIORIDADES.map((x) => (
              <button
                key={x.valor}
                type="button"
                className="pilula"
                aria-pressed={prioridade === x.valor}
                onClick={() => setPrioridade(prioridade === x.valor ? null : x.valor)}
              >
                {x.marca} {x.rotulo}
              </button>
            ))}
            <button type="button" className="pilula" aria-pressed={prioridade == null} onClick={() => setPrioridade(null)}>
              Sem
            </button>
          </div>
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

/** Caminho de um item: "Site pessoal › Agenda". */
function caminho(lista: NoProjeto[], n: NoProjeto): string {
  const porId = new Map(lista.map((x) => [x.id, x]))
  const partes: string[] = []
  let atual = n.pai_id ? porId.get(n.pai_id) : undefined
  while (atual) {
    partes.unshift(atual.titulo)
    atual = atual.pai_id ? porId.get(atual.pai_id) : undefined
  }
  return partes.join(' › ')
}

/** Tudo o que falta fazer, de todos os projetos, ranqueado por prioridade. */
function VisaoPrioridades({
  lista,
  arvore,
  aoEstado,
  aoEditar,
  aoMover,
  aoPrioridade,
}: {
  lista: NoProjeto[]
  arvore: Arvore
  aoEstado: (n: NoProjeto) => void
  aoEditar: (n: NoProjeto) => void
  aoMover: (grupo: NoProjeto[], i: number, d: -1 | 1) => void
  aoPrioridade: (n: NoProjeto, p: number | null) => void
}) {
  const [verSem, setVerSem] = useState(false)
  // Projeto que já tem etapas entra pelas etapas; o próprio projeto só aparece se não tiver nenhuma.
  const pendentes = lista.filter((n) => n.estado !== 'feito' && !(n.pai_id == null && (arvore.get(n.id)?.length ?? 0) > 0))
  const ordenar = (l: NoProjeto[]) => [...l].sort((a, b) => a.ranking - b.ranking || a.ordem - b.ordem)
  const grupos = PRIORIDADES.map((p) => ({ ...p, itens: ordenar(pendentes.filter((n) => n.prioridade === p.valor)) }))
  const sem = pendentes.filter((n) => n.prioridade == null)
  let posicao = 0

  if (pendentes.length === 0)
    return <p className="painel painel-corpo discreto">Nada pendente. Tudo feito por aqui.</p>

  return (
    <div className="pilha-4">
      {grupos.every((g) => g.itens.length === 0) && (
        <p className="aviso">Nada tem prioridade ainda. Toque num item abaixo para dar uma (Urgente, Alta, Média ou Baixa).</p>
      )}
      {grupos
        .filter((g) => g.itens.length > 0)
        .map((g) => (
          <section key={g.valor} className="secao">
            <h2 className="dia-rotulo prioridade-titulo" data-p={g.valor}>
              {g.marca} {g.rotulo} · {g.itens.length}
            </h2>
            <ol className="painel lista ranking">
              {g.itens.map((n, i) => {
                posicao++
                return (
                  <li key={n.id} className="linha-lista ranking-item" data-estado={n.estado}>
                    <span className="ranking-posicao num">{posicao}</span>
                    <BolinhaEstado estado={n.estado} aoTocar={() => aoEstado(n)} />
                    <button className="ranking-titulo" onClick={() => aoEditar(n)}>
                      <strong>{n.titulo}</strong>
                      {caminho(lista, n) && <span>{caminho(lista, n)}</span>}
                    </button>
                    <span className="ranking-setas">
                      <button disabled={i === 0} onClick={() => aoMover(g.itens, i, -1)} aria-label={`Subir ${n.titulo}`}>
                        ↑
                      </button>
                      <button disabled={i === g.itens.length - 1} onClick={() => aoMover(g.itens, i, 1)} aria-label={`Descer ${n.titulo}`}>
                        ↓
                      </button>
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      {sem.length > 0 && (
        <section className="secao">
          <button className="botao botao-fantasma botao-pequeno" style={{ justifySelf: 'start' }} onClick={() => setVerSem((v) => !v)}>
            {verSem ? 'Esconder' : 'Mostrar'} sem prioridade ({sem.length})
          </button>
          {verSem && (
            <ul className="painel lista">
              {sem.map((n) => (
                <li key={n.id} className="linha-lista ranking-item">
                  <BolinhaEstado estado={n.estado} aoTocar={() => aoEstado(n)} />
                  <button className="ranking-titulo" onClick={() => aoEditar(n)}>
                    <strong>{n.titulo}</strong>
                    {caminho(lista, n) && <span>{caminho(lista, n)}</span>}
                  </button>
                  <span className="ranking-rapido" role="group" aria-label="Dar prioridade">
                    {PRIORIDADES.map((p) => (
                      <button key={p.valor} onClick={() => aoPrioridade(n, p.valor)} aria-label={`${p.rotulo}: ${n.titulo}`} title={p.rotulo}>
                        {p.marca}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
