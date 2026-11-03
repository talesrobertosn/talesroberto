import { repo } from '../dados/repo'
import type { Academia, Ficha, Sessao } from '../dados/tipos'
import { proximoPasso, type ProximoPasso, type RodadaPlano } from '../../dominio/rodada'
import { lerPrescricao } from '../../dominio/prescricao'
import { ir } from '../app/rota'
import { iniciarModoAcademia } from '../auth/Bloqueio'

export type PainelTreino = {
  academia: Academia
  proximo: (ProximoPasso & { ficha: Ficha; rodadaInfo: RodadaPlano | undefined }) | null
  aberta: Sessao | null
  feitas: Set<string> // `${rodada}:${fichaId}` concluídas no plano ativo
  recentes: (Sessao & { series: number; volume: number })[]
}

export async function carregarPainel(): Promise<PainelTreino> {
  const [academia, aberta, recentes] = await Promise.all([repo.academia(), repo.sessaoAberta(), repo.sessoesRecentes(400)])
  const feitas = new Set<string>()
  if (!academia.plano) return { academia, proximo: null, aberta, feitas, recentes }
  for (const s of recentes)
    if (s.plano_id === academia.plano.id && s.concluida_em && s.ficha_id) feitas.add(`${s.rodada}:${s.ficha_id}`)
  const ultima = await repo.ultimaSessaoDoPlano(academia.plano.id)
  const ordem = academia.fichas.map((f) => f.id)
  const passo = ordem.length
    ? proximoPasso(ordem, ultima?.ficha_id && ultima.rodada ? { fichaId: ultima.ficha_id, rodada: ultima.rodada } : null, academia.plano.rodadas.length || 6)
    : null
  const ficha = passo && academia.fichas.find((f) => f.id === passo.fichaId)
  return {
    academia,
    aberta,
    feitas,
    recentes,
    proximo: passo && ficha ? { ...passo, ficha, rodadaInfo: academia.plano.rodadas.find((r) => r.numero === passo.rodada) } : null,
  }
}

export function seriesDaFicha(academia: Academia, fichaId: string) {
  return academia.itens
    .filter((i) => i.ficha_id === fichaId)
    .reduce((t, i) => t + (i.principal_series ?? 0) + i.apoio_series, 0)
}

export async function comecarTreino(academia: Academia, ficha: Ficha, rodada: number) {
  const s = await repo.abrirSessao({ plano_id: academia.plano?.id ?? null, ficha_id: ficha.id, ficha_nome: ficha.nome, rodada })
  iniciarModoAcademia()
  ir(`/treino/sessao/${s.id}`)
}

export const letraDoPar = (par: string) => par.replace(/\d+$/, '') || '·'

export { lerPrescricao }
