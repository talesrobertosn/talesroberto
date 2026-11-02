import type { ReactNode } from 'react'
import { IconeAjustes, IconeCorpo, IconeDiario, IconeInicio, IconeTreino } from '../ui/icones'
import { rota } from './rota'

const ITENS = [
  { para: '/', rotulo: 'Início', Icone: IconeInicio },
  { para: '/treino', rotulo: 'Treino', Icone: IconeTreino },
  { para: '/corpo', rotulo: 'Corpo', Icone: IconeCorpo },
  { para: '/diario', rotulo: 'Diário', Icone: IconeDiario },
]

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
        {ITENS.map(({ para, rotulo, Icone }) => (
          <a key={para} className="aba" href={rota(para)} aria-current={ativo(atual, para) ? 'page' : undefined}>
            <Icone />
            {rotulo}
          </a>
        ))}
      </nav>
    </div>
  )
}
