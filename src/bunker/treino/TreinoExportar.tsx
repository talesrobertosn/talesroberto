import { useMemo, useState } from 'react'
import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, useAviso, useDados, Voltar } from '../ui/componentes'
import { IconeDownload } from '../ui/icones'
import { hojeLocal, inteiro } from '../ui/formato'
import { paraCsv, paraJson, paraPlanilha, type LinhaExportacao } from '../../dominio/exportacao'
import { umRmEstimado } from '../../dominio/forca'

type Periodo = 'tudo' | '30' | '90' | '365' | 'personalizado'

async function carregar() {
  const [academia, series, pesos] = await Promise.all([repo.academia(), repo.todasAsSeries(), repo.pesos()])
  return { academia, series, pesoCorporal: pesos.at(-1)?.kg ?? 0 }
}

function baixar(conteudo: Blob, nome: string) {
  const url = URL.createObjectURL(conteudo)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const dataLocal = (iso: string) => {
  const d = new Date(iso)
  return {
    data: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    hora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  }
}

export function TreinoExportar() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const [periodo, setPeriodo] = useState<Periodo>('tudo')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState(hojeLocal())
  const [ficha, setFicha] = useState('')
  const [grupo, setGrupo] = useState('')
  const [exercicio, setExercicio] = useState('')
  const avisar = useAviso()

  const linhas = useMemo<LinhaExportacao[]>(() => {
    if (!dados) return []
    const exs = new Map(dados.academia.exercicios.map((e) => [e.id, e]))
    const limite = periodo === 'tudo' || periodo === 'personalizado' ? null : Date.now() - Number(periodo) * 86_400_000
    return dados.series
      .filter((s) => {
        const ex = exs.get(s.exercicio_id)
        const t = new Date(s.feita_em).getTime()
        if (limite && t < limite) return false
        if (periodo === 'personalizado') {
          const d = dataLocal(s.feita_em).data
          if (de && d < de) return false
          if (ate && d > ate) return false
        }
        if (ficha && s.ficha_nome !== ficha) return false
        if (grupo && ex?.grupo !== grupo) return false
        if (exercicio && s.exercicio_id !== exercicio) return false
        return true
      })
      .map((s) => {
        const ex = exs.get(s.exercicio_id)
        const { data, hora } = dataLocal(s.feita_em)
        return {
          data,
          hora,
          plano: s.plano_id === dados.academia.plano?.id ? dados.academia.plano!.nome : '',
          ficha: s.ficha_nome ?? '',
          rodada: s.rodada,
          exercicio: ex?.nome ?? '',
          grupo_muscular: ex?.grupo ?? '',
          serie: s.numero,
          tipo: s.tipo,
          carga_kg: s.kg,
          reps: s.reps,
          rir: s.rir,
          rpe: s.rpe,
          descanso_s: s.descanso_s,
          lado: s.lado,
          um_rm_estimado_kg: umRmEstimado(s.kg, s.reps, ex?.soma_peso_corporal ? dados.pesoCorporal : 0),
          volume_kg: Math.round(s.kg * s.reps * 100) / 100,
          observacao: s.observacao,
        }
      })
  }, [dados, periodo, de, ate, ficha, grupo, exercicio])

  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if ((carregando && !dados) || !dados) return <div className="pagina"><Carregando /></div>

  const nomeBase = `treinos-${hojeLocal()}`
  const filtros = { periodo, de: de || null, ate: ate || null, ficha: ficha || 'todas', grupo: grupo || 'todos', exercicio: exercicio || 'todos' }
  const grupos = [...new Set(dados.academia.exercicios.map((e) => e.grupo))].sort()
  const fichas = [...new Set(dados.series.map((s) => s.ficha_nome).filter(Boolean) as string[])]

  const exportar = async (formato: 'csv' | 'xlsx' | 'json') => {
    if (linhas.length === 0) return avisar('Nenhuma série com esses filtros', 'erro')
    if (formato === 'csv') baixar(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }), `${nomeBase}.csv`)
    if (formato === 'json') baixar(new Blob([paraJson(linhas, filtros)], { type: 'application/json' }), `${nomeBase}.json`)
    if (formato === 'xlsx') {
      const { default: escrever } = await import('write-excel-file/browser')
      const blob = await escrever(paraPlanilha(linhas), { sheet: 'Séries', stickyRowsCount: 1 }).toBlob()
      baixar(blob, `${nomeBase}.xlsx`)
    }
    avisar(`${inteiro(linhas.length)} séries exportadas`)
  }

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">Treino</p>
        <h1 className="titulo">Exportar</h1>
        <p className="subtitulo">
          Uma linha por série, com colunas e unidades fixas — pronto para planilha ou para análise em IA. O arquivo é gerado
          no seu aparelho; nada é enviado a terceiros.
        </p>
      </header>

      <section className="painel painel-corpo pilha-4">
        <div className="campo">
          <span className="campo-rotulo">Período</span>
          <div className="fichas-opcao">
            {(
              [
                ['tudo', 'Tudo'],
                ['30', '30 dias'],
                ['90', '90 dias'],
                ['365', '12 meses'],
                ['personalizado', 'Escolher datas'],
              ] as [Periodo, string][]
            ).map(([v, r]) => (
              <button key={v} className="pilula" aria-pressed={periodo === v} onClick={() => setPeriodo(v)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        {periodo === 'personalizado' && (
          <div className="grade-campos">
            <label className="campo">
              <span className="campo-rotulo">De</span>
              <input className="entrada" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
            </label>
            <label className="campo">
              <span className="campo-rotulo">Até</span>
              <input className="entrada" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
            </label>
          </div>
        )}
        <div className="grade-campos">
          <label className="campo">
            <span className="campo-rotulo">Ficha</span>
            <select className="selecao" value={ficha} onChange={(e) => setFicha(e.target.value)}>
              <option value="">Todas</option>
              {fichas.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span className="campo-rotulo">Grupo muscular</span>
            <select className="selecao" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              <option value="">Todos</option>
              {grupos.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="campo">
          <span className="campo-rotulo">Exercício</span>
          <select className="selecao" value={exercicio} onChange={(e) => setExercicio(e.target.value)}>
            <option value="">Todos</option>
            {dados.academia.exercicios.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="pilha">
        <p className="subtitulo">
          <strong>{inteiro(linhas.length)}</strong> séries selecionadas
        </p>
        <div className="acoes">
          {(['csv', 'xlsx', 'json'] as const).map((f) => (
            <button key={f} className={`botao ${f === 'csv' ? 'botao-primario' : 'botao-secundario'}`} onClick={() => void exportar(f)}>
              <IconeDownload /> {f.toUpperCase()}
            </button>
          ))}
        </div>
        <p className="discreto">
          Colunas: data, hora, plano, ficha, rodada, exercício, grupo, série, tipo, carga (kg), reps, RIR, RPE, descanso (s),
          lado, 1RM estimado (kg), volume (kg), observação.
        </p>
      </section>
    </div>
  )
}
