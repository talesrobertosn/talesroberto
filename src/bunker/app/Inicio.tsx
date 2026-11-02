import { repo } from '../dados/repo'
import { rota } from './rota'
import { Carregando, Falha, useDados } from '../ui/componentes'
import { IconeSeta } from '../ui/icones'
import { dataLonga, inteiro, kg as fmtKg, quando, saudacao } from '../ui/formato'
import { carregarPainel, seriesDaFicha } from '../treino/estado'
import { Compor } from '../diario/Diario'
import { CATEGORIAS_PADRAO } from '../dados/tipos'

async function carregar() {
  const [painel, pesos, registros] = await Promise.all([carregarPainel(), repo.pesos(), repo.registros({ limite: 3 })])
  return { painel, pesos, registros }
}

export function Inicio() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const hoje = new Date().toISOString()

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">{dataLonga(hoje)}</p>
        <h1 className="titulo">
          {saudacao()}, <em>Tales</em>.
        </h1>
      </header>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={3} />}

      {dados && (
        <>
          <TreinoDoDia dados={dados} />

          <section className="painel painel-corpo">
            <Compor categorias={CATEGORIAS_PADRAO} aoSalvar={recarregar} compacto />
          </section>

          <section className="grade-2">
            <div className="secao">
              <div className="secao-cabecalho">
                <h2 className="secao-titulo">Diário</h2>
                <a className="discreto" href={rota('/diario')}>
                  Abrir
                </a>
              </div>
              <div className="painel lista">
                {dados.registros.map((r) => (
                  <a key={r.id} className="linha-lista" href={rota('/diario')}>
                    <span className="linha-principal">
                      <strong>{r.titulo ?? r.texto.split('\n')[0]}</strong>
                      <span>
                        {quando(r.escrito_em)}
                        {r.categoria ? ` · ${r.categoria}` : ''}
                      </span>
                    </span>
                  </a>
                ))}
                {dados.registros.length === 0 && <p className="painel-corpo discreto">Ainda vazio.</p>}
              </div>
            </div>
            <div className="secao">
              <div className="secao-cabecalho">
                <h2 className="secao-titulo">Corpo</h2>
                <a className="discreto" href={rota('/corpo')}>
                  Abrir
                </a>
              </div>
              <a className="numero" href={rota('/corpo')} style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="numero-rotulo">Peso</span>
                <span className="numero-valor">
                  {fmtKg(dados.pesos.at(-1)?.kg)}
                  <small>kg</small>
                </span>
                <span className="numero-nota">
                  {dados.pesos.at(-1) ? `medido ${quando(dados.pesos.at(-1)!.medido_em + 'T12:00:00')}` : 'sem medidas ainda'}
                </span>
              </a>
              <div className="painel lista">
                {dados.painel.recentes.slice(0, 3).map((s) => (
                  <a key={s.id} className="linha-lista" href={rota(`/treino/sessao/${s.id}`)}>
                    <span className="linha-principal">
                      <strong>{s.ficha_nome}</strong>
                      <span>{quando(s.iniciada_em)}</span>
                    </span>
                    <span className="linha-valor">
                      {s.series}
                      <small>{inteiro(s.volume)} kg</small>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function TreinoDoDia({ dados }: { dados: Awaited<ReturnType<typeof carregar>> }) {
  const { academia, proximo, aberta } = dados.painel
  if (!academia.plano)
    return (
      <a className="destaque" href={rota('/treino')} style={{ textDecoration: 'none' }}>
        <p className="sobrescrito">Treino</p>
        <h2 className="destaque-titulo">Comece pelo Bloco 1</h2>
        <span className="destaque-meta">
          Importar a planilha <IconeSeta />
        </span>
      </a>
    )
  if (aberta)
    return (
      <a className="destaque" href={rota(`/treino/sessao/${aberta.id}`)} style={{ textDecoration: 'none' }}>
        <p className="sobrescrito">Treino em andamento</p>
        <h2 className="destaque-titulo">{aberta.ficha_nome}</h2>
        <span className="destaque-meta">
          Continuar <IconeSeta />
        </span>
      </a>
    )
  if (!proximo) return null
  return (
    <a className="destaque" href={rota('/treino')} style={{ textDecoration: 'none' }}>
      <p className="sobrescrito">Próximo treino</p>
      <h2 className="destaque-titulo">{proximo.ficha.nome}</h2>
      <span className="destaque-meta">
        <span>Rodada {proximo.rodada}</span>
        {proximo.rodadaInfo && <span>{proximo.rodadaInfo.rir === 'deload' ? 'Deload' : `RIR ${proximo.rodadaInfo.rir}`}</span>}
        <span>{seriesDaFicha(academia, proximo.ficha.id)} séries</span>
        {proximo.ficha.minutos && <span>~{proximo.ficha.minutos} min</span>}
      </span>
    </a>
  )
}
