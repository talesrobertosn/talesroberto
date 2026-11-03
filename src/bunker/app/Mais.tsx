import { IconeAjustes, IconeCorpo, IconeDiario, IconeGrafico, IconeSeta } from '../ui/icones'
import { rota } from './rota'

const ITENS = [
  { para: '/cirurgias', titulo: 'Cirurgias', detalhe: 'Livro de cirurgias: semana, mês, ano e residência', Icone: IconeGrafico },
  { para: '/corpo', titulo: 'Corpo', detalhe: 'Peso semanal, ritmo e metas de macros', Icone: IconeCorpo },
  { para: '/diario', titulo: 'Diário', detalhe: 'Registros, humor e busca', Icone: IconeDiario },
  { para: '/ajustes', titulo: 'Ajustes', detalhe: 'Tema, senha e aparelhos conectados', Icone: IconeAjustes },
]

export function Mais() {
  return (
    <div className="pagina">
      <header className="cabecalho">
        <h1 className="titulo">Mais</h1>
      </header>
      <nav className="painel lista" aria-label="Outras seções">
        {ITENS.map(({ para, titulo, detalhe, Icone }) => (
          <a key={para} className="linha-lista" href={rota(para)}>
            <span className="linha-icone">
              <Icone />
            </span>
            <span className="linha-principal">
              <strong>{titulo}</strong>
              <span>{detalhe}</span>
            </span>
            <IconeSeta className="seta" />
          </a>
        ))}
      </nav>
    </div>
  )
}
