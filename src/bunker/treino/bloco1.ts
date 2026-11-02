// Transcrição fiel da planilha "Treino_Bloco1_Bulking.xlsx" (abas Bloco, Upper A, Lower A,
// Upper B, Lower B e Corpo). É o ponto de partida oferecido quando a Academia está vazia.
// As "últimas referências" entram como referência do item, não como sessões: elas não têm data.

export const GRUPOS_MUSCULARES = [
  'Quadríceps',
  'Posterior de coxa',
  'Glúteos',
  'Panturrilha',
  'Peitoral',
  'Dorsais',
  'Ombro anterior',
  'Ombro lateral',
  'Ombro posterior',
  'Bíceps',
  'Tríceps',
  'Antebraço',
  'Abdômen',
  'Outro',
] as const

export type GrupoMuscular = (typeof GRUPOS_MUSCULARES)[number]

export type ExercicioSemente = {
  nome: string
  grupo: GrupoMuscular
  unilateral?: boolean
  /** Carga anotada é adicional ao peso do corpo (barra fixa com carga). */
  somaPesoCorporal?: boolean
}

export type ItemSemente = {
  par: string
  exercicio: string
  prescricao: string
  descanso: string
  referencia: string
}

export type FichaSemente = {
  nome: string
  tipo: 'Força' | 'Volume'
  minutos: number
  conteudo: string
  itens: ItemSemente[]
}

export const EXERCICIOS: ExercicioSemente[] = [
  { nome: 'Supino reto com barra', grupo: 'Peitoral' },
  { nome: 'Barra fixa com carga', grupo: 'Dorsais', somaPesoCorporal: true },
  { nome: 'Remada com apoio no peito', grupo: 'Dorsais' },
  { nome: 'Crucifixo na polia', grupo: 'Peitoral' },
  { nome: 'Rosca com barra EZ', grupo: 'Bíceps' },
  { nome: 'Tríceps acima da cabeça na polia', grupo: 'Tríceps' },
  { nome: 'Elevação lateral com halteres', grupo: 'Ombro lateral' },
  { nome: 'Rosca bayesiana na polia', grupo: 'Bíceps', unilateral: true },
  { nome: 'Hack squat', grupo: 'Quadríceps' },
  { nome: 'Terra romeno', grupo: 'Posterior de coxa' },
  { nome: 'Panturrilha sentada', grupo: 'Panturrilha' },
  { nome: 'Cadeira extensora unilateral', grupo: 'Quadríceps', unilateral: true },
  { nome: 'Mesa flexora sentada', grupo: 'Posterior de coxa' },
  { nome: 'Roda abdominal', grupo: 'Abdômen' },
  { nome: 'Supino inclinado com halteres', grupo: 'Peitoral' },
  { nome: 'Puxada alta pegada neutra', grupo: 'Dorsais' },
  { nome: 'Remada unilateral com halter', grupo: 'Dorsais', unilateral: true },
  { nome: 'Rosca inclinada com halteres', grupo: 'Bíceps' },
  { nome: 'Tríceps testa com barra EZ', grupo: 'Tríceps' },
  { nome: 'Crucifixo inverso na máquina', grupo: 'Ombro posterior' },
  { nome: 'Abdominal na polia', grupo: 'Abdômen' },
  { nome: 'Leg press com pés baixos e próximos', grupo: 'Quadríceps' },
  { nome: 'Panturrilha no leg press', grupo: 'Panturrilha' },
  { nome: 'Elevação de pernas suspenso', grupo: 'Abdômen' },
  { nome: 'Pallof press na polia', grupo: 'Abdômen', unilateral: true },
]

export const PLANO = {
  nome: 'Bloco 1',
  descricao: 'Upper / Lower · bulking limpo · força e hipertrofia · foco em bíceps, quadríceps e abdômen',
  regras: [
    'Rodada = os quatro treinos em sequência, sem dia fixo. Com 3 treinos na semana, a rodada atravessa para a semana seguinte.',
    'Pares = alternar os exercícios de mesma letra, com o descanso indicado entre eles. Se um tiver uma série a mais, ela é feita sozinha no fim.',
    'Série principal = 1 série pesada na faixa de 4-6, depois as séries de apoio com cerca de 10% menos carga.',
    'Registro = anotar a série principal onde houver. Nos demais exercícios, anotar a primeira série.',
    'Progressão dupla: ao fechar o topo da faixa em todas as séries, subir a carga e voltar para a base da faixa.',
  ],
  rodadas: [
    { numero: 1, rir: '3', carga: 'Partir da última referência' },
    { numero: 2, rir: '2', carga: 'Subir carga ou repetições' },
    { numero: 3, rir: '2', carga: 'Subir carga ou repetições' },
    { numero: 4, rir: '1', carga: 'Subir carga ou repetições' },
    { numero: 5, rir: '0-1', carga: 'Pico do bloco' },
    { numero: 6, rir: 'deload', carga: '1 série a menos · cerca de 15% menos carga' },
  ],
}

