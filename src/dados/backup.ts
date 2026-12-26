import type { LinhaExportacao } from '../dominio/exportacao'
import type { Banco, Sessao, TipoSerie } from './tipos'

// Dois arquivos são aceitos: o backup completo deste site e o JSON do "Exportar" (o mesmo formato
// que a versão antiga, com login, gerava). O segundo soma os treinos ao que já existe.

const BACKUP = 'treino.backup.v1'
const EXPORTACAO = 'talesroberto.treino.v1'
const TABELAS = ['exercicios', 'planos', 'fichas', 'itens', 'sessoes', 'series'] as const

export type Arquivo = { tipo: 'backup'; banco: Banco } | { tipo: 'series'; linhas: LinhaExportacao[] }

export const gerarBackup = (b: Banco) => JSON.stringify({ formato: BACKUP, gerado_em: new Date().toISOString(), banco: b }, null, 2)

export function lerArquivo(texto: string): Arquivo {
  let j: { formato?: string; banco?: Banco; series?: LinhaExportacao[] } | null
  try {
    j = JSON.parse(texto)
  } catch {
    throw new Error('Este arquivo não é um JSON válido.')
  }
  if (j?.formato === BACKUP && j.banco && TABELAS.every((t) => Array.isArray(j.banco![t])) && j.banco.planos.some((p) => p.ativo))
    return { tipo: 'backup', banco: j.banco }
  if (j?.formato === EXPORTACAO && Array.isArray(j.series)) {
    const ok = j.series.every(
      (l) => l && typeof l.exercicio === 'string' && Number.isFinite(l.carga_kg) && Number.isFinite(l.reps) && !Number.isNaN(quando(l)),
    )
    if (ok) return { tipo: 'series', linhas: j.series }
  }
  throw new Error('Arquivo não reconhecido. Use o backup deste site ou o JSON gerado em Exportar.')
}

const quando = (l: LinhaExportacao) => new Date(`${l.data}T${l.hora}`).getTime()

/** Séries da mesma ficha e rodada com menos que isso entre si são o mesmo treino. */
const MESMO_TREINO_MS = 4 * 3600_000

/** Soma ao banco os treinos exportados. Importar o mesmo arquivo de novo não duplica nada. */
export function importarSeries(b: Banco, linhas: LinhaExportacao[]): { treinos: number; series: number; repetidos: number } {
  const plano = b.planos.find((p) => p.ativo)!
  const id = () => crypto.randomUUID()
  const grupos: LinhaExportacao[][] = []
  for (const l of [...linhas].sort((a, c) => quando(a) - quando(c))) {
    const g = grupos.findLast((x) => x[0].ficha === l.ficha && x[0].rodada === l.rodada)
    if (g && quando(l) - quando(g.at(-1)!) < MESMO_TREINO_MS) g.push(l)
    else grupos.push([l])
  }
  const antes = [...b.sessoes]
  const conta = { treinos: 0, series: 0, repetidos: 0 }
  for (const g of grupos) {
    const inicio = quando(g[0])
    const fim = quando(g.at(-1)!)
    const nome = g[0].ficha || null
    const repetido = antes.some((s) => {
      if (s.ficha_nome !== nome || s.rodada !== g[0].rodada) return false
      const de = new Date(s.iniciada_em).getTime()
      const ate = s.concluida_em ? new Date(s.concluida_em).getTime() : de
      // Um minuto de folga: o arquivo guarda hora e minuto, sem os segundos.
      return inicio <= ate + 60_000 && fim >= de - 60_000
    })
    if (repetido) {
      conta.repetidos++
      continue
    }
    const ficha = b.fichas.find((f) => f.plano_id === plano.id && f.nome === nome)
    const sessao: Sessao = {
      id: id(),
      plano_id: ficha ? plano.id : null,
      ficha_id: ficha?.id ?? null,
      ficha_nome: nome,
      rodada: g[0].rodada,
      iniciada_em: new Date(inicio).toISOString(),
      concluida_em: new Date(fim).toISOString(),
      observacoes: null,
    }
    b.sessoes.push(sessao)
    conta.treinos++
    for (const l of g) {
      let ex = b.exercicios.find((e) => e.nome === l.exercicio)
      if (!ex) {
        ex = { id: id(), nome: l.exercicio, grupo: l.grupo_muscular || 'Outro', unilateral: false, soma_peso_corporal: false, arquivado: false }
        b.exercicios.push(ex)
      }
      b.series.push({
        id: id(),
        sessao_id: sessao.id,
        exercicio_id: ex.id,
        item_id: b.itens.find((i) => i.ficha_id === ficha?.id && i.exercicio_id === ex.id)?.id ?? null,
        numero: l.serie,
        tipo: l.tipo as TipoSerie,
        kg: l.carga_kg,
        reps: l.reps,
        rir: l.rir,
        rpe: l.rpe,
        descanso_s: l.descanso_s,
        lado: l.lado as 'direito' | 'esquerdo' | null,
        observacao: l.observacao,
        feita_em: new Date(quando(l)).toISOString(),
      })
      conta.series++
    }
  }
  return conta
}
