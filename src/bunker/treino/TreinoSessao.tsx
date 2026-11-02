import { useCallback, useEffect, useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import type { Academia, Exercicio, Item, Serie, Sessao } from '../dados/tipos'
import { ir, rota } from '../app/rota'
import { Carregando, Falha, Flutuante, Folha, Passo, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeCheck, IconeMais } from '../ui/icones'
import { duracao, faixa, hora, inteiro, kg as fmtKg, minutosSegundos, quando } from '../ui/formato'
import { ehDeload, fechouTopo, planejarSeries, type SeriePlanejada } from '../../dominio/planejamento'
import { volume } from '../../dominio/forca'
import { letraDoPar } from './estado'

type Dados = {
  sessao: Sessao
  academia: Academia
  itens: Item[]
  series: Serie[]
  anteriores: Record<string, Serie[]>
}

async function carregar(sessaoId: string): Promise<Dados> {
  const [sessao, academia, series] = await Promise.all([repo.sessao(sessaoId), repo.academia(), repo.seriesDaSessao(sessaoId)])
  if (!sessao) throw new Error('Treino não encontrado.')
  const itens = academia.itens.filter((i) => i.ficha_id === sessao.ficha_id)
  const anteriores = await repo.ultimasSeries([...new Set(itens.map((i) => i.exercicio_id))], sessao.id)
  return { sessao, academia, itens, series, anteriores }
}

export function TreinoSessao({ sessaoId }: { sessaoId: string }) {
  const { dados, erro, carregando, recarregar } = useDados(() => carregar(sessaoId), [sessaoId])
  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if (carregando && !dados) return <div className="pagina"><Carregando linhas={4} /></div>
  if (!dados) return null
  return <Sessao_ dados={dados} />
}

type Descanso = { fim: number; total: number; rotulo: string } | null

function Sessao_({ dados }: { dados: Dados }) {
  const { sessao, academia, itens, anteriores } = dados
  const [series, setSeries] = useState<Serie[]>(dados.series)
  const [descanso, setDescanso] = useState<Descanso>(null)
  const [concluindo, setConcluindo] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  const avisar = useAviso()

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const rodadaInfo = academia.plano?.rodadas.find((r) => r.numero === sessao.rodada)
  const deload = ehDeload(rodadaInfo?.rir)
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

  const pares = useMemo(() => {
    const grupos = new Map<string, Item[]>()
    for (const i of itens) grupos.set(letraDoPar(i.par), [...(grupos.get(letraDoPar(i.par)) ?? []), i])
    return [...grupos.entries()]
  }, [itens])

  const totalPlanejado = [...planos.values()].reduce((t, p) => t + p.length, 0)
  const feitas = series.length
  const decorrido = agora - new Date(sessao.iniciada_em).getTime()

  const aoSalvar = useCallback((s: Serie, item: Item) => {
    setSeries((atual) => [...atual.filter((x) => x.id !== s.id), s])
    if (item.descanso_s) setDescanso({ fim: Date.now() + item.descanso_s * 1000, total: item.descanso_s, rotulo: `Par ${letraDoPar(item.par)}` })
  }, [])

  const aoApagar = useCallback((id: string) => setSeries((atual) => atual.filter((x) => x.id !== id)), [])

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">
          Rodada {sessao.rodada ?? '—'} · {deload ? 'Deload' : rodadaInfo ? `RIR ${rodadaInfo.rir}` : 'livre'}
        </p>
        <div className="cabecalho-linha">
          <h1 className="titulo">{sessao.ficha_nome}</h1>
          <span className="etiqueta num" aria-label="Tempo de treino">
            {sessao.concluida_em
              ? `Concluído ${quando(sessao.concluida_em)} · ${hora(sessao.concluida_em)}`
              : duracao(decorrido)}
          </span>
        </div>
        <div className="linha">
          <div className="progresso-treino espaco" role="progressbar" aria-valuenow={feitas} aria-valuemax={totalPlanejado}>
            <span style={{ width: `${Math.min(100, (feitas / Math.max(1, totalPlanejado)) * 100)}%` }} />
          </div>
          <span className="discreto num">
            {feitas}/{totalPlanejado}
          </span>
        </div>
        {rodadaInfo && <p className="discreto">{rodadaInfo.carga}</p>}
      </header>

      {pares.map(([letra, doPar]) => (
        <section className="par" key={letra} aria-label={`Par ${letra}`}>
          <div className="par-cabecalho">
            <span>{doPar.length > 1 ? `Par ${letra} · alternar` : `Bloco ${letra}`}</span>
            {doPar[0].descanso_s != null && <span>Descanso {minutosSegundos(doPar[0].descanso_s)}</span>}
          </div>
          {doPar.map((item) => (
            <ExercicioDoDia
              key={item.id}
              item={item}
              exercicio={exercicios.get(item.exercicio_id)!}
              plano={planos.get(item.id)!}
              feitas={series.filter((s) => s.item_id === item.id).sort((a, b) => a.numero - b.numero)}
              anteriores={anteriores[item.exercicio_id] ?? []}
              sessao={sessao}
              rirAlvo={rodadaInfo?.rir}
              aoSalvar={aoSalvar}
              aoApagar={aoApagar}
            />
          ))}
        </section>
      ))}

      <div className="acoes" style={{ justifyContent: 'center', paddingBottom: descanso ? 64 : 0 }}>
        <button className="botao botao-primario botao-grande" onClick={() => setConcluindo(true)}>
          {sessao.concluida_em ? 'Revisar e salvar' : 'Concluir treino'}
        </button>
      </div>

      {descanso && <Cronometro descanso={descanso} agora={agora} aoFechar={() => setDescanso(null)} aoSomar={(s) => setDescanso((d) => d && { ...d, fim: d.fim + s * 1000, total: d.total + s })} />}

      <Folha aberta={concluindo} aoFechar={() => setConcluindo(false)} titulo={sessao.concluida_em ? 'Treino salvo' : 'Concluir treino'}>
        <Conclusao
          sessao={sessao}
          series={series}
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
          aoDescartar={async () => {
            await repo.apagarSessao(sessao.id)
            avisar('Treino descartado')
            ir('/treino')
          }}
        />
      </Folha>
    </div>
  )
}