export const FICHAS: FichaSemente[] = [
  {
    nome: 'Upper A',
    tipo: 'Força',
    minutos: 50,
    conteudo: 'Supino e barra fixa pesados · remada · crucifixo · bíceps · tríceps · ombro',
    itens: [
      { par: 'A1', exercicio: 'Supino reto com barra', prescricao: '1 × 4-6 + 2 × 6-8', descanso: '90 s', referencia: '60 × 7' },
      { par: 'A2', exercicio: 'Barra fixa com carga', prescricao: '1 × 4-6 + 2 × 6-8', descanso: '90 s', referencia: '+10 × 8' },
      { par: 'B1', exercicio: 'Remada com apoio no peito', prescricao: '3 × 8-10', descanso: '60 s', referencia: 'novo' },
      { par: 'B2', exercicio: 'Crucifixo na polia', prescricao: '3 × 10-15', descanso: '60 s', referencia: '20 × 8' },
      { par: 'C1', exercicio: 'Rosca com barra EZ', prescricao: '3 × 6-10', descanso: '60 s', referencia: '20 × 10' },
      { par: 'C2', exercicio: 'Tríceps acima da cabeça na polia', prescricao: '4 × 8-12', descanso: '60 s', referencia: '45 × 8' },
      { par: 'D1', exercicio: 'Elevação lateral com halteres', prescricao: '4 × 10-15', descanso: '45 s', referencia: '16 × 10' },
      { par: 'D2', exercicio: 'Rosca bayesiana na polia', prescricao: '2 × 10-15', descanso: '45 s', referencia: 'novo' },
    ],
  },
  {
    nome: 'Lower A',
    tipo: 'Força',
    minutos: 55,
    conteudo: 'Hack squat pesado · terra romeno · extensora · flexora · panturrilha · abdômen',
    itens: [
      { par: 'A', exercicio: 'Hack squat', prescricao: '1 × 4-6 + 3 × 6-8', descanso: '3 min', referencia: '80 × 8' },
      { par: 'B1', exercicio: 'Terra romeno', prescricao: '3 × 6-8', descanso: '90 s', referencia: '60 × 7' },
      { par: 'B2', exercicio: 'Panturrilha sentada', prescricao: '3 × 10-15', descanso: '60 s', referencia: '40 × 8' },
      { par: 'C1', exercicio: 'Cadeira extensora unilateral', prescricao: '4 × 8-10 por perna', descanso: '60 s', referencia: '60 × 8' },
      { par: 'C2', exercicio: 'Mesa flexora sentada', prescricao: '4 × 10-12', descanso: '60 s', referencia: '60 × 8' },
      { par: 'D', exercicio: 'Roda abdominal', prescricao: '3 × 8-12', descanso: '60 s', referencia: 'novo' },
    ],
  },
  {
    nome: 'Upper B',
    tipo: 'Volume',
    minutos: 55,
    conteudo: 'Inclinado · puxada · remada · bíceps · tríceps · ombro · abdômen',
    itens: [
      { par: 'A1', exercicio: 'Supino inclinado com halteres', prescricao: '3 × 8-10', descanso: '90 s', referencia: '34 × 10' },
      { par: 'A2', exercicio: 'Puxada alta pegada neutra', prescricao: '3 × 8-10', descanso: '90 s', referencia: '100 × 10' },
      { par: 'B1', exercicio: 'Remada unilateral com halter', prescricao: '3 × 8-12', descanso: '60 s', referencia: '36 × 10' },
      { par: 'B2', exercicio: 'Elevação lateral com halteres', prescricao: '4 × 12-20', descanso: '45 s', referencia: '16 × 10' },
      { par: 'C1', exercicio: 'Rosca inclinada com halteres', prescricao: '3 × 8-12', descanso: '60 s', referencia: '14 × 9' },
      { par: 'C2', exercicio: 'Tríceps testa com barra EZ', prescricao: '4 × 8-12', descanso: '60 s', referencia: '12 × 10' },
      { par: 'D1', exercicio: 'Crucifixo inverso na máquina', prescricao: '3 × 12-15', descanso: '45 s', referencia: '60 × 10' },
      { par: 'D2', exercicio: 'Abdominal na polia', prescricao: '3 × 8-12', descanso: '45 s', referencia: '55 × 10' },
      { par: 'E', exercicio: 'Rosca bayesiana na polia', prescricao: '2 × 10-15', descanso: '60 s', referencia: 'novo' },
    ],
  },
  {
    nome: 'Lower B',
    tipo: 'Volume',
    minutos: 50,
    conteudo: 'Leg press · extensora · flexora · panturrilha · abdômen',
    itens: [
      { par: 'A', exercicio: 'Leg press com pés baixos e próximos', prescricao: '4 × 8-12', descanso: '2 min', referencia: '160 × 10' },
      { par: 'B1', exercicio: 'Cadeira extensora unilateral', prescricao: '4 × 12-15 por perna', descanso: '60 s', referencia: '60 × 8' },
      { par: 'B2', exercicio: 'Mesa flexora sentada', prescricao: '3 × 10-12', descanso: '60 s', referencia: '60 × 8' },
      { par: 'C1', exercicio: 'Panturrilha no leg press', prescricao: '4 × 10-15', descanso: '45 s', referencia: '40 × 12' },
      { par: 'C2', exercicio: 'Elevação de pernas suspenso', prescricao: '3 × 10-15', descanso: '45 s', referencia: 'novo' },
      { par: 'D', exercicio: 'Pallof press na polia', prescricao: '3 × 10-12 por lado', descanso: '45 s', referencia: '40 × 10' },
    ],
  },
]

/** Aba "Corpo" da planilha. */
export const METAS_CORPO = {
  pesoInicialKg: 69,
  alturaCm: 180,
  idade: 28,
  fatorAtividade: 1.5,
  gastoRepousoKcal: 1680,
  manutencaoKcal: 2520,
  kcal: 2770,
  proteinaG: 138,
  gorduraG: 62,
  carboidratoG: 415,
  creatinaG: 5,
  objetivo: 'Bulking limpo · ganho alvo de 0,25 a 0,5% do peso por semana',
  ritmoMinPct: 0.25,
  ritmoMaxPct: 0.5,
}
