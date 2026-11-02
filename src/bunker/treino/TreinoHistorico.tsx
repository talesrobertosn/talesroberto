import { repo } from '../dados/repo'
import { rota } from '../app/rota'
import { Carregando, Falha, useDados, Vazio, Voltar } from '../ui/componentes'
import { IconeRelogio, IconeSeta } from '../ui/icones'
import { dataLonga, duracao, hora, inteiro } from '../ui/formato'

export function TreinoHistorico() {
  const { dados, erro, carregando, recarregar } = useDados(() => repo.sessoesRecentes(1000))
  if (erro) return <div className="pagina"><Falha erro={erro} tentar={recarregar} /></div>
  if (carregando && !dados) return <div className="pagina"><Carregando /></div>
  const sessoes = dados ?? []

  const meses = new Map<string, typeof sessoes>()
  for (const s of sessoes) {
    const chave = new Date(s.iniciada_em).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    meses.set(chave, [...(meses.get(chave) ?? []), s])
  }

  return (
    <div className="pagina">
      <Voltar para={rota('/treino')}>Treino</Voltar>
      <header className="cabecalho">
        <p className="sobrescrito">Treino</p>
        <h1 className="titulo">Histórico</h1>
        <p className="subtitulo">
          {sessoes.length} treinos · {inteiro(sessoes.reduce((t, s) => t + s.series, 0))} séries registradas
        </p>
      </header>
      {sessoes.length === 0 && (
        <div className="painel">
          <Vazio icone={<IconeRelogio />} titulo="Nenhum treino ainda">
            <a className="botao botao-primario" href={rota('/treino')}>
              Ir para o treino
            </a>
          </Vazio>
        </div>
      )}
      {[...meses.entries()].map(([mes, lista]) => (
        <section className="secao" key={mes}>
          <h2 className="dia-rotulo">
            {mes.charAt(0).toUpperCase() + mes.slice(1)}
          </h2>
          <div className="painel lista">
            {lista.map((s) => (
              <a key={s.id} className="linha-lista" href={rota(`/treino/sessao/${s.id}`)}>
                <span className="linha-principal">
                  <strong>{s.ficha_nome ?? 'Treino livre'}</strong>
                  <span>
                    {dataLonga(s.iniciada_em)} · {hora(s.iniciada_em)}
                    {s.concluida_em
                      ? ` · ${duracao(new Date(s.concluida_em).getTime() - new Date(s.iniciada_em).getTime())}`
                      : ' · em andamento'}
                  </span>
                </span>
                <span className="linha-valor">
                  {s.series} séries
                  <small>
                    R{s.rodada ?? '—'} · {inteiro(s.volume)} kg
                  </small>
                </span>
                <IconeSeta className="seta" />
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
