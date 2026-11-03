import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { Pendencia, RascunhoEvolucao, RascunhoPaciente } from '../dados/tipos'
import { Carregando, Falha, Folha, useAviso } from '../ui/componentes'
import { IconeCheck, IconeCopiar, IconeLixo, IconeMais, IconeReticencias } from '../ui/icones'
import { dataLonga, hojeLocal } from '../ui/formato'
import { BotaoDitado, juntarDitado } from '../ui/Ditado'

// Rascunho das evoluções da visita: escreve aqui, copia e cola no sistema do hospital.
// Uma evolução por paciente por dia; pendências para a alta ao lado. Salva sozinho.

const ESPERA_MS = 700
const CHAVE_ATUAL = 'bunker-rascunho-atual'
const CHAVE_LOCAL = 'bunker-rascunho-local'

const somarDias = (dia: string, n: number) => {
  const [a, m, d] = dia.split('-').map(Number)
  const x = new Date(a, m - 1, d + n, 12)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return v ? (JSON.parse(v) as T) : padrao
  } catch {
    return padrao
  }
}
function gravarLocal(chave: string, v: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(v))
  } catch {
    /* sem armazenamento local */
  }
}

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    const t = document.createElement('textarea')
    t.value = texto
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
}

const cabecalho = (p: RascunhoPaciente) =>
  [p.nome, p.idade != null ? `${p.idade} anos` : null, p.codigo_atendimento && `Atend. ${p.codigo_atendimento}`, p.leito && `Leito ${p.leito}`]
    .filter(Boolean)
    .join(' · ')

