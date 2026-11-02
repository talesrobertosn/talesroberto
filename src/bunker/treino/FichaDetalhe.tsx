import { useState } from 'react'
import { rota } from '../app/rota'
import { Carregando, Falha, useAviso, useDados, Voltar } from '../ui/componentes'
import { minutosSegundos } from '../ui/formato'
import { carregarPainel, comecarTreino, seriesDaFicha } from './estado'

export function FichaDetalhe({ fichaId }: { fichaId: string }) {
  const { dados, erro, carregando, recarregar } = useDados(carregarPainel)
  const [abrindo, setAbrindo] = useState(false)
  const avisar = useAviso()
  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if ((carregando && !dados) || !dados) return <div className="pagina"><Carregando /></div>
  const { academia, proximo, aberta } = dados
  const ficha = academia.fichas.find((f) => f.id === fichaId)
  if (!ficha) return <div className="pagina"><Falha erro={new Error('Ficha não encontrada.')} /></div>
  const itens = academia.itens.filter((i) => i.ficha_id === ficha.id)
  const nomeEx = (id: string) => academia.exercicios.find((e) => e.id === id)?.nome ?? '—'
  const rodada = proximo?.rodada ?? 1

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">
          {ficha.tipo} · {itens.length} exercícios · {seriesDaFicha(academia, ficha.id)} séries
          {ficha.minutos ? ` · ~${ficha.minutos} min` : ''}
        </p>
        <h1 className="titulo">{ficha.nome}</h1>
        {ficha.conteudo && <p className="subtitulo">{ficha.conteudo}</p>}
      </header>

      <div className="painel" style={{ overflowX: 'auto' }}>
        <table className="tabela">
          <thead>
            <tr>
              <th>Par</th>
              <th>Exercício</th>
              <th>Séries × reps</th>
              <th className="direita">Descanso</th>
              <th className="direita">Ref.</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="etiqueta etiqueta-verde">{i.par}</span>
                </td>
                <td>
                  <a href={rota(`/treino/exercicio/${i.exercicio_id}`)} style={{ textDecoration: 'none', fontWeight: 540 }}>
                    {nomeEx(i.exercicio_id)}
                  </a>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{i.prescricao_texto}</td>
                <td className="direita">{i.descanso_s != null ? minutosSegundos(i.descanso_s) : '—'}</td>
                <td className="direita">{i.referencia_texto}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="acoes">
        {aberta ? (
          <a className="botao botao-secundario" href={rota(`/treino/sessao/${aberta.id}`)}>
            Há um treino em andamento ({aberta.ficha_nome}) — continuar
          </a>
        ) : (
          <button
            className="botao botao-primario botao-grande"
            disabled={abrindo}
            onClick={async () => {
              setAbrindo(true)
              try {
                await comecarTreino(academia, ficha, rodada)
              } catch (e) {
                avisar((e as Error).message, 'erro')
                setAbrindo(false)
              }
            }}
          >
            Treinar {ficha.nome} agora · rodada {rodada}
          </button>
        )}
      </div>
    </div>
  )
}
