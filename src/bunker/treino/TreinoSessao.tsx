import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { Academia, Exercicio, Item, Serie, Sessao } from '../dados/tipos'
import { ir, rota } from '../app/rota'
import { Carregando, Falha, Flutuante, Folha, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeCheck, IconeLixo, IconeMais, IconeReticencias } from '../ui/icones'
import { dataLonga, duracao, faixa, hora, minutosSegundos, quando } from '../ui/formato'
import { ehDeload, fechouTopo, planejarSeries, type SeriePlanejada } from '../../dominio/planejamento'
import { letraDoPar } from './estado'
import { encerrarModoAcademia, iniciarModoAcademia } from '../auth/Bloqueio'

// Treino em andamento, pensado para a academia: um exercício aberto por vez, um botão grande para
// salvar a próxima série, descanso com aviso sonoro e a tela acesa até terminar.

type Dados = {
  sessao: Sessao
  academia: Academia
  itens: Item[]
  series: Serie[]
  anteriores: Record<string, Serie[]>
}

async function carregar(sessaoId: string): Promise<Dados> {
  const [sessao, academia, series] = await Promise.all([repo.sessao(sessaoId), repo.academia(), repo.seriesDaSessao(sessaoId)])
  if (!sessao) throw new Error('Treino não encontrado. Ele pode ter sido apagado.')
  const itens = academia.itens.filter((i) => i.ficha_id === sessao.ficha_id)
  const anteriores = await repo.ultimasSeries([...new Set(itens.map((i) => i.exercicio_id))], sessao.id)
  return { sessao, academia, itens, series, anteriores }
}

export function TreinoSessao({ sessaoId }: { sessaoId: string }) {
  const { dados, erro, carregando, recarregar } = useDados(() => carregar(sessaoId), [sessaoId])
  if (erro)
    return (
      <div className="pagina">
        <Voltar para={rota('/treino')}>Treino</Voltar>
        <Falha erro={erro} tentar={recarregar} />
      </div>
    )
  if (carregando && !dados)
    return (
      <div className="pagina">
        <Carregando linhas={4} />
      </div>
    )
  if (!dados) return null
  return <Sessao_ dados={dados} />
}

type Descanso = { fim: number; total: number; proximo: string } | null

/** Descanso quando a ficha não define um (2 min). */
const DESCANSO_PADRAO = 120

/** Linhas de série de um item: as planejadas + as extras que a pessoa acrescentou ou já salvou. */
function linhasDoItem(plano: SeriePlanejada[], feitas: Serie[], extras: number): SeriePlanejada[] {
  const linhas = [...plano]
  const maxNumero = Math.max(plano.length, ...feitas.map((f) => f.numero))
  for (let n = plano.length + 1; n <= maxNumero + extras; n++) {
    const base = linhas.at(-1)!
    linhas.push({ ...base, numero: n, tipo: base.tipo === 'principal' ? 'apoio' : base.tipo })
  }
  return linhas
}

// ── Tela acesa e bipe ────────────────────────────────────────────────────

function useTelaAcesa(ligada: boolean) {
  useEffect(() => {
    if (!ligada || !('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | null = null
    const pedir = () =>
      navigator.wakeLock.request('screen').then(
        (t) => (trava = t),
        () => {},
      )
    void pedir()
    const voltar = () => document.visibilityState === 'visible' && void pedir()
    document.addEventListener('visibilitychange', voltar)
    return () => {
      document.removeEventListener('visibilitychange', voltar)
      void trava?.release().catch(() => {})
    }
  }, [ligada])
}

let audio: AudioContext | null = null
/** Destrava o áudio num toque (exigência do iPhone) para o bipe do fim do descanso tocar depois. */
function prepararSom() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    /* sem áudio */
  }
}
function bipe() {
  if (!audio) return
  const t = audio.currentTime
  for (const [i, f] of [880, 1175].entries()) {
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t + i * 0.22)
    g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.22 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.22 + 0.2)
    o.connect(g).connect(audio.destination)
    o.start(t + i * 0.22)
    o.stop(t + i * 0.22 + 0.21)
  }
}

// ── Tela ─────────────────────────────────────────────────────────────────