function ExercicioDoDia({
  item,
  exercicio,
  plano,
  feitas,
  anteriores,
  sessao,
  rirAlvo,
  aoSalvar,
  aoApagar,
}: {
  item: Item
  exercicio: Exercicio
  plano: SeriePlanejada[]
  feitas: Serie[]
  anteriores: Serie[]
  sessao: Sessao
  rirAlvo?: string
  aoSalvar: (s: Serie, item: Item) => void
  aoApagar: (id: string) => void
}) {
  const [extras, setExtras] = useState(0)
  const linhas: SeriePlanejada[] = [...plano]
  const maxNumero = Math.max(plano.length, ...feitas.map((f) => f.numero))
  for (let n = plano.length + 1; n <= maxNumero + extras; n++) {
    const base = linhas.at(-1)!
    linhas.push({ ...base, numero: n, tipo: base.tipo === 'principal' ? 'apoio' : base.tipo })
  }
  const anterior = anteriores.length
    ? anteriores.map((s) => `${fmtKg(s.kg)}×${s.reps}`).join(' · ')
    : item.referencia_texto && item.referencia_texto !== 'novo'
      ? `${item.referencia_texto} (planilha)`
      : 'primeira vez'
  const topo = fechouTopo(
    feitas.map((f) => ({ reps: f.reps, max: linhas.find((l) => l.numero === f.numero)?.max ?? 0 })),
  )
  const rirNumero = rirAlvo && /^\d/.test(rirAlvo) ? Number(rirAlvo.split('-').at(-1)) : null

  return (
    <div className="exercicio">
      <div className="exercicio-topo">
        <span className="exercicio-letra">{item.par || '·'}</span>
        <div style={{ minWidth: 0 }}>
          <a className="exercicio-nome" href={rota(`/treino/exercicio/${exercicio.id}`)}>
            {exercicio.nome}
          </a>
          <div className="exercicio-info">
            <span>
              <b>{item.prescricao_texto}</b>
            </span>
            <span>Última: {anterior}</span>
            {exercicio.soma_peso_corporal && <span>kg = carga adicional</span>}
          </div>
        </div>
      </div>
      <div className="series">
        {linhas.map((l) => (
          <LinhaSerie
            key={l.numero}
            planejada={l}
            salva={feitas.find((f) => f.numero === l.numero)}
            item={item}
            sessao={sessao}
            rirAlvo={rirNumero}
            aoSalvar={aoSalvar}
            aoApagar={aoApagar}
          />
        ))}
      </div>
      <div className="linha">
        {topo && feitas.length >= plano.length && (
          <span className="etiqueta etiqueta-latao">Topo da faixa em todas · subir carga na próxima</span>
        )}
        <span className="espaco" />
        <button className="botao botao-fantasma botao-pequeno" onClick={() => setExtras((e) => e + 1)}>
          <IconeMais /> Série extra
        </button>
      </div>
    </div>
  )
}

