import type { RodadaPlano } from '../dominio/rodada'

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

/** Tudo o que o site guarda, num documento só. */
export type Banco = {
  exercicios: Exercicio[]
  planos: Plano[]
  fichas: Ficha[]
  itens: Item[]
  sessoes: Sessao[]
  series: Serie[]
}
