// Cálculos de força. Valores estimados, sempre rotulados como estimativa na interface.

export type SerieFeita = {
  exercicioId: string
  kg: number
  reps: number
  feitaEm: string // ISO
  rodada?: number | null
  principal?: boolean
}

/**
 * 1RM estimado pela fórmula de Epley. Acima de 12 repetições a estimativa perde
 * precisão; devolvemos mesmo assim, e a interface só destaca séries até 12.
 * `pesoCorporal` entra quando a carga é adicional (barra fixa com carga: corpo + carga).
 */
export function umRmEstimado(kg: number, reps: number, pesoCorporal = 0): number {
  const total = kg + pesoCorporal
  if (reps <= 0 || total <= 0) return 0
  if (reps === 1) return total
  return arredondar(total * (1 + reps / 30), 1)
}

export function volume(series: Pick<SerieFeita, 'kg' | 'reps'>[]): number {
  return series.reduce((s, x) => s + x.kg * x.reps, 0)
}

export type Recordes = {
  maiorCarga: SerieFeita | null
  melhor1Rm: { serie: SerieFeita; valor: number } | null
  maisReps: SerieFeita | null
}

export function recordes(series: SerieFeita[], pesoCorporal = 0): Recordes {
  let maiorCarga: SerieFeita | null = null
  let melhor1Rm: Recordes['melhor1Rm'] = null
  let maisReps: SerieFeita | null = null
  for (const s of series) {
    if (!maiorCarga || s.kg > maiorCarga.kg || (s.kg === maiorCarga.kg && s.reps > maiorCarga.reps)) maiorCarga = s
    if (!maisReps || s.reps > maisReps.reps || (s.reps === maisReps.reps && s.kg > maisReps.kg)) maisReps = s
    const v = umRmEstimado(s.kg, s.reps, pesoCorporal)
    if (!melhor1Rm || v > melhor1Rm.valor) melhor1Rm = { serie: s, valor: v }
  }
  return { maiorCarga, melhor1Rm, maisReps }
}

/** Data local (AAAA-MM-DD) de um instante ISO: um treino às 21h fica no dia em que foi feito, não no dia UTC. */
export function diaLocal(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Por dia: a melhor série (maior 1RM estimado) e o volume total do exercício. */
export function evolucaoDiaria(series: SerieFeita[], pesoCorporal = 0) {
  const porDia = new Map<string, SerieFeita[]>()
  for (const s of series) {
    const dia = diaLocal(s.feitaEm)
    porDia.set(dia, [...(porDia.get(dia) ?? []), s])
  }
  return [...porDia.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, lista]) => {
      const melhor = lista.reduce((a, b) =>
        umRmEstimado(b.kg, b.reps, pesoCorporal) > umRmEstimado(a.kg, a.reps, pesoCorporal) ? b : a,
      )
      return {
        dia,
        melhor,
        umRm: umRmEstimado(melhor.kg, melhor.reps, pesoCorporal),
        maiorCarga: Math.max(...lista.map((s) => s.kg)),
        volume: volume(lista),
        series: lista.length,
      }
    })
}

/** Comparação entre duas rodadas usando a série principal (ou a primeira série) de cada uma. */
export function compararRodadas(series: SerieFeita[], a: number, b: number, pesoCorporal = 0) {
  const melhorDa = (r: number) => {
    const daRodada = series.filter((s) => s.rodada === r)
    if (daRodada.length === 0) return null
    return Math.max(...daRodada.map((s) => umRmEstimado(s.kg, s.reps, pesoCorporal)))
  }
  const va = melhorDa(a)
  const vb = melhorDa(b)
  if (va == null || vb == null) return { a: va, b: vb, delta: null, deltaPct: null }
  return { a: va, b: vb, delta: arredondar(vb - va, 1), deltaPct: va ? arredondar(((vb - va) / va) * 100, 1) : null }
}

export function arredondar(n: number, casas = 1): number {
  const f = 10 ** casas
  return Math.round(n * f) / f
}