function LinhaSerie({
  planejada,
  salva,
  item,
  sessao,
  rirAlvo,
  aoSalvar,
  aoApagar,
}: {
  planejada: SeriePlanejada
  salva?: Serie
  item: Item
  sessao: Sessao
  rirAlvo: number | null
  aoSalvar: (s: Serie, item: Item) => void
  aoApagar: (id: string) => void
}) {
  const [kg, setKg] = useState<number | ''>(salva?.kg ?? planejada.kgSugerido ?? '')
  const [reps, setReps] = useState<number | ''>(salva?.reps ?? planejada.repsSugeridas ?? '')
  const [estado, setEstado] = useState<'livre' | 'salvando' | 'erro'>('livre')
  const [confirmarDesfazer, setConfirmarDesfazer] = useState(false)
  const avisar = useAviso()
  const alterada = salva && (salva.kg !== kg || salva.reps !== reps)

  const salvar = async () => {
    if (kg === '' || reps === '') return avisar('Preencha carga e repetições', 'erro')
    if (salva && !alterada) return setConfirmarDesfazer(true)
    setEstado('salvando')
    try {
      const s = salva
        ? await repo.atualizarSerie(salva.id, { kg, reps })
        : await repo.salvarSerie({
            sessao_id: sessao.id,
            exercicio_id: item.exercicio_id,
            item_id: item.id,
            numero: planejada.numero,
            tipo: planejada.tipo,
            kg,
            reps,
            rir: rirAlvo,
            rpe: null,
            descanso_s: item.descanso_s,
            lado: null,
            observacao: null,
          })
      setEstado('livre')
      // Correção de uma série já salva não dispara o cronômetro de descanso.
      aoSalvar(s, salva ? { ...item, descanso_s: null } : item)
      if (salva) avisar('Série corrigida')
    } catch (e) {
      setEstado('erro')
      avisar(`Não salvou: ${(e as Error).message}`, 'erro')
    }
  }

  const rotuloEstado = estado === 'salvando' ? 'salvando' : estado === 'erro' ? 'erro' : salva && !alterada ? 'salva' : 'livre'

  return (
    <>
      <div className="serie" data-salva={Boolean(salva && !alterada)}>
        <span className="serie-numero">
          {planejada.numero}
          {planejada.tipo === 'principal' && <small>Princ.</small>}
        </span>
        <div>
          <Passo valor={kg} aoMudar={setKg} passo={item.por_lado ? 1 : 2.5} rotulo={`carga da série ${planejada.numero}`} decimais />
        </div>
        <div>
          <Passo valor={reps} aoMudar={setReps} passo={1} rotulo={`repetições da série ${planejada.numero}`} />
        </div>
        <button
          className="serie-salvar"
          data-estado={rotuloEstado}
          onClick={salvar}
          disabled={estado === 'salvando'}
          aria-label={salva && !alterada ? `Série ${planejada.numero} salva — desfazer` : `Salvar série ${planejada.numero}`}
        >
          <IconeCheck />
        </button>
        <div className="serie-faixa">
          <span>kg{planejada.origem === 'referencia' && !salva ? ' · planilha' : ''}</span>
          <span>reps · {faixa(planejada.min, planejada.max)}</span>
        </div>
      </div>
      <Folha aberta={confirmarDesfazer} aoFechar={() => setConfirmarDesfazer(false)} titulo={`Desfazer a série ${planejada.numero}?`}>
        <p className="subtitulo">
          {fmtKg(salva?.kg)} kg × {salva?.reps} será apagada do histórico. Para corrigir os números, basta alterá-los e tocar no ✓ de
          novo.
        </p>
        <div className="acoes">
          <button
            className="botao botao-perigo"
            onClick={async () => {
              if (!salva) return
              await repo.apagarSerie(salva.id)
              aoApagar(salva.id)
              setConfirmarDesfazer(false)
              avisar('Série apagada')
            }}
          >
            Apagar série
          </button>
          <button className="botao botao-secundario" onClick={() => setConfirmarDesfazer(false)}>
            Manter
          </button>
        </div>
      </Folha>
    </>
  )
}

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
  useEffect(() => {
    if (restante === 0) navigator.vibrate?.([180, 80, 180])
  }, [restante])
  useEffect(() => {
    if (restante < -90) aoFechar()
  }, [restante, aoFechar])
  return (
    <Flutuante>
    <div className="descanso" data-fim={terminou} role="timer" aria-live="off">
      <div>
        <div className="descanso-tempo num">{minutosSegundos(Math.max(0, restante))}</div>
      </div>
      <div className="descanso-rotulo">
        {terminou ? 'Pronto para a próxima' : 'Descanso'}
        <br />
        {descanso.rotulo}
      </div>
      <button className="botao" onClick={() => aoSomar(15)}>
        +15 s
      </button>
      <button className="botao" onClick={aoFechar}>
        {terminou ? 'Ok' : 'Pular'}
      </button>
    </div>
    </Flutuante>
  )
}