export function Rascunho() {
  const [pacientes, setPacientes] = useState<RascunhoPaciente[] | null>(null)
  const [evolucoes, setEvolucoes] = useState<Record<string, RascunhoEvolucao>>({})
  const [anteriores, setAnteriores] = useState<Record<string, RascunhoEvolucao>>({})
  const [dia, setDia] = useState(hojeLocal())
  // Dia cujas evoluções estão na tela: enquanto for diferente do escolhido, o editor fica travado.
  const [diaCarregado, setDiaCarregado] = useState<string | null>(null)
  const pedido = useRef(0)
  const [atualId, setAtualId] = useState<string | null>(() => lerLocal<string | null>(CHAVE_ATUAL, null))
  const [erro, setErro] = useState<unknown>(null)
  const [situacao, setSituacao] = useState<'salvo' | 'salvando' | 'falhou'>('salvo')
  const [editando, setEditando] = useState<RascunhoPaciente | 'novo' | null>(null)
  const [menu, setMenu] = useState(false)
  const avisar = useAviso()

  const pendentes = useRef(new Map<string, { pid: string; dia: string; campos: Partial<RascunhoEvolucao> }>())
  const relogio = useRef<number | undefined>(undefined)

  // ── Carregar ──────────────────────────────────────────────────────────
  const carregar = useCallback(async () => {
    const meu = ++pedido.current
    try {
      const [lista, evs] = await Promise.all([repo.rascunhoPacientes(), repo.rascunhoEvolucoes(dia)])
      // Trocou de dia de novo enquanto este carregava: esta resposta já não vale.
      if (meu !== pedido.current) return
      // Texto que não chegou ao banco (internet caiu) volta do aparelho.
      const local = lerLocal<Record<string, string>>(CHAVE_LOCAL, {})
      const doDia: Record<string, RascunhoEvolucao> = {}
      for (const e of evs.doDia) doDia[e.rascunho_paciente_id] = e
      for (const [chave, texto] of Object.entries(local)) {
        const [pid, d] = chave.split('|')
        if (d !== dia) continue
        doDia[pid] = { ...(doDia[pid] ?? { id: '', rascunho_paciente_id: pid, dia, feito: false, copiado_em: null }), texto }
        pendentes.current.set(chave, { pid, dia, campos: { texto } })
      }
      const ant: Record<string, RascunhoEvolucao> = {}
      for (const e of evs.anteriores) ant[e.rascunho_paciente_id] = e
      setPacientes(lista)
      setEvolucoes(doDia)
      setAnteriores(ant)
      setDiaCarregado(dia)
      setErro(null)
    } catch (e) {
      if (meu === pedido.current) setErro(e)
    }
  }, [dia])

  useEffect(() => {
    void carregar()
  }, [carregar])

  // ── Salvar (texto com espera; o resto na hora) ─────────────────────────
  const descarregar = useCallback(async () => {
    window.clearTimeout(relogio.current)
    if (pendentes.current.size === 0) return
    setSituacao('salvando')
    const lote = [...pendentes.current.entries()]
    pendentes.current.clear()
    let falhou = false
    for (const [chave, { pid, dia: d, campos }] of lote) {
      try {
        const salvo = await repo.salvarRascunhoEvolucao(pid, d, campos)
        // Só apaga a cópia do aparelho se ela for exatamente o texto que o banco confirmou
        // (se digitou mais enquanto salvava, a cópia mais nova fica).
        const local = lerLocal<Record<string, string>>(CHAVE_LOCAL, {})
        if (campos.texto == null || local[chave] === campos.texto) {
          delete local[chave]
          gravarLocal(CHAVE_LOCAL, local)
        }
        if (d === dia) setEvolucoes((m) => ({ ...m, [pid]: { ...salvo, texto: m[pid]?.texto ?? salvo.texto } }))
      } catch {
        falhou = true
        pendentes.current.set(chave, { pid, dia: d, campos: { ...campos, ...pendentes.current.get(chave)?.campos } })
      }
    }
    setSituacao(falhou ? 'falhou' : 'salvo')
    if (falhou) relogio.current = window.setTimeout(() => void descarregar(), 4000)
  }, [dia])

  useEffect(() => {
    const esconder = () => document.visibilityState === 'hidden' && void descarregar()
    document.addEventListener('visibilitychange', esconder)
    addEventListener('pagehide', esconder)
    return () => {
      document.removeEventListener('visibilitychange', esconder)
      removeEventListener('pagehide', esconder)
      void descarregar()
    }
  }, [descarregar])

  const mudarEvolucao = (pid: string, campos: Partial<RascunhoEvolucao>, imediato = false) => {
    if (diaCarregado !== dia) return
    const chave = `${pid}|${dia}`
    setEvolucoes((m) => ({
      ...m,
      [pid]: { ...(m[pid] ?? { id: '', rascunho_paciente_id: pid, dia, texto: '', feito: false, copiado_em: null }), ...campos },
    }))
    pendentes.current.set(chave, { pid, dia, campos: { ...pendentes.current.get(chave)?.campos, ...campos } })
    if (campos.texto != null) {
      const local = lerLocal<Record<string, string>>(CHAVE_LOCAL, {})
      local[chave] = campos.texto
      gravarLocal(CHAVE_LOCAL, local)
    }
    setSituacao('salvando')
    window.clearTimeout(relogio.current)
    relogio.current = window.setTimeout(() => void descarregar(), imediato ? 0 : ESPERA_MS)
  }

  /** Grava na hora; se o banco recusar (sem internet), desfaz na tela e avisa. Devolve se deu certo. */
  const salvarPaciente = async (p: RascunhoPaciente, campos: Partial<RascunhoPaciente>): Promise<boolean> => {
    const antes = pacientes?.find((x) => x.id === p.id)
    setPacientes((l) => l && l.map((x) => (x.id === p.id ? { ...x, ...campos } : x)))
    try {
      await repo.salvarRascunhoPaciente(campos, p.id)
      return true
    } catch (e) {
      if (antes) setPacientes((l) => l && l.map((x) => (x.id === p.id ? antes : x)))
      avisar(`Não salvou: ${(e as Error).message}`, 'erro')
      return false
    }
  }

  // ── Seleção ───────────────────────────────────────────────────────────
  const lista = pacientes ?? []
  const atual = lista.find((p) => p.id === atualId) ?? lista[0] ?? null
  useEffect(() => {
    if (atual) gravarLocal(CHAVE_ATUAL, atual.id)
  }, [atual])

  const feitos = useMemo(() => lista.filter((p) => evolucoes[p.id]?.feito), [lista, evolucoes])
  const faltam = useMemo(() => lista.filter((p) => !evolucoes[p.id]?.feito), [lista, evolucoes])
  const indice = atual ? lista.findIndex((p) => p.id === atual.id) : -1

  const irPara = (p: RascunhoPaciente | undefined) => {
    if (!p) return
    void descarregar()
    setAtualId(p.id)
    if (matchMedia('(max-width: 899px)').matches) document.getElementById('rascunho-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /** Próximo que ainda falta (ou simplesmente o próximo da lista). */
  const proximo = () => {
    const depois = [...lista.slice(indice + 1), ...lista.slice(0, indice)]
    irPara(depois.find((p) => !evolucoes[p.id]?.feito) ?? lista[indice + 1])
  }

  if (erro != null && !pacientes)
    return (
      <div className="pagina">
        <Falha erro={erro} tentar={() => void carregar()} />
        <p className="discreto">Se for a primeira vez, falta rodar no Supabase o SQL do rascunho (20261103000700_rascunho_evolucoes.sql).</p>
      </div>
    )
  if (!pacientes)
    return (
      <div className="pagina">
        <Carregando linhas={3} />
      </div>
    )

  const ev = atual ? evolucoes[atual.id] : undefined
  const texto = ev?.texto ?? ''
  const ontem = atual ? anteriores[atual.id] : undefined
  const ehHoje = dia === hojeLocal()

  const copiarEvolucao = async (comCabecalho: boolean) => {
    if (!atual) return
    await copiar(comCabecalho ? `${cabecalho(atual)}\n\n${texto}` : texto)
    mudarEvolucao(atual.id, { feito: true, copiado_em: new Date().toISOString() }, true)
    avisar(comCabecalho ? 'Copiado com nome e código' : 'Evolução copiada · marcada como feita')
  }

  return (
    <div className="pagina pagina-larga pagina-rascunho">
      <header className="cabecalho-linha">
        <div className="cabecalho">
          <p className="sobrescrito">Visita · {ehHoje ? 'hoje' : dataLonga(dia)}</p>
          <h1 className="titulo">Rascunho de evoluções</h1>
        </div>
        <div className="linha" style={{ gap: 4 }}>
          <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => setDia((d) => somarDias(d, -1))} aria-label="Dia anterior">
            ‹
          </button>
          {!ehHoje && (
            <button className="botao botao-secundario botao-pequeno" onClick={() => setDia(hojeLocal())}>
              Hoje
            </button>
          )}
          <button
            className="botao botao-fantasma botao-icone botao-icone-pequeno"
            disabled={ehHoje}
            onClick={() => setDia((d) => somarDias(d, 1))}
            aria-label="Dia seguinte"
          >
            ›
          </button>
        </div>
      </header>

      <div className="rascunho-grade">
        {/* ── Lista ── */}
        <aside className="rascunho-lista painel">
          <div className="rascunho-lista-topo">
            <span className="discreto">
              <b className="num">{feitos.length}</b> de {lista.length} feitos
            </span>
            <button className="botao botao-primario botao-pequeno" onClick={() => setEditando('novo')}>
              <IconeMais /> Paciente
            </button>
          </div>
          <div className="rascunho-progresso">
            <span style={{ width: `${lista.length ? (feitos.length / lista.length) * 100 : 0}%` }} />
          </div>
          {lista.length === 0 && <p className="discreto rascunho-vazio">Adicione os pacientes da visita: nome, idade, código e leito.</p>}
          {faltam.length > 0 && <p className="rascunho-grupo">Falta ({faltam.length})</p>}
          {faltam.map((p) => (
            <ItemLista key={p.id} p={p} ativo={p.id === atual?.id} feito={false} aoAbrir={() => irPara(p)} />
          ))}
          {feitos.length > 0 && <p className="rascunho-grupo">Feitos ({feitos.length})</p>}
          {feitos.map((p) => (
            <ItemLista key={p.id} p={p} ativo={p.id === atual?.id} feito aoAbrir={() => irPara(p)} />
          ))}
        </aside>

        {/* ── Editor ── */}
        {atual ? (
          <>
            <section className="rascunho-editor painel" id="rascunho-editor">
              <div className="rascunho-cabecalho">
                <div className="espaco" style={{ minWidth: 0 }}>
                  <h2 className="rascunho-nome">{atual.nome}</h2>
                  <p className="rascunho-dados">
                    {atual.idade != null && <span>{atual.idade} anos</span>}
                    {atual.codigo_atendimento && (
                      <button
                        className="rascunho-codigo"
                        onClick={async () => {
                          await copiar(atual.codigo_atendimento!)
                          avisar('Código copiado')
                        }}
                        title="Copiar o código"
                      >
                        Atend. {atual.codigo_atendimento} <IconeCopiar />
                      </button>
                    )}
                    {atual.leito && <span>Leito {atual.leito}</span>}
                    {atual.diagnostico && <span>{atual.diagnostico}</span>}
                  </p>
                </div>
                <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => setMenu(true)} aria-label="Opções do paciente">
                  <IconeReticencias />
                </button>
              </div>

              <textarea
                key={`${atual.id}|${dia}`}
                disabled={diaCarregado !== dia}
                className="rascunho-texto"
                placeholder={diaCarregado !== dia ? 'Carregando o dia…' : ontem ? 'Escreva a evolução de hoje… (ou traga a de ontem)' : 'Escreva a evolução…'}
                value={texto}
                autoFocus={!matchMedia('(max-width: 899px)').matches}
                spellCheck
                onChange={(e) => mudarEvolucao(atual.id, { texto: e.target.value, feito: false })}
                onBlur={() => void descarregar()}
              />

              <div className="rascunho-acoes">
                <span className="notas-situacao" data-situacao={situacao === 'salvo' ? 'salvo' : situacao === 'falhou' ? 'falhou' : 'salvando'}>
                  <span className="notas-ponto" aria-hidden="true" />
                  {situacao === 'salvo' ? 'Salvo' : situacao === 'falhou' ? 'Sem conexão · tentando de novo' : 'Salvando…'}
                </span>
                <BotaoDitado key={`${atual.id}|${dia}`} rotulo="Ditar" aoTexto={(t) => mudarEvolucao(atual.id, { texto: juntarDitado(texto, t), feito: false })} />
                {!texto.trim() && ontem && (
                  <button className="botao botao-secundario botao-pequeno" onClick={() => mudarEvolucao(atual.id, { texto: ontem.texto, feito: false })}>
                    Trazer a de {ontem.dia === somarDias(dia, -1) ? 'ontem' : dataLonga(ontem.dia).toLowerCase()}
                  </button>
                )}
              </div>

              <div className="rascunho-rodape">
                <button className="botao botao-primario botao-grande rascunho-copiar" disabled={!texto.trim()} onClick={() => void copiarEvolucao(false)}>
                  <IconeCopiar /> Copiar evolução
                </button>
                <button
                  className="botao botao-secundario botao-grande"
                  aria-pressed={Boolean(ev?.feito)}
                  onClick={() => mudarEvolucao(atual.id, { feito: !ev?.feito }, true)}
                >
                  <IconeCheck /> {ev?.feito ? 'Feito' : 'Marcar feito'}
                </button>
              </div>
              <div className="rascunho-navegar">
                <button className="botao botao-fantasma" disabled={indice <= 0} onClick={() => irPara(lista[indice - 1])}>
                  ← Anterior
                </button>
                <span className="discreto num">
                  {indice + 1} de {lista.length}
                </span>
                <button className="botao botao-fantasma" disabled={lista.length < 2} onClick={proximo}>
                  Próximo →
                </button>
              </div>
            </section>

            {/* ── Pendências ── */}
            <Pendencias
              key={atual.id}
              itens={atual.pendencias}
              aoMudar={(pendencias) => void salvarPaciente(atual, { pendencias })}
            />
          </>
        ) : (
          <section className="rascunho-editor painel painel-corpo">
            <p className="discreto">Nenhum paciente na lista. Toque em “+ Paciente”.</p>
          </section>
        )}
      </div>

      {editando && (
        <EditarPaciente
          paciente={editando === 'novo' ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={async (campos) => {
            try {
              if (editando === 'novo') {
                const novo = await repo.salvarRascunhoPaciente({ ...campos, ordem: lista.length })
                setPacientes((l) => [...(l ?? []), novo])
                setAtualId(novo.id)
              } else if (!(await salvarPaciente(editando, campos))) {
                return
              }
              setEditando(null)
            } catch (e) {
              avisar((e as Error).message, 'erro')
            }
          }}
        />
      )}

      {menu && atual && (
        <MenuPaciente
          p={atual}
          aoFechar={() => setMenu(false)}
          aoEditar={() => {
            setMenu(false)
            setEditando(atual)
          }}
          aoCopiarComCabecalho={() => {
            setMenu(false)
            void copiarEvolucao(true)
          }}
          aoMover={(d) => {
            const j = indice + d
            if (j < 0 || j >= lista.length) return
            const nova = [...lista]
            ;[nova[indice], nova[j]] = [nova[j], nova[indice]]
            setPacientes(nova.map((x, k) => ({ ...x, ordem: k })))
            nova.forEach((x, k) => x.ordem !== k && void repo.salvarRascunhoPaciente({ ordem: k }, x.id))
          }}
          aoAlta={async () => {
            setMenu(false)
            if (!(await salvarPaciente(atual, { alta_em: new Date().toISOString() }))) return
            setPacientes((l) => l && l.filter((x) => x.id !== atual.id))
            avisar(`${atual.nome.split(' ')[0]} recebeu alta e saiu da lista`)
          }}
          aoApagar={async () => {
            setMenu(false)
            try {
              await repo.apagarRascunhoPaciente(atual.id)
              setPacientes((l) => l && l.filter((x) => x.id !== atual.id))
              avisar('Paciente apagado do rascunho')
            } catch (e) {
              avisar((e as Error).message, 'erro')
            }
          }}
        />
      )}
    </div>
  )
}

function ItemLista({ p, ativo, feito, aoAbrir }: { p: RascunhoPaciente; ativo: boolean; feito: boolean; aoAbrir: () => void }) {
  const faltam = p.pendencias.filter((x) => !x.feito).length
  return (
    <button className="rascunho-item" aria-current={ativo || undefined} data-feito={feito} onClick={aoAbrir}>
      <span className="rascunho-marca">{feito ? <IconeCheck /> : null}</span>
      <span className="linha-principal">
        <strong>{p.nome}</strong>
        <span>{[p.leito && `Leito ${p.leito}`, p.idade != null && `${p.idade}a`, p.codigo_atendimento].filter(Boolean).join(' · ')}</span>
      </span>
      {faltam > 0 && <span className="rascunho-pendencias-n" title={`${faltam} pendências`}>{faltam}</span>}
    </button>
  )
}

function Pendencias({ itens, aoMudar }: { itens: Pendencia[]; aoMudar: (l: Pendencia[]) => void }) {
  const [novo, setNovo] = useState('')
  const abertas = itens.filter((i) => !i.feito).length
  return (
    <aside className="rascunho-pendencias painel">
      <div className="linha">
        <h3 className="secao-titulo espaco">Pendências para a alta</h3>
        <span className="etiqueta">{abertas ? `${abertas} em aberto` : itens.length ? 'tudo resolvido' : 'nenhuma'}</span>
      </div>
      <form
        className="lista-nova"
        onSubmit={(e) => {
          e.preventDefault()
          if (!novo.trim()) return
          aoMudar([...itens, { texto: novo.trim(), feito: false }])
          setNovo('')
        }}
      >
        <input className="entrada" placeholder="Ex.: raio-x de controle, liberar fisio…" value={novo} onChange={(e) => setNovo(e.target.value)} />
        <button className="botao botao-primario botao-icone" aria-label="Adicionar pendência">
          <IconeMais />
        </button>
      </form>
      <ul className="checklist">
        {itens.map((i, k) => (
          <li key={k} className="check-item" data-feito={i.feito}>
            <button
              className="check-caixa"
              aria-pressed={i.feito}
              aria-label={i.feito ? `Reabrir ${i.texto}` : `Resolver ${i.texto}`}
              onClick={() => aoMudar(itens.map((x, j) => (j === k ? { ...x, feito: !x.feito } : x)))}
            >
              <span>
                <IconeCheck />
              </span>
            </button>
            <span className="check-texto" style={{ paddingTop: 11 }}>
              {i.texto}
            </span>
            <button className="check-tirar" aria-label={`Tirar ${i.texto}`} onClick={() => aoMudar(itens.filter((_, j) => j !== k))}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}

function EditarPaciente({
  paciente,
  aoFechar,
  aoSalvar,
}: {
  paciente: RascunhoPaciente | null
  aoFechar: () => void
  aoSalvar: (c: Partial<RascunhoPaciente>) => Promise<void>
}) {
  const [nome, setNome] = useState(paciente?.nome ?? '')
  const [idade, setIdade] = useState(paciente?.idade != null ? String(paciente.idade) : '')
  const [codigo, setCodigo] = useState(paciente?.codigo_atendimento ?? '')
  const [leito, setLeito] = useState(paciente?.leito ?? '')
  const [diagnostico, setDiagnostico] = useState(paciente?.diagnostico ?? '')
  const [salvando, setSalvando] = useState(false)
  return (
    <Folha aberta aoFechar={aoFechar} titulo={paciente ? 'Dados do paciente' : 'Paciente da visita'}>
      <form
        className="pilha"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!nome.trim()) return
          setSalvando(true)
          await aoSalvar({
            nome: nome.trim(),
            idade: idade ? Math.min(130, Number(idade)) : null,
            codigo_atendimento: codigo.trim() || null,
            leito: leito.trim() || null,
            diagnostico: diagnostico.trim() || null,
          })
          setSalvando(false)
        }}
      >
        <label className="campo">
          <span className="campo-rotulo">Nome</span>
          <input className="entrada" autoFocus autoCapitalize="words" autoComplete="off" maxLength={160} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Idade</span>
            <input className="entrada" inputMode="numeric" value={idade} onChange={(e) => setIdade(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          </label>
          <label className="campo">
            <span className="campo-rotulo">Código de atendimento</span>
            <input className="entrada" autoComplete="off" maxLength={60} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </label>
          <label className="campo">
            <span className="campo-rotulo">Leito</span>
            <input className="entrada" autoComplete="off" maxLength={40} value={leito} onChange={(e) => setLeito(e.target.value)} />
          </label>
        </div>
        <label className="campo">
          <span className="campo-rotulo">Diagnóstico (opcional)</span>
          <input className="entrada" autoComplete="off" maxLength={300} value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} />
        </label>
        <button className="botao botao-primario botao-grande botao-bloco" disabled={salvando || !nome.trim()}>
          {salvando ? 'Salvando…' : paciente ? 'Salvar' : 'Adicionar à visita'}
        </button>
      </form>
    </Folha>
  )
}

function MenuPaciente({
  p,
  aoFechar,
  aoEditar,
  aoCopiarComCabecalho,
  aoMover,
  aoAlta,
  aoApagar,
}: {
  p: RascunhoPaciente
  aoFechar: () => void
  aoEditar: () => void
  aoCopiarComCabecalho: () => void
  aoMover: (d: -1 | 1) => void
  aoAlta: () => void
  aoApagar: () => void
}) {
  const [apagar, setApagar] = useState(false)
  return (
    <Folha aberta aoFechar={aoFechar} titulo={p.nome}>
      <div className="pilha">
        <button className="botao botao-secundario botao-bloco" onClick={aoCopiarComCabecalho}>
          <IconeCopiar /> Copiar com nome, idade e código
        </button>
        <button className="botao botao-secundario botao-bloco" onClick={aoEditar}>
          Editar dados (nome, idade, código, leito)
        </button>
        <div className="acoes-grandes">
          <button className="botao botao-secundario" onClick={() => aoMover(-1)}>
            ↑ Subir na lista
          </button>
          <button className="botao botao-secundario" onClick={() => aoMover(1)}>
            ↓ Descer na lista
          </button>
        </div>
        <button className="botao botao-primario botao-bloco" onClick={aoAlta}>
          <IconeCheck /> Alta (sai da lista, o histórico fica)
        </button>
        {apagar ? (
          <div className="acoes">
            <button className="botao botao-perigo" onClick={aoApagar}>
              <IconeLixo /> Apagar com as evoluções
            </button>
            <button className="botao botao-secundario" onClick={() => setApagar(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button className="botao botao-fantasma notas-apagar" onClick={() => setApagar(true)}>
            <IconeLixo /> Apagar do rascunho
          </button>
        )}
      </div>
    </Folha>
  )
}
