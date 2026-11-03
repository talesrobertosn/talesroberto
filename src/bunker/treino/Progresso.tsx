import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, useDados, Vazio, Voltar } from '../ui/componentes'
import { IconeGrafico, IconeSeta } from '../ui/icones'
import { dataCurta, kg as fmtKg, quando } from '../ui/formato'
import { diaLocal } from '../../dominio/forca'

// Progresso de todos os exercícios num lugar só, desde a primeira série: a melhor carga de cada
// treino, lado a lado, e quanto subiu desde o começo.

async function carregar() {
  const [academia, series] = await Promise.all([repo.academia(), repo.todasAsSeries()])
  return { academia, series }
}

type Linha = {
  id: string
  nome: string
  grupo: string
  sessoes: { dia: string; kg: number; reps: number }[]
}

export function Progresso() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const [grupo, setGrupo] = useState<string | null>(null)

  const linhas = useMemo<Linha[]>(() => {
    if (!dados) return []
    const porEx = new Map<string, Map<string, { kg: number; reps: number }>>()
    for (const s of dados.series) {
      const dia = diaLocal(s.feita_em)
      const m = porEx.get(s.exercicio_id) ?? new Map()
      const atual = m.get(dia)
      // Melhor série do dia: maior carga; empate, mais repetições.
      if (!atual || s.kg > atual.kg || (s.kg === atual.kg && s.reps > atual.reps)) m.set(dia, { kg: s.kg, reps: s.reps })
      porEx.set(s.exercicio_id, m)
    }
    const ordemNoPlano = new Map(dados.academia.itens.map((i, k) => [i.exercicio_id, k]))
    return dados.academia.exercicios
      .filter((e) => porEx.has(e.id) || ordemNoPlano.has(e.id))
      .map((e) => ({
        id: e.id,
        nome: e.nome,
        grupo: e.grupo,
        sessoes: [...(porEx.get(e.id) ?? new Map()).entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([dia, v]) => ({ dia, ...v })),
      }))
      .sort((a, b) => (ordemNoPlano.get(a.id) ?? 999) - (ordemNoPlano.get(b.id) ?? 999))
  }, [dados])

  const grupos = [...new Set(linhas.map((l) => l.grupo))]
  const visiveis = linhas.filter((l) => !grupo || l.grupo === grupo)

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">Treino</p>
        <h1 className="titulo">Progresso</h1>
        <p className="subtitulo">A melhor série de cada treino, desde o primeiro. Toque num exercício para ver o gráfico.</p>
      </header>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={4} />}

      {dados && grupos.length > 1 && (
        <div className="fichas-opcao">
          <button className="pilula" aria-pressed={grupo === null} onClick={() => setGrupo(null)}>
            Todos
          </button>
          {grupos.map((g) => (
            <button key={g} className="pilula" aria-pressed={grupo === g} onClick={() => setGrupo(grupo === g ? null : g)}>
              {g}
            </button>
          ))}
        </div>
      )}

      {dados && visiveis.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeGrafico />} titulo="Sem exercícios ainda">
            <p>Comece o Bloco 1 em Treino; cada série salva já aparece aqui.</p>
          </Vazio>
        </div>
      )}

      <div className="progresso-lista">
        {visiveis.map((l) => {
          const primeira = l.sessoes[0]
          const ultima = l.sessoes.at(-1)
          const delta = primeira && ultima && l.sessoes.length > 1 ? ultima.kg - primeira.kg : null
          return (
            <a key={l.id} className="progresso-item painel" href={rota(`/treino/exercicio/${l.id}`)}>
              <div className="progresso-topo">
                <span className="linha-principal">
                  <strong>{l.nome}</strong>
                  <span>
                    {ultima ? `Última: ${fmtKg(ultima.kg)} kg × ${ultima.reps} · ${quando(ultima.dia)}` : 'Ainda não feito'}
                  </span>
                </span>
                {delta != null && (
                  <span className={`etiqueta ${delta > 0 ? 'etiqueta-verde' : ''}`}>
                    {delta > 0 ? '+' : ''}
                    {fmtKg(delta)} kg
                  </span>
                )}
                <IconeSeta className="seta" />
              </div>
              {l.sessoes.length > 0 && (
                <div className="progresso-semanas" aria-label={`Cargas de ${l.nome} por treino`}>
                  {l.sessoes.slice(-8).map((s) => (
                    <span key={s.dia} className="progresso-semana">
                      <b className="num">{fmtKg(s.kg)}</b>
                      <small>
                        ×{s.reps} · {dataCurta(s.dia)}
                      </small>
                    </span>
                  ))}
                </div>
              )}
            </a>
          )
        })}
      </div>
    </div>
  )
}
