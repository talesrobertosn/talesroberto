import type { ReactNode } from 'react'
import {
  IconeAjustes,
  IconeDiario,
  IconeDownload,
  IconeAgenda,
  IconeProjetos,
  IconeGrafico,
  IconeInicio,
  IconeNotas,
  IconePacientes,
  IconeReticencias,
  IconeTreino,
} from '../ui/icones'
import { rota } from './rota'
import { PilulaAcademia } from './PilulaAcademia'

// Computador: tudo na lateral. Celular: as quatro telas do dia a dia + "Mais" (o resto).
const ITENS = [
  { para: '/', rotulo: 'Início', Icone: IconeInicio },
  { para: '/pacientes', rotulo: 'Pacientes', Icone: IconePacientes },
  { para: '/rascunho', rotulo: 'Rascunho', Icone: IconeNotas },
  { para: '/treino', rotulo: 'Treino', Icone: IconeTreino },
  { para: '/notas', rotulo: 'Notas', Icone: IconeNotas },
  { para: '/cirurgias', rotulo: 'Cirurgias', Icone: IconeGrafico },
  { para: '/agenda', rotulo: 'Agenda', Icone: IconeAgenda },
  { para: '/projetos', rotulo: 'Projetos', Icone: IconeProjetos },
  { para: '/arquivos', rotulo: 'Arquivos', Icone: IconeDownload },
  { para: '/diario', rotulo: 'Diário', Icone: IconeDiario },
]

const ABAS_CELULAR = [ITENS[0], ITENS[1], ITENS[3], ITENS[4], { para: '/mais', rotulo: 'Mais', Icone: IconeReticencias }]
const DENTRO_DO_MAIS = ['/mais', '/rascunho', '/arquivos', '/agenda', '/projetos', '/cirurgias', '/diario', '/ajustes']

const ativo = (atual: string, para: string) => (para === '/' ? atual === '/' : atual === para || atual.startsWith(para + '/'))

export function Casca({ atual, children }: { atual: string; children: ReactNode }) {
  return (
    <div className="casca">
      <aside className="lateral">
        <a className="marca" href={rota('/')}>
          <span className="monograma" aria-hidden="true">
            TR
          </span>
          <span className="marca-nome">
            Tales Roberto
            <small>Bunker</small>
          </span>
        </a>
        <nav aria-label="Seções">
          {ITENS.map(({ para, rotulo, Icone }) => (
            <a key={para} className="lateral-item" href={rota(para)} aria-current={ativo(atual, para) ? 'page' : undefined}>
              <Icone /> {rotulo}
            </a>
          ))}
        </nav>
        <div className="lateral-rodape">
          <PilulaAcademia />
          <a className="lateral-item" href={rota('/ajustes')} aria-current={atual === '/ajustes' ? 'page' : undefined}>
            <IconeAjustes /> Ajustes
          </a>
        </div>
      </aside>

      <main className="conteudo">
        <div className="topo-movel">
          <a className="marca" href={rota('/')}>
            <span className="monograma" aria-hidden="true">
              TR
            </span>
          </a>
          <PilulaAcademia />
          <a
            className="botao botao-fantasma botao-icone"
            href={rota('/ajustes')}
            aria-label="Ajustes"
            aria-current={atual === '/ajustes' ? 'page' : undefined}
          >
            <IconeAjustes />
          </a>
        </div>
        {children}
      </main>

      <nav className="abas" aria-label="Seções">
        {ABAS_CELULAR.map(({ para, rotulo, Icone }) => (
          <a
            key={para}
            className="aba"
            href={rota(para)}
            aria-current={
              (para === '/mais' ? DENTRO_DO_MAIS.some((m) => ativo(atual, m)) : ativo(atual, para)) ? 'page' : undefined
            }
          >
            <Icone />
            {rotulo}
          </a>
        ))}
      </nav>
    </div>
  )
}
