import { casar, rota, useRota } from './rota'
import { Ajustes } from './Ajustes'
import { TreinoHome } from '../treino/TreinoHome'
import { TreinoSessao } from '../treino/TreinoSessao'
import { ExercicioProgresso } from '../treino/ExercicioProgresso'
import { TreinoHistorico } from '../treino/TreinoHistorico'
import { TreinoExportar } from '../treino/TreinoExportar'
import { Progresso } from '../treino/Progresso'
import { FichaDetalhe } from '../treino/FichaDetalhe'
import { Vazio } from '../ui/componentes'
import { IconeAjustes, IconeBusca, IconeTreino } from '../ui/icones'

function Pagina({ caminho }: { caminho: string }) {
  if (caminho === '/' || caminho === '/treino') return <TreinoHome />
  if (caminho === '/treino/historico') return <TreinoHistorico />
  if (caminho === '/treino/exportar') return <TreinoExportar />
  if (caminho === '/treino/progresso') return <Progresso />
  if (caminho === '/ajustes') return <Ajustes />
  let p = casar('/treino/sessao/:id', caminho)
  if (p) return <TreinoSessao sessaoId={p.id} />
  p = casar('/treino/exercicio/:id', caminho)
  if (p) return <ExercicioProgresso exercicioId={p.id} />
  p = casar('/treino/ficha/:id', caminho)
  if (p) return <FichaDetalhe fichaId={p.id} />
  return (
    <Vazio icone={<IconeBusca />} titulo="Página não encontrada">
      <a className="botao botao-secundario" href={rota('/treino')}>
        Voltar ao treino
      </a>
    </Vazio>
  )
}

export function App() {
  const caminho = useRota()
  return (
    <div className="conteudo">
      <header className="topo">
        <a className="marca" href={rota('/treino')}>
          <span className="monograma" aria-hidden="true">
            <IconeTreino />
          </span>
          <span className="marca-nome">Treino</span>
        </a>
        <a
          className="botao botao-fantasma botao-icone"
          href={rota('/ajustes')}
          aria-label="Backup e ajustes"
          aria-current={caminho === '/ajustes' ? 'page' : undefined}
        >
          <IconeAjustes />
        </a>
      </header>
      <main>
        <Pagina caminho={caminho} key={caminho} />
      </main>
    </div>
  )
}
