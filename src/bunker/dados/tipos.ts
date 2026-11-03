import type { PacotePlano } from '../treino/importacao'
import type { RodadaPlano } from '../../dominio/rodada'

export type Exercicio = {
  id: string
  nome: string
  grupo: string
  unilateral: boolean
  soma_peso_corporal: boolean
  arquivado: boolean
}

export type Plano = {
  id: string
  nome: string
  descricao: string | null
  regras: string[]
  rodadas: RodadaPlano[]
  versao: number
  ativo: boolean
}

export type Ficha = {
  id: string
  plano_id: string
  nome: string
  tipo: string | null
  minutos: number | null
  conteudo: string | null
  ordem: number
}

export type Item = {
  id: string
  ficha_id: string
  exercicio_id: string
  par: string
  ordem: number
  prescricao_texto: string
  principal_series: number | null
  principal_min: number | null
  principal_max: number | null
  apoio_series: number
  apoio_min: number
  apoio_max: number
  por_lado: 'perna' | 'lado' | null
  descanso_s: number | null
  referencia_texto: string | null
  referencia_kg: number | null
  referencia_reps: number | null
  referencia_carga_adicional: boolean
}

export type Sessao = {
  id: string
  plano_id: string | null
  ficha_id: string | null
  ficha_nome: string | null
  rodada: number | null
  iniciada_em: string
  concluida_em: string | null
  observacoes: string | null
}

export type TipoSerie = 'principal' | 'apoio' | 'normal' | 'aquecimento'

export type Serie = {
  id: string
  sessao_id: string
  exercicio_id: string
  item_id: string | null
  numero: number
  tipo: TipoSerie
  kg: number
  reps: number
  rir: number | null
  rpe: number | null
  descanso_s: number | null
  lado: 'direito' | 'esquerdo' | null
  observacao: string | null
  feita_em: string
}

export type NovaSerie = Omit<Serie, 'id' | 'feita_em'> & { feita_em?: string }

/** Série com o contexto da sessão, para progresso e exportação. */
export type SerieComContexto = Serie & { rodada: number | null; ficha_nome: string | null; plano_id: string | null }

export type Academia = {
  plano: Plano | null
  fichas: Ficha[]
  itens: Item[]
  exercicios: Exercicio[]
}

export type PesoCorporal = { id: string; medido_em: string; kg: number; observacao: string | null }

export type MetasCorpo = {
  peso_inicial_kg: number | null
  altura_cm: number | null
  idade: number | null
  fator_atividade: number | null
  gasto_repouso_kcal: number | null
  manutencao_kcal: number | null
  kcal: number | null
  proteina_g: number | null
  gordura_g: number | null
  carboidrato_g: number | null
  creatina_g: number | null
  objetivo: string | null
  ritmo_min_pct: number | null
  ritmo_max_pct: number | null
}

export type CategoriaDiario = { id: string; nome: string; tom: 'positivo' | 'negativo' | 'neutro'; ordem: number }

export type RegistroDiario = {
  id: string
  escrito_em: string
  titulo: string | null
  texto: string
  humor: number | null
  categoria: string | null
  etiquetas: string[]
}

export type NovoRegistroDiario = Omit<RegistroDiario, 'id' | 'escrito_em'> & { escrito_em?: string }

export type Nota = { id: string; titulo: string; tipo: 'texto' | 'lista'; conteudo: string; ordem: number; atualizado_em: string }

export type Paciente = {
  id: string
  nome: string
  nascimento: string | null
  documento: string | null
  telefone: string | null
  diagnostico: string | null
  observacoes: string | null
  arquivado: boolean
  criado_em: string
  atualizado_em: string
}

export type NovoPaciente = Pick<Paciente, 'nome' | 'nascimento' | 'documento' | 'telefone' | 'diagnostico' | 'observacoes'>

/** Paciente na lista: com a data do último registro e da cirurgia mais recente (para o "PO"). */
export type PacienteResumo = Paciente & {
  ultima_data: string | null
  cirurgia_data: string | null
  registros: number
  /** Códigos de atendimento e hospitais das evoluções, para a busca. */
  atendimentos: string
}

export type TipoEvolucao = 'consulta' | 'cirurgia' | 'retorno' | 'raio-x' | 'evolucao'

export type Arquivo = {
  id: string
  paciente_id: string
  evolucao_id: string | null
  caminho: string
  miniatura: string | null
  tipo: string
  bytes: number | null
  largura: number | null
  altura: number | null
  legenda: string | null
  criado_em: string
}

export type Evolucao = {
  id: string
  paciente_id: string
  data: string
  tipo: TipoEvolucao
  texto: string
  hospital: string | null
  cidade: string | null
  codigo_atendimento: string | null
  criado_em: string
  arquivos: Arquivo[]
}

