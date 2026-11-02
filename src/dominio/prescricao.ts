// Leitura das prescrições como estão escritas na planilha do Tales:
// "1 × 4-6  +  2 × 6-8", "4 × 8-10 por perna", "3 × 10-12 por lado".

export type Faixa = { series: number; min: number; max: number }

export type Prescricao = {
  /** Série pesada única na faixa de 4-6, quando houver. */
  principal: Faixa | null
  /** Séries de apoio (ou todas as séries, quando não há principal). */
  apoio: Faixa
  porLado: 'perna' | 'lado' | null
  totalSeries: number
}

const BLOCO = /(\d+)\s*[×x]\s*(\d+)\s*(?:[-–]\s*(\d+))?/g

export function lerPrescricao(texto: string): Prescricao {
  const blocos = [...texto.matchAll(BLOCO)].map((m) => ({
    series: Number(m[1]),
    min: Number(m[2]),
    max: Number(m[3] ?? m[2]),
  }))
  if (blocos.length === 0) throw new Error(`Prescrição não reconhecida: "${texto}"`)
  const porLado = /por\s+perna/i.test(texto) ? 'perna' : /por\s+lado/i.test(texto) ? 'lado' : null
  const [primeiro, segundo] = blocos
  const principal = segundo ? primeiro : null
  const apoio = segundo ?? primeiro
  return {
    principal,
    apoio,
    porLado,
    totalSeries: blocos.reduce((s, b) => s + b.series, 0),
  }
}

export type Referencia = { kg: number; reps: number; cargaAdicional: boolean }

/** "60 × 7" → 60 kg × 7; "+10 × 8" → carga adicional (barra fixa); "novo" → sem referência. */
export function lerReferencia(texto: string): Referencia | null {
  const m = texto.trim().match(/^(\+)?\s*(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+)$/)
  if (!m) return null
  return { kg: Number(m[2].replace(',', '.')), reps: Number(m[3]), cargaAdicional: Boolean(m[1]) }
}

/** "90 s" → 90; "3 min" → 180. */
export function lerDescanso(texto: string): number {
  const m = texto.trim().match(/^(\d+(?:[.,]\d+)?)\s*(s|seg|min)/i)
  if (!m) throw new Error(`Descanso não reconhecido: "${texto}"`)
  const n = Number(m[1].replace(',', '.'))
  return Math.round(m[2].toLowerCase() === 'min' ? n * 60 : n)
}

/** Faixa de repetições da série número `indice` (0 = primeira) segundo a prescrição. */
export function faixaDaSerie(p: Prescricao, indice: number): { min: number; max: number; principal: boolean } {
  if (p.principal && indice < p.principal.series) {
    return { min: p.principal.min, max: p.principal.max, principal: true }
  }
  return { min: p.apoio.min, max: p.apoio.max, principal: false }
}
