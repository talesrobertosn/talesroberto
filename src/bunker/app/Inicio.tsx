import { repo } from '../dados/repo'
import { rota } from './rota'
import { Carregando, Falha, useDados } from '../ui/componentes'
import { IconeDiario, IconeMais, IconeNotas, IconePacientes, IconeSeta, IconeTreino } from '../ui/icones'
import { dataLonga, quando, saudacao } from '../ui/formato'
import { carregarPainel, seriesDaFicha } from '../treino/estado'
import { haUmMes } from '../diario/Diario'
import { idade, posOperatorio } from '../pacientes/util'
import { CartaoAniversarios } from '../pacientes/Parabens'

// Início: o que importa hoje, em um olhar. Atalhos grandes para o que se faz com uma mão.

async function carregar() {
  const [painel, pacientes, registros] = await Promise.all([
    carregarPainel(),
    repo.pacientes().catch(() => []),
    repo.registros({ limite: 400 }),
  ])
  return { painel, pacientes, registros }
}

export function Inicio() {
  const { dados, erro, carregando, recarregar } = useDados(carregar)
  const hoje = new Date().toISOString()
  const recentes = dados
    ? [...dados.pacientes].sort((a, b) => (b.ultima_data ?? b.criado_em).localeCompare(a.ultima_data ?? a.criado_em)).slice(0, 4)
    : []
  const lembrancas = dados ? haUmMes(dados.registros) : []

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">{dataLonga(hoje)}</p>
        <h1 className="titulo">
          {saudacao()}, <em>Tales</em>.
        </h1>
      </header>

      <nav className="atalhos" aria-label="Atalhos">
        <a className="atalho" href={rota('/pacientes/novo')}>
          <IconePacientes />
          <span>
            <strong>Novo paciente</strong>
            <small>Cadastro e evolução</small>
          </span>
        </a>
        <a className="atalho" href={rota(dados?.painel.aberta ? `/treino/sessao/${dados.painel.aberta.id}` : '/treino')}>
          <IconeTreino />
          <span>
            <strong>{dados?.painel.aberta ? 'Continuar treino' : 'Treinar'}</strong>
            <small>{dados?.painel.aberta?.ficha_nome ?? dados?.painel.proximo?.ficha.nome ?? 'Academia'}</small>
          </span>
        </a>
        <a className="atalho" href={rota('/notas')}>
          <IconeNotas />
          <span>
            <strong>Notas</strong>
            <small>Blocos e listas</small>
          </span>
        </a>
        <a className="atalho" href={rota('/diario')}>
          <IconeDiario />
          <span>
            <strong>Diário</strong>
            <small>Escrever ou buscar</small>
          </span>
        </a>
      </nav>

      {erro != null && <Falha erro={erro} tentar={recarregar} />}
      {carregando && !dados && <Carregando linhas={3} />}

      {dados && (
        <>
          <CartaoAniversarios pacientes={dados.pacientes} />

          <TreinoDoDia dados={dados} />

          {lembrancas.length > 0 && (
            <a className="lembranca" href={rota('/diario')}>
              <span className="lembranca-rotulo">Há cerca de um mês você escreveu</span>
              <span className="lembranca-texto">{lembrancas[0].titulo ?? lembrancas[0].texto}</span>
              <span className="discreto">
                {dataLonga(lembrancas[0].escrito_em)}
                {lembrancas[0].etiquetas.length > 0 && ` · ${lembrancas[0].etiquetas.map((e) => '#' + e).join(' ')}`}
                {lembrancas.length > 1 && ` · e mais ${lembrancas.length - 1}`}
              </span>
            </a>
          )}

          <section className="secao">
            <div className="secao-cabecalho">
              <h2 className="secao-titulo">Pacientes recentes</h2>
              <a href={rota('/pacientes')}>Ver todos</a>
            </div>
            <div className="painel lista">
              {recentes.map((p) => {
                const po = posOperatorio(p.cirurgia_data)
                const anos = idade(p.nascimento)
                return (
                  <a key={p.id} className="linha-lista" href={rota(`/pacientes/${p.id}`)}>
                    <span className="linha-principal">
                      <strong>{p.nome}</strong>
                      <span className="linha-quebra">
                        {[anos != null ? `${anos} anos` : null, p.diagnostico].filter(Boolean).join(' · ') || 'Sem diagnóstico'}
                      </span>
                    </span>
                    <span className="linha-valor">
                      {po && <span className="etiqueta etiqueta-verde">{po}</span>}
                      {p.ultima_data && <small>{quando(p.ultima_data)}</small>}
                    </span>
                    <IconeSeta className="seta" />
                  </a>
                )
              })}
              {recentes.length === 0 && (
                <a className="linha-lista" href={rota('/pacientes/novo')}>
                  <IconeMais className="seta" />
                  <span className="linha-principal">
                    <strong>Cadastrar o primeiro paciente</strong>
                    <span>Nome, nascimento, documento, telefone, evoluções e raio-x</span>
                  </span>
                </a>
              )}
            </div>
          </section>

          <section className="secao">
            <div className="secao-cabecalho">
              <h2 className="secao-titulo">Diário</h2>
              <a href={rota('/diario')}>Abrir</a>
            </div>
            <div className="painel lista">
              {dados.registros.slice(0, 3).map((r) => (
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
