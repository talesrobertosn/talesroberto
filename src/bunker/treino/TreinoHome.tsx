import { useState } from 'react'
import { repo } from '../dados/repo'
import { encerrarModoAcademia } from '../auth/Bloqueio'
import { rota } from '../app/rota'
import { Carregando, Falha, useAviso, useDados, Vazio } from '../ui/componentes'
import { IconeDownload, IconeGrafico, IconeRelogio, IconeSeta, IconeTreino } from '../ui/icones'
import { duracao, hora, quando } from '../ui/formato'
import { pacoteBloco1 } from './importacao'
import { FICHAS, PLANO } from './bloco1'
import { carregarPainel, comecarTreino, seriesDaFicha, type PainelTreino } from './estado'

export function TreinoHome() {
  const { dados, erro, carregando, recarregar } = useDados(carregarPainel)
  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if (carregando && !dados) return <div className="pagina"><Carregando /></div>
  if (!dados) return null
  if (!dados.academia.plano) return <SemPlano aoImportar={recarregar} />
  return <ComPlano painel={dados} />
}

function SemPlano({ aoImportar }: { aoImportar: () => void }) {
  const [importando, setImportando] = useState(false)
  const [erro, setErro] = useState<unknown>(null)
  const avisar = useAviso()
  const importar = async () => {
    setImportando(true)
    setErro(null)
    try {
      await repo.importarPlano(pacoteBloco1())
      avisar('Bloco 1 pronto')
      aoImportar()
    } catch (e) {
      setErro(e)
    } finally {
      setImportando(false)
    }
  }
  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Treino</p>
        <h1 className="titulo">Comece pelo <em>Bloco 1</em></h1>
      </header>
      <div className="painel">
        <Vazio icone={<IconeTreino />} titulo="Sua planilha vira o seu treino">
          <p>
            {PLANO.descricao}. Quatro fichas — {FICHAS.map((f) => f.nome).join(', ')} — em seis rodadas, com as suas
            referências como ponto de partida.
          </p>
          {erro != null && <Falha erro={erro} />}
          <button className="botao botao-primario botao-grande" onClick={importar} disabled={importando}>
            {importando ? 'Preparando…' : 'Começar com o Bloco 1'}
          </button>
        </Vazio>
      </div>
    </div>
  )
}

function Trilha({ painel }: { painel: PainelTreino }) {
  const { academia, proximo, feitas } = painel
  const rodadas = academia.plano!.rodadas
  return (
    <div className="trilha" aria-label="Progresso do bloco">
      {rodadas.map((r) => (
        <div className="trilha-rodada" key={r.numero}>
          <div className="trilha-pontos">
            {academia.fichas.map((f) => (
              <span
                key={f.id}
                data-feito={feitas.has(`${r.numero}:${f.id}`)}
                data-proximo={proximo?.rodada === r.numero && proximo.fichaId === f.id}
                title={`Rodada ${r.numero} · ${f.nome}`}
              />
            ))}
          </div>
          <span className="trilha-rotulo">{r.rir === 'deload' ? 'Deload' : `R${r.numero}`}</span>
        </div>
      ))}
    </div>
  )
}

