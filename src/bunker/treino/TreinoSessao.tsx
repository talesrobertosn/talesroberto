import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { repo } from '../dados/repo'
import type { Academia, Exercicio, Item, Serie, Sessao } from '../dados/tipos'
import { ir, rota } from '../app/rota'
import { Carregando, Falha, Flutuante, Folha, Passo, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeCheck, IconeLixo, IconeMais, IconeReticencias } from '../ui/icones'
import { dataLonga, duracao, faixa, hora, kg as fmtKg, minutosSegundos } from '../ui/formato'
import { ehDeload, fechouTopo, planejarSeries, type SeriePlanejada } from '../../dominio/planejamento'
import { letraDoPar } from './estado'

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

/** "32,5 kg × 10, 9, 8" quando a carga é a mesma; senão "32,5×10 · 30×9". */
function resumoSeries(lista: Pick<Serie, 'kg' | 'reps'>[]) {
  if (lista.length === 0) return ''
  if (lista.every((s) => s.kg === lista[0].kg)) return `${fmtKg(lista[0].kg)} kg × ${lista.map((s) => s.reps).join(', ')}`
  return lista.map((s) => `${fmtKg(s.kg)}×${s.reps}`).join(' · ')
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
  const [aberto, setAberto] = useState<string | null>(null)
  const avisar = useAviso()
  const encerrado = Boolean(sessao.concluida_em)

  useTelaAcesa(!encerrado)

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
    (itemId: string) => series.filter((s) => s.item_id === itemId).sort((a, b) => a.numero - b.numero),
    [series],
  )
  const linhasDo = useCallback(
    (item: Item) => linhasDoItem(planos.get(item.id)!, feitasDo(item.id), extras[item.id] ?? 0),
    [planos, feitasDo, extras],
  )
  const completo = useCallback((item: Item) => feitasDo(item.id).length >= linhasDo(item).length, [feitasDo, linhasDo])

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
    (itemAtual: Item | null, listaSeries: Serie[]): Item | null => {
      const feitas = (id: string) => listaSeries.filter((s) => s.item_id === id).length
      const pendente = (i: Item) => feitas(i.id) < linhasDoItem(planos.get(i.id)!, listaSeries.filter((s) => s.item_id === i.id), extras[i.id] ?? 0).length
      const ordemPares = pares.map(([, l]) => l)
      const idxPar = itemAtual ? ordemPares.findIndex((l) => l.some((i) => i.id === itemAtual.id)) : 0
      for (let k = 0; k < ordemPares.length; k++) {
        const doPar = ordemPares[(Math.max(0, idxPar) + k) % ordemPares.length].filter(pendente)
        if (doPar.length === 0) continue
        if (k === 0 && itemAtual) {
          const outros = doPar.filter((i) => i.id !== itemAtual.id)
          const candidatos = outros.length ? outros : doPar
          return [...candidatos].sort((a, b) => feitas(a.id) - feitas(b.id))[0]
        }
        return [...doPar].sort((a, b) => feitas(a.id) - feitas(b.id))[0]
      }
      return null
    },
    [pares, planos, extras],
  )

  // Ao abrir: o primeiro exercício com séries pendentes.
  useEffect(() => {
    if (aberto == null) setAberto(proximoDepois(null, series)?.id ?? itens[0]?.id ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const totalPlanejado = itens.reduce((t, i) => t + linhasDo(i).length, 0)
  const feitas = series.length
  const decorrido = (encerrado ? new Date(sessao.concluida_em!).getTime() : agora) - new Date(sessao.iniciada_em).getTime()

  const aoSalvar = (s: Serie, item: Item, nova: boolean) => {
    const lista = [...series.filter((x) => x.id !== s.id), s]
    setSeries(lista)
    if (!nova || encerrado) return
    const prox = proximoDepois(item, lista)
    if (prox) setAberto(prox.id)
    const nomeProx = prox ? `${prox.par} ${exercicios.get(prox.exercicio_id)?.nome ?? ''}` : 'Fim do treino'
    if (item.descanso_s && prox) setDescanso({ fim: Date.now() + item.descanso_s * 1000, total: item.descanso_s, proximo: nomeProx })
    if (!prox) setConcluindo(true)
  }

  const aoApagar = (id: string) => setSeries((atual) => atual.filter((x) => x.id !== id))

  const apagarTreino = async () => {
    try {
      await repo.apagarSessao(sessao.id)
      avisar('Treino apagado')
      ir('/treino')
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  return (
    <div className="pagina pagina-treino" onPointerDown={prepararSom}>
      <div className="sessao-topo">
        <Voltar para={rota('/treino')}>Treino</Voltar>
        <span className="espaco" />
        <button className="botao botao-fantasma botao-icone" onClick={() => setMenu(true)} aria-label="Opções do treino">
          <IconeReticencias />
        </button>
      </div>

      <header className="sessao-cabecalho">
        <div className="linha" style={{ alignItems: 'flex-end' }}>
          <div className="espaco" style={{ minWidth: 0 }}>
            <p className="sobrescrito">
              {encerrado ? `${dataLonga(sessao.iniciada_em)} · ${hora(sessao.iniciada_em)}` : 'Treinando agora'}
            </p>
            <h1 className="titulo titulo-medio">{sessao.ficha_nome}</h1>
          </div>
          <div className="sessao-relogio" aria-label="Tempo de treino">
            <strong className="num">{duracao(decorrido)}</strong>
            <span>{encerrado ? 'duração' : 'treinando'}</span>
          </div>
        </div>
        <div className="sessao-meta">
          <span>Rodada {sessao.rodada ?? '—'}</span>
          <span>{deload ? 'Deload' : rodadaInfo ? `RIR ${rodadaInfo.rir}` : 'Livre'}</span>
          <span className="num">
            {feitas}/{totalPlanejado} séries
          </span>
        </div>
        <div className="progresso-treino" role="progressbar" aria-valuenow={feitas} aria-valuemax={totalPlanejado}>
          <span style={{ width: `${Math.min(100, (feitas / Math.max(1, totalPlanejado)) * 100)}%` }} />
        </div>
        {rodadaInfo?.carga && <p className="discreto">{rodadaInfo.carga}</p>}
        {encerrado && <p className="aviso">Treino concluído. Pode corrigir qualquer série: mude os números e toque em ✓.</p>}
      </header>

      {pares.map(([letra, doPar]) => (
        <section className="sessao-par" key={letra} aria-label={doPar.length > 1 ? `Par ${letra}` : `Bloco ${letra}`}>
          <p className="sessao-par-rotulo">
            {doPar.length > 1 ? `Par ${letra} · alterne os dois` : `Bloco ${letra}`}
            {doPar[0].descanso_s != null && <span>descanso {minutosSegundos(doPar[0].descanso_s)}</span>}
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
              aberto={aberto === item.id}
              completo={completo(item)}
              aoAbrir={() => setAberto(aberto === item.id ? null : item.id)}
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
        Apagar este treino {seriesFeitas > 0 ? `e as ${seriesFeitas} séries salvas` : ''}? Ele some do histórico e do progresso. Não dá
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
    <div className="pilha">
      <button className="botao botao-perigo botao-bloco" onClick={() => setConfirmar(true)}>
        <IconeLixo /> Apagar este treino
      </button>
    </div>
  )
}

// ── Exercício ────────────────────────────────────────────────────────────

function CartaoExercicio({
  item,
  exercicio,
  linhas,
  planejadas,
  feitas,
  anteriores,
  sessao,
  rirAlvo,
  aberto,
  completo,
  aoAbrir,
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
  aberto: boolean
  completo: boolean
  aoAbrir: () => void
  aoExtra: () => void
  aoSalvar: (s: Serie, item: Item, nova: boolean) => void
  aoApagar: (id: string) => void
}) {
  const cartao = useRef<HTMLElement>(null)
  // Valores em edição de cada linha (kg, reps), para o botão grande salvar o que está na tela.
  const [valores, setValores] = useState<Record<number, { kg: number | ''; reps: number | '' }>>({})
  const [salvando, setSalvando] = useState<number | null>(null)
  const avisar = useAviso()

  useEffect(() => {
    if (aberto) {
      const t = setTimeout(() => cartao.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
      return () => clearTimeout(t)
    }
  }, [aberto])

  const valor = (l: SeriePlanejada) => {
    const salva = feitas.find((f) => f.numero === l.numero)
    const v = valores[l.numero]
    // Série nova sem edição: herda o que foi feito na série anterior deste treino (mesma carga é o mais comum).
    const anteriorHoje = feitas.filter((f) => f.numero < l.numero).at(-1)
    return {
      kg: v?.kg ?? salva?.kg ?? (anteriorHoje && l.origem !== 'ultima' ? anteriorHoje.kg : l.kgSugerido) ?? '',
      reps: v?.reps ?? salva?.reps ?? l.repsSugeridas ?? '',
    }
  }

  const salvar = async (l: SeriePlanejada) => {
    const { kg, reps } = valor(l)
    if (kg === '' || reps === '') return avisar('Preencha o peso e as repetições', 'erro')
    const salva = feitas.find((f) => f.numero === l.numero)
    setSalvando(l.numero)
    try {
      const s = salva
        ? await repo.atualizarSerie(salva.id, { kg, reps })
        : await repo.salvarSerie({
            sessao_id: sessao.id,
            exercicio_id: item.exercicio_id,
            item_id: item.id,
            numero: l.numero,
            tipo: l.tipo,
            kg,
            reps,
            rir: rirAlvo,
            rpe: null,
            descanso_s: item.descanso_s,
            lado: null,
            observacao: null,
          })
      setValores((v) => {
        const { [l.numero]: _, ...resto } = v
        return resto
      })
      navigator.vibrate?.(30)
      aoSalvar(s, item, !salva)
      if (salva) avisar(`Série ${l.numero} corrigida`)
    } catch (e) {
      avisar(`Não salvou: ${(e as Error).message}`, 'erro')
    } finally {
      setSalvando(null)
    }
  }

  const apagar = async (s: Serie) => {
    try {
      await repo.apagarSerie(s.id)
      aoApagar(s.id)
      avisar(`Série ${s.numero} apagada`)
    } catch (e) {
      avisar((e as Error).message, 'erro')
    }
  }

  const proxima = linhas.find((l) => !feitas.some((f) => f.numero === l.numero))
  const resumoHoje = resumoSeries(feitas)
  const ultimaVez = anteriores.length
    ? resumoSeries(anteriores)
    : item.referencia_texto && item.referencia_texto !== 'novo'
      ? `${item.referencia_texto} (planilha)`
      : null
  const topo = fechouTopo(feitas.map((f) => ({ reps: f.reps, max: linhas.find((l) => l.numero === f.numero)?.max ?? 0 })))
  const meta = linhas.length
    ? `${linhas.length} ${linhas.length === 1 ? 'série' : 'séries'} de ${faixa(linhas.at(-1)!.min, linhas.at(-1)!.max)} repetições`
    : ''

  return (
    <article className="cartao-ex" data-aberto={aberto} data-completo={completo} ref={cartao}>
      <button className="cartao-ex-topo" onClick={aoAbrir} aria-expanded={aberto}>
        <span className="exercicio-letra">{completo ? <IconeCheck /> : item.par || '·'}</span>
        <span className="cartao-ex-titulo">
          <strong>{exercicio.nome}</strong>
          <span>
            {aberto || feitas.length === 0 ? item.prescricao_texto || meta : resumoHoje}
          </span>
        </span>
        <span className="cartao-ex-contagem num">
          {feitas.length}/{linhas.length}
        </span>
      </button>

      {aberto && (
        <div className="cartao-ex-corpo">
          <div className="cartao-ex-info">
            <p>
              <span>Meta</span> {meta}
              {exercicio.soma_peso_corporal && ' · peso = carga adicional'}
            </p>
            <p>
              <span>Última vez</span> {ultimaVez ?? 'primeira vez: escolha uma carga confortável'}
            </p>
          </div>

          <div className="series-tabela" role="table" aria-label={`Séries de ${exercicio.nome}`}>
            <div className="series-cabecalho" role="row">
              <span role="columnheader">Série</span>
              <span role="columnheader">Peso (kg)</span>
              <span role="columnheader">Repetições</span>
              <span role="columnheader" className="so-leitor">
                Salvar
              </span>
            </div>
            {linhas.map((l) => {
              const salva = feitas.find((f) => f.numero === l.numero)
              const v = valor(l)
              const alterada = salva && (salva.kg !== v.kg || salva.reps !== v.reps)
              const ehProxima = proxima?.numero === l.numero
              return (
                <div
                  className="serie-linha"
                  role="row"
                  key={l.numero}
                  data-salva={Boolean(salva && !alterada)}
                  data-proxima={ehProxima}
                >
                  <span className="serie-linha-numero" role="cell">
                    {l.numero}
                    {l.tipo === 'principal' && <small>pesada</small>}
                    {l.numero > planejadas && <small>extra</small>}
                  </span>
                  <span role="cell">
                    <Passo
                      valor={v.kg}
                      aoMudar={(kg) => setValores((x) => ({ ...x, [l.numero]: { ...valor(l), ...x[l.numero], kg } }))}
                      passo={item.por_lado ? 1 : 2.5}
                      rotulo={`peso da série ${l.numero}`}
                      decimais
                    />
                  </span>
                  <span role="cell">
                    <Passo
                      valor={v.reps}
                      aoMudar={(reps) => setValores((x) => ({ ...x, [l.numero]: { ...valor(l), ...x[l.numero], reps } }))}
                      passo={1}
                      rotulo={`repetições da série ${l.numero}`}
                    />
                  </span>
                  <span role="cell" className="serie-linha-acao">
                    {salva && !alterada ? (
                      <BotaoSalva numero={l.numero} aoApagar={() => void apagar(salva)} />
                    ) : (
                      <button
                        className="serie-salvar-mini"
                        disabled={salvando === l.numero}
                        onClick={() => void salvar(l)}
                        aria-label={`Salvar série ${l.numero}`}
                      >
                        <IconeCheck />
                      </button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>

          {proxima ? (
            <button
              className="botao botao-primario botao-grande botao-bloco serie-cta"
              disabled={salvando != null}
              onClick={() => void salvar(proxima)}
            >
              <IconeCheck />
              {salvando === proxima.numero
                ? 'Salvando…'
                : `Fiz a série ${proxima.numero}: ${fmtKg(Number(valor(proxima).kg) || 0)} kg × ${valor(proxima).reps || 0}`}
            </button>
          ) : (
            <p className="cartao-ex-pronto">
              <IconeCheck /> Exercício feito{topo && feitas.length >= planejadas ? ' · topo da faixa em todas: suba a carga na próxima' : ''}
            </p>
          )}

          <div className="linha">
            <a className="discreto" href={rota(`/treino/exercicio/${exercicio.id}`)}>
              Ver progresso
            </a>
            <span className="espaco" />
            <button className="botao botao-fantasma botao-pequeno" onClick={aoExtra}>
              <IconeMais /> Série extra
            </button>
          </div>
          <p className="discreto serie-dica">Dois toques no ✓ verde apagam uma série salva. Para corrigir, mude os números e toque em ✓.</p>
        </div>
      )}
    </article>
  )
}

/** ✓ de série salva: o primeiro toque pergunta, o segundo apaga (evita apagar sem querer com a mão suada). */
function BotaoSalva({ numero, aoApagar }: { numero: number; aoApagar: () => void }) {
  const [armado, setArmado] = useState(false)
  useEffect(() => {
    if (!armado) return
    const t = setTimeout(() => setArmado(false), 3000)
    return () => clearTimeout(t)
  }, [armado])
  return armado ? (
    <button className="serie-ok" data-armado onClick={aoApagar} aria-label={`Confirmar: apagar a série ${numero}`}>
      <IconeLixo />
    </button>
  ) : (
    <button className="serie-ok" onClick={() => setArmado(true)} aria-label={`Série ${numero} salva. Toque duas vezes para apagar.`}>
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