export type NovaEvolucao = Pick<Evolucao, 'paciente_id' | 'data' | 'tipo' | 'texto' | 'hospital' | 'cidade' | 'codigo_atendimento'>

/** Arquivo pronto para subir: a imagem já reduzida no aparelho e a miniatura da linha do tempo. */
export type EnvioArquivo = {
  principal: Blob
  miniatura: Blob | null
  tipo: string
  largura: number | null
  altura: number | null
  /** Etiqueta da imagem: 'Pré-op', 'Pós-op', 'Controle'… */
  legenda?: string | null
}

export type SubareaCirurgia =
  | 'trauma'
  | 'joelho'
  | 'quadril'
  | 'coluna'
  | 'ombro-cotovelo'
  | 'mao'
  | 'pe-tornozelo'
  | 'pediatrica'
  | 'tumor'
  | 'reconstrucao'
  | 'outra'

export type Cirurgia = {
  id: string
  data: string
  subarea: SubareaCirurgia
  residencia: boolean
  descricao: string | null
  hospital: string | null
  paciente_id: string | null
  evolucao_id: string | null
}

export type NovaCirurgia = Omit<Cirurgia, 'id'>

export type Compromisso = {
  id: string
  titulo: string
  inicio: string
  dia_inteiro: boolean
  duracao_min: number
  local: string | null
  notas: string | null
  lembrete_min: number | null
  feito: boolean
}

export type NovoCompromisso = Omit<Compromisso, 'id'>

export type EstadoNo = 'ideia' | 'fazendo' | 'feito'

export type NoProjeto = {
  id: string
  pai_id: string | null
  titulo: string
  nota: string | null
  estado: EstadoNo
  ordem: number
  /** 1 Urgente, 2 Alta, 3 Média, 4 Baixa; nulo = sem prioridade. */
  prioridade: number | null
  /** Posição dentro do mesmo nível de prioridade. */
  ranking: number
}

export type ArquivoPessoal = {
  id: string
  nome: string
  caminho: string
  tipo: string
  bytes: number
  pasta: string | null
  criado_em: string
}

export type Pendencia = { texto: string; feito: boolean }

export type RascunhoPaciente = {
  id: string
  nome: string
  idade: number | null
  codigo_atendimento: string | null
  leito: string | null
  diagnostico: string | null
  pendencias: Pendencia[]
  ordem: number
  alta_em: string | null
}

export type RascunhoEvolucao = {
  id: string
  rascunho_paciente_id: string
  dia: string
  texto: string
  feito: boolean
  copiado_em: string | null
}

