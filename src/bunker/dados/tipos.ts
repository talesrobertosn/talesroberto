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
