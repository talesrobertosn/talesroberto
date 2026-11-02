// Exportação do histórico de treinos para análise posterior (inclusive em IA).
// Colunas e unidades fixas: datas ISO 8601, carga em kg, descanso em segundos, ponto decimal.

export type LinhaExportacao = {
  data: string
  hora: string
  plano: string
  ficha: string
  rodada: number | null
  exercicio: string
  grupo_muscular: string
  serie: number
  tipo: string
  carga_kg: number
  reps: number
  rir: number | null
  rpe: number | null
  descanso_s: number | null
  lado: string | null
  um_rm_estimado_kg: number
  volume_kg: number
  observacao: string | null
}

export const COLUNAS: (keyof LinhaExportacao)[] = [
  'data',
  'hora',
  'plano',
  'ficha',
  'rodada',
  'exercicio',
  'grupo_muscular',
  'serie',
  'tipo',
  'carga_kg',
  'reps',
  'rir',
  'rpe',
  'descanso_s',
  'lado',
  'um_rm_estimado_kg',
  'volume_kg',
  'observacao',
]

function celulaCsv(v: unknown): string {
  if (v == null) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function paraCsv(linhas: LinhaExportacao[]): string {
  const cab = COLUNAS.join(',')
  const corpo = linhas.map((l) => COLUNAS.map((c) => celulaCsv(l[c])).join(','))
  // BOM para o Excel reconhecer UTF-8 (acentos) ao abrir direto.
  return '﻿' + [cab, ...corpo].join('\r\n') + '\r\n'
}

export function paraJson(linhas: LinhaExportacao[], filtros: Record<string, unknown>): string {
  return JSON.stringify(
    {
      formato: 'talesroberto.treino.v1',
      gerado_em: new Date().toISOString(),
      unidades: { carga: 'kg', descanso: 's', data: 'ISO 8601 (horário local)', um_rm: 'Epley, estimado' },
      filtros,
      total: linhas.length,
      series: linhas,
    },
    null,
    2,
  )
}

export function paraPlanilha(linhas: LinhaExportacao[]): (string | number | null)[][] {
  return [COLUNAS as string[], ...linhas.map((l) => COLUNAS.map((c) => l[c] as string | number | null))]
}