function Sessao_({ dados }: { dados: Dados }) {
  const { sessao, academia, itens, anteriores } = dados
  const [series, setSeries] = useState<Serie[]>(dados.series)
  const [extras, setExtras] = useState<Record<string, number>>({})
  const [descanso, setDescanso] = useState<Descanso>(null)
  const [concluindo, setConcluindo] = useState(false)
  const [menu, setMenu] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  const avisar = useAviso()
  const encerrado = Boolean(sessao.concluida_em)

  useTelaAcesa(!encerrado)

  // Treino aberto e não concluído: garante o modo academia (1 h sem pedir senha; não encurta se já estiver ligado).
  useEffect(() => {
    if (!encerrado) iniciarModoAcademia()
  }, [encerrado])

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const rodadaInfo = academia.plano?.rodadas.find((r) => r.numero === sessao.rodada)
  const deload = ehDeload(rodadaInfo?.rir)
  const rirNumero = rodadaInfo?.rir && /^\d/.test(rodadaInfo.rir) ? Number(rodadaInfo.rir.split('-').at(-1)) : null
  const exercicios = useMemo(() => new Map(academia.exercicios.map((e) => [e.id, e])), [academia.exercicios])

  const planos = useMemo(
    () =>
      new Map(
        itens.map((i) => [
          i.id,
          planejarSeries(i, {
            deload,
            anteriores: (anteriores[i.exercicio_id] ?? []).map((s) => ({ numero: s.numero, kg: s.kg, reps: s.reps, tipo: s.tipo })),
          }),
        ]),
      ),
    [itens, anteriores, deload],
  )

  const feitasDo = useCallback(
    (itemId: string, lista = series) => lista.filter((s) => s.item_id === itemId).sort((a, b) => a.numero - b.numero),
    [series],
  )
  const linhasDo = useCallback(
    (item: Item, lista = series) => linhasDoItem(planos.get(item.id)!, feitasDo(item.id, lista), extras[item.id] ?? 0),
    [planos, feitasDo, extras, series],
  )

  const pares = useMemo(() => {
    const grupos = new Map<string, Item[]>()
    for (const i of itens) grupos.set(letraDoPar(i.par), [...(grupos.get(letraDoPar(i.par)) ?? []), i])
    return [...grupos.entries()]
  }, [itens])

  /**
   * Próximo exercício: dentro do par, o que tem menos séries feitas (alterna A1 → A2 → A1…);
   * par terminado, segue para o próximo par com séries pendentes.
   */
  const proximoDepois = useCallback(
    (itemAtual: Item | null, lista: Serie[]): Item | null => {
      const feitas = (i: Item) => feitasDo(i.id, lista).length
      const pendente = (i: Item) => feitas(i) < linhasDo(i, lista).length
      const ordemPares = pares.map(([, l]) => l)
      const idxPar = itemAtual ? ordemPares.findIndex((l) => l.some((i) => i.id === itemAtual.id)) : 0
      for (let k = 0; k < ordemPares.length; k++) {
        const doPar = ordemPares[(Math.max(0, idxPar) + k) % ordemPares.length].filter(pendente)
        if (doPar.length === 0) continue
        if (k === 0 && itemAtual) {
          const outros = doPar.filter((i) => i.id !== itemAtual.id)
          return [...(outros.length ? outros : doPar)].sort((a, b) => feitas(a) - feitas(b))[0]
        }
        return [...doPar].sort((a, b) => feitas(a) - feitas(b))[0]
      }
      return null
    },
    [pares, feitasDo, linhasDo],
  )

  const atual = proximoDepois(null, series)
  const [foco, setFoco] = useState<string | null>(null)
  const destaque = foco ?? atual?.id ?? null

  const totalPlanejado = itens.reduce((t, i) => t + linhasDo(i).length, 0)
  const feitas = series.length
  const decorrido = (encerrado ? new Date(sessao.concluida_em!).getTime() : agora) - new Date(sessao.iniciada_em).getTime()

  const aoSalvar = (s: Serie, item: Item, nova: boolean) => {
    const lista = [...series.filter((x) => x.id !== s.id), s]
    setSeries(lista)
    if (!nova || encerrado) return
    const prox = proximoDepois(item, lista)
    setFoco(prox?.id ?? null)
    // Mudou de exercício: leva a tela até ele.
    if (prox && prox.id !== item.id) {
      setTimeout(() => document.getElementById(`ex-${prox.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
    }
    const nomeProx = prox ? `${prox.par} · ${exercicios.get(prox.exercicio_id)?.nome ?? ''}` : 'Fim do treino'
    const descansoS = item.descanso_s ?? DESCANSO_PADRAO
    if (prox) setDescanso({ fim: Date.now() + descansoS * 1000, total: descansoS, proximo: nomeProx })
    else setConcluindo(true)
  }

  const aoApagar = (ids: string[]) => setSeries((lista) => lista.filter((x) => !ids.includes(x.id)))

  const apagarTreino = async () => {
    try {
      await repo.apagarSessao(sessao.id)
      encerrarModoAcademia()
      avisar('Treino apagado')
      ir('/treino')
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  return (
    <div className="pagina pagina-treino" onPointerDown={prepararSom} data-treino-encerrado={encerrado || undefined}>
      <div className="sessao-barra">
        <Voltar para={rota('/treino')}>Treino</Voltar>
        <span className="espaco" />
        <span className="sessao-barra-tempo num">{duracao(decorrido)}</span>
        <button className="botao botao-primario botao-pequeno" onClick={() => setConcluindo(true)}>
          {encerrado ? 'Salvar' : 'Concluir'}
        </button>
        <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => setMenu(true)} aria-label="Opções do treino">
          <IconeReticencias />
        </button>
      </div>

      <header className="sessao-cabecalho">
        <h1 className="titulo titulo-medio">{sessao.ficha_nome}</h1>
        <div className="sessao-meta">
          <span>
            {encerrado ? `${dataLonga(sessao.iniciada_em)}, ` : 'Começou '}às {hora(sessao.iniciada_em)}
          </span>
          <span>Rodada {sessao.rodada ?? '—'}</span>
          <span>{deload ? 'Deload' : rodadaInfo ? `RIR ${rodadaInfo.rir}` : 'Livre'}</span>
        </div>
        <div className="linha">
          <div className="progresso-treino espaco" role="progressbar" aria-valuenow={feitas} aria-valuemax={totalPlanejado}>
            <span style={{ width: `${Math.min(100, (feitas / Math.max(1, totalPlanejado)) * 100)}%` }} />
          </div>
          <span className="discreto num">
            {feitas}/{totalPlanejado} séries
          </span>
        </div>
        {encerrado && <p className="aviso">Treino concluído. Pode corrigir qualquer número: mude e toque em ✓.</p>}
      </header>

      {pares.map(([letra, doPar]) => (
        <section className="sessao-par" key={letra} aria-label={doPar.length > 1 ? `Par ${letra}` : `Bloco ${letra}`}>
          <p className="sessao-par-rotulo">
            {doPar.length > 1 ? `Par ${letra} · alterne os dois` : `Bloco ${letra}`}
            <span>descanso {minutosSegundos(doPar[0].descanso_s ?? DESCANSO_PADRAO)}</span>
          </p>
          {doPar.map((item) => (
            <CartaoExercicio
              key={item.id}
              item={item}
              exercicio={exercicios.get(item.exercicio_id)!}
              linhas={linhasDo(item)}
              planejadas={planos.get(item.id)!.length}
              feitas={feitasDo(item.id)}
              anteriores={anteriores[item.exercicio_id] ?? []}
              sessao={sessao}
              rirAlvo={rirNumero}
              destaque={!encerrado && destaque === item.id}
              aoExtra={() => setExtras((e) => ({ ...e, [item.id]: (e[item.id] ?? 0) + 1 }))}
              aoSalvar={aoSalvar}
              aoApagar={aoApagar}
            />
          ))}
        </section>
      ))}

      <div className="sessao-fim" style={{ paddingBottom: descanso ? 96 : 0 }}>
        <button className="botao botao-primario botao-grande botao-bloco" onClick={() => setConcluindo(true)}>
          {encerrado ? 'Salvar observações' : 'Concluir treino'}
        </button>
      </div>

      {descanso && (
        <Cronometro
          descanso={descanso}
          agora={agora}
          aoFechar={() => setDescanso(null)}
          aoSomar={(s) => setDescanso((d) => d && { ...d, fim: Math.max(Date.now(), d.fim + s * 1000), total: Math.max(5, d.total + s) })}
        />
      )}

      <Folha aberta={concluindo} aoFechar={() => setConcluindo(false)} titulo={encerrado ? 'Treino salvo' : 'Concluir treino'}>
        <Conclusao
          sessao={sessao}
          series={series}
          totalPlanejado={totalPlanejado}
          duracaoMs={decorrido}
          aoConcluir={async (obs) => {
            try {
              await repo.concluirSessao(sessao.id, obs, sessao.concluida_em ?? new Date().toISOString())
              if (!encerrado) encerrarModoAcademia()
              avisar('Treino salvo')
              ir('/treino')
            } catch (e) {
              avisar((e as Error).message, 'erro')
            }
          }}
        />
      </Folha>

      <Folha aberta={menu} aoFechar={() => setMenu(false)} titulo="Treino">
        <MenuTreino seriesFeitas={series.length} aoApagar={apagarTreino} />
      </Folha>
    </div>
  )
}

function MenuTreino({ seriesFeitas, aoApagar }: { seriesFeitas: number; aoApagar: () => Promise<void> }) {
  const [confirmar, setConfirmar] = useState(false)
  return confirmar ? (
    <div className="pilha">
      <p className="subtitulo">
        Apagar este treino{seriesFeitas > 0 ? ` e as ${seriesFeitas} séries salvas` : ''}? Ele some do histórico e do progresso. Não dá
        para desfazer.
      </p>
      <div className="acoes">
        <button className="botao botao-perigo" onClick={() => void aoApagar()}>
          <IconeLixo /> Apagar de vez
        </button>
        <button className="botao botao-secundario" onClick={() => setConfirmar(false)}>
          Cancelar
        </button>
      </div>
    </div>
  ) : (
    <button className="botao botao-perigo botao-bloco" onClick={() => setConfirmar(true)}>
      <IconeLixo /> Apagar este treino
    </button>
  )
}

// ── Exercício: tabela Série · Anterior · Kg · Reps · ✓ ────────────────────

type Edicao = { kg?: string; reps?: string }

const paraNumero = (t: string | undefined) => {
  if (t == null || t.trim() === '') return null
  const n = Number(t.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}
const textoKg = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

function CartaoExercicio({
  item,
  exercicio,
  linhas,
  planejadas,
  feitas,
  anteriores,
  sessao,
  rirAlvo,
  destaque,
  aoExtra,
  aoSalvar,
  aoApagar,
}: {
  item: Item
  exercicio: Exercicio
  linhas: SeriePlanejada[]
  planejadas: number
  feitas: Serie[]
  anteriores: Serie[]
  sessao: Sessao
  rirAlvo: number | null
  destaque: boolean
  aoExtra: () => void
  aoSalvar: (s: Serie, item: Item, nova: boolean) => void
  aoApagar: (ids: string[]) => void
}) {
  const [edicao, setEdicao] = useState<Record<number, Edicao>>({})
  const [salvando, setSalvando] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const avisar = useAviso()
  const passo = item.por_lado ? 1 : 2.5

  // Na última vez bateu o topo da faixa em todas as séries: hoje a sugestão já sobe a carga.
  const subir =
    anteriores.length > 0 &&
    fechouTopo(anteriores.map((a) => ({ reps: a.reps, max: linhas.find((l) => l.numero === a.numero)?.max ?? linhas.at(-1)?.max ?? 0 })))

  /** O que a linha sugere quando está vazia: carga da última vez (+ anilha se bateu o topo) ou a série anterior de hoje. */
  const sugestao = (l: SeriePlanejada) => {
    const anteriorHoje = feitas.filter((f) => f.numero < l.numero).at(-1)
    let kg = l.kgSugerido ?? anteriorHoje?.kg ?? null
    let reps = l.repsSugeridas
    if (subir && l.origem === 'ultima' && kg != null) {
      kg = Math.round((kg + passo) * 100) / 100
      reps = l.min
    }
    if (anteriorHoje && l.origem !== 'ultima') kg = anteriorHoje.kg
    return { kg, reps: reps ?? l.max }
  }

  const valores = (l: SeriePlanejada) => {
    const salva = feitas.find((f) => f.numero === l.numero)
    const e = edicao[l.numero] ?? {}
    const sug = sugestao(l)
    return {
      salva,
      kgTexto: e.kg ?? (salva ? textoKg(salva.kg) : ''),
      repsTexto: e.reps ?? (salva ? String(salva.reps) : ''),
      kgFinal: paraNumero(e.kg) ?? salva?.kg ?? sug.kg,
      repsFinal: paraNumero(e.reps) ?? salva?.reps ?? sug.reps,
      sug,
      alterada: Boolean(salva && (e.kg != null || e.reps != null) && (paraNumero(e.kg) ?? salva.kg) + '|' + (paraNumero(e.reps) ?? salva.reps) !== salva.kg + '|' + salva.reps),
    }
  }

  const salvar = async (l: SeriePlanejada) => {
    const v = valores(l)
    if (v.kgFinal == null || v.repsFinal == null || v.repsFinal <= 0) return avisar('Preencha o peso e as repetições', 'erro')
    setSalvando(l.numero)
    try {
      const s = v.salva
        ? await repo.atualizarSerie(v.salva.id, { kg: v.kgFinal, reps: Math.round(v.repsFinal) })
        : await repo.salvarSerie({
            sessao_id: sessao.id,
            exercicio_id: item.exercicio_id,
            item_id: item.id,
            numero: l.numero,
            tipo: l.tipo,
            kg: v.kgFinal,
            reps: Math.round(v.repsFinal),
            rir: rirAlvo,
            rpe: null,
            descanso_s: item.descanso_s,
            lado: null,
            observacao: null,
          })
      setEdicao(({ [l.numero]: _, ...resto }) => resto)
      navigator.vibrate?.(25)
      aoSalvar(s, item, !v.salva)
      if (v.salva) avisar(`Série ${l.numero} corrigida`)
    } catch (e) {
      avisar(`Não salvou: ${(e as Error).message}`, 'erro')
    } finally {
      setSalvando(null)
    }
  }

  const apagar = async (lista: Serie[]) => {
    try {
      for (const s of lista) await repo.apagarSerie(s.id)
      aoApagar(lista.map((s) => s.id))
      setEdicao({})
      avisar(lista.length === 1 ? `Série ${lista[0].numero} apagada` : `${lista.length} séries apagadas`)
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const completo = feitas.length >= linhas.length
  const meta = linhas.length ? `${linhas.length} × ${faixa(linhas.at(-1)!.min, linhas.at(-1)!.max)}` : ''
  const quandoAnterior = anteriores.at(-1)?.feita_em

  return (
    <article className="cartao-ex" id={`ex-${item.id}`} data-aberto={destaque} data-completo={completo}>
      <div className="cartao-ex-topo">
        <span className="exercicio-letra">{completo ? <IconeCheck /> : item.par || '·'}</span>
        <span className="cartao-ex-titulo">
          <strong>{exercicio.nome}</strong>
          <span>
            Meta {meta} reps
            {exercicio.soma_peso_corporal && ' · peso = carga adicional'}
          </span>
        </span>
        <button className="botao botao-fantasma botao-icone botao-icone-pequeno" onClick={() => setMenu(true)} aria-label={`Opções de ${exercicio.nome}`}>
          <IconeReticencias />
        </button>
      </div>

      {(subir || quandoAnterior) && (
        <p className="cartao-ex-dica" data-subir={subir}>
          {subir
            ? `Você bateu o topo na última vez: hoje tente ${textoKg(sugestao(linhas[0]).kg)} kg.`
            : `Pesos da última vez (${quando(quandoAnterior!)}) já sugeridos.`}
        </p>
      )}

      <div className="tabela-series" role="table" aria-label={`Séries de ${exercicio.nome}`}>
        <div className="tabela-series-cab" role="row">
          <span role="columnheader">Série</span>
          <span role="columnheader">Anterior</span>
          <span role="columnheader">Kg</span>
          <span role="columnheader">Reps</span>
          <span role="columnheader" className="so-leitor">
            Feita
          </span>
        </div>
        {linhas.map((l) => {
          const v = valores(l)
          const ant = anteriores.find((a) => a.numero === l.numero)
          const feita = Boolean(v.salva && !v.alterada)
          return (
            <div className="tabela-series-linha" role="row" key={l.numero} data-feita={feita} data-alterada={v.alterada}>
              <span className="ts-numero" role="cell">
                {l.numero}
                {l.tipo === 'principal' && <small>pesada</small>}
                {l.numero > planejadas && <small>extra</small>}
              </span>
              <button
                className="ts-anterior"
                role="cell"
                disabled={!ant}
                onClick={() => ant && setEdicao((x) => ({ ...x, [l.numero]: { kg: textoKg(ant.kg), reps: String(ant.reps) } }))}
                aria-label={ant ? `Usar ${textoKg(ant.kg)} kg × ${ant.reps} da última vez` : 'Sem registro anterior'}
              >
                {ant ? `${textoKg(ant.kg)}×${ant.reps}` : '—'}
              </button>
              <input
                className="ts-campo"
                role="cell"
                inputMode="decimal"
                enterKeyHint="next"
                aria-label={`Peso da série ${l.numero}, em kg`}
                placeholder={textoKg(v.sug.kg) || 'kg'}
                value={v.kgTexto}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setEdicao((x) => ({ ...x, [l.numero]: { ...x[l.numero], kg: e.target.value.replace(/[^\d.,]/g, '') } }))}
              />
              <input
                className="ts-campo"
                role="cell"
                inputMode="numeric"
                enterKeyHint="done"
                aria-label={`Repetições da série ${l.numero}`}
                placeholder={v.sug.reps ? String(v.sug.reps) : 'reps'}
                value={v.repsTexto}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setEdicao((x) => ({ ...x, [l.numero]: { ...x[l.numero], reps: e.target.value.replace(/\D/g, '') } }))}
                onKeyDown={(e) => e.key === 'Enter' && void salvar(l)}
              />
              <span role="cell">
                {feita ? (
                  <BotaoSalva numero={l.numero} aoApagar={() => void apagar([v.salva!])} />
                ) : (
                  <button
                    className="ts-check"
                    data-alterada={v.alterada}
                    disabled={salvando === l.numero}
                    onClick={() => void salvar(l)}
                    aria-label={v.alterada ? `Salvar correção da série ${l.numero}` : `Marcar série ${l.numero} como feita`}
                  >
                    <IconeCheck />
                  </button>
                )}
              </span>
            </div>
          )
        })}
      </div>

      <div className="cartao-ex-rodape">
        <button className="botao botao-fantasma botao-pequeno" onClick={aoExtra}>
          <IconeMais /> Série
        </button>
        <span className="espaco" />
        {completo && <span className="cartao-ex-pronto-mini">Exercício feito ✓</span>}
      </div>

      <Folha aberta={menu} aoFechar={() => setMenu(false)} titulo={exercicio.nome}>
        <MenuExercicio
          exercicioId={exercicio.id}
          feitas={feitas}
          aoExtra={() => {
            aoExtra()
            setMenu(false)
          }}
          aoApagarTudo={async () => {
            await apagar(feitas)
            setMenu(false)
          }}
        />
      </Folha>
    </article>
  )
}

function MenuExercicio({
  exercicioId,
  feitas,
  aoExtra,
  aoApagarTudo,
}: {
  exercicioId: string
  feitas: Serie[]
  aoExtra: () => void
  aoApagarTudo: () => Promise<void>
}) {
  const [confirmar, setConfirmar] = useState(false)
  return (
    <div className="pilha">
      <a className="botao botao-secundario botao-bloco" href={rota(`/treino/exercicio/${exercicioId}`)}>
        Ver progresso deste exercício
      </a>
      <button className="botao botao-secundario botao-bloco" onClick={aoExtra}>
        <IconeMais /> Adicionar uma série
      </button>
      {feitas.length > 0 &&
        (confirmar ? (
          <div className="pilha">
            <p className="subtitulo">Apagar as {feitas.length} séries que você fez neste exercício hoje? O resto do treino continua.</p>
            <div className="acoes">
              <button className="botao botao-perigo" onClick={() => void aoApagarTudo()}>
                <IconeLixo /> Apagar as séries
              </button>
              <button className="botao botao-secundario" onClick={() => setConfirmar(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button className="botao botao-perigo botao-bloco" onClick={() => setConfirmar(true)}>
            <IconeLixo /> Apagar o que fiz neste exercício
          </button>
        ))}
    </div>
  )
}

/** ✓ de série feita: o primeiro toque pergunta, o segundo apaga (evita apagar sem querer com a mão suada). */
function BotaoSalva({ numero, aoApagar }: { numero: number; aoApagar: () => void }) {
  const [armado, setArmado] = useState(false)
  useEffect(() => {
    if (!armado) return
    const t = setTimeout(() => setArmado(false), 3000)
    return () => clearTimeout(t)
  }, [armado])
  return armado ? (
    <button className="ts-check" data-feita data-armado onClick={aoApagar} aria-label={`Confirmar: apagar a série ${numero}`}>
      <IconeLixo />
    </button>
  ) : (
    <button className="ts-check" data-feita onClick={() => setArmado(true)} aria-label={`Série ${numero} feita. Toque duas vezes para apagar.`}>
      <IconeCheck />
    </button>
  )
}

// ── Descanso ─────────────────────────────────────────────────────────────

function Cronometro({
  descanso,
  agora,
  aoFechar,
  aoSomar,
}: {
  descanso: NonNullable<Descanso>
  agora: number
  aoFechar: () => void
  aoSomar: (s: number) => void
}) {
  const restante = Math.round((descanso.fim - agora) / 1000)
  const terminou = restante <= 0
  const avisou = useRef(false)
  useEffect(() => {
    if (terminou && !avisou.current) {
      avisou.current = true
      navigator.vibrate?.([200, 90, 200])
      bipe()
    }
    if (!terminou) avisou.current = false
  }, [terminou])
  useEffect(() => {
    if (restante < -120) aoFechar()
  }, [restante, aoFechar])
  const pct = Math.max(0, Math.min(1, restante / descanso.total))
  return (
    <Flutuante>
      <div className="descanso2" data-fim={terminou} role="timer" aria-live="off">
        <div className="descanso2-barra" style={{ transform: `scaleX(${pct})` }} />
        <div className="descanso2-conteudo">
          <div className="descanso2-texto">
            <span className="descanso2-rotulo">{terminou ? 'Bora, próxima série' : 'Descansando'}</span>
            <span className="descanso2-tempo num">{terminou ? `+${minutosSegundos(-restante)}` : minutosSegundos(restante)}</span>
            <span className="descanso2-proximo">Próximo: {descanso.proximo}</span>
          </div>
          <div className="descanso2-acoes">
            <button className="botao" onClick={() => aoSomar(-15)} aria-label="Menos 15 segundos">
              −15
            </button>
            <button className="botao" onClick={() => aoSomar(15)} aria-label="Mais 15 segundos">
              +15
            </button>
            <button className="botao botao-claro" onClick={aoFechar}>
              {terminou ? 'Ok' : 'Pular'}
            </button>
          </div>
        </div>
      </div>
    </Flutuante>
  )
}

// ── Conclusão ────────────────────────────────────────────────────────────

function Conclusao({
  sessao,
  series,
  totalPlanejado,
  duracaoMs,
  aoConcluir,
}: {
  sessao: Sessao
  series: Serie[]
  totalPlanejado: number
  duracaoMs: number
  aoConcluir: (obs: string | null) => Promise<void>
}) {
  const [obs, setObs] = useState(sessao.observacoes ?? '')
  const [salvando, setSalvando] = useState(false)
  const reps = series.reduce((t, s) => t + s.reps, 0)
  return (
    <div className="pilha-4">
      <div className="numeros" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="numero">
          <span className="numero-rotulo">Séries</span>
          <span className="numero-valor">
            {series.length}
            <small>/{totalPlanejado}</small>
          </span>
        </div>
        <div className="numero">
          <span className="numero-rotulo">Repetições</span>
          <span className="numero-valor">{reps}</span>
        </div>
        <div className="numero">
          <span className="numero-rotulo">Duração</span>
          <span className="numero-valor" style={{ fontSize: 22 }}>
            {duracao(duracaoMs)}
          </span>
        </div>
      </div>
      {series.length < totalPlanejado && !sessao.concluida_em && (
        <p className="aviso">Faltam {totalPlanejado - series.length} séries. Pode concluir assim mesmo: o que foi feito fica salvo.</p>
      )}
      <label className="campo">
        <span className="campo-rotulo">Como foi? (opcional)</span>
        <textarea className="area" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Sono, dor, energia, ajustes…" />
      </label>
      <button
        className="botao botao-primario botao-grande botao-bloco"
        disabled={salvando}
        onClick={async () => {
          setSalvando(true)
          await aoConcluir(obs.trim() || null)
          setSalvando(false)
        }}
      >
        {salvando ? 'Salvando…' : sessao.concluida_em ? 'Salvar' : 'Concluir treino'}
      </button>
    </div>
  )
}