function Conclusao({
  sessao,
  series,
  duracaoMs,
  aoConcluir,
  aoDescartar,
}: {
  sessao: Sessao
  series: Serie[]
  duracaoMs: number
  aoConcluir: (obs: string | null) => Promise<void>
  aoDescartar: () => Promise<void>
}) {
  const [obs, setObs] = useState(sessao.observacoes ?? '')
  const [salvando, setSalvando] = useState(false)
  return (
    <div className="pilha-4">
      <div className="numeros" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="numero">
          <span className="numero-rotulo">Séries</span>
          <span className="numero-valor">{series.length}</span>
        </div>
        <div className="numero">
          <span className="numero-rotulo">Volume</span>
          <span className="numero-valor">
            {inteiro(volume(series))}
            <small>kg</small>
          </span>
        </div>
        <div className="numero">
          <span className="numero-rotulo">Duração</span>
          <span className="numero-valor" style={{ fontSize: 22 }}>
            {sessao.concluida_em
              ? duracao(new Date(sessao.concluida_em).getTime() - new Date(sessao.iniciada_em).getTime())
              : duracao(duracaoMs)}
          </span>
        </div>
      </div>
      <label className="campo">
        <span className="campo-rotulo">Observações (opcional)</span>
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
      {series.length === 0 && (
        <button className="botao botao-perigo" onClick={aoDescartar}>
          Descartar treino vazio
        </button>
      )}
    </div>
  )
}