function ComPlano({ painel }: { painel: PainelTreino }) {
  const { academia, proximo, aberta, recentes } = painel
  const [abrindo, setAbrindo] = useState(false)
  const avisar = useAviso()
  const plano = academia.plano!

  const comecar = async () => {
    if (!proximo) return
    setAbrindo(true)
    try {
      await comecarTreino(academia, proximo.ficha, proximo.rodada)
    } catch (e) {
      avisar((e as Error).message, 'erro')
      setAbrindo(false)
    }
  }

  return (
    <div className="pagina">
      <header className="cabecalho">
        <p className="sobrescrito">Treino</p>
        <h1 className="titulo">{plano.nome}</h1>
        {plano.descricao && <p className="subtitulo">{plano.descricao}</p>}
      </header>

      {aberta ? (
        <section className="destaque">
          <p className="sobrescrito">Em andamento · começou {quando(aberta.iniciada_em)}</p>
          <h2 className="destaque-titulo">{aberta.ficha_nome}</h2>
          <div className="destaque-meta">
            <span>Rodada {aberta.rodada}</span>
            <span>há {duracao(Date.now() - new Date(aberta.iniciada_em).getTime())}</span>
          </div>
          <div>
            <a className="botao botao-primario botao-grande" href={rota(`/treino/sessao/${aberta.id}`)}>
              Continuar treino
            </a>
            <DescartarAberto sessaoId={aberta.id} />
          </div>
        </section>
      ) : proximo ? (
        <section className="destaque">
          <p className="sobrescrito">{proximo.blocoConcluido ? 'Bloco concluído' : 'Próximo treino'}</p>
          <div className="pilha" style={{ gap: 6 }}>
            <h2 className="destaque-titulo">{proximo.ficha.nome}</h2>
            <div className="destaque-meta">
              <span>{proximo.ficha.tipo}</span>
              <span>Rodada {proximo.rodada}</span>
              {proximo.rodadaInfo && (
                <span>{proximo.rodadaInfo.rir === 'deload' ? 'Deload' : `RIR ${proximo.rodadaInfo.rir}`}</span>
              )}
              <span>{seriesDaFicha(academia, proximo.ficha.id)} séries</span>
              {proximo.ficha.minutos && <span>~{proximo.ficha.minutos} min</span>}
            </div>
          </div>
          {proximo.rodadaInfo && <p style={{ fontSize: 14, opacity: 0.85 }}>{proximo.rodadaInfo.carga}</p>}
          <Trilha painel={painel} />
          <div>
            <button className="botao botao-primario botao-grande" onClick={comecar} disabled={abrindo}>
              {abrindo ? 'Abrindo…' : 'Começar treino'}
            </button>
          </div>
        </section>
      ) : null}

      <section className="secao">
        <div className="secao-cabecalho">
          <h2 className="secao-titulo">Fichas</h2>
          <span className="discreto">{academia.fichas.length} fichas · em sequência</span>
        </div>
        <div className="painel lista">
          {academia.fichas.map((f) => (
            <a key={f.id} className="linha-lista" href={rota(`/treino/ficha/${f.id}`)}>
              <span className="exercicio-letra" aria-hidden="true">
                {f.nome.split(' ').map((p) => p[0]).join('')}
              </span>
              <span className="linha-principal">
                <strong>{f.nome}</strong>
                <span className="linha-quebra">{f.conteudo}</span>
              </span>
              <span className="linha-valor">
                {seriesDaFicha(academia, f.id)}
                <small>séries</small>
              </span>
              <IconeSeta className="seta" />
            </a>
          ))}
        </div>
      </section>

      <section className="secao">
        <div className="secao-cabecalho">
          <h2 className="secao-titulo">Últimos treinos</h2>
          <a href={rota('/treino/historico')}>Ver todos</a>
        </div>
        <div className="painel lista">
          {recentes.slice(0, 5).map((s) => (
            <a key={s.id} className="linha-lista" href={rota(`/treino/sessao/${s.id}`)}>
              <span className="linha-principal">
                <strong>{s.ficha_nome ?? 'Treino livre'}</strong>
                <span>
                  {quando(s.iniciada_em)} às {hora(s.iniciada_em)} · rodada {s.rodada ?? '—'}
                  {s.concluida_em
                    ? ` · ${duracao(new Date(s.concluida_em).getTime() - new Date(s.iniciada_em).getTime())}`
                    : ' · em andamento'}
                </span>
              </span>
              <span className="linha-valor">
                {s.series}
                <small>séries</small>
              </span>
              <IconeSeta className="seta" />
            </a>
          ))}
          {recentes.length === 0 && <p className="painel-corpo discreto">Nenhum treino registrado ainda.</p>}
        </div>
        {recentes.length > 0 && <p className="discreto">Toque num treino para corrigir as séries ou apagá-lo.</p>}
      </section>

      <nav className="ferramentas" aria-label="Ferramentas do treino">
        <a className="ferramenta" href={rota('/treino/historico')}>
          <IconeRelogio />
          Histórico
        </a>
        <a className="ferramenta" href={rota('/treino/progresso')}>
          <IconeGrafico />
          Progresso
        </a>
        <a className="ferramenta" href={rota('/treino/exportar')}>
          <IconeDownload />
          Exportar
        </a>
      </nav>

      {plano.regras.length > 0 && (
        <details className="painel painel-corpo">
          <summary style={{ cursor: 'pointer', fontWeight: 560 }}>Regras do bloco</summary>
          <ul className="pilha" style={{ marginTop: 12, paddingLeft: 18, color: 'var(--tinta-2)' }}>
            {plano.regras.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Descartar o treino em andamento direto daqui (ex.: aberto por engano, ou só testando). */
function DescartarAberto({ sessaoId }: { sessaoId: string }) {
  const [confirmar, setConfirmar] = useState(false)
  const avisar = useAviso()
  if (!confirmar)
    return (
      <button className="botao botao-fantasma destaque-descartar" onClick={() => setConfirmar(true)}>
        Descartar
      </button>
    )
  return (
    <span className="acoes" style={{ display: 'inline-flex' }}>
      <button
        className="botao botao-perigo destaque-descartar"
        onClick={async () => {
          try {
            await repo.apagarSessao(sessaoId)
            encerrarModoAcademia()
            avisar('Treino descartado')
            location.reload()
          } catch (e) {
            avisar((e as Error).message, 'erro')
          }
        }}
      >
        Apagar o treino
      </button>
      <button className="botao botao-fantasma destaque-descartar" onClick={() => setConfirmar(false)}>
        Manter
      </button>
    </span>
  )
}
