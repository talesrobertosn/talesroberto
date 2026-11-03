import { IconeAgenda, IconeAjustes, IconeDownload, IconeDiario, IconeGrafico, IconeNotas, IconeProjetos, IconeSeta } from '../ui/icones'
import { rota } from './rota'

const ITENS = [
  { para: '/rascunho', titulo: 'Rascunho de evoluções', detalhe: 'Visita: evolução do dia, copiar para o hospital e pendências', Icone: IconeNotas },
  { para: '/agenda', titulo: 'Agenda', detalhe: 'Compromissos, reuniões e o que já foi feito', Icone: IconeAgenda },
  { para: '/arquivos', titulo: 'Arquivos', detalhe: 'Seu pendrive: PDFs e qualquer arquivo, até 1 GB', Icone: IconeDownload },
  { para: '/projetos', titulo: 'Projetos', detalhe: 'Ideias em árvore: site, receitas, o que for', Icone: IconeProjetos },
  { para: '/cirurgias', titulo: 'Cirurgias', detalhe: 'Livro de cirurgias: semana, mês, ano e residência', Icone: IconeGrafico },
  { para: '/diario', titulo: 'Diário', detalhe: 'Registros, gratidão, humor e busca', Icone: IconeDiario },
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
