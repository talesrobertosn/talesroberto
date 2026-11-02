import { Casca } from './Casca'
import { casar, useRota } from './rota'
import { Inicio } from './Inicio'
import { Ajustes } from './Ajustes'
import { TreinoHome } from '../treino/TreinoHome'
import { TreinoSessao } from '../treino/TreinoSessao'
import { ExercicioProgresso } from '../treino/ExercicioProgresso'
import { TreinoHistorico } from '../treino/TreinoHistorico'
import { TreinoExportar } from '../treino/TreinoExportar'
import { FichaDetalhe } from '../treino/FichaDetalhe'
import { Corpo } from '../corpo/Corpo'
import { Diario } from '../diario/Diario'
import { Vazio } from '../ui/componentes'
import { IconeBusca } from '../ui/icones'

function Pagina({ caminho, email }: { caminho: string; email: string }) {
  if (caminho === '/') return <Inicio />
  if (caminho === '/treino') return <TreinoHome />
  if (caminho === '/treino/historico') return <TreinoHistorico />
  if (caminho === '/treino/exportar') return <TreinoExportar />
  let p = casar('/treino/sessao/:id', caminho)
  if (p) return <TreinoSessao sessaoId={p.id} />
  p = casar('/treino/exercicio/:id', caminho)
  if (p) return <ExercicioProgresso exercicioId={p.id} />
  p = casar('/treino/ficha/:id', caminho)
  if (p) return <FichaDetalhe fichaId={p.id} />
  if (caminho === '/corpo') return <Corpo />
  if (caminho === '/diario') return <Diario />
  if (caminho === '/ajustes') return <Ajustes email={email} />
  return (
    <Vazio icone={<IconeBusca />} titulo="Página não encontrada">
      <a className="botao botao-secundario" href="#/">
        Voltar ao início
      </a>
    </Vazio>
  )
}

export default function Interior({ email }: { email: string }) {
  const caminho = useRota()
  return (
    <Casca atual={caminho}>
      <Pagina caminho={caminho} email={email} key={caminho} />
    </Casca>
  )
}