/** Tudo o que as telas do bunker pedem ao banco. Há duas implementações: Supabase e memória (demo). */
export interface Repositorio {
  // Academia
  academia(): Promise<Academia>
  importarPlano(pacote: PacotePlano): Promise<void>
  ultimaSessaoDoPlano(planoId: string): Promise<Sessao | null>
  sessaoAberta(): Promise<Sessao | null>
  sessao(id: string): Promise<Sessao | null>
  sessoesRecentes(limite: number): Promise<(Sessao & { series: number; volume: number })[]>
  abrirSessao(s: Pick<Sessao, 'plano_id' | 'ficha_id' | 'ficha_nome' | 'rodada'>): Promise<Sessao>
  concluirSessao(id: string, observacoes: string | null, concluidaEm: string): Promise<void>
  apagarSessao(id: string): Promise<void>
  seriesDaSessao(sessaoId: string): Promise<Serie[]>
  salvarSerie(s: NovaSerie): Promise<Serie>
  atualizarSerie(id: string, campos: Partial<Pick<Serie, 'kg' | 'reps' | 'rir' | 'rpe' | 'observacao'>>): Promise<Serie>
  apagarSerie(id: string): Promise<void>
  /** Séries da sessão anterior mais recente (já concluída ou não) que contém cada exercício. */
  ultimasSeries(exercicioIds: string[], excetoSessao?: string): Promise<Record<string, Serie[]>>
  seriesDoExercicio(exercicioId: string): Promise<SerieComContexto[]>
  todasAsSeries(desde?: string, ate?: string): Promise<SerieComContexto[]>
  // Corpo
  metas(): Promise<MetasCorpo | null>
  salvarMetas(m: Partial<MetasCorpo>): Promise<void>
  pesos(): Promise<PesoCorporal[]>
  salvarPeso(medidoEm: string, kg: number): Promise<void>
  apagarPeso(id: string): Promise<void>
  // Diário
  categorias(): Promise<CategoriaDiario[]>
  criarCategoria(nome: string, tom: CategoriaDiario['tom']): Promise<CategoriaDiario>
  registros(filtro: { busca?: string; categoria?: string; limite?: number }): Promise<RegistroDiario[]>
  salvarRegistro(r: NovoRegistroDiario, id?: string): Promise<RegistroDiario>
  apagarRegistro(id: string): Promise<void>
  // Notas
  notas(): Promise<Nota[]>
  criarNota(titulo: string, ordem: number, tipo?: Nota['tipo']): Promise<Nota>
  salvarNota(id: string, campos: Partial<Pick<Nota, 'titulo' | 'conteudo' | 'ordem' | 'tipo'>>): Promise<Nota>
  apagarNota(id: string): Promise<void>
  // Pacientes
  pacientes(): Promise<PacienteResumo[]>
  paciente(id: string): Promise<Paciente | null>
  salvarPaciente(p: Partial<NovoPaciente>, id?: string): Promise<Paciente>
  apagarPaciente(id: string): Promise<void>
  evolucoes(pacienteId: string): Promise<Evolucao[]>
  salvarEvolucao(e: Partial<NovaEvolucao>, id?: string): Promise<Evolucao>
  apagarEvolucao(e: Evolucao): Promise<void>
  enviarArquivo(pacienteId: string, evolucaoId: string, envio: EnvioArquivo): Promise<Arquivo>
  apagarArquivo(a: Arquivo): Promise<void>
  /** Links temporários (1 h) para abrir arquivos do bucket privado. */
  links(caminhos: string[]): Promise<Record<string, string>>
  // Livro de cirurgias
  cirurgias(): Promise<Cirurgia[]>
  cirurgiaDaEvolucao(evolucaoId: string): Promise<Cirurgia | null>
  salvarCirurgia(c: Partial<NovaCirurgia>, id?: string): Promise<Cirurgia>
  /** Cria ou atualiza a cirurgia ligada a uma evolução do tipo cirurgia. */
  salvarCirurgiaDaEvolucao(c: Partial<NovaCirurgia> & { evolucao_id: string }): Promise<Cirurgia>
  apagarCirurgia(id: string): Promise<void>
  // Agenda
  compromissos(desde: string, ate: string): Promise<Compromisso[]>
  salvarCompromisso(c: Partial<NovoCompromisso>, id?: string): Promise<Compromisso>
  apagarCompromisso(id: string): Promise<void>
  // Projetos
  nos(): Promise<NoProjeto[]>
  salvarNo(n: Partial<Omit<NoProjeto, 'id'>>, id?: string): Promise<NoProjeto>
  apagarNo(id: string): Promise<void>
  // Arquivos (pendrive)
  arquivosPessoais(): Promise<ArquivoPessoal[]>
  enviarArquivoPessoal(arquivo: File, pasta?: string | null): Promise<ArquivoPessoal>
  apagarArquivoPessoal(a: ArquivoPessoal): Promise<void>
  /** Link que já baixa o arquivo com o nome certo (vale 1 h). */
  linkParaBaixar(balde: 'arquivos' | 'pacientes', caminho: string, nome: string): Promise<string>
  /** Bytes usados no armazenamento, separados: arquivos do pendrive e imagens dos pacientes. */
  espacoUsado(): Promise<{ arquivos: number; imagens: number }>
  // Rascunho de evoluções (enfermaria)
  rascunhoPacientes(): Promise<RascunhoPaciente[]>
  salvarRascunhoPaciente(p: Partial<Omit<RascunhoPaciente, 'id'>>, id?: string): Promise<RascunhoPaciente>
  apagarRascunhoPaciente(id: string): Promise<void>
  /** Evoluções de um dia (de todos os pacientes) e a mais recente antes dele, por paciente. */
  rascunhoEvolucoes(dia: string): Promise<{ doDia: RascunhoEvolucao[]; anteriores: RascunhoEvolucao[] }>
  /** Cria ou atualiza a evolução do paciente naquele dia. */
  salvarRascunhoEvolucao(pacienteId: string, dia: string, campos: Partial<Pick<RascunhoEvolucao, 'texto' | 'feito' | 'copiado_em'>>): Promise<RascunhoEvolucao>
}

export const CATEGORIAS_PADRAO: Pick<CategoriaDiario, 'nome' | 'tom'>[] = [
  { nome: 'Reflexão', tom: 'neutro' },
  { nome: 'Gratidão', tom: 'positivo' },
  { nome: 'Aprendizado', tom: 'positivo' },
  { nome: 'Decisão', tom: 'neutro' },
  { nome: 'Ideia', tom: 'positivo' },
  { nome: 'Positivo', tom: 'positivo' },
  { nome: 'Negativo', tom: 'negativo' },
  { nome: 'Neutro', tom: 'neutro' },
]
