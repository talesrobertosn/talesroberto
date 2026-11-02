// Monta as séries planejadas de um exercício para a rodada do dia e sugere carga/reps
// a partir do que foi feito da última vez (ou da referência da planilha).

export type ItemPlano = {
  principal_series: number | null
  principal_min: number | null
  principal_max: number | null
  apoio_series: number
  apoio_min: number
  apoio_max: number
  referencia_kg: number | null
  referencia_reps: number | null
}

export type SerieAnterior = { numero: number; kg: number; reps: number; tipo: string }

export type SeriePlanejada = {
  numero: number
  tipo: 'principal' | 'apoio' | 'normal'
  min: number
  max: number
  kgSugerido: number | null
  repsSugeridas: number | null
  origem: 'ultima' | 'referencia' | null
}

export const ehDeload = (rir: string | undefined) => /deload/i.test(rir ?? '')

/** Arredonda para a anilha mais próxima (2,5 kg por padrão). */
export const anilha = (kg: number, passo = 2.5) => Math.max(0, Math.round(kg / passo) * passo)

export function planejarSeries(item: ItemPlano, opcoes: { deload: boolean; anteriores: SerieAnterior[] }): SeriePlanejada[] {
  const temPrincipal = Boolean(item.principal_series)
  const nPrincipal = item.principal_series ?? 0
  let nApoio = item.apoio_series
  // Deload: 1 série a menos (das de apoio), cerca de 15% menos carga.
  if (opcoes.deload) nApoio = Math.max(nPrincipal ? 0 : 1, nApoio - 1)

  const plano: SeriePlanejada[] = []
  for (let i = 0; i < nPrincipal + nApoio; i++) {
    const principal = i < nPrincipal
    const min = principal ? item.principal_min! : item.apoio_min
    const max = principal ? item.principal_max! : item.apoio_max
    const tipo: SeriePlanejada['tipo'] = temPrincipal ? (principal ? 'principal' : 'apoio') : 'normal'

    let kg: number | null = null
    let reps: number | null = null
    let origem: SeriePlanejada['origem'] = null

    const mesmoNumero = opcoes.anteriores.find((a) => a.numero === i + 1 && a.tipo !== 'aquecimento')
    const mesmoTipo = opcoes.anteriores.filter((a) => a.tipo === tipo).at(-1)
    const anterior = mesmoNumero ?? mesmoTipo ?? opcoes.anteriores.at(-1)
    if (anterior) {
      kg = anterior.kg
      reps = anterior.reps
      origem = 'ultima'
    } else if (item.referencia_kg != null) {
      // Referência = a série registrada na planilha (principal, ou a primeira série).
      kg = principal || !temPrincipal ? item.referencia_kg : anilha(item.referencia_kg * 0.9)
      reps = item.referencia_reps
      origem = 'referencia'
    }
    if (kg != null && opcoes.deload) kg = anilha(kg * 0.85)
    if (reps != null) reps = Math.min(Math.max(reps, min), max)
    plano.push({ numero: i + 1, tipo, min, max, kgSugerido: kg, repsSugeridas: reps ?? min, origem })
  }
  return plano
}

/** Progressão dupla: fechou o topo da faixa em todas as séries → hora de subir a carga. */
export function fechouTopo(series: { reps: number; max: number }[]): boolean {
  return series.length > 0 && series.every((s) => s.reps >= s.max)
}
