import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, useDados, Vazio, Voltar } from '../ui/componentes'
import { GraficoLinha } from '../ui/grafico'
import { IconeGrafico } from '../ui/icones'
import { dataCurta, inteiro, kg as fmtKg, quando } from '../ui/formato'
import { compararRodadas, diaLocal, evolucaoDiaria, recordes, umRmEstimado } from '../../dominio/forca'

type Metrica = 'umRm' | 'maiorCarga' | 'volume'
const METRICAS: { chave: Metrica; rotulo: string; unidade: string }[] = [
  { chave: 'umRm', rotulo: '1RM est.', unidade: 'kg (1RM estimado)' },
  { chave: 'maiorCarga', rotulo: 'Carga', unidade: 'kg (maior carga)' },
  { chave: 'volume', rotulo: 'Volume', unidade: 'kg (volume)' },
]

async function carregar(exercicioId: string) {
  const [academia, series, pesos] = await Promise.all([repo.academia(), repo.seriesDoExercicio(exercicioId), repo.pesos()])
  return { academia, series, pesoCorporal: pesos.at(-1)?.kg ?? 0 }
}

export function ExercicioProgresso({ exercicioId }: { exercicioId: string }) {
  const { dados, erro, carregando, recarregar } = useDados(() => carregar(exercicioId), [exercicioId])
  const [metrica, setMetrica] = useState<Metrica>('umRm')

  const calculo = useMemo(() => {
    if (!dados) return null
    const ex = dados.academia.exercicios.find((e) => e.id === exercicioId)
    const corpo = ex?.soma_peso_corporal ? dados.pesoCorporal : 0
    const lista = dados.series.map((s) => ({ exercicioId, kg: s.kg, reps: s.reps, feitaEm: s.feita_em, rodada: s.rodada }))
    return {
      ex,
      corpo,
      evolucao: evolucaoDiaria(lista, corpo),
      rec: recordes(lista, corpo),
      r1r5: compararRodadas(lista, 1, 5, corpo),
    }
  }, [dados, exercicioId])

  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if ((carregando && !dados) || !dados || !calculo) return <div className="pagina"><Carregando /></div>
  const { ex, evolucao, rec, r1r5, corpo } = calculo
  const exerciciosDoPlano = [...new Set(dados.academia.itens.map((i) => i.exercicio_id))]
    .map((id) => dados.academia.exercicios.find((e) => e.id === id)!)
    .filter(Boolean)
  const m = METRICAS.find((x) => x.chave === metrica)!

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">Progresso{ex ? ` · ${ex.grupo}` : ''}</p>
        <h1 className="titulo">{ex?.nome ?? 'Exercício'}</h1>
        <label className="campo" style={{ maxWidth: 420 }}>
          <span className="visualmente-oculto">Ver outro exercício</span>
          <select className="selecao" value="" onChange={(e) => (location.hash = `/treino/exercicio/${e.target.value}`)}>
            <option value="" disabled>
              Ver outro exercício…
            </option>
            {exerciciosDoPlano.filter((e) => e.id !== exercicioId).map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </label>
        {corpo > 0 && <p className="discreto">1RM inclui o peso corporal ({fmtKg(corpo)} kg) somado à carga adicional.</p>}
      </header>

      {evolucao.length === 0 ? (
        <div className="painel">
          <Vazio icone={<IconeGrafico />} titulo="Sem registros ainda">
            <p>Assim que você salvar a primeira série deste exercício, a evolução aparece aqui.</p>
          </Vazio>
        </div>
      ) : (
        <>
          <div className="numeros">
            <div className="numero">
              <span className="numero-rotulo">Melhor 1RM est.</span>
              <span className="numero-valor">
                {fmtKg(rec.melhor1Rm?.valor)}
                <small>kg</small>
              </span>
              <span className="numero-nota">
                {fmtKg(rec.melhor1Rm?.serie.kg)}×{rec.melhor1Rm?.serie.reps} · {dataCurta(rec.melhor1Rm!.serie.feitaEm)}
              </span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Maior carga</span>
              <span className="numero-valor">
                {fmtKg(rec.maiorCarga?.kg)}
                <small>kg</small>
              </span>
              <span className="numero-nota">
                × {rec.maiorCarga?.reps} · {dataCurta(rec.maiorCarga!.feitaEm)}
              </span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Rodada 1 → 5</span>
              <span className={`numero-valor ${r1r5.delta != null ? (r1r5.delta >= 0 ? 'positivo' : 'negativo') : ''}`}>
                {r1r5.deltaPct != null ? `${r1r5.deltaPct > 0 ? '+' : ''}${r1r5.deltaPct.toLocaleString('pt-BR')}%` : '—'}
              </span>
              <span className="numero-nota">{r1r5.delta == null ? 'aparece ao fechar a rodada 5' : `${fmtKg(r1r5.a)} → ${fmtKg(r1r5.b)} kg`}</span>
            </div>
            <div className="numero">
              <span className="numero-rotulo">Sessões</span>
              <span className="numero-valor">{evolucao.length}</span>
              <span className="numero-nota">última {quando(evolucao.at(-1)!.dia)}</span>
            </div>
          </div>

          <section className="painel painel-corpo pilha">
            <div className="linha" style={{ flexWrap: 'wrap' }}>
              <h2 className="secao-titulo espaco">Evolução</h2>
              <div className="segmentado" role="group" aria-label="Métrica">
                {METRICAS.map((x) => (
                  <button key={x.chave} aria-pressed={metrica === x.chave} onClick={() => setMetrica(x.chave)}>
                    {x.rotulo}
                  </button>
                ))}
              </div>
            </div>
            <GraficoLinha
              unidade={m.unidade}
              pontos={evolucao.map((d) => ({
                x: dataCurta(d.dia),
                y: d[metrica],
                rotulo: `${dataCurta(d.dia)} · melhor série ${fmtKg(d.melhor.kg)}×${d.melhor.reps}`,
              }))}
            />
          </section>

          <section className="secao">
            <h2 className="secao-titulo">Sessão a sessão</h2>
            <div className="painel" style={{ overflowX: 'auto' }}>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Séries</th>
                    <th className="direita">Melhor</th>
                    <th className="direita">1RM est.</th>
                    <th className="direita">Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {[...evolucao].reverse().map((d) => (
                    <tr key={d.dia}>
                      <td>{dataCurta(d.dia)}</td>
                      <td>
                        {dados.series
                          .filter((s) => diaLocal(s.feita_em) === d.dia)
                          .map((s) => `${fmtKg(s.kg)}×${s.reps}`)
                          .join(' · ')}
                      </td>
                      <td className="direita">
                        {fmtKg(d.melhor.kg)}×{d.melhor.reps}
                      </td>
                      <td className="direita">{fmtKg(umRmEstimado(d.melhor.kg, d.melhor.reps, corpo))}</td>
                      <td className="direita">{inteiro(d.volume)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="discreto">1RM estimado pela fórmula de Epley; é uma estimativa, não um teste de carga máxima.</p>
          </section>
        </>
      )}
    </div>
  )
}
