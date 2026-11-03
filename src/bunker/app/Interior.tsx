import { Casca } from './Casca'
import { casar, useRota } from './rota'
import { Inicio } from './Inicio'
import { Ajustes } from './Ajustes'
import { Mais } from './Mais'
import { Notas } from '../notas/Notas'
import { Cirurgias } from '../cirurgias/Cirurgias'
import { Agenda } from '../agenda/Agenda'
import { Rascunho } from '../rascunho/Rascunho'
import { Arquivos } from '../arquivos/Arquivos'
import { Projetos } from '../projetos/Projetos'
import { Pacientes } from '../pacientes/Pacientes'
import { PacienteFicha } from '../pacientes/PacienteFicha'
import { PacienteEditar, PacienteNovo } from '../pacientes/PacienteForm'
import { TreinoHome } from '../treino/TreinoHome'
import { TreinoSessao } from '../treino/TreinoSessao'
import { ExercicioProgresso } from '../treino/ExercicioProgresso'
import { TreinoHistorico } from '../treino/TreinoHistorico'
import { TreinoExportar } from '../treino/TreinoExportar'
import { Progresso } from '../treino/Progresso'
import { FichaDetalhe } from '../treino/FichaDetalhe'
import { Diario } from '../diario/Diario'
import { Vazio } from '../ui/componentes'
import { IconeBusca } from '../ui/icones'

function Pagina({ caminho, email }: { caminho: string; email: string }) {
  if (caminho === '/') return <Inicio />
  if (caminho === '/treino') return <TreinoHome />
  if (caminho === '/treino/historico') return <TreinoHistorico />
  if (caminho === '/treino/exportar') return <TreinoExportar />
  if (caminho === '/treino/progresso') return <Progresso />
  let p = casar('/treino/sessao/:id', caminho)
  if (p) return <TreinoSessao sessaoId={p.id} />
  p = casar('/treino/exercicio/:id', caminho)
  if (p) return <ExercicioProgresso exercicioId={p.id} />
  p = casar('/treino/ficha/:id', caminho)
  if (p) return <FichaDetalhe fichaId={p.id} />
  if (caminho === '/pacientes') return <Pacientes />
  if (caminho === '/pacientes/novo') return <PacienteNovo />
  p = casar('/pacientes/:id/editar', caminho)
  if (p) return <PacienteEditar id={p.id} />
  p = casar('/pacientes/:id', caminho)
  if (p) return <PacienteFicha id={p.id} />
  if (caminho === '/cirurgias') return <Cirurgias />
  if (caminho === '/agenda') return <Agenda />
  if (caminho === '/rascunho') return <Rascunho />
  if (caminho === '/arquivos') return <Arquivos />
  if (caminho === '/projetos') return <Projetos />
  if (caminho === '/notas') return <Notas />
  if (caminho === '/mais') return <Mais />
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
