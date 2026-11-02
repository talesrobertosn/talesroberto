// Rodada = as fichas do bloco em sequência, sem dia fixo (com 3 treinos na semana,
// a rodada atravessa para a semana seguinte). O bloco tem 6 rodadas; a 6ª é deload.

export type RodadaPlano = { numero: number; rir: string; carga: string }

export type UltimaSessao = { fichaId: string; rodada: number } | null

export type ProximoPasso = { fichaId: string; rodada: number; blocoConcluido: boolean }

export function proximoPasso(fichasEmOrdem: string[], ultima: UltimaSessao, totalRodadas = 6): ProximoPasso {
  if (fichasEmOrdem.length === 0) throw new Error('Plano sem fichas.')
  if (!ultima) return { fichaId: fichasEmOrdem[0], rodada: 1, blocoConcluido: false }
  const i = fichasEmOrdem.indexOf(ultima.fichaId)
  // Ficha removida do plano: recomeça a rodada atual pelo início.
  if (i === -1) return { fichaId: fichasEmOrdem[0], rodada: ultima.rodada, blocoConcluido: false }
  const fimDaRodada = i === fichasEmOrdem.length - 1
  const rodada = fimDaRodada ? ultima.rodada + 1 : ultima.rodada
  const fichaId = fichasEmOrdem[fimDaRodada ? 0 : i + 1]
  if (rodada > totalRodadas) return { fichaId, rodada: totalRodadas, blocoConcluido: true }
  return { fichaId, rodada, blocoConcluido: false }
}
